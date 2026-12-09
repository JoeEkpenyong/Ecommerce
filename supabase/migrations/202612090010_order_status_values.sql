-- Add all required lifecycle states in their own migration so the enum values
-- are committed before any later migration references them.
alter type public.order_status add value if not exists 'confirmed';
alter type public.order_status add value if not exists 'ready_for_dispatch';
alter type public.order_status add value if not exists 'out_for_delivery';
alter type public.order_status add value if not exists 'return_requested';
alter type public.order_status add value if not exists 'returned';
alter type public.order_status add value if not exists 'refund_processing';
