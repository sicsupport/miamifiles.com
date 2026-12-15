create schema sitebuilder_private;
revoke all on schema sitebuilder_private from public;
grant usage on schema sitebuilder_private to authenticated;

-- A separate installation owns one website.
create table public.site_settings (
  id boolean primary key default true check (id),
  name text not null,
  domain text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table sitebuilder_private.administrators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table sitebuilder_private.administrators enable row level security;

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  site_id boolean not null default true references public.site_settings(id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120 and slug not in ('admin', 'login')),
  draft_revision_id uuid,
  published_revision_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.page_revisions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 500),
  document jsonb not null check ((
    jsonb_typeof(document) = 'object'
    and jsonb_typeof(document -> 'root') = 'object'
    and jsonb_typeof(document -> 'content') = 'array'
    and octet_length(document::text) <= 1048576
  ) is true),
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (page_id, id)
);
alter table public.pages
  add foreign key (id, draft_revision_id) references public.page_revisions(page_id, id),
  add foreign key (id, published_revision_id) references public.page_revisions(page_id, id);
create index page_revisions_history on public.page_revisions(page_id, created_at desc);

-- This projection is the only page content exposed to visitors.
create table public.published_pages (
  page_id uuid primary key references public.pages(id),
  slug text not null unique,
  title text not null,
  description text not null,
  document jsonb not null,
  published_at timestamptz not null default now()
);

create function sitebuilder_private.is_administrator() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from sitebuilder_private.administrators where user_id = (select auth.uid())
  );
$$;

alter table public.site_settings enable row level security;
alter table public.pages enable row level security;
alter table public.page_revisions enable row level security;
alter table public.published_pages enable row level security;
revoke all on public.site_settings, public.pages, public.page_revisions, public.published_pages
  from public, anon, authenticated;
grant select on public.site_settings, public.pages, public.page_revisions to authenticated;
grant select (slug, title, description, document, published_at) on public.published_pages to anon, authenticated;

create policy site_admin_read_settings on public.site_settings
  for select to authenticated using ((select sitebuilder_private.is_administrator()));
create policy site_admin_read_pages on public.pages
  for select to authenticated using ((select sitebuilder_private.is_administrator()));
create policy site_admin_read_revisions on public.page_revisions
  for select to authenticated using ((select sitebuilder_private.is_administrator()));
create policy read_published_snapshot on public.published_pages
  for select to anon, authenticated using (true);

create function public.is_site_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select sitebuilder_private.is_administrator(); $$;

create function sitebuilder_private.save_page_draft(
  target_page uuid, expected_revision uuid, new_title text, new_description text, new_document jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  current_revision uuid;
  saved_revision uuid;
begin
  if not sitebuilder_private.is_administrator() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select draft_revision_id into current_revision from public.pages where id = target_page for update;
  if not found then raise exception 'Page not found' using errcode = 'P0002'; end if;
  if current_revision is distinct from expected_revision then
    raise exception 'The draft revision changed' using errcode = '40001';
  end if;

  insert into public.page_revisions (page_id, title, description, document, author_id)
    values (target_page, btrim(new_title), new_description, new_document, auth.uid())
    returning id into saved_revision;
  update public.pages set draft_revision_id = saved_revision, updated_at = now() where id = target_page;
  return saved_revision;
end;
$$;

create function public.save_page_draft(
  target_page uuid, expected_revision uuid, new_title text, new_description text, new_document jsonb
) returns uuid
language sql security invoker set search_path = ''
as $$
  select sitebuilder_private.save_page_draft(target_page, expected_revision, new_title, new_description, new_document);
$$;

create function sitebuilder_private.publish_page_revision(target_page uuid, expected_revision uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  page public.pages%rowtype;
begin
  if not sitebuilder_private.is_administrator() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into page from public.pages where id = target_page for update;
  if not found then raise exception 'Page not found' using errcode = 'P0002'; end if;
  if expected_revision is null or page.draft_revision_id is distinct from expected_revision then
    raise exception 'The draft revision changed' using errcode = '40001';
  end if;
  if page.published_revision_id = expected_revision then return; end if;

  insert into public.published_pages (page_id, slug, title, description, document)
    select page.id, page.slug, revision.title, revision.description, revision.document
    from public.page_revisions as revision
    where revision.id = expected_revision and revision.page_id = target_page
  on conflict (page_id) do update set
    slug = excluded.slug, title = excluded.title, description = excluded.description,
    document = excluded.document, published_at = now();

  update public.pages set published_revision_id = expected_revision, updated_at = now() where id = target_page;
end;
$$;

create function public.publish_page_revision(target_page uuid, expected_revision uuid)
returns void
language sql security invoker set search_path = ''
as $$ select sitebuilder_private.publish_page_revision(target_page, expected_revision); $$;

revoke execute on all functions in schema sitebuilder_private from public, anon, authenticated;
grant execute on function sitebuilder_private.is_administrator(),
  sitebuilder_private.save_page_draft(uuid, uuid, text, text, jsonb),
  sitebuilder_private.publish_page_revision(uuid, uuid) to authenticated;
revoke execute on function public.is_site_admin(),
  public.save_page_draft(uuid, uuid, text, text, jsonb),
  public.publish_page_revision(uuid, uuid) from public, anon, authenticated;
grant execute on function public.is_site_admin(),
  public.save_page_draft(uuid, uuid, text, text, jsonb),
  public.publish_page_revision(uuid, uuid) to authenticated;
