import { supabase } from '../config/supabase.js';
import { getProducts, readCart, saveCart } from '../data/products.js';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function slugFor(product) {
  return product.slug || product.name.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function lineKey(productId, variantId, size, color) {
  return [productId, variantId || '', size || '', color || ''].join('|');
}

async function getCurrentUser() {
  const { data, error } = await client().auth.getUser();
  if (error) throw error;
  if (!data.user) return null;
  return data.user;
}

async function getOrCreateCart(userId) {
  const db = client();
  const { data: existing, error: lookupError } = await db.from('carts')
    .select('id').eq('user_id', userId).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return existing;
  const { data, error } = await db.from('carts')
    .insert({ user_id: userId, currency: 'NGN' }).select('id').single();
  if (error) throw error;
  return data;
}

async function resolveProductAndVariant(item) {
  const localProduct = getProducts().find((product) => String(product.id) === String(item.id));
  if (!localProduct) throw new Error('A cart product is no longer available.');
  const slug = slugFor(localProduct);
  const { data: product, error: productError } = await client().from('products')
    .select('id,slug').eq('slug', slug).maybeSingle();
  if (productError) throw productError;
  if (!product) throw new Error(localProduct.name + ' is not available in the online catalogue.');

  const { data: variants, error: variantError } = await client().from('product_variants')
    .select('id,size,color').eq('product_id', product.id).eq('active', true);
  if (variantError) throw variantError;
  const selectedSize = item.size || null;
  const selectedColor = item.color || null;
  const variant = (variants || []).find((row) =>
    (row.size || null) === selectedSize && (row.color || null) === selectedColor);
  if (variants?.length && !variant) {
    throw new Error('The selected size or colour is no longer available for ' + localProduct.name + '.');
  }
  return { product, variant, localProduct };
}

export async function persistCustomerCart(items = readCart()) {
  const user = await getCurrentUser();
  if (!user) return;
  const db = client();
  const cart = await getOrCreateCart(user.id);
  const { data: existingRows, error: existingError } = await db.from('cart_items')
    .select('id,product_id,variant_id,size,color,quantity')
    .eq('cart_id', cart.id);
  if (existingError) throw existingError;

  const desiredKeys = new Set();
  for (const item of items) {
    const { product, variant } = await resolveProductAndVariant(item);
    const variantId = variant?.id || null;
    const size = item.size || null;
    const color = item.color || null;
    const key = lineKey(product.id, variantId, size, color);
    desiredKeys.add(key);
    const existing = (existingRows || []).find((row) =>
      lineKey(row.product_id, row.variant_id, row.size, row.color) === key);
    if (existing) {
      const { error } = await db.from('cart_items').update({ quantity: item.quantity, size, color })
        .eq('id', existing.id).eq('cart_id', cart.id);
      if (error) throw error;
    } else {
      const { error } = await db.from('cart_items').insert({
        cart_id: cart.id,
        product_id: product.id,
        variant_id: variantId,
        size,
        color,
        quantity: item.quantity,
      });
      if (error) throw error;
    }
  }

  const staleIds = (existingRows || []).filter((row) =>
    !desiredKeys.has(lineKey(row.product_id, row.variant_id, row.size, row.color))).map((row) => row.id);
  if (staleIds.length) {
    const { error } = await db.from('cart_items').delete().in('id', staleIds).eq('cart_id', cart.id);
    if (error) throw error;
  }
}

export async function loadCustomerCart() {
  const user = await getCurrentUser();
  if (!user) return readCart();
  const db = client();
  const cart = await getOrCreateCart(user.id);
  const { data: rows, error } = await db.from('cart_items')
    .select('id,product_id,variant_id,size,color,quantity,products(slug),product_variants(size,color)')
    .eq('cart_id', cart.id);
  if (error) throw error;

  const localProducts = getProducts();
  const serverItems = (rows || []).map((row) => {
    const slug = row.products?.slug;
    const product = localProducts.find((item) => slugFor(item) === slug);
    if (!product) return null;
    const size = row.size || row.product_variants?.size || product.sizes?.[0] || 'Large';
    const color = row.color || row.product_variants?.color || product.colors?.[0] || '#111111';
    return {
      key: product.id + '-' + size + '-' + color,
      id: product.id,
      size,
      color,
      quantity: row.quantity,
    };
  }).filter(Boolean);

  const merged = new Map();
  for (const item of serverItems) merged.set(item.key, item);
  for (const item of readCart()) {
    const previous = merged.get(item.key);
    merged.set(item.key, {
      ...item,
      quantity: Math.min(50, Math.max(item.quantity, previous?.quantity || 0)),
    });
  }

  const result = [...merged.values()];
  saveCart(result);
  await persistCustomerCart(result);
  return result;
}
