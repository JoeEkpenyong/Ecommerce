-- SHOP.CO: move the product catalogue to Nigerian Naira.
-- The legacy catalogue was denominated in USD. Convert its numeric prices once
-- using a documented planning rate of NGN 1,500 per USD. This is a one-time
-- catalogue conversion, not a live FX feed. Review retail prices before launch.

begin;

-- Convert variant prices while the parent products still identify USD rows.
update public.product_variants as variant
set price = round(variant.price * 1500, 2)
from public.products as product
where variant.product_id = product.id
  and product.currency = 'USD'
  and variant.price is not null;

update public.products
set price = round(price * 1500, 2),
    compare_at_price = case
      when compare_at_price is null then null
      else round(compare_at_price * 1500, 2)
    end,
    currency = 'NGN'
where currency = 'USD';

-- New product rows must use the store's single supported checkout currency.
alter table public.products
  alter column currency set default 'NGN';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_currency_ngn_only'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_currency_ngn_only check (currency = 'NGN');
  end if;
end;
$$;

commit;
