import { useCallback, useEffect, useState } from 'react';
import { createDispute, createReturnRequest, getMyOrders } from '../../services/commerceService.js';
import { uploadCustomerAttachment } from '../../services/storageService.js';
import { money } from '../../services/storeService.js';
import {
  getCustomerDisputeMessages,
  getCustomerSupportRecords,
  sendCustomerDisputeMessage,
  createCustomerRefundRequest,
  fulfilSupportEvidenceRequest,
} from '../../services/customerAccountService.js';
import '../../styles/account.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

export default function SupportRequests() {
  const [orders, setOrders] = useState([]);
  const [records, setRecords] = useState({ returns: [], disputes: [], refunds: [], evidenceRequests: [], contactMessages: [] });
  const [kind, setKind] = useState('return');
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('Damaged item');
  const [subject, setSubject] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [details, setDetails] = useState('');
  const [files, setFiles] = useState([]);
  const [threads, setThreads] = useState({});
  const [messages, setMessages] = useState({});
  const [messageFiles, setMessageFiles] = useState({});
  const [evidenceFiles, setEvidenceFiles] = useState({});
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const [orderRows, supportRows] = await Promise.all([getMyOrders(), getCustomerSupportRecords()]);
    setOrders(orderRows);
    setRecords(supportRows);
    if (!orderId && orderRows[0]) setOrderId(orderRows[0].id);
  }, [orderId]);

  useEffect(() => {
    let active = true;
    refresh().catch((error) => setNotice(error.message || 'Support information could not be loaded.'))
      .finally(() => { if (active) setInitialLoading(false); });
    if (initialLoading) return <main className="account-page"><SkeletonLoader variant="support" label="Loading your support requests" count={5} /></main>;

  return () => { active = false; };
  }, [refresh]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    const uploaded = [];
    try {
      if (!orderId) throw new Error('Choose an order first.');
      for (const file of files) {
        const result = await uploadCustomerAttachment(file, kind === 'return' ? 'returns' : 'disputes');
        uploaded.push(result.path);
      }
      if (kind === 'return') {
        await createReturnRequest({ orderId, reason, details, attachmentPaths: uploaded });
      } else if (kind === 'refund') {
        const selectedOrder = orders.find((order) => order.id === orderId);
        const successfulPayment = selectedOrder?.payments?.find((payment) => payment.status === 'success');
        if (!successfulPayment) throw new Error('A verified successful payment is required before requesting a refund.');
        if (!refundAmount || Number(refundAmount) <= 0) throw new Error('Enter a valid refund amount in NGN.');
        await createCustomerRefundRequest({ orderId, paymentId: successfulPayment.id, amount: refundAmount, reason: details.trim() || reason });
      } else {
        if (!subject.trim()) throw new Error('Enter a subject for your dispute.');
        await createDispute({ orderId, subject: subject.trim(), description: details.trim(), evidencePaths: uploaded });
      }
      setDetails('');
      setSubject('');
      setRefundAmount('');
      setFiles([]);
      await refresh();
      setNotice('Your request and supporting files were submitted securely.');
    } catch (error) {
      setNotice(error.message || 'We could not submit your request. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const openThread = async (disputeId) => {
    try {
      const rows = await getCustomerDisputeMessages(disputeId);
      setMessages((current) => ({ ...current, [disputeId]: rows }));
      setThreads((current) => ({ ...current, [disputeId]: true }));
    } catch (error) {
      setNotice(error.message || 'The support conversation could not be loaded.');
    }
  };

  const submitEvidence = async (event, request) => {
    event.preventDefault();
    const selectedFiles = evidenceFiles[request.id] || [];
    if (!selectedFiles.length) {
      setNotice('Choose at least one file to submit.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const paths = [];
      const type = request.case_type === 'return' ? 'returns' : 'disputes';
      for (const file of selectedFiles) {
        const uploaded = await uploadCustomerAttachment(file, type, request.case_id);
        paths.push(uploaded.path);
      }
      await fulfilSupportEvidenceRequest(request.id, paths);
      setEvidenceFiles((current) => ({ ...current, [request.id]: [] }));
      await refresh();
      setNotice('Your additional evidence was submitted securely to customer support.');
    } catch (error) {
      setNotice(error.message || 'Your evidence could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = async (event, disputeId) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = (form.elements.message.value || '').trim();
    const selectedFiles = messageFiles[disputeId] || [];
    if (!message && !selectedFiles.length) return;
    setBusy(true);
    setNotice('');
    try {
      const paths = [];
      for (const file of selectedFiles) {
        const result = await uploadCustomerAttachment(file, 'disputes', disputeId);
        paths.push(result.path);
      }
      await sendCustomerDisputeMessage(disputeId, message || 'Supporting evidence attached.', paths);
      form.reset();
      setMessageFiles((current) => ({ ...current, [disputeId]: [] }));
      await openThread(disputeId);
      setNotice('Your message was sent to customer support.');
    } catch (error) {
      setNotice(error.message || 'Your message could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="account-page">
      <header className="account-heading"><div><span>ORDER SUPPORT</span><h1>Returns and disputes</h1><p>Submit a return request, raise an order dispute and communicate with customer support.</p></div></header>
      {notice && <p className="account-notice" role="status">{notice}</p>}

      <section className="account-content">
        <h2>Submit a request</h2>
        <form className="account-form" onSubmit={submit}>
          <label>Request type<select value={kind} onChange={(event) => { setKind(event.target.value); setFiles([]); }}><option value="return">Return request</option><option value="refund">Refund request</option><option value="dispute">Order dispute</option></select></label>
          <label>Order<select value={orderId} onChange={(event) => setOrderId(event.target.value)} required><option value="">Choose an order</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.order_number} — {order.status}</option>)}</select></label>
          {kind === 'return'
            ? <label>Return reason<select value={reason} onChange={(event) => setReason(event.target.value)}><option>Damaged item</option><option>Wrong item received</option><option>Incorrect size</option><option>Item not as described</option><option>Other</option></select></label>
            : kind === 'refund'
              ? <label>Refund amount (NGN)<input type="number" min="1" step="0.01" value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} required /></label>
              : <label>Dispute subject<input value={subject} onChange={(event) => setSubject(event.target.value)} required /></label>}
          <label className="field-full">Details<textarea rows="5" value={details} onChange={(event) => setDetails(event.target.value)} required /></label>
          {kind !== 'refund' && <label className="field-full">Evidence or supporting files<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFiles(Array.from(event.target.files || []))} /></label>}
          <small>JPG, PNG, WebP or PDF. Maximum 15 MB per file.</small>
          <button className="account-primary" disabled={busy || !orders.length}>{busy ? 'Submitting...' : 'Submit request'}</button>
        </form>
      </section>

      <section className="account-content" style={{ marginTop: 22 }}>
        <h2>Additional evidence requested by support</h2>
        {records.evidenceRequests?.filter((request) => request.status === 'pending').length ? records.evidenceRequests.filter((request) => request.status === 'pending').map((request) => (
          <article className="account-record" key={request.id}>
            <strong>{request.case_type === 'return' ? 'Return request' : 'Dispute'} · Evidence needed</strong>
            <p>{request.request_note}</p>
            <small>Requested {new Date(request.created_at).toLocaleString()}</small>
            <form className="account-form" onSubmit={(event) => submitEvidence(event, request)}>
              <label className="field-full">Upload requested evidence
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(event) => setEvidenceFiles((current) => ({ ...current, [request.id]: Array.from(event.target.files || []) }))} />
              </label>
              <button className="account-primary" disabled={busy}>Submit evidence</button>
            </form>
          </article>
        )) : <p>You have no outstanding evidence requests.</p>}
      </section>

      <section className="account-content" style={{ marginTop: 22 }}>
        <h2>Your customer enquiries</h2>
        {records.contactMessages?.length ? records.contactMessages.map((item) => (
          <article className="account-record" key={item.id}>
            <strong>{item.subject}</strong>
            <p>{item.message}</p>
            <p>Status: {item.status}</p>
            {(item.contact_message_replies || []).map((reply) => (
              <div className="account-record" key={reply.id}>
                <small>SHOP.CO Support · {new Date(reply.created_at).toLocaleString()}</small>
                <p>{reply.message}</p>
              </div>
            ))}
          </article>
        )) : <p>You have not sent any signed-in customer enquiries.</p>}
      </section>

      <section className="account-content" style={{ marginTop: 22 }}>
        <h2>Your return requests</h2>
        {records.returns.length ? records.returns.map((item) => <article className="account-record" key={item.id}>
          <strong>{item.orders?.order_number || 'Order'} · {item.reason}</strong>
          <p>Status: {item.status}</p><p>{item.details}</p><small>Submitted {new Date(item.created_at).toLocaleString()}</small>
        </article>) : <p>You have not submitted any return requests.</p>}
      </section>

      <section className="account-content" style={{ marginTop: 22 }}>
        <h2>Your refund requests</h2>
        {records.refunds.length ? records.refunds.map((item) => <article className="account-record" key={item.id}>
          <strong>{item.orders?.order_number || 'Order'} · {money(item.amount)}</strong>
          <p>Status: {item.status}</p><p>{item.reason}</p><small>Submitted {new Date(item.created_at).toLocaleString()}</small>
        </article>) : <p>You have not submitted any refund requests.</p>}
      </section>

      <section className="account-content" style={{ marginTop: 22 }}>
        <h2>Your disputes and support conversations</h2>
        {records.disputes.length ? records.disputes.map((item) => <article className="account-record" key={item.id}>
          <strong>{item.orders?.order_number || 'Order'} · {item.subject}</strong>
          <p>Status: {item.status}</p><p>{item.description}</p>
          <button type="button" onClick={() => threads[item.id] ? setThreads((current) => ({ ...current, [item.id]: false })) : openThread(item.id)}>
            {threads[item.id] ? 'Hide conversation' : 'Open conversation'}
          </button>
          {threads[item.id] && <>
            <div className="account-message-thread">
              {(messages[item.id] || []).map((message) => <div className="account-record" key={message.id}>
                <small>{message.sender_id === item.user_id ? 'You' : 'SHOP.CO Support'} · {new Date(message.created_at).toLocaleString()}</small>
                <p>{message.message}</p>
                {message.attachment_urls?.length > 0 && <p>{message.attachment_urls.length} attachment(s) uploaded securely.</p>}
              </div>)}
            </div>
            <form className="account-form" onSubmit={(event) => sendMessage(event, item.id)}>
              <label className="field-full">Message<textarea name="message" rows="3" placeholder="Write a message to customer support..." /></label>
              <label className="field-full">Attach evidence<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setMessageFiles((current) => ({ ...current, [item.id]: Array.from(event.target.files || []) }))} /></label>
              <button className="account-primary" disabled={busy}>Send message</button>
            </form>
          </>}
        </article>) : <p>You have not opened any disputes.</p>}
      </section>
    </main>
  );
}
