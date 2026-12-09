import { supabase } from '../config/supabase.js';

function db() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export const ADMIN_MODULES = [
  { key: 'dashboard.view', label: 'Dashboard overview' },
  { key: 'catalogue.manage', label: 'Products and categories' },
  { key: 'inventory.manage', label: 'Inventory' },
  { key: 'customers.manage', label: 'Customers' },
  { key: 'orders.manage', label: 'Orders' },
  { key: 'payments.view', label: 'Payment records' },
  { key: 'refunds.manage', label: 'Refunds' },
  { key: 'shipping.manage', label: 'Delivery and shipping' },
  { key: 'returns.manage', label: 'Returns' },
  { key: 'disputes.manage', label: 'Disputes and support' },
  { key: 'reviews.manage', label: 'Product reviews' },
  { key: 'discounts.manage', label: 'Discounts and coupons' },
  { key: 'homepage.manage', label: 'Homepage content' },
  { key: 'analytics.view', label: 'Sales analytics and audit logs' },
  { key: 'settings.manage', label: 'Website settings' },
  { key: 'admins.manage', label: 'Administrator accounts' },
];

export async function getAdminSectionData(section) {
  const queries = {
    dashboard: async () => {
      const [products, orders, customers, payments, inventory] = await Promise.all([
        run(db().from('products').select('id,active')),
        run(db().from('orders').select('id,status,total,currency,created_at')),
        run(db().from('profiles').select('id').eq('role', 'customer')),
        run(db().from('payments').select('id,status,amount,currency')),
        run(db().from('inventory').select('id,quantity_on_hand,quantity_reserved,reorder_level')),
      ]);
      return { products, orders, customers, payments, inventory };
    },
    products: async () => { const [products, categories] = await Promise.all([run(db().from('products').select('*,categories(id,name),product_variants(id,size,color,sku,price,active),inventory(id,quantity_on_hand,quantity_reserved,reorder_level)').order('created_at', { ascending: false })), run(db().from('categories').select('id,name').order('name'))]); return { products, categories }; },
    categories: () => run(db().from('categories').select('*').order('name')),
    inventory: async () => {
      const [items, movements] = await Promise.all([
        run(db().from('inventory').select('*,products(id,name,sku),product_variants(id,name,size,color,sku)').order('updated_at', { ascending: false })),
        run(db().from('inventory_movements').select('*,inventory(products(name,sku),product_variants(size,color,sku))').order('created_at', { ascending: false }).limit(200)),
      ]);
      return { items, movements };
    },
    customers: () => run(db().from('profiles').select('id,full_name,email,phone,role,created_at').eq('role', 'customer').order('created_at', { ascending: false })),
    orders: () => run(db().from('orders').select('*,order_items(*),payments(id,status,amount,currency,reference,paid_at),shipments(*,shipment_tracking_events(*)),order_status_history(*),cancellation_requests(*)').order('created_at', { ascending: false })),
    payments: () => run(db().from('payments').select('*,orders(order_number,customer_name,email,status,total)').order('created_at', { ascending: false })),
    refunds: async () => {
      const [refunds, orders, returns, disputes] = await Promise.all([
        run(db().from('refunds').select('*,orders(order_number,customer_name,email,status),payments(reference,status,amount,currency)').order('created_at', { ascending: false })),
        run(db().from('orders').select('id,order_number,customer_name,email,status,total,currency,payments(id,status,amount,currency,reference),order_items(id,product_name,quantity,unit_price)').order('created_at', { ascending: false })),
        run(db().from('returns').select('id,order_id,reason,status,orders(order_number)').in('status', ['approved','item_received','refund_processing','completed'])),
        run(db().from('disputes').select('id,order_id,subject,status,orders(order_number)').in('status', ['resolution_proposed','resolved'])),
      ]);
      return { refunds, orders, returns, disputes };
    },
    shipping: async () => { const [shipments, orders] = await Promise.all([run(db().from('shipments').select('*,orders(order_number,customer_name,email,shipping_address)').order('created_at', { ascending: false })), run(db().from('orders').select('id,order_number,customer_name,email').order('created_at', { ascending: false }))]); return { shipments, orders }; },
    returns: async () => {
      const [items, policyRow] = await Promise.all([
        run(db().from('returns').select('*,orders(order_number,customer_name,email,created_at,shipments(delivered_at)),order_items(product_name,quantity),return_status_history(*)').order('created_at', { ascending: false })),
        run(db().from('store_settings').select('setting_value').eq('setting_key', 'return_policy').maybeSingle()),
      ]);
      return { items, policy: policyRow?.setting_value || {} };
    },
    disputes: async () => {
      const [items, policyRow] = await Promise.all([
        run(db().from('disputes').select('*,orders(order_number,customer_name,email,status,total,shipping_address,payments(*),shipments(*),order_items(*)),order_items(product_name,quantity),dispute_messages(*),dispute_status_history(*),dispute_internal_notes(*)').order('created_at', { ascending: false })),
        run(db().from('store_settings').select('setting_value').eq('setting_key', 'dispute_policy').maybeSingle()),
      ]);
      return { items, policy: policyRow?.setting_value || {} };
    },
    reviews: () => run(db().from('reviews').select('*,products(name,slug),profiles(full_name,email)').order('created_at', { ascending: false })),
    coupons: () => run(db().from('coupons').select('*').order('created_at', { ascending: false })),
    homepage: async () => {
      const [banners, contentRows, subscribers, products] = await Promise.all([
        run(db().from('promotional_banners').select('*').order('sort_order').order('created_at', { ascending: false })),
        run(db().from('homepage_content_settings').select('*').eq('id', 'default').limit(1)),
        run(db().from('newsletter_subscribers').select('id,email,status,created_at').order('created_at', { ascending: false })),
        run(db().from('products').select('id,name,active,featured,price').order('name')),
      ]);
      return { banners, content: contentRows[0] || null, subscribers, products };
    },
    settings: () => run(db().from('store_settings').select('*').order('setting_key')),
    analytics: async () => {
      const [orders, payments, products, inventory, logs] = await Promise.all([
        run(db().from('orders').select('id,status,total,currency,created_at')),
        run(db().from('payments').select('id,status,amount,currency,paid_at')),
        run(db().from('products').select('id,name,active')),
        run(db().from('inventory').select('quantity_on_hand,quantity_reserved,reorder_level,products(name)')),
        run(db().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)),
      ]);
      return { orders, payments, products, inventory, logs };
    },
    admins: async () => {
      const [admins, grants, customers, supportStaff, supportGrants] = await Promise.all([
        run(db().from('profiles').select('id,full_name,email,phone,role,admin_permissions_configured,created_at').eq('role', 'admin').order('created_at')),
        run(db().from('admin_permission_grants').select('*').order('permission_key')),
        run(db().from('profiles').select('id,full_name,email,phone,role').eq('role', 'customer').order('created_at', { ascending: false })),
        run(db().from('profiles').select('id,full_name,email,phone,role,created_at').eq('role', 'support_staff').order('created_at')),
        run(db().from('support_permission_grants').select('*').order('permission_key')),
      ]);
      return { admins, grants, customers, supportStaff, supportGrants };
    },
  };
  if (!queries[section]) throw new Error('Unknown administrator section.');
  return queries[section]();
}

