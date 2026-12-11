import { mediaUrl } from "@/lib/supabase/env";

type Props = {
  post: { title: string; image_path: string | null; image_width: number | null; image_height: number | null };
};

/** A post's thumbnail at full width, on the post page. */
export function PostImage({ post }: Props) {
  if (!post.image_path) return null;
  return (
    <img
      src={mediaUrl(post.image_path)}
      alt=""
      width={post.image_width ?? undefined}
      height={post.image_height ?? undefined}
      className="my-8 h-auto max-h-[70vh] w-full bg-neutral-100 object-contain"
    />
  );
}
