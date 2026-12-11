-- Optional pin for a home delivery: a Google Maps link or coordinates the owner pastes.
alter table public.orders add column if not exists delivery_location text;
