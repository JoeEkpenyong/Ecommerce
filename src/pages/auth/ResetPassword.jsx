import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { updateCustomerPassword, validatePassword, friendlyAuthError, PASSWORD_MIN_LENGTH } from '../../services/authService.js';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    const passwordError = validatePassword(password);
    if (passwordError) { setMessage(passwordError); return; }
    if (password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await updateCustomerPassword(password);
      if (error) throw error;
      navigate('/login', { replace: true, state: { notice: 'Your password has been updated. Please log in.' } });
    } catch (error) {
      setMessage(friendlyAuthError(error) || 'The reset link may have expired. Request another password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout eyebrow="SECURE YOUR ACCOUNT" title="Choose a new password" description="Create a new password for your SHOP.CO account.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="new-password">New password</label>
          <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={PASSWORD_MIN_LENGTH} required />
        </div>
        <div className="auth-field">
          <label htmlFor="confirm-new-password">Confirm new password</label>
          <input id="confirm-new-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={8} required />
        </div>
        {message && <p className="auth-feedback" role="alert">{message}</p>}
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Updating password...' : 'Update password'}</button>
      </form>
      <p className="auth-switch"><Link to="/forgot-password">Request another reset link</Link></p>
    </AuthLayout>
  );
}
