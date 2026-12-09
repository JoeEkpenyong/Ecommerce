-- Serialize Paystack attempts per order so two requests cannot charge concurrently.
begin;

create or replace function public.create_shopco_payment_attempt(
  p_order_id uuid,
  p_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  active_payment public.payments%rowtype;
  reference_value text;
  payment_row public.payments%rowtype;
begin
  select * into order_row
  from public.orders
  where id=p_order_id and user_id=p_user_id
  for update;

  if not found then raise exception 'Order not found.'; end if;
  if order_row.status <> 'pending_payment' then
    raise exception 'This order is not awaiting payment.';
  end if;
  if upper(trim(order_row.currency)) <> 'NGN' then
    raise exception 'SHOP.CO only accepts NGN payments.';
  end if;

  if exists(select 1 from public.payments where order_id=p_order_id and status='success') then
    raise exception 'PAYMENT_ALREADY_CONFIRMED: A successful payment already exists for this order. Check your order status.';
  end if;

  select * into active_payment
  from public.payments
  where order_id=p_order_id and status in ('pending','processing')
  order by created_at desc
  limit 1;

  if found then
    raise exception 'PAYMENT_ATTEMPT_IN_PROGRESS: A payment attempt is already awaiting confirmation. Check its status before retrying.';
  end if;

  reference_value := 'SHOPCO-' || replace(gen_random_uuid()::text,'-','');
  insert into public.payments(order_id,provider,reference,status,amount,currency)
  values(p_order_id,'paystack',reference_value,'pending',order_row.total,'NGN')
  returning * into payment_row;

  return jsonb_build_object(
    'payment_id',payment_row.id,
    'reference',payment_row.reference,
    'amount',payment_row.amount,
    'currency',payment_row.currency,
    'order_id',order_row.id,
    'order_number',order_row.order_number
  );
end;
$$;

revoke all on function public.create_shopco_payment_attempt(uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_shopco_payment_attempt(uuid,uuid) to service_role;

commit;
