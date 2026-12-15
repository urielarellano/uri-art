import { Suspense } from "react";
import Link from "next/link";
import { Collapsible } from "@/components/admin/collapsible";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ImageField } from "@/components/admin/image-field";
import { requireAdmin } from "@/lib/auth";
import { normalizeHomeSections } from "@/lib/home-sections";
import { seriesToPickItem, toLibraryItem } from "@/lib/library";
import { formatPostDate } from "@/lib/posts";
import { mediaUrl } from "@/lib/supabase/env";
import { deleteNowEntry, removeCurrentImage, removeLinkPreview, setCurrentImage, setLinkPreview } from "./home/actions";
import { CurrentForm } from "./home/current-form";
import { HomeLayout } from "./home/home-layout";
import { ReactionsForm } from "./home/reactions-form";

const loading = <p className="text-sm text-neutral-500">Loading…</p>;

/** Site-wide settings, each in a section that opens and closes (and remembers which). */
export default function AdminHomePage() {
  return (
    <div className="flex flex-col">
      <h1 className="mb-2 text-xl">Home</h1>
      <Collapsible id="home-layout" title="Home page sections" defaultOpen>
        <Suspense fallback={loading}>
          <SettingsEditor part="layout" />
        </Suspense>
      </Collapsible>
      <Collapsible id="current" title="Current thing">
        <Suspense fallback={loading}>
          <CurrentEditor />
        </Suspense>
      </Collapsible>
      <Collapsible id="now-log" title="Now log">
        <Suspense fallback={loading}>
          <NowLogEditor />
        </Suspense>
      </Collapsible>
      <Collapsible id="reactions" title="Reactions">
        <Suspense fallback={loading}>
          <SettingsEditor part="reactions" />
        </Suspense>
      </Collapsible>
      <Collapsible id="link-preview" title="Link preview image">
        <Suspense fallback={loading}>
          <LinkPreviewEditor />
        </Suspense>
      </Collapsible>
    </div>
  );
}

async function SettingsEditor({ part }: { part: "layout" | "reactions" }) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("site_settings").select("reaction_emojis, home_sections").eq("id", 1).maybeSingle();
  if (error || !data) {
    return (
      <p className="text-sm text-red-700">
        Not set up yet: the site_settings table is missing (see supabase/schema.sql).
      </p>
    );
  }
  return part === "layout" ? (
    <HomeLayout sections={normalizeHomeSections(data.home_sections)} />
  ) : (
    <ReactionsForm emojis={data.reaction_emojis ?? []} />
  );
}

async function CurrentEditor() {
  const { supabase } = await requireAdmin();
  const [withLinks, posts, art, series] = await Promise.all([
    supabase.from("current_note").select("title, body, image_path, post_id, artwork_id, series_id, link_label").eq("id", 1).single(),
    supabase
      .from("posts")
      .select("id, title, thumb_path, published, created_at, published_at, series_items(series(title))")
      .order("updated_at", { ascending: false }),
    supabase
      .from("artworks")
      .select("id, title, thumb_path, published, created_at, category, made_on, series_items(series(title))")
      .order("created_at", { ascending: false }),
    supabase.from("series").select("id, title, cover_path, published, created_at").order("title"),
  ]);
  // Before the settings SQL adds the art and series link columns: post links only.
  const note: { title: string; body: string; image_path: string | null; post_id: string | null; artwork_id?: string | null; series_id?: string | null; link_label?: string } | null =
    withLinks.data ?? (await supabase.from("current_note").select("title, body, image_path, post_id").eq("id", 1).single()).data;
  if (!note) return <p className="text-sm text-red-700">Couldn&apos;t load the current thing.</p>;
  const link = note.post_id ? `post:${note.post_id}` : note.artwork_id ? `art:${note.artwork_id}` : note.series_id ? `series:${note.series_id}` : "";
  const options = [
    ...(posts.data ?? []).map((p) => toLibraryItem("post", p)),
    ...(art.data ?? []).map((a) => toLibraryItem("art", a)),
    ...(series.data ?? []).map(seriesToPickItem),
  ];

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm">Image (optional)</h2>
        <ImageField
          folder="home"
          currentUrl={note.image_path ? mediaUrl(note.image_path) : null}
          save={setCurrentImage}
          remove={removeCurrentImage}
        />
      </section>
      <CurrentForm note={{ ...note, link_label: note.link_label ?? "" }} link={link} options={options} />
    </div>
  );
}

