-- SHOP.CO commerce database expansion.
-- Additive migration: keeps existing profiles, products, orders, payments, returns and disputes intact.
-- Apply with: supabase db push

create extension if not exists pgcrypto;

-- Product variants represent purchasable combinations (for example size + colour).
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text unique,
  name text not null default '',
  size text,
  color text,
  attributes jsonb not null default '{}'::jsonb,
  price numeric(12,2) check (price is null or price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size, color)
);

-- Inventory is tracked per variant; a nullable variant supports products without variants.
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid unique references public.product_variants(id) on delete cascade,
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  quantity_reserved integer not null default 0 check (quantity_reserved >= 0),
  reorder_level integer not null default 0 check (reorder_level >= 0),
  updated_at timestamptz not null default now(),
  check (quantity_reserved <= quantity_on_hand)
);
create unique index if not exists inventory_product_without_variant_unique
  on public.inventory(product_id) where variant_id is null;

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory(id) on delete cascade,
  movement_type text not null check (movement_type in ('restock','sale','reservation','release','adjustment','return')),
  quantity_change integer not null check (quantity_change <> 0),
  reason text,
  reference_type text,
  reference_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- One active cart per signed-in customer, with independently stored line items.
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  currency char(3) not null default 'NGN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cart_items_unique_line
  on public.cart_items(cart_id, product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  carrier text,
  tracking_number text,
  tracking_url text,
  status text not null default 'pending' check (status in ('pending','processing','shipped','in_transit','out_for_delivery','delivered','failed','returned')),
  shipped_at timestamptz,
  estimated_delivery_at timestamptz,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  payment_id uuid references public.payments(id),
  return_id uuid references public.returns(id),
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null default 'NGN',
  provider text not null default 'paystack',
  provider_reference text unique,
  status text not null default 'requested' check (status in ('requested','processing','succeeded','failed','cancelled')),
  reason text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dispute_messages (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(trim(message)) > 0),
  attachment_urls text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_item_id uuid references public.order_items(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  title text,
  body text not null,
  verified_purchase boolean not null default false,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  admin_response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id, order_item_id)
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  minimum_order_amount numeric(12,2) not null default 0 check (minimum_order_amount >= 0),
  maximum_discount_amount numeric(12,2) check (maximum_discount_amount is null or maximum_discount_amount > 0),
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  usage_per_customer integer not null default 1 check (usage_per_customer > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percentage' or discount_value <= 100)
);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id),
  user_id uuid not null references public.profiles(id),
  order_id uuid not null references public.orders(id),
  discount_amount numeric(12,2) not null check (discount_amount >= 0),
  redeemed_at timestamptz not null default now(),
  unique (coupon_id, order_id)
);
create index if not exists coupon_redemptions_customer_idx
  on public.coupon_redemptions(coupon_id, user_id);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_at_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs(actor_id, created_at desc);

-- Keep updated_at consistent on all newly introduced mutable tables.
do $$
declare t text;
begin
  foreach t in array array[
    'product_variants','inventory','carts','cart_items','shipments',
    'refunds','reviews','coupons'
  ] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Maintain inventory movement history automatically when inventory quantity changes.
create or replace function public.log_inventory_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare delta integer;
begin
  if tg_op = 'INSERT' then
    if new.quantity_on_hand <> 0 then
      insert into public.inventory_movements(inventory_id,movement_type,quantity_change,reason,created_by)
      values(new.id,'adjustment',new.quantity_on_hand,'Initial inventory',auth.uid());
    end if;
    return new;
  end if;

  delta := new.quantity_on_hand - old.quantity_on_hand;
  if delta <> 0 then
    insert into public.inventory_movements(inventory_id,movement_type,quantity_change,reason,created_by)
    values(new.id,'adjustment',delta,'Inventory quantity updated',auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_change_history on public.inventory;
create trigger inventory_change_history after insert or update of quantity_on_hand on public.inventory
for each row execute function public.log_inventory_change();

-- Audit log is written by a SECURITY DEFINER trigger, never directly by a browser user.
create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare old_row jsonb; new_row jsonb; row_key text;
begin
  if tg_op in ('UPDATE','DELETE') then old_row := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then new_row := to_jsonb(new); end if;
  row_key := coalesce(new_row->>'id', old_row->>'id');
  insert into public.audit_logs(actor_id,action,table_name,record_id,old_data,new_data)
  values(auth.uid(),tg_op,tg_table_name,row_key,old_row,new_row);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','categories','products','product_variants','inventory','orders',
    'payments','shipments','returns','refunds','disputes','dispute_messages',
    'reviews','coupons','coupon_redemptions'
  ] loop
    execute format('drop trigger if exists audit_%I on public.%I', t, t);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t, t);
  end loop;
