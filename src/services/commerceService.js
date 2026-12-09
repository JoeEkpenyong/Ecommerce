import { supabase } from '../config/supabase.js';
const clientOrThrow = () => { if (!supabase) throw new Error('Connect Supabase first. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.'); return supabase; };
export async function submitContactMessage(form) {
  const client = clientOrThrow(); const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from('contact_messages').insert({ user_id: user?.id || null, name: form.name.trim(), email: form.email.trim(), subject: form.subject, message: form.message.trim() });
  if (error) throw error;
}
export async function previewCheckoutQuote({ items, couponCode = '', shippingFee = 0 }) {
  const { data, error } = await clientOrThrow().functions.invoke('quote-checkout', {
    body: {
      items: items.map((item) => ({
        product_slug: item.productSlug,
        product_id: item.productId || null,
        size: item.size || null,
        color: item.color || null,
        quantity: item.quantity,
      })),
      coupon_code: couponCode.trim().toUpperCase() || null,
      shipping_fee: Number(shippingFee) || 0,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  if (!data?.quote) throw new Error('The server did not return an order quote.');
  return data.quote;
}

export async function getShippingRates({ items, recipient }) {
  const { data, error } = await clientOrThrow().functions.invoke('quote-shipping', {
    body: {
      items: items.map((item) => ({
        product_slug: item.productSlug,
        product_id: item.productId || null,
        size: item.size || null,
        color: item.color || null,
        quantity: item.quantity,
      })),
      recipient,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  if (!data?.shipping_quote_id || !Array.isArray(data.rates)) throw new Error('The delivery provider did not return valid options.');
  return data;
}

export async function createCheckoutOrder({ items, address, customerNote = '', couponCode = '', expectedQuote, shippingQuoteId, shippingServiceCode, shippingCourierId }) {
  const { data, error } = await clientOrThrow().functions.invoke('create-order', {
    body: {
      items: items.map((item) => ({
        product_slug: item.productSlug,
        product_id: item.productId || null,
        size: item.size || null,
        color: item.color || null,
        quantity: item.quantity,
      })),
      address,
      customer_note: customerNote,
      coupon_code: couponCode.trim().toUpperCase() || null,
      expected_quote: expectedQuote,
      shipping_quote_id: shippingQuoteId,
      shipping_service_code: shippingServiceCode,
      shipping_courier_id: shippingCourierId,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.order;
}
export async function beginPaystackPayment(orderId) {
  const { data, error } = await clientOrThrow().functions.invoke('initialize-payment', { body: { order_id: orderId } });
  if (error) throw error; if (data?.error) throw new Error(data.error); if (!data?.authorization_url) throw new Error('The payment provider did not return a checkout URL.'); window.location.assign(data.authorization_url);
}
export async function verifyPaystackPayment(reference) {
  const { data, error } = await clientOrThrow().functions.invoke('verify-payment', { body: { reference } });
  if (error) throw error; if (data?.error) throw new Error(data.error); return data;
}
export async function getMyOrders() { const { data, error } = await clientOrThrow().from('orders').select('*,order_items(*),payments(id,status,amount,currency)').order('created_at',{ascending:false}); if(error)throw error; return data||[]; }
export async function getMyAddresses() { const { data,error }=await clientOrThrow().from('addresses').select('*').order('is_default',{ascending:false}); if(error)throw error; return data||[]; }
export async function saveMyAddress(address) { const client=clientOrThrow(); const {data:{user}}=await client.auth.getUser(); if(!user)throw new Error('Please sign in first.'); const {data:existing,error:lookupError}=await client.from('addresses').select('id').eq('user_id',user.id); if(lookupError)throw lookupError; const payload={recipient_name:String(address.recipient_name||'').trim(),phone:String(address.phone||'').trim(),address_line1:String(address.address_line1||'').trim(),address_line2:String(address.address_line2||'').trim()||null,delivery_instructions:String(address.delivery_instructions||'').trim()||null,city:String(address.city||'').trim(),state:String(address.state||'').trim(),postal_code:String(address.postal_code||'').trim()||null,country:String(address.country||'Nigeria').trim(),is_default:Boolean(address.is_default)||!existing?.length}; if(!payload.recipient_name||!payload.phone||!payload.address_line1||!payload.city||!payload.state)throw new Error('Complete the required delivery address fields.'); if(payload.is_default){const {error}=await client.from('addresses').update({is_default:false}).eq('user_id',user.id);if(error)throw error;} const query=address.id?client.from('addresses').update(payload).eq('id',address.id).eq('user_id',user.id):client.from('addresses').insert({...payload,user_id:user.id}); const {error}=await query;if(error)throw error; }
export async function createReturnRequest({orderId,orderItemId,reason,details,attachmentPaths=[]}) { const client=clientOrThrow(),{data:{user}}=await client.auth.getUser(); if(!user)throw new Error('Please sign in first.'); const {error}=await client.from('returns').insert({order_id:orderId,order_item_id:orderItemId||null,user_id:user.id,reason,details,attachment_paths:attachmentPaths}); if(error)throw error; }
export async function createDispute({orderId,subject,description,evidencePaths=[]}) { const client=clientOrThrow(),{data:{user}}=await client.auth.getUser(); if(!user)throw new Error('Please sign in first.'); const {error}=await client.from('disputes').insert({order_id:orderId,user_id:user.id,subject,description,evidence_paths:evidencePaths}); if(error)throw error; }
export async function getMyNotifications() { const {data,error}=await clientOrThrow().from('notifications').select('*').order('created_at',{ascending:false}); if(error)throw error; return data||[]; }
export async function markNotificationRead(id) { const {error}=await clientOrThrow().from('notifications').update({read_at:new Date().toISOString()}).eq('id',id); if(error)throw error; }


export async function processAdminRefund(refundId) {
  const { data, error } = await clientOrThrow().functions.invoke('process-refund', { body: { refund_id: refundId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}
export async function resolveAdminDispute({ disputeId, status, resolution }) {
  const { data, error } = await clientOrThrow().functions.invoke('resolve-dispute', { body: { dispute_id: disputeId, status, resolution } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.dispute;
}
export async function sendAdminNotification({ userId, title, message, email }) {
  const { data, error } = await clientOrThrow().functions.invoke('send-notification', { body: { user_id: userId, title, message, email } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}
