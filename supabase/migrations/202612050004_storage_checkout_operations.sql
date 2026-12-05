-- SHOP.CO production storage, checkout reservations and secure operations.
-- Additive migration. Apply after 202612050003_commerce_database_expansion.sql.

alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  inventory_id uuid not null references public.inventory(id),
  quantity integer not null check (quantity > 0),
  status text not null default 'reserved' check (status in ('reserved','committed','released','expired')),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_reservations_expiry_idx
  on public.inventory_reservations(status, expires_at);
alter table public.inventory_reservations enable row level security;
create policy "admins read inventory reservations" on public.inventory_reservations
  for select using (public.is_admin());

-- Public storefront imagery; private evidence is stored under <auth-user-uuid>/...
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('product-images','product-images',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']),
 ('category-images','category-images',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']),
 ('customer-evidence','customer-evidence',false,15728640,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('return-attachments','return-attachments',false,15728640,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('application-media','application-media',false,15728640,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images" on storage.objects for select using (bucket_id in ('product-images','category-images'));
drop policy if exists "admins upload storefront images" on storage.objects;
create policy "admins upload storefront images" on storage.objects for insert to authenticated
with check (bucket_id in ('product-images','category-images') and public.is_admin());
drop policy if exists "admins update storefront images" on storage.objects;
create policy "admins update storefront images" on storage.objects for update to authenticated
using (bucket_id in ('product-images','category-images') and public.is_admin())
with check (bucket_id in ('product-images','category-images') and public.is_admin());
drop policy if exists "admins delete storefront images" on storage.objects;
create policy "admins delete storefront images" on storage.objects for delete to authenticated
using (bucket_id in ('product-images','category-images') and public.is_admin());

drop policy if exists "owners upload private evidence" on storage.objects;
create policy "owners upload private evidence" on storage.objects for insert to authenticated
with check (bucket_id in ('customer-evidence','return-attachments','application-media') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "owners read private evidence" on storage.objects;
create policy "owners read private evidence" on storage.objects for select to authenticated
using (bucket_id in ('customer-evidence','return-attachments','application-media') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "owners update private evidence" on storage.objects;
create policy "owners update private evidence" on storage.objects for update to authenticated
using (bucket_id in ('customer-evidence','return-attachments','application-media') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()))
with check (bucket_id in ('customer-evidence','return-attachments','application-media') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "owners delete private evidence" on storage.objects;
create policy "owners delete private evidence" on storage.objects for delete to authenticated
using (bucket_id in ('customer-evidence','return-attachments','application-media') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- All pricing, availability and stock checks happen under row locks in this transaction.
create or replace function public.create_shopco_order(
  p_user_id uuid,
  p_items jsonb,
  p_address jsonb,
  p_shipping_fee numeric default 0,
  p_customer_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  product_row public.products%rowtype;
  variant_row public.product_variants%rowtype;
  inventory_row public.inventory%rowtype;
  order_row public.orders%rowtype;
  qty integer;
  item_size text;
  item_color text;
  item_variant uuid;
  item_price numeric(12,2);
  subtotal_value numeric(12,2) := 0;
  currency_value char(3);
  line jsonb;
  requested_quantities jsonb := '{}'::jsonb;
  requested_qty integer;
begin
  if p_user_id is null or p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Please provide at least one product.';
  end if;
  if coalesce(p_address->>'recipient_name','') = '' or coalesce(p_address->>'phone','') = ''
    or coalesce(p_address->>'address_line1','') = '' or coalesce(p_address->>'city','') = ''
    or coalesce(p_address->>'state','') = '' then
    raise exception 'Complete delivery details are required.';
  end if;
  if coalesce(p_shipping_fee,0) < 0 then raise exception 'Invalid shipping fee.'; end if;

  -- First pass validates and totals under product/variant locks.
  for item in select value from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::integer;
    if qty is null or qty < 1 or qty > 50 then raise exception 'Invalid item quantity.'; end if;
    select * into product_row from public.products
      where active = true
        and ((nullif(item->>'product_id','') is not null and id::text = item->>'product_id')
          or (nullif(item->>'product_id','') is null and nullif(item->>'product_slug','') is not null and slug = item->>'product_slug')) for update;
    if not found then raise exception 'A selected product is unavailable.'; end if;

    item_size := nullif(item->>'size','');
    item_color := nullif(item->>'color','');
    if item_size is not null and cardinality(product_row.sizes) > 0 and not (item_size = any(product_row.sizes)) then
      raise exception 'The selected size is unavailable for %.', product_row.name;
    end if;
    if item_color is not null and cardinality(product_row.colors) > 0 and not (item_color = any(product_row.colors)) then
      raise exception 'The selected colour is unavailable for %.', product_row.name;
    end if;
    item_variant := null;
    item_price := product_row.price;
    if exists(select 1 from public.product_variants where product_id=product_row.id and active=true)
      and item_size is null and item_color is null then
      raise exception 'Please select a size or colour for %.', product_row.name;
    end if;

    if item_size is not null or item_color is not null then
      select * into variant_row from public.product_variants
        where product_id = product_row.id and active = true
          and (size is not distinct from item_size)
          and (color is not distinct from item_color)
        for update;
      if found then
        item_variant := variant_row.id;
        item_price := coalesce(variant_row.price, product_row.price);
      elsif exists(select 1 from public.product_variants where product_id=product_row.id and active=true) then
        raise exception 'The selected size or colour is unavailable for %.', product_row.name;
      end if;
    end if;

    if currency_value is null then currency_value := product_row.currency;
    elsif currency_value <> product_row.currency then raise exception 'All products must use the same currency.'; end if;

    if item_variant is not null then
      select * into inventory_row from public.inventory where variant_id=item_variant for update;
    else
      select * into inventory_row from public.inventory where product_id=product_row.id and variant_id is null for update;
    end if;
    if not found then
      raise exception 'Inventory has not been configured for %.', product_row.name;
    end if;
    requested_qty := coalesce((requested_quantities->>inventory_row.id::text)::integer,0) + qty;
    if inventory_row.quantity_on_hand - inventory_row.quantity_reserved < requested_qty then
      raise exception 'Insufficient available stock for %.', product_row.name;
    end if;
    requested_quantities := jsonb_set(requested_quantities, array[inventory_row.id::text], to_jsonb(requested_qty), true);
    subtotal_value := subtotal_value + item_price * qty;
  end loop;

  insert into public.orders(user_id,customer_name,email,phone,shipping_address,subtotal,shipping_fee,total,currency,customer_note)
  select p_user_id, coalesce(p_address->>'recipient_name',p.full_name), u.email,
    p_address->>'phone', p_address, subtotal_value, coalesce(p_shipping_fee,0),
    subtotal_value + coalesce(p_shipping_fee,0), currency_value, p_customer_note
  from public.profiles p join auth.users u on u.id=p.id where p.id=p_user_id
  returning * into order_row;
  if order_row.id is null then raise exception 'Customer profile was not found.'; end if;

  -- Second pass reserves stock and records immutable order line prices.
  for item in select value from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::integer;
    select * into product_row from public.products
      where active = true
        and ((nullif(item->>'product_id','') is not null and id::text = item->>'product_id')
          or (nullif(item->>'product_id','') is null and nullif(item->>'product_slug','') is not null and slug = item->>'product_slug'));
    item_size := nullif(item->>'size',''); item_color := nullif(item->>'color','');
    item_variant := null; item_price := product_row.price;
    variant_row := null;
    if item_size is not null or item_color is not null then
      select * into variant_row from public.product_variants where product_id=product_row.id and active=true
        and size is not distinct from item_size and color is not distinct from item_color;
      if found then item_variant:=variant_row.id; item_price:=coalesce(variant_row.price,product_row.price); end if;
    end if;
    if item_variant is not null then
      select * into inventory_row from public.inventory where variant_id=item_variant for update;
    else
      select * into inventory_row from public.inventory where product_id=product_row.id and variant_id is null for update;
    end if;
    update public.inventory set quantity_reserved=quantity_reserved+qty where id=inventory_row.id;
    insert into public.inventory_reservations(order_id,inventory_id,quantity)
      values(order_row.id,inventory_row.id,qty);
    insert into public.order_items(order_id,product_id,variant_id,product_name,sku,unit_price,quantity,size,color)
      values(order_row.id,product_row.id,item_variant,product_row.name,
        coalesce(variant_row.sku,product_row.sku),item_price,qty,item_size,item_color);
  end loop;
  return jsonb_build_object('id',order_row.id,'order_number',order_row.order_number,'total',order_row.total,'currency',order_row.currency);
end;
$$;

revoke all on function public.create_shopco_order(uuid,jsonb,jsonb,numeric,text) from public, anon, authenticated;
grant execute on function public.create_shopco_order(uuid,jsonb,jsonb,numeric,text) to service_role;

-- Called only by trusted Edge Functions after provider verification or order expiry/cancellation.
create or replace function public.finalize_shopco_order(p_order_id uuid,p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare reservation public.inventory_reservations%rowtype;
begin
  if p_action not in ('paid','release') then raise exception 'Invalid inventory action.'; end if;
  perform 1 from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;

  if p_action='paid' then
    for reservation in select * from public.inventory_reservations
      where order_id=p_order_id and status='reserved' for update loop
      update public.inventory set
        quantity_on_hand=quantity_on_hand-reservation.quantity,
        quantity_reserved=quantity_reserved-reservation.quantity
        where id=reservation.inventory_id;
      update public.inventory_reservations set status='committed',updated_at=now() where id=reservation.id;
    end loop;
    update public.orders set status='paid',updated_at=now() where id=p_order_id and status='pending_payment';
  else
    for reservation in select * from public.inventory_reservations
      where order_id=p_order_id and status='reserved' for update loop
      update public.inventory set quantity_reserved=greatest(0,quantity_reserved-reservation.quantity)
        where id=reservation.inventory_id;
      update public.inventory_reservations set status='released',updated_at=now() where id=reservation.id;
    end loop;
    update public.orders set status='cancelled',updated_at=now() where id=p_order_id and status='pending_payment';
  end if;
end;
$$;
revoke all on function public.finalize_shopco_order(uuid,text) from public, anon, authenticated;
grant execute on function public.finalize_shopco_order(uuid,text) to service_role;

-- Secure, atomic inventory adjustment. Never update inventory quantities directly from a browser.
create or replace function public.admin_adjust_shopco_inventory(
  p_inventory_id uuid,p_quantity_on_hand integer,p_reorder_level integer default null,p_reason text default 'Admin adjustment'
) returns public.inventory
language plpgsql
security definer
set search_path = public
as $$
declare result_row public.inventory%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_quantity_on_hand < 0 then raise exception 'Stock cannot be negative.'; end if;
  perform 1 from public.inventory where id=p_inventory_id for update;
  update public.inventory set quantity_on_hand=p_quantity_on_hand,
    reorder_level=coalesce(p_reorder_level,reorder_level)
    where id=p_inventory_id and p_quantity_on_hand >= quantity_reserved
    returning * into result_row;
  if result_row.id is null then raise exception 'Stock cannot be lower than reserved quantity.'; end if;
  return result_row;
end;
$$;
grant execute on function public.admin_adjust_shopco_inventory(uuid,integer,integer,text) to authenticated;

create or replace function public.admin_resolve_shopco_dispute(p_dispute_id uuid,p_status text,p_resolution text)
returns public.disputes
language plpgsql
security definer
set search_path = public
as $$
declare result_row public.disputes%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_status not in ('investigating','resolved','closed') then raise exception 'Invalid dispute status.'; end if;
  update public.disputes set status=p_status,resolution=nullif(trim(p_resolution),''),
    updated_at=now() where id=p_dispute_id returning * into result_row;
  if result_row.id is null then raise exception 'Dispute not found.'; end if;
  return result_row;
end;
$$;
grant execute on function public.admin_resolve_shopco_dispute(uuid,text,text) to authenticated;

-- Customer evidence tables are intentionally private; links are stored as storage object paths.
alter table public.returns add column if not exists attachment_paths text[] not null default '{}';
alter table public.disputes add column if not exists evidence_paths text[] not null default '{}';