end $$;

-- RLS on every new table.
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.shipments enable row level security;
alter table public.refunds enable row level security;
alter table public.dispute_messages enable row level security;
alter table public.reviews enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.audit_logs enable row level security;

-- Public catalogue visibility; only admins can manage variants and stock.
create policy "active product variants visible" on public.product_variants
for select using (
  (active and exists(select 1 from public.products p where p.id=product_id and p.active))
  or public.is_admin()
);
create policy "admin manages product variants" on public.product_variants
for all using (public.is_admin()) with check (public.is_admin());

create policy "inventory availability visible" on public.inventory
for select using (
  exists(select 1 from public.products p where p.id=product_id and p.active)
  or public.is_admin()
);
create policy "admin manages inventory" on public.inventory
for all using (public.is_admin()) with check (public.is_admin());
create policy "admin reads inventory movements" on public.inventory_movements
for select using (public.is_admin());
create policy "admin creates inventory movements" on public.inventory_movements
for insert with check (public.is_admin());

-- Cart and wishlist rows are private to their owner and administrators.
create policy "cart owner or admin" on public.carts
for all using (user_id=auth.uid() or public.is_admin())
with check (user_id=auth.uid() or public.is_admin());
create policy "cart items owner or admin" on public.cart_items
for all using (
  exists(select 1 from public.carts c where c.id=cart_id and (c.user_id=auth.uid() or public.is_admin()))
)
with check (
  exists(select 1 from public.carts c where c.id=cart_id and (c.user_id=auth.uid() or public.is_admin()))
);
create policy "wishlist owner or admin" on public.wishlists
for all using (user_id=auth.uid() or public.is_admin())
with check (user_id=auth.uid() or public.is_admin());

-- Customers can see their own shipment and refund status; admins can manage.
create policy "shipments order owner or admin" on public.shipments
for select using (
  exists(select 1 from public.orders o where o.id=order_id and (o.user_id=auth.uid() or public.is_admin()))
);
create policy "admin manages shipments" on public.shipments
for all using (public.is_admin()) with check (public.is_admin());
create policy "refunds order owner or admin" on public.refunds
for select using (
  exists(select 1 from public.orders o where o.id=order_id and (o.user_id=auth.uid() or public.is_admin()))
);
create policy "admin manages refunds" on public.refunds
for all using (public.is_admin()) with check (public.is_admin());

create policy "dispute messages participants" on public.dispute_messages
for select using (
  exists(select 1 from public.disputes d where d.id=dispute_id and (d.user_id=auth.uid() or public.is_admin()))
);
create policy "dispute participants send messages" on public.dispute_messages
for insert with check (
  sender_id=auth.uid()
  and exists(select 1 from public.disputes d where d.id=dispute_id and (d.user_id=auth.uid() or public.is_admin()))
);

-- Reviews are moderated; customers can submit and edit their own pending reviews.
create policy "published reviews public pending own" on public.reviews
for select using (status='published' or user_id=auth.uid() or public.is_admin());
create policy "customer submits review" on public.reviews
for insert with check (user_id=auth.uid() and status='pending');
create policy "customer edits own pending review" on public.reviews
for update using (user_id=auth.uid() and status='pending')
with check (user_id=auth.uid() and status='pending');
create policy "admin manages reviews" on public.reviews
for all using (public.is_admin()) with check (public.is_admin());

create policy "active coupons visible" on public.coupons
for select using (active and (starts_at is null or starts_at <= now()) and (expires_at is null or expires_at > now()) or public.is_admin());
create policy "admin manages coupons" on public.coupons
for all using (public.is_admin()) with check (public.is_admin());
create policy "coupon redemption owner or admin" on public.coupon_redemptions
for select using (user_id=auth.uid() or public.is_admin());
create policy "admin manages coupon redemptions" on public.coupon_redemptions
for all using (public.is_admin()) with check (public.is_admin());

create policy "admin reads audit logs" on public.audit_logs
for select using (public.is_admin());

-- Seed inventory rows for existing catalogue products. Existing product-level stock remains
-- as a compatibility field while new inventory operations use this normalized table.
insert into public.inventory(product_id,quantity_on_hand)
select p.id,p.stock_quantity from public.products p
on conflict (product_id) where variant_id is null do nothing;

-- The database remains the source of truth for role permissions and stock.
