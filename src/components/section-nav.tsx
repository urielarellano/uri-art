import Link from "next/link";

type Tab = { href: string; label: string };

/** A section's heading (linking to its main page) with its sub-navigation, as on Art and Writing. */
export function SectionNav({ title, href, tabs, current }: { title: string; href: string; tabs: readonly Tab[]; current?: string }) {
  return (
    <div className="mb-10 flex flex-wrap items-baseline gap-x-8 gap-y-3">
      <h1 className="text-3xl">
        <Link href={href}>{title}</Link>
      </h1>
      <nav className="flex gap-5 text-sm text-neutral-500">
        {tabs.map((tab) => (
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

const WRITING_TABS = [{ href: "/writing/series", label: "Series" }] as const;

/** Heading and sub-navigation shared by the writing list pages. */
export function WritingNav({ current }: { current?: (typeof WRITING_TABS)[number]["href"] }) {
  return <SectionNav title="Writing" href="/writing" tabs={WRITING_TABS} current={current} />;
}
