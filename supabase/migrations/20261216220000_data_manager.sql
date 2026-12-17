create table public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('parcel-map','developers','photos','stories','news','filings','subscriptions')),
  position_index int check (position_index >= 0),
  original jsonb,
  item jsonb not null check (jsonb_typeof(item)='object' and octet_length(item::text)<250000),
  version uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  unique(source,position_index),
  check ((original is null)=(position_index is null))
);
alter table public.content_drafts enable row level security;
revoke all on public.content_drafts from anon,authenticated;
grant select,insert,update,delete on public.content_drafts to authenticated;
create policy manage_content on public.content_drafts for all to authenticated
using ((select public.is_site_admin())) with check ((select public.is_site_admin()));

create function public.publish_content(draft_id uuid, expected_version uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  d public.content_drafts%rowtype;
  f public.feed_sources%rowtype;
  items jsonb;
begin
  if not public.is_site_admin() then raise exception 'Administrator required'; end if;
  select * into d from public.content_drafts where id=draft_id and version=expected_version for update;
  if not found then raise exception 'Draft changed. Reload before publishing.'; end if;
  if coalesce(btrim(d.item->>'title'),'')='' then raise exception 'Title required'; end if;
  insert into public.feed_sources(id,cards,visible) values(d.source,'[]',d.source <> 'subscriptions') on conflict(id) do nothing;
  select * into strict f from public.feed_sources where id=d.source for update;
  if d.position_index is null then
    items:=f.cards || jsonb_build_array(d.item);
  else
    if (f.cards->d.position_index) is distinct from d.original then raise exception 'Published record changed. Reload before publishing.'; end if;
    items:=jsonb_set(f.cards,array[d.position_index::text],d.item,false);
  end if;
  if d.source='parcel-map' and (select count(*) from jsonb_array_elements(items) x where x->>'id'=d.item->>'id')<>1 then
    raise exception 'Location ID must be unique';
  end if;
  update public.feed_sources set cards=items,updated_at=now() where id=d.source;
  delete from public.content_drafts where id=draft_id;
end $$;
revoke execute on function public.publish_content(uuid,uuid) from public,anon;
grant execute on function public.publish_content(uuid,uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('editor-media','editor-media',false,8388608,array['image/jpeg','image/png','image/webp']);
create policy editor_media_insert on storage.objects for insert to authenticated
with check (bucket_id='editor-media' and (select public.is_site_admin()));
create policy editor_media_read on storage.objects for select to authenticated
using (bucket_id='editor-media' and (select public.is_site_admin()));
create policy published_media_read on storage.objects for select to anon,authenticated
using (bucket_id='editor-media' and exists (
  select 1 from public.feed_sources f where f.visible and f.cards @> jsonb_build_array(jsonb_build_object('media',storage.objects.name))
));
