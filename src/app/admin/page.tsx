import { Suspense } from "react";
import { Collapsible } from "@/components/admin/collapsible";
import { ImageField } from "@/components/admin/image-field";
import { requireAdmin } from "@/lib/auth";
import { normalizeHomeSections } from "@/lib/home-sections";
import { seriesToPickItem, toLibraryItem } from "@/lib/library";
import { mediaUrl } from "@/lib/supabase/env";
import { removeCurrentImage, setCurrentImage } from "./home/actions";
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
      <Collapsible id="reactions" title="Reactions">
        <Suspense fallback={loading}>
          <SettingsEditor part="reactions" />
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
        Not set up yet: run supabase/add-site-settings.sql in the Supabase SQL editor, then reload.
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
      .select("id, title, thumb_path, published, created_at, published_at, series(title)")
      .order("updated_at", { ascending: false }),
    supabase
      .from("artworks")
      .select("id, title, thumb_path, published, created_at, category, made_on, series(title)")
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