export async function adminSaveProduct(product) {
  const { data, error } = await db().from('products').upsert({ ...product, currency: 'NGN' }).select().single();
  if (error) throw error;
  return data;
}

export async function adminDeleteProduct(id) {
  const { error } = await db().from('products').delete().eq('id', id);
  if (error) throw error;
}

export async function adminSaveCategory(category) {
  const { data, error } = await db().from('categories').upsert(category).select().single();
  if (error) throw error;
  return data;
}

export async function adminDeleteCategory(id) {
  const { error } = await db().from('categories').delete().eq('id', id);
  if (error) throw error;
}

export async function adminSaveVariant(variant) {
  const { data, error } = await db().from('product_variants').upsert(variant).select().single();
  if (error) throw error;
  return data;
}

export async function adminAdjustStock({ inventoryId, quantity, reorderLevel, reason }) {
  const { data, error } = await db().rpc('admin_adjust_shopco_inventory', {
    p_inventory_id: inventoryId,
    p_quantity_on_hand: Number(quantity),
    p_reorder_level: Number(reorderLevel),
    p_reason: reason || 'Administrator stock adjustment',
  });
  if (error) throw error;
  return data;
}

export async function adminAddStock({ inventoryId, quantity, reorderLevel, reason }) {
  const { data, error } = await db().rpc('admin_add_shopco_stock', {
    p_inventory_id: inventoryId,
    p_quantity: Number(quantity),
    p_reorder_level: reorderLevel === '' || reorderLevel === null || reorderLevel === undefined ? null : Number(reorderLevel),
    p_reason: reason || 'Stock received',
  });
  if (error) throw error;
  return data;
}

