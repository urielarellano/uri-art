import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUploadedImagePath } from "@/lib/images/paths";
import { toLibraryItem, type LibraryItem } from "@/lib/library";
import { MEDIA_BUCKET } from "@/lib/supabase/env";

/**
 * The thumbnail of a series or post is either its own upload, or the picture of
 * an artwork or (other) post. In that case both point at the same files.
 */

/** Call when picture files are deleted, so no series or post keeps pointing at them. */
export async function clearThumbnailsUsing(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const deleted = paths.filter((p): p is string => Boolean(p));
  if (!deleted.length) return;
  await Promise.all([
    supabase.from("series").update({ cover_path: null }).in("cover_path", deleted),
    supabase
      .from("posts")
      .update({ image_path: null, thumb_path: null, image_width: null, image_height: null })
      .in("thumb_path", deleted),
  ]);
}

/** Delete the file if it was uploaded for a series. Pictures of artworks and posts are left alone. */
export async function deleteUploadedCover(supabase: SupabaseClient, path: string | null | undefined) {
  if (isUploadedImagePath(path, "series-covers")) await supabase.storage.from(MEDIA_BUCKET).remove([path]);
}

/** Art and posts with a picture that a post could use, newest first. */
export async function getThumbnailOptions(supabase: SupabaseClient, exceptPostId: string): Promise<LibraryItem[]> {
  const fields = "id, title, thumb_path, published, created_at, series_items(series(title))";
  const [art, posts] = await Promise.all([
    supabase
      .from("artworks")
      .select(`${fields}, category, made_on`)
      .not("thumb_path", "is", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("posts")
      .select(`${fields}, published_at`)
      .not("thumb_path", "is", null)
      .neq("id", exceptPostId)
      .order("created_at", { ascending: false }),
  ]);
  const error = art.error ?? posts.error;
  if (error) throw new Error(error.message);
  return [
    ...(art.data ?? []).map((a) => toLibraryItem("art", a)),
    ...(posts.data ?? []).map((p) => toLibraryItem("post", p)),
  ];
}
