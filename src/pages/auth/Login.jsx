import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../config/supabase.js';
import AuthLayout from '../../components/auth/AuthLayout.jsx';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');

    if (!supabase) {
      setMessage('Sign in is not connected yet. Add your Supabase URL and anon key to the environment variables.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    navigate('/', { replace: true });
  };

  const handlePasswordReset = async () => {
    setMessage('');
    if (!email.trim()) {
      setMessage('Enter your email address first, then choose Forgot password.');
      return;
    }
    if (!supabase) {
      setMessage('Password reset is unavailable until Supabase is configured.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    setLoading(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setMessageType('success');
    setMessage('Password reset instructions have been sent to your email.');
  };

  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="Log in to your account"
      description="Enter your details below to continue shopping."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="login-password">Password</label>
            <button className="auth-text-button" type="button" onClick={handlePasswordReset} disabled={loading}>
              Forgot password?
            </button>
          </div>
          <div className="auth-password-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              className="auth-show-password"
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {message && <p className={`auth-feedback ${messageType === 'success' ? 'is-success' : ''}`} role="status">{message}</p>}

        <button className="auth-submit" type="submit" disabled={loading}>
          {loading ? 'Logging in...' : 'Log in'}
        </button>
      </form>

      <p className="auth-switch">Don't have an account? <Link to="/register">Sign up</Link></p>
      <Link className="auth-back-link" to="/">← Back to shopping</Link>
    </AuthLayout>
  );
}
