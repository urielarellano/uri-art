import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Subscribed", robots: { index: false } };

export default function ConfirmedPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="mb-6 text-3xl">You&apos;re subscribed</h1>
      <p className="text-lg leading-relaxed">Thanks for confirming! You&apos;ll get an email when there&apos;s something new.</p>
      <p className="mt-8">
        <Link href="/" className="underline underline-offset-4">
          Back to the site
        </Link>
      </p>
    </main>
  );
}
