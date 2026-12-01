const SESSION_KEY = "shopco-session";
const PROFILE_KEY = "shopco-profile";

export async function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
  catch { return null; }
}

export async function getProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); }
  catch { return null; }
}

export async function signIn({ email }) {
  if (!email) throw new Error("Enter your email address.");
  throw new Error("Live sign-in is not enabled yet. Connect Supabase Auth before accepting customer credentials.");
}

export async function signUp({ email }) {
  if (!email) throw new Error("Enter your email address.");
  throw new Error("Live registration is not enabled yet. Connect Supabase Auth before creating customer accounts.");
}

export async function signOut() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(PROFILE_KEY);
  return true;
}

export async function updateProfile(changes) {
  const current = await getProfile() || {};
  const next = { ...current, ...changes, updatedAt: new Date().toISOString() };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  return next;
}
