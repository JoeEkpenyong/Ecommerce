-- Prevent a customer from promoting their own profile to administrator.
drop policy if exists "profiles update own or admin" on public.profiles;
create policy "profiles update own or admin"
on public.profiles
for update
using (id = auth.uid() or public.is_admin())
with check (public.is_admin() or (id = auth.uid() and role = 'customer'));
