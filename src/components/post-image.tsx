import { mediaUrl } from "@/lib/supabase/env";

type Props = {
  post: { title: string; image_path: string | null; image_width: number | null; image_height: number | null };
};

/**
 * A post's thumbnail, first thing on the post page. Like art, it's at most as
 * wide as the text and as tall as most of the screen.
 */
export function PostImage({ post }: Props) {
  if (!post.image_path) return null;
  return (
    <img
      src={mediaUrl(post.image_path)}
      alt=""
      width={post.image_width ?? undefined}
      height={post.image_height ?? undefined}
      className="mx-auto mb-8 block h-auto max-h-[70vh] w-auto max-w-full bg-neutral-100"
    />
  );
}
