/**
 * Safe browser storage helpers.
 * Use localStorage for data that should survive browser restarts and
 * sessionStorage for temporary data that should disappear when the tab closes.
 */
function getStorage(type) {
  if (typeof window === 'undefined') return null;
  try {
    return type === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function readStorage(key, fallback = null, type = 'local') {
  try {
    const storage = getStorage(type);
    if (!storage) return fallback;
    const value = storage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value, type = 'local') {
  const storage = getStorage(type);
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key, type = 'local') {
  const storage = getStorage(type);
  if (!storage) return;
  try { storage.removeItem(key); } catch { /* Storage may be blocked. */ }
}

export const readSession = (key, fallback = null) => readStorage(key, fallback, 'session');
export const writeSession = (key, value) => writeStorage(key, value, 'session');
export const removeSession = (key) => removeStorage(key, 'session');
