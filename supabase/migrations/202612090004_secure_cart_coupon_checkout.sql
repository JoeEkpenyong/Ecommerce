-- Secure checkout quotes, coupon redemption and customer price confirmation.
begin;

alter table public.orders add column if not exists coupon_code text;

create or replace function public.quote_shopco_checkout(
  p_user_id uuid,
  p_items jsonb,
  p_coupon_code text default null,
  p_shipping_fee numeric default 0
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
  coupon_row public.coupons%rowtype;
  qty integer;
  item_size text;
  item_color text;
  item_variant uuid;
  item_price numeric(12,2);
  available_qty integer;
  subtotal_value numeric(12,2) := 0;
  discount_value numeric(12,2) := 0;
  currency_value char(3) := 'NGN';
  lines_value jsonb := '[]'::jsonb;
  line_value jsonb;
  code_value text := nullif(upper(trim(coalesce(p_coupon_code,''))), '');
begin
  if p_user_id is null then raise exception 'Please sign in to continue.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Your cart contains too many items.'; end if;
  if coalesce(p_shipping_fee,0) < 0 then raise exception 'Shipping is not configured correctly.'; end if;

  for item in select value from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::integer;
    if qty is null or qty < 1 or qty > 50 then raise exception 'A cart quantity is invalid.'; end if;

    select * into product_row from public.products
      where active = true and (
        (nullif(item->>'product_id','') is not null and id::text = item->>'product_id')
        or (nullif(item->>'product_id','') is null and slug = item->>'product_slug')
      ) limit 1;
    if not found then raise exception 'A product in your cart is no longer available.'; end if;
    if product_row.currency <> 'NGN' then raise exception 'A product has an unsupported currency.'; end if;

    item_size := nullif(item->>'size','');
    item_color := nullif(item->>'color','');
    item_variant := null;
    item_price := product_row.price;
    variant_row := null;

    if exists(select 1 from public.product_variants where product_id=product_row.id and active=true)
       and item_size is null and item_color is null then
      raise exception 'Please select the required size and colour for %.', product_row.name;
    end if;

    if item_size is not null or item_color is not null then
      select * into variant_row from public.product_variants
      where product_id=product_row.id and active=true
        and size is not distinct from item_size
        and color is not distinct from item_color
      limit 1;
      if found then
        item_variant := variant_row.id;
        item_price := coalesce(variant_row.price, product_row.price);
      elsif exists(select 1 from public.product_variants where product_id=product_row.id and active=true) then
        raise exception 'The selected variation for % is no longer available.', product_row.name;
      end if;
    end if;

    if item_variant is not null then
      select * into inventory_row from public.inventory where variant_id=item_variant;
    else
      select * into inventory_row from public.inventory
        where product_id=product_row.id and variant_id is null;
    end if;
    available_qty := case when found then greatest(0,inventory_row.quantity_on_hand-inventory_row.quantity_reserved) else 0 end;

    line_value := jsonb_build_object(
      'product_id',product_row.id,
      'product_slug',product_row.slug,
      'product_name',product_row.name,
      'image_url',product_row.image_url,
      'variant_id',item_variant,
      'size',item_size,
      'color',item_color,
      'quantity',qty,
      'unit_price',item_price,
      'line_subtotal',item_price*qty,
      'available_quantity',available_qty,
      'available',(available_qty >= qty)
    );
    lines_value := lines_value || jsonb_build_array(line_value);
    subtotal_value := subtotal_value + item_price*qty;
  end loop;

  if code_value is not null then
    select * into coupon_row from public.coupons
      where upper(code)=code_value and active=true
      for update;
    if not found then raise exception 'This coupon code is invalid or inactive.'; end if;
    if coupon_row.starts_at is not null and coupon_row.starts_at > now() then raise exception 'This coupon is not active yet.'; end if;
    if coupon_row.expires_at is not null and coupon_row.expires_at <= now() then raise exception 'This coupon has expired.'; end if;
    if coupon_row.usage_limit is not null and coupon_row.usage_count >= coupon_row.usage_limit then raise exception 'This coupon has reached its usage limit.'; end if;
    if subtotal_value < coupon_row.minimum_order_amount then
      raise exception 'Your order does not meet this coupon minimum of %.', coupon_row.minimum_order_amount;
    end if;
    if (select count(*) from public.coupon_redemptions where coupon_id=coupon_row.id and user_id=p_user_id) >= coupon_row.usage_per_customer then
      raise exception 'You have already used this coupon the maximum number of times.';
    end if;
    if coupon_row.discount_type='percentage' then
      discount_value := subtotal_value * coupon_row.discount_value / 100;
    else
      discount_value := coupon_row.discount_value;
    end if;
    if coupon_row.maximum_discount_amount is not null then
      discount_value := least(discount_value,coupon_row.maximum_discount_amount);
    end if;
    discount_value := least(subtotal_value,round(discount_value,2));
  end if;

  return jsonb_build_object(
    'lines',lines_value,
    'subtotal',round(subtotal_value,2),
    'discount',round(discount_value,2),
    'coupon_code',code_value,
    'shipping_fee',round(coalesce(p_shipping_fee,0),2),
    'total',greatest(0,round(subtotal_value-discount_value+coalesce(p_shipping_fee,0),2)),
    'currency',currency_value,
    'available',not exists(select 1 from jsonb_array_elements(lines_value) as entry(value) where coalesce((entry.value->>'available')::boolean,false)=false)
  );
end;
$$;

create or replace function public.create_shopco_order_with_coupon(
  p_user_id uuid,
  p_items jsonb,
  p_address jsonb,
  p_shipping_fee numeric,
  p_customer_note text default null,
  p_coupon_code text default null,
  p_expected_quote jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  fresh_quote jsonb;
  created_order jsonb;
  order_id_value uuid;
  coupon_row public.coupons%rowtype;
  discount_value numeric(12,2);
begin
  fresh_quote := public.quote_shopco_checkout(p_user_id,p_items,p_coupon_code,p_shipping_fee);

  if coalesce((fresh_quote->>'available')::boolean,false)=false then
    raise exception 'STOCK_UNAVAILABLE: One or more products no longer have enough stock. Review your cart.';
  end if;
  if p_expected_quote is null
     or p_expected_quote->'lines' is distinct from fresh_quote->'lines'
     or p_expected_quote->>'subtotal' is distinct from fresh_quote->>'subtotal'
     or p_expected_quote->>'discount' is distinct from fresh_quote->>'discount'
     or p_expected_quote->>'shipping_fee' is distinct from fresh_quote->>'shipping_fee'
     or p_expected_quote->>'total' is distinct from fresh_quote->>'total'
     or p_expected_quote->>'coupon_code' is distinct from fresh_quote->>'coupon_code' then
    raise exception 'PRICE_OR_AVAILABILITY_CHANGED: Prices or availability changed. Review the updated order and confirm again.';
  end if;

  created_order := public.create_shopco_order(
    p_user_id,p_items,p_address,p_shipping_fee,p_customer_note
  );
  if (created_order->>'total')::numeric <>
     (fresh_quote->>'subtotal')::numeric + (fresh_quote->>'shipping_fee')::numeric then
    raise exception 'PRICE_OR_AVAILABILITY_CHANGED: Product prices changed while your order was being prepared. Review and confirm the updated total.';
  end if;
  order_id_value := (created_order->>'id')::uuid;
  discount_value := (fresh_quote->>'discount')::numeric;

  if nullif(fresh_quote->>'coupon_code','') is not null then
    select * into coupon_row from public.coupons
      where upper(code)=upper(fresh_quote->>'coupon_code') and active=true
      for update;
    if not found then raise exception 'This coupon is no longer available.'; end if;
    if coupon_row.usage_limit is not null and coupon_row.usage_count >= coupon_row.usage_limit then
      raise exception 'This coupon has reached its usage limit.';
    end if;
    if (select count(*) from public.coupon_redemptions where coupon_id=coupon_row.id and user_id=p_user_id) >= coupon_row.usage_per_customer then
      raise exception 'You have already used this coupon the maximum number of times.';
    end if;
    update public.coupons set usage_count=usage_count+1,updated_at=now() where id=coupon_row.id;
    insert into public.coupon_redemptions(coupon_id,user_id,order_id,discount_amount)
      values(coupon_row.id,p_user_id,order_id_value,discount_value);
  end if;

  update public.orders set
    discount=discount_value,
    total=(fresh_quote->>'total')::numeric,
    coupon_code=nullif(fresh_quote->>'coupon_code','')
  where id=order_id_value;

  return created_order || jsonb_build_object(
    'subtotal',(fresh_quote->>'subtotal')::numeric,
    'discount',discount_value,
    'shipping_fee',(fresh_quote->>'shipping_fee')::numeric,
    'total',(fresh_quote->>'total')::numeric,
    'currency',fresh_quote->>'currency',
    'coupon_code',fresh_quote->>'coupon_code'
  );
end;
$$;

revoke all on function public.quote_shopco_checkout(uuid,jsonb,text,numeric) from public,anon,authenticated;
revoke all on function public.create_shopco_order_with_coupon(uuid,jsonb,jsonb,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.quote_shopco_checkout(uuid,jsonb,text,numeric) to service_role;
grant execute on function public.create_shopco_order_with_coupon(uuid,jsonb,jsonb,numeric,text,text,jsonb) to service_role;

commit;
