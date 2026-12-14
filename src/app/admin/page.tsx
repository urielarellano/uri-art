import { Suspense } from "react";
import { ImageField } from "@/components/admin/image-field";
import { requireAdmin } from "@/lib/auth";
import { mediaUrl } from "@/lib/supabase/env";
import { removeCurrentImage, setCurrentImage } from "./home/actions";
import { CurrentForm } from "./home/current-form";

export default function AdminHomePage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl">Home page: current thing</h1>
      <p className="text-sm text-neutral-500">The box at the top of the home page. Leave it empty to hide it.</p>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <CurrentEditor />
      </Suspense>
    </div>
  );
}

async function CurrentEditor() {
  const { supabase } = await requireAdmin();
  const [{ data: note }, { data: posts }] = await Promise.all([
    supabase.from("current_note").select("title, body, image_path, post_id").eq("id", 1).single(),
    supabase.from("posts").select("id, title, published").order("updated_at", { ascending: false }),
  ]);
  if (!note) return <p className="text-sm text-red-700">Couldn&apos;t load the current thing.</p>;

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
      <CurrentForm note={note} posts={posts ?? []} />
    </div>
  );
}