/** One entry per day the current thing was saved, shown on /now. Entries can be removed here. */
async function NowLogEditor() {
  const { supabase } = await requireAdmin();
  const { data: entries, error } = await supabase
    .from("now_entries")
    .select("id, created_at, title, body, image_path")
    .order("created_at", { ascending: false });
  if (error) {
    return (
      <p className="text-sm text-red-700">
        Not set up yet: the now_entries table is missing (see supabase/schema.sql).
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-neutral-500">
        A small dated journal of the current thing, shown on{" "}
        <Link href="/now" className="underline underline-offset-4">
          /now
        </Link>
        . Every save of the current thing updates today&apos;s entry (one per day, the last save of the day; days change at
        midnight UTC). Earlier days stay as they were.
      </p>
      {entries.length ? (
        <ul className="flex flex-col divide-y divide-neutral-200 border-y border-neutral-200">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-start gap-4 py-3">
              {entry.image_path ? (
                <img src={mediaUrl(entry.image_path)} alt="" className="h-14 w-14 shrink-0 bg-neutral-100 object-cover" />
              ) : (
                <span aria-hidden="true" className="h-14 w-14 shrink-0 bg-neutral-100" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm text-neutral-500">{formatPostDate(entry.created_at)}</p>
                {entry.title && <p className="truncate">{entry.title}</p>}
                {entry.body && <p className="line-clamp-2 text-sm text-neutral-600">{entry.body}</p>}
              </div>
              <ConfirmDelete
                action={deleteNowEntry.bind(null, entry.id)}
                label="Remove"
                confirmText="Remove this entry from the Now log? This can't be undone."
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">No entries yet.</p>
      )}
    </div>
  );
}

/**
 * The picture shown when someone shares the home page, or a page without its
 * own picture, in a message or post. Art and post pages use their own image.
 */
async function LinkPreviewEditor() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("site_settings").select("og_image_path").eq("id", 1).maybeSingle();
  if (error) {
    return (
      <p className="text-sm text-red-700">
        {error.code === "42703"
          ? "Not set up yet: run supabase/2026-12-link-preview.sql in the Supabase SQL editor."
          : `Couldn't load: ${error.message}`}
      </p>
    );
  }
  const url = data?.og_image_path ? mediaUrl(data.og_image_path) : null;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-neutral-500">
        Shown when someone shares a link to the home page, or to Art, Writing, About or Now, in a message or post (iMessage,
        Instagram DMs, Discord, X…). Art and writing pages show their own picture instead. The image is cropped from the
        middle to the preview shape (wide, 1200×630), so pick one that still works with its edges trimmed. Apps keep old
        previews for a while, so a change can take days to show where a link was already shared.
      </p>
      <ImageField folder="site" kind="link-preview" currentUrl={url} save={setLinkPreview} remove={removeLinkPreview} />
      {/* Roughly how a shared link looks in most apps. */}
      <div>
        <p className="mb-2 text-xs text-neutral-500">Preview</p>
        <div className="max-w-sm overflow-hidden rounded-lg border border-neutral-200">
          {url ? (
            <img src={url} alt="" className="aspect-[1200/630] w-full object-cover" />
          ) : (
            <div className="flex aspect-[1200/630] w-full items-center justify-center bg-neutral-100 text-xs text-neutral-500">
              No image: apps show just the text
            </div>
          )}
          <div className="px-3 py-2 text-sm">
            <p className="text-xs text-neutral-500">urielarellano.com</p>
            <p className="font-medium">Uri</p>
            <p className="text-neutral-600">Drawings, paintings and writing.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
