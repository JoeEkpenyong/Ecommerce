import { supabase } from '../config/supabase.js';
import { getProducts } from '../data/products.js';
import { readStorage, writeStorage } from '../utils/storage.js';

const GUEST_KEY = 'shopco-wishlist-guest';
const slugify = (value = '') => String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function localProductForSlug(slug) {
  return getProducts().find((item) => (item.slug || slugify(item.name)) === slug);
}

export function getGuestWishlistIds() {
  const current = readStorage(GUEST_KEY, null);
  if (Array.isArray(current)) return current.map(String);
  const legacy = readStorage('shopco-wishlist', []);
  return Array.isArray(legacy) ? legacy.map(String) : [];
}

function saveGuestWishlist(ids) {
  writeStorage(GUEST_KEY, [...new Set(ids.map(String))]);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('shopco-wishlist-updated'));
}

export async function mergeGuestWishlistIntoAccount() {
  if (!supabase) return;
  const ids = getGuestWishlistIds();
  if (!ids.length) return;
  const localProducts = getProducts().filter((item) => ids.includes(String(item.id)));
  const slugs = localProducts.map((item) => item.slug || slugify(item.name));
  if (!slugs.length) return;
  const { data: rows, error: lookupError } = await supabase.from('products').select('id,slug').in('slug', slugs).eq('active', true);
  if (lookupError) throw lookupError;
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) return;
  if (rows?.length) {
    const { error } = await supabase.from('wishlists').upsert(
      rows.map((row) => ({ user_id: authData.user.id, product_id: row.id })),
      { onConflict: 'user_id,product_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  const syncedSlugs = new Set((rows || []).map((row) => row.slug));
  const syncedIds = localProducts
    .filter((item) => syncedSlugs.has(item.slug || slugify(item.name)))
    .map((item) => String(item.id));
  saveGuestWishlist(ids.filter((id) => !syncedIds.includes(String(id))));
}

export async function fetchWishlistItems(user) {
  if (!user) {
    const ids = getGuestWishlistIds();
    const localItems = getProducts().filter((item) => ids.includes(String(item.id)));
    if (!localItems.length) return [];
    if (!supabase) return localItems.map((product) => ({ product, availability: 'Availability not listed', availableQuantity: null }));
    const slugs = localItems.map((item) => item.slug || slugify(item.name));
    const { data, error } = await supabase.from('products')
      .select('id,slug,active,inventory(variant_id,quantity_on_hand,quantity_reserved),product_variants(id,size,color,active)').in('slug', slugs);
    if (error) throw error;
    return localItems.map((product) => {
      const row = data?.find((entry) => entry.slug === (product.slug || slugify(product.name)));
      const availableQuantity = (row?.inventory || []).reduce((sum, stock) => sum + Math.max(0, Number(stock.quantity_on_hand || 0) - Number(stock.quantity_reserved || 0)), 0);
      return { product, databaseId: row?.id, variants: row?.product_variants || [], inventory: row?.inventory || [], availableQuantity, availability: !row?.active ? 'Unavailable' : availableQuantity > 0 ? 'In stock' : 'Out of stock' };
    });
  }
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('wishlists')
    .select('id,product_id,created_at,products(id,name,slug,price,currency,image_url,images,sizes,colors,active,inventory(variant_id,quantity_on_hand,quantity_reserved),product_variants(id,size,color,active))')
    .eq('user_id', user.id).order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((entry) => {
    const product = entry.products;
    const localProduct = product ? localProductForSlug(product.slug) : null;
    const availableQuantity = (product?.inventory || []).reduce((sum, stock) => sum + Math.max(0, Number(stock.quantity_on_hand || 0) - Number(stock.quantity_reserved || 0)), 0);
    return {
      wishlistId: entry.id,
      databaseId: entry.product_id,
      product: localProduct ? { ...localProduct, ...product, id: localProduct.id, image: product.image_url || localProduct.image } : product,
      availability: !product?.active ? 'Unavailable' : availableQuantity > 0 ? 'In stock' : 'Out of stock',
      availableQuantity,
      variants: product?.product_variants || [],
      inventory: product?.inventory || [],
    };
  }).filter((entry) => entry.product);
}

export async function toggleWishlistProduct(user, product) {
  const slug = product.slug || slugify(product.name);
  if (!user) {
    const id = String(product.id);
    const ids = getGuestWishlistIds();
    const exists = ids.includes(id);
    saveGuestWishlist(exists ? ids.filter((value) => value !== id) : [...ids, id]);
    return !exists;
  }
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: row, error: lookupError } = await supabase.from('products').select('id').eq('slug', slug).eq('active', true).maybeSingle();
  if (lookupError) throw lookupError;
  if (!row) throw new Error('This product is not available in the online catalogue.');
  const { data: existing, error } = await supabase.from('wishlists').select('id').eq('user_id', user.id).eq('product_id', row.id).maybeSingle();
  if (error) throw error;
  if (existing) {
    const { error: deleteError } = await supabase.from('wishlists').delete().eq('user_id', user.id).eq('product_id', row.id);
    if (deleteError) throw deleteError;
    return false;
  }
  const { error: insertError } = await supabase.from('wishlists').upsert({ user_id: user.id, product_id: row.id }, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
  if (insertError) throw insertError;
  return true;
}

export async function removeWishlistItem(user, item) {
  if (!user) {
    saveGuestWishlist(getGuestWishlistIds().filter((id) => id !== String(item.product.id)));
    return;
  }
  const { error } = await supabase.from('wishlists').delete().eq('user_id', user.id).eq('product_id', item.databaseId);
  if (error) throw error;
}
