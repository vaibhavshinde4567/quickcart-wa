-- Reserve tracked inventory as part of order creation. Commit the deduction
-- when the seller accepts the order, and release/restore it on cancellation.

alter table public.products
  add column if not exists reserved_quantity integer not null default 0;

alter table public.products
  add constraint products_reserved_quantity_check
  check (
    reserved_quantity >= 0
    and reserved_quantity <= 999999
    and (
      (stock_quantity is null and reserved_quantity = 0)
      or (stock_quantity is not null and reserved_quantity <= stock_quantity)
    )
  );

create table if not exists private.order_inventory (
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 999),
  inventory_tracked boolean not null,
  state text not null check (state in ('reserved', 'committed', 'released', 'untracked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (order_id, product_id)
);

alter table private.order_inventory enable row level security;
revoke all on table private.order_inventory from anon, authenticated;
grant all on table private.order_inventory to service_role;

-- This trigger runs before the order row is inserted. It locks product rows in
-- a stable order, validates current server-side prices and stock, and reserves
-- stock in the same transaction as order creation.
create or replace function public.validate_order_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  item jsonb;
  product_row record;
  computed_total bigint := 0;
  item_count integer := 0;
  distinct_count integer := 0;
  requested_quantity integer;
begin
  if jsonb_typeof(new.items) is distinct from 'array' then
    raise exception 'Order items must be an array';
  end if;

  select count(*), count(distinct value->>'product_id')
    into item_count, distinct_count
    from jsonb_array_elements(new.items) as x(value);

  if item_count < 1 or item_count > 100 then
    raise exception 'Invalid order item count';
  end if;
  if item_count <> distinct_count then
    raise exception 'Duplicate products are not allowed in an order';
  end if;

  if not exists (
    select 1 from public.shops s
    where s.id = new.shop_id and s.is_published = true
  ) then
    raise exception 'This store is not available';
  end if;

  if exists (
    select 1 from jsonb_array_elements(new.items) as x(value)
    where coalesce(value->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(value->>'quantity','') !~ '^[1-9][0-9]{0,2}$'
       or coalesce(value->>'price_paise','') !~ '^[0-9]+$'
  ) then
    raise exception 'Invalid order item';
  end if;

  -- Deterministic locking prevents deadlocks when concurrent carts contain
  -- overlapping products in different display orders.
  for item in
    select value
    from jsonb_array_elements(new.items) as x(value)
    order by (value->>'product_id')::uuid
  loop
    requested_quantity := (item->>'quantity')::integer;
    if requested_quantity > 99 then
      raise exception 'Invalid order quantity';
    end if;

    select p.id, p.name, p.price_paise, p.stock_quantity, p.reserved_quantity
      into product_row
      from public.products p
     where p.id = (item->>'product_id')::uuid
       and p.shop_id = new.shop_id
     for update;

    if not found then
      raise exception 'An ordered product is no longer available';
    end if;

    if item->>'name' is distinct from product_row.name
      or (item->>'price_paise')::bigint <> product_row.price_paise then
      raise exception 'Product details changed; refresh the storefront';
    end if;

    if product_row.stock_quantity is not null
      and requested_quantity > product_row.stock_quantity - product_row.reserved_quantity then
      raise exception 'Insufficient stock for one or more products';
    end if;

    computed_total := computed_total + product_row.price_paise * requested_quantity;
  end loop;

  if computed_total <> new.total_paise then
    raise exception 'Order total does not match current product prices';
  end if;

  for item in
    select value
    from jsonb_array_elements(new.items) as x(value)
    order by (value->>'product_id')::uuid
  loop
    update public.products
       set reserved_quantity = reserved_quantity + (item->>'quantity')::integer,
           updated_at = now()
     where id = (item->>'product_id')::uuid
       and shop_id = new.shop_id
       and stock_quantity is not null;
  end loop;

  return new;
end;
$function$;

revoke all on function public.validate_order_request() from public, anon, authenticated;

-- Persist one inventory ledger row per order/product after the order exists.
create or replace function private.record_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into private.order_inventory(order_id, product_id, quantity, inventory_tracked, state)
  select
    new.id,
    p.id,
    sum((item.value->>'quantity')::integer)::integer,
    p.stock_quantity is not null,
    case when p.stock_quantity is null then 'untracked' else 'reserved' end
  from jsonb_array_elements(new.items) as item(value)
  join public.products p on p.id = (item.value->>'product_id')::uuid
  where p.shop_id = new.shop_id
  group by p.id, p.stock_quantity;

  return new;
end;
$function$;

revoke all on function private.record_order_inventory() from public, anon, authenticated;

create or replace function private.apply_order_inventory_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  inventory_row record;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status = 'new' and new.status = 'confirmed' then
    for inventory_row in
      select * from private.order_inventory
      where order_id = new.id and state in ('reserved', 'untracked')
      order by product_id
      for update
    loop
      if inventory_row.inventory_tracked then
        update public.products
           set stock_quantity = stock_quantity - inventory_row.quantity,
               reserved_quantity = reserved_quantity - inventory_row.quantity,
               updated_at = now()
         where id = inventory_row.product_id
           and stock_quantity is not null
           and reserved_quantity >= inventory_row.quantity;
        if not found then
          raise exception 'Reserved stock could not be committed. Refresh and try again.';
        end if;
      end if;

      update private.order_inventory
         set state = 'committed', updated_at = now()
       where order_id = inventory_row.order_id
         and product_id = inventory_row.product_id;
    end loop;

  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    for inventory_row in
      select * from private.order_inventory
      where order_id = new.id and state in ('reserved', 'committed', 'untracked')
      order by product_id
      for update
    loop
      if inventory_row.inventory_tracked and inventory_row.state = 'reserved' then
        update public.products
           set reserved_quantity = reserved_quantity - inventory_row.quantity,
               updated_at = now()
         where id = inventory_row.product_id
           and reserved_quantity >= inventory_row.quantity;
        if not found then
          raise exception 'Reserved stock could not be released safely.';
        end if;
      elsif inventory_row.inventory_tracked and inventory_row.state = 'committed' then
        update public.products
           set stock_quantity = stock_quantity + inventory_row.quantity,
               updated_at = now()
         where id = inventory_row.product_id
           and stock_quantity is not null;
        if not found then
          raise exception 'Cancelled stock could not be restored safely.';
        end if;
      end if;

      update private.order_inventory
         set state = 'released', updated_at = now()
       where order_id = inventory_row.order_id
         and product_id = inventory_row.product_id;
    end loop;
  end if;

  return new;
end;
$function$;

revoke all on function private.apply_order_inventory_transition() from public, anon, authenticated;

create or replace function private.release_order_inventory_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  inventory_row record;
begin
  if old.status = 'completed' then
    raise exception 'Completed orders cannot be deleted';
  end if;

  for inventory_row in
    select * from private.order_inventory
    where order_id = old.id and state in ('reserved', 'committed', 'untracked')
    order by product_id
    for update
  loop
    if inventory_row.inventory_tracked and inventory_row.state = 'reserved' then
      update public.products
         set reserved_quantity = reserved_quantity - inventory_row.quantity,
             updated_at = now()
       where id = inventory_row.product_id
         and reserved_quantity >= inventory_row.quantity;
      if not found then raise exception 'Reserved stock could not be released safely'; end if;
    elsif inventory_row.inventory_tracked and inventory_row.state = 'committed' then
      update public.products
         set stock_quantity = stock_quantity + inventory_row.quantity,
             updated_at = now()
       where id = inventory_row.product_id
         and stock_quantity is not null;
      if not found then raise exception 'Deleted order stock could not be restored safely'; end if;
    end if;
  end loop;

  return old;
end;
$function$;

revoke all on function private.release_order_inventory_before_delete() from public, anon, authenticated;

drop trigger if exists record_order_inventory_after_insert on public.orders;
create trigger record_order_inventory_after_insert
after insert on public.orders
for each row execute function private.record_order_inventory();

drop trigger if exists apply_order_inventory_before_status on public.orders;
create trigger apply_order_inventory_before_status
before update of status on public.orders
for each row execute function private.apply_order_inventory_transition();

drop trigger if exists release_order_inventory_before_delete on public.orders;
create trigger release_order_inventory_before_delete
before delete on public.orders
for each row execute function private.release_order_inventory_before_delete();
