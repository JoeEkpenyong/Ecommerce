import { supabase } from '../config/supabase.js';

function requireSupabase() {
  if (!supabase) {
    throw new Error('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.');
  }
  return supabase;
}

export async function registerCustomer({ fullName, email, password }) {
  const client = requireSupabase();
  return client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { full_name: fullName.trim() },
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  });
}

export async function loginCustomer({ email, password }) {
  return requireSupabase().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
}

export async function logoutCustomer() {
  return requireSupabase().auth.signOut({ scope: 'local' });
}

export async function sendPasswordReset(email) {
  return requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
}

export async function resendSignupConfirmation(email) {
  return requireSupabase().auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
}

export async function updateCustomerPassword(password) {
  return requireSupabase().auth.updateUser({ password });
}

export async function refreshCustomerSession() {
  return requireSupabase().auth.refreshSession();
}

export async function getCurrentSession() {
  return requireSupabase().auth.getSession();
}
