-- Run once in the Supabase SQL editor. Prints and Gallery keep their text labels.
begin;

create table if not exists public.art_collections (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and name <> ''),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  year integer check (year between 1 and 9999),
  cover_url text,
  sort_order integer not null default 0
);
create unique index if not exists art_collections_name on public.art_collections (lower(name));

alter table public.art_collections enable row level security;
revoke all on public.art_collections from anon, public;
grant select, insert, update, delete on public.art_collections to authenticated;
grant select on public.art_collections to service_role;
drop policy if exists "Studio manages collections" on public.art_collections;
create policy "Studio manages collections" on public.art_collections
  for all to authenticated using (true) with check (true);

alter table public.pieces add column if not exists collection_id uuid
  references public.art_collections(id) on delete set null
  check (collection_id is null or (kind = 'original' and status <> 'not-for-sale'));
create index if not exists pieces_collection_id_idx on public.pieces(collection_id);

-- Preserve earlier typed names, merging case variants. UUIDs keep legacy slugs unique.
insert into public.art_collections(name, slug)
select min(btrim(collection)), 'series-' || gen_random_uuid()::text
from public.pieces
where kind = 'original' and status <> 'not-for-sale' and collection_id is null
  and btrim(collection) <> ''
group by lower(btrim(collection))
on conflict do nothing;

update public.pieces p set collection_id = c.id, collection = null
from public.art_collections c
where p.kind = 'original' and p.status <> 'not-for-sale' and p.collection_id is null
  and lower(btrim(p.collection)) = lower(c.name);

notify pgrst, 'reload schema';
commit;
