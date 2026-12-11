import Link from "next/link";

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

export function Pagination({ page, totalPages, basePath, labels = { prev: "← Newer", next: "Older →" } }: Props) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-16 flex items-center justify-between text-sm">
      {page > 1 ? (
        <Link href={pageHref(basePath, page - 1)} className="hover:underline">{labels.prev}</Link>
      ) : (
        <span />
      )}
      <span className="text-neutral-500">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={pageHref(basePath, page + 1)} className="hover:underline">{labels.next}</Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
