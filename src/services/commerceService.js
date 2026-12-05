import { supabase } from '../config/supabase.js';

const requireSupabase = () => {
  if (!supabase) throw new Error('Connect the Supabase project first. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.');
  return supabase;
};

export async function submitContactMessage(form) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from('contact_messages').insert({
    user_id: user?.id || null,
    name: form.name.trim(),
    email: form.email.trim(),
    subject: form.subject,
    message: form.message.trim(),
  });
  if (error) throw error;
}

export async function createCheckoutOrder({ items, address, customerNote = '' }) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('create-order', {
    body: {
      items: items.map((item) => ({
        product_id: item.productId,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
      })),
      address,
      customer_note: customerNote,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.order;
}

export async function beginPaystackPayment(orderId) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('initialize-payment', {
    body: { order_id: orderId },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  if (!data?.authorization_url) throw new Error('The payment provider did not return a checkout URL.');
  window.location.assign(data.authorization_url);
}

export async function verifyPaystackPayment(reference) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('verify-payment', {
    body: { reference },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function getMyOrders() {
  const client = requireSupabase();
  const { data, error } = await client.from('orders').select('*,order_items(*)').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function getMyAddresses() {
  const client = requireSupabase();
  const { data, error } = await client.from('addresses').select('*').order('is_default', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveMyAddress(address) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Please sign in first.');
  if (address.is_default) await client.from('addresses').update({ is_default: false }).eq('user_id', user.id);
  const payload = { ...address, user_id: user.id };
  const query = address.id
    ? client.from('addresses').update(payload).eq('id', address.id)
    : client.from('addresses').insert(payload);
  const { error } = await query;
  if (error) throw error;
}

export async function createReturnRequest({ orderId, orderItemId, reason, details }) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from('returns').insert({ order_id: orderId, order_item_id: orderItemId || null, user_id: user.id, reason, details });
  if (error) throw error;
}

export async function createDispute({ orderId, subject, description }) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from('disputes').insert({ order_id: orderId, user_id: user.id, subject, description });
  if (error) throw error;
}

export async function getMyNotifications() {
  const client = requireSupabase();
  const { data, error } = await client.from('notifications').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id) {
  const client = requireSupabase();
  const { error } = await client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
