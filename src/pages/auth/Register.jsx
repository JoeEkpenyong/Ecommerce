import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { registerCustomer, resendSignupConfirmation, normalizePhoneNumber, validatePassword, friendlyAuthError, PASSWORD_MIN_LENGTH } from '../../services/authService.js';

export default function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    setMessageType('error');

    if (!fullName.trim()) { setMessage('Enter your full name.'); return; }
    const passwordError = validatePassword(password);
    if (passwordError) { setMessage(passwordError); return; }
    try { normalizePhoneNumber(phone); } catch (error) { setMessage(error.message); return; }
    if (password !== confirmPassword) {
      setMessage('The passwords do not match. Please check and try again.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await registerCustomer({ fullName, email, phone, password });
      if (error) throw error;

      if (data.session) {
        navigate('/', { replace: true });
        return;
      }

      setRegisteredEmail(email.trim());
      setMessageType('success');
      setMessage('Your account has been created. Check your inbox and spam folder for the email confirmation link.');
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setMessage(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  };

  const resendConfirmation = async () => {
    setResending(true);
    setMessage('');
    try {
      const { error } = await resendSignupConfirmation(registeredEmail);
      if (error) throw error;
      setMessageType('success');
      setMessage('A new confirmation email has been requested. Check your inbox.');
    } catch (error) {
      setMessageType('error');
      setMessage(friendlyAuthError(error));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout eyebrow="JOIN SHOP.CO" title="Create your account" description="Sign up to save your details and make checkout quicker.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="register-name">Full name</label>
          <input id="register-name" type="text" autoComplete="name" placeholder="Enter your full name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
        </div>
        <div className="auth-field">
          <label htmlFor="register-email">Email address</label>
          <input id="register-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        <div className="auth-field">
          <label htmlFor="register-phone">Phone number</label>
          <input id="register-phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="08012345678 or +2348012345678" value={phone} onChange={(event) => setPhone(event.target.value)} required />
          <small>Use a Nigerian mobile number or an international number with country code.</small>
        </div>
        <div className="auth-field">
          <label htmlFor="register-password">Password</label>
          <div className="auth-password-wrap">
            <input id="register-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="8+ characters, uppercase, lowercase and number" value={password} onChange={(event) => setPassword(event.target.value)} minLength={PASSWORD_MIN_LENGTH} required />
            <button className="auth-show-password" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="register-confirm-password">Confirm password</label>
          <input id="register-confirm-password" type="password" autoComplete="new-password" placeholder="Re-enter your password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={PASSWORD_MIN_LENGTH} required />
        </div>
        {message && <p className={`auth-feedback ${messageType === 'success' ? 'is-success' : ''}`} role="status">{message}</p>}
        {registeredEmail && <button className="auth-text-button" type="button" onClick={resendConfirmation} disabled={resending}>{resending ? 'Requesting email...' : 'Resend confirmation email'}</button>}
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to="/login">Log in</Link></p>
      <Link className="auth-back-link" to="/">← Back to shopping</Link>
    </AuthLayout>
  );
}
