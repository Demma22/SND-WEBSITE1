-- Run in the Supabase SQL editor. Existing photos stay in their original storage paths.
begin;
create table if not exists public.sketchbooks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and length(name) between 1 and 120),
  created_at timestamptz not null default now()
);
create unique index if not exists sketchbooks_name on public.sketchbooks(lower(name));

-- Legacy pages point to their original piece. New uploads need no shop metadata.
create table if not exists public.sketchbook_pages (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.sketchbooks(id) on delete set null,
  position integer not null check (position > 0),
  piece_id uuid unique references public.pieces(id) on delete cascade,
  url text,
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  check ((piece_id is not null and url is null) or
    (piece_id is null and url is not null and url like 'https://%' and
     width is not null and width > 0 and height is not null and height > 0))
);
create index if not exists sketchbook_pages_order on public.sketchbook_pages(book_id,position);

alter table public.sketchbooks enable row level security;
alter table public.sketchbook_pages enable row level security;
revoke all on public.sketchbooks, public.sketchbook_pages from anon, public;
grant select, insert, update, delete on public.sketchbooks, public.sketchbook_pages to authenticated;
grant select on public.sketchbooks, public.sketchbook_pages to service_role;
drop policy if exists "Manage sketchbooks" on public.sketchbooks;
create policy "Manage sketchbooks" on public.sketchbooks for all to authenticated using (true) with check (true);
drop policy if exists "Manage pages" on public.sketchbook_pages;
create policy "Manage pages" on public.sketchbook_pages for all to authenticated using (true) with check (true);

-- Migrate only the two original volumes. Clear their old labels so reruns
-- cannot recreate removed books or reset manually arranged pages.
insert into public.sketchbooks(name)
select distinct 'Sketchbook ' || right(btrim(collection),1)
from public.pieces where status='not-for-sale' and lower(btrim(collection)) in ('volume 1','volume 2')
on conflict do nothing;
insert into public.sketchbook_pages(book_id,position,piece_id,created_at)
select b.id, row_number() over(partition by b.id order by p.sort_order desc,p.year desc,lower(p.title),p.slug),
       p.id,p.created_at
from public.pieces p join public.sketchbooks b
  on lower(b.name) = 'sketchbook ' || right(btrim(p.collection),1)
where p.status='not-for-sale' and lower(btrim(p.collection)) in ('volume 1','volume 2')
on conflict(piece_id) do nothing;
update public.pieces p set collection=null where p.status='not-for-sale'
  and lower(btrim(p.collection)) in ('volume 1','volume 2')
  and exists(select 1 from public.sketchbook_pages s where s.piece_id=p.id);

-- Update all positions together, rejecting stale or duplicate page lists.
create or replace function public.order_sketchbook(target_book uuid, ordered_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  perform 1 from public.sketchbooks where id=target_book for update;
  if not found or cardinality(ordered_ids) is distinct from
    (select count(*) from public.sketchbook_pages where book_id=target_book)
  then raise exception 'Pages changed. Reopen the sketchbook and try again.'; end if;
  update public.sketchbook_pages p set position=o.pos
    from unnest(ordered_ids) with ordinality o(id,pos)
    where p.book_id=target_book and p.id=o.id;
  get diagnostics changed = row_count;
  if changed <> cardinality(ordered_ids) then raise exception 'Invalid page order.'; end if;
end $$;
revoke all on function public.order_sketchbook(uuid,uuid[]) from public,anon;
grant execute on function public.order_sketchbook(uuid,uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
