import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signIn } from "../../services/authService.js";
import { isSupabaseConfigured } from "../../config/supabase.js";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();

  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    if (!isSupabaseConfigured) {
      setMessage("Authentication is not configured. Add your Supabase project URL and public anon key in src/config/supabase.js.");
      return;
    }
    setLoading(true);
    try {
      await signIn(form);
      const requested = params.get("redirect");
      const safe = requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/account/dashboard";
      navigate(safe, { replace: true });
    } catch (error) {
      setMessage(error.message || "Unable to sign in. Please try again.");
    } finally { setLoading(false); }
  }

  return <section className="auth-page page-container">
    <div className="auth-card"><h1>WELCOME BACK</h1><p>Sign in to your SHOP.CO account.</p>
      <form className="auth-form" onSubmit={submit}>
        <label>Email address<input type="email" name="email" value={form.email} onChange={update} autoComplete="email" required /></label>
        <label>Password<span className="password-input"><input type={showPassword ? "text" : "password"} name="password" value={form.password} onChange={update} autoComplete="current-password" required /><button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></span></label>
        <p role="alert" aria-live="polite">{message}</p>
        <button className="button button-primary" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign In →"}</button>
      </form>
      <p>Don't have an account? <Link to="/register">Create an account</Link></p>
    </div>
  </section>;
}