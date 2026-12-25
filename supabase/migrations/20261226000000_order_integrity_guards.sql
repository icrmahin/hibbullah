-- Order-integrity guards. A new migration rather than an edit to the
-- already-applied historical migrations. It carries forward the latest
-- bodies (create_order from 20261225000000, transition_order_status from
-- 20261119000000) with only these changes:
--
-- 1. create_order rejects blocked customers itself. Suspension was enforced
--    only by RLS on the tables create_order reads, but create_order is
--    SECURITY DEFINER, so a blocked customer with a pre-block cart and a
--    live token could still check out. is_blocked() is now checked inside.
-- 2. create_order prunes cart rows whose product is missing/inactive before
--    validating. The app's cart fetch silently drops such rows, so they
--    were invisible and unremovable in the UI yet failed every checkout.
-- 3. Appending to an existing PENDING order no longer reprices the old
--    units. The merged line was rewritten at the current price for ALL
--    quantity while the header added only the new quantity's value, so
--    sum(order_items.total) could diverge from orders.subtotal. Each
--    append now inserts its own line at the price snapshot of that moment,
--    which keeps header and lines reconcilable by construction.
-- 4. DELIVERED -> RETURNED is removed from transition_order_status. It
--    restocked nothing, the admin UI offered it without confirmation, and
--    profit_since (which counts only DELIVERED orders) dropped the whole
--    order while an approved return reversal still subtracted. Returns
--    already have their own flow through return_requests. Orders already
--    in RETURNED status are unaffected; the status enum/labels remain for
--    displaying them.
-- 5. Return requests are validated at insert (trigger below + tightened
--    INSERT policy): status must start PENDING with no approved_at /
--    restock_note, a linked line must belong to the order (and match the
--    product), and quantity must fit what is left of that line after
--    PENDING/APPROVED/PROCESSED returns. Previously only the order was
--    checked, so inflated or duplicate quantities reached profit_since,
--    which reverses r.quantity uncapped.
--
-- NOT APPLIED to the hosted project by this change; apply via
-- supabase/apply-new-migrations.mjs when authorized.

alter table public.order_items
  add column if not exists original_unit_price numeric(12, 2);

