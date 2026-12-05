# SHOP.CO production setup

This repository is a **single-vendor store**. Customers buy from SHOP.CO; there are no seller accounts or vendor commissions.

## 1. Connect Supabase

1. Create a Supabase project.
2. Copy its Project URL and anon/public key into a local `.env` file using `.env.example`.
3. Never put the service-role key or Paystack secret in a Vite environment variable.
4. Install the Supabase CLI and link this repository to your project.
5. Run `supabase db push` to apply the migration in `supabase/migrations`.

## 2. Configure an administrator

Create a normal user through the registration page. In the Supabase SQL editor, find that user's UUID in Authentication → Users, then run:

```sql
update public.profiles
set role = 'admin'
where id = 'PASTE_AUTH_USER_UUID_HERE';
```

Only trusted project owners should promote administrators. Never allow customers to set their own role.

## 3. Add catalogue records

The migration creates the database catalogue but does not invent your real stock, SKU, final selling prices, or product photos. Add your actual categories and products in the Supabase Table Editor or through the admin product workflow after signing in as an administrator. Product prices are stored in the currency recorded on each product (NGN by default); confirm your actual pricing before enabling payments.

## 4. Configure Paystack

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

## 5. Deploy the frontend

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project → Settings → Environment Variables, then redeploy.

## Important implementation notes

- Database row-level security separates customer-owned records from administrator access.
- Orders and prices are calculated on the server from database product records, not trusted from browser-submitted prices.
- The migration includes profiles, categories, products, addresses, orders, order items, payments, returns, disputes, notifications and contact messages.
- Before launch, add real catalogue data, confirm currency/shipping/tax/return policies, test all payment outcomes in Paystack test mode, and review the SQL policies against your operational requirements.
- The service-role key must remain a Supabase function secret. It must never be committed to Git or exposed to the browser.
