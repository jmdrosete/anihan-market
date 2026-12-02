-- Anihan Market - farmer sales (run once in Supabase: SQL Editor -> New query -> paste -> Run)
-- Gives every farmer a live view of the orders for THEIR OWN products only,
-- and nothing about other farmers' products. Safe to re-run.
--
-- Privacy: a farmer sees the buyer's name and delivery address, but the buyer's phone number
-- is only copied over after the admin approves the order (status Processing).

-- =====================================================================
-- TABLE: one row per product line in an order, owned by the farmer who sells it
-- =====================================================================
create table if not exists public.order_items (
  id               bigint generated always as identity primary key,
  order_id         text not null references public.orders(id) on delete cascade,
  product_id       bigint,
  owner_id         uuid references public.profiles(id) on delete set null,
  product_name     text not null,
  unit             text not null default '',
  quantity         integer not null check (quantity > 0),
  price            numeric(10,2) not null,
  line_total       numeric(12,2) not null,
  status           text not null default 'Pending' check (status in ('Pending', 'Processing', 'Delivered', 'Cancelled')),
  buyer_name       text not null default '',
  delivery_address text not null default '',
  phone            text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz
);

create index if not exists order_items_owner_idx on public.order_items(owner_id);
create index if not exists order_items_order_idx on public.order_items(order_id);

-- =====================================================================
-- place_order now also records each line for the farmer who owns the product
-- =====================================================================
create or replace function public.place_order(p_items jsonb)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_user    uuid := auth.uid();
  v_profile public.profiles;
  v_item    jsonb;
  v_prod    public.products;
  v_qty     integer;
  v_total   numeric := 0;
  v_lines   jsonb := '[]'::jsonb;
  v_order   public.orders;
begin
  if v_user is null then raise exception 'Please sign in first'; end if;
  select * into v_profile from public.profiles where id = v_user;
  if v_profile.role <> 'buyer' then raise exception 'Only buyer accounts can place orders'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your basket is empty';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty < 1 then raise exception 'Invalid quantity'; end if;

    select * into v_prod from public.products
      where id = (v_item->>'productId')::bigint and not archived
      for update;
    if not found then raise exception 'A product in your basket is no longer available'; end if;
    if v_prod.stock < v_qty then
      raise exception 'Not enough stock for % (only % left)', v_prod.name, v_prod.stock;
    end if;

    update public.products set stock = stock - v_qty where id = v_prod.id;
    v_total := v_total + v_prod.price * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'productId', v_prod.id, 'productName', v_prod.name,
      'quantity', v_qty, 'price', v_prod.price, 'unit', v_prod.unit);
  end loop;

  insert into public.orders (user_id, user_name, items, total, delivery_address, phone)
  values (v_user, v_profile.name, v_lines, v_total, v_profile.address, v_profile.phone)
  returning * into v_order;

  -- one row per line, owned by the farmer who sells that product
  insert into public.order_items
    (order_id, product_id, owner_id, product_name, unit, quantity, price, line_total, status, buyer_name, delivery_address)
  select v_order.id, (l->>'productId')::bigint, p.owner_id, l->>'productName', coalesce(l->>'unit', ''),
         (l->>'quantity')::integer, (l->>'price')::numeric,
         (l->>'price')::numeric * (l->>'quantity')::integer, 'Pending', v_profile.name, v_profile.address
  from jsonb_array_elements(v_lines) l
  left join public.products p on p.id = (l->>'productId')::bigint;

  return v_order;
end;
$$;

-- =====================================================================
-- Keep the lines in step with the order (approve / deliver / cancel)
-- =====================================================================
create or replace function public.sync_order_items()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    update public.order_items
      set status = new.status,
          updated_at = now(),
          phone = case when new.status in ('Processing', 'Delivered') then new.phone else phone end
      where order_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_items_on_order_update on public.orders;
create trigger sync_items_on_order_update
  after update of status on public.orders
  for each row execute function public.sync_order_items();

-- =====================================================================
-- Existing orders (if any) get their lines too
-- =====================================================================
insert into public.order_items
  (order_id, product_id, owner_id, product_name, unit, quantity, price, line_total, status, buyer_name, delivery_address, phone, created_at)
select o.id, (i->>'productId')::bigint, p.owner_id, i->>'productName', coalesce(i->>'unit', ''),
       (i->>'quantity')::integer, (i->>'price')::numeric, (i->>'price')::numeric * (i->>'quantity')::integer,
       o.status, o.user_name, o.delivery_address,
       case when o.status in ('Processing', 'Delivered') then o.phone else '' end, o.created_at
from public.orders o
cross join lateral jsonb_array_elements(o.items) i
left join public.products p on p.id = (i->>'productId')::bigint
where not exists (select 1 from public.order_items x where x.order_id = o.id);

-- =====================================================================
-- WHO CAN SEE IT: the owning farmer and the admin. Nobody else.
-- =====================================================================
alter table public.order_items enable row level security;

drop policy if exists "order items read" on public.order_items;
create policy "order items read" on public.order_items for select
  using (owner_id = auth.uid() or public.is_admin());

grant select on public.order_items to authenticated;

-- =====================================================================
-- REALTIME: a new order shows up on the farmer's screen instantly
-- =====================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_items'
  ) then
    alter publication supabase_realtime add table public.order_items;
  end if;
end $$;
