/*
 * Supabase setup.
 * Supply the project URL and anon key through the page configuration.
 * Never put a Supabase service-role key in browser code.
 */
export const SUPABASE_URL = window.SHOPCO_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = window.SHOPCO_SUPABASE_ANON_KEY || "";
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const supabase = window.supabase?.createClient && isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL, anon key and official browser client.");
  return supabase;
}


/**
 * Fetch wrapper for configured backend endpoints.
 * Configure SHOPCO_API_BASE_URL in the page before loading this module.
 * Never place private/server secrets in browser JavaScript.
 */
export async function apiRequest(endpoint, options = {}) {
  const baseUrl = String(window.SHOPCO_API_BASE_URL || "").replace(/[/]+$/, "");
  if (!baseUrl) {
    throw new Error("The backend API URL is not configured. Set SHOPCO_API_BASE_URL before making server requests.");
  }

  const url = new URL(String(endpoint).replace(/^[/]+/, ""), baseUrl + "/");
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");

  const hasBody = options.body !== undefined && options.body !== null;
  if (hasBody && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    body: hasBody && typeof options.body !== "string" && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body,
    credentials: options.credentials || "same-origin",
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = payload && typeof payload === "object" && payload.message
      ? payload.message
      : "Request failed with status " + response.status;
    throw new Error(message);
  }

  return payload;
}
