import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  getSupportWorkspace,
  addSupportDisputeInternalNote,
  replyToEnquiry,
  replyToDispute,
  requestCaseEvidence,
  updateEnquiryStatus,
  updateSupportDispute,
  updateSupportReturn,
} from '../../services/supportService.js';
import { createAttachmentSignedUrl, uploadCustomerAttachment } from '../../services/storageService.js';
import '../../styles/support.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const date = (value) => value ? new Date(value).toLocaleString() : '—';

function EvidenceLinks({ paths = [], bucket }) {
  const [links, setLinks] = useState([]);
  const serializedPaths = JSON.stringify(paths || []);
  useEffect(() => {
    let active = true;
    const selectedPaths = JSON.parse(serializedPaths);
    Promise.all(selectedPaths.map(async (path) => {
      try {
        const url = await createAttachmentSignedUrl(bucket, path);
        return { path, url };
      } catch {
        return { path, url: null };
      }
    })).then((results) => { if (active) setLinks(results); });
    return () => { active = false; };
  }, [serializedPaths, bucket]);

  if (!paths.length) return null;
  return <div className="support-evidence"><strong>Customer evidence</strong>{links.map((item) => (
    <p key={item.path}>{item.url
      ? <a href={item.url} target="_blank" rel="noreferrer">Open attachment</a>
      : 'Attachment is not available to this support account.'}</p>
  ))}</div>;
}

function CaseCard({ title, meta, children }) {
  return (
    <article className="support-case">
      <div className="support-case-heading"><div><h2>{title}</h2><p>{meta}</p></div></div>
      {children}
    </article>
  );
}

