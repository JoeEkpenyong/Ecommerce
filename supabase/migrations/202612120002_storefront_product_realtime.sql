-- Allow the public SHOP.CO storefront to receive live product catalogue updates.
-- Products remain protected by the existing row-level security policies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'products'
     ) then
    execute 'alter publication supabase_realtime add table public.products';
  end if;
end
$$;
