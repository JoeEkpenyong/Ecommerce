import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signIn } from "../../services/authService.js";

function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      await signIn(form);
      navigate("/account/dashboard");
    } catch (error) {
      setMessage(error.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page"><div className="auth-shell"><div className="auth-intro"><span className="auth-eyebrow">WELCOME BACK</span><h1>GOOD TO SEE YOU AGAIN.</h1><p>Sign in to access your orders, manage your account and keep shopping your favourite styles.</p><div className="auth-benefits"><span>✓ Track your orders</span><span>✓ Save your favourite styles</span><span>✓ Enjoy a faster checkout</span></div></div>
      <section className="auth-card" aria-labelledby="login-title"><Link className="auth-back-link" to="/shop">← Continue shopping</Link><h2 id="login-title">Sign in to your account</h2><p className="auth-card-description">Enter your details below to continue.</p>
        <form className="auth-form" onSubmit={submit}><label className="auth-field">Email address<input type="email" name="email" value={form.email} onChange={update} autoComplete="email" required /></label><label className="auth-field">Password<input type="password" name="password" value={form.password} onChange={update} autoComplete="current-password" required /></label><p className="auth-message" role="status" aria-live="polite">{message}</p><button className="auth-submit" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign In →"}</button></form>
        <p className="auth-switch">Don't have an account? <Link to="/register">Create an account</Link></p>
      </section></div></main>
  );
}

export default Login;
