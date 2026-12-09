-- SHOP.CO support staff role and least-privilege support workflow.
-- Apply with: npx supabase db push
-- Support staff can work on customer-service cases, but never payments, refunds,
-- inventory, catalogue, administrator roles, or store settings.

alter type public.app_role add value if not exists 'support_staff';

-- Bring the existing administrator permission UI and its database schema into alignment.
alter table public.profiles
  add column if not exists email text,
  add column if not exists admin_permissions_configured boolean not null default false;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

-- Role and email columns are changed only by trusted database functions/triggers.
revoke update on public.profiles from authenticated;
grant update(full_name, phone) on public.profiles to authenticated;

create or replace function public.sync_shopco_profile_email()
returns trigger
language plpgsql security definer
set search_path = public
as $shopco$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$shopco$;
drop trigger if exists sync_shopco_profile_email_insert on auth.users;
drop trigger if exists sync_shopco_profile_email_update on auth.users;
create trigger sync_shopco_profile_email_insert
after insert on auth.users
for each row execute function public.sync_shopco_profile_email();
create trigger sync_shopco_profile_email_update
after update of email on auth.users
for each row execute function public.sync_shopco_profile_email();

create table if not exists public.admin_permission_grants (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null check (permission_key in (
    'dashboard.view','catalogue.manage','inventory.manage','customers.manage',
    'orders.manage','payments.view','refunds.manage','shipping.manage',
    'returns.manage','disputes.manage','reviews.manage','discounts.manage',
    'homepage.manage','analytics.view','settings.manage','admins.manage'
  )),
  created_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);
alter table public.admin_permission_grants enable row level security;

create or replace function public.has_admin_permission(required_permission text)
returns boolean
language sql stable security definer
set search_path = public
as $shopco$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role::text = 'admin'
      and (
        not p.admin_permissions_configured
        or exists (
          select 1 from public.admin_permission_grants g
          where g.user_id = p.id and g.permission_key = required_permission
        )
      )
  );
$shopco$;
revoke all on function public.has_admin_permission(text) from public;
grant execute on function public.has_admin_permission(text) to authenticated;

-- Compatibility RPC used by trusted Edge Functions to check administrator module grants.
create or replace function public.admin_has_permission(required_permission text)
returns boolean
language sql stable security definer
set search_path = public
as $shopco$
  select public.has_admin_permission(required_permission);
$shopco$;
revoke all on function public.admin_has_permission(text) from public;
grant execute on function public.admin_has_permission(text) to authenticated;

-- Enforce module grants inside the database functions as well as in Edge Functions.
create or replace function public.admin_adjust_shopco_inventory(
  p_inventory_id uuid,p_quantity_on_hand integer,p_reorder_level integer default null,p_reason text default 'Admin adjustment'
) returns public.inventory
language plpgsql security definer
set search_path = public
as $shopco$
declare result_row public.inventory%rowtype;
begin
  if not public.has_admin_permission('inventory.manage') then raise exception 'Inventory management permission required.'; end if;
  if p_quantity_on_hand < 0 then raise exception 'Stock cannot be negative.'; end if;
  perform 1 from public.inventory where id=p_inventory_id for update;
  update public.inventory set quantity_on_hand=p_quantity_on_hand,
    reorder_level=coalesce(p_reorder_level,reorder_level)
    where id=p_inventory_id and p_quantity_on_hand >= quantity_reserved
    returning * into result_row;
  if result_row.id is null then raise exception 'Stock cannot be lower than reserved quantity.'; end if;
  return result_row;
end;
$shopco$;

create or replace function public.admin_resolve_shopco_dispute(p_dispute_id uuid,p_status text,p_resolution text)
returns public.disputes
language plpgsql security definer
set search_path = public
as $shopco$
declare result_row public.disputes%rowtype;
begin
  if not public.has_admin_permission('disputes.manage') then raise exception 'Dispute-management permission required.'; end if;
  if p_status not in ('investigating','resolved','closed') then raise exception 'Invalid dispute status.'; end if;
  update public.disputes set status=p_status,resolution=nullif(trim(p_resolution),''),
    updated_at=now() where id=p_dispute_id returning * into result_row;
  if result_row.id is null then raise exception 'Dispute not found.'; end if;
  return result_row;
end;
$shopco$;

