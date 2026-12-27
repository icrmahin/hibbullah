-- Delivery is now free for every district.
-- Keep the existing RPC contract; create_order still calls this single rule.
create or replace function public.inside_dhaka_delivery_fee()
returns numeric language sql immutable as $fn$ select 0::numeric $fn$;

create or replace function public.outside_dhaka_delivery_fee()
returns numeric language sql immutable as $fn$ select 0::numeric $fn$;

create or replace function public.delivery_fee_for_district(p_district text)
returns numeric
language sql
immutable
as $fn$
  select 0::numeric
$fn$;

comment on function public.delivery_fee_for_district(text) is
  'Delivery is free for every district. New orders and pending orders use a zero delivery charge.';

alter table public.orders alter column delivery_fee set default 0;

-- Pending orders have not been fulfilled; reprice their payable total with free delivery.
-- Completed orders retain their historical transaction amounts.
update public.orders
set delivery_fee = 0,
    total = coalesce(subtotal, 0) - coalesce(discount, 0),
    updated_at = now()
where status = 'PENDING'
  and delivery_fee is distinct from 0;
