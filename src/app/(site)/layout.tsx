import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { getLinkPreviewPath } from "@/lib/home";
import { mediaUrl } from "@/lib/supabase/env";

/**
 * What links to the site show when shared (Open Graph): the link preview image
 * from admin Home, for the home page and every page without its own picture.
 * Art and post pages replace it with their own image.
 */
export async function generateMetadata(): Promise<Metadata> {
  const path = await getLinkPreviewPath();
  return {
    openGraph: {
      siteName: "Uri",
      type: "website",
      images: path ? [{ url: mediaUrl(path), width: 1200, height: 630 }] : undefined,
    },
    // Big picture on X/Twitter (it uses the Open Graph image, including art and post pages' own).
    twitter: { card: "summary_large_image" },
  };
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
    </>
  );
}