revoke all on function public.admin_adjust_shopco_inventory(uuid,integer,integer,text) from public;
revoke all on function public.admin_resolve_shopco_dispute(uuid,text,text) from public;
grant execute on function public.admin_adjust_shopco_inventory(uuid,integer,integer,text) to authenticated;
grant execute on function public.admin_resolve_shopco_dispute(uuid,text,text) to authenticated;

create policy "admins and owners read admin grants"
on public.admin_permission_grants for select to authenticated
using (user_id = auth.uid() or public.has_admin_permission('admins.manage'));
create policy "admins manage admin grants"
on public.admin_permission_grants for all to authenticated
using (public.has_admin_permission('admins.manage'))
with check (public.has_admin_permission('admins.manage'));

create or replace function public.admin_promote_customer(
  target_user_id uuid, permission_keys text[] default '{}'
) returns void
language plpgsql security definer
set search_path = public
as $shopco$
declare requested_key text;
begin
  if not public.has_admin_permission('admins.manage') then raise exception 'Administrator role-management permission required.'; end if;
  if coalesce(array_length(permission_keys,1),0) = 0 then raise exception 'Select at least one administrator permission.'; end if;
  foreach requested_key in array permission_keys loop
    if requested_key not in (
      'dashboard.view','catalogue.manage','inventory.manage','customers.manage',
      'orders.manage','payments.view','refunds.manage','shipping.manage',
      'returns.manage','disputes.manage','reviews.manage','discounts.manage',
      'homepage.manage','analytics.view','settings.manage','admins.manage'
    ) then raise exception 'Invalid administrator permission: %', requested_key; end if;
  end loop;
  update public.profiles
  set role = 'admin'::public.app_role, admin_permissions_configured = true
  where id = target_user_id;
  if not found then raise exception 'Account not found.'; end if;
  delete from public.admin_permission_grants where user_id = target_user_id;
  insert into public.admin_permission_grants(user_id,permission_key)
  select target_user_id, unnest(permission_keys);
end;
$shopco$;

create or replace function public.admin_demote_account(target_user_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $shopco$
begin
  if not public.has_admin_permission('admins.manage') then raise exception 'Administrator role-management permission required.'; end if;
  if target_user_id = auth.uid() then raise exception 'You cannot remove your own administrator access.'; end if;
  update public.profiles
  set role = 'customer'::public.app_role, admin_permissions_configured = false
  where id = target_user_id and role::text = 'admin';
  if not found then raise exception 'Administrator account not found.'; end if;
  delete from public.admin_permission_grants where user_id = target_user_id;
end;
$shopco$;

create or replace function public.admin_replace_permissions(
  target_user_id uuid, permission_keys text[]
) returns void
language plpgsql security definer
set search_path = public
as $shopco$
declare requested_key text;
begin
  if not public.has_admin_permission('admins.manage') then raise exception 'Administrator role-management permission required.'; end if;
  if not exists (select 1 from public.profiles where id = target_user_id and role::text = 'admin') then
    raise exception 'Administrator account not found.';
  end if;
  foreach requested_key in array coalesce(permission_keys,'{}') loop
    if requested_key not in (
      'dashboard.view','catalogue.manage','inventory.manage','customers.manage',
      'orders.manage','payments.view','refunds.manage','shipping.manage',
      'returns.manage','disputes.manage','reviews.manage','discounts.manage',
      'homepage.manage','analytics.view','settings.manage','admins.manage'
    ) then raise exception 'Invalid administrator permission: %', requested_key; end if;
  end loop;
  update public.profiles set admin_permissions_configured = true where id = target_user_id;
  delete from public.admin_permission_grants where user_id = target_user_id;
  insert into public.admin_permission_grants(user_id,permission_key)
  select target_user_id, unnest(coalesce(permission_keys,'{}'));
end;
$shopco$;

revoke all on function public.admin_promote_customer(uuid,text[]) from public;
revoke all on function public.admin_demote_account(uuid) from public;
revoke all on function public.admin_replace_permissions(uuid,text[]) from public;
grant execute on function public.admin_promote_customer(uuid,text[]) to authenticated;
grant execute on function public.admin_demote_account(uuid) to authenticated;
grant execute on function public.admin_replace_permissions(uuid,text[]) to authenticated;

create table if not exists public.support_permission_grants (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null check (permission_key in (
    'customers.view','orders.view','enquiries.manage','returns.manage',
    'disputes.manage','evidence.request','support.status.update','dispute.status.update'
  )),
  created_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);
alter table public.support_permission_grants enable row level security;

create or replace function public.is_support_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role::text = 'support_staff'
  );
