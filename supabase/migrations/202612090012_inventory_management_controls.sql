-- SHOP.CO inventory controls, stock movement audit and atomic stock receiving.
-- Existing inventory rows, reservations and row-locking checkout are retained.

create or replace function public.log_inventory_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  delta integer;
  movement_kind text;
  movement_reason text;
begin
  movement_kind := coalesce(nullif(current_setting('shopco.inventory_movement_type', true), ''), 'adjustment');
  movement_reason := coalesce(
    nullif(current_setting('shopco.inventory_movement_reason', true), ''),
    case when tg_op = 'INSERT' then 'Initial inventory' else 'Inventory quantity updated' end
  );

  if tg_op = 'INSERT' then
    if new.quantity_on_hand <> 0 then
      insert into public.inventory_movements(
        inventory_id, movement_type, quantity_change, reason, created_by
      ) values (
        new.id, 'adjustment', new.quantity_on_hand, movement_reason, auth.uid()
      );
    end if;
    return new;
  end if;

  delta := new.quantity_on_hand - old.quantity_on_hand;
  if delta <> 0 then
    insert into public.inventory_movements(
      inventory_id, movement_type, quantity_change, reason, created_by
    ) values (
      new.id,
      case when movement_kind in ('restock','sale','adjustment','return') then movement_kind else 'adjustment' end,
      delta,
      movement_reason,
      auth.uid()
    );
  end if;
  return new;
end;
$$;

-- Log reservation creation and release/expiry. Sale movements are recorded when
-- finalize_shopco_order deducts on-hand stock after confirmed payment.
create or replace function public.log_shopco_inventory_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.status = 'reserved' then
    insert into public.inventory_movements(
      inventory_id, movement_type, quantity_change, reason, reference_type, reference_id, created_by
    ) values (
      new.inventory_id, 'reservation', new.quantity, 'Stock reserved for checkout', 'order', new.order_id, auth.uid()
    );
  elsif tg_op = 'UPDATE' and new.status in ('released','expired') and old.status = 'reserved' then
    insert into public.inventory_movements(
      inventory_id, movement_type, quantity_change, reason, reference_type, reference_id, created_by
    ) values (
      new.inventory_id, 'release', -new.quantity,
      case when new.status = 'expired' then 'Checkout reservation expired' else 'Checkout reservation released' end,
      'order', new.order_id, auth.uid()
    );
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_reservation_movement_audit on public.inventory_reservations;
create trigger inventory_reservation_movement_audit
after insert or update of status on public.inventory_reservations
for each row execute function public.log_shopco_inventory_reservation();

-- Reconcile the existing adjustment RPC: preserve its public signature, enforce
-- non-negative stock and reserved-stock protection, and retain the supplied reason.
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
declare
  result_row public.inventory%rowtype;
begin
  if not (public.is_admin() or public.admin_has_permission('inventory.manage')) then
    raise exception 'Inventory management permission required.' using errcode = '42501';
  end if;
  if p_quantity_on_hand is null or p_quantity_on_hand < 0 then
    raise exception 'Stock cannot be negative.';
  end if;
  if p_reorder_level is not null and p_reorder_level < 0 then
    raise exception 'Low-stock threshold cannot be negative.';
  end if;

  perform 1 from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'Inventory record not found.'; end if;

  perform set_config('shopco.inventory_movement_type', 'adjustment', true);
  perform set_config(
    'shopco.inventory_movement_reason',
    coalesce(nullif(left(trim(p_reason), 300), ''), 'Administrator stock adjustment'),
    true
  );

  update public.inventory
  set quantity_on_hand = p_quantity_on_hand,
      reorder_level = coalesce(p_reorder_level, reorder_level),
      updated_at = now()
  where id = p_inventory_id
    and p_quantity_on_hand >= quantity_reserved
  returning * into result_row;

  if result_row.id is null then
    raise exception 'Stock cannot be lower than the quantity already reserved.';
  end if;
  return result_row;
end;
$$;
revoke all on function public.admin_adjust_shopco_inventory(uuid,integer,integer,text) from public, anon;
grant execute on function public.admin_adjust_shopco_inventory(uuid,integer,integer,text) to authenticated;

-- Receive additional units without requiring an administrator to calculate
-- and resubmit the total on-hand quantity.
create or replace function public.admin_add_shopco_stock(
  p_inventory_id uuid,
  p_quantity integer,
  p_reason text default 'Stock received',
  p_reorder_level integer default null
) returns public.inventory
language plpgsql
security definer
set search_path = public
as $$
declare
  result_row public.inventory%rowtype;
begin
  if not (public.is_admin() or public.admin_has_permission('inventory.manage')) then
    raise exception 'Inventory management permission required.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Enter a stock quantity greater than zero.';
  end if;
  if p_reorder_level is not null and p_reorder_level < 0 then
    raise exception 'Low-stock threshold cannot be negative.';
  end if;

  perform 1 from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'Inventory record not found.'; end if;

  perform set_config('shopco.inventory_movement_type', 'restock', true);
  perform set_config(
    'shopco.inventory_movement_reason',
    coalesce(nullif(left(trim(p_reason), 300), ''), 'Stock received'),
    true
  );

  update public.inventory
  set quantity_on_hand = quantity_on_hand + p_quantity,
      reorder_level = coalesce(p_reorder_level, reorder_level),
      updated_at = now()
  where id = p_inventory_id
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.admin_add_shopco_stock(uuid,integer,text,integer) from public, anon;
grant execute on function public.admin_add_shopco_stock(uuid,integer,text,integer) to authenticated;

-- Deduct physical stock only after verified payment; reservations already
-- prevent overselling while payment is pending.
create or replace function public.finalize_shopco_order(p_order_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  reservation public.inventory_reservations%rowtype;
begin
  if p_action not in ('paid','release') then raise exception 'Invalid inventory action.'; end if;
  perform 1 from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;

  if p_action = 'paid' then
    perform set_config('shopco.inventory_movement_type', 'sale', true);
    perform set_config('shopco.inventory_movement_reason', 'Stock deducted after confirmed payment', true);
    for reservation in
      select * from public.inventory_reservations
      where order_id = p_order_id and status = 'reserved'
      order by inventory_id
      for update
    loop
      update public.inventory
      set quantity_on_hand = quantity_on_hand - reservation.quantity,
          quantity_reserved = quantity_reserved - reservation.quantity,
          updated_at = now()
      where id = reservation.inventory_id
        and quantity_on_hand >= reservation.quantity
        and quantity_reserved >= reservation.quantity;
      if not found then raise exception 'Inventory changed before payment could be finalized.'; end if;
      update public.inventory_reservations
      set status = 'committed', updated_at = now()
      where id = reservation.id and status = 'reserved';
    end loop;
    update public.orders
    set status = 'paid', updated_at = now()
    where id = p_order_id and status = 'pending_payment';
  else
    for reservation in
      select * from public.inventory_reservations
      where order_id = p_order_id and status = 'reserved'
      order by inventory_id
      for update
    loop
      update public.inventory
      set quantity_reserved = greatest(0, quantity_reserved - reservation.quantity),
          updated_at = now()
      where id = reservation.inventory_id;
      update public.inventory_reservations
      set status = 'released', updated_at = now()
      where id = reservation.id and status = 'reserved';
    end loop;
    update public.orders
    set status = 'cancelled', updated_at = now()
    where id = p_order_id and status = 'pending_payment';
  end if;
end;
$$;
revoke all on function public.finalize_shopco_order(uuid,text) from public, anon, authenticated;
grant execute on function public.finalize_shopco_order(uuid,text) to service_role;
