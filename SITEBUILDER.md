# MiamiFiles SiteBuilder

The baseline is the working SiteBuilder on sic-production at 6356f14. This installation owns its own Supabase Auth users, roles, revisions, assets and deployment. No browser draft import or shared administrator list is used.

## Install locally

From the repository root, install the pinned CLI and frontend dependencies with Node 22 and Docker running.

```sh
npm ci
npm ci --prefix web
npx supabase start
npx supabase migration up --local
```

Check that the stack is miamifiles and that the API and database are on loopback ports 54321 and 54322. A fresh stack seeds automatically. For an existing migrated stack run the following. The seed skips an existing home page.

```sh
docker exec -i supabase_db_miamifiles psql -U postgres -v ON_ERROR_STOP=1 < supabase/seed.sql
```

For a fresh checkout without web/.env.local, create it with only the local public client settings. Check for exported VITE variables in the shell that could override this file before running Vite.

```sh
umask 077
npx supabase status -o env | sed -n -e 's/^API_URL=/VITE_SUPABASE_URL=/p' -e 's/^PUBLISHABLE_KEY=/VITE_SUPABASE_PUBLISHABLE_KEY=/p' > web/.env.local
npm run dev --prefix web
```

In local Studio create a confirmed email/password user and use the administrator SQL below with its local UUID. Keep accounts separate for every environment. Visit /login, /admin/pages and Edit homepage. Guided reviews a request before applying it. Autopilot applies the same two commands immediately to the unsaved preview. Try “Change my homepage headline to Discover Miami” or “Add an About section to my homepage.” Manual uses Puck to edit and rearrange blocks. Save Draft creates a revision. Publish requires confirmation. Restore as draft creates another revision and leaves the public snapshot intact until explicitly published.

## Hosted setup after Joshua approves

1. Verify the MiamiFiles project reference in the Supabase dashboard against the existing Cloudflare build URL. Confirm backups, migration history and absence of conflicting objects in public and sitebuilder_private. The CLI commands below use the pinned Supabase 3.6.0 from the repository root. Sign in with npx supabase login if necessary. Set MIAMIFILES_REF to the verified hosted reference. Do not use a default linked target.
2. Preview the migration. Stop on unexpected changes. Only 20261214213533_sitebuilder_foundation.sql should be pending on a fresh project. Apply after review.

```sh
npx supabase db push --remote="${MIAMIFILES_REF:?}" --skip-vault --dry-run
npx supabase db push --remote="${MIAMIFILES_REF:?}" --skip-vault
```

3. In that project's SQL Editor run the entire supabase/seed.sql once. Confirm the public schema is available through the Data API and sitebuilder_private is excluded. Verify the following returns one MiamiFiles homepage with matching pointers and snapshot.

```sql
select p.slug, s.title, p.draft_revision_id = p.published_revision_id as current,
       s.document = r.document as matches_snapshot
from public.pages p
join public.published_pages s on s.page_id = p.id
join public.page_revisions r on r.id = p.published_revision_id
where p.slug = 'home';
```

4. Enable email/password Auth. Confirm the Auth site URL matches the canonical MiamiFiles origin. Invite the intended administrator through Authentication → Users or select an existing verified user. Once confirmed, verify their identity and replace the placeholder with their **hosted** UUID. Run in the same SQL Editor and require exactly one returned row.

```sql
insert into sitebuilder_private.administrators(user_id)
select id from auth.users
where id = '<verified-user-uuid>'::uuid and email_confirmed_at is not null
on conflict (user_id) do update set user_id = excluded.user_id
returning user_id;
```

To revoke access delete that UUID from sitebuilder_private.administrators and sign out the user's sessions. Never assign roles using user-editable metadata or seed files.

5. Confirm Cloudflare supplies VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (sb_publishable_ prefix) at build time. Build from clean web/ sources with npm ci and npm run build. Never upload local dist or .env.local. The local build targets loopback. Keep web/wrangler.jsonc, Worker miamifiles-com and SPA routing intact. A GitHub push may trigger deployment. Obtain approval before pushing or deploying.
6. After release verify the homepage in a private window, direct /admin protection, administrator login, editing and sign-out. Use a disposable local stack for publish tests. For a frontend regression roll back to the previous Worker version. For a content regression restore the desired revision as a draft, review it and publish. Avoid resetting the hosted database.

## Repeatable upgrades and portability

- Keep authentication, authorization, revision operations, editor controls and migrations reusable. Keep the block registry in web/src/siteBuilder/config.tsx, public styles in web/src/App.css and initial content in supabase/seed.sql specific to each site. The brand in App.tsx and example headlines in GuidedMode.tsx are candidates for a small site configuration module. Preserve the HeadingBlock text property and AboutSection contract or adapt the commands together.
- For a new installation allocate a new project ID, free local ports, hosted project and deployment. Copy only reviewed source modules and migrations. Supply a new registry, assets, seed, domain, client variables and separately verified admins. Never copy local state, linked project files, secrets or database exports.
- Record the upstream revision and compare changes against that baseline before upgrading. Merge reusable changes selectively. Keep migration history append-only. Support existing block names and props across historical revisions before renaming or removing blocks. Test old revisions and new installs. Never reseed over edited content. Extract a shared package only when repeated changes justify versioning it.
- Run npm run lint --prefix web and npm run build --prefix web. Serve with npm run preview --prefix web. With Playwright MCP compare desktop and mobile against the previous homepage. Test logged-out, ordinary and admin access, undo, Guided approval, Manual field edits, draft isolation, publish confirmation, restoration and logout. Verify RLS and denied writes directly as ordinary users. Use separate browser sessions and disposable test accounts. Check the migration preview again before any approved release.

## RSS subscriptions

In Manual mode add **RSS subscriber** for a standalone feed, or select a subscription in any Vertical feed carousel column. RSS takes precedence over the selected Supabase feed and manual cards. The included demo uses fictional sample entries.

Register trusted public feeds in `web/src/siteBuilder/subscriptions.json` with a unique lowercase slug as `id`, a display `name`, and the final HTTPS feed `url` without redirects or secrets. This registry ships to the browser. Run these commands from web.

- `npm run rss:refresh` writes up to 50 entries per source to local Supabase public.feed_sources in feed order. Failed imports retain the previous snapshot.
- `npm run rss:watch` refreshes locally every 15 minutes while running. Open RSS components recheck snapshots every 15 minutes.
- `node --test scripts/rss.test.mjs` checks the parser.

Preview at /feed-preview.html?rss in Vite. The refresh script targets the local stack only. No hosted refresh is installed.

## Imported feeds

The local preview reads ordered card arrays from public.feed_sources. The local importer makes preview rows readable and the feed-images bucket public on loopback. The feed-originals bucket remains private and contains original photos and MiamiFiles data keyed by SHA-256. The migration creates private buckets and no content. Hosted MiamiFiles contains three hidden feeds and two private buckets. The public homepage does not display them.

From web, scripts/import-feeds.mjs accepts the prepared feed directory (photos.json, stories.json, filings.json and WebP files) and the extracted public source directory as positional arguments. Running it replaces local preview rows. Do not reset the local database or storage without backing up both. Git does not include imported content.

## Cloudflare branch previews

Use the web root directory, npm run build and npx wrangler preview in Previews Base. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY as build variables. The branch preview renders the saved site. For the populated local demo, run npm run dev from web with local Supabase running and open /feed-preview.html.
