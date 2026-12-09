import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCustomerOrderById, requestCustomerOrderCancellation } from '../../services/customerAccountService.js';
import { beginPaystackPayment, verifyPaystackPayment } from '../../services/commerceService.js';
import { money } from '../../services/storeService.js';
import '../../styles/account.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const dateTime = (value) => value ? new Date(value).toLocaleString() : '—';
const orderStatusLabel = (status) => status === 'paid' ? 'Confirmed' : String(status || '').replaceAll('_', ' ');
const paymentLabel = (status) => ({ pending: 'Pending', processing: 'Processing', success: 'Successful', failed: 'Failed', cancelled: 'Cancelled', refunded: 'Refunded', partially_refunded: 'Partially refunded' }[status] || String(status || 'Unknown'));

export default function OrderDetails() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState('');
  const [cancellationBusy, setCancellationBusy] = useState(false);
  const [cancellationNotice, setCancellationNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getCustomerOrderById(orderId)
      .then((row) => { if (active) setOrder(row); })
      .catch((reason) => { if (active) setError(reason.message || 'Order details could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderId]);

  if (loading) return <main className="account-page"><SkeletonLoader variant="order" label="Loading order details" /></main>;
  if (error || !order) return <main className="account-page"><p className="account-notice" role="alert">{error || 'Order not found.'}</p><Link to="/account/orders">Back to orders</Link></main>;

  const address = order.shipping_address || {};
  const latestPayment = [...(order.payments || [])].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
  const requestCancellation = async () => {
    const reason = window.prompt('Why would you like to cancel this order?', 'Changed my mind');
    if (!reason?.trim()) return;
    setCancellationBusy(true);
    setCancellationNotice('');
    try {
      await requestCustomerOrderCancellation(order.id, reason.trim());
      setCancellationNotice('Your cancellation request has been submitted.');
      setOrder(await getCustomerOrderById(orderId));
    } catch (reasonError) {
      setCancellationNotice(reasonError.message || 'Cancellation could not be requested.');
    } finally { setCancellationBusy(false); }
  };
  const handlePaymentAction = async () => {
    setPaymentActionLoading(true);
    setPaymentNotice('');
    try {
      if (!latestPayment || ['failed', 'cancelled'].includes(latestPayment.status)) {
        await beginPaystackPayment(order.id);
        return;
      }
      const result = await verifyPaystackPayment(latestPayment.reference);
      if (result.paid) {
        setPaymentNotice('Payment confirmed. Refreshing your order details…');
        const refreshed = await getCustomerOrderById(orderId);
        setOrder(refreshed);
      } else {
        setPaymentNotice(result.message || 'Paystack has not confirmed this payment yet. You can check again shortly.');
        const refreshed = await getCustomerOrderById(orderId);
        setOrder(refreshed);
      }
    } catch (reason) {
      setPaymentNotice(reason.message || 'The payment action could not be completed.');
    } finally {
      setPaymentActionLoading(false);
    }
  };
  return <main className="account-page order-receipt-print">
    <nav className="breadcrumbs no-print"><Link to="/account">My account</Link><span> / </span><Link to="/account/orders">Orders</Link><span> / </span><span>{order.order_number}</span></nav>
    <header className="account-heading">
      <div><span>ORDER DETAILS / RECEIPT</span><h1>{order.order_number}</h1><p>Receipt: {order.receipt_number || order.order_number}</p><p>Placed {dateTime(order.created_at)} · {orderStatusLabel(order.status)}</p></div>
      <div className="no-print"><button type="button" className="account-primary" onClick={() => window.print()}>Print / Download PDF</button> <Link className="account-primary" to="/account/orders">Back to order history</Link></div>
    </header>
    <section className="account-content">
      <h2>Items in this order</h2>
      <div className="account-table-wrap"><table><thead><tr><th>Product</th><th>Variation</th><th>Unit price</th><th>Quantity</th><th>Total</th></tr></thead>
        <tbody>{(order.order_items || []).map((item) => <tr key={item.id}>
          <td><strong>{item.product_snapshot?.name || item.product_name}</strong>{item.product_snapshot?.description && <small>{item.product_snapshot.description}</small>}</td><td>{[item.size, item.color].filter(Boolean).join(' / ') || 'Standard'}</td>
          <td>{money(item.unit_price)}</td><td>{item.quantity}</td><td>{money(item.line_total ?? item.unit_price * item.quantity)}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="order-total-list">
        <p>Subtotal <strong>{money(order.subtotal)}</strong></p>
        <p>Shipping <strong>{money(order.shipping_fee)}</strong></p>
        <p>Discount <strong>−{money(order.discount || 0)}</strong></p>{order.discount_snapshot?.coupon_code && <p>Coupon <strong>{order.discount_snapshot.coupon_code}</strong></p>}
        <p>Tax <strong>{money(order.tax_amount || 0)}</strong></p>
        <p className="order-grand-total">Order total <strong>{money(order.total)}</strong></p>
      </div>
    </section>
    <div className="order-detail-grid">
      <section className="account-content">
        <h2>Delivery information</h2>
        <p><strong>{address.recipient_name || order.customer_name}</strong></p>
        <p>{address.phone || order.phone}</p>
        <p>{[address.address_line1, address.address_line2, address.city, address.state, address.postal_code, address.country].filter(Boolean).join(', ')}</p>
        <p>{order.email}</p>
        {address.delivery_instructions && <p>Delivery instructions: {address.delivery_instructions}</p>}
        {(order.shipping_method || order.shipping_courier_name) && <p>Delivery service: {order.shipping_method || order.shipping_courier_name}</p>}
        {order.shipping_delivery_eta && <p>Estimated delivery: {order.shipping_delivery_eta}</p>}
        {order.customer_note && <p>Order note: {order.customer_note}</p>}
      </section>
      <section className="account-content">
        <h2>Payment information</h2>
        {(order.payments || []).length ? order.payments.map((payment) => <article className="account-record" key={payment.id}>
          <strong>{paymentLabel(payment.status)}</strong>
          <p>{payment.provider || 'Payment provider'} · {payment.reference}</p>
          <p>{money(payment.amount)} {payment.currency}</p>
          <small>Paid: {dateTime(payment.paid_at)}</small>
          {payment.failure_message && <small>Reason: {payment.failure_message}</small>}
        </article>) : <p>Payment information is not available yet.</p>}
        {order.status === 'pending_payment' && <button type="button" className="account-primary no-print" onClick={handlePaymentAction} disabled={paymentActionLoading}>
          {paymentActionLoading ? 'Checking…' : !latestPayment || ['failed', 'cancelled'].includes(latestPayment.status) ? 'Retry payment' : 'Check payment status'}
        </button>}
        {paymentNotice && <p className="account-notice no-print" role="status">{paymentNotice}</p>}
      </section>
    </div>
    {['pending_payment','paid','confirmed','processing'].includes(order.status) && <section className="account-content no-print"><h2>Order actions</h2><button type="button" disabled={cancellationBusy} onClick={requestCancellation}>{cancellationBusy ? 'Submitting…' : 'Request cancellation'}</button>{cancellationNotice && <p className="account-notice" role="status">{cancellationNotice}</p>}</section>}
    <section className="account-content"><h2>Order status history</h2>{(order.order_status_history || []).length ? <ol className="order-history-timeline">{[...(order.order_status_history || [])].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).map((event) => <li key={event.id}><strong>{orderStatusLabel(event.to_status)}</strong><p>{event.note || 'Order status updated.'}</p><small>{dateTime(event.created_at)}</small></li>)}</ol> : <p>Order status history will appear here as the order progresses.</p>}</section>
    <section className="account-content order-shipment-section">
      <h2>Shipment tracking</h2>
      {(order.shipments || []).length ? order.shipments.map((shipment) => <article className="account-record" key={shipment.id}>
        <strong>{String(shipment.status).replaceAll('_', ' ')}</strong>
        <p>Carrier: {shipment.carrier || 'Not assigned'}</p>
        <p>Tracking number: {shipment.tracking_number || 'Not available'}</p>
        {shipment.estimated_delivery_at && <p>Estimated delivery: {dateTime(shipment.estimated_delivery_at)}</p>}
        {shipment.tracking_number && <p>Tracking code: {shipment.tracking_number}</p>}
        {shipment.waybill_url && <p><a href={shipment.waybill_url} target="_blank" rel="noreferrer">Download waybill</a></p>}
        {shipment.tracking_url && <a href={shipment.tracking_url} target="_blank" rel="noreferrer">Track with carrier</a>}
        {(shipment.shipment_tracking_events || []).length > 0 && <ol className="order-history-timeline">{[...shipment.shipment_tracking_events].sort((a,b)=>new Date(a.event_at)-new Date(b.event_at)).map((event)=><li key={event.id}><strong>{event.status}</strong><p>{event.message}</p>{event.location && <p>{event.location}</p>}<small>{dateTime(event.event_at)}</small></li>)}</ol>}
      </article>) : <p>Tracking information will appear here after dispatch.</p>}
    </section>
  </main>;
}
