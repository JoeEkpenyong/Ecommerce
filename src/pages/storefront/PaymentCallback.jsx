import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { beginPaystackPayment, verifyPaystackPayment } from '../../services/commerceService.js';
import { saveCart } from '../../data/products.js';
import { removeSession } from '../../utils/storage.js';
import '../../styles/checkout.css';

export default function PaymentCallback() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('Confirming your payment securely with Paystack...');
  const [orderId, setOrderId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let active = true;
    const reference = params.get('reference') || params.get('trxref');
    if (!reference) {
      setStatus('failed');
      setMessage('No payment reference was returned. Check your orders before trying again.');
      return () => { active = false; };
    }
    verifyPaystackPayment(reference).then((result) => {
      if (!active) return;
      setStatus(result.paid ? 'success' : 'failed');
      setOrderId(result.order_id || '');
      setOrderNumber(result.order_number || '');
      setCanRetry(Boolean(result.can_retry));
      if (result.paid) {
        saveCart([]);
        removeSession('shopco-checkout-draft');
      }
      setMessage(result.paid
        ? 'Your payment has been confirmed by Paystack. Your order is confirmed.'
        : result.message || 'Paystack has not confirmed this payment. You can retry if the order is still awaiting payment.');
    }).catch((error) => {
      if (!active) return;
      setStatus('failed');
      setMessage(error.message || 'We could not verify this payment. Check your order history or contact support.');
    });
    return () => { active = false; };
  }, [params]);

  const retryPayment = async () => {
    if (!orderId || !canRetry) return;
    setRetrying(true);
    try {
      await beginPaystackPayment(orderId);
    } catch (error) {
      setMessage(error.message || 'A new payment attempt could not be started.');
      setRetrying(false);
    }
  };

  return (
    <main className="checkout-page section-container">
      <section className="checkout-empty">
        <h1>{status === 'success' ? 'Thank you for your order' : status === 'verifying' ? 'Verifying payment' : 'Payment not confirmed'}</h1>
        {orderNumber && <p><strong>Order: {orderNumber}</strong></p>}
        <p role="status">{message}</p>
        {status === 'failed' && canRetry && <button className="checkout-primary-button" type="button" onClick={retryPayment} disabled={retrying}>
          {retrying ? 'Starting payment…' : 'Retry payment'}
        </button>}
        {status !== 'verifying' && <Link className="checkout-primary-button" to={status === 'success' && orderId ? '/account/orders/' + orderId : '/account'}>
          {status === 'success' ? 'View order details' : 'Go to my account'}
        </Link>}
      </section>
    </main>
  );
}
