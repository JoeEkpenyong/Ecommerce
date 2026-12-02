import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signUp } from "../../services/authService.js";

function Register() {
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    if (form.password !== form.confirmPassword) { setMessage("Your passwords do not match."); return; }
    if (form.password.length < 8) { setMessage("Your password must contain at least 8 characters."); return; }
    setLoading(true);
    try {
      const result = await signUp({ email: form.email, password: form.password, name: `${form.firstName} ${form.lastName}`.trim(), phone: form.phone });
      if (result.session) navigate("/account/dashboard");
      else setMessage("Your account has been created. Check your email if confirmation is required before signing in.");
    } catch (error) {
      setMessage(error.message || "Unable to create your account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page"><div className="auth-shell register-shell"><div className="auth-intro"><span className="auth-eyebrow">JOIN SHOP.CO</span><h1>YOUR STYLE. YOUR STORE.</h1><p>Create an account and make every shopping experience easier.</p><div className="auth-benefits"><span>✓ Keep your orders in one place</span><span>✓ Save delivery addresses</span><span>✓ Get updates on new arrivals</span></div></div>
      <section className="auth-card register-card"><Link className="auth-back-link" to="/shop">← Continue shopping</Link><h2>Create your account</h2><p className="auth-card-description">Fill in your details to get started.</p>
        <form className="auth-form" onSubmit={submit}><div className="auth-two-fields"><label className="auth-field">First name<input name="firstName" value={form.firstName} onChange={update} autoComplete="given-name" required /></label><label className="auth-field">Last name<input name="lastName" value={form.lastName} onChange={update} autoComplete="family-name" required /></label></div>
          <label className="auth-field">Email address<input type="email" name="email" value={form.email} onChange={update} autoComplete="email" required /></label><label className="auth-field">Phone number<input type="tel" name="phone" value={form.phone} onChange={update} autoComplete="tel" required /></label>
          <label className="auth-field">Password<input type="password" name="password" value={form.password} onChange={update} minLength={8} autoComplete="new-password" required /></label><label className="auth-field">Confirm password<input type="password" name="confirmPassword" value={form.confirmPassword} onChange={update} minLength={8} autoComplete="new-password" required /></label>
          <p className="auth-message" role="status" aria-live="polite">{message}</p><button className="auth-submit" type="submit" disabled={loading}>{loading ? "Creating account…" : "Create Account →"}</button>
        </form><p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </section></div></main>
  );
}

export default Register;