create or replace function public.create_order(
  p_customer_id uuid,
  p_address_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare
  v_order_id uuid;
  v_existing_id uuid;
  v_existing_subtotal numeric;
  v_existing_discount numeric;
  v_subtotal numeric := 0;
  v_cart_subtotal numeric := 0;
  v_discount numeric := 0;
  v_delivery_fee numeric;
  v_total numeric := 0;
  v_customer_name text;
  v_address_text text;
  v_address_district text;
  v_cart_item record;
  v_product record;
  v_order_item_id uuid;
  v_total_stock integer;
begin
  if auth.uid() is distinct from p_customer_id then
    raise exception 'Customer ID must match authenticated user';
  end if;

  -- SECURITY DEFINER bypasses the RLS block on the tables below, so the
  -- suspension must be re-checked here or it does not apply to checkout.
  if public.is_blocked() then
    raise exception 'This account is blocked from placing orders' using errcode = '42501';
  end if;

  -- This lock protects both the existing-PENDING path and the no-PENDING path.
  -- It also makes simultaneous retries from the same customer observe the cart
  -- deletion performed by the first successful checkout.
  perform pg_advisory_xact_lock(
    hashtextextended('hibbullah:create_order:' || p_customer_id::text, 0)
  );

  select name into v_customer_name
  from public.profiles
  where id = p_customer_id;

  if not found then
    raise exception 'Customer not found';
  end if;

  -- Prune rows the app cart can no longer show (product removed or
  -- deactivated after being added). Without this they block checkout of
  -- the visible items forever: the validation loop below would fail on a
  -- row the customer cannot see or remove.
  delete from public.cart_items ci
  where ci.user_id = p_customer_id
    and not exists (
      select 1 from public.products p
      where p.id = ci.product_id and p.is_active = true
    );

  if not exists (
    select 1 from public.cart_items where user_id = p_customer_id
  ) then
    raise exception 'Cart is empty';
  end if;

  if p_address_id is null then
    raise exception 'Delivery address is required';
  end if;

  select
    btrim(street) ||
      case when btrim(city) <> '' then ', ' || btrim(city) else '' end ||
      case when county is not null and btrim(county) <> '' then ', ' || btrim(county) else '' end ||
      case when postal_code is not null and btrim(postal_code) <> '' then ', ' || btrim(postal_code) else '' end,
    county
  into v_address_text, v_address_district
  from public.addresses
  where id = p_address_id
    and user_id = p_customer_id;

  if v_address_text is null then
    raise exception 'Delivery address not found';
  end if;

  if btrim(v_address_text) in ('', ',') then
    raise exception 'Delivery address is incomplete';
  end if;

  v_delivery_fee := public.delivery_fee_for_district(v_address_district);

  -- Keep the row lock as a second layer of protection for the existing invoice.
  select id, subtotal, discount
  into v_existing_id, v_existing_subtotal, v_existing_discount
  from public.orders
  where customer_id = p_customer_id
    and status = 'PENDING'
  order by created_at desc
  limit 1
  for update;

  for v_cart_item in
    select * from public.cart_items where user_id = p_customer_id order by product_id
  loop
    select * into v_product
    from public.products
    where id = v_cart_item.product_id
      and is_active = true;

    if not found then
      raise exception 'Product not available';
    end if;

    select coalesce(sum(quantity), 0)
    into v_total_stock
    from public.inventory_items
    where product_id = v_cart_item.product_id
      and (expiry_date is null or expiry_date >= current_date);

    if v_total_stock = 0
       and not exists (
         select 1 from public.inventory_items
         where product_id = v_cart_item.product_id
       )
    then
      v_total_stock := v_product.stock;
    end if;

    if v_total_stock < v_cart_item.quantity then
      raise exception 'Insufficient stock for product %', v_product.name;
    end if;

    v_cart_subtotal := v_cart_subtotal + (v_product.price * v_cart_item.quantity);
  end loop;

  if v_existing_id is not null then
    v_order_id := v_existing_id;

    for v_cart_item in
      select * from public.cart_items where user_id = p_customer_id order by product_id
    loop
      select * into v_product
      from public.products
      where id = v_cart_item.product_id;

      -- Always a new line at this moment's snapshot, never a merge into the
      -- existing line: merging repriced the earlier units at today's price
      -- while the header only added the new units' value, so the line totals
      -- stopped summing to orders.subtotal whenever the price had moved.
      insert into public.order_items (
        order_id, product_id, product_name, quantity,
        unit_price, original_unit_price, discount_percent, total
      )
      values (
        v_order_id, v_cart_item.product_id, v_product.name,
        v_cart_item.quantity, v_product.price, coalesce(v_product.original_price, v_product.price), coalesce(v_product.discount_percent, 0),
        v_product.price * v_cart_item.quantity
      )
      returning id into v_order_item_id;

      perform public.deduct_inventory_fifo(
        v_cart_item.product_id,
        v_cart_item.quantity,
        v_order_item_id
      );
    end loop;

    v_subtotal := coalesce(v_existing_subtotal, 0) + v_cart_subtotal;
    v_total := v_subtotal - coalesce(v_existing_discount, 0) + v_delivery_fee;

    update public.orders
    set subtotal = v_subtotal,
        delivery_fee = v_delivery_fee,
        total = v_total,
        updated_at = now(),
        address = v_address_text,
        customer_note = coalesce(
          nullif(btrim(left(p_note, 1000)), ''),
          customer_note
        ),
        timeline = coalesce(timeline, '[]'::jsonb) ||
          jsonb_build_array(
            jsonb_build_object(
              'label', 'ITEMS_ADDED',
              'time', now()::text,
              'note', v_cart_subtotal::text || ' added'
            )
          )
    where id = v_order_id;
  else
    v_subtotal := v_cart_subtotal;
    v_total := v_subtotal - v_discount + v_delivery_fee;

    insert into public.orders (
      order_number, customer_id, customer_name, status,
      subtotal, discount, delivery_fee, total, payment_method,
      address, customer_note, timeline
    )
    values (
      null, p_customer_id, v_customer_name, 'PENDING',
      v_subtotal, v_discount, v_delivery_fee, v_total,
      'CASH_ON_DELIVERY', v_address_text,
      nullif(btrim(left(p_note, 1000)), ''),
      jsonb_build_array(
        jsonb_build_object(
          'label', 'PLACED',
          'time', now()::text,
          'note', 'Order placed'
        )
      )
    )
    returning id into v_order_id;

    for v_cart_item in
      select * from public.cart_items where user_id = p_customer_id order by product_id
    loop
      select * into v_product
      from public.products
      where id = v_cart_item.product_id;

      insert into public.order_items (
        order_id, product_id, product_name, quantity,
        unit_price, original_unit_price, discount_percent, total
      )
      values (
        v_order_id, v_cart_item.product_id, v_product.name,
        v_cart_item.quantity, v_product.price, coalesce(v_product.original_price, v_product.price), coalesce(v_product.discount_percent, 0),
        v_product.price * v_cart_item.quantity
      )
      returning id into v_order_item_id;

      perform public.deduct_inventory_fifo(
        v_cart_item.product_id,
        v_cart_item.quantity,
        v_order_item_id
      );
    end loop;
  end if;

  delete from public.cart_items where user_id = p_customer_id;

  return v_order_id;
end;
$fn$;


revoke all on function public.create_order(uuid, uuid, text) from public, anon;
grant execute on function public.create_order(uuid, uuid, text) to authenticated;
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_new_status text,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_catalog'
as $$
declare
  v_current_status text;
  v_allowed boolean := false;
  v_line record;
  v_note text := '';
begin
  if not public.is_admin() then
    raise exception 'Only admins can change order status';
  end if;

  if p_admin_id is distinct from auth.uid() then
    raise exception 'Admin ID must match authenticated user';
  end if;

  if not exists (
    select 1
    from auth.users
    where id = p_admin_id
      and public.is_admin_email(email)
  ) then
    raise exception 'Only allowlisted admins can change order status';
  end if;

  -- Lock before reading status. A concurrent transition waits, then validates
  -- against the newly committed state instead of the stale previous state.
  select status
  into v_current_status
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  v_allowed := (
       (v_current_status = 'PENDING' and p_new_status in ('CONFIRMED', 'CANCELLED'))
    or (v_current_status = 'CONFIRMED' and p_new_status in ('PROCESSING', 'CANCELLED'))
    or (v_current_status = 'PROCESSING' and p_new_status in ('OUT_FOR_DELIVERY', 'CANCELLED'))
    or (v_current_status = 'OUT_FOR_DELIVERY' and p_new_status = 'DELIVERED')
  );
  -- DELIVERED -> RETURNED deliberately absent: it restocked nothing and
  -- double-subtracted profit when a return existed. Returns flow through
  -- return_requests approval instead.

  if not v_allowed then
    raise exception 'Invalid status transition from % to %',
      v_current_status, p_new_status;
  end if;

  update public.orders
  set status = p_new_status,
      updated_at = now(),
      timeline = coalesce(timeline, '[]'::jsonb) ||
        jsonb_build_array(
          jsonb_build_object(
            'label', 'STATUS_CHANGED',
            'time', now()::text,
            'note', v_current_status || ' → ' || p_new_status
          )
        )
  where id = p_order_id;

  if p_new_status = 'CANCELLED' then
    for v_line in
      select id, quantity
      from public.order_items
      where order_id = p_order_id
    loop
      v_note := v_note ||
        public.restock_order_lines(
          p_order_id,
          v_line.id,
          v_line.quantity,
          'order cancelled'
        ) || '; ';
    end loop;

    update public.orders
    set timeline = coalesce(timeline, '[]'::jsonb) ||
      jsonb_build_array(
        jsonb_build_object(
          'label', 'STOCK_RESTOCKED',
          'time', now()::text,
          'note', v_note
        )
      )
    where id = p_order_id;
  end if;

  return true;
end;
$$;

-- ── Return request validation ────────────────────────────────────────────────
-- Previously an insert was checked only for "own DELIVERED order" (RLS) and
-- by validate_return. Quantity, line linkage, duplicates and even a
-- pre-approved status were caller-controlled, and profit_since reverses
-- r.quantity uncapped. This trigger is the server-side source of truth; the
-- tightened policy below stops a row arriving pre-approved.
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

  -- Lock the order row so two concurrent inserts for the same line cannot
  -- both pass the remaining-quantity check below.
  perform 1
  from public.orders o
  where o.id = new.order_id
    and o.customer_id = new.customer_id
    and o.status = 'DELIVERED'
  for update;

  if not found then
    raise exception 'Order not found, not yours, or not delivered';
  end if;

  if new.order_item_id is not null then
    select oi.quantity, oi.product_id
    into v_line
    from public.order_items oi
    where oi.id = new.order_item_id
      and oi.order_id = new.order_id;

    if not found then
      raise exception 'The returned item does not belong to this order';
    end if;

    if new.product_id is not null and new.product_id is distinct from v_line.product_id then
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
  elsif new.quantity is null or new.quantity < 1 then
    raise exception 'Return quantity must be at least 1';
  end if;
  -- Unlinked legacy returns (order_item_id null) restock nothing and do not
  -- enter profit_since (its reversal joins on the line), so there is no
  -- quantity to cap them against; the quantity >= 1 check still applies.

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
  with check ((auth.uid() = customer_id) and (not public.is_blocked()) and (status = 'PENDING'::text) and (approved_at is null) and (restock_note is null) and (exists (select 1 from orders o where ((o.id = return_requests.order_id) and (o.customer_id = return_requests.customer_id) and (o.status = 'DELIVERED'::text)))));
