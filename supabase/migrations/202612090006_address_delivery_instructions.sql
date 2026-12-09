-- Extend saved customer addresses with delivery-specific instructions.
alter table public.addresses
  add column if not exists delivery_instructions text;

comment on column public.addresses.delivery_instructions is
  'Optional customer-provided directions, landmarks, gate codes, or preferred delivery notes.';
