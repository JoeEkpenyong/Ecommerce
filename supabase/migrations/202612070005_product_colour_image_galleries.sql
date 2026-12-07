-- Store a separate product image gallery for each selectable colour.
-- Keys use the exact colour value saved in product colour swatches (for example, #111111).
alter table public.products
  add column if not exists color_images jsonb not null default '{}'::jsonb;

comment on column public.products.color_images is
  'Maps selectable colour values to one image URL or an ordered array of image URLs for that colour.';
