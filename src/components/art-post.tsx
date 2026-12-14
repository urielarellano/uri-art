import { toViewerItems, type ArtItem } from "@/lib/art";
import { isEmptyParagraph, type Inline, type PostDoc } from "@/lib/post-doc";
import { mediaUrl } from "@/lib/supabase/env";
import { ArtViewer, ViewerLink } from "./art/art-viewer";

/**
 * A post written in the admin: text with artworks in between. Clicking an
 * artwork opens the viewer, which goes through this post's artworks only.
 * `art` holds the post's published artworks in order; others are left out.
 */
export function ArtPost({ doc, art }: { doc: PostDoc; art: ArtItem[] }) {
  const byId = new Map(art.map((a) => [a.id, a]));
  const firstUsed = doc.content.findIndex((block) => !isEmptyParagraph(block));
  return (
    <ArtViewer items={toViewerItems(art)}>
      <div className="art-post">
        {doc.content.slice(Math.max(0, firstUsed)).map((block, i) => {
          if (block.type === "paragraph") {
            return (
              <p key={i} className="mx-auto max-w-2xl">
                {block.content?.map((inline, j) => <InlineText key={j} inline={inline} />)}
              </p>
            );
          }
          const piece = byId.get(block.attrs.id);
          if (!piece) return null;
          return (
            <figure key={i} className="art-block">
              <ViewerLink
                artId={piece.id}
                href={`/art/${piece.slug}`}
                // Never wider than the text, like the art pages.
                className="mx-auto block w-fit max-w-full cursor-zoom-in sm:max-w-2xl"
              >
                <img
                  src={mediaUrl(piece.image_path)}
                  alt={piece.title || "Untitled"}
                  width={piece.image_width ?? undefined}
                  height={piece.image_height ?? undefined}
                  loading={i > 1 ? "lazy" : undefined}
                  className="h-auto max-h-[85svh] w-auto max-w-full bg-neutral-100"
                />
              </ViewerLink>
              {piece.title && <figcaption className="mt-2 text-center text-sm text-neutral-500">{piece.title}</figcaption>}
            </figure>
          );
        })}
      </div>
    </ArtViewer>
  );
}

function InlineText({ inline }: { inline: Inline }) {
  if (inline.type === "hardBreak") return <br />;
  return inline.marks?.some((m) => m.type === "bold") ? <strong>{inline.text}</strong> : inline.text;
}
