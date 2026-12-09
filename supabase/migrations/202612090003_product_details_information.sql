-- Add product-page merchandising information without changing existing catalogue records.
alter table public.products
  add column if not exists specifications jsonb not null default '{}'::jsonb,
  add column if not exists delivery_information text,
  add column if not exists return_policy text;

comment on column public.products.specifications is
  'Product-specific specifications displayed on the storefront product details page.';
comment on column public.products.delivery_information is
  'Optional product-specific delivery information displayed on the storefront.';
comment on column public.products.return_policy is
  'Optional product-specific return policy information displayed on the storefront.';
