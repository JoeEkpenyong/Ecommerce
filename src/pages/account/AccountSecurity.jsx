import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  enrollCustomerTotp,
  challengeCustomerTotp,
  listCustomerMfaFactors,
  removeCustomerMfaFactor,
  requestCustomerEmailChange,
  signOutAllCustomerSessions,
  verifyCustomerTotp,
} from '../../services/authService.js';
import '../../styles/account.css';

export default function AccountSecurity() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(user?.email || '');
  const [factors, setFactors] = useState([]);
  const [enrollment, setEnrollment] = useState(null);
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshFactors = async () => {
    const data = await listCustomerMfaFactors();
    setFactors(data.totp || []);
  };
  useEffect(() => {
    refreshFactors().catch((error) => setNotice(error.message || 'Security settings could not be loaded.'));
  }, []);

  const run = async (action, success) => {
    setBusy(true); setNotice('');
    try { await action(); if (success) setNotice(success); }
    catch (error) { setNotice(error.message || 'The security action could not be completed.'); }
    finally { setBusy(false); }
  };

  const beginEnrollment = () => run(async () => {
    const result = await enrollCustomerTotp();
    setEnrollment(result);
    setChallengeId('');
    setCode('');
    await refreshFactors();
  }, 'Scan the QR code with an authenticator app, then verify the six-digit code.');

  const verifyEnrollment = () => run(async () => {
    if (!enrollment?.id) throw new Error('Start authenticator setup first.');
    let activeChallenge = challengeId;
    if (!activeChallenge) {
      const data = await challengeCustomerTotp(enrollment.id);
      activeChallenge = data.id;
      setChallengeId(activeChallenge);
    }
    await verifyCustomerTotp({ factorId: enrollment.id, challengeId: activeChallenge, code });
    setEnrollment(null); setChallengeId(''); setCode('');
    await refreshFactors();
  }, 'Two-factor authentication is now enabled.');

  const removeFactor = (factorId) => {
    if (!window.confirm('Disable this authenticator factor?')) return;
    return run(async () => {
      await removeCustomerMfaFactor(factorId);
      await refreshFactors();
    }, 'Authenticator factor removed.');
  };

  const changeEmail = (event) => {
    event.preventDefault();
    run(() => requestCustomerEmailChange(email), 'A verification link has been sent to your new email address. Your email changes after confirmation.');
  };

  const signOutEverywhere = () => run(async () => {
    if (!window.confirm('This signs you out of this device and all other active sessions. Continue?')) return;
    await signOutAllCustomerSessions();
    await signOut();
    navigate('/login', { replace: true });
  });

  return <main className="account-page">
    <nav className="breadcrumbs"><Link to="/account">My account</Link><span> / </span><span>Account security</span></nav>
    <header className="account-heading"><div><span>ACCOUNT SETTINGS</span><h1>Account security</h1><p>Manage your email, two-factor authentication and signed-in sessions.</p></div></header>
    {notice && <p className="account-notice" role="status">{notice}</p>}
    <section className="account-content">
      <h2>Email address</h2>
      <p>Current email: <strong>{user?.email || 'Not available'}</strong></p>
      <form className="account-form" onSubmit={changeEmail}>
        <label className="field-full">New email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <button className="account-primary" disabled={busy || email.trim().toLowerCase() === user?.email?.toLowerCase()}>Request email change</button>
      </form>
      <small>Supabase sends a confirmation message before the new email becomes active. Configure both old- and new-address confirmation behavior in Supabase Authentication settings.</small>
    </section>
    <section className="account-content" style={{ marginTop: 20 }}>
      <h2>Two-factor authentication</h2>
      <p>Add an authenticator app as a second sign-in factor. Keep your authenticator available before signing out.</p>
      {factors.filter((factor) => factor.status === 'verified').map((factor) => <article className="account-record" key={factor.id}>
        <strong>Authenticator enabled</strong><p>{factor.friendly_name || 'Authenticator app'} · Added {new Date(factor.created_at).toLocaleDateString()}</p>
        <button type="button" disabled={busy} onClick={() => removeFactor(factor.id)}>Remove authenticator</button>
      </article>)}
      {!factors.some((factor) => factor.status === 'verified') && !enrollment && <button className="account-primary" type="button" disabled={busy} onClick={beginEnrollment}>Set up authenticator</button>}
      {enrollment && <div className="account-record">
        <h3>Connect your authenticator app</h3>
        {enrollment.totp?.qr_code && <img className="account-qr" src={enrollment.totp.qr_code} alt="Authenticator setup QR code" />}
        {enrollment.totp?.secret && <p>Manual setup key: <code>{enrollment.totp.secret}</code></p>}
        <p>Enter the current six-digit code from your authenticator app.</p>
        <form className="account-form" onSubmit={verifyEnrollment}>
          <label>Authentication code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" value={code} onChange={(event) => setCode(event.target.value)} required /></label>
          <button className="account-primary" disabled={busy || code.replace(/\s/g, '').length < 6}>Verify and enable</button>
        </form>
        <button type="button" onClick={() => run(async () => { await removeCustomerMfaFactor(enrollment.id); setEnrollment(null); setChallengeId(''); setCode(''); await refreshFactors(); }, 'Authenticator setup cancelled.')}>Cancel setup</button>
      </div>}
      {factors.some((factor) => factor.status === 'verified') && <p className="security-enabled">Two-factor authentication is active.</p>}
    </section>
    <section className="account-content" style={{ marginTop: 20 }}>
      <h2>Sessions</h2>
      <p>This device is signed in as <strong>{user?.email}</strong>. For privacy, the browser does not expose a complete list of your other sessions.</p>
      <button type="button" className="account-primary" disabled={busy} onClick={signOutEverywhere}>Sign out of all devices</button>
    </section>
    <p><Link to="/account/profile">Back to personal information</Link></p>
  </main>;
}
