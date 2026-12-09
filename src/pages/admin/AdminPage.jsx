import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  ADMIN_MODULES,
  adminAdjustStock,
  adminAddStock,
  adminDeleteBanner,
  adminDeleteCategory,
  adminDeleteProduct,
  adminProcessRefund,
  adminProcessCancellation,
  adminCreateShipment,
  adminResolveDispute,
  adminReopenDispute,
  adminAddDisputeInternalNote,
  adminCreateRefund,
  adminRecordManualRefund,
  adminVerifyRefund,
  adminCancelRefund,
  adminRetryRefund,
  adminSaveReturnPolicy,
  adminSaveDisputePolicy,
  adminSaveBanner,
  adminSaveHomepageContent,
  adminSaveCategory,
  adminSaveCoupon,
  adminSaveProduct,
  adminSaveSetting,
  adminSaveShipment,
  adminSaveVariant,
  adminSetAccountRole,
  adminSetPermissions,
  adminSetSupportStaff,
  adminUpdateCustomer,
  adminUpdateOrder,
  adminUpdateReturn,
  adminUpdateReview,
  getAdminSectionData,
} from '../../services/adminService.js';
import { money } from '../../services/storeService.js';
import { createAttachmentSignedUrl, uploadStoreImage } from '../../services/storageService.js';
import '../../styles/admin.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const SUPPORT_MODULES = [
  { key: 'customers.view', label: 'View relevant customer information' },
  { key: 'orders.view', label: 'View orders linked to support cases' },
  { key: 'enquiries.manage', label: 'Respond to customer enquiries' },
  { key: 'returns.manage', label: 'Review return requests' },
  { key: 'disputes.manage', label: 'Investigate disputes and reply' },
  { key: 'evidence.request', label: 'Request additional evidence' },
  { key: 'support.status.update', label: 'Update enquiry statuses' },
  { key: 'dispute.status.update', label: 'Update dispute statuses' },
];

const SECTIONS = [
  ['dashboard', 'Dashboard', 'dashboard.view'],
  ['products', 'Products', 'catalogue.manage'],
  ['categories', 'Categories', 'catalogue.manage'],
  ['inventory', 'Inventory', 'inventory.manage'],
  ['customers', 'Customers', 'customers.manage'],
  ['orders', 'Orders', 'orders.manage'],
  ['payments', 'Payments', 'payments.view'],
  ['refunds', 'Refunds', 'refunds.manage'],
  ['shipping', 'Delivery and shipping', 'shipping.manage'],
  ['returns', 'Returns', 'returns.manage'],
  ['disputes', 'Disputes and support', 'disputes.manage'],
  ['reviews', 'Product reviews', 'reviews.manage'],
  ['coupons', 'Discounts and coupons', 'discounts.manage'],
  ['homepage', 'Homepage content', 'homepage.manage'],
  ['analytics', 'Reports and analytics', 'analytics.view'],
  ['settings', 'Website settings', 'settings.manage'],
  ['admins', 'Administrators', 'admins.manage'],
];

const titleFor = (section) => SECTIONS.find(([key]) => key === section)?.[1] || 'Dashboard';
const date = (value) => value ? new Date(value).toLocaleString() : '—';
const valueOrDash = (value) => value === null || value === undefined || value === '' ? '—' : String(value);
const orderStatusLabel = (status) => status === 'paid' ? 'Confirmed' : String(status || '').replaceAll('_', ' ');

function AdminEvidenceLinks({ bucket, paths = [] }) {
  const [links, setLinks] = useState([]);
  const key = paths.join('|');
  useEffect(() => {
    let active = true;
    Promise.all(paths.map(async (path) => {
      try { return { path, url: await createAttachmentSignedUrl(bucket, path) }; }
      catch { return null; }
    })).then((rows) => { if (active) setLinks(rows.filter(Boolean)); });
    return () => { active = false; };
  }, [bucket, key]);
  return <div>{links.map((item) => <a key={item.path} href={item.url} target="_blank" rel="noreferrer">View {item.path.split('/').pop()}</a>)}</div>;
}


