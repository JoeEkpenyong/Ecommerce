import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signUp } from "../../services/authService.js";
import { isSupabaseConfigured } from "../../config/supabase.js";

export default function Register() {
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "", terms: false });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  function update(event) {
    const { name, value, type, checked } = event.target;
    setForm(current => ({ ...current, [name]: type === "checkbox" ? checked : value }));
  }
  async function submit(event) {
    event.preventDefault();
    setMessage("");
    if (form.password !== form.confirmPassword) { setMessage("Your passwords do not match."); return; }
    if (!form.terms) { setMessage("Please agree to the Terms & Conditions to continue."); return; }
    if (!isSupabaseConfigured) { setMessage("Registration is not configured. Add your Supabase project URL and public anon key in src/config/supabase.js."); return; }
    setLoading(true);
    try {
      const result = await signUp({ email: form.email, password: form.password, name: form.firstName + " " + form.lastName, phone: form.phone });
      setMessage(result.session ? "Your account has been created." : "Account created. Check your email for the confirmation link.");
      if (result.session) navigate("/account/dashboard");
    } catch (error) { setMessage(error.message || "Unable to create your account."); }
    finally { setLoading(false); }
  }
  return <section className="auth-page page-container"><div className="auth-card">
    <h1>CREATE ACCOUNT</h1><p>Join SHOP.CO and discover your style.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>First name<input name="firstName" value={form.firstName} onChange={update} required /></label>
      <label>Last name<input name="lastName" value={form.lastName} onChange={update} required /></label>
      <label>Email address<input type="email" name="email" value={form.email} onChange={update} required /></label>
      <label>Phone number<input type="tel" name="phone" value={form.phone} onChange={update} /></label>
      <label>Password<span className="password-input"><input type={showPassword ? "text" : "password"} name="password" value={form.password} onChange={update} minLength="8" required /><button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></span></label>
      <label>Confirm password<input type={showPassword ? "text" : "password"} name="confirmPassword" value={form.confirmPassword} onChange={update} minLength="8" required /></label>
      <label className="checkbox-field"><input type="checkbox" name="terms" checked={form.terms} onChange={update} /> I agree to the Terms & Conditions</label>
      <p role="alert" aria-live="polite">{message}</p>
      <button className="button button-primary" type="submit" disabled={loading}>{loading ? "Creating account…" : "Create Account →"}</button>
    </form><p>Already have an account? <Link to="/login">Sign in</Link></p>
  </div></section>;
}