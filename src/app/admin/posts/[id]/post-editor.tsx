"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { DateTimeInput } from "@/components/admin/date-time-input";
import { LibraryPicker } from "@/components/admin/library-picker";
import { LocalTime } from "@/components/admin/local-time";
import { DraftSaver, type Keep, type SaveResult } from "@/lib/draft-saver";
import { artIdsIn, cleanDoc, sameContent, type PostContent, type PostDoc } from "@/lib/post-doc";
import type { ArtChoice, PublishResult, VersionInfo } from "../editor-actions";
import { ArtContext, ArtNode, insertArt } from "./art-node";
import { PostHistory } from "./post-history";

export type EditorActions = {
  save: (postId: string, content: PostContent, revision: number, keep: Keep) => Promise<SaveResult>;
  publish: (postId: string, content: PostContent, revision: number, schedule?: string | null) => Promise<PublishResult>;
  unpublish: (postId: string) => Promise<{ error?: string }>;
  listVersions: (postId: string) => Promise<VersionInfo[]>;
  getVersion: (versionId: string) => Promise<PostContent | null>;
  /** A page of art, newest first, starting after `offset` pieces. */
  getArtPage: (offset: number) => Promise<{ items: ArtChoice[]; hasMore: boolean }>;
  /** Specific artworks, for ones in the post that aren't on a loaded page. */
  getArtByIds: (ids: string[]) => Promise<ArtChoice[]>;
};

type Props = {
  postId: string;
  draft: PostContent;
  revision: number;
  /** What visitors see (or will, if scheduled); null if the post isn't published. */
  live: PostContent | null;
  /** When a scheduled post goes live (ISO); null if it isn't scheduled. */
  scheduledFor: string | null;
  art: ArtChoice[];
  /** More art than `art` holds (it's loaded a page at a time). */
  artHasMore: boolean;
  /** How many pieces of `art` came from paging (the rest are ones already in the post). */
  artPaged: number;
  actions: EditorActions;
};

// Only paragraphs and bold for now. To allow more, turn it on here and add it
// to lib/post-doc.ts and components/art-post.tsx.
const EXTENSIONS = [
  StarterKit.configure({
    blockquote: false,
    bulletList: false,
    code: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    italic: false,
    link: false,
    listItem: false,
    listKeymap: false,
    orderedList: false,
    strike: false,
    underline: false,
  }),
  ArtNode,
  Placeholder.configure({ placeholder: "Write something, or add art…" }),
];

/** The editor needs at least one paragraph to type in. */
const forEditor = (doc: PostDoc): PostDoc =>
  doc.content.length ? doc : { type: "doc", content: [{ type: "paragraph" }] };

function show(editor: Editor, body: PostDoc) {
  editor.commands.setContent(forEditor(body), { emitUpdate: false });
}

