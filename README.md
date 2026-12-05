# SHOP.CO E-Commerce

React + Vite storefront with Supabase authentication and customer/admin interface scaffolding.

## Run locally

```bash
npm install
npm run dev
```

Create a `.env` file in the project root (do not commit it):

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Restart the Vite server after changing environment variables.

## Current application features

- Responsive storefront, product catalogue, filters, product details and cart.
- Customer registration, login and password reset through Supabase Auth when configured.
- Customer profile, order history and wishlist screens.
- Checkout creates an unpaid local demonstration order and clears the cart.
- Contact messages and newsletter signups are stored in the current browser.
- Admin catalogue, order status and customer screens are browser-local demonstration tools.
- Admin routes require the signed-in user's Supabase `app_metadata.role` to equal `admin`.

## Important production requirements

The local demonstration storage is not a production database. Browser-local orders, product changes, contact messages, newsletter subscriptions and profile details do not sync between devices and can be cleared by the user.

Before accepting real orders:
1. Add and apply Supabase database migrations for products, profiles, orders and order items.
2. Add Row Level Security policies so customers can only read their own records and administrators have server-verified privileges.
3. Set administrator roles using a trusted server or the Supabase SQL editor. Do not set admin roles from client-side code.
4. Implement a server-side payment flow (for example, a Paystack Edge Function), verify payment callbacks/webhooks, and only mark orders paid after server verification.
5. Connect transactional email, contact support and newsletter subscription delivery.
6. Configure shipping, taxes, currency and real inventory rules.

To grant an account administrator access for testing, use the Supabase SQL editor with the actual account email:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'admin@example.com';
```

The administrator must sign out and sign in again for the updated app metadata to appear in the session. Use this only for a trusted account.

## Project structure

- `src/pages/storefront/` — public shopping pages
- `src/pages/auth/` — login and registration
- `src/pages/account/` — customer account pages
- `src/pages/admin/` — administration screens
- `src/components/` — reusable interface components
- `src/context/` — authentication state
- `src/services/` — browser storage and store operations
- `src/styles/` — page and component styles
- `supabase/` — database migrations and Edge Functions
