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

-- Capture the exact inventory state before deleting business history. The reset
-- must not change either batch quantities or the products.stock mirror.
create temporary table _hibbullah_reset_inventory_snapshot
on commit drop
as
select
  p.id as product_id,
  p.stock as product_stock,
  i.id as inventory_item_id,
  i.batch_number,
  i.quantity as batch_quantity,
  i.expiry_date
from public.products p
left join public.inventory_items i on i.product_id = p.id;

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

-- Fail the migration rather than silently leave any business history behind.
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

-- Assert that product stock and every inventory batch are byte-for-byte
-- equivalent in their identifying/quantity fields to the pre-reset snapshot.
if exists (
  select 1
  from _hibbullah_reset_inventory_snapshot s
  full join public.products p
    on p.id = s.product_id
  left join public.inventory_items i
    on i.id = s.inventory_item_id
  where
    p.id is null
    or p.stock is distinct from s.product_stock
    or (
      s.inventory_item_id is not null
      and (
        i.id is null
        or i.product_id is distinct from s.product_id
        or i.batch_number is distinct from s.batch_number
        or i.quantity is distinct from s.batch_quantity
        or i.expiry_date is distinct from s.expiry_date
      )
    )
)
then
  raise exception 'Hibbullah reset changed product or batch inventory';
end if;

commit;
