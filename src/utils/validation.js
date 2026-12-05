/** Shared client-side validation helpers for storefront and account forms. */
export const isRequired = (value) => String(value ?? '').trim().length > 0;
export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
export const isPhone = (value) => /^[+\d][\d\s().-]{6,19}$/.test(String(value ?? '').trim());
export const isStrongEnoughPassword = (value, minimum = 8) => String(value ?? '').length >= minimum;

export function validateFields(values, rules) {
  const errors = {};
  for (const [field, checks] of Object.entries(rules)) {
    for (const check of checks) {
      if (!check.test(values[field])) {
        errors[field] = check.message;
        break;
      }
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export const requiredRule = (message = 'This field is required.') => ({
  test: isRequired, message,
});
export const emailRule = (message = 'Enter a valid email address.') => ({
  test: isEmail, message,
});
export const phoneRule = (message = 'Enter a valid phone number.') => ({
  test: isPhone, message,
});