export async function adminUpdateCustomer(id, changes) {
  const { error } = await db().from('profiles').update(changes).eq('id', id).eq('role', 'customer');
  if (error) throw error;
}

export async function adminUpdateOrder(id, changes) {
  if (!changes?.status) throw new Error('Choose the next order status.');
  const { data, error } = await db().rpc('admin_transition_shopco_order', {
    p_order_id: id,
    p_status: changes.status,
    p_note: changes.note || 'Administrator status update',
  });
  if (error) throw error;
  return data;
}

export async function adminSaveShipment(shipment) {
  const { data, error } = await db().from('shipments').upsert(shipment).select().single();
  if (error) throw error;
  return data;
}

export async function adminUpdateReturn(id, changes) {
  const { data, error } = await db().rpc('update_shopco_return_status', {
    p_return_id: id,
    p_status: changes.status,
    p_note: changes.admin_note || changes.resolution_explanation || null,
    p_tracking_number: changes.return_tracking_number || null,
    p_carrier: changes.return_carrier || null,
  });
  if (error) throw error;
  return data;
}

export async function adminResolveDispute({ disputeId, status, resolution, resolutionType, financialImpact = 0 }) {
  const { data, error } = await db().rpc('admin_update_shopco_dispute', {
    p_dispute_id: disputeId,
    p_status: status,
    p_resolution_type: resolutionType || null,
    p_explanation: resolution || null,
    p_financial_impact: Number(financialImpact || 0),
  });
  if (error) throw error;
  return data;
}

