import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { Render } from "@puckeditor/core/rsc";
import type { Session } from "@supabase/supabase-js";
import {
  errorMessage, isAdministrator, listPages, loadPage, loadPublishedPage,
  publishRevision, saveDraft, supabase, type Page, type Revision, type RevisionInput,
} from "./siteBuilder/database";
import { config } from "./siteBuilder/config";
import "./SiteBuilder.css";

const App = lazy(() => import("./App"));

// Capture the callback type before Supabase consumes the URL fragment.
const callbackType = new URLSearchParams(location.hash.slice(1)).get("type");
const needsPassword = callbackType === "invite" || callbackType === "recovery";

function PasswordSetup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.updateUser({ password });
      if (result.error) setError(result.error.message);
      else window.location.replace("/admin");
    } catch {
      setError("Could not save your password. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="builder-card">
      <h1>Set your MiamiFiles password</h1>
      <form className="builder-form" onSubmit={submit}>
        <label>New password <input type="password" name="password" autoComplete="new-password" minLength={12} required /></label>
        <label>Confirm password <input type="password" name="confirm" autoComplete="new-password" minLength={12} required /></label>
        <p>Use at least 12 characters.</p>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>Save password</button>
      </form>
    </section>
  );
}

function Login() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const { error: failure } = await supabase.auth.signInWithPassword({
        email: String(form.get("email")),
        password: String(form.get("password")),
      });
      if (failure) setError("Sign-in failed. Check your email and password and try again.");
    } catch {
      setError("Could not reach the sign-in service.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="builder-card">
      <h1>SiteBuilder sign in</h1>
      <form className="builder-form" onSubmit={signIn}>
        <label>Email <input name="email" type="email" autoComplete="username" required /></label>
        <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p><a href="/">View public site</a></p>
    </section>
  );
}

