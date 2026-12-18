"use client";

import { Suspense, type ComponentProps, type ReactNode } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  /** Only match this exact page, not the pages under it. */
  exact?: boolean;
  /** Other sections that also count as this one, e.g. /admin/series for Art. */
  also?: string[];
};

/**
 * A link that sets aria-current while you're in its section.
 * Style the current state with Tailwind's `aria-[current]:` variant.
 * Right after a tap, until the new page shows, the link holds a
 * `data-pending` element: style that with `has-[[data-pending]]:` so the tap
 * shows at once, even when the page is still loading.
 */
export function NavLink({ exact, also, ...link }: Props) {
  // On pages whose URL isn't known at build time, the plain link is pre-built
  // and the current state is filled in on request.
  return (
    <Suspense fallback={<Link {...link} />}>
      <CurrentAwareLink exact={exact} also={also} {...link} />
    </Suspense>
  );
}

function CurrentAwareLink({ exact, also = [], ...link }: Props) {
  const pathname = usePathname();
  const inSection = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  const onPage = pathname === link.href;
  const current = onPage || (!exact && inSection(link.href)) || also.some(inSection);
  return (
    <Link {...link} aria-current={onPage ? "page" : current ? "true" : undefined}>
      <PendingMark>{link.children}</PendingMark>
    </Link>
  );
}

/** Marks its link as pending while the page it opens is loading. Adds no box of its own. */
function PendingMark({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <span className="contents" data-pending={pending || undefined}>
      {children}
    </span>
  );
}
