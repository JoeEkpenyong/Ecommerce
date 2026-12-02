import { getSupabaseClient, isSupabaseConfigured } from "../config/supabase.js";

const SESSION_KEY = "shopco-session";
const PROFILE_KEY = "shopco-profile";

function normalizeError(error, fallback) {
  const message = error?.message || fallback;
  if (/invalid login credentials/i.test(message)) return "The email address or password is incorrect.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email address before signing in.";
  if (/user already registered/i.test(message)) return "An account with this email address already exists.";
  if (/network|fetch failed|failed to fetch/i.test(message)) return "A network error occurred. Check your connection and try again.";
  return message;
}

export async function getSession() {
  if (!isSupabaseConfigured) return null;
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session || null;
  } catch (error) {
    throw new Error(normalizeError(error, "Unable to check your session."));
  }
}

export async function getProfile() {
  if (!isSupabaseConfigured) {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); }
    catch { return null; }
  }
  const session = await getSession();
  const user = session?.user;
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || "",
    name: user.user_metadata?.full_name || "",
    phone: user.user_metadata?.phone || "",
    ...user.user_metadata
  };
}

export async function signIn({ email, password } = {}) {
  if (!email || !password) throw new Error("Enter your email address and password.");
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password
    });
    if (error) throw error;
    if (!data.session) throw new Error("Sign-in did not return an active session.");
    const profile = {
      id: data.user.id,
      email: data.user.email || email,
      name: data.user.user_metadata?.full_name || "",
      phone: data.user.user_metadata?.phone || "",
      ...data.user.user_metadata
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return data;
  } catch (error) {
    throw new Error(normalizeError(error, "Unable to sign in."));
  }
}

export async function signUp({ email, password, name = "", phone = "" } = {}) {
  if (!email || !password) throw new Error("Enter an email address and password.");
  if (String(password).length < 8) throw new Error("Your password must contain at least 8 characters.");
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.signUp({
      email: String(email).trim().toLowerCase(),
      password,
      options: { data: { full_name: String(name).trim(), phone: String(phone).trim() } }
    });
    if (error) throw error;
    return data;
  } catch (error) {
    throw new Error(normalizeError(error, "Unable to create your account."));
  }
}

export async function signOut() {
  if (!isSupabaseConfigured) {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PROFILE_KEY);
    return true;
  }
  try {
    const client = await getSupabaseClient();
    const { error } = await client.auth.signOut();
    if (error) throw error;
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PROFILE_KEY);
    return true;
  } catch (error) {
    throw new Error(normalizeError(error, "Unable to sign out."));
  }
}

export async function updateProfile(changes = {}) {
  const allowed = {
    full_name: changes.name ?? changes.full_name,
    phone: changes.phone,
    city: changes.city
  };
  Object.keys(allowed).forEach((key) => {
    if (allowed[key] === undefined) delete allowed[key];
  });
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.updateUser({ data: allowed });
    if (error) throw error;
    const profile = {
      id: data.user.id,
      email: data.user.email || "",
      name: data.user.user_metadata?.full_name || "",
      phone: data.user.user_metadata?.phone || "",
      ...data.user.user_metadata
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return profile;
  } catch (error) {
    throw new Error(normalizeError(error, "Unable to update your profile."));
  }
}
