begin;
create table public.studio_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor uuid not null,
  session_id uuid not null,
  event text not null,
  path text not null,
  details jsonb not null
);
create index studio_events_period on public.studio_events(created_at,id);
alter table public.studio_events enable row level security;
revoke all on public.studio_events from public, anon, authenticated;
grant select on public.studio_events to authenticated;
grant insert, select, delete on public.studio_events to service_role;
create policy "Studio reads events" on public.studio_events for select to authenticated using (true);

create table public.studio_sales (
  id uuid primary key default gen_random_uuid(),
  sold_on date not null,
  item text not null check (length(trim(item)) between 1 and 120),
  usd numeric(12,2) not null check (usd > 0)
);
alter table public.studio_sales enable row level security;
revoke all on public.studio_sales from public, anon, authenticated;
grant select, insert, delete on public.studio_sales to authenticated;
create policy "Studio manages sales" on public.studio_sales for all to authenticated using (true) with check (true);
commit;
