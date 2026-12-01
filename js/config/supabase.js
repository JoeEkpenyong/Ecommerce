/*
 * SHOP.CO public browser configuration.
 * Fill in the four values below when you are ready to connect Supabase,
 * your backend API and Paystack. Never put a service-role key or Paystack
 * secret key in this file; only public client keys belong in browser code.
 */
const PROJECT_URL = "";
const PUBLIC_ANON_KEY = "";
const BACKEND_API_URL = "";
const PAYSTACK_PUBLIC_KEY = "";

if (PROJECT_URL) window.SHOPCO_SUPABASE_URL = PROJECT_URL;
if (PUBLIC_ANON_KEY) window.SHOPCO_SUPABASE_ANON_KEY = PUBLIC_ANON_KEY;
if (BACKEND_API_URL) window.SHOPCO_API_BASE_URL = BACKEND_API_URL;
if (PAYSTACK_PUBLIC_KEY) window.PAYSTACK_PUBLIC_KEY = PAYSTACK_PUBLIC_KEY;

export const SUPABASE_URL = window.SHOPCO_SUPABASE_URL || PROJECT_URL;
export const SUPABASE_ANON_KEY = window.SHOPCO_SUPABASE_ANON_KEY || PUBLIC_ANON_KEY;
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export let supabase = null;

let clientPromise = null;

async function loadSupabaseLibrary() {
  if (window.supabase?.createClient) return;
  if (!clientPromise) {
    clientPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("The Supabase library could not be loaded. Check your network connection."));
      document.head.append(script);
    });
  }
  try {
    await clientPromise;
  } catch (error) {
    clientPromise = null;
    throw error;
  }
  if (!window.supabase?.createClient) {
    clientPromise = null;
    throw new Error("The Supabase browser library did not initialize.");
  }
}

export async function getSupabaseClient() {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured. Add your project URL and public anon key in js/config/supabase.js.");
  }
  if (supabase) return supabase;
  await loadSupabaseLibrary();
  if (supabase) return supabase;
  supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return supabase;
}

export function requireSupabase() {
  if (!supabase) throw new Error("Initialize the Supabase client with getSupabaseClient() before using it.");
  return supabase;
}

/**
 * Backend request wrapper. Protected endpoints receive the current Supabase
 * access token. Server-side authorization and validation are still required.
 */
export async function apiRequest(endpoint, options = {}) {
  const baseUrl = String(window.SHOPCO_API_BASE_URL || BACKEND_API_URL || "").replace(/[/]+$/, "");
  if (!baseUrl) {
    throw new Error("The backend API URL is not configured. Add it in js/config/supabase.js before making server requests.");
  }

  const url = new URL(String(endpoint).replace(/^[/]+/, ""), baseUrl + "/");
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");

  if (isSupabaseConfigured) {
    try {
      const client = await getSupabaseClient();
      const { data } = await client.auth.getSession();
      if (data.session?.access_token) headers.set("Authorization", "Bearer " + data.session.access_token);
    } catch (error) {
      if (/network|library/i.test(error.message || "")) throw error;
    }
  }

  const hasBody = options.body !== undefined && options.body !== null;
  if (hasBody && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      body: hasBody && typeof options.body !== "string" && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
      credentials: options.credentials || "same-origin"
    });
  } catch {
    throw new Error("A network error prevented the request. Check your connection and try again.");
  }

  const contentType = response.headers.get("content-type") || "";
  let payload;
  try {
    payload = contentType.includes("application/json") ? await response.json() : await response.text();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }

  if (!response.ok) {
    const message = payload && typeof payload === "object" && payload.message
      ? payload.message
      : "Request failed with status " + response.status;
    if (response.status === 401) throw new Error("Your session has expired. Please sign in again.");
    if (response.status === 403) throw new Error("You do not have permission to perform this action.");
    throw new Error(message);
  }
  return payload;
}
