-- One-time business-data reset for a clean Hibbullah test run.
--
-- PRESERVED:
--   auth.users / public.profiles (all existing user accounts and profiles)
--   public.products and public.categories (the complete product catalogue)
--   public.inventory_items and products.stock (current batch quantities and stock)
--   public.addresses, favorites, push_tokens, advertisements, and storage assets
--
-- CLEARED:
--   carts, orders, order lines, return requests, delivery cycles and their lines,
--   stock-adjustment history, in-app notifications, and audit history.
--
-- Important: inventory_items and products are never updated or deleted here.
-- This deliberately preserves current on-hand stock as-is; it does NOT add back
-- quantities from historical orders, because that could double-count stock that
-- has already been physically replenished or adjusted.

begin;

lock table
  public.cart_items,
  public.delivery_cycle_items,
  public.return_requests,
  public.order_item_allocations,
  public.order_items,
  public.orders,
  public.delivery_cycles,
  public.notifications,
  public.stock_adjustments,
  public.audit_entries
in access exclusive mode;

-- Capture exact stock state before deleting business history.
create temporary table _hibbullah_reset_products
on commit drop
as
select id, stock from public.products;

create temporary table _hibbullah_reset_inventory
on commit drop
as
select id, product_id, batch_number, quantity, expiry_date
from public.inventory_items;

-- Child records first. return_requests uses RESTRICT references to orders.
delete from public.delivery_cycle_items;
delete from public.return_requests;
delete from public.order_item_allocations;
delete from public.order_items;
delete from public.orders;
delete from public.delivery_cycles;
delete from public.cart_items;

-- Remove operational history without changing live stock.
delete from public.stock_adjustments;
delete from public.notifications;

-- Order deletes can themselves write audit rows, so audit history is cleared last.
delete from public.audit_entries;

-- Verify the reset and preservation guarantees before committing.
do $reset$
begin
  if exists (select 1 from public.cart_items)
     or exists (select 1 from public.delivery_cycle_items)
     or exists (select 1 from public.return_requests)
     or exists (select 1 from public.order_item_allocations)
     or exists (select 1 from public.order_items)
     or exists (select 1 from public.orders)
     or exists (select 1 from public.delivery_cycles)
     or exists (select 1 from public.stock_adjustments)
     or exists (select 1 from public.notifications)
     or exists (select 1 from public.audit_entries)
  then
    raise exception 'Hibbullah reset incomplete: business records remain';
  end if;

  if exists (
    select 1
    from _hibbullah_reset_products s
    full join public.products p on p.id = s.id
    where s.id is null or p.id is null or p.stock is distinct from s.stock
  ) then
    raise exception 'Hibbullah reset changed the product catalogue or product stock';
  end if;

  if exists (
    select 1
    from _hibbullah_reset_inventory s
    full join public.inventory_items i on i.id = s.id
    where
      s.id is null
      or i.id is null
      or i.product_id is distinct from s.product_id
      or i.batch_number is distinct from s.batch_number
      or i.quantity is distinct from s.quantity
      or i.expiry_date is distinct from s.expiry_date
  ) then
    raise exception 'Hibbullah reset changed inventory batches or quantities';
  end if;
end;
$reset$;

commit;
