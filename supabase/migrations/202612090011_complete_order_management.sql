-- Complete SHOP.CO order lifecycle, immutable purchase snapshots and tracking history.
begin;


alter table public.orders
  add column if not exists shipping_method text,
  add column if not exists discount_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists receipt_number text;

update public.orders
set receipt_number = order_number
where receipt_number is null;
alter table public.orders alter column receipt_number set default ('RCP-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)));
create unique index if not exists orders_receipt_number_unique on public.orders(receipt_number);

alter table public.order_items
  add column if not exists product_snapshot jsonb not null default '{}'::jsonb;

alter table public.shipments
  add column if not exists provider text not null default 'manual',
  add column if not exists provider_order_id text,
  add column if not exists waybill_url text,
  add column if not exists tracking_code text,
  add column if not exists raw_provider_status text;

alter table public.shipments drop constraint if exists shipments_status_check;
alter table public.shipments add constraint shipments_status_check
  check (status in ('pending','processing','confirmed','picked_up','shipped','in_transit','out_for_delivery','delivered','completed','failed','returned','cancelled'));

create unique index if not exists shipments_provider_order_unique
  on public.shipments(provider, provider_order_id)
  where provider_order_id is not null;

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  source text not null default 'system' check (source in ('system','customer','admin','paystack','shipbubble')),
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_idx
  on public.order_status_history(order_id,created_at asc);

create table if not exists public.shipment_tracking_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  status text not null,
  message text,
  location text,
  event_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual','shipbubble')),
  provider_event_id text,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists shipment_tracking_events_shipment_idx
  on public.shipment_tracking_events(shipment_id,event_at asc);
drop index if exists public.shipment_tracking_events_provider_unique;
create unique index shipment_tracking_events_provider_unique
  on public.shipment_tracking_events(shipment_id,provider_event_id);

alter table public.order_status_history enable row level security;
alter table public.shipment_tracking_events enable row level security;

drop policy if exists "customers read own order status history" on public.order_status_history;
create policy "customers read own order status history" on public.order_status_history
for select to authenticated using (
  exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
  or public.admin_has_permission('orders.manage')
);
drop policy if exists "customers read own shipment tracking events" on public.shipment_tracking_events;
create policy "customers read own shipment tracking events" on public.shipment_tracking_events
for select to authenticated using (
  exists(
    select 1 from public.shipments s join public.orders o on o.id=s.order_id
    where s.id=shipment_id and o.user_id=auth.uid()
  ) or public.admin_has_permission('shipping.manage')
);

-- Capture immutable product data at the moment an order line is inserted.
create or replace function public.snapshot_shopco_order_item()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  product_row public.products%rowtype;
  variant_row public.product_variants%rowtype;
begin
  if new.product_id is not null then
    select * into product_row from public.products where id=new.product_id;
    if found then
      if new.variant_id is not null then
        select * into variant_row from public.product_variants where id=new.variant_id;
      end if;
      new.product_snapshot := jsonb_build_object(
        'product_id',product_row.id,
        'name',new.product_name,
        'slug',product_row.slug,
        'sku',coalesce(new.sku,product_row.sku),
        'description',product_row.description,
        'image_url',product_row.image_url,
        'images',product_row.images,
        'unit_price',new.unit_price,
        'currency',coalesce((select o.currency from public.orders o where o.id=new.order_id),'NGN'),
        'size',new.size,
        'color',new.color,
        'variant_id',new.variant_id,
        'variant_sku',variant_row.sku,
        'variant_attributes',variant_row.attributes,
        'captured_at',now()
      );
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists snapshot_shopco_order_item_before_insert on public.order_items;
create trigger snapshot_shopco_order_item_before_insert
before insert on public.order_items for each row
execute function public.snapshot_shopco_order_item();

-- Enforce the order lifecycle centrally. Direct table updates cannot skip stages.
create or replace function public.validate_shopco_order_status_transition()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  old_state text;
  new_state text;
  allowed boolean := false;
  event_source text := 'system';
  event_note text;
begin
  new_state := new.status::text;
  if tg_op='INSERT' then return new; end if;
  old_state := old.status::text;
  if old_state=new_state then return new; end if;

  allowed := case old_state
    when 'pending_payment' then new_state in ('paid','confirmed','cancelled')
    when 'paid' then new_state in ('confirmed','processing','ready_for_dispatch','shipped','out_for_delivery','delivered','returned','cancelled','refund_processing')
    when 'confirmed' then new_state in ('processing','ready_for_dispatch','shipped','out_for_delivery','delivered','returned','cancelled','refund_processing')
    when 'processing' then new_state in ('ready_for_dispatch','shipped','out_for_delivery','delivered','returned','cancelled','refund_processing')
    when 'ready_for_dispatch' then new_state in ('shipped','out_for_delivery','delivered','returned','cancelled')
    when 'shipped' then new_state in ('out_for_delivery','delivered','returned')
    when 'out_for_delivery' then new_state in ('delivered','returned')
    when 'delivered' then new_state in ('return_requested','returned','refund_processing')
    when 'return_requested' then new_state in ('returned','refund_processing','delivered')
    when 'returned' then new_state in ('refund_processing','refunded')
    when 'refund_processing' then new_state in ('refunded')
    else false
  end;

  if not allowed then
    raise exception 'Invalid order status transition: % → %.',old_state,new_state
      using errcode='23514';
  end if;

  event_source := coalesce(nullif(current_setting('shopco.order_status_source',true),''),'system');
  event_note := nullif(current_setting('shopco.order_status_note',true),'');
  insert into public.order_status_history(order_id,from_status,to_status,note,source,changed_by)
  values(new.id,old_state,new_state,event_note,event_source,auth.uid());
  return new;
end;
$$;
drop trigger if exists enforce_shopco_order_status_transition on public.orders;
create trigger enforce_shopco_order_status_transition
before insert or update of status on public.orders
for each row execute function public.validate_shopco_order_status_transition();

create or replace function public.record_shopco_order_created()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.order_status_history(order_id,from_status,to_status,note,source,changed_by)
  values(new.id,null,new.status::text,'Order created','system',auth.uid());
  return new;
end;
$$;
drop trigger if exists record_shopco_order_created_after_insert on public.orders;
create trigger record_shopco_order_created_after_insert
after insert on public.orders for each row execute function public.record_shopco_order_created();

create or replace function public.record_shopco_shipment_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare mapped_order_status text;
begin
  if tg_op='INSERT' or new.status is distinct from old.status then
    insert into public.shipment_tracking_events(shipment_id,status,message,source,event_at,raw_payload)
    values(new.id,new.status,coalesce(new.notes,'Shipment status: '||replace(new.status,'_',' ')),
      case when new.provider='shipbubble' then 'shipbubble' else 'manual' end,
      now(),'{}'::jsonb);
  end if;
  mapped_order_status := case new.status
    when 'picked_up' then 'shipped'
    when 'shipped' then 'shipped'
    when 'in_transit' then 'shipped'
    when 'out_for_delivery' then 'out_for_delivery'
    when 'delivered' then 'delivered'
    when 'completed' then 'delivered'
    when 'returned' then 'returned'
    else null end;
  if mapped_order_status is not null then
    perform set_config('shopco.order_status_source',case when new.provider='shipbubble' then 'shipbubble' else 'admin' end,true);
    perform set_config('shopco.order_status_note',case when new.provider='shipbubble' then 'Shipment provider reported '||new.status||'.' else 'Administrator updated shipment to '||new.status||'.' end,true);
    update public.orders set status=mapped_order_status::public.order_status,updated_at=now()
    where id=new.order_id and status::text is distinct from mapped_order_status
      and (
        (mapped_order_status='shipped' and status::text in ('paid','confirmed','processing','ready_for_dispatch'))
        or (mapped_order_status='out_for_delivery' and status::text in ('paid','confirmed','processing','ready_for_dispatch','shipped'))
        or (mapped_order_status='delivered' and status::text in ('paid','confirmed','processing','ready_for_dispatch','shipped','out_for_delivery'))
        or (mapped_order_status='returned' and status::text in ('paid','confirmed','processing','ready_for_dispatch','shipped','out_for_delivery','delivered','return_requested'))
      );
  end if;
  return new;
end;
$$;
drop trigger if exists record_shopco_shipment_event on public.shipments;
create trigger record_shopco_shipment_event
after insert or update of status on public.shipments
for each row execute function public.record_shopco_shipment_event();

-- Admin order updates must use a validated transition and create a durable audit event.
create or replace function public.admin_transition_shopco_order(
  p_order_id uuid,
  p_status text,
  p_note text default null
) returns public.orders
language plpgsql security definer set search_path=public as $$
declare result_row public.orders%rowtype;
begin
  if not public.admin_has_permission('orders.manage') then
    raise exception 'Order management permission required.' using errcode='42501';
  end if;
  if not exists(select 1 from pg_enum e join pg_type t on t.oid=e.enumtypid
    join pg_namespace n on n.oid=t.typnamespace
    where n.nspname='public' and t.typname='order_status' and e.enumlabel=p_status) then
    raise exception 'Unknown order status.';
  end if;
  perform set_config('shopco.order_status_source','admin',true);
  perform set_config('shopco.order_status_note',coalesce(nullif(trim(p_note),''),'Administrator status update'),true);
  update public.orders set status=p_status::public.order_status,updated_at=now()
  where id=p_order_id returning * into result_row;
  if result_row.id is null then raise exception 'Order not found.'; end if;
  return result_row;
end;
$$;
revoke all on function public.admin_transition_shopco_order(uuid,text,text) from public,anon;
grant execute on function public.admin_transition_shopco_order(uuid,text,text) to authenticated;

-- The earlier admin console migration returned cancellation_requests from this RPC.
-- This version returns jsonb (including the refund id), so drop the old signature first.
-- The grants are recreated immediately below after the replacement function is defined.
drop function if exists public.admin_process_shopco_cancellation(uuid,text,text);

-- Cancellation approval now creates a full refund request for paid orders.
create or replace function public.admin_process_shopco_cancellation(
  p_request_id uuid,
  p_decision text,
  p_admin_note text default null
) returns jsonb
language plpgsql security definer set search_path=public as $$
declare
  request_row public.cancellation_requests%rowtype;
  order_row public.orders%rowtype;
  payment_row public.payments%rowtype;
  refund_row public.refunds%rowtype;
  item_row public.order_items%rowtype;
begin
  if not public.admin_has_permission('orders.manage') then
    raise exception 'Order management permission required.' using errcode='42501';
  end if;
  if p_decision not in ('approve','reject') then raise exception 'Choose approve or reject.'; end if;
  select * into request_row from public.cancellation_requests where id=p_request_id for update;
  if not found or request_row.status<>'requested' then
    raise exception 'This cancellation request is no longer pending.';
  end if;
  select * into order_row from public.orders where id=request_row.order_id for update;
  if not found or order_row.status::text not in ('paid','confirmed','processing') then
    raise exception 'This order is no longer eligible for administrator cancellation.';
  end if;
  if p_decision='reject' then
    update public.cancellation_requests set status='rejected',
      admin_note=nullif(trim(p_admin_note),''),updated_at=now()
    where id=p_request_id returning * into request_row;
    return jsonb_build_object('cancellation',to_jsonb(request_row),'refund_id',null);
  end if;

  select * into payment_row from public.payments
  where order_id=order_row.id and status='success'
  order by paid_at desc nulls last,created_at desc limit 1 for update;

  if payment_row.id is not null then
    select * into refund_row from public.refunds
    where order_id=order_row.id and payment_id=payment_row.id
      and status in ('requested','processing','succeeded') limit 1;
    if refund_row.id is null then
      insert into public.refunds(order_id,payment_id,amount,currency,provider,status,reason)
      values(order_row.id,payment_row.id,payment_row.amount,'NGN','paystack','requested',
        'Approved order cancellation: '||request_row.reason)
      returning * into refund_row;
    end if;
    perform set_config('shopco.order_status_source','admin',true);
    perform set_config('shopco.order_status_note','Cancellation approved; refund initiated.',true);
    update public.orders set status='refund_processing',updated_at=now() where id=order_row.id;
  else
    perform set_config('shopco.order_status_source','admin',true);
    perform set_config('shopco.order_status_note','Cancellation approved; no successful payment required.',true);
    update public.orders set status='cancelled',updated_at=now() where id=order_row.id;
  end if;

  -- Restore inventory once, only after the request has been locked and approved.
  for item_row in select * from public.order_items where order_id=order_row.id loop
    if item_row.variant_id is not null then
      update public.inventory set quantity_on_hand=quantity_on_hand+item_row.quantity
      where variant_id=item_row.variant_id;
    else
      update public.inventory set quantity_on_hand=quantity_on_hand+item_row.quantity
      where product_id=item_row.product_id and variant_id is null;
    end if;
  end loop;

  update public.cancellation_requests set status='completed',
    admin_note=nullif(trim(p_admin_note),''),updated_at=now()
  where id=p_request_id returning * into request_row;
  return jsonb_build_object('cancellation',to_jsonb(request_row),'refund_id',refund_row.id);
end;
$$;
revoke all on function public.admin_process_shopco_cancellation(uuid,text,text) from public,anon;
grant execute on function public.admin_process_shopco_cancellation(uuid,text,text) to authenticated;


-- Snapshot the commercial terms and selected delivery method on each new order.
create or replace function public.snapshot_shopco_order_terms()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  new.discount_snapshot := jsonb_build_object(
    'discount_amount',coalesce(new.discount,0),
    'coupon_code',to_jsonb(new)->>'coupon_code',
    'currency',new.currency,
    'captured_at',now()
  );
  if new.shipping_method is null then
    new.shipping_method := coalesce(new.shipping_courier_name,new.shipping_service_code,'Courier delivery');
  end if;
  return new;
end;
$$;
drop trigger if exists snapshot_shopco_order_terms_before_insert on public.orders;
create trigger snapshot_shopco_order_terms_before_insert
before insert on public.orders for each row
execute function public.snapshot_shopco_order_terms();

create or replace function public.snapshot_shopco_shipping_method()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.shipping_courier_name is not null then
    new.shipping_method := concat_ws(' · ',new.shipping_courier_name,new.shipping_service_code);
  end if;
  return new;
end;
$$;
drop trigger if exists snapshot_shopco_shipping_method_before_update on public.orders;
create trigger snapshot_shopco_shipping_method_before_update
before update of shipping_courier_name,shipping_service_code on public.orders
for each row execute function public.snapshot_shopco_shipping_method();

-- A customer may request cancellation of confirmed, paid or processing orders;
-- pending payment orders can be abandoned only when no payment is in flight.
create or replace function public.request_shopco_order_cancellation(
  p_order_id uuid,
  p_reason text,
  p_details text default null
) returns public.cancellation_requests
language plpgsql security definer set search_path=public as $$
declare
  order_row public.orders%rowtype;
  result_row public.cancellation_requests%rowtype;
  request_status text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to request an order cancellation.' using errcode='42501';
  end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'Select a cancellation reason.'; end if;
  select * into order_row from public.orders
  where id=p_order_id and user_id=auth.uid() for update;
  if not found then raise exception 'Order not found in your account.' using errcode='42501'; end if;
  if exists(select 1 from public.cancellation_requests where order_id=p_order_id) then
    raise exception 'A cancellation request already exists for this order.';
  end if;
  if order_row.status::text='pending_payment' then
    if exists(select 1 from public.payments where order_id=p_order_id and status in ('pending','processing','success')) then
      raise exception 'A payment attempt is active or has succeeded. Wait for payment verification or contact support.';
    end if;
    request_status := 'approved';
  elsif order_row.status::text in ('paid','confirmed','processing') then
    request_status := 'requested';
  else
    raise exception 'This order is no longer eligible for cancellation.';
  end if;
  insert into public.cancellation_requests(order_id,user_id,reason,details,status)
  values(p_order_id,auth.uid(),trim(p_reason),nullif(trim(p_details),''),request_status)
  returning * into result_row;
  if order_row.status::text='pending_payment' then
    perform public.finalize_shopco_order(p_order_id,'release');
    update public.orders set status='cancelled',updated_at=now() where id=p_order_id;
    update public.cancellation_requests set status='completed',updated_at=now()
    where id=result_row.id returning * into result_row;
  end if;
  return result_row;
end;
$$;
revoke all on function public.request_shopco_order_cancellation(uuid,text,text) from public,anon;
grant execute on function public.request_shopco_order_cancellation(uuid,text,text) to authenticated;

-- Returns can only be opened for delivered orders and advance the order lifecycle.
create or replace function public.validate_shopco_return_eligibility()
returns trigger language plpgsql set search_path=public as $$
declare order_row public.orders%rowtype;
begin
  if tg_op='INSERT' then
    if auth.uid() is null or new.user_id<>auth.uid() then
      raise exception 'Sign in to request a return.' using errcode='42501';
    end if;
    select * into order_row from public.orders
    where id=new.order_id and user_id=auth.uid() for update;
    if not found or order_row.status::text not in ('delivered','return_requested') then
      raise exception 'Returns can only be requested for delivered orders.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists validate_shopco_return_eligibility on public.returns;
create trigger validate_shopco_return_eligibility
before insert on public.returns for each row
execute function public.validate_shopco_return_eligibility();

create or replace function public.sync_shopco_return_order_status()
returns trigger language plpgsql security definer set search_path=public as $$
declare target_status text;
begin
  if tg_op='INSERT' then
    target_status := 'return_requested';
  elsif new.status::text in ('received','completed') and old.status::text not in ('received','completed') then
    target_status := 'returned';
  elsif new.status::text='rejected' and old.status::text<>'rejected' then
    target_status := 'delivered';
  else
    return new;
  end if;
  perform set_config('shopco.order_status_source','system',true);
  perform set_config('shopco.order_status_note','Return request status: '||new.status::text,true);
  update public.orders set status=target_status::public.order_status,updated_at=now()
  where id=new.order_id and status::text is distinct from target_status
    and ((target_status='return_requested' and status::text='delivered')
      or (target_status='returned' and status::text='return_requested')
      or (target_status='delivered' and status::text='return_requested'));
  return new;
end;
$$;
drop trigger if exists sync_shopco_return_order_status on public.returns;
create trigger sync_shopco_return_order_status
after insert or update of status on public.returns
for each row execute function public.sync_shopco_return_order_status();

commit;
