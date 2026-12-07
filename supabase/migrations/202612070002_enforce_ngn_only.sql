-- Enforce NGN for every new or currency-changed order and payment.
-- Historical USD orders/payments remain untouched for audit purposes.

begin;

create or replace function public.enforce_shopco_ngn_currency()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if upper(trim(coalesce(new.currency::text, ''))) <> 'NGN' then
    raise exception 'SHOP.CO only accepts Nigerian Naira (NGN).'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_ngn_currency_only on public.orders;
create trigger orders_ngn_currency_only
before insert or update of currency on public.orders
for each row execute function public.enforce_shopco_ngn_currency();

drop trigger if exists payments_ngn_currency_only on public.payments;
create trigger payments_ngn_currency_only
before insert or update of currency on public.payments
for each row execute function public.enforce_shopco_ngn_currency();

-- The products table already has products_currency_ngn_only from the catalogue
-- migration. Keep a defensive constraint in place if this migration is applied
-- to a database where that constraint is missing.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_currency_ngn_only'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_currency_ngn_only
      check (currency = 'NGN') not valid;
  end if;
end;
$$;

commit;
