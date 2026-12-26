-- Keep inventory and out-of-stock operational alerts admin-only.
-- Order and return notifications continue to be addressed to their customer by notify_user.
-- Use a fresh Android channel so devices receive a newly-created high-importance channel
-- with the platform default sound, rather than retaining old channel settings.

create or replace function public.sync_product_stock()
returns trigger
security definer
set search_path = public
as $$
declare
  v_product_id uuid;
  v_new_stock integer;
  v_product_name text;
  v_old_stock integer;
begin
  v_product_id := coalesce(NEW.product_id, OLD.product_id);

  select coalesce(sum(quantity), 0) into v_new_stock
  from public.inventory_items
  where product_id = v_product_id;

  select name into v_product_name from public.products where id = v_product_id;

  if TG_OP = 'DELETE' then
    v_old_stock := coalesce((select stock from public.products where id = v_product_id), v_new_stock + coalesce(OLD.quantity, 0));
  elsif TG_OP = 'UPDATE' then
    select stock into v_old_stock from public.products where id = v_product_id;
  else
    select stock into v_old_stock from public.products where id = v_product_id;
  end if;

  update public.products
  set stock = v_new_stock,
      is_active = case
        when v_new_stock <= 0 then false
        when v_old_stock <= 0 and v_new_stock > 0 then true
        else is_active
      end
  where id = v_product_id;

  if v_new_stock <= 0 and coalesce(v_old_stock, 0) > 0 then
    -- Stock-out is an operational alert: admins only.
    insert into public.notifications (user_id, title, body, type)
    select id, 'Out of stock: ' || v_product_name,
           v_product_name || ' is now hidden — restock to reactivate. Stock 0.',
           'alert'
    from public.profiles
    where role = 'admin';
  elsif v_new_stock > 0 and v_new_stock < 10 and coalesce(v_old_stock, 0) >= 10 then
    -- Low-stock is also an admin operational alert.
    insert into public.notifications (user_id, title, body, type)
    select id, 'Low stock: ' || v_product_name,
           v_product_name || ' only ' || v_new_stock || ' left — consider restocking.',
           'warning'
    from public.profiles
    where role = 'admin';
  end if;

  return coalesce(NEW, OLD);
end;
$$ language plpgsql;

drop trigger if exists trg_inventory_sync_stock on public.inventory_items;
create trigger trg_inventory_sync_stock
  after insert or update or delete on public.inventory_items
  for each row execute function public.sync_product_stock();

create or replace function public.handle_product_stock_change()
returns trigger
security definer
set search_path = public
as $$
declare
  v_product_name text := NEW.name;
begin
  if NEW.stock <= 0 and OLD.stock > 0 and NEW.is_active = true then
    NEW.is_active := false;
    -- Stock-out is an operational alert: admins only.
    insert into public.notifications (user_id, title, body, type)
    select id, 'Out of stock: ' || v_product_name,
           v_product_name || ' is now hidden — restock to reactivate. Stock 0.',
           'alert'
    from public.profiles
    where role = 'admin';
  elsif NEW.stock > 0 and NEW.stock < 10 and OLD.stock >= 10 then
    insert into public.notifications (user_id, title, body, type)
    select id, 'Low stock: ' || v_product_name,
           v_product_name || ' only ' || NEW.stock || ' left — consider restocking.',
           'warning'
    from public.profiles
    where role = 'admin';
  elsif NEW.stock > 0 and OLD.stock <= 0 and NEW.is_active = false then
    NEW.is_active := true;
  end if;
  return NEW;
end;
$$ language plpgsql;

drop trigger if exists trg_product_stock_check on public.products;
create trigger trg_product_stock_check
  before update of stock on public.products
  for each row execute function public.handle_product_stock_change();

-- Ensure every remote push targets the fresh Android notification channel.
create or replace function public.push_notification_to_devices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.user_id is null then
    return null;
  end if;

  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := jsonb_build_object(
      'to', t.expo_push_token,
      'title', left(coalesce(NEW.title, 'Notice'), 200),
      'body', left(coalesce(NEW.body, ''), 1024),
      'sound', 'default',
      'priority', 'high',
      'channelId', 'hibbullah-updates-v3',
      'data', jsonb_build_object(
        'notificationId', NEW.id,
        'referenceId', NEW.reference_id,
        'type', NEW.type
      )
    ),
    params := '{}'::jsonb,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  )
  from public.push_tokens t
  where t.user_id = NEW.user_id;

  return null;
end;
$$;

revoke all on function public.push_notification_to_devices() from public, anon, authenticated;
