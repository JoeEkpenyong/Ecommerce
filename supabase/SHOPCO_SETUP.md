# SHOP.CO production setup

This repository is a **single-vendor store**. Customers buy from SHOP.CO; there are no seller accounts or vendor commissions.

## 1. Connect Supabase

1. Create a Supabase project.
2. Copy its Project URL and anon/public key into a local `.env` file using `.env.example`.
3. Never put the service-role key or Paystack secret in a Vite environment variable.
4. Install the Supabase CLI and link this repository to your project.
5. Run `supabase db push` to apply all migrations in `supabase/migrations`, including the commerce database expansion migration.

## 2. Database modules

The PostgreSQL schema is split into the initial store foundation and an additive expansion migration.

| Area | Tables |
|---|---|
| Customer accounts | `profiles`, `addresses` |
| Catalogue | `categories`, `products`, `product_variants` |
| Stock control | `inventory`, `inventory_movements` |
| Customer shopping | `carts`, `cart_items`, `wishlists` |
| Orders and payment | `orders`, `order_items`, `payments` |
| Delivery | `shipments` |
| After-sales | `returns`, `refunds`, `disputes`, `dispute_messages` |
| Engagement | `reviews`, `coupons`, `coupon_redemptions`, `notifications` |
| Store operations | `contact_messages`, `audit_logs` |

Product variations store size, colour and additional attributes independently of the product. Inventory rows track on-hand and reserved quantities and inventory movements are recorded when stock changes. The old `products.stock_quantity` field remains for compatibility with the current checkout Edge Function and demo catalogue; migrate checkout to variant inventory before relying on the new stock ledger for live sales.

## 3. Database security

Row Level Security is enabled for the new tables. Customers can access their own carts, wishlists, orders, addresses, returns, disputes, notifications, refunds and shipments. Published reviews and active catalogue information can be read publicly. Only administrators can manage catalogue records, inventory, shipments, refunds, coupons, review moderation and audit logs.

Audit records are written by database triggers for sensitive data changes. Browser clients cannot insert or edit audit log entries directly. The administrator UI's route guard is only a user-interface check; PostgreSQL RLS is the actual data access boundary.

## 4. Configure Supabase Authentication

In Supabase Dashboard → Authentication → URL Configuration:

- Set **Site URL** to your deployed website origin, for example `https://your-domain.vercel.app`.
- Add these exact Redirect URLs:
  - `http://localhost:5173/auth/callback`
  - `http://localhost:5173/reset-password`
  - `https://YOUR_DEPLOYED_DOMAIN/auth/callback`
  - `https://YOUR_DEPLOYED_DOMAIN/reset-password`
- Enable Email provider under Authentication → Providers → Email.
- Keep email confirmation enabled for customer registration.
- Configure confirmation and password-recovery email templates to use the Supabase confirmation URL variable, normally `{{ .ConfirmationURL }}`.
- Configure SMTP before production so confirmation and recovery emails are reliably delivered.

## 5. Configure an administrator

Create a normal user through the registration page and confirm the email. In Supabase SQL editor, find that user's UUID in Authentication → Users, then run:

```sql
update public.profiles
set role = 'admin'
where id = 'PASTE_AUTH_USER_UUID_HERE';
```

Only trusted project owners should promote administrators. Never allow customers to set their own role.

## 6. Connect the frontend database services

The reusable Supabase data-access functions are in `src/services/databaseService.js`. They cover catalogue queries, product variants, customer carts, wishlists, reviews, shipment and refund status, dispute messages, coupon lookup, inventory administration, product administration and audit-log retrieval. Existing pages still contain some demo/local-storage flows; migrate those screens to these functions before treating every database module as live in the storefront.

## 7. Configure Paystack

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

## 8. Deploy the frontend

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project → Settings → Environment Variables, then redeploy.

## Important production notes

- The migration seeds sample products with placeholder inventory. Confirm all product prices, currencies, SKUs and quantities before launch.
- Existing checkout still uses the original product stock field; the new inventory ledger is ready but checkout must be migrated to atomic variant-level reservations before live inventory operations.
- Coupon lookup is available in the client data service, but coupon usage limits and redemption must be enforced atomically in the trusted checkout Edge Function before enabling coupons for real orders.
- Refund rows are records of refund workflow; actual Paystack refunds must be executed and verified by a secured server-side Edge Function.
- Never expose the Supabase service-role key or Paystack secret in browser code or commit them to Git.
