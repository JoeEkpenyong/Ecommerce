-- Store the verified registration phone number on the customer profile.
-- The browser normalizes accepted Nigerian and international phone formats to E.164.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'phone', '')
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        phone = coalesce(excluded.phone, public.profiles.phone);
  return new;
end;
$$;

-- Backfill phone numbers already present in Supabase Auth metadata.
update public.profiles p
set phone = nullif(u.raw_user_meta_data->>'phone', '')
from auth.users u
where u.id = p.id
  and p.phone is null
  and nullif(u.raw_user_meta_data->>'phone', '') is not null;
