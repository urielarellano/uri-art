import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/login/actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-neutral-200 px-5 py-3 text-sm">
        <Link href="/admin/home" className="font-medium">Home</Link>
        <Link href="/admin" className="font-medium">Writing</Link>
        <Link href="/admin/art" className="font-medium">Art</Link>
        <Link href="/admin/messages" aria-label="Messages" title="Messages" className="-m-1 p-1 hover:text-neutral-500">
          {/* Envelope icon */}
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
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3.5 6.5 12 13l8.5-6.5" />
          </svg>
        </Link>
        <Link href="/" className="text-neutral-500 hover:text-neutral-900">View site</Link>
        <form action={signOut} className="ml-auto">
          <button type="submit" className="text-neutral-500 hover:text-neutral-900">Log out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
