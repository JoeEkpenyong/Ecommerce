# SHOP.CO E-Commerce

React + Vite storefront with Supabase authentication, customer accounts, commerce operations, administrator tools and a restricted customer-support workspace.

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

## Apply database migrations

Link the Supabase CLI to the correct project, then apply the migrations:

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Never put the Supabase service-role key in browser code or commit it to GitHub.

## Roles and access

SHOP.CO uses database-backed roles stored in `public.profiles.role`:

- **Customer** — can access their own profile, addresses, orders, returns, disputes, refund requests and support conversations.
- **Support staff** — can be granted selected customer-service permissions. Support staff can view customer information and orders linked to active support cases, respond to enquiries, review returns, investigate disputes, request evidence and update permitted support statuses.
- **Administrator** — has administrator access according to the assigned administrator modules. Financial operations, refunds, payment records, inventory administration, account-role management and sensitive store settings remain administrator-only.

### Support staff permissions

An administrator can grant or revoke support access from **Admin → Administrators**. Available support permissions are:

- View relevant customer information.
- View orders linked to support cases.
- Respond to customer enquiries.
- Review return requests.
- Investigate disputes and reply to customers.
- Request additional evidence.
- Update enquiry statuses.
- Update dispute statuses.

Support staff use the `/support` workspace. Customers can view replies to signed-in enquiries and respond to evidence requests under **Account → Support requests**.

Permissions are enforced by Supabase Row Level Security (RLS), database functions and private-storage policies. Hiding a button in React is not the security boundary. Support staff do not receive payment/refund permissions or access to sensitive administrative settings.

## Main application areas

- `src/pages/storefront/` — public shopping pages, product catalogue, cart and checkout.
- `src/pages/auth/` — login, registration and password recovery.
- `src/pages/account/` — customer profile, orders, returns, disputes and support requests.
- `src/pages/admin/` — administrator dashboard and management screens.
- `src/pages/support/` — restricted support workspace.
- `src/components/` — reusable interface components.
- `src/context/` — authentication and shared application state.
- `src/services/` — Supabase data access and business operations.
- `src/styles/` — page and component styles.
- `supabase/migrations/` — database schema, RLS policies and secure database functions.
- `supabase/functions/` — server-side checkout, payment and operational functions.

## Security notes

- Customer access is restricted to their own records.
- Support staff access is limited to customer-service records and the permissions granted to their account.
- Support staff cannot process refunds, manage payments, change administrator roles, adjust inventory or change sensitive store settings.
- Refund and payment processing must remain in trusted server-side functions.
- Private customer evidence is stored in private Supabase Storage buckets. Support staff can access evidence only for cases they are permitted to review.
- Administrative and support changes are recorded in the audit log where configured.

Review all Supabase migrations and RLS policies in the target project before enabling real customer traffic.
