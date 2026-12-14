import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ImageField } from "@/components/admin/image-field";
import { PostBody } from "@/components/post-body";
import { PostImage } from "@/components/post-image";
import { requireAdmin } from "@/lib/auth";
import { mediaUrl } from "@/lib/supabase/env";
import { deletePost, removePostImage, resyncPost, setPostImage } from "../actions";
import { PostSettingsForm } from "./post-settings-form";

export default function EditPostPage({ params }: PageProps<"/admin/posts/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      <PostEditor params={params} />
    </Suspense>
  );
}

async function PostEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: post } = await supabase
    .from("posts")
    .select(
      "id, title, slug, excerpt, published, content_html, source_doc_id, synced_at, image_path, thumb_path, image_width, image_height, image_position",
    )
    .eq("id", id)
    .maybeSingle();
  if (!post) notFound();

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link href="/admin/writing" className="text-neutral-500 hover:text-neutral-900">← All posts</Link>
        <div className="flex items-center gap-5">
          {post.published ? (
            <Link href={`/writing/${post.slug}`} className="underline">View on site</Link>
          ) : (
            <span className="text-neutral-500">Draft</span>
          )}
          <ConfirmDelete
            action={deletePost.bind(null, post.id)}
            label="Delete post"
            confirmText="Are you sure you want to delete this post? Its thumbnail and imported images are removed too. The Google Doc itself is not touched."
          />
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm">Thumbnail</h2>
        <ImageField
          folder="post-thumbs"
          currentUrl={post.thumb_path ? mediaUrl(post.thumb_path) : null}
          save={setPostImage.bind(null, post.id)}
          remove={removePostImage.bind(null, post.id)}
        />
      </section>

      <PostSettingsForm post={post} />

      {post.source_doc_id && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-600">
          <form action={resyncPost}>
            <input type="hidden" name="id" value={post.id} />
            <button type="submit" className="btn-secondary">Re-sync from Google Doc</button>
          </form>
          <a
            href={`https://docs.google.com/document/d/${post.source_doc_id}/edit`}
            target="_blank"
            rel="noopener"
            className="underline"
          >
            Open the doc
          </a>
          {post.synced_at && <span>Last synced {new Date(post.synced_at).toLocaleString()}</span>}
        </div>
      )}

      <section>
        <h2 className="mb-4 text-xs uppercase tracking-widest text-neutral-500">Preview</h2>
        <article className="rounded border border-neutral-200 px-5 py-8 sm:px-10">
          {post.image_position !== "below" && <PostImage post={post} />}
          <h1 className="post-title">{post.title}</h1>
          {post.image_position === "below" && <PostImage post={post} />}
          <PostBody html={post.content_html} />
        </article>
      </section>
    </div>
  );
}