export function PostEditor({ postId, draft, revision, live, scheduledFor, art: initialArt, artHasMore, artPaged, actions }: Props) {
  const [saver] = useState(
    () =>
      new DraftSaver({
        key: `post-draft:${postId}`,
        content: draft,
        revision,
        save: (content, rev, keep) => actions.save(postId, content, rev, keep),
        storage: () => window.localStorage,
      }),
  );
  const status = useSyncExternalStore(saver.subscribe, saver.getStatus, saver.getStatus);
  const backup = useSyncExternalStore(saver.subscribe, saver.getBackup, () => null);
  const [backupHandled, setBackupHandled] = useState(false);

  const [content, setContent] = useState(saver.latest);
  const [art, setArt] = useState(initialArt);
  const [moreArt, setMoreArt] = useState({ hasMore: artHasMore, paged: artPaged });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; ok?: string }>({});
  const [historyKey, setHistoryKey] = useState(0);
  // The "go live at" picker, and the time picked in it.
  const [scheduling, setScheduling] = useState(false);
  const [scheduleAt, setScheduleAt] = useState<string | null>(null);

  const artById = useMemo(() => new Map(art.map((a) => [a.id, a])), [art]);
  const { getArtPage, getArtByIds, listVersions } = actions;
  /** Adds pieces not in the list yet, at the end or (new uploads) at the front. */
  const mergeArt = useCallback((incoming: ArtChoice[], atFront = false) => {
    setArt((current) => {
      const known = new Set(current.map((a) => a.id));
      const fresh = incoming.filter((a) => !known.has(a.id));
      if (!fresh.length) return current;
      return atFront ? [...fresh, ...current] : [...current, ...fresh];
    });
  }, []);
  const refreshArt = useCallback(async () => {
    // Pieces uploaded meanwhile (in another tab) show up at the top. Keep the old list if this fails.
    await getArtPage(0).then(({ items }) => mergeArt(items, true), () => {});
  }, [getArtPage, mergeArt]);
  const loadMoreArt = useCallback(async () => {
    const { items, hasMore } = await getArtPage(moreArt.paged);
    mergeArt(items);
    setMoreArt({ hasMore, paged: moreArt.paged + items.length });
  }, [getArtPage, mergeArt, moreArt.paged]);
  const loadVersions = useCallback(() => listVersions(postId), [listVersions, postId]);

  // Art in the post (including after restoring an older version) must be known to draw it, even if it's not on a loaded page.
  const usedArtKey = artIdsIn(content.body).join(",");
  useEffect(() => {
    const known = new Set(art.map((a) => a.id));
    const missing = usedArtKey ? usedArtKey.split(",").filter((id) => !known.has(id)) : [];
    if (missing.length) void getArtByIds(missing).then((items) => mergeArt(items), () => {});
  }, [usedArtKey, art, getArtByIds, mergeArt]);

  const edit = (change: Partial<PostContent>) => {
    const next = { ...saver.latest, ...change };
    setContent(next);
    setMessage({});
    saver.change(next);
  };

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: forEditor(draft.body),
    immediatelyRender: false,
    editorProps: { attributes: { class: "art-post min-h-64 outline-none", "aria-label": "Post text" } },
    onCreate: ({ editor }) => {
      // The editor is rebuilt when you leave the page and come back. Start from
      // the newest text then, not from what the page first loaded with.
      show(editor, saver.latest.body);
      editor.commands.setTextSelection(editor.state.doc.content.size);
    },
    onUpdate: ({ editor }) => edit({ body: cleanDoc(editor.getJSON()) }),
  });

  // Save when leaving: closing or switching tabs, or going to another page.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void saver.flush();
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (saver.dirty) e.preventDefault(); // "Leave site? Changes may not be saved."
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      void saver.flush();
    };
  }, [saver]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage({});
    try {
      await task();
    } catch {
      setMessage({ error: "That didn't work. Check your connection and try again." });
    }
    setBusy(false);
    setHistoryKey((k) => k + 1);
  };

  const saveDraft = () =>
    run(async () => {
      if (await saver.flush("new")) setMessage({ ok: "Draft saved. You can go back to it from the history below." });
    });

  /** Replace everything in the editor. The text it replaces goes to the history. */
  const restore = (next: PostContent) =>
    run(async () => {
      if (saver.dirty && !(await saver.flush())) {
        setMessage({ error: "Couldn't save the current text first, so nothing was restored. Try again." });
        return;
      }
      setContent(next);
      if (editor) show(editor, next.body);
      saver.change(next);
      if (await saver.flush("previous")) setMessage({ ok: "Restored." });
    });

  /** `schedule`: "now", an ISO time, or nothing to keep the post's date. */
  const publish = (schedule?: string) => {
    const at = schedule && schedule !== "now" ? new Date(schedule).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    const question = at
      ? `${scheduledFor ? "Move this post to" : "Schedule this post for"} ${at}? It appears on the site then, and the draft history is cleared.`
      : schedule === "now"
        ? "Publish this post now instead of at its scheduled time? The draft history is cleared."
        : scheduledFor
          ? "Save these changes to the scheduled post? It still goes live at its time, and the draft history is cleared."
          : live
            ? "Publish these changes? The draft history is cleared."
            : "Publish this post? Everyone can see it, and the draft history is cleared.";
    if (!confirm(question)) return;
    void run(() =>
      saver.enqueue(async () => {
        const sent = saver.latest;
        const result = await actions.publish(postId, sent, saver.revision, schedule);
        if (result.content && result.revision) {
          // The server fills in the URL name and trims the title. Take that
          // over, unless something was typed in the meantime.
          if (sameContent(saver.latest, sent)) {
            saver.replace(result.content);
            setContent(result.content);
          }
          saver.markSaved(result.content, result.revision);
          setMessage({ ok: at ? "Scheduled." : scheduledFor && !schedule ? "Saved to the scheduled post." : "Published." });
          setScheduling(false);
        } else {
          if (result.revision) saver.markSaved(sent, result.revision);
          setMessage({ error: result.error ?? "Couldn't publish. Try again." });
        }
      }),
    );
  };

  const unpublish = () => {
    const question = scheduledFor
      ? "Unschedule this post? It stays here as a draft."
      : "Take this post off the site? It stays here as a draft.";
    if (!confirm(question)) return;
    void run(async () => {
      const result = await actions.unpublish(postId);
      setMessage(result.error ? result : { ok: scheduledFor ? "Unscheduled. It's a draft again." : "Unpublished. It's a draft again." });
    });
  };

  const restoreVersion = (versionId: string) =>
    void actions.getVersion(versionId).then(
      (version) => (version ? restore(version) : setMessage({ error: "That version no longer exists." })),
      () => setMessage({ error: "Couldn't load that version. Try again." }),
    );

  const differsFromLive = !live || !sameContent(content, live);

  return (
    <div className="flex flex-col gap-10">
      {backup && !backupHandled && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded border border-amber-600 bg-amber-50 p-4 text-sm">
          <p className="min-w-0 flex-1 basis-60">
            This browser has text for this post that was never saved, probably from a lost connection.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBackupHandled(true);
              void restore(backup);
            }}
            className="btn-secondary bg-white"
          >
            Restore it
          </button>
          <button type="button" onClick={() => setBackupHandled(true)} className="underline">
            Ignore
          </button>
        </div>
      )}

      <div>
        <input
          value={content.title}
          onChange={(e) => edit({ title: e.target.value })}
          placeholder="Title"
          aria-label="Title"
          className="w-full text-3xl outline-none placeholder:text-neutral-400"
        />
        <textarea
          value={content.excerpt}
          onChange={(e) => edit({ excerpt: e.target.value })}
          rows={1}
          placeholder="Short summary (optional, shown in the post list)"
          aria-label="Short summary"
          className="mt-2 block min-h-[1lh] w-full resize-none field-sizing-content text-neutral-600 outline-none placeholder:text-neutral-400"
        />

        <div className="sticky top-0 z-10 my-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-neutral-200 bg-white py-3 text-sm">
          <BoldButton editor={editor} />
          <button type="button" onClick={() => setPicking(true)} disabled={!editor} className="btn-secondary">
            Add art
          </button>
          <span role="status" className="ml-auto">
            {status.state === "saving" && <span className="text-neutral-500">Saving…</span>}
            {(status.state === "unsaved" || status.state === "error") && (
              <span className="text-amber-700">Changes unsaved</span>
            )}
            {status.state === "saved" && (
              <span className="text-neutral-500">{live && differsFromLive ? "Saved, not published yet" : "Saved"}</span>
            )}
          </span>
          <button type="button" onClick={saveDraft} disabled={busy} className="btn-save">
            Save draft
          </button>
          {!live && (
            <button type="button" onClick={() => setScheduling(!scheduling)} disabled={busy} className="btn-secondary">
              Schedule…
            </button>
          )}
          <button type="button" onClick={() => publish()} disabled={busy || !differsFromLive} className="btn">
            {live ? "Publish changes" : "Publish"}
          </button>
          {scheduling && (
            <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2">
              <span>Go live at</span>
              <DateTimeInput
                defaultValue={scheduledFor}
                onChange={setScheduleAt}
                aria-label="Go live at"
                className="field py-1"
              />
              <button
                type="button"
                onClick={() => scheduleAt && publish(scheduleAt)}
                disabled={busy || !scheduleAt}
                className="btn"
              >
                {scheduledFor ? "Move" : "Schedule"}
              </button>
              <button type="button" onClick={() => setScheduling(false)} className="underline">
                Cancel
              </button>
              <span className="text-xs text-neutral-500">Your computer&apos;s time zone.</span>
            </div>
          )}
          <div role="alert" className="basis-full empty:hidden">
            {status.error && (
              <p className="text-red-700">
                Couldn&apos;t save: {status.error} Trying again every few seconds. Your text is kept in this browser.
              </p>
            )}
            {status.otherCopyKept && (
              <p className="text-amber-700">
                This post was also edited in another tab or device. That copy is in the history below.
              </p>
            )}
            {message.error && <p className="text-red-700">{message.error}</p>}
            {message.ok && <p className="text-green-700">{message.ok}</p>}
          </div>
        </div>

        <ArtContext value={artById}>
          <EditorContent editor={editor} />
        </ArtContext>
      </div>

      <section className="flex flex-col gap-4 border-t border-neutral-200 pt-8">
        <label className="flex flex-col gap-1 text-sm">
          URL name (optional, made from the title if empty)
          <input value={content.slug} onChange={(e) => edit({ slug: e.target.value })} className="field" />
        </label>
        {scheduledFor && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Scheduled to go live <LocalTime iso={scheduledFor} />.
            </span>
            <button type="button" onClick={() => publish("now")} disabled={busy} className="btn-secondary">
              Publish now
            </button>
            <button
              type="button"
              onClick={() => {
                setScheduleAt(null);
                setScheduling(true);
              }}
              disabled={busy}
              className="btn-secondary"
            >
              Change time
            </button>
          </div>
        )}
        {live && (
          <button type="button" onClick={unpublish} disabled={busy} className="btn-secondary self-start">
            {scheduledFor ? "Unschedule" : "Unpublish"}
          </button>
        )}
      </section>

      <PostHistory
        load={loadVersions}
        refreshKey={historyKey}
        published={Boolean(live)}
        onRestorePublished={() => live && void restore(live)}
        onRestore={restoreVersion}
      />

      {picking && editor && (
        <LibraryPicker
          title="Add art"
          action="Add to post"
          items={art}
          refresh={refreshArt}
          hasMore={moreArt.hasMore}
          dateFilter="year"
          onLoadMore={loadMoreArt}
          onClose={() => setPicking(false)}
          onPick={(picked) => {
            setPicking(false);
            insertArt(editor, picked.map((a) => a.id));
          }}
        />
      )}
    </div>
  );
}

function BoldButton({ editor }: { editor: Editor | null }) {
  const bold = useEditorState({ editor, selector: ({ editor }) => editor?.isActive("bold") ?? false });
  return (
    <button
      type="button"
      aria-label="Bold"
      title="Bold (Ctrl+B)"
      aria-pressed={Boolean(bold)}
      disabled={!editor}
      onMouseDown={(e) => e.preventDefault()} // Keep the text selected.
      onClick={() => editor?.chain().focus().toggleBold().run()}
      className={`btn-secondary w-9 font-bold ${bold ? "bg-neutral-900 text-white" : ""}`}
    >
      B
    </button>
  );
}
