/**
 * The home page's sections, which the admin can turn on or off and reorder.
 * To add one: add it here, render it in
 * app/(site)/page.tsx. Saved layouts pick it up at the end, turned on.
 * Safe for client code.
 */
export const HOME_SECTIONS = {
  current: "Current thing",
  highlight: "Daily highlight",
  art: "Recent art",
  writing: "Recent writing",
} as const;

export type HomeSectionId = keyof typeof HOME_SECTIONS;
export type HomeSection = { id: HomeSectionId; on: boolean };

const isSectionId = (id: unknown): id is HomeSectionId => typeof id === "string" && id in HOME_SECTIONS;

/** A saved layout, cleaned: unknown or repeated sections dropped, missing ones added at the end (on). */
export function normalizeHomeSections(saved: unknown): HomeSection[] {
  const list = Array.isArray(saved) ? saved : [];
  const seen = new Set<HomeSectionId>();
  const result: HomeSection[] = [];
  for (const entry of list) {
    const id = (entry as { id?: unknown })?.id;
    if (!isSectionId(id) || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, on: (entry as { on?: unknown }).on !== false });
  }
  for (const id of Object.keys(HOME_SECTIONS) as HomeSectionId[]) {
    if (!seen.has(id)) result.push({ id, on: true });
  }
  return result;
}
