import { ArtNav } from "@/components/art/art-nav";
import { WritingNav } from "@/components/section-nav";

/**
 * Placeholders shown for a moment while a page's own content loads after a
 * click. They roughly match the final layout so nothing jumps around.
 */

const block = "animate-pulse bg-neutral-100";

export function PieceSkeleton() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="mb-4 h-5" />
      <div className={`mx-auto aspect-[4/3] max-h-[max(16rem,calc(100svh-17rem))] w-full max-w-2xl ${block}`} />
    </main>
  );
}

type ArtTab = "/art/finished" | "/art/sketches" | "/art/series";

export function GridSkeleton({ current }: { current?: ArtTab }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <ArtNav current={current} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`aspect-[4/5] ${block}`} />
        ))}
      </div>
    </main>
  );
}

export function PostSkeleton() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <div className={`h-9 w-2/3 ${block}`} />
      <div className={`mt-3 h-4 w-32 ${block}`} />
      <div className="mt-12 flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`h-4 ${i % 3 === 2 ? "w-4/5" : "w-full"} ${block}`} />
        ))}
      </div>
    </main>
  );
}

export function PostListSkeleton() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <WritingNav />
      {/* The year heading's line, so the list doesn't jump when it loads. */}
      <div className="mb-6 border-b border-neutral-200 pb-2">
        <div className={`h-4 w-10 ${block}`} />
      </div>
      <div className="flex flex-col gap-10">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <div className={`h-6 w-1/2 ${block}`} />
            <div className={`mt-2 h-4 w-28 ${block}`} />
          </div>
        ))}
      </div>
    </main>
  );
}
