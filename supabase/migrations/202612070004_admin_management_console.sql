-- SHOP.CO administrator management, promotions, settings and granular permissions.
begin;

create table if not exists public.store_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  description text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.promotional_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text,
  link_url text,
  placement text not null default 'homepage_hero',
  sort_order integer not null default 0,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_permission_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(user_id, permission_key)
);

create index if not exists admin_permission_grants_user_idx
  on public.admin_permission_grants(user_id);

alter table public.store_settings enable row level security;
alter table public.promotional_banners enable row level security;
alter table public.admin_permission_grants enable row level security;

create or replace function public.admin_has_permission(required_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() and (
    not exists (
      select 1 from public.admin_permission_grants g
      where g.user_id = auth.uid()
    )
    or exists (
      select 1 from public.admin_permission_grants g
      where g.user_id = auth.uid()
        and g.permission_key = required_permission
    )
  );
$$;

revoke all on function public.admin_has_permission(text) from public, anon;
grant execute on function public.admin_has_permission(text) to authenticated;


create policy "public reads shipping fee"
on public.store_settings for select
using (setting_key = 'shipping');

-- Legacy administrators with no grant rows retain full access. Once grants are
-- assigned, the administrator receives only the explicitly granted modules.
create policy "admins manage store settings" on public.store_settings
for all using (public.admin_has_permission('settings.manage'))
with check (public.admin_has_permission('settings.manage'));

create policy "active homepage banners public" on public.promotional_banners
for select using (
  active
  and (starts_at is null or starts_at <= now())
  and (ends_at is null or ends_at > now())
);
create policy "admins manage promotional banners" on public.promotional_banners
for all using (public.admin_has_permission('homepage.manage'))
with check (public.admin_has_permission('homepage.manage'));

create policy "admins read permission grants" on public.admin_permission_grants
for select using (user_id = auth.uid() or public.admin_has_permission('admins.manage'));
create policy "admins insert permission grants" on public.admin_permission_grants
for insert with check (public.admin_has_permission('admins.manage'));
create policy "admins update permission grants" on public.admin_permission_grants
for update using (public.admin_has_permission('admins.manage'))
with check (public.admin_has_permission('admins.manage'));
create policy "admins delete permission grants" on public.admin_permission_grants
for delete using (public.admin_has_permission('admins.manage'));

drop trigger if exists touch_updated_at on public.store_settings;
create trigger touch_updated_at before update on public.store_settings
for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.promotional_banners;
create trigger touch_updated_at before update on public.promotional_banners
for each row execute function public.touch_updated_at();

-- Replace broad administrator policies with module-specific permissions.
drop policy if exists "admin manages categories" on public.categories;
create policy "admin manages categories" on public.categories for all
using (public.admin_has_permission('catalogue.manage'))
with check (public.admin_has_permission('catalogue.manage'));

drop policy if exists "admin manages products" on public.products;
create policy "admin manages products" on public.products for all
using (public.admin_has_permission('catalogue.manage'))
with check (public.admin_has_permission('catalogue.manage'));

drop policy if exists "admin manages product variants" on public.product_variants;
create policy "admin manages product variants" on public.product_variants for all
using (public.admin_has_permission('catalogue.manage'))
with check (public.admin_has_permission('catalogue.manage'));

drop policy if exists "admin manages inventory" on public.inventory;
create policy "admin manages inventory" on public.inventory for all
using (public.admin_has_permission('inventory.manage'))
with check (public.admin_has_permission('inventory.manage'));

drop policy if exists "admin reads inventory movements" on public.inventory_movements;
create policy "admin reads inventory movements" on public.inventory_movements for select
using (public.admin_has_permission('inventory.manage'));
drop policy if exists "admin creates inventory movements" on public.inventory_movements;
create policy "admin creates inventory movements" on public.inventory_movements for insert
with check (public.admin_has_permission('inventory.manage'));

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles for select
using (id = auth.uid() or public.admin_has_permission('customers.manage') or public.admin_has_permission('admins.manage') or public.admin_has_permission('reviews.manage') or public.admin_has_permission('dashboard.view'));

drop policy if exists "profiles update own or admin" on public.profiles;
create policy "profiles update own or admin" on public.profiles for update
using (id = auth.uid() or public.admin_has_permission('customers.manage') or public.admin_has_permission('admins.manage'))
with check (
  (id = auth.uid() and role = 'customer')
  or public.admin_has_permission('customers.manage')
  or public.admin_has_permission('admins.manage')
);

drop policy if exists "admin updates orders" on public.orders;
create policy "admin updates orders" on public.orders for update
using (public.admin_has_permission('orders.manage'))
with check (public.admin_has_permission('orders.manage'));

drop policy if exists "payments own or admin" on public.payments;
create policy "payments own or admin" on public.payments for select
using (
  exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
  or public.admin_has_permission('payments.view')
  or public.admin_has_permission('dashboard.view')
  or public.admin_has_permission('analytics.view')
);

drop policy if exists "admin manages shipments" on public.shipments;
create policy "admin manages shipments" on public.shipments for all
using (public.admin_has_permission('shipping.manage'))
with check (public.admin_has_permission('shipping.manage'));

drop policy if exists "admin manages refunds" on public.refunds;
create policy "admin manages refunds" on public.refunds for all
using (public.admin_has_permission('refunds.manage'))
with check (public.admin_has_permission('refunds.manage'));

drop policy if exists "admin manages returns" on public.returns;
create policy "admin manages returns" on public.returns for update
using (public.admin_has_permission('returns.manage'))
with check (public.admin_has_permission('returns.manage'));

drop policy if exists "admin manages disputes" on public.disputes;
create policy "admin manages disputes" on public.disputes for update
using (public.admin_has_permission('disputes.manage'))
with check (public.admin_has_permission('disputes.manage'));

drop policy if exists "admin manages reviews" on public.reviews;
create policy "admin manages reviews" on public.reviews for all
using (public.admin_has_permission('reviews.manage'))
with check (public.admin_has_permission('reviews.manage'));

drop policy if exists "admin manages coupons" on public.coupons;
create policy "admin manages coupons" on public.coupons for all
using (public.admin_has_permission('discounts.manage'))
with check (public.admin_has_permission('discounts.manage'));

drop policy if exists "admin manages coupon redemptions" on public.coupon_redemptions;
create policy "admin manages coupon redemptions" on public.coupon_redemptions for all
using (public.admin_has_permission('discounts.manage'))
with check (public.admin_has_permission('discounts.manage'));

drop policy if exists "admin reads audit logs" on public.audit_logs;
create policy "admin reads audit logs" on public.audit_logs for select
using (public.admin_has_permission('analytics.view'));

-- Existing administrators may change account roles only with admin-management permission.
create or replace function public.prevent_customer_role_escalation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
    and not public.admin_has_permission('admins.manage') then
    raise exception 'Administrator account management permission is required to change roles.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

insert into public.store_settings(setting_key,setting_value,description)
values
  ('store_profile','{"store_name":"SHOP.CO","currency":"NGN","country":"Nigeria"}'::jsonb,'Store identity and default currency'),
  ('shipping','{"default_fee":22500,"free_shipping_threshold":0}'::jsonb,'Shipping configuration'),
  ('storefront','{"announcement_text":"","maintenance_mode":false}'::jsonb,'Storefront display settings')
on conflict (setting_key) do nothing;


-- Store customer email alongside the profile for secure administrator support workflows.
alter table public.profiles add column if not exists email text;
update public.profiles p set email = u.email
from auth.users u where u.id = p.id and p.email is distinct from u.email;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;


-- Apply permission checks to read policies as well as write policies.
drop policy if exists "categories visible when active" on public.categories;
create policy "categories visible when active" on public.categories for select
using (active or public.admin_has_permission('catalogue.manage') or public.admin_has_permission('dashboard.view') or public.admin_has_permission('analytics.view') or public.admin_has_permission('reviews.manage'));

drop policy if exists "products visible when active" on public.products;
create policy "products visible when active" on public.products for select
using (active or public.admin_has_permission('catalogue.manage') or public.admin_has_permission('dashboard.view'));

drop policy if exists "active product variants visible" on public.product_variants;
create policy "active product variants visible" on public.product_variants for select
using (
  (active and exists(select 1 from public.products p where p.id=product_id and p.active))
  or public.admin_has_permission('catalogue.manage')
);

drop policy if exists "inventory availability visible" on public.inventory;
create policy "inventory availability visible" on public.inventory for select
using (
  exists(select 1 from public.products p where p.id=product_id and p.active)
  or public.admin_has_permission('inventory.manage')
  or public.admin_has_permission('dashboard.view')
);

drop policy if exists "orders own or admin" on public.orders;
create policy "orders own or admin" on public.orders for select
using (
  user_id = auth.uid()
  or public.admin_has_permission('orders.manage')
  or public.admin_has_permission('shipping.manage')
  or public.admin_has_permission('payments.view')
  or public.admin_has_permission('refunds.manage')
  or public.admin_has_permission('returns.manage')
  or public.admin_has_permission('disputes.manage')
  or public.admin_has_permission('dashboard.view')
);

drop policy if exists "returns own or admin" on public.returns;
create policy "returns own or admin" on public.returns for select
using (user_id = auth.uid() or public.admin_has_permission('returns.manage'));

drop policy if exists "disputes own or admin" on public.disputes;
create policy "disputes own or admin" on public.disputes for select
using (user_id = auth.uid() or public.admin_has_permission('disputes.manage'));

drop policy if exists "shipments order owner or admin" on public.shipments;
create policy "shipments order owner or admin" on public.shipments for select
using (
  exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
  or public.admin_has_permission('shipping.manage')
);

drop policy if exists "refunds order owner or admin" on public.refunds;
create policy "refunds order owner or admin" on public.refunds for select
using (
  exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
  or public.admin_has_permission('refunds.manage')
  or public.admin_has_permission('dashboard.view')
);

drop policy if exists "published reviews public pending own" on public.reviews;
create policy "published reviews public pending own" on public.reviews for select
using (status='published' or user_id=auth.uid() or public.admin_has_permission('reviews.manage'));

drop policy if exists "active coupons visible" on public.coupons;
create policy "active coupons visible" on public.coupons for select
using (
  (active and (starts_at is null or starts_at <= now()) and (expires_at is null or expires_at > now()))
  or public.admin_has_permission('discounts.manage')
);

drop policy if exists "coupon redemption owner or admin" on public.coupon_redemptions;
create policy "coupon redemption owner or admin" on public.coupon_redemptions for select
using (user_id=auth.uid() or public.admin_has_permission('discounts.manage'));

drop policy if exists "dispute messages participants" on public.dispute_messages;
create policy "dispute messages participants" on public.dispute_messages for select
using (
  exists(select 1 from public.disputes d where d.id=dispute_id and d.user_id=auth.uid())
  or public.admin_has_permission('disputes.manage')
);

drop policy if exists "admins read inventory reservations" on public.inventory_reservations;
create policy "admins read inventory reservations" on public.inventory_reservations for select
using (public.admin_has_permission('inventory.manage'));

drop policy if exists "admins manage cancellation requests" on public.cancellation_requests;
create policy "admins manage cancellation requests" on public.cancellation_requests for update
using (public.admin_has_permission('orders.manage'))
with check (public.admin_has_permission('orders.manage'));

-- Inventory and dispute RPCs must enforce the same granular permissions as the UI.
create or replace function public.admin_adjust_shopco_inventory(
  p_inventory_id uuid,
  p_quantity_on_hand integer,
  p_reorder_level integer default null,
  p_reason text default 'Admin adjustment'
) returns public.inventory
language plpgsql
security definer
set search_path = public
as $$
declare result_row public.inventory%rowtype;
begin
  if not public.admin_has_permission('inventory.manage') then
    raise exception 'Inventory management permission required.' using errcode = '42501';
  end if;
  if p_quantity_on_hand < 0 then raise exception 'Stock cannot be negative.'; end if;
  perform 1 from public.inventory where id=p_inventory_id for update;
  update public.inventory set quantity_on_hand=p_quantity_on_hand,
    reorder_level=coalesce(p_reorder_level,reorder_level)
    where id=p_inventory_id and p_quantity_on_hand >= quantity_reserved
    returning * into result_row;
  if result_row.id is null then raise exception 'Stock cannot be lower than reserved quantity.'; end if;
  update public.inventory_movements
    set reason = coalesce(nullif(trim(p_reason),''),'Administrator stock adjustment')
    where inventory_id = p_inventory_id and created_at = (
      select max(created_at) from public.inventory_movements where inventory_id=p_inventory_id
    );
  return result_row;
end;
$$;

create or replace function public.admin_resolve_shopco_dispute(
  p_dispute_id uuid,
  p_status text,
  p_resolution text
) returns public.disputes
language plpgsql
security definer
set search_path = public
as $$
declare result_row public.disputes%rowtype;
begin
  if not public.admin_has_permission('disputes.manage') then
    raise exception 'Dispute management permission required.' using errcode = '42501';
  end if;
  if p_status not in ('investigating','resolved','closed') then
    raise exception 'Invalid dispute status.';
  end if;
  update public.disputes set status=p_status,resolution=nullif(trim(p_resolution),''),
    updated_at=now() where id=p_dispute_id returning * into result_row;
  if result_row.id is null then raise exception 'Dispute not found.'; end if;
  return result_row;
end;
$$;


-- Explicitly mark accounts whose administrator permissions have been configured.
-- Existing administrators remain unrestricted until an owner assigns a permission set.
alter table public.profiles
  add column if not exists admin_permissions_configured boolean not null default false;

create or replace function public.admin_has_permission(required_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() and (
    not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.admin_permissions_configured
    )
    or exists (
      select 1 from public.admin_permission_grants g
      where g.user_id = auth.uid()
        and g.permission_key = required_permission
    )
  );
$$;

create or replace function public.admin_promote_customer(
  target_user_id uuid,
  permission_keys text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.admin_has_permission('admins.manage') then
    raise exception 'Administrator management permission required.' using errcode = '42501';
  end if;
  if coalesce(cardinality(permission_keys),0) = 0 then
    raise exception 'Select at least one administrator permission.';
  end if;
  update public.profiles
    set role = 'admin', admin_permissions_configured = true
    where id = target_user_id and role = 'customer';
  if not found then raise exception 'Customer account not found.'; end if;
  delete from public.admin_permission_grants where user_id = target_user_id;
  insert into public.admin_permission_grants(user_id,permission_key,granted_by)
  select target_user_id, permission_key, auth.uid()
  from (select distinct unnest(permission_keys) as permission_key) selected;
end;
$$;

create or replace function public.admin_replace_permissions(
  target_user_id uuid,
  permission_keys text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.admin_has_permission('admins.manage') then
    raise exception 'Administrator management permission required.' using errcode = '42501';
  end if;
  if not exists(select 1 from public.profiles where id=target_user_id and role='admin') then
    raise exception 'Administrator account not found.';
  end if;
  update public.profiles set admin_permissions_configured = true where id=target_user_id;
  delete from public.admin_permission_grants where user_id=target_user_id;
  if coalesce(cardinality(permission_keys),0) > 0 then
    insert into public.admin_permission_grants(user_id,permission_key,granted_by)
    select target_user_id, permission_key, auth.uid()
    from (select distinct unnest(permission_keys) as permission_key) selected;
  end if;
end;
$$;

create or replace function public.admin_demote_account(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.admin_has_permission('admins.manage') then
    raise exception 'Administrator management permission required.' using errcode = '42501';
  end if;
  if target_user_id = auth.uid() then
    raise exception 'You cannot revoke your own administrator access.';
  end if;
  update public.profiles
    set role='customer', admin_permissions_configured=false
    where id=target_user_id and role='admin';
  if not found then raise exception 'Administrator account not found.'; end if;
  delete from public.admin_permission_grants where user_id=target_user_id;
end;
$$;

revoke all on function public.admin_promote_customer(uuid,text[]) from public, anon;
revoke all on function public.admin_replace_permissions(uuid,text[]) from public, anon;
revoke all on function public.admin_demote_account(uuid) from public, anon;
grant execute on function public.admin_promote_customer(uuid,text[]) to authenticated;
grant execute on function public.admin_replace_permissions(uuid,text[]) to authenticated;
grant execute on function public.admin_demote_account(uuid) to authenticated;


drop policy if exists "order items own or admin" on public.order_items;
create policy "order items own or admin" on public.order_items for select
using (
  exists (
    select 1 from public.orders o
    where o.id=order_id and (
      o.user_id=auth.uid()
      or public.admin_has_permission('orders.manage')
      or public.admin_has_permission('returns.manage')
    )
  )
);


drop policy if exists "admins upload storefront images" on storage.objects;
create policy "admins upload storefront images" on storage.objects
for insert to authenticated
with check (
  bucket_id in ('product-images','category-images')
  and public.admin_has_permission('catalogue.manage')
);

drop policy if exists "admins update storefront images" on storage.objects;
create policy "admins update storefront images" on storage.objects
for update to authenticated
using (
  bucket_id in ('product-images','category-images')
  and public.admin_has_permission('catalogue.manage')
)
with check (
  bucket_id in ('product-images','category-images')
  and public.admin_has_permission('catalogue.manage')
);

drop policy if exists "admins delete storefront images" on storage.objects;
create policy "admins delete storefront images" on storage.objects
for delete to authenticated
using (
  bucket_id in ('product-images','category-images')
  and public.admin_has_permission('catalogue.manage')
);


drop policy if exists "customers read own cancellation requests" on public.cancellation_requests;
create policy "customers read own cancellation requests" on public.cancellation_requests for select
using (user_id = auth.uid() or public.admin_has_permission('orders.manage'));

create or replace function public.admin_process_shopco_cancellation(
  p_request_id uuid,
  p_decision text,
  p_admin_note text default null
) returns public.cancellation_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row public.cancellation_requests%rowtype;
  order_row public.orders%rowtype;
  item_row public.order_items%rowtype;
  result_row public.cancellation_requests%rowtype;
begin
  if not public.admin_has_permission('orders.manage') then
    raise exception 'Order management permission required.' using errcode = '42501';
  end if;
  if p_decision not in ('approve','reject') then
    raise exception 'Choose approve or reject.';
  end if;

  select * into request_row from public.cancellation_requests
  where id=p_request_id for update;
  if not found or request_row.status <> 'requested' then
    raise exception 'This cancellation request is no longer pending.';
  end if;

  select * into order_row from public.orders
  where id=request_row.order_id for update;
  if not found or order_row.status not in ('paid','processing') then
    raise exception 'This order is no longer eligible for administrator cancellation.';
  end if;

  if p_decision = 'reject' then
    update public.cancellation_requests
      set status='rejected', admin_note=nullif(trim(p_admin_note),''), updated_at=now()
      where id=p_request_id returning * into result_row;
    return result_row;
  end if;

  for item_row in select * from public.order_items where order_id=order_row.id loop
    if item_row.variant_id is not null then
      update public.inventory set quantity_on_hand=quantity_on_hand+item_row.quantity
      where variant_id=item_row.variant_id;
    else
      update public.inventory set quantity_on_hand=quantity_on_hand+item_row.quantity
      where product_id=item_row.product_id and variant_id is null;
    end if;
  end loop;

  update public.orders set status='cancelled', updated_at=now() where id=order_row.id;
  update public.cancellation_requests
    set status='completed', admin_note=nullif(trim(p_admin_note),''), updated_at=now()
    where id=p_request_id returning * into result_row;
  return result_row;
end;
$$;

revoke all on function public.admin_process_shopco_cancellation(uuid,text,text) from public, anon;
grant execute on function public.admin_process_shopco_cancellation(uuid,text,text) to authenticated;


do $$
declare target_table text;
begin
  foreach target_table in array array['store_settings','promotional_banners','admin_permission_grants'] loop
    execute format('drop trigger if exists audit_%I on public.%I', target_table, target_table);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', target_table, target_table);
  end loop;
end;
$$;


insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('homepage-media','homepage-media',true,10485760,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public reads homepage banners" on storage.objects;
create policy "public reads homepage banners" on storage.objects
for select using (bucket_id='homepage-media');

drop policy if exists "admins upload homepage banners" on storage.objects;
create policy "admins upload homepage banners" on storage.objects
for insert to authenticated
with check (bucket_id='homepage-media' and public.admin_has_permission('homepage.manage'));

drop policy if exists "admins update homepage banners" on storage.objects;
create policy "admins update homepage banners" on storage.objects
for update to authenticated
using (bucket_id='homepage-media' and public.admin_has_permission('homepage.manage'))
with check (bucket_id='homepage-media' and public.admin_has_permission('homepage.manage'));

drop policy if exists "admins delete homepage banners" on storage.objects;
create policy "admins delete homepage banners" on storage.objects
for delete to authenticated
using (bucket_id='homepage-media' and public.admin_has_permission('homepage.manage'));


create or replace function public.ensure_shopco_variant_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.inventory(product_id,variant_id,quantity_on_hand,quantity_reserved,reorder_level)
  values(new.product_id,new.id,0,0,0)
  on conflict (variant_id) do nothing;
  return new;
end;
$$;

drop trigger if exists ensure_variant_inventory on public.product_variants;
create trigger ensure_variant_inventory
after insert on public.product_variants
for each row execute function public.ensure_shopco_variant_inventory();

commit;
