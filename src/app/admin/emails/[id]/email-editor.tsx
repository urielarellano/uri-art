"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EmailPreview } from "@/components/admin/email-preview";
import { LibraryPicker } from "@/components/admin/library-picker";
import { ART_CAPTION, NAME_TOKEN, newBlockId, resolveWeeklyBlocks, type EmailBlock, type WeeklyItem } from "@/lib/email/blocks";
import { IMAGE_ACCEPT, readableImage } from "@/lib/images/heic";
import { uploadImageSet } from "@/lib/images/upload";
import { mediaUrl } from "@/lib/supabase/env";
import {
  deleteEmail,
  listEmailPieces,
  listWeeklyItems,
  setWeeklyHeld,
  saveEmail,
  scheduleEmail,
  sendNow,
  sendTestEmail,
  unscheduleEmail,
  type EmailPiece,
} from "../email-actions";

type Props = {
  id: string;
  initialSubject: string;
  initialPreheader: string;
  initialBlocks: EmailBlock[];
  status: "draft" | "scheduled";
  /** Set for the weekly update: whether it's on hold, and when it next goes out. */
  weekly: { held: boolean; nextLabel: string } | null;
  /** When scheduled: "Thu, Dec 24, 2026, 9:30 AM" in the email time zone. */
  scheduledLabel: string;
  timezone: string;
  footer: string;
  fallbackName: string;
  siteUrl: string;
  previewName: string;
  subscriberCount: number;
};

type PickerMode = "piece" | "art-image" | null;

const BLOCK_NAMES: Record<EmailBlock["type"], string> = {
  text: "Text",
  heading: "Heading",
  image: "Image",
  piece: "Piece card",
  divider: "Divider",
  weekly: "This week's new art and writing",
};

