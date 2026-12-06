-- Production checklist: one row per piece to make for an order, so orders with
-- several designs show which pieces are already printed and which are left.
create table public.order_production_pieces (
  id uuid primary key default gen_random_uuid(),
  business_id bigint not null references public.businesses(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid,
  product_name text,
  label text not null check (char_length(label) between 1 and 200),
  position integer not null default 0,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create index order_production_pieces_order_idx on public.order_production_pieces (order_id, position);
create index order_production_pieces_business_idx on public.order_production_pieces (business_id);

-- A piece always belongs to the same business as its order.
create function public.enforce_production_piece_business()
returns trigger language plpgsql security definer set search_path = public as $$
declare order_business_id bigint;
begin
  select business_id into order_business_id from public.orders where id = new.order_id for share;
  if order_business_id is null or order_business_id <> new.business_id then
    raise exception 'Production piece business must match its order';
  end if;
  return new;
end $$;

create trigger order_production_pieces_enforce_business
before insert or update of business_id, order_id on public.order_production_pieces
for each row execute function public.enforce_production_piece_business();

alter table public.order_production_pieces enable row level security;
grant select, insert, update, delete on public.order_production_pieces to authenticated;

create policy "Business members manage production pieces" on public.order_production_pieces for all to authenticated
using (exists (select 1 from public.user_businesses ub where ub.business_id = order_production_pieces.business_id and ub.user_id = (select auth.uid())))
with check (exists (select 1 from public.user_businesses ub where ub.business_id = order_production_pieces.business_id and ub.user_id = (select auth.uid())));

-- Trigger-only function: never callable through the API.
revoke execute on function public.enforce_production_piece_business() from public, anon, authenticated;
