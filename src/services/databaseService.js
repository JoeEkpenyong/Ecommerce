import { supabase } from '../config/supabase.js';

function db() {
  if (!supabase) throw new Error('Supabase is not configured. Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return supabase;
}

async function currentUserId() {
  const { data, error } = await db().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Please sign in to continue.');
  return data.user.id;
}

export async function fetchCategories() {
  const { data, error } = await db().from('categories').select('*').eq('active', true).order('name');
  if (error) throw error;
  return data ?? [];
}

export function normalizeStoreProduct(product) {
  const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;
  const variants = Array.isArray(product.product_variants) ? product.product_variants : [];
  const colors = [...new Set(variants.map((variant) => variant.color).filter(Boolean))];
  const sizes = [...new Set(variants.map((variant) => variant.size).filter(Boolean))];
  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : [];
  const image = product.image_url || product.image || images[0] || '';
  return {
    ...product,
    id: String(product.id),
    category: product.category || category?.name || 'Uncategorized',
    style: product.style || '',
    price: Number(product.price || 0),
    oldPrice: product.compare_at_price == null ? null : Number(product.compare_at_price),
    rating: Number(product.rating || 0),
    reviews: Number(product.review_count || product.reviews_count || 0),
    image,
    images: images.length ? images : image ? [image] : [],
    colors: colors.length ? colors : Array.isArray(product.colors) ? product.colors : [],
    sizes: sizes.length ? sizes : Array.isArray(product.sizes) ? product.sizes : [],
    description: product.description || '',
  };
}

export async function fetchProducts({ categoryId, featured, search } = {}) {
  let query = db().from('products').select('*,categories(id,name,slug),product_variants(*),inventory(quantity_on_hand,quantity_reserved)').eq('active', true).order('created_at', { ascending: false });
  if (categoryId) query = query.eq('category_id', categoryId);
  if (featured !== undefined) query = query.eq('featured', featured);
  if (search) query = query.ilike('name', `%${search}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function fetchProductById(productId) {
  const { data, error } = await db().from('products').select('*,categories(*),product_variants(*),inventory(*)').eq('id', productId).single();
  if (error) throw error;
  return data;
}

export async function getOrCreateCart() {
  const userId = await currentUserId();
  const client = db();
  const { data: existing, error: readError } = await client.from('carts').select('*,cart_items(*,products(id,name,slug,price,image_url),product_variants(id,name,size,color,price))').eq('user_id', userId).maybeSingle();
  if (readError) throw readError;
  if (existing) return existing;
  const { data, error } = await client.from('carts').insert({ user_id: userId }).select('*,cart_items(*)').single();
  if (error) throw error;
  return data;
}

export async function addCartItem({ productId, variantId = null, quantity = 1 }) {
  const cart = await getOrCreateCart();
  const client = db();
  let query = client.from('cart_items').select('id,quantity').eq('cart_id', cart.id).eq('product_id', productId);
  query = variantId ? query.eq('variant_id', variantId) : query.is('variant_id', null);
  const { data: existing, error: readError } = await query.maybeSingle();
  if (readError) throw readError;
  if (existing) {
    const { error } = await client.from('cart_items').update({ quantity: existing.quantity + quantity }).eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await client.from('cart_items').insert({ cart_id: cart.id, product_id: productId, variant_id: variantId, quantity });
    if (error) throw error;
  }
  return getOrCreateCart();
}

export async function updateCartItemQuantity(itemId, quantity) {
  const { error } = await db().from('cart_items').update({ quantity }).eq('id', itemId);
  if (error) throw error;
}

export async function removeCartItem(itemId) {
  const { error } = await db().from('cart_items').delete().eq('id', itemId);
  if (error) throw error;
}

export async function clearCart() {
  const cart = await getOrCreateCart();
  const { error } = await db().from('cart_items').delete().eq('cart_id', cart.id);
  if (error) throw error;
}

export async function getWishlist() {
  const { data, error } = await db().from('wishlists').select('*,products(*)').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function addWishlistProduct(productId) {
  const userId = await currentUserId();
  const { error } = await db().from('wishlists').upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function removeWishlistProduct(productId) {
  const userId = await currentUserId();
  const { error } = await db().from('wishlists').delete().eq('user_id', userId).eq('product_id', productId);
  if (error) throw error;
}

export async function submitProductReview({ productId, orderItemId, rating, title, body }) {
  const userId = await currentUserId();
  const { error } = await db().from('reviews').insert({
    product_id: productId,
    user_id: userId,
    order_item_id: orderItemId ?? null,
    rating,
    title: title?.trim() || null,
    body: body.trim(),
    status: 'pending',
  });
  if (error) throw error;
}

export async function fetchPublishedReviews(productId) {
  const { data, error } = await db().from('reviews').select('id,rating,title,body,verified_purchase,created_at,profiles(full_name)').eq('product_id', productId).eq('status', 'published').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyShipments() {
  const { data, error } = await db().from('shipments').select('*,orders(order_number,status)').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyRefunds() {
  const { data, error } = await db().from('refunds').select('*,orders(order_number)').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyDisputeMessages(disputeId) {
  const { data, error } = await db().from('dispute_messages').select('*').eq('dispute_id', disputeId).order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function sendDisputeMessage(disputeId, message) {
  const senderId = await currentUserId();
  const { error } = await db().from('dispute_messages').insert({ dispute_id: disputeId, sender_id: senderId, message: message.trim() });
  if (error) throw error;
}

export async function validateCoupon(code) {
  const { data, error } = await db().from('coupons').select('*').eq('code', code.trim().toUpperCase()).eq('active', true).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This coupon code is not available.');
  const now = Date.now();
  if (data.starts_at && new Date(data.starts_at).getTime() > now) throw new Error('This coupon is not active yet.');
  if (data.expires_at && new Date(data.expires_at).getTime() <= now) throw new Error('This coupon has expired.');
  if (data.usage_limit !== null && data.usage_count >= data.usage_limit) throw new Error('This coupon has reached its usage limit.');
  return data;
}

// Admin functions: PostgreSQL RLS still checks the administrator role for every operation.
export async function adminUpsertCategory(category) {
  const { data, error } = await db().from('categories').upsert(category).select().single();
  if (error) throw error;
  return data;
}

export async function adminUpsertProduct(product) {
  const { data, error } = await db().from('products').upsert(product).select().single();
  if (error) throw error;
  return data;
}

export async function adminUpsertVariant(variant) {
  const { data, error } = await db().from('product_variants').upsert(variant).select().single();
  if (error) throw error;
  return data;
}

export async function adminAdjustInventory({ inventoryId, quantityOnHand, reorderLevel, reason }) {
  const { data, error } = await db().functions.invoke('adjust-inventory', {
    body: { inventory_id: inventoryId, quantity_on_hand: quantityOnHand, reorder_level: reorderLevel, reason },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.inventory;
}

export async function adminUpsertShipment(shipment) {
  const { data, error } = await db().from('shipments').upsert(shipment).select().single();
  if (error) throw error;
  return data;
}

export async function adminCreateRefund(refund) {
  const { data, error } = await db().from('refunds').insert(refund).select().single();
  if (error) throw error;
  return data;
}

export async function adminUpdateReview(reviewId, changes) {
  const { data, error } = await db().from('reviews').update(changes).eq('id', reviewId).select().single();
  if (error) throw error;
  return data;
}

export async function adminUpsertCoupon(coupon) {
  const { data, error } = await db().from('coupons').upsert({ ...coupon, code: coupon.code.trim().toUpperCase() }).select().single();
  if (error) throw error;
  return data;
}

export async function adminFetchAuditLogs(limit = 100) {
  const { data, error } = await db().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return data ?? [];
}


export async function fetchActivePromotionalBanners() {
  const now = new Date().toISOString();
  const { data, error } = await db().from('promotional_banners')
    .select('id,title,subtitle,image_url,link_url,placement,sort_order,starts_at,ends_at')
    .eq('active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data || []).filter((banner) =>
    (!banner.starts_at || banner.starts_at <= now) &&
    (!banner.ends_at || banner.ends_at > now)
  );
}


export async function subscribeToNewsletter(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.');
  }
  const { error } = await db().from('newsletter_subscribers').upsert(
    { email: normalizedEmail, status: 'subscribed', source: 'homepage' },
    { onConflict: 'email', ignoreDuplicates: true }
  );
  if (error) throw error;
}


export async function fetchPublishedHomepageContent() {
  const { data, error } = await db().from('homepage_content_settings')
    .select('content,published,updated_at')
    .eq('id', 'default')
    .eq('published', true)
    .maybeSingle();
  if (error) throw error;
  return data?.content || null;
}


export async function fetchStoreShippingFee() {
  const { data, error } = await db().from('store_settings')
    .select('setting_value')
    .eq('setting_key', 'shipping')
    .maybeSingle();
  if (error) throw error;
  const fee = Number(data?.setting_value?.default_fee ?? 22500);
  return Number.isFinite(fee) && fee >= 0 ? fee : 22500;
}


/**
 * Listen for catalogue changes made by the admin dashboard.
 * The database migration enables products on Supabase Realtime.
 */
export function subscribeToCatalogueChanges(onChange) {
  if (!supabase) return () => {};
  const client = db();
  const channel = client
    .channel('shopco-storefront-catalogue')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, onChange)
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