export async function adminReopenDispute(disputeId, reason) {
  const { data, error } = await db().rpc('admin_reopen_shopco_dispute', {
    p_dispute_id: disputeId,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}

export async function adminAddDisputeInternalNote(disputeId, note) {
  const { data, error } = await db().rpc('add_shopco_dispute_internal_note', {
    p_dispute_id: disputeId,
    p_note: note,
  });
  if (error) throw error;
  return data;
}

export async function adminCreateRefund({ orderId, amount, reason, refundType, returnId, disputeId, orderItemId, resolutionType }) {
  const { data, error } = await db().rpc('admin_create_shopco_refund', {
    p_order_id: orderId,
    p_amount: Number(amount),
    p_reason: reason,
    p_refund_type: refundType || 'order',
    p_return_id: returnId || null,
    p_resolution_type: resolutionType || null,
    p_dispute_id: disputeId || null,
    p_order_item_id: orderItemId || null,
  });
  if (error) throw error;
  return data;
}

export async function adminRecordManualRefund({ refundId, method, reference, notes }) {
  const { data, error } = await db().rpc('admin_record_manual_shopco_refund', {
    p_refund_id: refundId,
    p_method: method,
    p_reference: reference,
    p_notes: notes || '',
  });
  if (error) throw error;
  return data;
}

export async function adminUpdateReview(id, changes) {
  const { error } = await db().from('reviews').update(changes).eq('id', id);
  if (error) throw error;
}

export async function adminSaveCoupon(coupon) {
  const payload = { ...coupon, code: coupon.code.trim().toUpperCase() };
  const { data, error } = await db().from('coupons').upsert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function adminSaveBanner(banner) {
  const { data, error } = await db().from('promotional_banners').upsert(banner).select().single();
  if (error) throw error;
  return data;
}

export async function adminDeleteBanner(id) {
  const { error } = await db().from('promotional_banners').delete().eq('id', id);
  if (error) throw error;
}

export async function adminSaveHomepageContent(content, published = true) {
  const client = db();
  const { data: authData } = await client.auth.getUser();
  const { data, error } = await client.from('homepage_content_settings').upsert({
    id: 'default',
    content,
    published,
    updated_by: authData.user?.id || null,
  }).select().single();
  if (error) throw error;
  return data;
}

export async function adminSaveSetting(id, settingKey, settingValue) {
  if (settingKey === 'store_profile' && settingValue.currency !== 'NGN') throw new Error('SHOP.CO checkout currency must remain NGN.');
  if (settingKey === 'shipping' && (!Number.isFinite(Number(settingValue.default_fee)) || Number(settingValue.default_fee) < 0)) throw new Error('Enter a valid shipping fee.');
  const { error } = await db().from('store_settings')
    .update({ setting_value: settingValue })
    .eq('id', id);
  if (error) throw error;
}

export async function adminSetAccountRole(userId, role, permissionKeys = []) {
  if (role === 'admin') {
    const { error } = await db().rpc('admin_promote_customer', {
      target_user_id: userId,
      permission_keys: permissionKeys,
    });
    if (error) throw error;
    return;
  }
  if (role === 'customer') {
    const { error } = await db().rpc('admin_demote_account', { target_user_id: userId });
    if (error) throw error;
    return;
  }
  throw new Error('Invalid account role.');
}

export async function adminSetSupportStaff(userId, enabled, permissionKeys = []) {
  const { error } = await db().rpc('admin_set_support_staff', {
    p_user_id: userId,
    p_enabled: enabled,
    p_permission_keys: permissionKeys,
  });
  if (error) throw error;
}

export async function adminSetPermissions(userId, permissionKeys) {
  const { error } = await db().rpc('admin_replace_permissions', {
    target_user_id: userId,
    permission_keys: permissionKeys,
  });
  if (error) throw error;
}

export async function adminProcessRefund(refundId) {
  const { data, error } = await db().functions.invoke('process-refund', { body: { refund_id: refundId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function adminProcessCancellation({ requestId, decision, note }) {
  const { data, error } = await db().rpc('admin_process_shopco_cancellation', {
    p_request_id: requestId,
    p_decision: decision,
    p_admin_note: note || null,
  });
  if (error) throw error;
  let shipping_warning = null;
  if (decision === 'approve' && data?.cancellation?.order_id) {
    const { data: shipmentResult, error: shipmentError } = await db().functions.invoke('cancel-shipment', {
      body: { order_id: data.cancellation.order_id },
    });
    if (shipmentError || shipmentResult?.error) {
      shipping_warning = 'The cancellation was approved, but Shipbubble could not cancel the courier label automatically. Check Delivery and shipping and contact the courier if it has already been processed.';
    }
  }
  if (decision === 'approve' && data?.refund_id) {
    try {
      await adminProcessRefund(data.refund_id);
    } catch (refundError) {
      throw new Error('Cancellation was approved and the refund request was saved, but Paystack could not complete the refund automatically. Open Refunds in the admin dashboard to retry. ' + (refundError.message || ''));
    }
  }
  return { ...data, shipping_warning };
}

export async function adminCreateShipment(orderId) {
  const { data, error } = await db().functions.invoke('create-shipment', { body: { order_id: orderId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}


export async function adminVerifyRefund(refundId) {
  const { data, error } = await db().functions.invoke('verify-refund', { body: { refund_id: refundId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}


export async function adminSaveReturnPolicy(policy) {
  const { data, error } = await db().rpc('admin_update_shopco_return_policy', { p_policy: policy });
  if (error) throw error;
  return data;
}

export async function adminSaveDisputePolicy(policy) {
  const { data, error } = await db().rpc('admin_update_shopco_dispute_policy', { p_policy: policy });
  if (error) throw error;
  return data;
}


export async function adminCancelRefund(refundId, reason) {
  const { data, error } = await db().rpc('admin_cancel_shopco_refund', {
    p_refund_id: refundId,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}


export async function adminRetryRefund(refundId, accountNumber, bankId) {
  const { data, error } = await db().functions.invoke('retry-refund', {
    body: {
      refund_id: refundId,
      account_number: accountNumber,
      bank_id: bankId,
      currency: 'NGN',
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}
