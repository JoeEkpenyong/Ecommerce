# SHOP.CO Supabase deployment and operations

SHOP.CO is a single-vendor store. Customers purchase from SHOP.CO; there are no seller accounts or vendor commissions.

## Apply database migrations
The migrations are additive and must be applied in filename order. The first three were previously applied manually in the Supabase SQL Editor. Apply the new migration \`202612050004_storage_checkout_operations.sql\` in SQL Editor after those three, or use the Supabase CLI after linking the project.

## Storage buckets
The migrations create:
- \`product-images\` and \`category-images\`: public read, administrator-only upload/update/delete.
- \`customer-evidence\`, \`return-attachments\`, and \`application-media\`: private. Authenticated users may upload/read only within a folder named with their own auth UUID; administrators may read/manage evidence using Storage policies.

Use \`src/services/storageService.js\` for validated uploads. Store returned object paths in the relevant product, return or dispute record. Use short-lived signed URLs to display private attachments. Never make evidence buckets public.

## Edge Functions
Deploy after applying the migration:
\`\`\`bash
supabase functions deploy create-order
supabase functions deploy adjust-inventory
supabase functions deploy initialize-payment
supabase functions deploy verify-payment
supabase functions deploy payment-webhook
supabase functions deploy process-refund
supabase functions deploy resolve-dispute
supabase functions deploy send-notification
supabase functions deploy scheduled-maintenance
\`\`

Set secrets (never in Vite variables):
\`\`\`bash
supabase secrets set PAYSTACK_SECRET_KEY=YOUR_PAYSTACK_TEST_SECRET
supabase secrets set PAYSTACK_CALLBACK_URL=https://YOUR_DOMAIN/payment/callback
supabase secrets set SHOPCO_SHIPPING_FEE=0
supabase secrets set SCHEDULED_TASK_SECRET=GENERATE_A_LONG_RANDOM_SECRET
supabase secrets set RESEND_API_KEY=YOUR_RESEND_API_KEY
supabase secrets set NOTIFICATION_FROM_EMAIL="SHOP.CO <orders@YOUR_VERIFIED_DOMAIN>"
\`\`
Supabase supplies \`SUPABASE_URL\`, \`SUPABASE_ANON_KEY\`, and \`SUPABASE_SERVICE_ROLE_KEY\` to deployed functions. Do not set or expose the service-role key in the browser.

## Function responsibilities
- \`create-order\`: validates the signed-in user and calls a transaction-safe SQL function that validates prices/variants, locks inventory and reserves stock for 30 minutes.
- \`initialize-payment\`: initializes Paystack using the server-calculated order total.
- \`verify-payment\` and \`payment-webhook\`: verify provider status, amount and currency, then commit reserved stock exactly once.
- \`process-refund\`: admin-only Paystack refund execution for a successful payment.
- \`resolve-dispute\`: admin-only dispute status/resolution operation with customer notification.
- \`send-notification\`: admin-only in-app notification; sends email when Resend secrets are configured.
- \`scheduled-maintenance\`: releases expired stock reservations. Invoke it every 5-10 minutes with an external scheduler or Supabase Cron/pg_net using the \`SCHEDULED_TASK_SECRET\`.

## Important production checks
1. Start with Paystack test credentials and a small test order.
2. Verify the Paystack webhook signature in the dashboard using the deployed \`payment-webhook\` URL.
3. Configure a verified sender domain in Resend before enabling customer emails.
4. Test Storage policies with a customer account and an administrator account.
5. Seed \`inventory\` rows for every product variant before selling variants. The migration seeds base-product inventory from existing product stock.
6. Existing product demo data has placeholder prices/currency/images. Replace with the real catalogue and confirm NGN prices before launch.
7. A scheduled function is not automatically scheduled merely by deploying it; configure its recurring invocation as described above.
8. Review and test every policy/function in a staging project before accepting live payments.
