-- Complete SHOP.CO returns, disputes, refund controls and case audit trails.
begin;

-- Store policy is editable by administrators from Store settings.
insert into public.store_settings(setting_key,setting_value,description)
values
('return_policy', jsonb_build_object(
  'enabled',true,'return_window_days',14,'eligible_product_ids','[]'::jsonb,
  'non_returnable_product_ids','[]'::jsonb,'opened_or_used_eligible',false,
  'return_shipping_paid_by','customer','refund_processing_days',7,
  'conditions','Items must be returned in their original condition with tags and packaging where applicable.',
  'non_refundable_note','Personalised, hygiene-sensitive and explicitly marked final-sale products are not returnable.'
),'Customer return eligibility and fulfilment policy'),
('dispute_policy', jsonb_build_object(
  'enabled',true,'submission_window_days',30,
  'non_delivery_deadline_days',45,
  'refund_processing_days',7
),'Customer dispute submission policy')
on conflict(setting_key) do nothing;

grant select on public.store_settings to anon, authenticated;
drop policy if exists "public reads published return policies" on public.store_settings;
create policy "public reads published return policies" on public.store_settings for select
using(setting_key in ('return_policy','dispute_policy'));

-- The original enum only supported five return states. Text + a named check
-- allows the complete return lifecycle without requiring unsafe enum surgery.
-- PostgreSQL cannot change a column type while an UPDATE OF column trigger depends on it.
-- Preserve customer notifications by recreating the trigger immediately after the type change.
drop trigger if exists notify_customer_return_event on public.returns;
drop trigger if exists sync_shopco_return_order_status on public.returns;

alter table public.returns alter column status drop default;
alter table public.returns alter column status type text using status::text;
alter table public.returns alter column status set default 'requested';
alter table public.returns drop constraint if exists returns_status_check;
alter table public.returns add constraint returns_status_check check(status in (
  'requested','under_review','approved','rejected','awaiting_return_shipment',
  'return_in_transit','item_received','refund_processing','completed','cancelled',
  'received'
)); 
update public.returns set status='item_received' where status='received';

create trigger notify_customer_return_event
after insert or update of status on public.returns
for each row execute function public.notify_customer_account_event();

-- Recreate the order-status synchronisation trigger after the status type change.
-- The extended return lifecycle uses item_received instead of the legacy received value.
create or replace function public.sync_shopco_return_order_status()
returns trigger language plpgsql security definer set search_path=public as $$
declare target_status text;
begin
  if tg_op='INSERT' then
    target_status := 'return_requested';
  elsif new.status in ('item_received','completed','refund_processing')
      and old.status not in ('item_received','completed','refund_processing') then
    target_status := 'returned';
  elsif new.status in ('rejected','cancelled') and old.status not in ('rejected','cancelled') then
    target_status := 'delivered';
  else
    return new;
  end if;

  perform set_config('shopco.order_status_source','system',true);
  perform set_config('shopco.order_status_note','Return request status: '||new.status,true);
  update public.orders set status=target_status::public.order_status,updated_at=now()
  where id=new.order_id and status::text is distinct from target_status
    and ((target_status='return_requested' and status::text='delivered')
      or (target_status='returned' and status::text in ('return_requested','delivered'))
      or (target_status='delivered' and status::text='return_requested'));
  return new;
end;
$$;
create trigger sync_shopco_return_order_status
after insert or update of status on public.returns
for each row execute function public.sync_shopco_return_order_status();

alter table public.returns
  add column if not exists quantity integer not null default 1 check(quantity > 0),
  add column if not exists item_condition text,
  add column if not exists preferred_resolution text not null default 'refund' check(preferred_resolution in ('refund','replacement','store_credit','other')),
  add column if not exists resolution_explanation text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists delivery_date timestamptz,
  add column if not exists return_tracking_number text,
  add column if not exists return_carrier text,
  add column if not exists return_received_at timestamptz,
  add column if not exists completed_at timestamptz;
update public.returns r
set delivery_date = (
  select max(s.delivered_at) from public.shipments s where s.order_id = r.order_id
)
where r.delivery_date is null;

-- Dispute lifecycle and case context.
alter table public.disputes drop constraint if exists disputes_status_check;
alter table public.disputes
  add column if not exists order_item_id uuid references public.order_items(id) on delete set null,
  add column if not exists category text not null default 'other',
  add column if not exists requested_resolution text not null default 'other',
  add column if not exists evidence_paths text[] not null default '{}',
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_at timestamptz,
  add column if not exists resolution_type text,
  add column if not exists resolution_explanation text,
  add column if not exists financial_impact numeric(12,2) not null default 0 check(financial_impact >= 0),
  add column if not exists refund_id uuid references public.refunds(id) on delete set null,
  add column if not exists reopened_at timestamptz,
  add column if not exists reopened_reason text,
  add column if not exists expected_delivery_at timestamptz;
alter table public.disputes add constraint disputes_status_check check(status in (
  'open','under_review','awaiting_customer_response','awaiting_internal_investigation',
  'resolution_proposed','resolved','rejected','escalated','closed','investigating'
));
update public.disputes set status='under_review' where status='investigating';
create index if not exists disputes_order_category_idx on public.disputes(order_id,category,created_at desc);
create index if not exists returns_order_item_idx on public.returns(order_id,order_item_id,status);