export default function SupportPage() {
  const { user, isAdmin, supportPermissions } = useAuth();
  const [section, setSection] = useState('enquiries');
  const [workspace, setWorkspace] = useState({ enquiries: [], returns: [], disputes: [], orders: [], customers: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const can = (permission) => isAdmin || supportPermissions.includes(permission);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setWorkspace(await getSupportWorkspace());
    } catch (error) {
      setNotice(error.message || 'Support cases could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const available = [
      ['enquiries', 'enquiries.manage'],
      ['returns', 'returns.manage'],
      ['disputes', 'disputes.manage'],
      ['orders', 'orders.view'],
      ['customers', 'customers.view'],
    ].filter(([, permission]) => isAdmin || supportPermissions.includes(permission));
    if (available.length && !available.some(([key]) => key === section)) {
      setSection(available[0][0]);
    }
  }, [isAdmin, supportPermissions, section]);

  const act = async (callback, success) => {
    setBusy(true);
    setNotice('');
    try {
      await callback();
      setNotice(success);
      await refresh();
    } catch (error) {
      setNotice(error.message || 'The support action could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const renderEnquiries = () => (
    <div className="support-case-list">
      {workspace.enquiries.length ? workspace.enquiries.map((item) => (
        <CaseCard key={item.id} title={item.subject} meta={`${item.name} · ${item.email} · ${date(item.created_at)}`}>
          <p>{item.message}</p>
          <p className="support-status">Status: {item.status}</p>
          {(item.contact_message_replies || []).map((reply) => (
            <div className="support-reply" key={reply.id}><small>Reply · {date(reply.created_at)}</small><p>{reply.message}</p></div>
          ))}
          {can('enquiries.manage') && <form className="support-form" onSubmit={(event) => {
            event.preventDefault();
            const message = String(new FormData(event.currentTarget).get('message') || '').trim();
            if (!message) return;
            act(() => replyToEnquiry(item.id, message), 'Reply sent to the enquiry thread.');
            event.currentTarget.reset();
          }}>
            <label>Reply to customer<textarea name="message" rows="3" required placeholder="Write a helpful response..." /></label>
            <button disabled={busy}>Send reply</button>
          </form>}
          {can('support.status.update') && <label className="support-inline-field">Enquiry status
            <select value={item.status} onChange={(event) => act(() => updateEnquiryStatus(item.id, event.target.value), 'Enquiry status updated.')}>
              {['new', 'in_progress', 'resolved'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </label>}
        </CaseCard>
      )) : <p>No customer enquiries are currently available to this support account.</p>}
    </div>
  );

  const renderReturns = () => (
    <div className="support-case-list">
      {workspace.returns.length ? workspace.returns.map((item) => (
        <CaseCard key={item.id} title={`${item.orders?.order_number || 'Order'} · ${item.reason}`} meta={`${item.orders?.customer_name || 'Customer'} · ${item.orders?.email || ''} · ${date(item.created_at)}`}>
          <p><strong>Item:</strong> {item.order_items?.product_name || '—'} · <strong>Quantity:</strong> {item.quantity || 1}</p>
          <p><strong>Reason:</strong> {item.reason} · <strong>Requested resolution:</strong> {item.preferred_resolution || 'refund'}</p>
          <p>{item.details || 'No additional details supplied.'}</p>
          {item.resolution_explanation && <p><strong>Decision explanation:</strong> {item.resolution_explanation}</p>}
          <p><strong>Return tracking:</strong> {item.return_carrier || 'Not arranged'} {item.return_tracking_number || ''}</p>
          <EvidenceLinks bucket="return-attachments" paths={[
            ...(item.attachment_paths || []),
            ...((item.support_evidence_requests || []).flatMap((request) => request.attachment_paths || [])),
          ]} />
          <p className="support-status">Status: {item.status}</p>
          {(item.return_status_history || []).map((event) => <p key={event.id}><small>{event.from_status || 'Created'} → {event.to_status} · {date(event.created_at)} {event.note || ''}</small></p>)}
          {can('returns.manage') && <div className="support-actions">
            <label>Status<select value={item.status} onChange={(event) => {
              const status = event.target.value;
              const note = ['approved','rejected'].includes(status) ? window.prompt('Enter the decision explanation:') : (item.admin_note || '');
              if (['approved','rejected'].includes(status) && !note?.trim()) return;
              const carrier = status === 'awaiting_return_shipment' ? window.prompt('Return carrier (optional):') : '';
              const tracking = status === 'awaiting_return_shipment' ? window.prompt('Return tracking number (optional):') : '';
              act(() => updateSupportReturn(item.id, status, note, carrier || '', tracking || ''), 'Return status updated.');
            }}>
              {['requested', 'under_review', 'approved', 'rejected', 'awaiting_return_shipment', 'return_in_transit', 'item_received', 'refund_processing', 'completed', 'cancelled'].map((status) => <option key={status}>{status}</option>)}
            </select></label>
            {can('evidence.request') && can('returns.manage') && <button type="button" disabled={busy} onClick={() => {
              const note = window.prompt('What additional evidence should the customer provide?');
              if (note?.trim()) act(() => requestCaseEvidence('return', item.id, note), 'Evidence request sent to the customer.');
            }}>Request evidence</button>}
          </div>}
        </CaseCard>
      )) : <p>No return requests are currently available to this support account.</p>}
    </div>
  );

  const renderDisputes = () => (
    <div className="support-case-list">
      {workspace.disputes.length ? workspace.disputes.map((item) => (
        <CaseCard key={item.id} title={`${item.orders?.order_number || 'Order'} · ${item.subject}`} meta={`${item.orders?.customer_name || 'Customer'} · ${item.orders?.email || ''} · ${date(item.created_at)}`}>
          <p>{item.description}</p>
          <p><strong>Category:</strong> {item.category || item.subject} · <strong>Requested resolution:</strong> {item.requested_resolution || '—'}</p>
          <p><strong>Order:</strong> {item.orders?.order_number} · <strong>Order status:</strong> {item.orders?.status} · <strong>Order total:</strong> {Number(item.orders?.total || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' })}</p>
          {(item.orders?.payments || []).map((payment) => <p key={payment.id}><strong>Payment:</strong> {payment.status} · {payment.reference} · {Number(payment.amount || 0).toLocaleString('en-NG', { style: 'currency', currency: payment.currency || 'NGN' })}</p>)}
          {(item.orders?.shipments || []).map((shipment) => <p key={shipment.id}><strong>Delivery:</strong> {shipment.status} · {shipment.tracking_number || 'No tracking'} · Delivered {date(shipment.delivered_at)}</p>)}
          <EvidenceLinks bucket="customer-evidence" paths={[
            ...(item.evidence_paths || []),
            ...((item.dispute_messages || []).flatMap((message) => message.attachment_urls || [])),
            ...((item.support_evidence_requests || []).flatMap((request) => request.attachment_paths || [])),
          ]} />
          <p className="support-status">Status: {item.status}</p>
          {(item.dispute_status_history || []).map((event) => <p key={event.id}><small>{event.from_status || 'Created'} → {event.to_status} · {date(event.created_at)} {event.note || ''}</small></p>)}
          {(item.dispute_internal_notes || []).map((note) => <div className="support-reply" key={note.id}><small>Internal investigation note · {date(note.created_at)}</small><p>{note.note}</p></div>)}
          {(item.dispute_messages || []).map((message) => (
            <div className="support-reply" key={message.id}><small>{message.sender_id === item.user_id ? 'Customer' : 'Support'} · {date(message.created_at)}</small><p>{message.message}</p></div>
          ))}
          {can('disputes.manage') && <form className="support-form" onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const values = new FormData(form);
            const message = String(values.get('message') || '').trim();
            if (!message) return;
            act(async () => {
              const files = Array.from(values.getAll('evidence')).filter((file) => file instanceof File && file.size);
              if (files.length > 5) throw new Error('You can attach up to five files.');
              const paths = [];
              for (const file of files) paths.push((await uploadCustomerAttachment(file, 'disputes')).path);
              await replyToDispute(item.id, message, paths);
              form.reset();
            }, 'Dispute response and evidence sent to the customer.');
          }}>
            <label>Reply to customer<textarea name="message" rows="3" required placeholder="Write an update or ask a question..." /></label>
            <label>Attach supporting evidence<input name="evidence" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
            <button disabled={busy}>Send reply</button>
          </form>}
          {can('disputes.manage') && <form className="support-form" onSubmit={(event) => {
            event.preventDefault();
            const note = String(new FormData(event.currentTarget).get('internal_note') || '').trim();
            if (!note) return;
            act(() => addSupportDisputeInternalNote(item.id, note), 'Internal investigation note saved (staff only).');
            event.currentTarget.reset();
          }}>
            <label>Staff-only investigation note<textarea name="internal_note" rows="2" required placeholder="Visible only to authorized support staff..." /></label>
            <button disabled={busy}>Save internal note</button>
          </form>}
          <div className="support-actions">
            {can('dispute.status.update') && <label>Status<select value={item.status} onChange={(event) => {
              const status = event.target.value;
              const terminal = ['resolution_proposed','resolved','rejected'].includes(status);
              const explanation = terminal ? window.prompt('Provide the decision explanation:') : (item.resolution_explanation || item.resolution || '');
              if (terminal && !explanation?.trim()) return;
              const resolutionType = terminal ? window.prompt('Resolution type: full_refund, partial_refund, replacement, return_and_refund, reject, or other', status === 'rejected' ? 'reject' : (item.resolution_type || 'other')) : item.resolution_type;
              if (terminal && !['full_refund','partial_refund','replacement','return_and_refund','reject','other'].includes(resolutionType)) return;
              act(() => updateSupportDispute(item.id, status, explanation, item.financial_impact || 0, resolutionType), 'Dispute status updated.');
            }}>
              {['under_review', 'awaiting_customer_response', 'awaiting_internal_investigation', 'resolution_proposed', 'resolved', 'rejected', 'escalated', 'closed'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select></label>}
            {can('evidence.request') && can('disputes.manage') && <button type="button" disabled={busy} onClick={() => {
              const note = window.prompt('What additional evidence should the customer provide?');
              if (note?.trim()) act(() => requestCaseEvidence('dispute', item.id, note), 'Evidence request sent to the customer.');
            }}>Request evidence</button>}
          </div>
        </CaseCard>
      )) : <p>No disputes are currently available to this support account.</p>}
    </div>
  );

  const renderCustomers = () => (
    <div className="support-case-list">
      {workspace.customers.length ? workspace.customers.map((customer) => (
        <CaseCard key={customer.id} title={customer.full_name || 'Customer'} meta={customer.email || 'No email on profile'}>
          <p>Phone: {customer.phone || 'Not provided'}</p>
          <small>Customer since {date(customer.created_at)}</small>
        </CaseCard>
      )) : <p>No customer profiles are linked to active support cases.</p>}
    </div>
  );

  const renderOrders = () => (
    <div className="support-case-list">
      {workspace.orders.length ? workspace.orders.map((order) => (
        <CaseCard key={order.id} title={order.order_number} meta={`${order.customer_name} · ${order.email} · ${date(order.created_at)}`}>
          <p>Order status: {order.status} · Total: {Number(order.total || 0).toLocaleString('en-NG', { style: 'currency', currency: order.currency || 'NGN' })}</p>
          <ul>{(order.order_items || []).map((line, index) => <li key={index}>{line.product_name} × {line.quantity}</li>)}</ul>
          {order.profiles?.phone && <p>Customer phone: {order.profiles.phone}</p>}
        </CaseCard>
      )) : <p>No orders linked to active support cases are available.</p>}
    </div>
  );

  const tabs = [
    ['enquiries', 'Enquiries', 'enquiries.manage'],
    ['returns', 'Returns', 'returns.manage'],
    ['disputes', 'Disputes', 'disputes.manage'],
    ['orders', 'Orders', 'orders.view'],
    ['customers', 'Customers', 'customers.view'],
  ];

  return (
    <main className="support-page">
      <header className="support-heading">
        <span>SHOP.CO CUSTOMER CARE</span>
        <h1>Support workspace</h1>
        <p>Review customer cases, respond to enquiries and keep support statuses up to date.</p>
        <small>Signed in as {user?.email || 'support staff'}</small>
      </header>
      {notice && <p className="support-notice" role="status">{notice}</p>}
      <nav className="support-tabs" aria-label="Support sections">
        {tabs.filter(([, , permission]) => can(permission)).map(([key, label]) => (
          <button key={key} className={section === key ? 'active' : ''} onClick={() => setSection(key)}>{label}</button>
        ))}
      </nav>
      {loading ? <SkeletonLoader variant="support" label="Loading support cases" /> : (
        section === 'enquiries' ? renderEnquiries()
          : section === 'returns' ? renderReturns()
            : section === 'disputes' ? renderDisputes()
            : section === 'orders' ? renderOrders()
              : renderCustomers()
      )}
    </main>
  );
}