$$;

create or replace function public.has_support_permission(required_permission text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1
    from public.profiles p
    join public.support_permission_grants g on g.user_id = p.id
    where p.id = auth.uid()
      and p.role::text = 'support_staff'
      and g.permission_key = required_permission
  );
$$;

revoke all on function public.is_support_staff() from public;
revoke all on function public.has_support_permission(text) from public;
grant execute on function public.is_support_staff() to authenticated;
grant execute on function public.has_support_permission(text) to authenticated;

create policy "support staff read own grants"
on public.support_permission_grants for select to authenticated
using (user_id = auth.uid() or public.has_admin_permission('admins.manage'));
create policy "admins manage support grants"
on public.support_permission_grants for all to authenticated
using (public.has_admin_permission('admins.manage'))
with check (public.has_admin_permission('admins.manage'));

-- A separate reply stream preserves the original customer enquiry.
create table if not exists public.contact_message_replies (
  id uuid primary key default gen_random_uuid(),
  contact_message_id uuid not null references public.contact_messages(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(trim(message)) > 0),
  created_at timestamptz not null default now()
);
alter table public.contact_message_replies enable row level security;

create policy "customers and support read enquiry replies"
on public.contact_message_replies for select to authenticated
using (
  exists (
    select 1 from public.contact_messages cm
    where cm.id = contact_message_id
      and (cm.user_id = auth.uid() or public.has_support_permission('enquiries.manage'))
  )
);
create policy "support staff reply to enquiries"
on public.contact_message_replies for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.has_support_permission('enquiries.manage')
);

-- Track evidence requests as first-class support actions.
create table if not exists public.support_evidence_requests (
  id uuid primary key default gen_random_uuid(),
  case_type text not null check (case_type in ('return','dispute')),
  case_id uuid not null,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete restrict,
  request_note text not null check (length(trim(request_note)) > 0),
  attachment_paths text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','fulfilled','cancelled')),
  created_at timestamptz not null default now(),
  fulfilled_at timestamptz
);
create index if not exists support_evidence_requests_case_idx
  on public.support_evidence_requests(case_type, case_id, created_at desc);
alter table public.support_evidence_requests enable row level security;

create policy "customers and support read evidence requests"
on public.support_evidence_requests for select to authenticated
using (
  customer_id = auth.uid()
  or public.has_support_permission('evidence.request')
);
create policy "customers fulfil own evidence requests"
on public.support_evidence_requests for update to authenticated
using (customer_id = auth.uid() and status = 'pending')
with check (customer_id = auth.uid() and status = 'fulfilled' and cardinality(attachment_paths) > 0);
revoke update on public.support_evidence_requests from authenticated;
grant update(status,fulfilled_at,attachment_paths) on public.support_evidence_requests to authenticated;

