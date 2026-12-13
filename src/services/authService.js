import { supabase } from '../config/supabase.js';

export const PASSWORD_MIN_LENGTH = 8;

export function normalizePhoneNumber(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const compact = raw.replace(/[\s()-]/g, '');
  if (/^0[789][01]\d{8}$/.test(compact)) return '+234' + compact.slice(1);
  if (/^234[789][01]\d{8}$/.test(compact)) return '+' + compact;
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  throw new Error('Enter a valid phone number, for example 08012345678 or +2348012345678.');
}

export function validatePassword(password) {
  const value = String(password || '');
  if (value.length < PASSWORD_MIN_LENGTH) return 'Use at least 8 characters for your password.';
  if (!/[A-Z]/.test(value)) return 'Add at least one uppercase letter to your password.';
  if (!/[a-z]/.test(value)) return 'Add at least one lowercase letter to your password.';
  if (!/[0-9]/.test(value)) return 'Add at least one number to your password.';
  return '';
}

export function friendlyAuthError(error) {
  const message = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '').toLowerCase();
  if (message.includes('already registered') || message.includes('user already exists') || code.includes('user_already_exists')) return 'An account may already exist with this email. Try logging in or use Forgot password.';
  if (message.includes('invalid login credentials') || message.includes('invalid credentials')) return 'The email address or password is incorrect. Check your details and try again.';
  if (message.includes('email not confirmed')) return 'Please confirm your email address before logging in. Check your inbox or request a new confirmation email.';
  if (message.includes('password should be at least') || message.includes('weak_password')) return 'Your password does not meet the security requirements. Use at least 8 characters with uppercase, lowercase and a number.';
  if (message.includes('rate limit')) return 'Too many requests. Please wait a little while and try again.';
  if (message.includes('signup is disabled') || message.includes('email_provider_disabled')) return 'Email registration is currently disabled in Supabase. Enable Email sign-ups in the Supabase Authentication settings.';
  if (message.includes('network') || message.includes('fetch')) return 'We could not reach the authentication service. Check your internet connection and try again.';
  return error?.message || 'Something went wrong. Please try again.';
}

function requireSupabase() {
  if (!supabase) throw new Error('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.');
  return supabase;
}

export async function registerCustomer({ fullName, email, phone, password }) {
  const normalizedPhone = normalizePhoneNumber(phone);
  return requireSupabase().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName.trim(), phone: normalizedPhone }, emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
}

export async function loginCustomer({ email, password }) {
  const client = requireSupabase();
  const result = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (result.error) return result;

  const userId = result.data?.user?.id;
  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();

  // Do not allow access when the account type cannot be verified.
  if (profileError || profile?.role === 'admin') {
    await client.auth.signOut({ scope: 'local' });
    return {
      data: { user: null, session: null },
      error: new Error(profile?.role === 'admin'
        ? 'Administrator accounts cannot sign in to the customer storefront. Please use the SHOP.CO Admin dashboard.'
        : 'We could not verify your account type. Please try again or contact support.'),
    };
  }

  return result;
}
export async function logoutCustomer() { return requireSupabase().auth.signOut({ scope: 'local' }); }
export async function sendPasswordReset(email) {
  return requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/reset-password` });
}
export async function resendSignupConfirmation(email) {
  return requireSupabase().auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
}
export async function updateCustomerPassword(password) {
  const validation = validatePassword(password);
  if (validation) throw new Error(validation);
  return requireSupabase().auth.updateUser({ password });
}
export async function changeCustomerPassword({ currentPassword, newPassword }) {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user?.email) throw new Error('Please sign in again before changing your password.');
  const validation = validatePassword(newPassword);
  if (validation) throw new Error(validation);
  const { error: verifyError } = await client.auth.signInWithPassword({ email: user.email, password: currentPassword });
  if (verifyError) throw new Error('Your current password is incorrect.');
  return client.auth.updateUser({ password: newPassword });
}
export async function refreshCustomerSession() { return requireSupabase().auth.refreshSession(); }
export async function getCurrentSession() { return requireSupabase().auth.getSession(); }

/** Request an email-address change. Supabase sends verification to the new address. */
export async function requestCustomerEmailChange(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Enter a valid email address.');
  const { data, error } = await requireSupabase().auth.updateUser({ email: value });
  if (error) throw error;
  return data;
}

/** Return the signed-in customer's enrolled MFA factors. */
export async function listCustomerMfaFactors() {
  const { data, error } = await requireSupabase().auth.mfa.listFactors();
  if (error) throw error;
  return data;
}

export async function enrollCustomerTotp() {
  const { data, error } = await requireSupabase().auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'SHOP.CO authenticator',
  });
  if (error) throw error;
  return data;
}

export async function verifyCustomerTotp({ factorId, challengeId, code }) {
  const client = requireSupabase();
  const { error: verifyError } = await client.auth.mfa.verify({
    factorId,
    challengeId,
    code: String(code || '').replace(/\s/g, ''),
  });
  if (verifyError) throw verifyError;
  return client.auth.mfa.getAuthenticatorAssuranceLevel();
}

export async function removeCustomerMfaFactor(factorId) {
  const { error } = await requireSupabase().auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

export async function signOutAllCustomerSessions() {
  const { error } = await requireSupabase().auth.signOut({ scope: 'global' });
  if (error) throw error;
}

export async function challengeCustomerTotp(factorId) {
  const { data, error } = await requireSupabase().auth.mfa.challenge({ factorId });
  if (error) throw error;
  return data;
}
