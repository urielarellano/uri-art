import Link from "next/link";
import { Chevron } from "./chevron";

/** Page 1 lives at basePath, page N at basePath/page/N. */
export function pageHref(basePath: string, page: number) {
  return page <= 1 ? basePath : `${basePath}/page/${page}`;
}

type Props = {
  page: number;
  totalPages: number;
  basePath: string;
  labels?: { prev: string; next: string };
};

export function Pagination({ page, totalPages, basePath, labels = { prev: "Newer", next: "Older" } }: Props) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-16 flex items-center justify-between text-sm">
      {page > 1 ? (
        <Link href={pageHref(basePath, page - 1)} className="flex items-center gap-1 hover:underline">
          <Chevron direction="left" />
          {labels.prev}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-neutral-500">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={pageHref(basePath, page + 1)} className="flex items-center gap-1 hover:underline">
          {labels.next}
          <Chevron direction="right" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