const ORDER_NEXT_STATUSES = {
  paid: ['confirmed', 'processing', 'ready_for_dispatch'],
  confirmed: ['processing'],
  processing: ['ready_for_dispatch', 'shipped'],
  ready_for_dispatch: ['shipped'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['returned'],
  returned: ['refund_processing'],
};
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Table({ columns, rows, empty = 'No records found.' }) {
  return <div className="admin-table-wrap"><table><thead><tr>{columns.map((column) => <th key={column.label}>{column.label}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((row, index) => <tr key={row.id || row.key || index}>{columns.map((column) => <td key={column.label}>{column.render ? column.render(row) : valueOrDash(row[column.key])}</td>)}</tr>) : <tr><td colSpan={columns.length}>{empty}</td></tr>}</tbody>
  </table></div>;
}

function Field({ label, children }) {
  return <label>{label}{children}</label>;
}

export default function AdminPage({ section: initialSection = 'dashboard' }) {
  const params = useParams();
  const section = params.section || initialSection;
  const { user, adminPermissions } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [edit, setEdit] = useState(null);
  const [permissionDrafts, setPermissionDrafts] = useState({});
  const [supportPermissionDrafts, setSupportPermissionDrafts] = useState({});

  const refresh = useCallback(async () => {
    const requiredPermission = SECTIONS.find(([key]) => key === section)?.[2];
    if (!adminPermissions.includes('*') && !adminPermissions.includes(requiredPermission)) {
      setData(null);
      setNotice('Your administrator account does not have permission to access this section.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await getAdminSectionData(section));
    } catch (error) {
      setNotice(error.message || 'Administrator data could not be loaded.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [section, adminPermissions]);

  useEffect(() => {
    setNotice('');
    setEdit(null);
    refresh();
  }, [refresh]);

  const act = async (callback, successMessage) => {
    setBusy(true);
    setNotice('');
    try {
      const result = await callback();
      setNotice(result?.shipping_warning ? successMessage + ' ' + result.shipping_warning : successMessage);
      await refresh();
    } catch (error) {
      setNotice(error.message || 'The operation could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const customers = useMemo(() => data?.customers || [], [data]);
  const orders = useMemo(() => data?.orders || [], [data]);

  const saveProduct = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const shippingWeightKg = Number(form.get('shipping_weight_kg') || 0.5);
    if (!Number.isFinite(shippingWeightKg) || shippingWeightKg <= 0) {
      setNotice('Shipping weight must be greater than zero kilograms.');
      return;
    }
    let colorImages;
    try {
      colorImages = JSON.parse(String(form.get('color_images') || '{}'));
      if (!colorImages || Array.isArray(colorImages) || typeof colorImages !== 'object') throw new Error();
    } catch {
      setNotice('Colour image gallery must be valid JSON using colour hex codes as keys and image paths or arrays as values.');
      return;
    }
    const payload = {
      ...(edit?.id ? { id: edit.id } : {}),
      name,
      slug: slugify(String(form.get('slug') || name)),
      description: String(form.get('description') || ''),
      category_id: String(form.get('category_id') || '') || null,
      price: Number(form.get('price')),
      compare_at_price: String(form.get('compare_at_price') || '') ? Number(form.get('compare_at_price')) : null,
      shipping_weight_kg: shippingWeightKg,
      currency: 'NGN',
      image_url: String(form.get('image_url') || ''),
      color_images: colorImages,
      active: form.get('active') === 'on',
      featured: form.get('featured') === 'on',
    };
    act(async () => { await adminSaveProduct(payload); setEdit(null); }, 'Product saved to Supabase.');
  };

  const saveCategory = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    act(async () => {
      await adminSaveCategory({
        ...(edit?.id ? { id: edit.id } : {}),
        name,
        slug: slugify(String(form.get('slug') || name)),
        description: String(form.get('description') || ''),
        active: form.get('active') === 'on',
      });
      setEdit(null);
    }, 'Category saved to Supabase.');
  };

  const saveCoupon = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    act(async () => {
      await adminSaveCoupon({
        ...(edit?.id ? { id: edit.id } : {}),
        code: String(form.get('code')),
        description: String(form.get('description') || ''),
        discount_type: String(form.get('discount_type')),
        discount_value: Number(form.get('discount_value')),
        minimum_order_amount: Number(form.get('minimum_order_amount') || 0),
        maximum_discount_amount: String(form.get('maximum_discount_amount') || '') ? Number(form.get('maximum_discount_amount')) : null,
        usage_limit: String(form.get('usage_limit') || '') ? Number(form.get('usage_limit')) : null,
        usage_per_customer: Number(form.get('usage_per_customer') || 1),
        active: form.get('active') === 'on',
        starts_at: String(form.get('starts_at') || '') || null,
        expires_at: String(form.get('expires_at') || '') || null,
      });
      setEdit(null);
    }, 'Coupon saved.');
  };

  const saveBanner = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    act(async () => {
      const bannerFile = form.get('banner_image');
      const uploadedImage = bannerFile instanceof File && bannerFile.size ? await uploadStoreImage(bannerFile, 'homepage') : null;
      await adminSaveBanner({
        ...(edit?.id ? { id: edit.id } : {}),
        title: String(form.get('title')),
        subtitle: String(form.get('subtitle') || ''),
        image_url: uploadedImage?.url || String(form.get('image_url') || ''),
        link_url: String(form.get('link_url') || ''),
        placement: String(form.get('placement')),
        sort_order: Number(form.get('sort_order') || 0),
        active: form.get('active') === 'on',
        starts_at: String(form.get('starts_at') || '') || null,
        ends_at: String(form.get('ends_at') || '') || null,
      });
      setEdit(null);
    }, 'Promotional content saved.');
  };

  const renderDashboard = () => {
    const products = data?.products || [];
    const payments = data?.payments || [];
    const inventory = data?.inventory || [];
    const paidOrders = orders.filter((order) => ['paid', 'processing', 'shipped', 'delivered'].includes(order.status));
    const revenue = payments.filter((payment) => payment.status === 'success').reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const lowStock = inventory.filter((item) => item.quantity_on_hand - item.quantity_reserved <= item.reorder_level);
    return <>
      <div className="admin-stats">
        {[['Products', products.length], ['Orders', orders.length], ['Customers', customers.length], ['Paid revenue', money(revenue)]].map(([label, value]) => <article key={label}>{label}<strong>{value}</strong></article>)}
      </div>
      <div className="admin-stats">
        {[['Paid / active orders', paidOrders.length], ['Successful payments', payments.filter((p) => p.status === 'success').length], ['Low-stock items', lowStock.length], ['Active catalogue', products.filter((p) => p.active).length]].map(([label, value]) => <article key={label}>{label}<strong>{value}</strong></article>)}
      </div>
      <h2>Recent orders</h2>
      <Table columns={[
        { label: 'Order', render: (row) => row.order_number },
        { label: 'Customer', render: (row) => row.customer_name },
        { label: 'Total', render: (row) => money(row.total) },
        { label: 'Status', key: 'status' },
        { label: 'Date', render: (row) => date(row.created_at) },
      ]} rows={orders.slice(0, 8)} />
      <h2>Stock requiring attention</h2>
      <Table columns={[
        { label: 'Product', render: (row) => row.products?.name },
        { label: 'On hand', key: 'quantity_on_hand' },
        { label: 'Reserved', key: 'quantity_reserved' },
        { label: 'Reorder at', key: 'reorder_level' },
      ]} rows={lowStock} />
    </>;
  };

  const renderProducts = () => <>
    <button className="admin-primary" onClick={() => setEdit({})}>Add product</button>
    {edit && !edit.variantEdit && <form className="admin-form" onSubmit={saveProduct}>
      <h2>{edit.id ? 'Edit product' : 'New product'}</h2>
      <Field label="Product name"><input name="name" defaultValue={edit.name || ''} required /></Field>
      <Field label="Slug"><input name="slug" defaultValue={edit.slug || ''} placeholder="Generated from product name" /></Field>
      <Field label="Category"><select name="category_id" defaultValue={edit.category_id || ''}><option value="">Uncategorised</option>{(data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Price (NGN)"><input name="price" type="number" min="0" step="0.01" defaultValue={edit.price ?? ''} required /></Field>
      <Field label="Compare-at price (NGN)"><input name="compare_at_price" type="number" min="0" step="0.01" defaultValue={edit.compare_at_price ?? ''} /></Field>
      <Field label="Shipping weight (kg)"><input name="shipping_weight_kg" type="number" min="0.001" step="0.001" defaultValue={edit.shipping_weight_kg ?? 0.5} required /><small>Used by Shipbubble to calculate delivery rates. Enter the packed weight per item.</small></Field>
      <Field label="Image URL"><input name="image_url" defaultValue={edit.image_url || ''} /></Field>
      <Field label="Colour-specific image galleries (JSON)">
        <textarea name="color_images" rows="6" defaultValue={JSON.stringify(edit.color_images || {}, null, 2)} placeholder={'{"#111111":["/images/black-front.png","/images/black-back.png"],"#ffffff":["/images/white-front.png"]}'} />
        <small>Use each colour swatch hex code as a key. Values can be one image path or an array of image paths from public/images or uploaded image URLs.</small>
      </Field>
      <Field label="Description"><textarea name="description" rows="3" defaultValue={edit.description || ''} /></Field>
      <label className="admin-check"><input name="active" type="checkbox" defaultChecked={edit.active ?? true} /> Published</label>
      <label className="admin-check"><input name="featured" type="checkbox" defaultChecked={edit.featured ?? false} /> Featured product</label>
      <button className="admin-primary" disabled={busy}>Save product</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    {edit?.variantEdit && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      act(async () => {
        await adminSaveVariant({
          ...(edit.variantId ? { id: edit.variantId } : {}),
          product_id: edit.product_id,
          size: String(form.get('size') || '') || null,
          color: String(form.get('color') || '') || null,
          sku: String(form.get('sku') || '') || null,
          price: String(form.get('price') || '') ? Number(form.get('price')) : null,
          active: form.get('active') === 'on',
        });
        setEdit(null);
      }, 'Product variant saved.');
    }}>
      <h2>Manage variant: {edit.productName}</h2>
      <Field label="Size"><input name="size" defaultValue={edit.size || ''} placeholder="Small, Medium, Large..." /></Field>
      <Field label="Colour"><input name="color" defaultValue={edit.color || ''} placeholder="Colour name or hex value" /></Field>
      <Field label="SKU"><input name="sku" defaultValue={edit.sku || ''} /></Field>
      <Field label="Variant price (NGN, optional)"><input name="price" type="number" min="0" step="0.01" defaultValue={edit.price ?? ''} /></Field>
      <label className="admin-check"><input type="checkbox" name="active" defaultChecked={edit.active ?? true} /> Active</label>
      <button className="admin-primary" disabled={busy}>Save variant</button>
      <button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data?.products || []} columns={[
      { label: 'Product', render: (p) => <><strong>{p.name}</strong><small>{p.slug}</small></> },
      { label: 'Category', render: (p) => p.categories?.name || '—' },
      { label: 'Price', render: (p) => money(p.price) },
      { label: 'Variants', render: (p) => <div>{(p.product_variants || []).map((v) => <div key={v.id}>{[v.size, v.color].filter(Boolean).join(' / ') || v.sku || 'Standard'} <button onClick={() => setEdit({ variantEdit: true, variantId: v.id, product_id: p.id, productName: p.name, ...v })}>Edit</button></div>)}{!p.product_variants?.length && 'No variants'}</div> },
      { label: 'Status', render: (p) => p.active ? 'Published' : 'Hidden' },
      { label: 'Actions', render: (p) => <><button onClick={() => setEdit(p)}>Edit</button><button onClick={() => setEdit({ variantEdit: true, product_id: p.id, productName: p.name })}>Add variant</button><button onClick={() => act(() => adminDeleteProduct(p.id), 'Product deleted.')}>Delete</button></> },
    ]} />
  </>;

  const renderCategories = () => <>
    <button className="admin-primary" onClick={() => setEdit({})}>Add category</button>
    {edit && <form className="admin-form" onSubmit={saveCategory}>
      <Field label="Category name"><input name="name" defaultValue={edit.name || ''} required /></Field>
      <Field label="Slug"><input name="slug" defaultValue={edit.slug || ''} /></Field>
      <Field label="Description"><textarea name="description" defaultValue={edit.description || ''} /></Field>
      <label className="admin-check"><input type="checkbox" name="active" defaultChecked={edit.active ?? true} /> Visible in storefront</label>
      <button className="admin-primary" disabled={busy}>Save category</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data || []} columns={[
      { label: 'Category', key: 'name' }, { label: 'Slug', key: 'slug' },
      { label: 'Status', render: (c) => c.active ? 'Active' : 'Hidden' },
      { label: 'Actions', render: (c) => <><button onClick={() => setEdit(c)}>Edit</button><button onClick={() => act(() => adminDeleteCategory(c.id), 'Category deleted.')}>Delete</button></> },
    ]} />
  </>;

  const renderInventory = () => {
    const items = data?.items || [];
    const movements = data?.movements || [];
    const lowStock = items.filter((item) => item.quantity_on_hand - item.quantity_reserved <= item.reorder_level && item.quantity_on_hand - item.quantity_reserved > 0);
    const outOfStock = items.filter((item) => item.quantity_on_hand - item.quantity_reserved <= 0);
    return <>
      <div className="admin-stats">
        {[['Inventory lines', items.length], ['Low stock', lowStock.length], ['Out of stock', outOfStock.length], ['Reserved units', items.reduce((sum, item) => sum + Number(item.quantity_reserved || 0), 0)]].map(([label, value]) => <article key={label}>{label}<strong>{value}</strong></article>)}
      </div>
      <h2>Low-stock alerts</h2>
      <Table rows={lowStock} columns={[
        { label: 'Product / variation', render: (i) => <><strong>{i.products?.name}</strong><small>{i.product_variants?.size || 'Standard'} · {i.product_variants?.color || 'Any colour'}</small></> },
        { label: 'Available', render: (i) => i.quantity_on_hand - i.quantity_reserved },
        { label: 'Threshold', key: 'reorder_level' },
      ]} empty="No low-stock products." />
      <h2>Out-of-stock products</h2>
      <Table rows={outOfStock} columns={[
        { label: 'Product / variation', render: (i) => <><strong>{i.products?.name}</strong><small>{i.product_variants?.size || 'Standard'} · {i.product_variants?.color || 'Any colour'}</small></> },
        { label: 'On hand', key: 'quantity_on_hand' }, { label: 'Reserved', key: 'quantity_reserved' },
      ]} empty="No out-of-stock products." />
      <div className="admin-record">
        <h2>Stock by product and variation</h2>
        <p>Available stock is on-hand quantity minus active reservations. Stock cannot be reduced below the reserved quantity.</p>
        <Table rows={items} columns={[
          { label: 'Product / variation', render: (i) => <><strong>{i.products?.name}</strong><small>{i.product_variants?.size || 'Standard'} · {i.product_variants?.color || 'Any colour'}{i.product_variants?.sku ? ' · ' + i.product_variants.sku : ''}</small></> },
          { label: 'On hand', key: 'quantity_on_hand' },
          { label: 'Reserved', key: 'quantity_reserved' },
          { label: 'Available', render: (i) => i.quantity_on_hand - i.quantity_reserved },
          { label: 'Low-stock threshold', key: 'reorder_level' },
          { label: 'Last updated', render: (i) => date(i.updated_at) },
          { label: 'Actions', render: (i) => <><button onClick={() => setEdit({ ...i, stockAdd: true })}>Add stock</button><button onClick={() => setEdit({ ...i, stockEdit: true })}>Update stock</button></> },
        ]} />
      </div>
      {edit?.stockAdd && <form className="admin-form" onSubmit={(event) => {
        event.preventDefault(); const form = new FormData(event.currentTarget);
        act(() => adminAddStock({ inventoryId: edit.id, quantity: form.get('quantity'), reorderLevel: form.get('reorder_level'), reason: form.get('reason') }), 'New stock received and movement logged.');
        setEdit(null);
      }}>
        <h2>Add stock: {edit.products?.name}</h2>
        <p>Current on-hand quantity: {edit.quantity_on_hand}</p>
        <Field label="Quantity received"><input name="quantity" type="number" min="1" step="1" required /></Field>
        <Field label="Low-stock threshold"><input name="reorder_level" type="number" min="0" defaultValue={edit.reorder_level} required /></Field>
        <Field label="Reason / supplier reference"><input name="reason" defaultValue="Stock received" required /></Field>
        <button className="admin-primary" disabled={busy}>Receive stock</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
      </form>}
      {edit?.stockEdit && <form className="admin-form" onSubmit={(event) => {
        event.preventDefault(); const form = new FormData(event.currentTarget);
        act(() => adminAdjustStock({ inventoryId: edit.id, quantity: form.get('quantity'), reorderLevel: form.get('reorder_level'), reason: form.get('reason') }), 'Inventory quantity updated and movement logged.');
        setEdit(null);
      }}>
        <h2>Update stock: {edit.products?.name}</h2>
        <Field label="New quantity on hand"><input name="quantity" type="number" min={edit.quantity_reserved} step="1" defaultValue={edit.quantity_on_hand} required /></Field>
        <Field label="Low-stock threshold"><input name="reorder_level" type="number" min="0" defaultValue={edit.reorder_level} required /></Field>
        <Field label="Reason"><input name="reason" defaultValue="Administrator stock adjustment" required /></Field>
        <button className="admin-primary" disabled={busy}>Save stock update</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
      </form>}
      <h2>Inventory movement history</h2>
      <Table rows={movements} columns={[
        { label: 'Date', render: (m) => date(m.created_at) },
        { label: 'Product / variation', render: (m) => <><strong>{m.inventory?.products?.name || 'Product'}</strong><small>{m.inventory?.product_variants?.size || 'Standard'} · {m.inventory?.product_variants?.color || 'Any colour'}</small></> },
        { label: 'Movement', render: (m) => String(m.movement_type || '').replaceAll('_', ' ') },
        { label: 'Quantity change', render: (m) => (m.quantity_change > 0 ? '+' : '') + m.quantity_change },
        { label: 'Reason', key: 'reason' },
        { label: 'Reference', render: (m) => m.reference_type === 'order' ? m.reference_id : '—' },
      ]} empty="No stock movements recorded yet." />
    </>;
  };

  const renderCustomers = () => <Table rows={data || []} columns={[
    { label: 'Customer', render: (c) => <><strong>{c.full_name || 'Customer'}</strong><small>{c.email}</small></> },
    { label: 'Phone', key: 'phone' }, { label: 'Joined', render: (c) => date(c.created_at) },
    { label: 'Actions', render: (c) => <button onClick={() => setEdit(c)}>Edit details</button> },
  ]} />;

  const renderOrders = () => <>
    <Table rows={data || []} columns={[
      { label: 'Order', render: (o) => <><strong>{o.order_number}</strong><small>{date(o.created_at)}</small></> },
      { label: 'Customer', render: (o) => <><strong>{o.customer_name}</strong><small>{o.email}</small></> },
      { label: 'Items', render: (o) => (o.order_items || []).map((i) => i.product_name + ' × ' + i.quantity).join(', ') },
      { label: 'Total', render: (o) => money(o.total) },
      { label: 'Status', render: (o) => {
        const next = ORDER_NEXT_STATUSES[o.status] || [];
        return next.length ? <select value="" onChange={(e) => {
          const status = e.target.value;
          if (status) act(() => adminUpdateOrder(o.id, { status, note: 'Updated from order management.' }), 'Order status updated.');
        }}><option value="">Move from {orderStatusLabel(o.status)}</option>{next.map((status) => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select> : orderStatusLabel(o.status);
      } },
      { label: 'Shipment', render: (o) => {
        const shipment = o.shipments?.find((item) => item.provider === 'shipbubble');
        return shipment ? <><strong>{shipment.status.replaceAll('_',' ')}</strong><small>{shipment.tracking_number || shipment.provider_order_id || 'Tracking pending'}</small></> :
          ['paid','confirmed','processing','ready_for_dispatch'].includes(o.status)
            ? <button disabled={busy} onClick={() => act(() => adminCreateShipment(o.id), 'Shipbubble shipment booking completed.')}>Create / retry Shipbubble label</button>
            : 'Not booked';
      } },
      { label: 'Cancellation', render: (o) => {
        const request = o.cancellation_requests?.[0];
        return request?.status === 'requested'
          ? <button onClick={() => setEdit({ cancellationEdit: true, cancellation: request, order: o })}>Review request</button>
          : request?.status || '—';
      } },
    ]} />
    {edit?.cancellationEdit && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      const decision = String(form.get('decision'));
      act(() => adminProcessCancellation({
        requestId: edit.cancellation.id,
        decision,
        note: String(form.get('admin_note') || ''),
      }), decision === 'approve' ? 'Cancellation approved. If payment was captured, a Paystack refund has been submitted automatically.' : 'Cancellation request rejected.');
      setEdit(null);
    }}>
      <h2>Cancellation request · {edit.order.order_number}</h2>
      <p>{edit.cancellation.reason} {edit.cancellation.details || ''}</p>
      <Field label="Decision"><select name="decision"><option value="approve">Approve cancellation</option><option value="reject">Reject cancellation</option></select></Field>
      <Field label="Administrator note"><textarea name="admin_note" rows="3" /></Field>
      <button className="admin-primary" disabled={busy}>Submit decision</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
  </>;

  const renderPayments = () => <Table rows={data || []} columns={[
    { label: 'Payment', render: (p) => <><strong>{p.reference}</strong><small>{p.provider}</small></> },
    { label: 'Order', render: (p) => p.orders?.order_number },
    { label: 'Customer', render: (p) => p.orders?.email },
    { label: 'Amount', render: (p) => money(p.amount) },
    { label: 'Status', key: 'status' }, { label: 'Paid at', render: (p) => date(p.paid_at) },
  ]} />;

  const renderRefunds = () => <>
    <button className="admin-primary" onClick={() => setEdit({ refundCreate: true })}>Create refund request</button>
    {edit?.refundCreate && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      act(async () => {
        await adminCreateRefund({
          orderId: String(form.get('order_id')),
          amount: Number(form.get('amount')),
          reason: String(form.get('reason')),
          refundType: String(form.get('refund_type')),
          resolutionType: String(form.get('resolution_type') || ''),
          returnId: String(form.get('return_id') || ''),
          disputeId: String(form.get('dispute_id') || ''),
          orderItemId: String(form.get('order_item_id') || ''),
        });
        setEdit(null);
      }, 'Refund request created. It is ready for controlled processing.');
    }}>
      <h2>Create a refund</h2>
      <Field label="Paid order"><select name="order_id" required defaultValue=""><option value="">Select an order</option>{(data?.orders || []).filter((o) => (o.payments || []).some((p) => ['success','partially_refunded'].includes(p.status))).map((o) => <option key={o.id} value={o.id}>{o.order_number} · {o.customer_name} · {money(o.total)}</option>)}</select></Field>
      <Field label="Refund amount (NGN)"><input name="amount" type="number" min="0.01" step="0.01" required /></Field>
      <Field label="Refund scenario"><select name="refund_type"><option value="order">Full order / order refund</option><option value="partial">Partial order refund</option><option value="product">Specific product</option><option value="return">Approved return</option><option value="dispute">Approved dispute</option><option value="cancellation">Approved cancellation</option><option value="manual">Manual alternative</option></select></Field>
      <Field label="Specific purchased item (for product or return refunds)"><select name="order_item_id" defaultValue=""><option value="">Not applicable</option>{(data?.orders || []).flatMap((order) => (order.order_items || []).map((item) => <option key={item.id} value={item.id}>{order.order_number} · {item.product_name} × {item.quantity}</option>))}</select></Field>
      <Field label="Related approved return"><select name="return_id" defaultValue=""><option value="">Not linked</option>{(data?.returns || []).map((item) => <option key={item.id} value={item.id}>{item.orders?.order_number} · {item.reason} · {item.status}</option>)}</select></Field>
      <Field label="Related dispute"><select name="dispute_id" defaultValue=""><option value="">Not linked</option>{(data?.disputes || []).map((item) => <option key={item.id} value={item.id}>{item.orders?.order_number} · {item.subject}</option>)}</select></Field>
      <Field label="Resolution type"><select name="resolution_type"><option value="">Not specified</option><option value="full_refund">Full refund</option><option value="partial_refund">Partial refund</option><option value="replacement">Replacement</option><option value="return_and_refund">Return and refund</option><option value="other">Other</option></select></Field>
      <Field label="Reason"><textarea name="reason" rows="3" required /></Field>
      <button className="admin-primary" disabled={busy}>Create refund request</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    {edit?.retryRefund && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      act(() => adminRetryRefund(edit.refund.id, String(form.get('account_number')), String(form.get('bank_id'))), 'Bank details were sent securely to Paystack. Check the provider status before completing the refund.');
      setEdit(null);
    }}>
      <h2>Retry Paystack refund · {edit.refund.orders?.order_number}</h2>
      <p>Paystack marked this refund as needing attention. Enter the customer's bank details to retry it. These details are sent to Paystack and are not stored by SHOP.CO.</p>
      <Field label="Customer bank account number"><input name="account_number" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" required /></Field>
      <Field label="Paystack bank ID"><input name="bank_id" inputMode="numeric" pattern="[0-9]+" required /></Field>
      <Field label="Currency"><input value="NGN" readOnly /></Field>
      <button className="admin-primary" disabled={busy}>Retry with Paystack</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    {edit?.manualRefund && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      act(() => adminRecordManualRefund({
        refundId: edit.refund.id,
        method: String(form.get('method')),
        reference: String(form.get('reference')),
        notes: String(form.get('notes') || ''),
      }), 'Manual refund recorded with its transaction reference.');
      setEdit(null);
    }}>
      <h2>Record alternative refund · {edit.refund.orders?.order_number}</h2>
      <p>Use only after the funds have actually been returned to the customer. This records the external transaction; it does not transfer money.</p>
      <Field label="Refund method"><input name="method" placeholder="Bank transfer, wallet..." required /></Field>
      <Field label="Transaction reference"><input name="reference" required /></Field>
      <Field label="Notes"><textarea name="notes" rows="3" /></Field>
      <button className="admin-primary" disabled={busy}>Record completed manual refund</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data?.refunds || []} columns={[
      { label: 'Order', render: (r) => r.orders?.order_number },
      { label: 'Customer', render: (r) => r.orders?.email },
      { label: 'Amount', render: (r) => money(r.amount) },
      { label: 'Type / reason', render: (r) => <>{r.refund_type || 'order'}<small>{r.reason}</small></> },
      { label: 'Provider / reference', render: (r) => <>{r.provider}<small>{r.provider_reference || r.manual_reference || r.payments?.reference || '—'}</small></> },
      { label: 'Status', render: (r) => r.status === 'succeeded' ? 'Successful' : r.status === 'needs_attention' ? 'Needs attention' : r.status },
      { label: 'Actions', render: (r) => <>
        {['requested','failed'].includes(r.status) && <button disabled={busy} onClick={() => act(() => adminProcessRefund(r.id), r.status === 'failed' ? 'Refund retry was submitted to Paystack.' : 'Refund processing was submitted to Paystack.')}>{r.status === 'failed' ? 'Retry Paystack' : 'Process with Paystack'}</button>}
        {['requested','failed','needs_attention'].includes(r.status) && <button disabled={busy} onClick={() => setEdit({ manualRefund: true, refund: r })}>Record manual alternative</button>}
        {r.status === 'needs_attention' && <button disabled={busy} onClick={() => setEdit({ retryRefund: true, refund: r })}>Retry with bank details</button>}
        {['requested','failed'].includes(r.status) && <button disabled={busy} onClick={() => {
          const reason = window.prompt('Why should this unprocessed refund request be cancelled?');
          if (reason?.trim()) act(() => adminCancelRefund(r.id, reason), 'Refund request cancelled.');
        }}>Cancel request</button>}
        {['pending','processing','failed','needs_attention'].includes(r.status) && r.provider !== 'manual' && r.provider_reference && <button disabled={busy} onClick={() => act(() => adminVerifyRefund(r.id), 'Paystack refund status checked.')}>Verify Paystack status</button>}
      </> },
    ]} />
  </>;

  const renderShipping = () => <>
    <button className="admin-primary" onClick={() => setEdit({})}>Create shipment</button>
    {edit && <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      const payload = {
        ...(edit.id ? { id: edit.id } : {}),
        order_id: String(form.get('order_id')),
        carrier: String(form.get('carrier') || ''),
        tracking_number: String(form.get('tracking_number') || ''),
        tracking_url: String(form.get('tracking_url') || ''),
        status: String(form.get('status')),
        estimated_delivery_at: String(form.get('estimated_delivery_at') || '') || null,
        notes: String(form.get('notes') || ''),
      };
      act(async () => { await adminSaveShipment(payload); setEdit(null); }, 'Shipment information saved.');
    }}>
      <Field label="Order"><select name="order_id" defaultValue={edit.order_id || ''} required><option value="">Choose order</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.order_number} — {o.customer_name}</option>)}</select></Field>
      <Field label="Carrier"><input name="carrier" defaultValue={edit.carrier || ''} /></Field>
      <Field label="Tracking number"><input name="tracking_number" defaultValue={edit.tracking_number || ''} /></Field>
      <Field label="Tracking URL"><input name="tracking_url" type="url" defaultValue={edit.tracking_url || ''} /></Field>
      <Field label="Shipment status"><select name="status" defaultValue={edit.status || 'pending'}>{['pending','processing','confirmed','picked_up','shipped','in_transit','out_for_delivery','delivered','completed','failed','returned','cancelled'].map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Estimated delivery"><input name="estimated_delivery_at" type="datetime-local" /></Field>
      <Field label="Notes"><textarea name="notes" defaultValue={edit.notes || ''} /></Field>
      <button className="admin-primary" disabled={busy}>Save shipment</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data?.shipments || []} columns={[
      { label: 'Order', render: (s) => s.orders?.order_number },
      { label: 'Customer', render: (s) => s.orders?.email },
      { label: 'Carrier / tracking', render: (s) => <>{s.carrier}<small>{s.tracking_number}</small></> },
      { label: 'Status', key: 'status' }, { label: 'ETA', render: (s) => date(s.estimated_delivery_at) },
      { label: 'Action', render: (s) => <button onClick={() => setEdit(s)}>Edit</button> },
    ]} />
  </>;

  const renderReturns = () => <>
    <form className="admin-form" onSubmit={(event) => {
      event.preventDefault();
      try {
        const policy = JSON.parse(String(new FormData(event.currentTarget).get('policy')));
        act(() => adminSaveReturnPolicy(policy), 'Return policy saved. Product pages, checkout and return eligibility now use these settings.');
      } catch (error) { setNotice(error.message || 'Enter valid return policy JSON.'); }
    }}>
      <h2>Return policy configuration</h2>
      <p>Configure eligibility, non-refundable products, condition rules, delivery costs and refund timelines. Product IDs must be Supabase product UUIDs.</p>
      <Field label="Return policy (JSON)"><textarea name="policy" rows="10" defaultValue={JSON.stringify(data?.policy || { enabled: true, return_window_days: 14, eligible_product_ids: [], non_returnable_product_ids: [], opened_or_used_eligible: false, return_shipping_paid_by: 'customer', refund_processing_days: 7, conditions: '', non_refundable_note: '' }, null, 2)} /></Field>
      <button className="admin-primary" disabled={busy}>Save return policy</button>
    </form>
    <Table rows={data?.items || []} columns={[
    { label: 'Order / item', render: (r) => <><strong>{r.orders?.order_number}</strong><small>{r.order_items?.product_name} · Qty {r.quantity || 1}</small></> },
    { label: 'Customer', render: (r) => r.orders?.email },
    { label: 'Reason / condition', render: (r) => <>{r.reason}<small>{r.item_condition || 'Condition not supplied'}</small></> },
    { label: 'Preferred resolution', key: 'preferred_resolution' },
    { label: 'Evidence', render: (r) => <AdminEvidenceLinks bucket="return-attachments" paths={r.attachment_paths || []} /> },
    { label: 'Status', key: 'status' },
    { label: 'History', render: (r) => (r.return_status_history || []).map((event) => <small key={event.id}>{event.to_status} · {date(event.created_at)}</small>) },
    { label: 'Update', render: (r) => <select value={r.status} onChange={(e) => {
      const status = e.target.value;
      const note = ['approved','rejected'].includes(status) ? window.prompt('Enter the decision explanation:') : '';
      if (['approved','rejected'].includes(status) && !note?.trim()) return;
      const carrier = status === 'awaiting_return_shipment' ? window.prompt('Return carrier (optional):') : '';
      const tracking = status === 'awaiting_return_shipment' ? window.prompt('Return tracking number (optional):') : '';
      act(() => adminUpdateReturn(r.id, {
        status,
        admin_note: note,
        return_carrier: carrier || null,
        return_tracking_number: tracking || null,
      }), 'Return request updated and customer notified.');
    }}>{['requested','under_review','approved','rejected','awaiting_return_shipment','return_in_transit','item_received','refund_processing','completed','cancelled'].map((status) => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select> },
  ]} />
  </>;

  const renderDisputes = () => <>
    <form className="admin-form" onSubmit={(event) => {
      event.preventDefault();
      try {
        const policy = JSON.parse(String(new FormData(event.currentTarget).get('policy')));
        act(() => adminSaveDisputePolicy(policy), 'Dispute submission policy saved.');
      } catch (error) { setNotice(error.message || 'Enter valid dispute policy JSON.'); }
    }}>
      <h2>Dispute submission policy</h2>
      <p>Configure the submission deadline for delivered orders and non-delivery claims.</p>
      <Field label="Dispute policy (JSON)"><textarea name="policy" rows="7" defaultValue={JSON.stringify(data?.policy || { enabled: true, submission_window_days: 30, non_delivery_deadline_days: 45, refund_processing_days: 7 }, null, 2)} /></Field>
      <button className="admin-primary" disabled={busy}>Save dispute policy</button>
    </form>
    <Table rows={data?.items || []} columns={[
    { label: 'Order / issue', render: (d) => <><strong>{d.orders?.order_number}</strong><small>{d.category || d.subject} · {d.order_items?.product_name || 'Entire order'}</small></> },
    { label: 'Customer', render: (d) => d.orders?.email },
    { label: 'Description', key: 'description' },
    { label: 'Requested resolution', key: 'requested_resolution' },
    { label: 'Status', key: 'status' },
    { label: 'Evidence / messages', render: (d) => (d.evidence_paths || []).length + ' files · ' + (d.dispute_messages || []).length + ' messages' },
    { label: 'Actions', render: (d) => <><button onClick={() => setEdit(d)}>Investigate</button>{['resolved','rejected','closed'].includes(d.status) && <button onClick={() => {
      const reason = window.prompt('Why is this dispute being reopened?');
      if (reason?.trim()) act(() => adminReopenDispute(d.id, reason), 'Dispute reopened with an audit reason.');
    }}>Reopen</button>}</> },
  ]} />
  </>;

  const renderReviews = () => <Table rows={data || []} columns={[
    { label: 'Product', render: (r) => r.products?.name },
    { label: 'Customer', render: (r) => r.profiles?.email || r.profiles?.full_name },
    { label: 'Rating', key: 'rating' }, { label: 'Review', render: (r) => <><strong>{r.title}</strong><small>{r.body}</small></> },
    { label: 'Status', key: 'status' },
    { label: 'Moderation', render: (r) => <><button onClick={() => act(() => adminUpdateReview(r.id, { status: 'published' }), 'Review published.')}>Publish</button><button onClick={() => act(() => adminUpdateReview(r.id, { status: 'rejected' }), 'Review rejected.')}>Reject</button></> },
  ]} />;

  const renderCoupons = () => <>
    <button className="admin-primary" onClick={() => setEdit({})}>Create coupon</button>
    {edit && <form className="admin-form" onSubmit={saveCoupon}>
      <Field label="Coupon code"><input name="code" defaultValue={edit.code || ''} required /></Field>
      <Field label="Description"><input name="description" defaultValue={edit.description || ''} /></Field>
      <Field label="Discount type"><select name="discount_type" defaultValue={edit.discount_type || 'percentage'}><option value="percentage">Percentage</option><option value="fixed">Fixed NGN amount</option></select></Field>
      <Field label="Discount value"><input name="discount_value" type="number" min="0.01" step="0.01" defaultValue={edit.discount_value || ''} required /></Field>
      <Field label="Minimum order (NGN)"><input name="minimum_order_amount" type="number" min="0" defaultValue={edit.minimum_order_amount || 0} /></Field>
      <Field label="Maximum discount (NGN)"><input name="maximum_discount_amount" type="number" min="0" defaultValue={edit.maximum_discount_amount || ''} /></Field>
      <Field label="Usage limit"><input name="usage_limit" type="number" min="1" defaultValue={edit.usage_limit || ''} /></Field>
      <Field label="Per customer"><input name="usage_per_customer" type="number" min="1" defaultValue={edit.usage_per_customer || 1} /></Field>
      <Field label="Starts at"><input name="starts_at" type="datetime-local" /></Field>
      <Field label="Expires at"><input name="expires_at" type="datetime-local" /></Field>
      <label className="admin-check"><input name="active" type="checkbox" defaultChecked={edit.active ?? true} /> Active</label>
      <button className="admin-primary" disabled={busy}>Save coupon</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data || []} columns={[
      { label: 'Code', key: 'code' }, { label: 'Discount', render: (c) => c.discount_type === 'percentage' ? c.discount_value + '%' : money(c.discount_value) },
      { label: 'Usage', render: (c) => c.usage_count + ' / ' + (c.usage_limit || '∞') },
      { label: 'Expiry', render: (c) => date(c.expires_at) }, { label: 'Status', render: (c) => c.active ? 'Active' : 'Inactive' },
      { label: 'Edit', render: (c) => <button onClick={() => setEdit(c)}>Edit</button> },
    ]} />
  </>;

  const renderHomepage = () => <>
    <section className="admin-record">
      <h2>Homepage layout and content</h2>
      <p>Manage the store logo, announcement, navigation, search, hero, product sections, testimonials, newsletter and footer. Edit the JSON below and keep its structure valid.</p>
      <form className="admin-form" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        let content;
        try {
          content = JSON.parse(String(form.get('homepage_content') || '{}'));
          if (!content || Array.isArray(content) || typeof content !== 'object') throw new Error();
        } catch {
          setNotice('Homepage content must be valid JSON. Check the commas, quotes and brackets.');
          return;
        }
        act(() => adminSaveHomepageContent(content, form.get('published') === 'on'), 'Homepage content saved.');
      }}>
        <Field label="Homepage content configuration (JSON)">
          <textarea name="homepage_content" rows="26" defaultValue={JSON.stringify(data?.content?.content || {}, null, 2)} spellCheck="false" />
        </Field>
        <label className="admin-check"><input name="published" type="checkbox" defaultChecked={data?.content?.published ?? true} /> Publish content on the storefront</label>
        <button className="admin-primary" disabled={busy}>Save homepage content</button>
      </form>
    </section>
    <h2>Product IDs for homepage curation</h2>
    <p>Copy a product ID into the product_ids array for Featured, New Arrivals, Best Sellers or Recommended. Leave the array empty to use the automatic selection.</p>
    <Table rows={data?.products || []} columns={[
      { label: 'Product', key: 'name' },
      { label: 'Product ID', key: 'id' },
      { label: 'Price', render: (product) => money(product.price) },
      { label: 'Status', render: (product) => product.active ? 'Published' : 'Hidden' },
    ]} />
    <h2>Promotional banners</h2>
    <button className="admin-primary" onClick={() => setEdit({})}>Add promotional banner</button>
    {edit && <form className="admin-form" onSubmit={saveBanner}>
      <Field label="Banner title"><input name="title" defaultValue={edit.title || ''} required /></Field>
      <Field label="Subtitle"><input name="subtitle" defaultValue={edit.subtitle || ''} /></Field>
      <Field label="Image URL"><input name="image_url" defaultValue={edit.image_url || ''} /></Field>
      <Field label="Upload banner image"><input name="banner_image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" /></Field>
      <Field label="Destination URL"><input name="link_url" defaultValue={edit.link_url || ''} /></Field>
      <Field label="Placement"><select name="placement" defaultValue={edit.placement || 'homepage_hero'}><option value="homepage_hero">Homepage hero</option><option value="announcement">Announcement</option><option value="promotion">Promotion</option></select></Field>
      <Field label="Display order"><input name="sort_order" type="number" defaultValue={edit.sort_order || 0} /></Field>
      <Field label="Starts at"><input name="starts_at" type="datetime-local" /></Field>
      <Field label="Ends at"><input name="ends_at" type="datetime-local" /></Field>
      <label className="admin-check"><input name="active" type="checkbox" defaultChecked={edit.active ?? true} /> Active</label>
      <button className="admin-primary" disabled={busy}>Save banner</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
    </form>}
    <Table rows={data?.banners || []} columns={[
      { label: 'Banner', render: (b) => <><strong>{b.title}</strong><small>{b.placement}</small></> },
      { label: 'Image', render: (b) => b.image_url ? <a href={b.image_url} target="_blank" rel="noreferrer">View image</a> : '—' },
      { label: 'Schedule', render: (b) => date(b.starts_at) + ' – ' + date(b.ends_at) },
      { label: 'Status', render: (b) => b.active ? 'Active' : 'Hidden' },
      { label: 'Actions', render: (b) => <><button onClick={() => setEdit(b)}>Edit</button><button onClick={() => act(() => adminDeleteBanner(b.id), 'Banner deleted.')}>Delete</button></> },
    ]} />
    <h2>Newsletter subscribers</h2>
    <Table rows={data?.subscribers || []} columns={[
      { label: 'Email address', key: 'email' },
      { label: 'Status', key: 'status' },
      { label: 'Subscribed', render: (subscriber) => date(subscriber.created_at) },
    ]} />
  </>;

  const renderSettings = () => <div className="admin-settings-list">{(data || []).map((setting) => <form className="admin-form" key={setting.id} onSubmit={(event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    try {
      const parsed = JSON.parse(String(form.get('setting_value')));
      act(() => adminSaveSetting(setting.id, setting.setting_key, parsed), 'Website setting saved.');
    } catch { setNotice('Enter valid JSON before saving this setting.'); }
  }}>
    <h2>{setting.setting_key}</h2><p>{setting.description}</p>
    <Field label="Setting value (JSON)"><textarea name="setting_value" rows="7" defaultValue={JSON.stringify(setting.setting_value, null, 2)} /></Field>
    <button className="admin-primary" disabled={busy}>Save setting</button>
  </form>)}</div>;

  const renderAdmins = () => <div className="admin-admin-list">
    {(data?.admins || []).map((admin) => {
      const grants = (data?.grants || []).filter((grant) => grant.user_id === admin.id).map((grant) => grant.permission_key);
      const selected = permissionDrafts[admin.id] ?? (admin.admin_permissions_configured ? grants : ADMIN_MODULES.map((module) => module.key));
      const isSelf = admin.id === user?.id;
      return <article className="admin-record" key={admin.id}>
        <h3>{admin.full_name || admin.email || 'Administrator'}</h3><p>{admin.email} · {admin.id}</p>
        <p>{admin.admin_permissions_configured ? grants.length + ' assigned module permissions' : 'Legacy administrator with full access'}</p>
        <div className="admin-permission-grid">{ADMIN_MODULES.map((module) => <label key={module.key}><input type="checkbox" checked={selected.includes(module.key)} onChange={(event) => setPermissionDrafts((current) => ({ ...current, [admin.id]: event.target.checked ? [...selected, module.key] : selected.filter((key) => key !== module.key) }))} />{module.label}</label>)}</div>
        <button disabled={busy} onClick={() => act(() => adminSetPermissions(admin.id, selected), 'Administrator permissions saved.')}>Save permissions</button>
        {!isSelf && <button disabled={busy} onClick={() => {
          if (window.confirm('Remove administrator access from this account?')) act(() => adminSetAccountRole(admin.id, 'customer'), 'Administrator access removed.');
        }}>Revoke administrator access</button>}
      </article>;
    })}
    <h2>Promote a customer to administrator</h2>
    <form className="admin-form" onSubmit={(event) => {
      event.preventDefault(); const id = String(new FormData(event.currentTarget).get('user_id'));
      const permissions = new FormData(event.currentTarget).getAll('permission');
      if (!permissions.length) { setNotice('Select at least one permission for the new administrator.'); return; }
      act(() => adminSetAccountRole(id, 'admin', permissions), 'Administrator account created with the selected permissions.');
      event.currentTarget.reset();
    }}>
      <Field label="Customer account"><select name="user_id" required defaultValue=""><option value="">Select customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.full_name || customer.email} — {customer.email}</option>)}</select></Field>
      <h3>Grant module permissions</h3>
      <div className="admin-permission-grid">{ADMIN_MODULES.map((module) => <label key={module.key}><input type="checkbox" name="permission" value={module.key} />{module.label}</label>)}</div>
      <button className="admin-primary" disabled={busy || !customers.length}>Create restricted administrator</button>
    </form>

    <h2>Support staff accounts</h2>
    {(data?.supportStaff || []).map((staff) => {
      const grants = (data?.supportGrants || []).filter((grant) => grant.user_id === staff.id).map((grant) => grant.permission_key);
      const selected = supportPermissionDrafts[staff.id] ?? grants;
      return <article className="admin-record" key={staff.id}>
        <h3>{staff.full_name || staff.email || 'Support staff'}</h3>
        <p>{staff.email} · {grants.length} support permissions</p>
        <div className="admin-permission-grid">
          {SUPPORT_MODULES.map((module) => <label key={module.key}>
            <input type="checkbox" checked={selected.includes(module.key)}
              onChange={(event) => setSupportPermissionDrafts((current) => ({
                ...current,
                [staff.id]: event.target.checked
                  ? [...selected, module.key]
                  : selected.filter((key) => key !== module.key),
              }))} />
            {module.label}
          </label>)}
        </div>
        <button disabled={busy || !selected.length} onClick={() => act(() => adminSetSupportStaff(staff.id, true, selected), 'Support permissions saved.')}>Save support permissions</button>
        <button disabled={busy} onClick={() => {
          if (window.confirm('Remove support access from this account?')) {
            act(() => adminSetSupportStaff(staff.id, false, []), 'Support access removed.');
          }
        }}>Revoke support access</button>
      </article>;
    })}

    <h2>Grant support staff access</h2>
    <form className="admin-form" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const id = String(form.get('support_user_id') || '');
      const permissions = form.getAll('support_permission');
      if (!id) { setNotice('Choose a customer account.'); return; }
      if (!permissions.length) { setNotice('Select at least one support permission.'); return; }
      act(() => adminSetSupportStaff(id, true, permissions), 'Support staff account created with the selected permissions.');
      event.currentTarget.reset();
    }}>
      <Field label="Customer account">
        <select name="support_user_id" required defaultValue="">
          <option value="">Select customer</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.full_name || customer.email} — {customer.email}</option>)}
        </select>
      </Field>
      <div className="admin-permission-grid">
        {SUPPORT_MODULES.map((module) => <label key={module.key}>
          <input type="checkbox" name="support_permission" value={module.key} />{module.label}
        </label>)}
      </div>
      <button className="admin-primary" disabled={busy || !customers.length}>Grant support access</button>
    </form>
  </div>;

  const renderAnalytics = () => {
    const paid = (data?.payments || []).filter((p) => p.status === 'success');
    const revenue = paid.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const orderCounts = (data?.orders || []).reduce((acc, order) => { acc[order.status] = (acc[order.status] || 0) + 1; return acc; }, {});
    const low = (data?.inventory || []).filter((i) => i.quantity_on_hand - i.quantity_reserved <= i.reorder_level);
    return <>
      <div className="admin-stats">
        {[['Total orders', data?.orders?.length || 0], ['Successful payments', paid.length], ['Gross collected', money(revenue)], ['Low stock lines', low.length]].map(([label, value]) => <article key={label}>{label}<strong>{value}</strong></article>)}
      </div>
      <h2>Orders by status</h2><Table rows={Object.entries(orderCounts).map(([status, count]) => ({ id: status, status, count }))} columns={[{ label: 'Status', key: 'status' }, { label: 'Orders', key: 'count' }]} />
      <h2>Low stock</h2><Table rows={low} columns={[
        { label: 'Product', render: (i) => i.products?.name }, { label: 'On hand', key: 'quantity_on_hand' },
        { label: 'Reserved', key: 'quantity_reserved' }, { label: 'Reorder level', key: 'reorder_level' },
      ]} />
      <h2>Recent audit activity</h2><Table rows={data?.logs || []} columns={[
        { label: 'Action', key: 'action' }, { label: 'Table', key: 'table_name' },
        { label: 'Record', key: 'record_id' }, { label: 'Actor', key: 'actor_id' },
        { label: 'Date', render: (log) => date(log.created_at) },
      ]} />
    </>;
  };

  const render = {
    dashboard: renderDashboard, products: renderProducts, categories: renderCategories,
    inventory: renderInventory, customers: renderCustomers, orders: renderOrders,
    payments: renderPayments, refunds: renderRefunds, shipping: renderShipping,
    returns: renderReturns, disputes: renderDisputes, reviews: renderReviews,
    coupons: renderCoupons, homepage: renderHomepage, settings: renderSettings,
    analytics: renderAnalytics, admins: renderAdmins,
  }[section];

  return <main className="admin-page">
    <header><span>SHOP.CO MANAGEMENT</span><h1>{titleFor(section)}</h1><p>Manage the store using secure Supabase-backed administrator tools.</p>
      <Link to="/">View storefront →</Link>{(adminPermissions.includes("*") || adminPermissions.includes("catalogue.manage")) && <Link to="/admin/media">Product and category image uploads →</Link>}
    </header>
    <div className="admin-layout">
      <nav aria-label="Administrator sections">{SECTIONS.filter(([, , permission]) => adminPermissions.includes('*') || adminPermissions.includes(permission)).map(([key, label]) => <Link className={section === key ? 'active' : ''} key={key} to={key === 'dashboard' ? '/admin' : '/admin/' + key}>{label}</Link>)}{(adminPermissions.includes('*') || adminPermissions.includes('catalogue.manage')) && <Link to="/admin/media">Media library</Link>}</nav>
      <section>
        {notice && <p className="admin-notice" role="status">{notice}</p>}
        {loading ? <SkeletonLoader variant="admin" label="Loading administrator data" count={6} /> : data === null ? <p>Data is unavailable. Check that your administrator account has permission to access this section and that the migration has been applied.</p> : render ? render() : <p>This administrator section is not available.</p>}
        {section === 'customers' && edit && <form className="admin-form" onSubmit={(event) => {
          event.preventDefault(); const form = new FormData(event.currentTarget);
          act(() => adminUpdateCustomer(edit.id, { full_name: String(form.get('full_name')), phone: String(form.get('phone')) }), 'Customer details updated.');
          setEdit(null);
        }}>
          <h2>Edit customer</h2><Field label="Full name"><input name="full_name" defaultValue={edit.full_name || ''} required /></Field><Field label="Phone"><input name="phone" defaultValue={edit.phone || ''} /></Field>
          <button className="admin-primary" disabled={busy}>Save customer</button><button type="button" onClick={() => setEdit(null)}>Cancel</button>
        </form>}
        {section === 'disputes' && edit && <div className="admin-form">
          <h2>Dispute investigation: {edit.orders?.order_number} · {edit.subject}</h2>
          <p>{edit.description}</p>
          <p><strong>Category:</strong> {edit.category} · <strong>Requested resolution:</strong> {edit.requested_resolution}</p>
          <p><strong>Order:</strong> {edit.orders?.status} · {money(edit.orders?.total || 0)}</p>
          {edit.orders?.shipping_address && <p><strong>Delivery address:</strong> {typeof edit.orders.shipping_address === 'string' ? edit.orders.shipping_address : JSON.stringify(edit.orders.shipping_address)}</p>}
          {(edit.orders?.payments || []).map((payment) => <p key={payment.id}>Payment: {payment.status} · {payment.reference} · {money(payment.amount)}</p>)}
          {(edit.orders?.shipments || []).map((shipment) => <p key={shipment.id}>Delivery: {shipment.status} · {shipment.tracking_number || 'No tracking'} · Delivered {date(shipment.delivered_at)}</p>)}
          <h3>Customer evidence</h3>
          <AdminEvidenceLinks bucket="customer-evidence" paths={[
            ...(edit.evidence_paths || []),
            ...((edit.dispute_messages || []).flatMap((message) => message.attachment_urls || [])),
          ]} />
          <h3>Customer conversation</h3>
          {(edit.dispute_messages || []).map((message) => <article className="admin-record" key={message.id}><small>{date(message.created_at)} · {message.sender_id === edit.user_id ? 'Customer' : 'Support'}</small><p>{message.message}</p></article>)}
          <h3>Case status history</h3>
          {(edit.dispute_status_history || []).map((event) => <p key={event.id}><small>{event.from_status || 'Created'} → {event.to_status} · {date(event.created_at)} · {event.note || ''}</small></p>)}
          <h3>Internal investigation notes (staff only)</h3>
          {(edit.dispute_internal_notes || []).map((note) => <p key={note.id}><small>{date(note.created_at)}</small> {note.note}</p>)}
          <button type="button" disabled={busy} onClick={() => {
            const note = window.prompt('Add a staff-only investigation note:');
            if (note?.trim()) act(() => adminAddDisputeInternalNote(edit.id, note), 'Internal investigation note saved.');
          }}>Add internal note</button>
          <form className="admin-form" onSubmit={(event) => {
            event.preventDefault(); const form = new FormData(event.currentTarget);
            act(() => adminResolveDispute({
              disputeId: edit.id,
              status: String(form.get('status')),
              resolutionType: String(form.get('resolution_type') || ''),
              resolution: String(form.get('resolution')),
              financialImpact: Number(form.get('financial_impact') || 0),
            }), 'Dispute status and resolution saved. No refund is issued automatically.');
            setEdit(null);
          }}>
            <Field label="Dispute status"><select name="status" defaultValue={edit.status}>
              {['under_review','awaiting_customer_response','awaiting_internal_investigation','resolution_proposed','resolved','rejected','escalated','closed'].map((status) => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}
            </select></Field>
            <Field label="Resolution type"><select name="resolution_type" defaultValue={edit.resolution_type || ''}>
              <option value="">Not yet selected</option><option value="full_refund">Full refund</option><option value="partial_refund">Partial refund</option><option value="replacement">Replacement</option><option value="return_and_refund">Return and refund</option><option value="reject">Reject dispute</option><option value="other">Other resolution</option>
            </select></Field>
            <Field label="Financial impact (NGN)"><input name="financial_impact" type="number" min="0" step="0.01" defaultValue={edit.financial_impact || 0} /></Field>
            <Field label="Explanation / decision"><textarea name="resolution" rows="4" defaultValue={edit.resolution_explanation || edit.resolution || ''} required /></Field>
            <button className="admin-primary" disabled={busy}>Save dispute decision</button><button type="button" onClick={() => setEdit(null)}>Close</button>
          </form>
        </div>}
      </section>
    </div>
    <p className="admin-note">Administrator actions are protected by Supabase authentication, row-level security and database permission checks. Important actions are recorded in the audit log.</p>
  </main>;
}
