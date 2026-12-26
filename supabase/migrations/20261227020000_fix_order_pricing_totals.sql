-- Enforce the pricing triple in the database as well as the admin form.
-- products.price is the payable amount, original_price is the regular amount,
-- and discount_percent is the whole-number percentage off the regular amount.
-- This trigger runs only when one of those fields changes, so stock/status edits
-- on pre-existing rows do not block unrelated work.
create or replace function public.validate_product_pricing()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_expected_price numeric(12, 2);
begin
  if new.discount_percent is null
     or new.discount_percent < 0
     or new.discount_percent > 100 then
    raise exception 'Discount must be a whole percentage from 0 to 100';
  end if;

  if new.price = 0
     and (new.original_price is null or new.discount_percent <> 100) then
    raise exception 'A zero-price item must have a regular price and a 100%% discount';
  end if;

  if new.cost_price is not null
     and new.cost_price > coalesce(new.original_price, new.price) then
    raise exception 'Purchase cost cannot exceed the regular selling price';
  end if;

  if new.original_price is null then
    if new.discount_percent <> 0 then
      raise exception 'A discount requires a regular price';
    end if;
    return new;
  end if;

  if new.original_price <= 0 then
    raise exception 'Regular price must be greater than zero';
  end if;

  if new.original_price < new.price then
    raise exception 'Regular price cannot be lower than the payable price';
  end if;

  v_expected_price := new.original_price - round(new.original_price * new.discount_percent / 100, 2);
  if new.price is distinct from v_expected_price then
    raise exception 'Final price must equal regular price after the stored discount percentage';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_product_pricing on public.products;
create trigger trg_validate_product_pricing
  before insert or update of price, original_price, discount_percent, cost_price
  on public.products
  for each row execute function public.validate_product_pricing();

revoke all on function public.validate_product_pricing() from public, anon, authenticated;

-- Align the order header with the cart's pricing model.
--
-- products.price is the final unit price the customer pays.
-- products.original_price is the regular unit price before discount.
-- order_items.total is the final charged line total.
-- orders.subtotal is the gross regular-price subtotal; orders.discount is
-- the sum of saved amounts; orders.total is subtotal - discount + delivery.
--
-- Existing pending orders are recomputed from their stored line snapshots.
-- Lines without original_unit_price use unit_price as their known gross value;
-- no current product price is substituted for historical data.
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
  select id
  into v_existing_id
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

    -- product.price is the payable price after discount. The order header's
    -- subtotal is gross regular-price value, with savings stored separately.
    v_cart_subtotal := v_cart_subtotal +
      (greatest(coalesce(v_product.original_price, v_product.price), v_product.price) * v_cart_item.quantity);
    v_discount := v_discount +
      ((greatest(coalesce(v_product.original_price, v_product.price), v_product.price) - v_product.price) * v_cart_item.quantity);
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
        v_cart_item.quantity, v_product.price, case
          when v_product.original_price is not null
               and v_product.original_price > v_product.price
               and v_product.original_price - round(v_product.original_price * coalesce(v_product.discount_percent, 0) / 100, 2) = v_product.price
          then v_product.original_price
          else v_product.price
        end,
        case
          when v_product.original_price is not null
               and v_product.original_price > v_product.price
               and v_product.original_price - round(v_product.original_price * coalesce(v_product.discount_percent, 0) / 100, 2) = v_product.price
          then coalesce(v_product.discount_percent, 0)
          else 0
        end,
        v_product.price * v_cart_item.quantity
      )
      returning id into v_order_item_id;

      perform public.deduct_inventory_fifo(
        v_cart_item.product_id,
        v_cart_item.quantity,
        v_order_item_id
      );
    end loop;

    -- Recompute from every immutable line snapshot, not from the legacy order
    -- header. Older lines without an original-price snapshot fall back to their
    -- charged unit price; no historical product price is guessed.
    select
      coalesce(sum(greatest(coalesce(oi.original_unit_price, oi.unit_price), oi.unit_price) * oi.quantity), 0),
      coalesce(sum(greatest(coalesce(oi.original_unit_price, oi.unit_price) - oi.unit_price, 0) * oi.quantity), 0)
    into v_subtotal, v_discount
    from public.order_items oi
    where oi.order_id = v_order_id;

    v_total := v_subtotal - v_discount + v_delivery_fee;

    update public.orders
    set subtotal = v_subtotal,
        discount = v_discount,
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
              'note', 'Items added'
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
        v_cart_item.quantity, v_product.price, case
          when v_product.original_price is not null
               and v_product.original_price > v_product.price
               and v_product.original_price - round(v_product.original_price * coalesce(v_product.discount_percent, 0) / 100, 2) = v_product.price
          then v_product.original_price
          else v_product.price
        end,
        case
          when v_product.original_price is not null
               and v_product.original_price > v_product.price
               and v_product.original_price - round(v_product.original_price * coalesce(v_product.discount_percent, 0) / 100, 2) = v_product.price
          then coalesce(v_product.discount_percent, 0)
          else 0
        end,
        v_product.price * v_cart_item.quantity
      )
      returning id into v_order_item_id;

      perform public.deduct_inventory_fifo(
        v_cart_item.product_id,
        v_cart_item.quantity,
        v_order_item_id
      );
    end loop;

    -- The inserted line snapshots are authoritative. Reconcile the header to
    -- those exact values, including the conservative fallback for any legacy
    -- product row whose stored percentage does not match its prices.
    select
      coalesce(sum(greatest(coalesce(oi.original_unit_price, oi.unit_price), oi.unit_price) * oi.quantity), 0),
      coalesce(sum(greatest(coalesce(oi.original_unit_price, oi.unit_price) - oi.unit_price, 0) * oi.quantity), 0)
    into v_subtotal, v_discount
    from public.order_items oi
    where oi.order_id = v_order_id;

    v_total := v_subtotal - v_discount + v_delivery_fee;

    update public.orders
    set subtotal = v_subtotal,
        discount = v_discount,
        total = v_total,
        updated_at = now()
    where id = v_order_id;
  end if;

  delete from public.cart_items where user_id = p_customer_id;

  return v_order_id;
end;
$fn$;



revoke all on function public.create_order(uuid, uuid, text) from public, anon;
grant execute on function public.create_order(uuid, uuid, text) to authenticated;
