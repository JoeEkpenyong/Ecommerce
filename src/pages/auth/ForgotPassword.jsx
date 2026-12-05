import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { sendPasswordReset } from '../../services/authService.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setSuccess(false);
    try {
      const { error } = await sendPasswordReset(email);
      if (error) throw error;
      setSuccess(true);
      setMessage('If an account exists for this email, password reset instructions will be sent to it.');
    } catch (error) {
      setMessage(error.message || 'We could not request a password reset. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout eyebrow="ACCOUNT RECOVERY" title="Forgot your password?" description="Enter the email address linked to your SHOP.CO account.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="recovery-email">Email address</label>
          <input id="recovery-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        {message && <p className={`auth-feedback ${success ? 'is-success' : ''}`} role="status">{message}</p>}
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send reset link'}</button>
      </form>
      <p className="auth-switch"><Link to="/login">Return to login</Link></p>
      <Link className="auth-back-link" to="/">← Back to shopping</Link>
    </AuthLayout>
  );
}
