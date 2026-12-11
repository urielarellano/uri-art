import Link from "next/link";
import { AdminLink } from "./admin-link";

const NAV = [
  { href: "/art", label: "Art" },
  { href: "/writing", label: "Writing" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-baseline justify-between gap-6 px-6 py-6">
      <Link href="/" className="text-lg tracking-tight">
        Uri
      </Link>
      <nav className="flex items-baseline gap-5 text-sm text-neutral-600 sm:gap-6">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className="hover:text-neutral-900">
            {item.label}
          </Link>
        ))}
        <AdminLink />
      </nav>
    </header>
  );
}
