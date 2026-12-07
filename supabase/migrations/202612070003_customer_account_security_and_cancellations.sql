-- Registered customer account security and cancellation workflow.
-- All customer-owned records are checked against the authenticated user.

begin;

-- A customer may request cancellation; the administrator reviews requests
-- for orders that have progressed beyond pending payment.
create table if not exists public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'requested'
    check (status in ('requested','approved','rejected','completed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cancellation_requests_customer_idx
  on public.cancellation_requests(user_id, created_at desc);

alter table public.cancellation_requests enable row level security;

drop policy if exists "customers read own cancellation requests" on public.cancellation_requests;
create policy "customers read own cancellation requests"
  on public.cancellation_requests for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "customers create own cancellation requests" on public.cancellation_requests;
create policy "customers create own cancellation requests"
  on public.cancellation_requests for insert
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid()
    )
  );

drop policy if exists "admins manage cancellation requests" on public.cancellation_requests;
create policy "admins manage cancellation requests"
  on public.cancellation_requests for update
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists touch_updated_at on public.cancellation_requests;
create trigger touch_updated_at before update on public.cancellation_requests
for each row execute function public.touch_updated_at();

-- Customers must never be able to promote themselves to administrator by
-- changing the role column on their own profile.
create or replace function public.prevent_customer_role_escalation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator can change account roles.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
before update of role on public.profiles
for each row execute function public.prevent_customer_role_escalation();

-- A return must reference an order that belongs to the submitting customer.
-- If an order item is supplied, it must belong to that same order.
create or replace function public.validate_customer_return_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare order_owner uuid;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'You can only submit a return for your own account.'
      using errcode = '42501';
  end if;

  select user_id into order_owner
  from public.orders where id = new.order_id;

  if order_owner is null or order_owner <> new.user_id then
    raise exception 'The selected order does not belong to your account.'
      using errcode = '42501';
  end if;

  if new.order_item_id is not null and not exists (
    select 1 from public.order_items oi
    where oi.id = new.order_item_id and oi.order_id = new.order_id
  ) then
    raise exception 'The selected item does not belong to this order.';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_customer_return_owner on public.returns;
create trigger validate_customer_return_owner
before insert on public.returns
for each row execute function public.validate_customer_return_ownership();

-- A dispute must also reference an order owned by the authenticated customer.
create or replace function public.validate_customer_dispute_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null or new.user_id <> auth.uid()
    or not exists (
      select 1 from public.orders o
      where o.id = new.order_id and o.user_id = auth.uid()
    ) then
    raise exception 'You can only open a dispute for your own order.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_customer_dispute_owner on public.disputes;
create trigger validate_customer_dispute_owner
before insert on public.disputes
for each row execute function public.validate_customer_dispute_ownership();

-- Reviews must be tied to an item the customer actually purchased.
create or replace function public.validate_verified_customer_review()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  order_owner uuid;
  order_state public.order_status;
  purchased_product uuid;
begin
  if auth.uid() is null or new.user_id <> auth.uid() or new.order_item_id is null then
    raise exception 'A review must be linked to one of your purchased items.'
      using errcode = '42501';
  end if;

  select o.user_id, o.status, oi.product_id
    into order_owner, order_state, purchased_product
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.id = new.order_item_id;

  if order_owner is distinct from auth.uid()
    or purchased_product is distinct from new.product_id
    or order_state not in ('paid','processing','shipped','delivered') then
    raise exception 'Only customers who purchased this product can review it.'
      using errcode = '42501';
  end if;

  new.verified_purchase := true;
  new.status := 'pending';
  return new;
end;
$$;

drop trigger if exists validate_verified_customer_review on public.reviews;
create trigger validate_verified_customer_review
before insert on public.reviews
for each row execute function public.validate_verified_customer_review();

-- Customers can request cancellation only for their own order.
-- Pending-payment orders are cancelled immediately and their stock reservation
-- is released. Paid/processing orders become requests for administrator review.
create or replace function public.request_shopco_order_cancellation(
  p_order_id uuid,
  p_reason text,
  p_details text default null
)
returns public.cancellation_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  result_row public.cancellation_requests%rowtype;
  request_status text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to request an order cancellation.'
      using errcode = '42501';
  end if;

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Select a cancellation reason.';
  end if;

  select * into order_row
  from public.orders
  where id = p_order_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Order not found in your account.'
      using errcode = '42501';
  end if;

  if order_row.status = 'pending_payment' then
    if exists (
      select 1 from public.payments
      where order_id = p_order_id and status = 'success'
    ) then
      raise exception 'This order has a successful payment and requires a cancellation review.';
    end if;
    request_status := 'approved';
  elsif order_row.status in ('paid','processing') then
    request_status := 'requested';
  else
    raise exception 'This order is no longer eligible for cancellation.';
  end if;

  insert into public.cancellation_requests(order_id,user_id,reason,details,status)
  values(p_order_id,auth.uid(),trim(p_reason),nullif(trim(p_details),''),request_status)
  returning * into result_row;

  if order_row.status = 'pending_payment' then
    perform public.finalize_shopco_order(p_order_id,'release');
    update public.cancellation_requests
      set status='completed', updated_at=now()
      where id=result_row.id
      returning * into result_row;
  end if;

  return result_row;
end;
$$;

revoke all on function public.request_shopco_order_cancellation(uuid,text,text)
  from public, anon;
grant execute on function public.request_shopco_order_cancellation(uuid,text,text)
  to authenticated;

commit;
