-- Enforce NGN for all newly created or currency-edited orders and payments.
-- Existing historical USD records remain untouched.

begin;

create or replace function public.enforce_shopco_ngn_currency()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if upper(btrim(coalesce(new.currency::text, ''))) <> 'NGN' then
    raise exception 'SHOP.CO only accepts Nigerian Naira (NGN).';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_ngn_currency_guard on public.orders;
create trigger orders_ngn_currency_guard
before insert or update of currency on public.orders
for each row
execute function public.enforce_shopco_ngn_currency();

drop trigger if exists payments_ngn_currency_guard on public.payments;
create trigger payments_ngn_currency_guard
before insert or update of currency on public.payments
for each row
execute function public.enforce_shopco_ngn_currency();

commit;
