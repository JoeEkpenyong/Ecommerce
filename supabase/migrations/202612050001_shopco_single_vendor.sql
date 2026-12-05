-- SHOP.CO single-vendor commerce foundation.
-- Run with: supabase db push
create extension if not exists pgcrypto;

create type public.app_role as enum ('customer', 'admin');
create type public.order_status as enum ('pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');
create type public.payment_status as enum ('pending', 'success', 'failed', 'refunded');
create type public.request_status as enum ('requested', 'approved', 'rejected', 'received', 'completed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  category_id uuid references public.categories(id) on delete set null,
  price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= price),
  currency char(3) not null default 'NGN',
  image_url text,
  images text[] not null default '{}',
  sizes text[] not null default '{}',
  colors text[] not null default '{}',
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  sku text unique,
  active boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  address_line1 text not null,
  address_line2 text,
  city text not null,
  state text not null,
  postal_code text,
  country text not null default 'Nigeria',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index addresses_one_default_per_user on public.addresses(user_id) where is_default;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('SHOP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  user_id uuid not null references public.profiles(id),
  status public.order_status not null default 'pending_payment',
  customer_name text not null,
  email text not null,
  phone text not null,
  shipping_address jsonb not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_fee numeric(12,2) not null default 0 check (shipping_fee >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null check (total >= 0),
  currency char(3) not null default 'NGN',
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  sku text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  size text,
  color text,
  line_total numeric(12,2) generated always as (unit_price * quantity) stored
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null default 'paystack',
  reference text not null unique,
  status public.payment_status not null default 'pending',
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null default 'NGN',
  paid_at timestamptz,
  provider_response jsonb,
  created_at timestamptz not null default now()
);

create table public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  user_id uuid not null references public.profiles(id),
  order_item_id uuid references public.order_items(id),
  reason text not null,
  details text,
  status public.request_status not null default 'requested',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  user_id uuid not null references public.profiles(id),
  subject text not null,
  description text not null,
  status text not null default 'open' check (status in ('open','investigating','resolved','closed')),
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new','in_progress','resolved')),
  admin_note text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_shopco on auth.users;
create trigger on_auth_user_created_shopco after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql
as $$ begin new.updated_at = now(); return new; end; $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','products','orders','returns','disputes'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.returns enable row level security;
alter table public.disputes enable row level security;
alter table public.notifications enable row level security;
alter table public.contact_messages enable row level security;

create policy "profiles read own or admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles update own or admin" on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "categories visible when active" on public.categories for select using (active or public.is_admin());
create policy "admin manages categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "products visible when active" on public.products for select using (active or public.is_admin());
create policy "admin manages products" on public.products for all using (public.is_admin()) with check (public.is_admin());
create policy "addresses own or admin" on public.addresses for all using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "orders own or admin" on public.orders for select using (user_id = auth.uid() or public.is_admin());
create policy "admin updates orders" on public.orders for update using (public.is_admin()) with check (public.is_admin());
create policy "order items own or admin" on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
create policy "payments own or admin" on public.payments for select using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
create policy "returns own or admin" on public.returns for select using (user_id = auth.uid() or public.is_admin());
create policy "customer creates own return" on public.returns for insert with check (user_id = auth.uid());
create policy "admin manages returns" on public.returns for update using (public.is_admin()) with check (public.is_admin());
create policy "disputes own or admin" on public.disputes for select using (user_id = auth.uid() or public.is_admin());
create policy "customer creates own dispute" on public.disputes for insert with check (user_id = auth.uid());
create policy "admin manages disputes" on public.disputes for update using (public.is_admin()) with check (public.is_admin());
create policy "notifications own or admin" on public.notifications for select using (user_id = auth.uid() or public.is_admin());
create policy "customer marks own notifications read" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "customer submits contact message" on public.contact_messages for insert with check (user_id is null or user_id = auth.uid());
create policy "admin manages contact messages" on public.contact_messages for all using (public.is_admin()) with check (public.is_admin());

-- Admin accounts are promoted manually by a trusted project owner:
-- update public.profiles set role = 'admin' where id = '<AUTH_USER_UUID>';
-- Never expose the service-role key in browser code.


-- Initial SHOP.CO catalogue records matching the current demo storefront.
insert into public.categories (name, slug) values
('T-shirts','t-shirts'),('Jeans','jeans'),('Shirts','shirts'),('Shorts','shorts'),('Jackets','jackets')
on conflict (slug) do nothing;

insert into public.products (name,slug,description,price,compare_at_price,currency,image_url,sizes,colors,stock_quantity,active,featured)
values
('Gradient Graphic T-shirt','gradient-graphic-t-shirt','A comfortable everyday T-shirt with a modern graphic finish.',145,180,'USD','/images/image%207.png',array['Small','Medium','Large','X-Large'],array['#111111','#ffffff','#e7c9a9'],20,true,true),
('Relaxed White Pocket T-shirt','relaxed-white-pocket-t-shirt','A relaxed white cotton T-shirt with a practical chest pocket.',180,null,'USD','/images/image%2011.png',array['Small','Medium','Large','X-Large'],array['#1c315e','#ffffff','#222222'],20,true,true),
('Orange Vertical Stripe T-shirt','orange-vertical-stripe-t-shirt','A bold striped T-shirt with a sporty colour combination.',120,150,'USD','/images/image%2010.png',array['Small','Medium','Large','X-Large'],array['#111111','#d8d8d8'],20,true,true),
('Skinny Fit Jeans','skinny-fit-jeans','A slim, comfortable fit made for everyday styling.',240,260,'USD','/images/image%208.png',array['Small','Medium','Large','X-Large'],array['#243b63','#111111'],20,true,false),
('Checkered Shirt','checkered-shirt','A classic check shirt that works from weekdays to weekends.',180,null,'USD','/images/image%209.png',array['Small','Medium','Large','X-Large'],array['#9b2929','#263b30'],20,true,false),
('Off-Shoulder Knit Sweater','off-shoulder-knit-sweater','A soft knit sweater with an elegant off-shoulder neckline.',130,160,'USD','/images/image%2012.png',array['Small','Medium','Large','X-Large'],array['#ffffff','#111111'],20,true,false),
('Vertical Striped Shirt','vertical-striped-shirt','A crisp vertical stripe shirt for a polished outfit.',212,232,'USD','/images/image%207-1.png',array['Small','Medium','Large','X-Large'],array['#ffffff','#9fb4c8'],20,true,false),
('Courage Graphic T-shirt','courage-graphic-t-shirt','A bold graphic tee for casual days.',145,null,'USD','/images/image%208-1.png',array['Small','Medium','Large','X-Large'],array['#111111','#e5e5e5'],20,true,false),
('Loose Fit Bermuda Shorts','loose-fit-bermuda-shorts','Easy-wearing shorts with a relaxed silhouette.',80,null,'USD','/images/image%209-1.png',array['Small','Medium','Large','X-Large'],array['#111111','#b6a58f'],20,true,false),
('Faded Skinny Jeans','faded-skinny-jeans','A faded denim finish with a modern slim fit.',210,null,'USD','/images/image%2010-1.png',array['Small','Medium','Large','X-Large'],array['#52657c','#111111'],20,true,false),
('Classic Fit Blazer','classic-fit-blazer','A tailored blazer for smart occasions.',290,null,'USD','/images/image%2013.png',array['Small','Medium','Large','X-Large'],array['#111111','#263b50'],20,true,false),
('Training Performance Tee','training-performance-tee','Lightweight comfort for workouts and active days.',95,null,'USD','https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=900&q=85',array['Small','Medium','Large','X-Large'],array['#111111','#555555'],20,true,false)
on conflict (slug) do nothing;
