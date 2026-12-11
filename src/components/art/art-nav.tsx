import Link from "next/link";

const TABS = [
  { href: "/art/finished", label: "Finished" },
  { href: "/art/sketches", label: "Sketches" },
  { href: "/art/series", label: "Series" },
] as const;

/** Heading and sub-navigation shared by the art pages. */
export function ArtNav({ current }: { current?: (typeof TABS)[number]["href"] }) {
  return (
    <div className="mb-10 flex flex-wrap items-baseline gap-x-8 gap-y-3">
      <h1 className="text-3xl">
        <Link href="/art">Art</Link>
      </h1>
      <nav className="flex gap-5 text-sm text-neutral-500">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current === tab.href ? "page" : undefined}
            className={current === tab.href ? "text-neutral-900 underline underline-offset-4" : "hover:text-neutral-900"}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
