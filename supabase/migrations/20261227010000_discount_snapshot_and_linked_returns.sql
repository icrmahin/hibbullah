-- Capture whether an order line's discount fields were actually snapshotted.
--
-- Pre-snapshot rows keep the false default: the old NOT NULL default of
-- discount_percent=0 erased the distinction between a real 0% discount and a
-- row whose discount was never captured. Rows with a stored original_unit_price
-- were written by the snapshot-aware create_order migration, so their stored
-- discount percentage is reliable. No live product values are used here.
alter table public.order_items
  add column if not exists discount_snapshot_known boolean not null default false;

update public.order_items
set discount_snapshot_known = true
where original_unit_price is not null;

create or replace function public.mark_order_item_discount_snapshot()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  -- Only a supplied original price proves that this insert carries a complete
  -- discount snapshot. Older/test/manual insert paths can omit it and remain
  -- unknown instead of being mislabeled as a genuine 0% discount.
  new.discount_snapshot_known := new.original_unit_price is not null;
  return new;
end;
$$;

drop trigger if exists trg_mark_order_item_discount_snapshot on public.order_items;
create trigger trg_mark_order_item_discount_snapshot
  before insert on public.order_items
  for each row execute function public.mark_order_item_discount_snapshot();

revoke all on function public.mark_order_item_discount_snapshot() from public, anon, authenticated;

-- New return requests must identify the exact order line and product. Historical
-- unlinked rows are retained as-is; this trigger runs only for new inserts.
create or replace function public.validate_return_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_line record;
  v_already integer;
begin
  if new.status is distinct from 'PENDING'
     or new.approved_at is not null
     or new.restock_note is not null then
    raise exception 'A new return request must start as PENDING with no approval recorded';
  end if;

  if public.is_blocked() and not public.is_admin() then
    raise exception 'This account is blocked' using errcode = '42501';
  end if;

  if new.order_item_id is null or new.product_id is null then
    raise exception 'A new return request must identify its order item and product';
  end if;

  -- Serializes competing requests against the same order before calculating
  -- remaining returnable quantity.
  perform 1
  from public.orders o
  where o.id = new.order_id
    and o.customer_id = new.customer_id
    and o.status = 'DELIVERED'
  for update;

  if not found then
    raise exception 'Order not found, not yours, or not delivered';
  end if;

  select oi.quantity, oi.product_id
  into v_line
  from public.order_items oi
  where oi.id = new.order_item_id
    and oi.order_id = new.order_id;

  if not found then
    raise exception 'The returned item does not belong to this order';
  end if;

  if new.product_id is distinct from v_line.product_id then
    raise exception 'The returned item does not match the order line';
  end if;

  select coalesce(sum(r.quantity), 0)
  into v_already
  from public.return_requests r
  where r.order_item_id = new.order_item_id
    and r.status in ('PENDING', 'APPROVED', 'PROCESSED');

  if new.quantity is null
     or new.quantity < 1
     or new.quantity > v_line.quantity - v_already then
    raise exception 'Return quantity exceeds what is left on this order line (% of % already returned)',
      v_already, v_line.quantity;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_return_insert on public.return_requests;
create trigger trg_validate_return_insert
  before insert on public.return_requests
  for each row execute function public.validate_return_insert();

revoke all on function public.validate_return_insert() from public, anon, authenticated;

drop policy if exists "Customers can create returns" on public.return_requests;
create policy "Customers can create returns"
  on public.return_requests for insert
  with check (
    auth.uid() = customer_id
    and order_item_id is not null
    and product_id is not null
    and not public.is_blocked()
    and status = 'PENDING'::text
    and approved_at is null
    and restock_note is null
    and exists (
      select 1
      from public.orders o
      where o.id = return_requests.order_id
        and o.customer_id = return_requests.customer_id
        and o.status = 'DELIVERED'::text
    )
  );