-- These boolean helpers evaluate case linkage without leaking case rows through nested RLS checks.
create or replace function public.customer_has_open_support_case(target_customer_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $shopco$
  select public.has_support_permission('customers.view') and (
    exists (select 1 from public.returns r where r.user_id = target_customer_id and r.status not in ('completed','rejected'))
    or exists (select 1 from public.disputes d where d.user_id = target_customer_id and d.status not in ('resolved','closed'))
    or exists (select 1 from public.contact_messages cm where cm.user_id = target_customer_id and cm.status <> 'resolved')
  );
$shopco$;

create or replace function public.order_has_open_support_case(target_order_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $shopco$
  select public.has_support_permission('orders.view') and (
    exists (select 1 from public.returns r where r.order_id = target_order_id and r.status not in ('completed','rejected'))
    or exists (select 1 from public.disputes d where d.order_id = target_order_id and d.status not in ('resolved','closed'))
    or exists (
      select 1 from public.orders o
      join public.contact_messages cm on cm.user_id = o.user_id
      where o.id = target_order_id and cm.status <> 'resolved'
    )
  );
$shopco$;

revoke all on function public.customer_has_open_support_case(uuid) from public;
revoke all on function public.order_has_open_support_case(uuid) from public;
grant execute on function public.customer_has_open_support_case(uuid) to authenticated;
grant execute on function public.order_has_open_support_case(uuid) to authenticated;

-- Support staff only see customers and orders that have an active support case.
create policy "support staff view customers with open cases"
on public.profiles for select to authenticated
using (
  public.has_support_permission('customers.view')
  and role::text = 'customer'
  and public.customer_has_open_support_case(profiles.id)
);

create policy "support staff view orders for open cases"
on public.orders for select to authenticated
using (
  public.has_support_permission('orders.view')
  and public.order_has_open_support_case(orders.id)
);

create policy "support staff view order items for open cases"
on public.order_items for select to authenticated
using (
  public.has_support_permission('orders.view')
  and exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and public.order_has_open_support_case(o.id)
  )
);

create policy "customers read own enquiries"
on public.contact_messages for select to authenticated
using (user_id = auth.uid());

create policy "support staff view enquiries"
on public.contact_messages for select to authenticated
using (public.has_support_permission('enquiries.manage'));

create policy "support staff update enquiry status"
on public.contact_messages for update to authenticated
using (public.has_support_permission('support.status.update'))
with check (public.has_support_permission('support.status.update'));

create policy "support staff view returns"
on public.returns for select to authenticated
using (public.has_support_permission('returns.manage'));

create policy "support staff update returns"
on public.returns for update to authenticated
using (public.has_support_permission('returns.manage'))
with check (public.has_support_permission('returns.manage'));

create policy "support staff view disputes"
on public.disputes for select to authenticated
using (public.has_support_permission('disputes.manage'));

create policy "support staff update disputes"
on public.disputes for update to authenticated
using (public.has_support_permission('dispute.status.update'))
with check (public.has_support_permission('dispute.status.update'));

create policy "support staff view dispute messages"
on public.dispute_messages for select to authenticated
using (
  public.has_support_permission('disputes.manage')
  and exists (select 1 from public.disputes d where d.id = dispute_id)
);

create policy "support staff send dispute messages"
on public.dispute_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.has_support_permission('disputes.manage')
  and exists (select 1 from public.disputes d where d.id = dispute_id)
);

-- Restrict support updates to the case-management columns only.
revoke update on public.contact_messages from authenticated;
grant update(status, admin_note) on public.contact_messages to authenticated;
revoke update on public.returns from authenticated;
grant update(status, admin_note) on public.returns to authenticated;
revoke update on public.disputes from authenticated;
grant update(status, resolution) on public.disputes to authenticated;

-- Support can read private evidence only when the object belongs to a case they may review.
create policy "support reads dispute evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'customer-evidence'
  and public.has_support_permission('disputes.manage')
  and (
    exists (
      select 1 from public.disputes d
      where d.user_id::text = (storage.foldername(name))[1]
        and name = any(d.evidence_paths)
    )
    or exists (
      select 1
      from public.support_evidence_requests request
      join public.disputes d on d.id = request.case_id
      where request.case_type = 'dispute'
        and request.customer_id::text = (storage.foldername(name))[1]
        and d.user_id = request.customer_id
        and name = any(request.attachment_paths)
    )
  )
);
create policy "support reads return evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'return-attachments'
  and public.has_support_permission('returns.manage')
  and (
    exists (
      select 1 from public.returns r
      where r.user_id::text = (storage.foldername(name))[1]
        and name = any(r.attachment_paths)
    )
    or exists (
      select 1
      from public.support_evidence_requests request
      join public.returns r on r.id = request.case_id
      where request.case_type = 'return'
        and request.customer_id::text = (storage.foldername(name))[1]
        and r.user_id = request.customer_id
        and name = any(request.attachment_paths)
    )
  )
);

create or replace function public.support_request_evidence(
  p_case_type text, p_case_id uuid, p_request_note text
) returns public.support_evidence_requests
language plpgsql security definer
set search_path = public
as $$
declare case_customer uuid; result_row public.support_evidence_requests%rowtype;
begin
  if not public.has_support_permission('evidence.request') then
    raise exception 'Evidence-request permission required.';
  end if;
  if p_case_type = 'return' then
    if not public.has_support_permission('returns.manage') then raise exception 'Return permission required.'; end if;
    select user_id into case_customer from public.returns where id = p_case_id;
  elsif p_case_type = 'dispute' then
    if not public.has_support_permission('disputes.manage') then raise exception 'Dispute permission required.'; end if;
    select user_id into case_customer from public.disputes where id = p_case_id;
  else
    raise exception 'Invalid support case type.';
  end if;
  if case_customer is null then raise exception 'Support case not found.'; end if;
  insert into public.support_evidence_requests(case_type,case_id,customer_id,requested_by,request_note)
  values(p_case_type,p_case_id,case_customer,auth.uid(),trim(p_request_note))
  returning * into result_row;
  return result_row;
