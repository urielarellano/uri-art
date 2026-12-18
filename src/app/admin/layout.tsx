import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { NavLink } from "@/components/nav-link";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const NAV = [
  { href: "/admin", label: "Home", exact: true },
  { href: "/admin/writing", label: "Writing", also: ["/admin/posts"] },
  { href: "/admin/art", label: "Art", also: ["/admin/series"] },
  { href: "/admin/emails", label: "Emails" },
];

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-col">
      {/* Same width and padding as <main>, so the nav lines up with the content. */}
      <header className="mx-auto w-full max-w-3xl px-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-neutral-200 py-3 text-sm">
          <nav aria-label="Admin" className="flex items-center gap-x-5">
            {/* Text underlines don't apply to an icon, so this draws a matching line. */}
            <NavLink
              href="/admin/messages"
              aria-label="Messages"
              title="Messages"
              className="relative -m-1 p-1 after:absolute after:inset-x-1 after:bottom-1 after:hidden after:h-px after:bg-current hover:text-neutral-500 aria-[current]:after:block"
            >
              {/* Speech bubble icon (messages from the contact box; the email list is the Emails tab) */}
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-4.5 3.5v-3.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z" />
              </svg>
            </NavLink>
            {NAV.map(({ label, ...item }) => (
              <NavLink
                key={item.href}
                {...item}
                className="font-medium underline-offset-4 hover:text-neutral-500 aria-[current]:underline has-[[data-pending]]:underline"
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <Link href="/" className="text-neutral-500 hover:text-neutral-900">View site</Link>
          <div className="ml-auto flex items-center gap-5">
            <ThemeToggle />
            <form action={signOut}>
              <button type="submit" className="text-neutral-500 hover:text-neutral-900">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