function PageList() {
  const [pages, setPages] = useState<Page[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    listPages().then((result) => { if (active) setPages(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  return (
    <section className="builder-card">
      <h1>Pages</h1>
      {error ? <p role="alert">The page list could not be loaded.</p> : !pages ? (
        <p role="status">Loading pages…</p>
      ) : pages.length === 0 ? <p>No pages are configured.</p> : (
        <ul className="builder-revisions">
          {pages.map((page) => (
            <li key={page.id}>
              <a href={`/admin/pages/${page.id}`}>Edit {page.slug === "home" ? "homepage" : page.slug}</a>
              <span>{page.published_revision_id ? "Published" : "Unpublished"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PageEditor({ pageId }: { pageId: string }) {
  const [page, setPage] = useState<Page>();
  const [draft, setDraft] = useState<RevisionInput>();
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [editorVersion, setEditorVersion] = useState(0);
  const [dialog, setDialog] = useState<"publish" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const saved = revisions.find(({ id }) => id === page?.draft_revision_id);
  const dirty = Boolean(draft && (
    !saved || draft.title !== saved.title || draft.description !== saved.description ||
    JSON.stringify(draft.document) !== JSON.stringify(saved.document)
  ));

  useEffect(() => {
    let active = true;
    loadPage(pageId).then(({ page: result, revisions: history }) => {
      if (!active) return;
      const head = history.find(({ id }) => id === result.draft_revision_id);
      setPage(result);
      setRevisions(history);
      setDraft(head ?? { title: "", description: "", document: { root: { props: {} }, content: [] } });
    }).catch(() => { if (active) setError("The page could not be loaded."); });
    return () => { active = false; };
  }, [pageId]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function editDraft(change: Partial<RevisionInput>) {
    setDraft((current) => current && ({ ...current, ...change }));
    setStatus("");
  }

  async function save(input: RevisionInput, message: string, replaceCanvas = false) {
    if (!page || busy) return;
    setBusy(true);
    setStatus("");
    setError("");
    const normalized = { ...input, title: input.title.trim() };
    try {
      const revisionId = await saveDraft(page.id, page.draft_revision_id, normalized);
      let created: Revision = { ...normalized, id: revisionId, created_at: new Date().toISOString(), author_id: null };
      try {
        const { revisions: history } = await loadPage(page.id);
        created = history.find(({ id }) => id === revisionId) ?? created;
        setRevisions(history);
      } catch {
        setRevisions((history) => [created, ...history]);
      }
      setPage({ ...page, draft_revision_id: revisionId });
      setDraft(created);
      if (replaceCanvas) setEditorVersion((version) => version + 1);
      setStatus(message);
      setDialog(null);
    } catch (failure) {
      setDialog(null);
      setError(errorMessage(failure, "Could not save the draft. Your edits are still in the editor."));
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!page?.draft_revision_id || dirty || busy) return;
    setBusy(true);
    setStatus("");
    setError("");
    try {
      await publishRevision(page.id, page.draft_revision_id);
      setPage({ ...page, published_revision_id: page.draft_revision_id });
      setStatus("Published. The public site now shows this revision.");
    } catch (failure) {
      setError(errorMessage(failure, "Could not publish. Check your connection and try again."));
    } finally {
      setDialog(null);
      setBusy(false);
    }
  }

  if (!page || !draft) return <p className="builder-card" role={error ? "alert" : "status"}>{error || "Loading draft…"}</p>;

  const publication = !page.published_revision_id ? "Unpublished" :
    page.published_revision_id === page.draft_revision_id ? "Published revision is current" :
      "Published revision has a newer saved draft";

  return (
    <App
      key={editorVersion}
      data={draft.document}
      blocked={busy || dialog !== null}
      onChange={(document) => editDraft({ document })}
      toolbar={
        <section className="builder-toolbar" aria-label="Page settings and publishing">
          <form className="builder-metadata" onSubmit={(event) => {
            event.preventDefault();
            if (dirty) void save(draft, "Draft saved.");
          }}>
            <label>Page title <input value={draft.title} required maxLength={200} disabled={busy || dialog !== null}
              onChange={(event) => editDraft({ title: event.target.value })} /></label>
            <label>Meta description <input value={draft.description} maxLength={500} disabled={busy || dialog !== null}
              onChange={(event) => editDraft({ description: event.target.value })} /></label>
            <button disabled={busy || dialog !== null || !dirty || !draft.title.trim()}>Save Draft</button>
            <button type="button" className="builder-primary" disabled={busy || dialog !== null || dirty || !saved ||
              page.published_revision_id === saved.id} onClick={() => setDialog("publish")}>Publish</button>
          </form>
          <div className="builder-toolbar-row">
            <p>{publication} · {dirty ? "Unsaved changes" : "Draft saved"}</p>
            <details>
              <summary>Revision history</summary>
              <ul className="builder-revisions">
                {revisions.map((item) => (
                  <li key={item.id}>
                    <span>{item.title} · {new Date(item.created_at).toLocaleString()}
                      {item.id === page.draft_revision_id ? " · Current draft" : ""}
                      {item.id === page.published_revision_id ? " · Published" : ""}</span>
                    <button disabled={busy || dirty || dialog !== null || item.id === page.draft_revision_id}
                      onClick={() => void save(item, "Revision restored as a new draft.", true)}>Restore as draft</button>
                  </li>
                ))}
              </ul>
            </details>
          </div>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
          {dialog && (
            <section className="builder-confirm" aria-labelledby="builder-confirm-heading">
              <h2 id="builder-confirm-heading">Publish saved revision?</h2>
              <p>Visitors will see the saved revision of “{draft.title}”.</p>
              <button disabled={busy} className="builder-primary" onClick={() => void publish()}>Confirm publish</button>
              <button disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
            </section>
          )}
        </section>
      }
    />
  );
}

function PublicPage({ slug }: { slug: string }) {
  const [content, setContent] = useState<RevisionInput | null>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadPublishedPage(slug).then((result) => { if (active) setContent(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (!content) return;
    document.title = content.title;
    const description = document.querySelector('meta[name="description"]') ?? document.createElement("meta");
    description.setAttribute("name", "description");
    description.setAttribute("content", content.description);
    if (!description.isConnected) document.head.append(description);
  }, [content]);

  if (content) return <main className="miami-files"><Render config={config} data={content.document} /></main>;
  return <main className="builder-public-message" role={failed ? "alert" : "status"}>
    {failed ? "The website is temporarily unavailable." : content === null ? "This page is not published." : "Loading page…"}
  </main>;
}

function MapPreview(){
  const columns=structuredClone(config.components.CarouselColumns.defaultProps!);
  for(const key of ["left","middle","right"]) columns[key][0].props.id="preview-"+key;
  return <Render config={config} data={{root:{},content:[
    {type:"ParcelMap",props:{...config.components.ParcelMap.defaultProps,id:"preview-map"}},
    {type:"CarouselColumns",props:{...columns,id:"preview-columns"}}
  ]}}/>;
}

const DataManager=lazy(()=>import("./DataManager"));

function Administration({ path }: { path: string }) {
  const [session, setSession] = useState<Session | null>();
  const [access, setAccess] = useState<{ userId: string; allowed: boolean }>();
  const [error, setError] = useState("");
  const userId = session?.user.id;

  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener?.data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    isAdministrator().then((allowed) => {
      if (!active) return;
      setAccess({ userId, allowed });
      if (allowed && !needsPassword && path === "/login") window.location.replace("/admin");
    }).catch(() => { if (active) setError("Administrator access could not be checked."); });
    return () => { active = false; };
  }, [userId, path]);

  async function signOut() {
    const { error: failure } = (await supabase?.auth.signOut({ scope: "local" })) ?? {};
    if (failure) setError("Could not sign out. Try again.");
  }

  if (!supabase) return <main className="builder-card">Set the Supabase URL and publishable key to open SiteBuilder.</main>;
  if (error) return <main className="builder-card" role="alert">{error}</main>;
  if (session === undefined || (userId && access?.userId !== userId)) {
    return <main className="builder-card" role="status">Checking administrator access…</main>;
  }
  if (!session) return path === "/login" ? <Login /> :
    <main className="builder-card"><h1>Administrator sign-in required</h1><a href="/login">Sign in</a></main>;
  if (!access?.allowed) return <main className="builder-card">
    <h1>Administrator access required</h1><button onClick={() => void signOut()}>Sign out</button>
  </main>;

  const editId = /^\/admin\/pages\/([0-9a-f-]{36})$/i.exec(path)?.[1];
  return (
    <>
      <nav className="builder-nav" aria-label="Administration">
        <a href="/admin/pages">Pages</a>
        <a href="/admin/data">Data Manager</a>
        <a href="/admin/map-preview">Map preview</a>
        <a href="/admin/password">Set password</a>
        <a href="/" target="_blank" rel="noreferrer">Public site</a>
        <button onClick={() => void signOut()}>Sign out</button>
      </nav>
      {needsPassword || path === "/admin/password" ? <PasswordSetup /> : path === "/admin/map-preview" ? <MapPreview/> : path === "/admin/data" ? <Suspense fallback={<p>Loading…</p>}><DataManager/></Suspense> : editId ? <Suspense fallback={<p>Loading editor…</p>}><PageEditor key={editId} pageId={editId} /></Suspense> : <PageList />}
    </>
  );
}

export default function SiteBuilder() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  if (path === "/login" || /^\/admin(?:\/|$)/.test(path)) return <Administration path={path} />;
  const slug = path === "/" ? "home" : path.slice(1);
  return <PublicPage slug={slug} />;
}
