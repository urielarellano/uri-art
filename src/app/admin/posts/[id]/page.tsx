import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { LocalTime } from "@/components/admin/local-time";
import { SeriesMembership } from "@/components/admin/series-membership";
import { ThumbnailField } from "@/components/admin/thumbnail-field";
import { PostBody } from "@/components/post-body";
import { PostImage } from "@/components/post-image";
import { requireAdmin } from "@/lib/auth";
import { artIdsIn, cleanContent, type PostContent } from "@/lib/post-doc";
import { isScheduled } from "@/lib/publish-time";
import { ITEM_SERIES, seriesOfAdmin } from "@/lib/series-admin";
import { getThumbnailOptions } from "@/lib/thumbnails";
import { deletePost, removePostImage, resyncPost, setPostImage, setPostImageFrom } from "../actions";
import { getArtByIds, getArtPage, getVersion, listVersions, publishPost, saveDraft, unpublishPost } from "../editor-actions";
import { PostEditor } from "./post-editor";
import { PostSettingsForm } from "./post-settings-form";

export default function EditPostPage({ params }: PageProps<"/admin/posts/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      <EditPost params={params} />
    </Suspense>
  );
}

async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  // All the page's queries at once, instead of one after another.
  const [{ data: post }, { data: draft, error: draftError }, { data: series }, thumbnailOptions, firstArtPage] = await Promise.all([
    supabase
      .from("posts")
      .select(
        `id, title, slug, excerpt, published, published_at, content_html, source_doc_id, synced_at, image_path, thumb_path, image_width, image_height, body, ${ITEM_SERIES}`,
      )
      .eq("id", id)
      .maybeSingle(),
    // Posts written in the admin have a working copy; Google Doc posts don't.
    supabase.from("post_drafts").select("title, slug, excerpt, body, revision").eq("post_id", id).maybeSingle(),
    supabase.from("series").select("id, title").order("title"),
    getThumbnailOptions(supabase, id),
    getArtPage(0),
  ]);
  if (!post) notFound();
  // The art already in the post has to be known too, even if it's not on the first page.
  const usedArt = draft ? artIdsIn(cleanContent(draft as unknown as PostContent).body) : [];
  const loadedIds = new Set(firstArtPage.items.map((a) => a.id));
  const missingArt = usedArt.filter((artId) => !loadedIds.has(artId));
  const artChoices = missingArt.length ? [...firstArtPage.items, ...(await getArtByIds(missingArt))] : firstArtPage.items;
  if (draftError) return <p className="text-sm text-red-700">Couldn&apos;t load this post: {draftError.message}</p>;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link href="/admin/writing" className="text-neutral-500 hover:text-neutral-900">← All posts</Link>
        <div className="flex items-center gap-5">
          {isScheduled(post) ? (
            <span className="text-neutral-500">
              Goes live <LocalTime iso={post.published_at!} />
            </span>
          ) : post.published ? (
            <Link href={`/writing/${post.slug}`} className="underline">View on site</Link>
          ) : (
            <span className="text-neutral-500">Draft</span>
          )}
          <ConfirmDelete
            action={deletePost.bind(null, post.id)}
            label="Delete post"
            confirmText={
              draft
                ? "Are you sure you want to delete this post? Its text, history and thumbnail are removed. The artworks in it are kept."
                : "Are you sure you want to delete this post? Its thumbnail and imported images are removed too. The Google Doc itself is not touched."
            }
          />
        </div>
      </div>

      <ThumbnailField
        help="Shown in the writing list and at the top of the post's page. Saves right away."
        currentPath={post.thumb_path}
        folder="post-thumbs"
        options={thumbnailOptions}
        upload={setPostImage.bind(null, post.id)}
        pick={setPostImageFrom.bind(null, post.id)}
        remove={removePostImage.bind(null, post.id)}
      />

      <SeriesMembership item={{ kind: "post", id: post.id }} current={seriesOfAdmin(post.series_items)} series={series ?? []} />

      {draft ? (
        <PostEditor
          postId={post.id}
          draft={cleanContent(draft as unknown as PostContent)}
          revision={draft.revision}
          scheduledFor={isScheduled(post) ? post.published_at : null}
          live={post.published ? cleanContent({ ...post, excerpt: post.excerpt ?? "" } as PostContent) : null}
          art={artChoices}
          artHasMore={firstArtPage.hasMore}
          artPaged={firstArtPage.items.length}
          actions={{
            save: saveDraft,
            publish: publishPost,
            unpublish: unpublishPost,
            listVersions,
            getVersion,
            getArtPage,
            getArtByIds,
          }}
        />
      ) : (
        <>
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
              <PostImage post={post} />
              <h1 className="post-title">{post.title}</h1>
              <PostBody html={post.content_html} />
            </article>
          </section>
        </>
      )}
    </div>
  );
}