end;
$$;

create or replace function public.support_update_return_status(p_return_id uuid,p_status text,p_note text default null)
returns public.returns
language plpgsql security definer
set search_path = public
as $$
declare result_row public.returns%rowtype;
begin
  if not public.has_support_permission('returns.manage') then raise exception 'Return-management permission required.'; end if;
  if p_status not in ('requested','approved','rejected','received','completed') then raise exception 'Invalid return status.'; end if;
  update public.returns set status = p_status, admin_note = nullif(trim(p_note),'')
  where id = p_return_id returning * into result_row;
  if result_row.id is null then raise exception 'Return request not found.'; end if;
  return result_row;
end;
$$;

create or replace function public.support_update_dispute_status(p_dispute_id uuid,p_status text,p_resolution text default null)
returns public.disputes
language plpgsql security definer
set search_path = public
as $$
declare result_row public.disputes%rowtype;
begin
  if not public.has_support_permission('dispute.status.update') then raise exception 'Dispute-status permission required.'; end if;
  if p_status not in ('open','investigating','resolved','closed') then raise exception 'Invalid dispute status.'; end if;
  update public.disputes set status = p_status, resolution = nullif(trim(p_resolution),'')
  where id = p_dispute_id returning * into result_row;
  if result_row.id is null then raise exception 'Dispute not found.'; end if;
  return result_row;
end;
$$;

create or replace function public.admin_set_support_staff(
  p_user_id uuid, p_enabled boolean, p_permission_keys text[] default '{}'
) returns void
language plpgsql security definer
set search_path = public
as $$
declare requested_key text;
begin
  if not public.has_admin_permission('admins.manage') then raise exception 'Administrator role-management permission required.'; end if;
  if p_enabled and coalesce(array_length(p_permission_keys,1),0) = 0 then
    raise exception 'Select at least one support permission.';
  end if;
  foreach requested_key in array coalesce(p_permission_keys,'{}') loop
    if requested_key not in (
      'customers.view','orders.view','enquiries.manage','returns.manage',
      'disputes.manage','evidence.request','support.status.update','dispute.status.update'
    ) then raise exception 'Invalid support permission: %', requested_key; end if;
  end loop;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'Account not found.'; end if;
  if p_enabled and exists (select 1 from public.profiles where id = p_user_id and role::text = 'admin') then
    raise exception 'An administrator account cannot be converted into support staff.';
  end if;
  if p_enabled then
    update public.profiles set role = 'support_staff'::public.app_role where id = p_user_id;
    delete from public.support_permission_grants where user_id = p_user_id;
    insert into public.support_permission_grants(user_id,permission_key)
    select p_user_id, unnest(coalesce(p_permission_keys,'{}'));
  else
    update public.profiles set role = 'customer'::public.app_role where id = p_user_id and role::text = 'support_staff';
    delete from public.support_permission_grants where user_id = p_user_id;
  end if;
end;
$$;

revoke all on function public.support_request_evidence(text,uuid,text) from public;
revoke all on function public.support_update_return_status(uuid,text,text) from public;
revoke all on function public.support_update_dispute_status(uuid,text,text) from public;
revoke all on function public.admin_set_support_staff(uuid,boolean,text[]) from public;
grant execute on function public.support_request_evidence(text,uuid,text) to authenticated;
grant execute on function public.support_update_return_status(uuid,text,text) to authenticated;
grant execute on function public.support_update_dispute_status(uuid,text,text) to authenticated;
grant execute on function public.admin_set_support_staff(uuid,boolean,text[]) to authenticated;

-- Record support conversations, evidence requests and role-grant changes in the existing audit trail.
do $shopco$
declare t text;
begin
  foreach t in array array[
    'contact_messages','contact_message_replies','support_evidence_requests',
    'support_permission_grants','admin_permission_grants'
  ] loop
    execute format('drop trigger if exists audit_%I on public.%I', t, t);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t, t);
  end loop;
end $shopco$;

create index if not exists support_grants_user_idx on public.support_permission_grants(user_id);
create index if not exists contact_message_replies_message_idx on public.contact_message_replies(contact_message_id,created_at);
create index if not exists support_evidence_requests_customer_idx on public.support_evidence_requests(customer_id,status);

