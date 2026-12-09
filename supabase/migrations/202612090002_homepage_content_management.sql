-- SHOP.CO editable homepage content configuration.
begin;

create table if not exists public.homepage_content_settings (
  id text primary key default 'default' check (id = 'default'),
  content jsonb not null default '{}'::jsonb,
  published boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.homepage_content_settings (id, content, published)
values (
  'default',
  $content${
    "store": {
      "logo_text": "SHOP.CO",
      "logo_url": "",
      "announcement_text": "Sign up and get 20% off to your first order.",
      "announcement_link_label": "Sign Up Now",
      "announcement_link_url": "/register",
      "search_placeholder": "Search for products...",
      "categories": [
        {"label": "Casual", "url": "/shop?category=casual"},
        {"label": "Formal", "url": "/shop?category=formal"},
        {"label": "Party", "url": "/shop?category=party"},
        {"label": "Gym", "url": "/shop?category=gym"}
      ],
      "navigation": [
        {"label": "Shop", "url": "/shop"},
        {"label": "On Sale", "url": "/shop?sort=discount"},
        {"label": "New Arrivals", "url": "/#new-arrivals"},
        {"label": "Brands", "url": "/#brands"}
      ]
    },
    "hero": {
      "heading": "FIND CLOTHES\nTHAT MATCHES\nYOUR STYLE",
      "description": "Browse through our diverse range of meticulously crafted garments, designed to bring out your individuality and cater to your sense of style.",
      "button_label": "Shop Now",
      "button_url": "/shop",
      "image_url": "/images/b26fea69ccfd8aa5825862cdb9604a4fb4930464.jpg"
    },
    "sections": {
      "featured": {"enabled": true, "title": "Featured Products", "product_ids": []},
      "new_arrivals": {"enabled": true, "title": "NEW ARRIVALS", "product_ids": []},
      "best_sellers": {"enabled": true, "title": "TOP SELLING", "product_ids": []},
      "special_offers": {"enabled": true, "title": "Special Offers"},
      "recommended": {"enabled": true, "title": "Recommended For You", "product_ids": []},
      "categories": {"enabled": true, "title": "Browse by Dress Style", "items": [
        {"name": "Casual", "image": "/images/image%2011.png", "className": "style-casual"},
        {"name": "Formal", "image": "/images/image%2013.png", "className": "style-formal"},
        {"name": "Party", "image": "/images/image%2012.png", "className": "style-party"},
        {"name": "Gym", "image": "/images/image%2014.png", "className": "style-gym"}
      ]},
      "testimonials": {"enabled": true, "title": "OUR HAPPY CUSTOMERS", "items": [
        {"name": "Sarah M.", "quote": "I'm blown away by the quality and style of the clothes I received from Shop.co."},
        {"name": "Alex K.", "quote": "The range of options they offer is truly remarkable, catering to a variety of tastes and occasions."},
        {"name": "James L.", "quote": "The selection of clothes is diverse and on-point with the latest trends."}
      ]}
    },
    "newsletter": {
      "heading": "STAY UP TO DATE ABOUT OUR LATEST OFFERS",
      "button_label": "Subscribe to Newsletter"
    },
    "footer": {
      "description": "We have clothes that suit your style and which you are proud to wear.",
      "copyright": "SHOP.CO © 2026, All Rights Reserved"
    }
  }$content$::jsonb,
  true
)
on conflict (id) do nothing;

alter table public.homepage_content_settings enable row level security;

create policy "public reads published homepage content"
on public.homepage_content_settings for select to anon, authenticated
using (published = true);

create policy "admins manage homepage content"
on public.homepage_content_settings for all to authenticated
using (public.has_admin_permission('homepage.manage'))
with check (public.has_admin_permission('homepage.manage'));

grant select on public.homepage_content_settings to anon, authenticated;
grant insert, update, delete on public.homepage_content_settings to authenticated;

drop trigger if exists touch_updated_at on public.homepage_content_settings;
create trigger touch_updated_at before update on public.homepage_content_settings
for each row execute function public.touch_updated_at();


create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (
    email = lower(trim(email))
    and email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'

  ),
  status text not null default 'subscribed' check (status in ('subscribed','unsubscribed')),
  source text not null default 'homepage',
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

create policy "visitors subscribe to newsletter"
on public.newsletter_subscribers for insert to anon, authenticated
with check (status = 'subscribed' and source = 'homepage');

create policy "admins view newsletter subscribers"
on public.newsletter_subscribers for select to authenticated
using (public.has_admin_permission('homepage.manage'));

grant insert on public.newsletter_subscribers to anon, authenticated;
grant select on public.newsletter_subscribers to authenticated;

commit;