export function EmailEditor(props: Props) {
  const { id, status, weekly, scheduledLabel, timezone, footer, fallbackName, siteUrl, previewName, subscriberCount } = props;
  const router = useRouter();
  const [subject, setSubject] = useState(props.initialSubject);
  const [preheader, setPreheader] = useState(props.initialPreheader);
  const [blocks, setBlocks] = useState<EmailBlock[]>(props.initialBlocks);
  const savedRef = useRef(JSON.stringify([props.initialSubject, props.initialPreheader, props.initialBlocks]));
  const [saved, setSaved] = useState(true);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, startBusy] = useTransition();
  const [scheduleAt, setScheduleAt] = useState("");

  // The weekly update: what's new since the last one, shown in place of the weekly block.
  const [weeklyItems, setWeeklyItems] = useState<WeeklyItem[] | null>(null);
  const hasWeeklyBlock = blocks.some((b) => b.type === "weekly");
  useEffect(() => {
    if (weekly) void listWeeklyItems().then(setWeeklyItems);
  }, [weekly]);
  const previewBlocks = useMemo(() => resolveWeeklyBlocks(blocks, weeklyItems ?? []), [blocks, weeklyItems]);

  const [picker, setPicker] = useState<PickerMode>(null);
  const [pieces, setPieces] = useState<EmailPiece[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Drag and drop
  const [dragId, setDragId] = useState<string | null>(null);
  const [handleId, setHandleId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  // Browsers don't scroll the page by themselves while a block is being dragged, so do it when the pointer nears the top or bottom edge.
  useEffect(() => {
    if (!dragId) return;
    const EDGE = 100; // px from the edge of the window where scrolling starts
    const MAX_SPEED = 22; // px per tick, at the very edge
    let y: number | null = null;
    const track = (e: DragEvent) => {
      y = e.clientY;
    };
    const timer = window.setInterval(() => {
      if (y === null) return;
      if (y < EDGE) window.scrollBy(0, -Math.ceil((MAX_SPEED * (EDGE - Math.max(y, 0))) / EDGE));
      else if (y > window.innerHeight - EDGE) window.scrollBy(0, Math.ceil((MAX_SPEED * (y - (window.innerHeight - EDGE))) / EDGE));
    }, 16);
    window.addEventListener("dragover", track);
    return () => {
      window.removeEventListener("dragover", track);
      window.clearInterval(timer);
    };
  }, [dragId]);

  useEffect(() => setSaved(JSON.stringify([subject, preheader, blocks]) === savedRef.current), [subject, preheader, blocks]);
  useEffect(() => {
    if (saved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  const say = (text: string, error = false) => setNotice({ text, error });
  const update = (blockId: string, patch: Record<string, unknown>) =>
    setBlocks((all) => all.map((b) => (b.id === blockId ? ({ ...b, ...patch } as EmailBlock) : b)));
  const add = (...added: EmailBlock[]) => setBlocks((all) => [...all, ...added]);
  const remove = (blockId: string) => setBlocks((all) => all.filter((b) => b.id !== blockId));
  const move = (blockId: string, to: number) =>
    setBlocks((all) => {
      const from = all.findIndex((b) => b.id === blockId);
      if (from < 0 || to < 0 || to >= all.length || from === to) return all;
      const next = [...all];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });

  const save = async (): Promise<boolean> => {
    const result = await saveEmail(id, subject, preheader, blocks);
    if (result.error) {
      say(result.error, true);
      return false;
    }
    savedRef.current = JSON.stringify([subject, preheader, blocks]);
    setSaved(true);
    return true;
  };

  const run = (work: () => Promise<void>) =>
    startBusy(async () => {
      setNotice(null);
      try {
        await work();
      } catch {
        say("Something went wrong. Check your connection and try again.", true);
      }
    });

  const openPicker = async (mode: Exclude<PickerMode, null>) => {
    setPicker(mode);
    if (!pieces) setPieces(await listEmailPieces());
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadImageSet(await readableImage(file), "email");
      add({ id: newBlockId(), type: "image", path: uploaded.imagePath, alt: "", href: "" });
    } catch (e) {
      say(e instanceof Error ? e.message : "Upload failed.", true);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmSend = async () => {
    if (!subscriberCount) return say("There are no confirmed subscribers yet.", true);
    if (!window.confirm(`Send "${subject}" to ${subscriberCount} subscriber${subscriberCount === 1 ? "" : "s"} now?`)) return;
    if (!(await save())) return;
    const result = await sendNow(id);
    if (result.error) return say(result.error, true);
    router.refresh();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,40rem)_minmax(0,34rem)] lg:justify-center">
      <div className="flex min-w-0 flex-col gap-5">
        <label className="flex flex-col gap-1 text-sm">
          Subject <span className="text-neutral-500">(you can use {NAME_TOKEN} here too)</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} className="field" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Preview text <span className="text-neutral-500">(optional: the grey line after the subject in the inbox list; not shown once the email is opened)</span>
          <input value={preheader} onChange={(e) => setPreheader(e.target.value)} maxLength={200} className="field" />
        </label>

        <ul className="flex flex-col gap-3">
          {blocks.map((block, i) => (
            <li
              key={block.id}
              draggable={handleId === block.id}
              onDragStart={(e) => {
                setDragId(block.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(block.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId && dragId !== block.id) move(dragId, i);
              }}
              onDragEnd={() => {
                setDragId(null);
                setHandleId(null);
                setOverId(null);
              }}
              className={`rounded border bg-white p-3 ${overId === block.id && dragId && dragId !== block.id ? "border-green-700" : "border-neutral-300"} ${dragId === block.id ? "opacity-50" : ""}`}
            >
              <div className="mb-2 flex items-center gap-2 text-xs text-neutral-500">
                <span
                  onMouseDown={() => setHandleId(block.id)}
                  onMouseUp={() => setHandleId(null)}
                  title="Drag to move"
                  aria-hidden="true"
                  className="cursor-grab select-none px-1 text-base leading-none"
                >
                  ⠿
                </span>
                <span>{BLOCK_NAMES[block.type]}</span>
                <span className="ml-auto flex items-center gap-1">
                  <button type="button" onClick={() => move(block.id, i - 1)} disabled={i === 0} aria-label="Move up" className="btn-secondary px-2 py-0.5">
                    ↑
                  </button>
                  <button type="button" onClick={() => move(block.id, i + 1)} disabled={i === blocks.length - 1} aria-label="Move down" className="btn-secondary px-2 py-0.5">
                    ↓
                  </button>
                  <button type="button" onClick={() => remove(block.id)} aria-label="Remove block" className="px-2 py-0.5 hover:text-red-700">
                    Remove
                  </button>
                </span>
              </div>
              <BlockFields block={block} update={(patch) => update(block.id, patch)} items={weeklyItems} />
            </li>
          ))}
        </ul>
        {!blocks.length && <p className="text-sm text-neutral-500">Nothing here yet. Add a block below.</p>}

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-neutral-500">Add:</span>
          <button type="button" className="btn-secondary" onClick={() => add({ id: newBlockId(), type: "text", text: "" })}>
            Text
          </button>
          <button type="button" className="btn-secondary" onClick={() => add({ id: newBlockId(), type: "heading", text: "" })}>
            Heading
          </button>
          <button type="button" className="btn-secondary" onClick={() => openPicker("art-image")}>
            Art image
          </button>
          <button type="button" className="btn-secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? "Uploading…" : "Upload image"}
          </button>
          <button type="button" className="btn-secondary" onClick={() => openPicker("piece")}>
            Art or writing card
          </button>
          <button type="button" className="btn-secondary" onClick={() => add({ id: newBlockId(), type: "divider" })}>
            Divider
          </button>
          {weekly && !hasWeeklyBlock && (
            <button type="button" className="btn-secondary" onClick={() => add({ id: newBlockId(), type: "weekly", excluded: [] })}>
              This week&apos;s new art and writing
            </button>
          )}
          <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        </div>

        <div className="flex flex-col gap-3 border-t border-neutral-200 pt-5 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-save" disabled={busy || saved} onClick={() => run(async () => void ((await save()) && say("Saved.")))}>
              {busy ? "Working…" : "Save"}
            </button>
            {!saved && <span className="text-amber-700">Changes unsaved</span>}
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await sendTestEmail(subject, preheader, blocks);
                  say(result.error ?? result.message ?? "", !!result.error);
                })
              }
            >
              Send me a test
            </button>
          </div>

          {weekly ? (
            <div className="flex flex-col gap-2">
              <p className={weekly.held ? "text-amber-700" : "text-green-700"}>
                {weekly.held ? `On hold: the ${weekly.nextLabel} update is skipped, and what's new rolls into the next one.` : `Goes out ${weekly.nextLabel}, if there's anything to send.`}
              </p>
              <div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await setWeeklyHeld(id, !weekly.held);
                      if (result.error) return say(result.error, true);
                      router.refresh();
                    })
                  }
                >
                  {weekly.held ? "Don't hold this week" : "Hold this week"}
                </button>
              </div>
              <p className="text-neutral-500">
                Changes save when you press Save. Whatever you write here goes out with this week&apos;s update, and a new empty one is made after.
              </p>
            </div>
          ) : status === "scheduled" ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-green-700">Scheduled for {scheduledLabel}</span>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const result = await unscheduleEmail(id);
                    if (result.error) return say(result.error, true);
                    router.refresh();
                  })
                }
              >
                Unschedule
              </button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(confirmSend)}>
                Send now instead
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <button type="button" className="btn" disabled={busy} onClick={() => run(confirmSend)}>
                  Send to {subscriberCount} subscriber{subscriberCount === 1 ? "" : "s"} now
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} aria-label="Send at" className="field w-auto" />
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy || !scheduleAt}
                  onClick={() =>
                    run(async () => {
                      if (!(await save())) return;
                      const result = await scheduleEmail(id, scheduleAt);
                      if (result.error) return say(result.error, true);
                      router.refresh();
                    })
                  }
                >
                  Schedule
                </button>
                <span className="text-neutral-500">in {timezone.replace(/_/g, " ")} time</span>
              </div>
            </div>
          )}
          {notice && (
            <p role="status" className={notice.error ? "text-red-700" : "text-green-700"}>
              {notice.text}
            </p>
          )}
          {!weekly && (
          <form
            action={deleteEmail.bind(null, id)}
            onSubmit={(e) => {
              if (!window.confirm("Delete this email? This can't be undone.")) e.preventDefault();
            }}
          >
            <button type="submit" className="text-neutral-500 hover:text-red-700">
              Delete this email
            </button>
          </form>
          )}
        </div>
      </div>

      <div className="min-w-0 lg:order-first lg:sticky lg:top-4 lg:self-start">
        <h2 className="mb-2 text-sm text-neutral-500">Preview</h2>
        <EmailPreview subject={subject} preheader={preheader} blocks={previewBlocks} footer={footer} fallbackName={fallbackName} siteUrl={siteUrl} previewName={previewName} />
      </div>

      {picker && (
        <LibraryPicker
          title={picker === "piece" ? "Add art or writing as cards" : "Add art as images"}
          items={(pieces ?? []).filter((p) => picker === "piece" || p.kind === "art")}
          action="Add"
          onClose={() => setPicker(null)}
          onPick={(picked) => {
            if (picker === "piece") {
              add(
                ...picked.map<EmailBlock>((p) => ({
                  id: newBlockId(),
                  type: "piece",
                  kind: p.kind,
                  slug: p.slug,
                  title: p.title,
                  summary: p.summary,
                  thumbPath: p.thumb_path,
                })),
              );
            } else {
              add(
                ...picked.flatMap<EmailBlock>((p) =>
                  p.imagePath
                    ? [{ id: newBlockId(), type: "image", path: p.imagePath, alt: p.title, href: `/art/${encodeURIComponent(p.slug)}`, caption: p.title.trim() || ART_CAPTION }]
                    : [],
                ),
              );
            }
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}

function BlockFields({
  block,
  update,
  items,
}: {
  block: EmailBlock;
  update: (patch: Record<string, unknown>) => void;
  items: WeeklyItem[] | null;
}) {
  switch (block.type) {
    case "weekly":
      return (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-neutral-500">
            Everything published since the last update goes here when it&apos;s sent, as a &ldquo;New art&rdquo; and a &ldquo;New writing&rdquo;
            section. Untick anything to leave it out this week.
          </p>
          {items === null ? (
            <p className="text-neutral-500">Loading…</p>
          ) : items.length ? (
            <ul className="flex flex-col gap-1">
              {items.map((item) => {
                const left = block.excluded.includes(item.key);
                return (
                  <li key={item.key}>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!left}
                        onChange={() => update({ excluded: left ? block.excluded.filter((k) => k !== item.key) : [...block.excluded, item.key] })}
                      />
                      <span className={left ? "text-neutral-500 line-through" : ""}>{item.title || "Untitled"}</span>
                      <span className="text-xs text-neutral-500">{item.kind === "art" ? "art" : "writing"}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-neutral-500">Nothing new yet. Without this or anything you add by hand, the update isn&apos;t sent.</p>
          )}
        </div>
      );
    case "text":
      return <TextFields text={block.text} onChange={(text) => update({ text })} />;
    case "heading":
      return (
        <input value={block.text} onChange={(e) => update({ text: e.target.value })} maxLength={300} placeholder="Heading" className="field w-full text-center text-lg" />
      );
    case "image":
      return (
        <div className="flex gap-3">
          <img src={mediaUrl(block.path)} alt="" className="h-24 w-24 shrink-0 rounded bg-neutral-100 object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
            <input value={block.alt} onChange={(e) => update({ alt: e.target.value })} placeholder="Description (for screen readers and when images are off)" maxLength={300} className="field" />
            <input value={block.href} onChange={(e) => update({ href: e.target.value })} placeholder="Link when clicked (optional): https://… or /art/…" maxLength={500} className="field" />
            <input value={block.caption ?? ""} onChange={(e) => update({ caption: e.target.value })} placeholder="Small text under the image, linked (needs a link; empty for none)" maxLength={200} className="field" />
          </div>
        </div>
      );
    case "piece":
      return (
        <div className="flex gap-3">
          {block.thumbPath ? (
            <img src={mediaUrl(block.thumbPath)} alt="" className="h-24 w-24 shrink-0 rounded bg-neutral-100 object-cover" />
          ) : (
            <div className="h-24 w-24 shrink-0 rounded bg-neutral-100" />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
            <input value={block.title} onChange={(e) => update({ title: e.target.value })} maxLength={300} placeholder="Title" className="field" />
            <textarea value={block.summary} onChange={(e) => update({ summary: e.target.value })} rows={3} maxLength={1000} placeholder="A few sentences (optional)" className="field" />
            <p className="text-xs text-neutral-500">Links to the {block.kind === "art" ? "artwork" : "post"} on the site.</p>
          </div>
        </div>
      );
    case "divider":
      return <hr className="border-neutral-300" />;
  }
}

function TextFields({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  /** Puts `before` and `after` around the selected text (or around `placeholder` if nothing is selected). */
  const wrap = (before: string, after: string, placeholder: string, link?: boolean) => {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: start, selectionEnd: end, value } = ta;
    const selected = value.slice(start, end) || placeholder;
    let tail = after;
    if (link) {
      const url = window.prompt("Link address (https://… or a path like /art/some-piece):", "https://");
      if (!url || url === "https://") return;
      tail = `](${url.trim()})`;
    }
    onChange(value.slice(0, start) + before + selected + tail + value.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  /** Puts {{name}} where the cursor is, replacing any selected text. */
  const insertName = () => {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: start, selectionEnd: end, value } = ta;
    onChange(value.slice(0, start) + NAME_TOKEN + value.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + NAME_TOKEN.length, start + NAME_TOKEN.length);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1 text-sm">
        <button type="button" className="btn-secondary px-2 py-0.5 font-bold" onClick={() => wrap("**", "**", "bold")}>
          B
        </button>
        <button type="button" className="btn-secondary px-2 py-0.5 italic" onClick={() => wrap("*", "*", "italic")}>
          I
        </button>
        <button type="button" className="btn-secondary px-2 py-0.5" onClick={() => wrap("[", "]", "link text", true)}>
          Link
        </button>
        <button type="button" className="btn-secondary px-2 py-0.5" onClick={insertName}>
          Insert name
        </button>
      </div>
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        rows={Math.min(14, Math.max(4, text.split("\n").length + 1))}
        maxLength={20000}
        placeholder="Write here. A blank line starts a new paragraph."
        className="field"
      />
    </div>
  );
}
