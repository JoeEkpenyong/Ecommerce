-- Checkout delivery, payment lifecycle and confirmation support.
begin;

alter type public.payment_status add value if not exists 'processing';
alter type public.payment_status add value if not exists 'cancelled';
alter type public.payment_status add value if not exists 'partially_refunded';

alter table public.products
  add column if not exists shipping_weight_kg numeric(8,3) not null default 0.500
  check (shipping_weight_kg > 0);

alter table public.orders
  add column if not exists tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  add column if not exists shipping_quote_id uuid,
  add column if not exists shipping_courier_name text,
  add column if not exists shipping_service_code text,
  add column if not exists shipping_courier_id text,
  add column if not exists shipping_request_token text,
  add column if not exists shipping_delivery_eta text,
  add column if not exists payment_confirmation_sent_at timestamptz;

alter table public.payments
  add column if not exists failure_code text,
  add column if not exists failure_message text,
  add column if not exists abandoned_at timestamptz,
  add column if not exists cancelled_at timestamptz;

create table if not exists public.shipping_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_token text not null,
  recipient_address_code bigint not null,
  recipient_address jsonb not null,
  rates jsonb not null default '[]'::jsonb,
  currency char(3) not null default 'NGN',
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  used_order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists shipping_quotes_user_expiry_idx
  on public.shipping_quotes(user_id, expires_at desc);
alter table public.shipping_quotes enable row level security;
create policy "customers read own shipping quotes"
  on public.shipping_quotes for select to authenticated
  using (user_id = auth.uid());

create table if not exists public.order_confirmation_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.order_confirmation_events enable row level security;
create policy "customers read own order confirmation"
  on public.order_confirmation_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

commit;
