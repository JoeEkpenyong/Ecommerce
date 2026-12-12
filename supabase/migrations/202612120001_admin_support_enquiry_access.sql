-- Allow SHOP.CO administrators with dispute/support access to manage customer enquiries.
-- Support staff retain their separate least-privilege policies.

alter table public.contact_messages enable row level security;
alter table public.contact_message_replies enable row level security;

drop policy if exists "admins read customer enquiries" on public.contact_messages;
create policy "admins read customer enquiries"
on public.contact_messages for select to authenticated
using (public.admin_has_permission('disputes.manage'));

drop policy if exists "admins update customer enquiries" on public.contact_messages;
create policy "admins update customer enquiries"
on public.contact_messages for update to authenticated
using (public.admin_has_permission('disputes.manage'))
with check (public.admin_has_permission('disputes.manage'));

drop policy if exists "admins read enquiry replies" on public.contact_message_replies;
create policy "admins read enquiry replies"
on public.contact_message_replies for select to authenticated
using (
  public.admin_has_permission('disputes.manage')
  and exists (
    select 1 from public.contact_messages cm
    where cm.id = contact_message_id
  )
);

drop policy if exists "admins reply to customer enquiries" on public.contact_message_replies;
create policy "admins reply to customer enquiries"
on public.contact_message_replies for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.admin_has_permission('disputes.manage')
  and exists (
    select 1 from public.contact_messages cm
    where cm.id = contact_message_id
  )
);
