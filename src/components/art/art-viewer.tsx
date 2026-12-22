"use client";

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from "react";
import Link from "next/link";
import { Chevron } from "@/components/chevron";
import { artInSeriesHref, postInSeriesHref } from "@/lib/series-link";
import { mediaUrl } from "@/lib/supabase/env";
import { WritingBadge } from "./writing-badge";

/**
 * Full-screen art viewer.
 *
 * Wrap part of a page in <ArtViewer items={…}> and use <ViewerLink> for each
 * picture inside it. Clicking one opens it, and Prev/Next moves through `items`
 * in the order given. So the page decides what is browsed: all art, one
 * category, one series (whose writings show as a card), or the pieces in a post.
 */

export type ViewerItem = ViewerArt | ViewerPost;

export type ViewerPost = {
  kind: "post";
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  thumb_path: string | null;
  /** The series it's shown in (only series have posts here), for its page's link. */
  inSeries?: string;
};

export type ViewerArt = {
  kind: "art";
  id: string;
  title: string;
  slug: string;
  image_path: string;
  /** Small version, usually already downloaded for the grid: shown while the large one loads. */
  thumb_path?: string | null;
  image_width: number | null;
  image_height: number | null;
  /** False for drafts, which have no public page to link to. */
  hasPage: boolean;
  /** Possibly shortened; `descriptionCut` says so. */
  description: string | null;
  descriptionCut: boolean;
  date: string;
  /** Its series, the one it joined first first. */
  series: { title: string; slug: string }[];
  posts: { title: string; slug: string }[];
  /** Shown as part of this series (slug), so its page is opened from it. */
  inSeries?: string;
};

const artHref = (item: ViewerArt) => (item.inSeries ? artInSeriesHref(item.slug, item.inSeries) : `/art/${item.slug}`);
const postHref = (post: ViewerPost) => (post.inSeries ? postInSeriesHref(post.slug, post.inSeries) : `/writing/${post.slug}`);

type Viewer = {
  /** Opens the viewer at a piece. Returns false if the piece isn't in the list. */
  open: (id: string) => boolean;
  /** Starts downloading a piece's large picture, so it's ready (or closer) when opened. */
  preload: (id: string) => void;
};
const ViewerContext = createContext<Viewer | null>(null);

export function ArtViewer({ items, children }: { items: ViewerItem[]; children: React.ReactNode }) {
  const [start, setStart] = useState<number | null>(null);
  const preloaded = useRef(new Set<string>());
  const viewer: Viewer = {
    open: (id) => {
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return false;
      setStart(index);
      return true;
    },
    preload: (id) => {
      const item = items.find((it) => it.id === id);
      if (item?.kind !== "art" || preloaded.current.has(id)) return;
      preloaded.current.add(id);
      new Image().src = mediaUrl(item.image_path);
    },
  };
  return (
    <ViewerContext value={viewer}>
      {children}
      {start !== null && <ViewerDialog items={items} start={start} onClose={() => setStart(null)} />}
    </ViewerContext>
  );
}

/**
 * A link that opens the viewer instead of navigating. It's still a real link:
 * ctrl/middle-click, search engines and pages without a viewer use `href`.
 */
export function ViewerLink({ artId, ...link }: ComponentProps<typeof Link> & { artId: string }) {
  const viewer = useContext(ViewerContext);
  // Hovering, touching or tabbing to a picture starts loading its large version.
  const preload = () => viewer?.preload(artId);
  return (
    <Link
      {...link}
      onPointerEnter={preload}
      onPointerDown={preload}
      onFocus={preload}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (viewer?.open(artId)) e.preventDefault();
      }}
    />
  );
}

const BUTTON =
  "pointer-events-auto shrink-0 cursor-pointer whitespace-nowrap rounded bg-black/50 px-2.5 py-2.5 text-white hover:bg-black/80 disabled:cursor-default disabled:opacity-30 sm:px-3 sm:py-1.5";

