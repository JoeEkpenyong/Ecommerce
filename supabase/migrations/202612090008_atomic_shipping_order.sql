-- Atomically validate the selected Shipbubble rate and create the order.
begin;

create or replace function public.create_shopco_order_with_delivery(
  p_user_id uuid,
  p_items jsonb,
  p_address jsonb,
  p_customer_note text,
  p_coupon_code text,
  p_expected_quote jsonb,
  p_shipping_quote_id uuid,
  p_shipping_service_code text,
  p_shipping_courier_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  shipping_quote_row public.shipping_quotes%rowtype;
  selected_rate jsonb;
  shipping_amount numeric(12,2);
  tax_setting jsonb := '{}'::jsonb;
  tax_rate numeric(7,4) := 0;
  tax_amount_value numeric(12,2) := 0;
  fresh_base_quote jsonb;
  created_order jsonb;
  order_id_value uuid;
begin
  select * into shipping_quote_row
  from public.shipping_quotes
  where id=p_shipping_quote_id
    and user_id=p_user_id
    and used_order_id is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Your delivery quote has expired or has already been used. Request new delivery options.';
  end if;

  select value into selected_rate
  from jsonb_array_elements(shipping_quote_row.rates)
  where value->>'service_code'=p_shipping_service_code
    and value->>'courier_id'=p_shipping_courier_id
  limit 1;

  if selected_rate is null then
    raise exception 'The selected delivery service is not part of this quote.';
  end if;

  if upper(coalesce(selected_rate->>'currency','NGN')) <> 'NGN' then
    raise exception 'SHOP.CO only accepts NGN delivery rates.';
  end if;

  shipping_amount := coalesce(nullif(selected_rate->>'rate_card_amount','')::numeric,
                              nullif(selected_rate->>'total','')::numeric);
  if shipping_amount is null or shipping_amount < 0 then
    raise exception 'The selected delivery price is invalid.';
  end if;

  if p_expected_quote is null
    or (p_expected_quote->>'shipping_fee')::numeric is distinct from shipping_amount then
    raise exception 'DELIVERY_PRICE_CHANGED: The delivery price changed. Request new delivery options and review your order total.';
  end if;

  fresh_base_quote := public.quote_shopco_checkout(p_user_id,p_items,p_coupon_code,shipping_amount);
  if p_expected_quote is null
    or p_expected_quote->'lines' is distinct from fresh_base_quote->'lines'
    or (p_expected_quote->>'subtotal')::numeric is distinct from (fresh_base_quote->>'subtotal')::numeric
    or (p_expected_quote->>'discount')::numeric is distinct from (fresh_base_quote->>'discount')::numeric
    or (p_expected_quote->>'shipping_fee')::numeric is distinct from (fresh_base_quote->>'shipping_fee')::numeric
    or p_expected_quote->>'coupon_code' is distinct from fresh_base_quote->>'coupon_code' then
    raise exception 'PRICE_OR_AVAILABILITY_CHANGED: Prices, discounts or stock changed. Review your order total.';
  end if;

  select setting_value into tax_setting
  from public.store_settings where setting_key='tax';
  tax_rate := case when coalesce((tax_setting->>'enabled')::boolean,false)
    then greatest(0,coalesce((tax_setting->>'rate_percent')::numeric,0)) else 0 end;
  if tax_rate > 100 then raise exception 'Configured tax rate is invalid.'; end if;
  tax_amount_value := round(greatest(0,(fresh_base_quote->>'subtotal')::numeric-(fresh_base_quote->>'discount')::numeric)*tax_rate/100,2);

  if coalesce((p_expected_quote->>'tax_amount')::numeric,0) is distinct from tax_amount_value
    or (p_expected_quote->>'total')::numeric is distinct from ((fresh_base_quote->>'total')::numeric+tax_amount_value) then
    raise exception 'TAX_CHANGED: Tax settings or final total changed. Review your order total.';
  end if;

  created_order := public.create_shopco_order_with_coupon(
    p_user_id,p_items,p_address,shipping_amount,p_customer_note,p_coupon_code,fresh_base_quote
  );
  order_id_value := (created_order->>'id')::uuid;

  update public.orders set
    shipping_quote_id=shipping_quote_row.id,
    shipping_courier_name=selected_rate->>'courier_name',
    shipping_service_code=selected_rate->>'service_code',
    shipping_courier_id=selected_rate->>'courier_id',
    shipping_request_token=shipping_quote_row.request_token,
    shipping_delivery_eta=selected_rate->>'delivery_eta',
    tax_amount=tax_amount_value,
    total=(created_order->>'total')::numeric+tax_amount_value
  where id=order_id_value and user_id=p_user_id;

  update public.shipping_quotes
  set used_order_id=order_id_value
  where id=shipping_quote_row.id and used_order_id is null;

  return created_order || jsonb_build_object(
    'shipping_fee',shipping_amount,
    'shipping_courier_name',selected_rate->>'courier_name',
    'shipping_delivery_eta',selected_rate->>'delivery_eta',
    'tax_amount',tax_amount_value,
    'total',(created_order->>'total')::numeric+tax_amount_value
  );
end;
$$;

revoke all on function public.create_shopco_order_with_delivery(uuid,jsonb,jsonb,text,text,jsonb,uuid,text,text) from public,anon,authenticated;
grant execute on function public.create_shopco_order_with_delivery(uuid,jsonb,jsonb,text,text,jsonb,uuid,text,text) to service_role;

insert into public.store_settings(setting_key,setting_value,description)
values ('tax','{"enabled":false,"rate_percent":0}'::jsonb,'Checkout tax configuration. Tax is disabled until an administrator configures the applicable rate.')
on conflict (setting_key) do nothing;

commit;
