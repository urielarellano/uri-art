"use client";

import { createContext, useContext } from "react";
import { mergeAttributes, Node, type Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { mediaUrl } from "@/lib/supabase/env";
import type { ArtChoice } from "../editor-actions";

/** Art by id, so the document only has to store the id. */
export const ArtContext = createContext<Map<string, ArtChoice>>(new Map());

/** An artwork in the editor, between paragraphs. */
export const ArtNode = Node.create({
  name: "artwork",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-art-id"),
        renderHTML: (attrs) => ({ "data-art-id": attrs.id }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-art-id]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(ArtBlock, { className: "art-block" }),
});

function ArtBlock({ node, editor, getPos, selected, deleteNode }: ReactNodeViewProps) {
  const art = useContext(ArtContext).get(node.attrs.id);
  const title = art ? art.title || "Untitled" : "Deleted artwork";
  const button = "rounded border border-neutral-300 bg-white px-2.5 py-1 hover:border-neutral-900";
  return (
    <NodeViewWrapper className={`rounded border p-3 ${selected ? "border-neutral-900" : "border-neutral-200"}`}>
      {art ? (
        <img
          src={mediaUrl(art.image_path)}
          alt={title}
          width={art.image_width ?? undefined}
          height={art.image_height ?? undefined}
          data-drag-handle
          className="mx-auto h-auto max-h-96 w-auto max-w-full cursor-grab bg-neutral-100"
        />
      ) : (
        <p className="text-base text-neutral-500">This artwork was deleted. It won&apos;t show in the post.</p>
      )}
      <div contentEditable={false} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-auto min-w-0 truncate">
          {title}
          {art && !art.published && <span className="text-amber-700"> · Draft, hidden until you publish it</span>}
        </span>
        <button type="button" aria-label={`Move ${title} up`} onClick={() => moveBlock(editor, getPos(), -1)} className={button}>
          ↑
        </button>
        <button type="button" aria-label={`Move ${title} down`} onClick={() => moveBlock(editor, getPos(), 1)} className={button}>
          ↓
        </button>
        <button type="button" onClick={() => addTextAfter(editor, getPos())} className={button}>
          Add text below
        </button>
        <button type="button" aria-label={`Remove ${title} from the post`} onClick={deleteNode} className={button}>
          Remove
        </button>
      </div>
    </NodeViewWrapper>
  );
}

/** Swap a block with the one before or after it. */
function moveBlock(editor: Editor, pos: number | undefined, step: -1 | 1) {
  if (pos === undefined) return;
  const { doc, tr } = editor.state;
  const index = doc.resolve(pos).index();
  const node = doc.child(index);
  if (index + step < 0 || index + step >= doc.childCount) return;
  const neighbor = doc.child(index + step);
  // The empty line at the very end is only there to type in.
  if (step === 1 && index + 2 === doc.childCount && neighbor.isTextblock && !neighbor.content.size) return;
  const target = step === -1 ? pos - neighbor.nodeSize : pos + neighbor.nodeSize;
  tr.delete(pos, pos + node.nodeSize).insert(target, node);
  tr.setSelection(NodeSelection.create(tr.doc, target)).scrollIntoView();
  editor.view.dispatch(tr);
}

/** Put the cursor in an empty paragraph below an artwork, adding one if needed. */
function addTextAfter(editor: Editor, pos: number | undefined) {
  if (pos === undefined) return;
  const { doc, schema, tr } = editor.state;
  const after = pos + doc.nodeAt(pos)!.nodeSize;
  const next = doc.nodeAt(after);
  if (!next?.isTextblock || next.content.size) tr.insert(after, schema.nodes.paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
  editor.view.dispatch(tr);
  editor.view.focus();
}

/** Insert artworks at the cursor: between paragraphs, or splitting one if the cursor is inside it. */
export function insertArt(editor: Editor, ids: string[]) {
  if (!ids.length) return;
  const { $from, to } = editor.state.selection;
  const paragraph = $from.depth ? $from.parent : null;
  let at: number | { from: number; to: number } = to;
  if (paragraph) {
    if (!paragraph.content.size) at = { from: $from.before(), to: $from.after() };
    else if ($from.parentOffset === 0) at = $from.before();
    else if ($from.parentOffset === paragraph.content.size) at = $from.after();
  }
  editor
    .chain()
    .insertContentAt(at, ids.map((id) => ({ type: "artwork", attrs: { id } })))
    .scrollIntoView()
    .run();
}
