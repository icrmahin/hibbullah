-- Preserve the product's sale percentage in every order-item snapshot.
--
-- orders.unit_price stores the customer price after the product-level discount.
-- The matching discount_percent is required by invoices to reconstruct and show
-- the original unit price. Without it, every new order line is printed as if no
-- discount applied.
--
-- This is a new migration rather than an edit to the already-applied historical
-- migration. It keeps the transaction/locking behavior from the latest
-- create_order implementation.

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

      if exists (
        select 1 from public.order_items
        where order_id = v_order_id
          and product_id = v_cart_item.product_id
      ) then
        update public.order_items
        set quantity = quantity + v_cart_item.quantity,
            unit_price = v_product.price,
            original_unit_price = coalesce(v_product.original_price, v_product.price),
            discount_percent = coalesce(v_product.discount_percent, 0),
            total = (quantity + v_cart_item.quantity) * v_product.price
        where order_id = v_order_id
          and product_id = v_cart_item.product_id;

        select id into v_order_item_id
        from public.order_items
        where order_id = v_order_id
          and product_id = v_cart_item.product_id;
      else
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
      end if;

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
