/**
 * Renders a post's stored HTML. The HTML is safe by construction: it is
 * rebuilt from an allowlist when a doc is imported (see lib/gdoc/convert.ts),
 * and only admins can write it.
 */
export function PostBody({ html }: { html: string }) {
  return <div className="post-body" dangerouslySetInnerHTML={{ __html: html }} />;
}
