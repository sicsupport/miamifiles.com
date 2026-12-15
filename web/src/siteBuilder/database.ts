import { createClient } from "@supabase/supabase-js";
import type { Data } from "@puckeditor/core";
import { isPageData } from "./drafts";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key?.startsWith("sb_publishable_")
  ? createClient(url, key)
  : null;

export interface RevisionInput {
  title: string;
  description: string;
  document: Data;
}

export interface Revision extends RevisionInput {
  id: string;
  created_at: string;
  author_id: string | null;
}

export interface Page {
  id: string;
  slug: string;
  draft_revision_id: string | null;
  published_revision_id: string | null;
}

function client() {
  if (!supabase) throw new Error("Configure the local Supabase connection first.");
  return supabase;
}

function revision(value: Revision): Revision {
  if (!isPageData(value.document)) {
    throw new Error("This revision contains unsupported page data.");
  }
  return value;
}

export async function isAdministrator() {
  const { data, error } = await client().rpc("is_site_admin");
  if (error) throw error;
  return data === true;
}

export async function listPages(): Promise<Page[]> {
  const { data, error } = await client().from("pages")
    .select("id,slug,draft_revision_id,published_revision_id").order("slug");
  if (error) throw error;
  return data;
}

export async function loadPage(pageId: string) {
  const { data: page, error } = await client().from("pages")
    .select("id,slug,draft_revision_id,published_revision_id").eq("id", pageId).single();
  if (error) throw error;
  const { data, error: revisionError } = await client().from("page_revisions")
    .select("id,title,description,document,created_at,author_id")
    .eq("page_id", pageId).order("created_at", { ascending: false });
  if (revisionError) throw revisionError;
  return { page, revisions: data.map(revision) };
}

export async function saveDraft(pageId: string, base: string | null, input: RevisionInput): Promise<string> {
  const { data, error } = await client().rpc("save_page_draft", {
    target_page: pageId,
    expected_revision: base,
    new_title: input.title,
    new_description: input.description,
    new_document: input.document,
  });
  if (error) throw error;
  return data;
}

export async function publishRevision(pageId: string, revisionId: string) {
  const { error } = await client().rpc("publish_page_revision", {
    target_page: pageId,
    expected_revision: revisionId,
  });
  if (error) throw error;
}

export async function loadPublishedPage(slug: string): Promise<RevisionInput | null> {
  const { data, error } = await client().from("published_pages")
    .select("title,description,document").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (data && !isPageData(data.document)) throw new Error("The published page could not be rendered.");
  return data;
}

export function errorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "code" in error && error.code === "40001") {
    return "Another session changed this draft. Your edits are still here. Copy them before reopening the page to load the latest revision.";
  }
  return fallback;
}
