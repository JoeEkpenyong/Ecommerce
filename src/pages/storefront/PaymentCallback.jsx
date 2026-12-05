import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyPaystackPayment } from '../../services/commerceService.js';
import { saveCart } from '../../data/products.js';
import { removeSession } from '../../utils/storage.js';
import '../../styles/checkout.css';
export default function PaymentCallback() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('Confirming your payment securely with Paystack...');
  useEffect(() => {
    const reference = params.get('reference') || params.get('trxref');
    if (!reference) { setStatus('failed'); setMessage('No payment reference was returned. Check your orders before trying again.'); return; }
    verifyPaystackPayment(reference).then((result) => {
      setStatus(result.paid ? 'success' : 'failed');
      if (result.paid) { saveCart([]); removeSession('shopco-checkout-draft'); }
      setMessage(result.paid ? 'Your payment has been confirmed. Your order is now recorded.' : 'Paystack has not confirmed this payment. Review your order or contact support.');
    }).catch((error) => { setStatus('failed'); setMessage(error.message || 'We could not verify this payment. Contact support with your payment reference.'); });
  }, [params]);
  return <main className="checkout-page section-container"><section className="checkout-empty"><h1>{status === 'success' ? 'Thank you for your order' : status === 'verifying' ? 'Verifying payment' : 'Payment not confirmed'}</h1><p role="status">{message}</p>{status !== 'verifying' && <Link className="checkout-primary-button" to={status === 'success' ? '/account/orders' : '/account'}>Go to my account</Link>}</section></main>;
}