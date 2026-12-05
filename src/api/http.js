/**
 * Small Fetch API client for endpoints that require direct HTTP requests.
 * Supabase SDK operations should continue to use the Supabase client.
 */
export async function requestJson(url, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const response = await fetch(url, {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = typeof payload === 'object' && payload
      ? payload.message || payload.error
      : payload;
    throw new Error(message || `Request failed with status ${response.status}.`);
  }
  return payload;
}

export const getJson = (url, options = {}) => requestJson(url, { ...options, method: 'GET' });
export const postJson = (url, body, options = {}) => requestJson(url, { ...options, method: 'POST', body });