function ViewerDialog({ items, start, onClose }: { items: ViewerItem[]; start: number; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const [showInfo, setShowInfo] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  /** The visitor has pinch-zoomed in. Then dragging and scrolling pan around the picture instead of changing piece. */
  const [zoomed, setZoomed] = useState(false);

  /** True while a Prev/Next animation runs, so onScroll doesn't fight it. */
  const animating = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastWheel = useRef(0);

  useEffect(() => {
    const dialog = dialogRef.current!;
    const strip = stripRef.current!;
    dialog.showModal();
    dialog.focus();
    strip.scrollTo({ left: start * strip.clientWidth, behavior: "instant" });
    return () => {
      clearTimeout(settleTimer.current);
      dialog.close();
    };
  }, [start]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => setZoomed(viewport.scale > 1.02);
    sync();
    viewport.addEventListener("resize", sync); // Fires when the zoom level changes.
    return () => viewport.removeEventListener("resize", sync);
  }, []);

  function go(step: 1 | -1) {
    const target = index + step;
    const strip = stripRef.current;
    if (!strip || target < 0 || target >= items.length) return;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    animating.current = true;
    setIndex(target);
    strip.scrollTo({ left: target * strip.clientWidth, behavior: reduceMotion ? "instant" : "smooth" });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return; // e.g. Alt+← is the browser's Back
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      go(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Swiping and sideways scrolling are native; this keeps the title in step. */
  function onScroll() {
    const sync = () => {
      const strip = stripRef.current;
      if (strip?.clientWidth) setIndex(Math.round(strip.scrollLeft / strip.clientWidth));
    };
    if (!animating.current) sync();
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      animating.current = false;
      sync();
    }, 120);
  }

  /** A normal mouse wheel also moves sideways, one piece per flick. */
  function onWheel(e: React.WheelEvent) {
    if (zoomed || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const newFlick = e.timeStamp - lastWheel.current > 100;
    lastWheel.current = e.timeStamp;
    if (newFlick && !animating.current) go(e.deltaY > 0 ? 1 : -1);
  }

  const close = () => dialogRef.current?.close();
  const item = items[index];
  const isPost = item.kind === "post";
  /** Writings can't be enlarged, so the controls always show with them. */
  const showControls = showInfo || isPost;
  const many = items.length > 1;
  const hasDetails = !isPost && Boolean(item.description || item.date || item.series.length || item.posts.length);
  const detailsOpen = showDetails && showInfo && hasDetails;
  const closeDetails = () => {
    setShowDetails(false);
    dialogRef.current?.focus(); // The button that had focus is gone.
  };

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      // Ignore a close that was followed by a re-open (React runs effects twice in development).
      onClose={() => !dialogRef.current?.open && onClose()}
      // Escape closes the details first, then the viewer.
      onCancel={(e) => {
        if (!detailsOpen) return;
        e.preventDefault();
        closeDetails();
      }}
      aria-label="Art viewer"
      data-enlarged={showControls ? undefined : ""}
      className="lightbox m-0 [--bar:6.5rem] sm:[--bar:3.5rem] h-dvh max-h-none w-dvw max-w-none overflow-hidden bg-transparent p-0 text-sm text-white outline-none"
    >
      <div
        ref={stripRef}
        onScroll={onScroll}
        onWheel={onWheel}
        // While zoomed in, the strip stops scrolling by hand and lets scrolls and drags through to the browser, which pans around the zoomed picture; Prev/Next and the arrow keys still work.
        className={`flex h-full overflow-y-hidden [scrollbar-width:none] ${zoomed ? "overflow-x-hidden overscroll-auto" : "snap-x snap-mandatory overflow-x-auto overscroll-contain"}`}
      >
        {items.map((it, i) => (
          <div
            key={it.id}
            onClick={(e) => e.target === e.currentTarget && close()}
            aria-hidden={i !== index}
            className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center"
          >
            {/* Only load the current picture and the ones next to it. */}
            {Math.abs(i - index) <= 1 && it.kind === "post" && (
              <PostCard post={it} focusable={i === index} onLeave={close} />
            )}
            {Math.abs(i - index) <= 1 && it.kind === "art" && (
              <div className="relative">
                <button
                  type="button"
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => setShowInfo((shown) => !shown)}
                  aria-label={`${it.title || "Untitled"}. ${showInfo ? "Hide" : "Show"} controls`}
                  className="block cursor-pointer"
                >
                  <ViewerImage item={it} fill={!showInfo} current={i === index} />
                </button>
                {i === index && detailsOpen && <Details item={it} onClose={closeDetails} onLeave={close} />}
              </div>
            )}
          </div>
        ))}
      </div>

      {/*
        Phones: ✕ at the top right; the title and one row of buttons near the bottom.
        Larger screens: one bar at the top right, one at the bottom.
        Clicks pass through to the background, except on the buttons. Buttons
        that don't apply are faded, not removed, so the row stays put.
      */}
      <div
        className={`pointer-events-none absolute inset-0 flex flex-wrap content-end items-center justify-center gap-x-2 gap-y-2.5 px-2 max-[359px]:gap-x-1 pb-6 transition-opacity duration-200 motion-reduce:transition-none sm:block sm:p-0 ${showControls ? "" : "invisible opacity-0"}`}
      >
        <div className="order-2 flex gap-2 max-[359px]:gap-1 sm:absolute sm:right-5 sm:top-0 sm:h-14 sm:items-center">
          <button
            type="button"
            aria-expanded={detailsOpen}
            disabled={!hasDetails}
            onClick={() => setShowDetails(!showDetails)}
            className={BUTTON}
          >
            Details
          </button>
          {(isPost || item.hasPage) && (
            <Link href={isPost ? postHref(item) : artHref(item)} onClick={close} className={BUTTON}>
              View page
            </Link>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className={`${BUTTON} max-sm:absolute max-sm:right-3 max-sm:top-3 max-sm:px-4`}
          >
            ✕
          </button>
        </div>

        <div className="contents sm:absolute sm:inset-x-0 sm:bottom-0 sm:flex sm:h-14 sm:items-center sm:justify-center sm:gap-5 sm:px-5">
          {many && (
            <button type="button" onClick={() => go(-1)} disabled={index === 0} className={`${BUTTON} order-1 flex items-center gap-1`}>
              <Chevron direction="left" />
              Prev
            </button>
          )}
          <p
            aria-live="polite"
            className="order-first flex min-w-0 basis-full justify-center gap-3 sm:order-2 sm:basis-auto"
          >
            <span className="truncate">{item.title || "Untitled"}</span>
            <span className="shrink-0 tabular-nums text-neutral-300">
              {index + 1} / {items.length}
            </span>
          </p>
          {many && (
            <button
              type="button"
              onClick={() => go(1)}
              disabled={index === items.length - 1}
              className={`${BUTTON} order-3 flex items-center gap-1`}
            >
              Next
              <Chevron direction="right" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/**
 * The large picture. Until it has loaded, the small version (usually already
 * downloaded for the grid) is shown stretched in its place, so something shows
 * at once; before that too has loaded, black with a spinner.
 */
function ViewerImage({ item, fill, current }: { item: ViewerArt; fill: boolean; current: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [thumbLoaded, setThumbLoaded] = useState(false);
  return (
    // Black while loading; afterwards the light grey shows through transparent art, as before.
    <span className={`relative block min-h-16 min-w-16 ${loaded ? "bg-neutral-100" : "bg-black"}`}>
      {item.thumb_path && (
        <img
          ref={(img) => {
            if (img?.complete && img.naturalWidth) setThumbLoaded(true);
          }}
          src={mediaUrl(item.thumb_path)}
          alt=""
          draggable={false}
          onLoad={() => setThumbLoaded(true)}
          // Hidden once the large one has faded in, so it doesn't show through transparent parts.
          className={`absolute inset-0 h-full w-full transition-opacity motion-reduce:transition-none ${loaded ? "opacity-0 delay-200" : ""}`}
        />
      )}
      <img
        // Already downloaded (e.g. preloaded): no spinner.
        ref={(img) => {
          if (img?.complete && img.naturalWidth) setLoaded(true);
        }}
        src={mediaUrl(item.image_path)}
        alt={item.title || "Untitled"}
        draggable={false}
        fetchPriority={current ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        style={fitToScreen(item, fill)}
        className={`relative block transition-[width,opacity] duration-200 motion-reduce:transition-none ${loaded ? "" : "opacity-0"}`}
      />
      {!loaded && !thumbLoaded && (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <svg viewBox="0 0 24 24" width="28" height="28" className="motion-safe:animate-spin text-white/70">
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
            <path d="M12 2a10 10 0 0 1 10 10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </span>
      )}
    </span>
  );
}

/** A writing among the pictures (only series have them): enough to choose whether to open it. */
function PostCard({ post, focusable, onLeave }: { post: ViewerPost; focusable: boolean; onLeave: () => void }) {
  return (
    <Link
      href={postHref(post)}
      onClick={onLeave}
      tabIndex={focusable ? 0 : -1}
      draggable={false}
      className="group flex max-h-[calc(100dvh-2*var(--bar))] w-96 max-w-[calc(100dvw-3rem)] flex-col overflow-hidden bg-white text-neutral-900"
    >
      {post.thumb_path && (
        <img
          src={mediaUrl(post.thumb_path)}
          alt=""
          draggable={false}
          className="max-h-[45dvh] min-h-0 w-full bg-neutral-100 object-cover"
        />
      )}
      <span className="flex shrink-0 flex-col items-start gap-3 p-6">
        <WritingBadge />
        <span className="line-clamp-3 max-w-full break-words text-2xl leading-snug">{post.title}</span>
        {post.excerpt && <span className="line-clamp-4 leading-relaxed text-neutral-600">{post.excerpt}</span>}
        <span className="btn mt-1">Read</span>
      </span>
    </Link>
  );
}

/** See-through panel over the right side of the picture. */
function Details({ item, onClose, onLeave }: { item: ViewerArt; onClose: () => void; onLeave: () => void }) {
  return (
    <aside
      aria-label="Details"
      onWheel={(e) => e.stopPropagation()} // Scroll the text, not the pictures.
      className="absolute inset-y-0 right-0 flex w-80 max-w-full flex-col gap-4 overflow-y-auto overscroll-contain bg-black/75 p-5 leading-relaxed"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="min-w-0 break-words text-lg leading-snug">{item.title || "Untitled"}</h2>
        <button type="button" onClick={onClose} className="shrink-0 cursor-pointer text-neutral-300 underline underline-offset-4 hover:text-white">
          Close
        </button>
      </div>
      {item.date && <p className="text-neutral-300">{item.date}</p>}
      {item.series.length > 0 && <SeriesLine series={item.series} onLeave={onLeave} />}
      {item.posts.length > 0 && (
        <p className="text-neutral-300">
          In{" "}
          {item.posts.map((post, i) => (
            <span key={post.slug}>
              {i > 0 && ", "}
              <Link href={`/writing/${post.slug}`} onClick={onLeave} className="text-white underline underline-offset-4">
                {post.title}
              </Link>
            </span>
          ))}
        </p>
      )}
      {item.description && (
        <p className="whitespace-pre-line break-words">
          {item.description}
          {item.descriptionCut && item.hasPage && (
            <>
              {" "}
              <Link href={artHref(item)} onClick={onLeave} className="underline underline-offset-4">
                Read more
              </Link>
            </>
          )}
        </p>
      )}
    </aside>
  );
}

/**
 * With the controls showing: as large as fits between the controls (--bar is
 * the space kept above and below), never above its real size. With them hidden (`fill`): right up to the
 * edges of the screen, without cropping.
 * Worked out from the saved size so nothing jumps while it loads.
 */
function fitToScreen({ image_width: w, image_height: h }: ViewerArt, fill: boolean): React.CSSProperties {
  const maxWidth = fill ? "100dvw" : "calc(100dvw - 1.5rem)";
  const maxHeight = fill ? "100dvh" : "calc(100dvh - 2 * var(--bar))";
  if (!w || !h) return { maxWidth, maxHeight };
  const fit = `${maxWidth}, ${maxHeight} * ${w / h}`;
  return { width: fill ? `min(${fit})` : `min(${w}px, ${fit})`, maxWidth: "none", aspectRatio: `${w} / ${h}` };
}

/**
 * "Part of The story + 2 more": its first series on one line (cut with "…" if
 * long); "+ 2 more" shows the rest.
 */
function SeriesLine({ series, onLeave }: { series: ViewerArt["series"]; onLeave: () => void }) {
  const [all, setAll] = useState(false);
  const link = (s: ViewerArt["series"][number]) => (
    <Link key={s.slug} href={`/art/series/${s.slug}`} onClick={onLeave} className="min-w-0 truncate text-white underline underline-offset-4">
      {s.title}
    </Link>
  );
  if (all) {
    return (
      <p className="text-neutral-300">
        Part of{" "}
        {series.map((s, i) => (
          <span key={s.slug}>
            {i > 0 && ", "}
            <Link href={`/art/series/${s.slug}`} onClick={onLeave} className="text-white underline underline-offset-4">
              {s.title}
            </Link>
          </span>
        ))}
      </p>
    );
  }
  return (
    <p className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-neutral-300">
      <span className="shrink-0">Part of</span>
      {link(series[0])}
      {series.length > 1 && (
        <button type="button" onClick={() => setAll(true)} className="shrink-0 cursor-pointer hover:text-white">
          + {series.length - 1} more
        </button>
      )}
    </p>
  );
}
