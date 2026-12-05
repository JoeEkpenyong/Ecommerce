-- Store the public image URL for category artwork uploaded to category-images.
alter table public.categories
  add column if not exists image_url text;
