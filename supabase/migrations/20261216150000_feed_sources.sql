create table public.feed_sources (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  cards jsonb not null check (jsonb_typeof(cards) = 'array'),
  visible boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.feed_sources enable row level security;
revoke all on public.feed_sources from anon, authenticated;
grant select on public.feed_sources to anon, authenticated;
grant all on public.feed_sources to service_role;
create policy visible_feeds on public.feed_sources for select to anon, authenticated using (visible);
create policy admin_feed_preview on public.feed_sources for select to authenticated using (public.is_site_admin());
insert into storage.buckets(id,name,public) values
  ('feed-images','feed-images',false),
  ('feed-originals','feed-originals',false);
