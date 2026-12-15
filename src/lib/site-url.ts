import "server-only";

/**
 * The site's address, for links in emails (which need the full address).
 * Set SITE_URL to override. On Vercel: the main domain for the live site
 * (Vercel's VERCEL_PROJECT_PRODUCTION_URL, i.e. urielarellano.com), the
 * deployment's own address for previews. Locally: http://localhost:3000.
 */
export function siteUrl(): string {
  const env = process.env;
  if (env.SITE_URL) return env.SITE_URL.replace(/\/$/, "");
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return "http://localhost:3000";
}
