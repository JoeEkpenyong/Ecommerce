import { supabase } from '../config/supabase.js';

function db() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

async function rows(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getSupportWorkspace() {
  const client = db();
  const [enquiries, returns, disputes, orders, customers] = await Promise.all([
    rows(client.from('contact_messages').select('*,contact_message_replies(*)').order('created_at', { ascending: false })),
    rows(client.from('returns').select('*,orders(id,order_number,customer_name,email,status,created_at,shipments(delivered_at)),order_items(product_name,quantity),return_status_history(*),support_evidence_requests(*)').order('created_at', { ascending: false })),
    rows(client.from('disputes').select('*,orders(id,order_number,customer_name,email,status,total,payments(*),shipments(*),order_items(*)),order_items(product_name,quantity),dispute_messages(*),dispute_status_history(*),dispute_internal_notes(*),support_evidence_requests(*)').order('created_at', { ascending: false })),
    rows(client.from('orders').select('id,order_number,customer_name,email,status,total,currency,created_at,profiles(full_name,phone),order_items(product_name,quantity)').order('created_at', { ascending: false })),
    rows(client.from('profiles').select('id,full_name,email,phone,created_at').eq('role', 'customer').order('created_at', { ascending: false })),
  ]);
  return { enquiries, returns, disputes, orders, customers };
}

export async function replyToEnquiry(contactMessageId, message) {
  const { data: { user }, error: userError } = await db().auth.getUser();
  if (userError || !user) throw new Error('Please sign in again.');
  const { error } = await db().from('contact_message_replies').insert({
    contact_message_id: contactMessageId,
    sender_id: user.id,
    message: message.trim(),
    attachment_urls: attachmentPaths,
  });
  if (error) throw error;
}

export async function updateEnquiryStatus(contactMessageId, status, note = '') {
  const { error } = await db().from('contact_messages')
    .update({ status, admin_note: note || null })
    .eq('id', contactMessageId);
  if (error) throw error;
}

export async function updateSupportReturn(returnId, status, note = '', carrier = '', trackingNumber = '') {
  const { data, error } = await db().rpc('update_shopco_return_status', {
    p_return_id: returnId,
    p_status: status,
    p_note: note || null,
    p_carrier: carrier || null,
    p_tracking_number: trackingNumber || null,
  });
  if (error) throw error;
  return data;
}

export async function updateSupportDispute(disputeId, status, resolution = '', financialImpact = 0, resolutionType = null) {
  const { data, error } = await db().rpc('admin_update_shopco_dispute', {
    p_dispute_id: disputeId,
    p_status: status,
    p_resolution_type: resolutionType,
    p_explanation: resolution || null,
    p_financial_impact: Number(financialImpact || 0),
  });
  if (error) throw error;
  return data;
}

export async function addSupportDisputeInternalNote(disputeId, note) {
  const { data, error } = await db().rpc('add_shopco_dispute_internal_note', {
    p_dispute_id: disputeId,
    p_note: note,
  });
  if (error) throw error;
  return data;
}

export async function replyToDispute(disputeId, message, attachmentPaths = []) {
  const { data: { user }, error: userError } = await db().auth.getUser();
  if (userError || !user) throw new Error('Please sign in again.');
  const { error } = await db().from('dispute_messages').insert({
    dispute_id: disputeId,
    sender_id: user.id,
    message: message.trim(),
    attachment_urls: attachmentPaths,
  });
  if (error) throw error;
}

export async function requestCaseEvidence(caseType, caseId, requestNote) {
  const { data, error } = await db().rpc('support_request_evidence', {
    p_case_type: caseType,
    p_case_id: caseId,
    p_request_note: requestNote.trim(),
  });
  if (error) throw error;
  return data;
}
