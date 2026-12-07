-- Registered customer account security and cancellation workflow.
-- All customer-owned records are checked against the authenticated user.

begin;

-- Preserve selected size and colour in each signed-in customer's database cart.
alter table public.cart_items add column if not exists size text;
alter table public.cart_items add column if not exists color text;
drop index if exists public.cart_items_unique_line;
create unique index cart_items_unique_line
  on public.cart_items(
    cart_id,
    product_id,
    coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(size, ''),
    coalesce(color, '')
  );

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
      where order_id = p_order_id and status in ('pending','success')
    ) then
      raise exception 'A payment attempt is still active or has succeeded. Contact support to request cancellation.';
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


-- Limit customer profile edits to the fields exposed by the account page.
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Customers may only change the read timestamp on their own notifications.
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Create in-app notifications from trusted database state transitions.
create or replace function public.notify_customer_account_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
  order_label text;
  notice_title text;
  notice_message text;
  current_status text;
begin
  if tg_table_name = 'orders' then
    target_user_id := new.user_id;
    order_label := new.order_number;
    current_status := new.status::text;
    if tg_op = 'INSERT' then
      notice_title := 'Order received';
      notice_message := 'Your order ' || order_label || ' has been created and is awaiting payment.';
    elsif new.status is distinct from old.status then
      notice_title := 'Order status updated';
      notice_message := 'Your order ' || order_label || ' is now ' || replace(current_status, '_', ' ') || '.';
    else
      return new;
    end if;
  elsif tg_table_name = 'payments' then
    if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
    select user_id, order_number into target_user_id, order_label
      from public.orders where id = new.order_id;
    current_status := new.status::text;
    notice_title := 'Payment ' || current_status;
    notice_message := 'Payment for order ' || coalesce(order_label, new.order_id::text) || ' is ' || current_status || '.';
  elsif tg_table_name = 'shipments' then
    if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
    select user_id, order_number into target_user_id, order_label
      from public.orders where id = new.order_id;
    notice_title := 'Shipment update';
    notice_message := 'Your shipment for order ' || coalesce(order_label, new.order_id::text) || ' is ' || replace(new.status, '_', ' ') || '.';
  elsif tg_table_name in ('returns','disputes') then
    if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
    target_user_id := new.user_id;
    select order_number into order_label from public.orders where id = new.order_id;
    notice_title := case when tg_table_name = 'returns' then 'Return request update' else 'Dispute update' end;
    notice_message := 'Your request for order ' || coalesce(order_label, new.order_id::text) || ' is ' || new.status::text || '.';
  elsif tg_table_name = 'refunds' then
    if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
    select user_id, order_number into target_user_id, order_label
      from public.orders where id = new.order_id;
    notice_title := 'Refund update';
    notice_message := 'Your refund for order ' || coalesce(order_label, new.order_id::text) || ' is ' || new.status || '.';
  elsif tg_table_name = 'cancellation_requests' then
    if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
    target_user_id := new.user_id;
    select order_number into order_label from public.orders where id = new.order_id;
    notice_title := 'Cancellation request update';
    notice_message := 'Your cancellation request for order ' || coalesce(order_label, new.order_id::text) || ' is ' || new.status || '.';
  end if;

  if target_user_id is not null then
    insert into public.notifications(user_id,title,message)
    values(target_user_id, notice_title, notice_message);
  end if;
  return new;
end;
$$;

drop trigger if exists notify_customer_order_event on public.orders;
create trigger notify_customer_order_event
after insert or update of status on public.orders
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_payment_event on public.payments;
create trigger notify_customer_payment_event
after insert or update of status on public.payments
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_shipment_event on public.shipments;
create trigger notify_customer_shipment_event
after insert or update of status on public.shipments
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_return_event on public.returns;
create trigger notify_customer_return_event
after insert or update of status on public.returns
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_dispute_event on public.disputes;
create trigger notify_customer_dispute_event
after insert or update of status on public.disputes
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_refund_event on public.refunds;
create trigger notify_customer_refund_event
after insert or update of status on public.refunds
for each row execute function public.notify_customer_account_event();

drop trigger if exists notify_customer_cancellation_event on public.cancellation_requests;
create trigger notify_customer_cancellation_event
after insert or update of status on public.cancellation_requests
for each row execute function public.notify_customer_account_event();


-- Customers may submit a refund request only for their own successfully paid order.
create or replace function public.validate_customer_refund_request()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  order_owner uuid;
  order_total numeric(12,2);
begin
  if auth.uid() is null then
    raise exception 'Please sign in to request a refund.'
      using errcode = '42501';
  end if;

  select user_id, total into order_owner, order_total
  from public.orders where id = new.order_id;

  if order_owner is distinct from auth.uid() then
    raise exception 'You can only request a refund for your own order.'
      using errcode = '42501';
  end if;

  if new.status <> 'requested' or new.currency <> 'NGN'
    or new.amount <= 0 or new.amount > order_total then
    raise exception 'The refund request amount or currency is invalid.';
  end if;

  if not exists (
    select 1 from public.payments p
    where p.order_id = new.order_id
      and p.status = 'success'
      and (new.payment_id is null or p.id = new.payment_id)
  ) then
    raise exception 'A successful payment is required before requesting a refund.';
  end if;

  if new.return_id is not null and not exists (
    select 1 from public.returns r
    where r.id = new.return_id and r.order_id = new.order_id and r.user_id = auth.uid()
  ) then
    raise exception 'The selected return request does not belong to this order.';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_customer_refund_request on public.refunds;
create trigger validate_customer_refund_request
before insert on public.refunds
for each row execute function public.validate_customer_refund_request();

drop policy if exists "customers request own refunds" on public.refunds;
create policy "customers request own refunds"
  on public.refunds for insert
  with check (
    status = 'requested'
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid()
    )
  );

commit;
