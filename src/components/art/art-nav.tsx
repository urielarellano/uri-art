import { SectionNav } from "@/components/section-nav";

const TABS = [
  { href: "/art/finished", label: "Finished" },
  { href: "/art/sketches", label: "Sketches" },
  { href: "/art/series", label: "Series" },
] as const;

/** Heading and sub-navigation shared by the art pages. */
export function ArtNav({ current }: { current?: (typeof TABS)[number]["href"] }) {
  return <SectionNav title="Art" href="/art" tabs={TABS} current={current} />;
}
