import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** /writing/page/N is the post list, so no post may be called "page". */
export const RESERVED_SLUGS = new Set(["page", "series"]);

export async function uniquePostSlug(supabase: SupabaseClient, base: string): Promise<string> {
  const { data } = await supabase.from("posts").select("slug").like("slug", `${base}%`);
  const taken = new Set([...(data ?? []).map((r) => r.slug), ...RESERVED_SLUGS]);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
