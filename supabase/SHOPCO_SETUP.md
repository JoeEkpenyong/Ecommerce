# SHOP.CO production setup

This repository is a **single-vendor store**. Customers buy from SHOP.CO; there are no seller accounts or vendor commissions.

## 1. Connect Supabase

1. Create a Supabase project.
2. Copy its Project URL and anon/public key into a local `.env` file using `.env.example`.
3. Never put the service-role key or Paystack secret in a Vite environment variable.
4. Install the Supabase CLI and link this repository to your project.
5. Run `supabase db push` to apply the migrations in `supabase/migrations`.

## 2. Configure Supabase Authentication

In Supabase Dashboard → Authentication → URL Configuration:

- Set **Site URL** to your deployed website origin, for example `https://your-domain.vercel.app`.
- Add these exact Redirect URLs:
  - `http://localhost:5173/auth/callback`
  - `http://localhost:5173/reset-password`
  - `https://YOUR_DEPLOYED_DOMAIN/auth/callback`
  - `https://YOUR_DEPLOYED_DOMAIN/reset-password`
- Enable Email provider under Authentication → Providers → Email.
- Keep email confirmation enabled for customer registration.
- Configure the confirmation and password-recovery email templates to use the Supabase confirmation URL variable, normally `{{ .ConfirmationURL }}`.
- Configure SMTP before production so confirmation and recovery emails are reliably delivered. Supabase's default email service is intended for limited testing.

The app uses Supabase Auth's persistent browser session, automatic token refresh, PKCE flow, and URL callback detection. Customers can register, confirm their email, log in, request a password reset, and set a new password.

## 3. Configure an administrator

Create a normal user through the registration page and confirm the email. In Supabase SQL editor, find that user's UUID in Authentication → Users, then run:

```sql
update public.profiles
set role = 'admin'
where id = 'PASTE_AUTH_USER_UUID_HERE';
```

Only trusted project owners should promote administrators. Never allow customers to set their own role. The browser reads the protected profile role to decide whether to show admin routes, while database row-level security independently enforces access.

## 4. Add catalogue records

The migration seeds the current twelve sample storefront products with the prices and USD currency already shown in the UI, and assigns 20 as placeholder stock for each. Replace these sample prices and stock quantities with your actual business values before launch.

## 5. Configure Paystack

Set these secrets for Supabase Edge Functions (not in the frontend):

- `PAYSTACK_SECRET_KEY`: Paystack test secret for testing, then live secret after approval.
- `PAYSTACK_CALLBACK_URL`: your deployed checkout callback URL.
- `SHOPCO_SHIPPING_FEE`: numeric shipping fee in the same currency as the products.

Deploy functions:

```bash
supabase functions deploy create-order
supabase functions deploy initialize-payment
supabase functions deploy verify-payment
supabase functions deploy payment-webhook
supabase secrets set PAYSTACK_SECRET_KEY=YOUR_SECRET
supabase secrets set PAYSTACK_CALLBACK_URL=https://YOUR_DOMAIN/payment/callback
supabase secrets set SHOPCO_SHIPPING_FEE=0
```

In the Paystack dashboard, register the deployed `payment-webhook` function URL as a webhook. Use test credentials first. Never trust a browser redirect as proof of payment: the verify function and signed webhook verify the provider response.

## 6. Deploy the frontend

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project → Settings → Environment Variables, then redeploy.

## Important implementation notes

- Database row-level security separates customer-owned records from administrator access.
- Orders and prices are calculated on the server from database product records, not trusted from browser-submitted prices.
- The service-role key must remain a Supabase function secret. It must never be committed to Git or exposed to the browser.
