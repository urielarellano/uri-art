import { cleanContent, sameContent, type PostContent } from "./post-doc";

/**
 * Saves a draft while it's being written. Not tied to React.
 *
 * - Saves shortly after typing stops, or every few seconds of non-stop typing.
 * - One save at a time, always sending the newest text.
 * - Every change is also written to the browser's storage right away and only
 *   removed once the server has it, so a lost connection, an expired login or a
 *   crash doesn't lose anything.
 */

const PAUSE = 2_000;
const MAX_WAIT = 10_000;
const RETRY = 10_000;
/** While writing, the history gets an automatic version this often. */
const SNAPSHOT_EVERY = 10 * 60_000;

/**
 * What to add to the history: "new" keeps the text being saved (the Save draft
 * button), "previous" keeps the text that's about to be replaced.
 */
export type Keep = "none" | "new" | "previous";

export type SaveResult = { revision?: number; otherCopyKept?: boolean; error?: string };
export type SaveFn = (content: PostContent, revision: number, keep: Keep) => Promise<SaveResult>;
export type SaveStatus = { state: "saved" | "unsaved" | "saving" | "error"; error?: string; otherCopyKept?: boolean };

type Options = {
  key: string;
  content: PostContent;
  revision: number;
  save: SaveFn;
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
};

export class DraftSaver {
  latest: PostContent;
  revision: number;
  status: SaveStatus = { state: "saved" };

  private saved: PostContent;
  private options: Options;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unsavedSince = 0;
  private lastSnapshot = 0; // 0: the first save of a visit keeps the text from before it
  private queue: Promise<unknown> = Promise.resolve();
  private backup: PostContent | null | undefined;

  constructor(options: Options) {
    this.options = options;
    this.latest = this.saved = cleanContent(options.content);
    this.revision = options.revision;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getStatus = () => this.status;

  /** Text left in this browser that never reached the server. Looked up once. */
  getBackup = (): PostContent | null => {
    if (this.backup === undefined) {
      this.backup = null;
      try {
        const raw = this.options.storage().getItem(this.options.key);
        const found = raw ? cleanContent(JSON.parse(raw)) : null;
        if (found && !sameContent(found, this.saved)) this.backup = found;
      } catch {
        // Storage blocked or unreadable: nothing to restore.
      }
    }
    return this.backup;
  };

  get dirty() {
    return !sameContent(this.latest, this.saved);
  }

  change(content: PostContent) {
    this.getBackup(); // Read it before it's overwritten.
    this.latest = cleanContent(content);
    if (!this.dirty) return this.settle();
    this.writeBackup();
    if (!this.unsavedSince) this.unsavedSince = Date.now();
    if (this.status.state !== "saving") this.setStatus({ state: "unsaved" });
    const waited = Date.now() - this.unsavedSince;
    this.schedule(Math.max(0, Math.min(PAUSE, MAX_WAIT - waited)));
  }

  /** Swap in the server's tidied-up copy of the same text. Follow with markSaved(). */
  replace(content: PostContent) {
    this.latest = cleanContent(content);
  }

  /** Save now. Resolves to whether everything is on the server. */
  flush(keep: Keep = "none"): Promise<boolean> {
    clearTimeout(this.timer);
    return this.enqueue(() => this.save(keep));
  }

  /** Run something that changes the draft on the server, after any running save. */
  enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }

  /** The server has this content now (used after publishing). */
  markSaved(content: PostContent, revision: number) {
    this.saved = cleanContent(content);
    this.revision = revision;
    if (this.dirty) this.change(this.latest);
    else this.settle();
  }

  private async save(keep: Keep): Promise<boolean> {
    const content = this.latest;
    if (!this.dirty && keep !== "new") return true;
    if (keep === "none" && Date.now() - this.lastSnapshot >= SNAPSHOT_EVERY) keep = "previous";

    this.setStatus({ state: "saving" });
    const result = await this.options
      .save(content, this.revision, keep)
      .catch((): SaveResult => ({ error: "No connection." }));
    // No result at all: the login expired and the server answered with the login page.
    if (!result?.revision) {
      this.setStatus({ state: "error", error: result?.error ?? "Couldn't reach the server." });
      this.schedule(RETRY);
      return false;
    }

    this.revision = result.revision;
    this.saved = content;
    if (keep !== "none") this.lastSnapshot = Date.now();
    if (this.dirty) {
      // Typed more while saving.
      this.unsavedSince = Date.now();
      this.setStatus({ state: "unsaved", otherCopyKept: result.otherCopyKept });
      this.schedule(PAUSE);
      return false;
    }
    this.settle(result.otherCopyKept);
    return true;
  }

  private settle(otherCopyKept?: boolean) {
    clearTimeout(this.timer);
    this.unsavedSince = 0;
    this.setStatus({ state: "saved", otherCopyKept });
    try {
      this.options.storage().removeItem(this.options.key);
    } catch {}
  }

  private writeBackup() {
    try {
      this.options.storage().setItem(this.options.key, JSON.stringify(this.latest));
    } catch {
      // Storage full or blocked; saving to the server still works.
    }
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private setStatus(status: SaveStatus) {
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }
}
