import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { getCurrentSession } from '../../services/authService.js';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Confirming your email address...');

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        if (data.session?.user) {
          setMessage('Your email address is confirmed. Your account is ready.');
          window.setTimeout(() => navigate('/', { replace: true }), 1800);
        } else {
          setMessage('If you clicked the confirmation link, return to log in. If the link has expired, request a new confirmation email.');
        }
      })
      .catch(() => {
        if (active) setMessage('We could not confirm this link. It may have expired; please request a new email.');
      });
    return () => { active = false; };
  }, [navigate]);

  return (
    <AuthLayout eyebrow="EMAIL CONFIRMATION" title="Checking your email" description={message}>
      <p className="auth-feedback is-success" role="status">{message}</p>
      <p className="auth-switch"><Link to="/login">Continue to login</Link></p>
    </AuthLayout>
  );
}
