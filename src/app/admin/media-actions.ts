"use server";

import { requireAdmin } from "@/lib/auth";
import { isUploadedImagePath, type ImageFolder } from "@/lib/images/paths";
import { MEDIA_BUCKET } from "@/lib/supabase/env";

/** Removes uploaded files whose save failed, so they don't sit in storage unused. */
export async function discardUpload(paths: string[], folder: ImageFolder): Promise<void> {
  const { supabase } = await requireAdmin();
  const safe = paths.filter((p) => isUploadedImagePath(p, folder));
  if (safe.length) await supabase.storage.from(MEDIA_BUCKET).remove(safe);
}
