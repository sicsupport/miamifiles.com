-- Bootstrap once. Never replace a site's existing editorial work.
do $bootstrap$
declare
  homepage uuid;
  initial_revision uuid;
begin
  insert into public.site_settings(name, domain) values ('MiamiFiles', 'miamifiles.com')
    on conflict (id) do nothing;
  insert into public.pages(slug) values ('home') on conflict (slug) do nothing returning id into homepage;
  if homepage is null then return; end if;

  insert into public.page_revisions(page_id, title, description, document)
  values (homepage, 'MiamiFiles', 'Discover the people, places, ideas, and stories of Miami.',
    $document${
  "root": {
    "props": {}
  },
  "content": [
    {
      "type": "Masthead",
      "props": {
        "id": "Masthead-home",
        "brand": "MiamiFiles",
        "tagline": "Discover. Connect. Share.",
        "login": "Log in"
      }
    },
    {
      "type": "HeadingBlock",
      "props": {
        "id": "HeadingBlock-home",
        "text": "Welcome to MiamiFiles",
        "body": "Discover the people, places, ideas, and stories of Miami.",
        "action": "Explore"
      }
    },
    {
      "type": "Featured",
      "props": {
        "id": "Featured-home",
        "heading": "Featured",
        "category": "COMMUNITY",
        "title": "Discover Miami",
        "summary": "A place to explore local stories, resources, projects, and the people making things happen.",
        "link": "Explore more →",
        "introduction": "Explore MiamiFiles",
        "body": "A growing collection of content and resources for our community."
      }
    },
    {
      "type": "Footer",
      "props": {
        "id": "Footer-home",
        "text": "MiamiFiles · Discover something new."
      }
    }
  ]
}$document$::jsonb)
  returning id into initial_revision;
  update public.pages set draft_revision_id = initial_revision, published_revision_id = initial_revision where id = homepage;
  insert into public.published_pages(page_id, slug, title, description, document)
    select homepage, 'home', title, description, document from public.page_revisions where id = initial_revision;
end;
$bootstrap$;
