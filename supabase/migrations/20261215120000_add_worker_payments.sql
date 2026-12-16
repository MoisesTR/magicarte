-- Daily pay to helpers, so Finanzas can show what is left after paying people.
create table public.worker_payments (
  id uuid primary key default gen_random_uuid(),
  business_id bigint not null references public.businesses(id) on delete cascade,
  worker_name text not null check (length(trim(worker_name)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

create index worker_payments_business_paid_on_idx on public.worker_payments (business_id, paid_on desc);

alter table public.worker_payments enable row level security;

create policy "Users access own business worker payments" on public.worker_payments
  for all to authenticated
  using (exists (select 1 from public.user_businesses ub where ub.business_id = worker_payments.business_id and ub.user_id = auth.uid()))
  with check (exists (select 1 from public.user_businesses ub where ub.business_id = worker_payments.business_id and ub.user_id = auth.uid()));
