-- Anihan Market - Supabase schema, security rules and realtime
-- Run this whole file once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: objects are created with "if not exists" / "or replace".

-- =====================================================================
-- TABLES
-- =====================================================================

-- One profile per login. Role is buyer, farmer or admin.
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  email       text not null,
  phone       text not null default '',
  address     text not null default '',
  role        text not null default 'buyer' check (role in ('buyer', 'farmer', 'admin')),
  created_at  timestamptz not null default now()
);

-- Products shown in the shop (approved by the admin)
create table if not exists public.products (
  id           bigint generated always as identity primary key,
  name         text not null,
  category     text not null,
  price        numeric(10,2) not null check (price >= 0),
  unit         text not null,
  stock        integer not null default 0 check (stock >= 0),
  farmer       text not null default '',
  origin       text not null default '',
  tag          text not null default '',
  emoji        text not null default '',
  description  text not null default '',
  image        text not null default '',
  archived     boolean not null default false,
  owner_id     uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

-- Products a farmer submits; the admin approves or rejects them
-- Columns added after the first version (safe to re-run)
alter table public.products add column if not exists archived_at timestamptz;
alter table public.products add column if not exists farmer_product_id uuid;

create table if not exists public.farmer_products (
  id           uuid primary key default gen_random_uuid(),
  farmer_id    uuid not null references public.profiles(id) on delete cascade,
  farmer_name  text not null,
  farmer_email text not null,
  name         text not null,
  category     text not null,
  price        numeric(10,2) not null check (price >= 0),
  unit         text not null,
  stock        integer not null default 0 check (stock >= 0),
  origin       text not null default '',
  tag          text not null default '',
  emoji        text not null default '',
  description  text not null default '',
  image        text not null default '',
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at  timestamptz
);

create sequence if not exists public.order_seq start 100001;

create table if not exists public.orders (
  id               text primary key default ('#AN-' || lpad(nextval('public.order_seq')::text, 6, '0')),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  user_name        text not null,
  items            jsonb not null,
  total            numeric(12,2) not null,
  delivery_address text not null default '',
  phone            text not null default '',
  payment_method   text not null default 'Cash on Delivery',
  status           text not null default 'Pending' check (status in ('Pending', 'Processing', 'Delivered', 'Cancelled')),
  cancel_reason    text,
  cancelled_by     text check (cancelled_by in ('admin', 'buyer')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz
);

create index if not exists orders_user_idx on public.orders(user_id);
create index if not exists farmer_products_farmer_idx on public.farmer_products(farmer_id);

-- =====================================================================
-- HELPERS
-- =====================================================================

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Create a profile automatically when someone signs up.
-- The role can only ever be buyer or farmer here; admins are promoted by hand (see bottom).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email, phone, address, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'address', ''),
    case when new.raw_user_meta_data->>'role' = 'farmer' then 'farmer' else 'buyer' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nobody except an admin may change a role
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null when the change is made from the SQL Editor or a server (never from a website visitor)
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'You cannot change your role';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_role on public.profiles;
create trigger protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- =====================================================================
-- PLACE AN ORDER (checked on the server: real prices, real stock)
-- p_items example: [{"productId": 3, "quantity": 2}]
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

  return v_order;
end;
$$;

-- =====================================================================
-- CANCEL AN ORDER (returns the items to stock)
-- Buyer: own order, only while Pending.  Admin: any Pending or Processing order.
-- =====================================================================

create or replace function public.cancel_order(p_order_id text, p_reason text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_order  public.orders;
  v_admin  boolean := public.is_admin();
  v_item   jsonb;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if not v_admin then
    if v_order.user_id is distinct from auth.uid() then raise exception 'This is not your order'; end if;
    if v_order.status <> 'Pending' then raise exception 'Only Pending orders can be cancelled by the buyer'; end if;
  elsif v_order.status not in ('Pending', 'Processing') then
    raise exception 'A % order cannot be cancelled', v_order.status;
  end if;

  for v_item in select * from jsonb_array_elements(v_order.items) loop
    update public.products
      set stock = stock + (v_item->>'quantity')::integer
      where id = (v_item->>'productId')::bigint;
  end loop;

  update public.orders
    set status = 'Cancelled',
        cancel_reason = coalesce(nullif(trim(p_reason), ''), 'No reason given'),
        cancelled_by = case when v_admin then 'admin' else 'buyer' end,
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- =====================================================================
-- ROW LEVEL SECURITY: who can see and change what
-- =====================================================================

alter table public.profiles        enable row level security;
alter table public.products        enable row level security;
alter table public.farmer_products enable row level security;
alter table public.orders          enable row level security;

-- profiles: you see yourself, the admin sees everyone
drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles update" on public.profiles;
create policy "profiles read"   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles update" on public.profiles for update using (id = auth.uid() or public.is_admin())
                                                   with check (id = auth.uid() or public.is_admin());

-- products: everyone can browse active ones; only the admin changes them
-- (stock changes by buyers go through place_order / cancel_order above)
drop policy if exists "products read"   on public.products;
drop policy if exists "products insert" on public.products;
drop policy if exists "products update" on public.products;
drop policy if exists "products delete" on public.products;
create policy "products read"   on public.products for select using (not archived or public.is_admin());
create policy "products insert" on public.products for insert with check (public.is_admin());
create policy "products update" on public.products for update using (public.is_admin());
create policy "products delete" on public.products for delete using (public.is_admin());

-- farmer submissions: a farmer sees and adds only their own; the admin reviews all
drop policy if exists "submissions read"   on public.farmer_products;
drop policy if exists "submissions insert" on public.farmer_products;
drop policy if exists "submissions update" on public.farmer_products;
drop policy if exists "submissions delete" on public.farmer_products;
create policy "submissions read"   on public.farmer_products for select using (farmer_id = auth.uid() or public.is_admin());
create policy "submissions insert" on public.farmer_products for insert with check (
  farmer_id = auth.uid() and status = 'pending'
  and exists (select 1 from public.profiles where id = auth.uid() and role = 'farmer'));
create policy "submissions update" on public.farmer_products for update using (public.is_admin());
create policy "submissions delete" on public.farmer_products for delete using (
  public.is_admin() or (farmer_id = auth.uid() and status = 'pending'));

-- orders: a buyer sees their own, the admin sees all. Buyers create orders only through place_order().
drop policy if exists "orders read"   on public.orders;
drop policy if exists "orders update" on public.orders;
create policy "orders read"   on public.orders for select using (user_id = auth.uid() or public.is_admin());
create policy "orders update" on public.orders for update using (public.is_admin());

-- =====================================================================
-- PERMISSIONS: let the API roles reach the tables (row level security above still decides who sees what)
-- =====================================================================

grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.farmer_products to authenticated;
grant select, update on public.orders to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.place_order(jsonb) to authenticated;
grant execute on function public.cancel_order(text, text) to authenticated;

-- =====================================================================
-- REALTIME: push changes to open browsers instantly
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array['orders', 'products', 'farmer_products', 'profiles'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- MAKE YOURSELF THE ADMIN (do this AFTER you registered on the site once)
-- Replace the email, then run just this line in the SQL Editor:
--
--   update public.profiles set role = 'admin' where email = 'your-email@example.com';
-- =====================================================================
