import Link from "next/link";
import { AdminLink } from "./admin-link";
import { NavLink } from "./nav-link";
import { SurpriseButton } from "./surprise-button";
import { ThemeToggle } from "./theme-toggle";

const NAV = [
  { href: "/art", label: "Art" },
  { href: "/writing", label: "Writing" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-baseline justify-between gap-6 px-6 py-6">
      <Link href="/" className="font-heading text-lg tracking-tight">
        Uri
      </Link>
      <nav className="flex items-baseline gap-5 text-sm text-neutral-600 sm:gap-6">
        {NAV.map((item) => (
          <NavLink
            key={item.href}
            href={item.href}
            className="underline-offset-4 hover:text-neutral-900 aria-[current]:text-neutral-900 aria-[current]:underline has-[[data-pending]]:text-neutral-900 has-[[data-pending]]:underline"
          >
            {item.label}
          </NavLink>
        ))}
        <AdminLink />
        <SurpriseButton />
        <ThemeToggle />
      </nav>
    </header>
  );
}
