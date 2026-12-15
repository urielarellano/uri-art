import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Link expired", robots: { index: false } };

export default function InvalidLinkPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="mb-6 text-3xl">This link doesn&apos;t work anymore</h1>
      <p className="text-lg leading-relaxed">
        Confirmation links last a week. To subscribe, sign up again on the{" "}
        <Link href="/" className="underline underline-offset-4">
          home page
        </Link>{" "}
        and you&apos;ll get a new one.
      </p>
    </main>
  );
}