-- Status history is immutable to customers and written by triggers.
create table if not exists public.return_status_history(
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists return_status_history_case_idx on public.return_status_history(return_id,created_at);

create table if not exists public.dispute_status_history(
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists dispute_status_history_case_idx on public.dispute_status_history(dispute_id,created_at);

create table if not exists public.dispute_internal_notes(
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  note text not null check(length(trim(note)) > 0),
  created_at timestamptz not null default now()
);
alter table public.dispute_internal_notes enable row level security;
drop policy if exists "staff read internal dispute notes" on public.dispute_internal_notes;
create policy "staff read internal dispute notes" on public.dispute_internal_notes for select to authenticated
using(public.has_support_permission('disputes.manage'));
drop policy if exists "staff add internal dispute notes" on public.dispute_internal_notes;
create policy "staff add internal dispute notes" on public.dispute_internal_notes for insert to authenticated
with check(author_id=auth.uid() and public.has_support_permission('disputes.manage'));

alter table public.return_status_history enable row level security;
alter table public.dispute_status_history enable row level security;
create policy "customer and staff read return history" on public.return_status_history for select to authenticated
using(exists(select 1 from public.returns r where r.id=return_id and (r.user_id=auth.uid() or public.has_support_permission('returns.manage'))));
create policy "customer and staff read dispute history" on public.dispute_status_history for select to authenticated
using(exists(select 1 from public.disputes d where d.id=dispute_id and (d.user_id=auth.uid() or public.has_support_permission('disputes.manage'))));

create or replace function public.record_shopco_return_status()
returns trigger language plpgsql security definer set search_path=public as $body$
begin
  if tg_op='INSERT' then
    insert into public.return_status_history(return_id,from_status,to_status,note,changed_by)
    values(new.id,null,new.status,'Return request submitted',auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.return_status_history(return_id,from_status,to_status,note,changed_by)
    values(new.id,old.status,new.status,
      coalesce(nullif(new.admin_note,''),nullif(new.resolution_explanation,'')),auth.uid());
  end if;
  return new;
end $body$;
drop trigger if exists record_shopco_return_status on public.returns;
create trigger record_shopco_return_status after insert or update of status on public.returns
for each row execute function public.record_shopco_return_status();

create or replace function public.record_shopco_dispute_status()
returns trigger language plpgsql security definer set search_path=public as $body$
begin
  if tg_op='INSERT' then
    insert into public.dispute_status_history(dispute_id,from_status,to_status,note,changed_by)
    values(new.id,null,new.status,'Dispute opened',auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.dispute_status_history(dispute_id,from_status,to_status,note,changed_by)
    values(new.id,old.status,new.status,coalesce(nullif(new.resolution_explanation,''),nullif(new.resolution,''),nullif(new.reopened_reason,'')),auth.uid());
  end if;
  return new;
end $body$;
drop trigger if exists record_shopco_dispute_status on public.disputes;
create trigger record_shopco_dispute_status after insert or update of status on public.disputes
for each row execute function public.record_shopco_dispute_status();

-- Replace the old owner triggers with validation for the complete request payload.
create or replace function public.validate_customer_return_ownership()
returns trigger language plpgsql set search_path=public as $$
declare order_owner uuid; item_qty integer; delivered_at_value timestamptz; policy jsonb; product_value uuid; product_policy text;
begin
  if auth.uid() is null or new.user_id<>auth.uid() then raise exception 'You can only submit a return for your own account.' using errcode='42501'; end if;
  select o.user_id, coalesce((select max(s.delivered_at) from public.shipments s where s.order_id=o.id),o.updated_at),
         oi.quantity,oi.product_id,p.return_policy
    into order_owner,delivered_at_value,item_qty,product_value,product_policy
  from public.orders o join public.order_items oi on oi.id=new.order_item_id
  left join public.products p on p.id=oi.product_id
  where o.id=new.order_id and oi.order_id=o.id and o.user_id=auth.uid()
    and o.status::text in ('delivered','return_requested','returned','refund_processing','refunded')
  for update of oi;
  if order_owner is null then raise exception 'Returns can only be requested for items in your delivered order.'; end if;
  if new.quantity<1 or new.quantity>item_qty then raise exception 'Return quantity exceeds the purchased quantity.'; end if;
  select setting_value into policy from public.store_settings where setting_key='return_policy';
  if coalesce((policy->>'enabled')::boolean,true)=false then raise exception 'Returns are temporarily disabled.'; end if;
  if now()>delivered_at_value + make_interval(days=>coalesce((policy->>'return_window_days')::integer,14)) then raise exception 'The return window for this order has expired.'; end if;
  if coalesce(policy->'non_returnable_product_ids','[]'::jsonb) ? product_value::text
    or lower(coalesce(product_policy,'')) like '%non-refundable%'
    or lower(coalesce(product_policy,'')) like '%not eligible for return%'
    or lower(coalesce(product_policy,'')) like '%final sale%'
    or lower(coalesce(product_policy,'')) like '%no returns%' then
    raise exception 'This product is not eligible for return.';
  end if;
  if jsonb_array_length(coalesce(policy->'eligible_product_ids','[]'::jsonb))>0 and (product_value is null or not (policy->'eligible_product_ids' ? product_value::text)) then raise exception 'This product is not included in the return policy.'; end if;
  if coalesce((policy->>'opened_or_used_eligible')::boolean,false)=false and coalesce(new.item_condition,'') in ('opened','used') then raise exception 'Opened or used products are not eligible for return.'; end if;
  if (select coalesce(sum(r.quantity),0) from public.returns r where r.order_item_id=new.order_item_id and r.status not in ('rejected','cancelled')) + new.quantity > item_qty then
    raise exception 'The requested quantity has already been returned or is part of another active return.';
  end if;
  new.delivery_date:=delivered_at_value;
  return new;
end $$;
drop trigger if exists validate_customer_return_owner on public.returns;
create trigger validate_customer_return_owner before insert on public.returns
for each row execute function public.validate_customer_return_ownership();

-- Customers submit returns only through the policy-aware RPC.
drop policy if exists "customer creates own return" on public.returns;
drop policy if exists "customer creates own return" on public.returns;
revoke insert on public.returns from authenticated;

create or replace function public.request_shopco_return(
  p_order_id uuid,p_order_item_id uuid,p_quantity integer,p_reason text,p_details text,
  p_item_condition text,p_preferred_resolution text,p_attachment_paths text[] default '{}'
) returns public.returns
language plpgsql security definer set search_path=public as $$
declare result_row public.returns%rowtype; path text; bucket_prefix text;
begin
  if auth.uid() is null then raise exception 'Sign in to request a return.' using errcode='42501'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'Select a return reason.'; end if;
  if p_preferred_resolution not in ('refund','replacement','store_credit','other') then raise exception 'Select a valid preferred resolution.'; end if;
  if p_item_condition not in ('unopened','opened','used','damaged') then raise exception 'Select a valid item condition.'; end if;
  if cardinality(coalesce(p_attachment_paths,'{}'))>5 then raise exception 'You can attach up to five files.'; end if;
  foreach path in array coalesce(p_attachment_paths,'{}') loop
    if split_part(path,'/',1)<>auth.uid()::text then raise exception 'Evidence must belong to your account.'; end if;
    if not (lower(path) like '%.jpg' or lower(path) like '%.jpeg' or lower(path) like '%.png' or lower(path) like '%.webp' or lower(path) like '%.pdf') then raise exception 'Unsupported evidence file.'; end if;
  end loop;
  insert into public.returns(order_id,user_id,order_item_id,quantity,reason,details,item_condition,preferred_resolution,attachment_paths)
  values(p_order_id,auth.uid(),p_order_item_id,p_quantity,trim(p_reason),nullif(trim(p_details),''),p_item_condition,p_preferred_resolution,coalesce(p_attachment_paths,'{}'))
  returning * into result_row;
  return result_row;
end $$;
revoke all on function public.request_shopco_return(uuid,uuid,integer,text,text,text,text,text[]) from public,anon;
grant execute on function public.request_shopco_return(uuid,uuid,integer,text,text,text,text,text[]) to authenticated;

-- Full dispute eligibility, duplicate active issue protection and immutable history.
create or replace function public.validate_customer_dispute_ownership()
returns trigger language plpgsql set search_path=public as $$
declare owner_id uuid; placed_at timestamptz; delivered_at_value timestamptz; policy jsonb; order_status text;
begin
  if auth.uid() is null or new.user_id<>auth.uid() then raise exception 'You can only open a dispute for your own order.' using errcode='42501'; end if;
  select o.user_id,o.created_at,o.status::text
  into owner_id,placed_at,order_status from public.orders o
  where o.id=new.order_id and o.user_id=auth.uid() for update;
  if owner_id is null then raise exception 'The selected order does not belong to your account.'; end if;
  if order_status in ('pending_payment','cancelled') then raise exception 'Disputes can only be opened for an active or completed paid order.'; end if;
  select max(s.delivered_at) into delivered_at_value from public.shipments s where s.order_id=new.order_id;
  if delivered_at_value is null and order_status='delivered' then
    select updated_at into delivered_at_value from public.orders where id=new.order_id;
  end if;
  if new.order_item_id is not null and not exists(select 1 from public.order_items oi where oi.id=new.order_item_id and oi.order_id=new.order_id) then raise exception 'The selected product does not belong to this order.'; end if;
  select setting_value into policy from public.store_settings where setting_key='dispute_policy';
  if coalesce((policy->>'enabled')::boolean,true)=false then raise exception 'Dispute submissions are temporarily disabled.'; end if;
  if delivered_at_value is not null then
    if now()>delivered_at_value + make_interval(days=>coalesce((policy->>'submission_window_days')::integer,30)) then raise exception 'The dispute submission deadline has passed.'; end if;
  elsif now()>placed_at + make_interval(days=>coalesce((policy->>'non_delivery_deadline_days')::integer,45)) then
    raise exception 'The dispute submission deadline for this undelivered order has passed.';
  end if;
  if exists(select 1 from public.disputes d where d.order_id=new.order_id and d.category=new.category
    and d.order_item_id is not distinct from new.order_item_id
    and d.status not in ('resolved','rejected','closed')) then
    raise exception 'An active dispute already exists for this order issue.';
  end if;
  return new;
end $$;
drop trigger if exists validate_customer_dispute_owner on public.disputes;
create trigger validate_customer_dispute_owner before insert on public.disputes
for each row execute function public.validate_customer_dispute_ownership();

drop policy if exists "customer creates own dispute" on public.disputes;
revoke insert on public.disputes from authenticated;

create or replace function public.request_shopco_dispute(
  p_order_id uuid,p_order_item_id uuid,p_category text,p_description text,
  p_requested_resolution text,p_evidence_paths text[] default '{}'
) returns public.disputes
language plpgsql security definer set search_path=public as $$
declare result_row public.disputes%rowtype; path text;
begin
  if auth.uid() is null then raise exception 'Sign in to open a dispute.' using errcode='42501'; end if;
  if p_category not in ('wrong_product','damaged','defective','missing_item','not_as_described','not_delivered','refund_delayed','other') then raise exception 'Choose a valid dispute category.'; end if;
  if p_requested_resolution not in ('full_refund','partial_refund','replacement','return_and_refund','other') then raise exception 'Choose a valid requested resolution.'; end if;
  if length(trim(coalesce(p_description,'')))<10 then raise exception 'Describe the issue in at least 10 characters.'; end if;
  if cardinality(coalesce(p_evidence_paths,'{}'))>5 then raise exception 'You can attach up to five files.'; end if;
  foreach path in array coalesce(p_evidence_paths,'{}') loop
    if split_part(path,'/',1)<>auth.uid()::text then raise exception 'Evidence must belong to your account.'; end if;
    if not (lower(path) like '%.jpg' or lower(path) like '%.jpeg' or lower(path) like '%.png' or lower(path) like '%.webp' or lower(path) like '%.pdf') then raise exception 'Unsupported evidence file.'; end if;
  end loop;
  insert into public.disputes(order_id,user_id,order_item_id,category,subject,description,requested_resolution,evidence_paths)
  values(p_order_id,auth.uid(),p_order_item_id,p_category,initcap(replace(p_category,'_',' ')),trim(p_description),p_requested_resolution,coalesce(p_evidence_paths,'{}'))
  returning * into result_row;
  return result_row;
end $$;
revoke all on function public.request_shopco_dispute(uuid,uuid,text,text,text,text[]) from public,anon;
grant execute on function public.request_shopco_dispute(uuid,uuid,text,text,text,text[]) to authenticated;

-- Communication threads: customers and support may reply only to their own case.
drop policy if exists "support staff send dispute messages" on public.dispute_messages;
drop policy if exists "customers create own dispute messages" on public.dispute_messages;
create policy "case owners and support send dispute messages" on public.dispute_messages for insert to authenticated
with check(sender_id=auth.uid() and exists(
  select 1 from public.disputes d where d.id=dispute_id
    and (d.user_id=auth.uid() or public.has_support_permission('disputes.manage'))
));
drop policy if exists "customers read own dispute messages" on public.dispute_messages;
drop policy if exists "customers read own dispute messages" on public.dispute_messages;
drop policy if exists "support staff view dispute messages" on public.dispute_messages;
create policy "case owners and support read dispute messages" on public.dispute_messages for select to authenticated
using(exists(select 1 from public.disputes d where d.id=dispute_id
  and (d.user_id=auth.uid() or public.has_support_permission('disputes.manage'))));

-- Message attachment paths are stored as private bucket object paths and must be owner-prefixed.
create or replace function public.validate_shopco_dispute_message_attachments()
returns trigger language plpgsql security definer set search_path=public as $$
declare path text; case_owner uuid;
begin
  select user_id into case_owner from public.disputes where id=new.dispute_id;
  if case_owner is null then raise exception 'Dispute not found.'; end if;
  if new.sender_id<>auth.uid() then raise exception 'Message sender must match the signed-in account.'; end if;
  if cardinality(coalesce(new.attachment_urls,'{}'))>5 then raise exception 'You can attach up to five files per message.'; end if;
  foreach path in array coalesce(new.attachment_urls,'{}') loop
    if split_part(path,'/',1)<>case_owner::text and split_part(path,'/',1)<>auth.uid()::text then raise exception 'Message evidence does not belong to this case participant.'; end if;
    if not (lower(path) like '%.jpg' or lower(path) like '%.jpeg' or lower(path) like '%.png' or lower(path) like '%.webp' or lower(path) like '%.pdf') then raise exception 'Unsupported evidence file.'; end if;
  end loop;
  return new;
end $$;
drop trigger if exists validate_shopco_dispute_message_attachments on public.dispute_messages;
create trigger validate_shopco_dispute_message_attachments before insert on public.dispute_messages
for each row execute function public.validate_shopco_dispute_message_attachments();

create or replace function public.admin_update_shopco_dispute(
  p_dispute_id uuid,p_status text,p_resolution_type text default null,
  p_explanation text default null,p_financial_impact numeric default 0
) returns public.disputes
language plpgsql security definer set search_path=public as $$
declare result_row public.disputes%rowtype; current_status text; current_resolution_type text; allowed boolean := false;
begin
  if not (public.admin_has_permission('disputes.manage') or public.has_support_permission('dispute.status.update')) then raise exception 'Dispute status permission required.' using errcode='42501'; end if;
  if p_status='open' then raise exception 'Use the authorized reopen action and provide a reason.'; end if;
  select status,resolution_type into current_status,current_resolution_type from public.disputes where id=p_dispute_id for update;
  if current_status is null then raise exception 'Dispute not found.'; end if;
  allowed := case current_status
    when 'open' then p_status in ('under_review','awaiting_customer_response','awaiting_internal_investigation','escalated','rejected','closed')
    when 'under_review' then p_status in ('awaiting_customer_response','awaiting_internal_investigation','resolution_proposed','escalated','resolved','rejected','closed')
    when 'awaiting_customer_response' then p_status in ('under_review','awaiting_internal_investigation','escalated','closed')
    when 'awaiting_internal_investigation' then p_status in ('under_review','resolution_proposed','escalated','resolved','rejected','closed')
    when 'resolution_proposed' then p_status in ('resolved','under_review','awaiting_customer_response','rejected','escalated')
    when 'escalated' then p_status in ('under_review','awaiting_internal_investigation','resolution_proposed','resolved','rejected','closed')
    else false end;
  if not allowed then raise exception 'Invalid dispute status transition: % to %.',current_status,p_status; end if;
  if p_resolution_type is not null and p_resolution_type not in ('full_refund','partial_refund','replacement','return_and_refund','reject','other') then raise exception 'Invalid resolution type.'; end if;
  if p_status in ('resolution_proposed','resolved','rejected') and coalesce(nullif(trim(p_resolution_type),''),nullif(current_resolution_type,'')) is null then
    raise exception 'Choose a resolution type before completing or rejecting the dispute.';
  end if;
  if p_financial_impact<0 then raise exception 'Financial impact cannot be negative.'; end if;
  if p_status in ('resolution_proposed','resolved','rejected') and length(trim(coalesce(p_explanation,'')))<3 then raise exception 'Provide an explanation for the dispute decision.'; end if;
  update public.disputes set status=p_status,
    resolution_type=coalesce(nullif(trim(p_resolution_type),''),resolution_type),
    resolution_explanation=coalesce(nullif(trim(p_explanation),''),resolution_explanation),
    resolution=coalesce(nullif(trim(p_explanation),''),resolution),
    reviewed_by=case when p_status in ('under_review','awaiting_customer_response','awaiting_internal_investigation','resolution_proposed','escalated') then auth.uid() else reviewed_by end,
    financial_impact=coalesce(p_financial_impact,financial_impact),
    resolved_by=case when p_status in ('resolved','rejected','closed') then auth.uid() else resolved_by end,
    resolved_at=case when p_status in ('resolved','rejected','closed') then now() else resolved_at end
  where id=p_dispute_id returning * into result_row;
  if result_row.id is null then raise exception 'Dispute not found.'; end if;
  insert into public.notifications(user_id,title,message)
  values(result_row.user_id,'Dispute updated','Your dispute status is now '||replace(p_status,'_',' ')||'.');
  return result_row;
end $$;
revoke all on function public.admin_update_shopco_dispute(uuid,text,text,text,numeric) from public,anon;
grant execute on function public.admin_update_shopco_dispute(uuid,text,text,text,numeric) to authenticated;

create or replace function public.admin_reopen_shopco_dispute(p_dispute_id uuid,p_reason text)
returns public.disputes language plpgsql security definer set search_path=public as $$
declare result_row public.disputes%rowtype;
begin
  if not public.admin_has_permission('disputes.manage') then raise exception 'Only an administrator can reopen a dispute.'; end if;
  if length(trim(coalesce(p_reason,'')))<8 then raise exception 'Provide a reason for reopening the dispute.'; end if;
  update public.disputes set status='open',reopened_at=now(),reopened_reason=trim(p_reason),
    resolved_at=null,resolved_by=null where id=p_dispute_id and status in ('resolved','rejected','closed')
  returning * into result_row;
  if result_row.id is null then raise exception 'Only a closed or resolved dispute can be reopened.'; end if;
  insert into public.notifications(user_id,title,message)
  values(result_row.user_id,'Dispute reopened','An administrator reopened your dispute. Reason: '||trim(p_reason));
  return result_row;
end $$;
revoke all on function public.admin_reopen_shopco_dispute(uuid,text) from public,anon;
grant execute on function public.admin_reopen_shopco_dispute(uuid,text) to authenticated;

-- Staff-only notes are deliberately separate from customer-visible messages.
create or replace function public.add_shopco_dispute_internal_note(p_dispute_id uuid,p_note text)
returns public.dispute_internal_notes language plpgsql security definer set search_path=public as $$
declare result_row public.dispute_internal_notes%rowtype;
begin
  if not public.has_support_permission('disputes.manage') then raise exception 'Investigation permission required.'; end if;
  insert into public.dispute_internal_notes(dispute_id,author_id,note)
  values(p_dispute_id,auth.uid(),trim(p_note)) returning * into result_row;
  return result_row;
end $$;
revoke all on function public.add_shopco_dispute_internal_note(uuid,text) from public,anon;
grant execute on function public.add_shopco_dispute_internal_note(uuid,text) to authenticated;

-- Refund safeguards: one payment row is locked while available refundable value is checked.
alter table public.refunds drop constraint if exists refunds_status_check;
alter table public.refunds add constraint refunds_status_check check(status in ('requested','pending','processing','needs_attention','succeeded','failed','cancelled'));
alter table public.refunds
  add column if not exists refund_type text not null default 'order' check(refund_type in ('order','partial','product','return','dispute','cancellation','manual')),
  add column if not exists order_item_id uuid references public.order_items(id) on delete set null,
  add column if not exists dispute_id uuid references public.disputes(id) on delete set null,
  add column if not exists resolution_type text,
  add column if not exists manual_method text,
  add column if not exists manual_reference text,
  add column if not exists manual_notes text,
  add column if not exists idempotency_key uuid not null default gen_random_uuid(),
  add column if not exists provider_response jsonb;
create unique index if not exists refunds_idempotency_key_unique on public.refunds(idempotency_key);

create or replace function public.admin_create_shopco_refund(
  p_order_id uuid,p_amount numeric,p_reason text,p_refund_type text default 'order',
  p_return_id uuid default null,p_resolution_type text default null,
  p_dispute_id uuid default null,p_order_item_id uuid default null
) returns public.refunds language plpgsql security definer set search_path=public as $$
declare
  payment_row public.payments%rowtype;
  result_row public.refunds%rowtype;
  committed numeric;
  item_amount numeric;
  item_refunded numeric;
  linked_item uuid;
  return_qty integer;
  linked_dispute_status text;
  existing_dispute_refund uuid;
begin
  if not public.admin_has_permission('refunds.manage') then raise exception 'Refund-management permission required.' using errcode='42501'; end if;
  if p_amount is null or p_amount<=0 or p_refund_type not in ('order','partial','product','return','dispute','cancellation','manual') then
    raise exception 'Invalid refund amount or type.';
  end if;
  select * into payment_row from public.payments
  where order_id=p_order_id and status in ('success','partially_refunded')
  order by paid_at desc nulls last limit 1 for update;
  if payment_row.id is null then raise exception 'A successful payment is required before a refund can be created.'; end if;

  if p_return_id is not null then
    select r.order_item_id,r.quantity into linked_item,return_qty
    from public.returns r where r.id=p_return_id and r.order_id=p_order_id
      and r.status in ('approved','item_received','refund_processing','completed')
    for update;
    if linked_item is null then raise exception 'The linked return must belong to this order and be approved.'; end if;
    if exists(select 1 from public.refunds where return_id=p_return_id and status<>'cancelled') then raise exception 'A refund request already exists for this return. Retry or review the existing refund instead.'; end if;
    if p_order_item_id is not null and p_order_item_id<>linked_item then raise exception 'The selected product does not match the linked return.'; end if;
    p_order_item_id:=linked_item;
  elsif p_refund_type='return' then
    raise exception 'Select the approved return this refund relates to.';
  end if;

  if p_dispute_id is not null then
    select status,refund_id into linked_dispute_status,existing_dispute_refund
    from public.disputes where id=p_dispute_id and order_id=p_order_id for update;
    if linked_dispute_status is null then raise exception 'The linked dispute does not belong to this order.'; end if;
    if linked_dispute_status<>'resolved' then
      raise exception 'The linked dispute must be resolved before a dispute refund can be created.';
    end if;
    if existing_dispute_refund is not null or exists(select 1 from public.refunds where dispute_id=p_dispute_id and status<>'cancelled') then
      raise exception 'A refund request already exists for this dispute. Review or retry the existing refund instead.';
    end if;
  elsif p_refund_type='dispute' then
    raise exception 'Select the dispute this refund relates to.';
  end if;

  if p_order_item_id is not null then
    select oi.unit_price*oi.quantity into item_amount
    from public.order_items oi where oi.id=p_order_item_id and oi.order_id=p_order_id;
    if item_amount is null then raise exception 'The selected product does not belong to this order.'; end if;
  elsif p_refund_type='product' then
    raise exception 'Select the purchased product this refund relates to.';
  end if;

  if p_refund_type='return' then
    select oi.unit_price*return_qty into item_amount
    from public.order_items oi where oi.id=p_order_item_id and oi.order_id=p_order_id;
  end if;
  if p_refund_type in ('product','return') then
    select coalesce(sum(amount),0) into item_refunded
    from public.refunds where order_item_id=p_order_item_id and status in ('pending','processing','needs_attention','succeeded');
    if item_refunded+p_amount>item_amount then raise exception 'Refund exceeds the refundable value of this product or return.'; end if;
  end if;

  select coalesce(sum(amount),0) into committed from public.refunds
  where payment_id=payment_row.id and status in ('pending','processing','needs_attention','succeeded');
  if committed+p_amount>payment_row.amount then raise exception 'Refund exceeds the remaining paid amount.'; end if;
  if p_refund_type='order' and p_amount<>payment_row.amount-committed then
    raise exception 'A full order refund must equal the remaining refundable payment amount.';
  end if;
  if p_refund_type='partial' and p_amount>=payment_row.amount-committed then
    raise exception 'Choose a full order refund for the entire remaining paid amount.';
  end if;

  insert into public.refunds(order_id,payment_id,return_id,dispute_id,order_item_id,amount,reason,refund_type,resolution_type)
  values(p_order_id,payment_row.id,p_return_id,p_dispute_id,p_order_item_id,p_amount,trim(p_reason),p_refund_type,p_resolution_type)
  returning * into result_row;
  if p_dispute_id is not null then
    update public.disputes set refund_id=result_row.id where id=p_dispute_id;
  end if;
  if p_return_id is not null then
    update public.returns set status='refund_processing'
    where id=p_return_id and status in ('approved','item_received');
  end if;
  return result_row;
end $$;
revoke all on function public.admin_create_shopco_refund(uuid,numeric,text,text,uuid,text,uuid,uuid) from public,anon;
grant execute on function public.admin_create_shopco_refund(uuid,numeric,text,text,uuid,text,uuid,uuid) to authenticated;

create or replace function public.admin_prepare_shopco_refund(p_refund_id uuid)
returns public.refunds language plpgsql security definer set search_path=public as $$
declare refund_row public.refunds%rowtype; payment_row public.payments%rowtype; committed numeric;
begin
  if not public.admin_has_permission('refunds.manage') then raise exception 'Refund-management permission required.' using errcode='42501'; end if;
  select * into refund_row from public.refunds where id=p_refund_id for update;
  if refund_row.id is null then raise exception 'Refund request not found.'; end if;
  if refund_row.status not in ('requested','failed') then raise exception 'This refund is already being processed or has completed.'; end if;
  select * into payment_row from public.payments where id=refund_row.payment_id for update;
  if payment_row.id is null or payment_row.status not in ('success','partially_refunded') then raise exception 'A successful payment is required.'; end if;
  select coalesce(sum(amount),0) into committed from public.refunds
  where payment_id=refund_row.payment_id and status in ('pending','processing','needs_attention','succeeded') and id<>refund_row.id;
  if committed+refund_row.amount>payment_row.amount then raise exception 'Refund exceeds the remaining paid amount.'; end if;
  update public.refunds set status='processing',processed_by=auth.uid() where id=refund_row.id returning * into refund_row;
  return refund_row;
end $$;
revoke all on function public.admin_prepare_shopco_refund(uuid) from public,anon;
grant execute on function public.admin_prepare_shopco_refund(uuid) to authenticated;

create or replace function public.admin_record_manual_shopco_refund(
  p_refund_id uuid,p_method text,p_reference text,p_notes text
) returns public.refunds language plpgsql security definer set search_path=public as $$
declare refund_row public.refunds%rowtype; payment_row public.payments%rowtype; committed numeric; completed_total numeric;
begin
  if not public.admin_has_permission('refunds.manage') then raise exception 'Refund-management permission required.'; end if;
  if length(trim(coalesce(p_method,'')))<2 or length(trim(coalesce(p_reference,'')))<3 then raise exception 'Record the manual refund method and transaction reference.'; end if;
  select * into refund_row from public.refunds where id=p_refund_id for update;
  if refund_row.id is null or refund_row.status not in ('requested','failed','needs_attention') then raise exception 'This refund cannot be manually completed.'; end if;
  select * into payment_row from public.payments where id=refund_row.payment_id for update;
  select coalesce(sum(amount),0) into committed from public.refunds where payment_id=refund_row.payment_id and status in ('pending','processing','needs_attention','succeeded') and id<>refund_row.id;
  if committed+refund_row.amount>payment_row.amount then raise exception 'Refund exceeds the remaining paid amount.'; end if;
  update public.refunds set status='succeeded',provider='manual',provider_reference=trim(p_reference),manual_method=trim(p_method),
    manual_reference=trim(p_reference),manual_notes=nullif(trim(p_notes),''),processed_by=auth.uid(),processed_at=now()
  where id=refund_row.id returning * into refund_row;
  select coalesce(sum(amount),0) into completed_total from public.refunds
  where payment_id=payment_row.id and status='succeeded';
  update public.payments set status=case when completed_total>=payment_row.amount then 'refunded'::public.payment_status else 'partially_refunded'::public.payment_status end
  where id=payment_row.id;
  if completed_total >= payment_row.amount then
    update public.orders set status='refunded',updated_at=now() where id=refund_row.order_id and status::text not in ('cancelled','refunded');
  elsif refund_row.order_id is not null then
    update public.orders set status='refund_processing',updated_at=now() where id=refund_row.order_id and status::text not in ('cancelled','refunded','refund_processing');
  end if;
  insert into public.notifications(user_id,title,message)
  select user_id,'Refund recorded','A manual refund of '||refund_row.amount::text||' NGN has been recorded for order '||order_number||'.'
  from public.orders where id=refund_row.order_id;
  return refund_row;
end $$;
revoke all on function public.admin_record_manual_shopco_refund(uuid,text,text,text) from public,anon;
grant execute on function public.admin_record_manual_shopco_refund(uuid,text,text,text) to authenticated;

-- Existing dispute resolution never triggers a refund. A separate refund request
-- must be explicitly created and approved through the Refunds module.
-- Keep the legacy RPC safe for older clients, but route it through the new lifecycle.
create or replace function public.admin_resolve_shopco_dispute(p_dispute_id uuid,p_status text,p_resolution text)
returns public.disputes language plpgsql security definer set search_path=public as $$
begin
  return public.admin_update_shopco_dispute(p_dispute_id,p_status,null,p_resolution,0);
end $$;
revoke all on function public.admin_resolve_shopco_dispute(uuid,text,text) from public,anon;
grant execute on function public.admin_resolve_shopco_dispute(uuid,text,text) to authenticated;



drop policy if exists "support reads dispute message attachments" on storage.objects;
create policy "support reads dispute message attachments" on storage.objects for select to authenticated
using (
  bucket_id='customer-evidence'
  and public.has_support_permission('disputes.manage')
  and exists (
    select 1 from public.dispute_messages m
    join public.disputes d on d.id=m.dispute_id
    where d.user_id::text=(storage.foldername(name))[1]
      and name=any(m.attachment_urls)
  )
);


drop policy if exists "customers read dispute message attachments" on storage.objects;
create policy "customers read dispute message attachments" on storage.objects for select to authenticated
using (
  bucket_id='customer-evidence'
  and exists (
    select 1 from public.dispute_messages m
    join public.disputes d on d.id=m.dispute_id
    where d.user_id=auth.uid() and name=any(m.attachment_urls)
  )
);

-- Controlled return status changes, explanations and staff attribution.
create or replace function public.update_shopco_return_status(
  p_return_id uuid,p_status text,p_note text default null,p_tracking_number text default null,p_carrier text default null
) returns public.returns language plpgsql security definer set search_path=public as $body$
declare result_row public.returns%rowtype; current_status text; allowed boolean := false;
begin
  if not (public.admin_has_permission('returns.manage') or public.has_support_permission('returns.manage')) then
    raise exception 'Return-management permission required.' using errcode='42501';
  end if;
  if p_status not in ('requested','under_review','approved','rejected','awaiting_return_shipment','return_in_transit','item_received','refund_processing','completed','cancelled') then
    raise exception 'Invalid return status.';
  end if;
  select status into current_status from public.returns where id=p_return_id for update;
  if current_status is null then raise exception 'Return request not found.'; end if;
  allowed := case current_status
    when 'requested' then p_status in ('under_review','approved','rejected','cancelled')
    when 'under_review' then p_status in ('approved','rejected','cancelled')
    when 'approved' then p_status in ('awaiting_return_shipment','item_received','cancelled')
    when 'awaiting_return_shipment' then p_status in ('return_in_transit','item_received','cancelled')
    when 'return_in_transit' then p_status in ('item_received','cancelled')
    when 'item_received' then p_status in ('refund_processing','completed')
    when 'refund_processing' then p_status in ('completed')
    else false end;
  if not allowed then raise exception 'Invalid return status transition: % to %.',current_status,p_status; end if;
  if p_status in ('rejected','approved') and length(trim(coalesce(p_note,'')))<3 then
    raise exception 'Provide an explanation for the return decision.';
  end if;
  update public.returns set status=p_status,
    admin_note=coalesce(nullif(trim(p_note),''),admin_note),
    resolution_explanation=case when p_status in ('approved','rejected') then nullif(trim(p_note),'') else resolution_explanation end,
    reviewed_by=case when p_status in ('under_review','approved','rejected') then auth.uid() else reviewed_by end,
    reviewed_at=case when p_status in ('under_review','approved','rejected') then now() else reviewed_at end,
    return_tracking_number=coalesce(nullif(trim(p_tracking_number),''),return_tracking_number),
    return_carrier=coalesce(nullif(trim(p_carrier),''),return_carrier),
    return_received_at=case when p_status='item_received' then now() else return_received_at end,
    completed_at=case when p_status='completed' then now() else completed_at end
  where id=p_return_id returning * into result_row;
  if result_row.id is null then raise exception 'Return request not found.'; end if;
  insert into public.notifications(user_id,title,message)
  values(result_row.user_id,'Return request updated','Your return request is now '||replace(p_status,'_',' ')||'.');
  return result_row;
end $body$;
revoke all on function public.update_shopco_return_status(uuid,text,text,text,text) from public,anon;
grant execute on function public.update_shopco_return_status(uuid,text,text,text,text) to authenticated;



drop policy if exists "case managers read linked payments" on public.payments;
create policy "case managers read linked payments" on public.payments for select to authenticated
using (
  public.admin_has_permission('refunds.manage')
  or public.admin_has_permission('disputes.manage')
  or public.has_support_permission('disputes.manage')
);

drop policy if exists "case managers read linked shipments" on public.shipments;
create policy "case managers read linked shipments" on public.shipments for select to authenticated
using (
  public.admin_has_permission('returns.manage')
  or public.admin_has_permission('disputes.manage')
  or public.has_support_permission('returns.manage')
  or public.has_support_permission('disputes.manage')
);

drop policy if exists "case managers read linked order items" on public.order_items;
create policy "case managers read linked order items" on public.order_items for select to authenticated
using (
  public.admin_has_permission('returns.manage')
  or public.admin_has_permission('disputes.manage')
  or public.admin_has_permission('refunds.manage')
  or public.has_support_permission('returns.manage')
  or public.has_support_permission('disputes.manage')
);

-- Refund operators can inspect only the order, return and dispute records needed
-- to verify the linked financial case; this does not grant case-management writes.
drop policy if exists "refund managers read linked order items" on public.order_items;
create policy "refund managers read linked order items" on public.order_items for select to authenticated
using(public.admin_has_permission('refunds.manage'));
drop policy if exists "refund managers read linked returns" on public.returns;
create policy "refund managers read linked returns" on public.returns for select to authenticated
using(public.admin_has_permission('refunds.manage'));
drop policy if exists "refund managers read linked disputes" on public.disputes;
create policy "refund managers read linked disputes" on public.disputes for select to authenticated
using(public.admin_has_permission('refunds.manage'));



create or replace function public.validate_shopco_evidence_request_attachments()
returns trigger language plpgsql security definer set search_path=public as $body$
declare path text;
begin
  if old.status='pending' and new.status='fulfilled' then
    if auth.uid() is null or new.customer_id<>auth.uid() then raise exception 'Evidence must be submitted by the case owner.' using errcode='42501'; end if;
    if cardinality(coalesce(new.attachment_paths,'{}'))<1 or cardinality(new.attachment_paths)>5 then raise exception 'Attach between one and five evidence files.'; end if;
    foreach path in array new.attachment_paths loop
      if split_part(path,'/',1)<>new.customer_id::text then raise exception 'Evidence must belong to your account.'; end if;
      if not (lower(path) like '%.jpg' or lower(path) like '%.jpeg' or lower(path) like '%.png' or lower(path) like '%.webp' or lower(path) like '%.pdf') then raise exception 'Unsupported evidence file.'; end if;
    end loop;
  end if;
  return new;
end $body$;
drop trigger if exists validate_shopco_evidence_request_attachments on public.support_evidence_requests;
create trigger validate_shopco_evidence_request_attachments before update of status on public.support_evidence_requests
for each row execute function public.validate_shopco_evidence_request_attachments();

-- Evidence requests notify the customer and move an active dispute into the response queue.
create or replace function public.support_request_evidence(
  p_case_type text,p_case_id uuid,p_request_note text
) returns public.support_evidence_requests
language plpgsql security definer set search_path=public as $body$
declare case_customer uuid; case_order uuid; current_case_status text; result_row public.support_evidence_requests%rowtype;
begin
  if not public.has_support_permission('evidence.request') then raise exception 'Evidence-request permission required.'; end if;
  if length(trim(coalesce(p_request_note,'')))<3 then raise exception 'Explain what evidence is required.'; end if;
  if p_case_type='return' then
    if not public.has_support_permission('returns.manage') then raise exception 'Return permission required.'; end if;
    select user_id,order_id into case_customer,case_order from public.returns where id=p_case_id;
  elsif p_case_type='dispute' then
    if not public.has_support_permission('disputes.manage') then raise exception 'Dispute permission required.'; end if;
    select user_id,order_id,status into case_customer,case_order,current_case_status from public.disputes where id=p_case_id for update;
    if current_case_status in ('resolved','rejected','closed') then raise exception 'Closed disputes cannot request more evidence.'; end if;
    if current_case_status in ('open','under_review','awaiting_internal_investigation','resolution_proposed') then
      update public.disputes set status='awaiting_customer_response' where id=p_case_id;
    end if;
  else
    raise exception 'Invalid support case type.';
  end if;
  if case_customer is null then raise exception 'Support case not found.'; end if;
  insert into public.support_evidence_requests(case_type,case_id,customer_id,requested_by,request_note)
  values(p_case_type,p_case_id,case_customer,auth.uid(),trim(p_request_note))
  returning * into result_row;
  insert into public.notifications(user_id,title,message)
  values(case_customer,'Additional evidence requested','SHOP.CO support requested more information: '||trim(p_request_note));
  return result_row;
end $body$;
revoke all on function public.support_request_evidence(text,uuid,text) from public,anon;
grant execute on function public.support_request_evidence(text,uuid,text) to authenticated;

create or replace function public.resume_shopco_case_after_evidence()
returns trigger language plpgsql security definer set search_path=public as $body$
begin
  if old.status='pending' and new.status='fulfilled' then
    if new.case_type='dispute' then
      update public.disputes set status='under_review'
      where id=new.case_id and user_id=new.customer_id and status='awaiting_customer_response';
    end if;
    insert into public.notifications(user_id,title,message)
    values(new.customer_id,'Evidence submitted','Your additional evidence has been attached to the support case.');
  end if;
  return new;
end $body$;
drop trigger if exists resume_shopco_case_after_evidence on public.support_evidence_requests;
create trigger resume_shopco_case_after_evidence after update of status on public.support_evidence_requests
for each row execute function public.resume_shopco_case_after_evidence();

drop trigger if exists audit_support_evidence_requests on public.support_evidence_requests;
create trigger audit_support_evidence_requests after insert or update or delete on public.support_evidence_requests
for each row execute function public.write_audit_log();


create or replace function public.complete_shopco_return_after_refund()
returns trigger language plpgsql security definer set search_path=public as $body$
begin
  if new.status='succeeded' and old.status is distinct from new.status and new.return_id is not null then
    update public.returns set status='completed',completed_at=now()
    where id=new.return_id and status='refund_processing';
  end if;
  return new;
end $body$;
drop trigger if exists complete_shopco_return_after_refund on public.refunds;
create trigger complete_shopco_return_after_refund after update of status on public.refunds
for each row execute function public.complete_shopco_return_after_refund();


create or replace function public.admin_update_shopco_return_policy(p_policy jsonb)
returns jsonb language plpgsql security definer set search_path=public as $body$
declare result jsonb;
begin
  if not (public.admin_has_permission('returns.manage') or public.admin_has_permission('settings.manage')) then
    raise exception 'Return policy management permission required.' using errcode='42501';
  end if;
  if jsonb_typeof(p_policy)<>'object' then raise exception 'Return policy must be a JSON object.'; end if;
  if coalesce((p_policy->>'return_window_days')::integer,0) not between 1 and 90 then raise exception 'Return window must be between 1 and 90 days.'; end if;
  if coalesce((p_policy->>'refund_processing_days')::integer,0) not between 1 and 30 then raise exception 'Refund timeline must be between 1 and 30 days.'; end if;
  if coalesce(p_policy->>'return_shipping_paid_by','') not in ('customer','store') then raise exception 'Return shipping payer must be customer or store.'; end if;
  if jsonb_typeof(coalesce(p_policy->'eligible_product_ids','[]'::jsonb))<>'array'
    or jsonb_typeof(coalesce(p_policy->'non_returnable_product_ids','[]'::jsonb))<>'array' then
    raise exception 'Eligible and non-refundable product IDs must be JSON arrays.';
  end if;
  update public.store_settings set setting_value=p_policy where setting_key='return_policy';
  if not found then insert into public.store_settings(setting_key,setting_value,description)
    values('return_policy',p_policy,'Customer return eligibility and fulfilment policy'); end if;
  return p_policy;
end $body$;
revoke all on function public.admin_update_shopco_return_policy(jsonb) from public,anon;
grant execute on function public.admin_update_shopco_return_policy(jsonb) to authenticated;

create or replace function public.admin_update_shopco_dispute_policy(p_policy jsonb)
returns jsonb language plpgsql security definer set search_path=public as $body$
declare result jsonb;
begin
  if not (public.admin_has_permission('disputes.manage') or public.admin_has_permission('settings.manage')) then
    raise exception 'Dispute policy management permission required.' using errcode='42501';
  end if;
  if jsonb_typeof(p_policy)<>'object' then raise exception 'Dispute policy must be a JSON object.'; end if;
  if coalesce((p_policy->>'submission_window_days')::integer,0) not between 1 and 180 then raise exception 'Delivered-order dispute window must be between 1 and 180 days.'; end if;
  if coalesce((p_policy->>'non_delivery_deadline_days')::integer,0) not between 1 and 180 then raise exception 'Non-delivery dispute deadline must be between 1 and 180 days.'; end if;
  if coalesce((p_policy->>'refund_processing_days')::integer,0) not between 1 and 30 then raise exception 'Refund processing target must be between 1 and 30 days.'; end if;
  update public.store_settings set setting_value=p_policy where setting_key='dispute_policy';
  if not found then insert into public.store_settings(setting_key,setting_value,description)
    values('dispute_policy',p_policy,'Customer dispute submission policy'); end if;
  return p_policy;
end $body$;
revoke all on function public.admin_update_shopco_dispute_policy(jsonb) from public,anon;
grant execute on function public.admin_update_shopco_dispute_policy(jsonb) to authenticated;


create or replace function public.admin_cancel_shopco_refund(p_refund_id uuid,p_reason text)
returns public.refunds language plpgsql security definer set search_path=public as $body$
declare result_row public.refunds%rowtype;
begin
  if not public.admin_has_permission('refunds.manage') then raise exception 'Refund-management permission required.'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Provide a reason for cancelling the refund request.'; end if;
  update public.refunds set status='cancelled',reason=concat_ws(' | ',nullif(reason,''),'Cancelled: '||trim(p_reason))
  where id=p_refund_id and status in ('requested','failed')
  returning * into result_row;
  if result_row.id is null then raise exception 'Only unprocessed or failed refund requests can be cancelled.'; end if;
  if result_row.return_id is not null then
    update public.returns set status='item_received'
    where id=result_row.return_id and status='refund_processing';
  end if;
  if result_row.dispute_id is not null then
    update public.disputes set refund_id=null where id=result_row.dispute_id and refund_id=result_row.id;
  end if;
  return result_row;
end $body$;
revoke all on function public.admin_cancel_shopco_refund(uuid,text) from public,anon;
grant execute on function public.admin_cancel_shopco_refund(uuid,text) to authenticated;

-- Extend the immutable audit trail to the new case-history and private-note tables.
do $audit$
declare t text;
begin
  foreach t in array array['return_status_history','dispute_status_history','dispute_internal_notes','support_evidence_requests','dispute_messages','returns','disputes','refunds','store_settings'] loop
    execute format('drop trigger if exists audit_%I on public.%I',t,t);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',t,t);
  end loop;
end $audit$;

-- Preserve the legacy support RPC name while applying the full lifecycle.
create or replace function public.support_update_return_status(p_return_id uuid,p_status text,p_note text default null)
returns public.returns language plpgsql security definer set search_path=public as $body$
begin
  if not public.has_support_permission('returns.manage') then raise exception 'Return-management permission required.'; end if;
  return public.update_shopco_return_status(p_return_id,p_status,p_note,null,null);
end $body$;
revoke all on function public.support_update_return_status(uuid,text,text) from public,anon;
grant execute on function public.support_update_return_status(uuid,text,text) to authenticated;

-- A message is a customer-visible update; staff-only investigation notes use a separate table.
create or replace function public.notify_shopco_dispute_message()
returns trigger language plpgsql security definer set search_path=public as $body$
declare customer_id uuid;
begin
  select user_id into customer_id from public.disputes where id=new.dispute_id;
  if new.sender_id<>customer_id then
    insert into public.notifications(user_id,title,message)
    values(customer_id,'New dispute response','Support has replied to your dispute. Sign in to review the message.');
  end if;
  return new;
end $body$;
drop trigger if exists notify_shopco_dispute_message on public.dispute_messages;
create trigger notify_shopco_dispute_message after insert on public.dispute_messages
for each row execute function public.notify_shopco_dispute_message();

-- Lock the order row before duplicate-dispute checks so concurrent submissions serialize.
create or replace function public.request_shopco_dispute(
  p_order_id uuid,p_order_item_id uuid,p_category text,p_description text,
  p_requested_resolution text,p_evidence_paths text[] default '{}'
) returns public.disputes
language plpgsql security definer set search_path=public as $body$
declare result_row public.disputes%rowtype; path text; order_owner uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to open a dispute.' using errcode='42501'; end if;
  select user_id into order_owner from public.orders where id=p_order_id and user_id=auth.uid() for update;
  if order_owner is null then raise exception 'The selected order does not belong to your account.'; end if;
  if p_category not in ('wrong_product','damaged','defective','missing_item','not_as_described','not_delivered','refund_delayed','other') then raise exception 'Choose a valid dispute category.'; end if;
  if p_requested_resolution not in ('full_refund','partial_refund','replacement','return_and_refund','other') then raise exception 'Choose a valid requested resolution.'; end if;
  if length(trim(coalesce(p_description,'')))<10 then raise exception 'Describe the issue in at least 10 characters.'; end if;
  if cardinality(coalesce(p_evidence_paths,'{}'))>5 then raise exception 'You can attach up to five files.'; end if;
  foreach path in array coalesce(p_evidence_paths,'{}') loop
    if split_part(path,'/',1)<>auth.uid()::text then raise exception 'Evidence must belong to your account.'; end if;
    if not (lower(path) like '%.jpg' or lower(path) like '%.jpeg' or lower(path) like '%.png' or lower(path) like '%.webp' or lower(path) like '%.pdf') then raise exception 'Unsupported evidence file.'; end if;
  end loop;
  insert into public.disputes(order_id,user_id,order_item_id,category,subject,description,requested_resolution,evidence_paths)
  values(p_order_id,auth.uid(),p_order_item_id,p_category,initcap(replace(p_category,'_',' ')),trim(p_description),p_requested_resolution,coalesce(p_evidence_paths,'{}'))
  returning * into result_row;
  return result_row;
end $body$;
revoke all on function public.request_shopco_dispute(uuid,uuid,text,text,text,text[]) from public,anon;
grant execute on function public.request_shopco_dispute(uuid,uuid,text,text,text,text[]) to authenticated;

commit;
