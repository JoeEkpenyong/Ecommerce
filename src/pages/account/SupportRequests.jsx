import { useEffect, useState } from 'react';
import { createDispute, createReturnRequest, getMyOrders } from '../../services/commerceService.js';
import { uploadCustomerAttachment } from '../../services/storageService.js';
import '../../styles/account.css';

export default function SupportRequests() {
  const [orders, setOrders] = useState([]);
  const [kind, setKind] = useState('return');
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('Damaged item');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => { getMyOrders().then(rows => { setOrders(rows); if (rows[0]) setOrderId(rows[0].id); }).catch(error => setNotice(error.message)); }, []);

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setNotice('');
    const uploaded = [];
    try {
      if (!orderId) throw new Error('Choose an order first.');
      for (const file of files) {
        const result = await uploadCustomerAttachment(file, kind === 'return' ? 'returns' : 'disputes');
        uploaded.push(result.path);
      }
      if (kind === 'return') {
        await createReturnRequest({ orderId, reason, details, attachmentPaths: uploaded });
      } else {
        await createDispute({ orderId, subject: subject.trim(), description: details.trim(), evidencePaths: uploaded });
      }
      setDetails(''); setSubject(''); setFiles([]);
      setNotice('Your request and attachments were submitted securely.');
    } catch (error) {
      setNotice(error.message || 'We could not submit your request. Please try again.');
    } finally { setBusy(false); }
  };

  return <main className="account-page"><header className="account-heading"><div><span>ORDER SUPPORT</span><h1>Returns and disputes</h1><p>Submit a return request or raise an order dispute. Attachments are kept in private Supabase Storage.</p></div></header>
    <form className="account-form" onSubmit={submit}>
      <label>Request type<select value={kind} onChange={e=>{setKind(e.target.value);setFiles([]);}}><option value="return">Return request</option><option value="dispute">Order dispute</option></select></label>
      <label>Order<select value={orderId} onChange={e=>setOrderId(e.target.value)} required><option value="">Choose an order</option>{orders.map(o=><option key={o.id} value={o.id}>{o.order_number} — {o.status}</option>)}</select></label>
      {kind==='return' ? <label>Return reason<select value={reason} onChange={e=>setReason(e.target.value)}><option>Damaged item</option><option>Wrong item received</option><option>Incorrect size</option><option>Item not as described</option><option>Other</option></select></label> : <label>Dispute subject<input value={subject} onChange={e=>setSubject(e.target.value)} required /></label>}
      <label>Details<textarea rows="5" value={details} onChange={e=>setDetails(e.target.value)} required /></label>
      <label>Evidence or supporting files<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setFiles(Array.from(e.target.files||[]))} /></label>
      <small>JPG, PNG, WebP or PDF. Maximum 15 MB per file.</small>
      {notice && <p role="status">{notice}</p>}
      <button className="account-primary" disabled={busy || !orders.length}>{busy?'Submitting...':'Submit request'}</button>
    </form>
  </main>;
}
