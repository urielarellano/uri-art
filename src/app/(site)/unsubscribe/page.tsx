import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { subscriberForUnsubscribe } from "@/lib/subscribers";
import { UnsubscribeButton } from "./unsubscribe-button";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

/**
 * Where the "Unsubscribe" link at the bottom of every email goes. It asks
 * before unsubscribing, because some email programs open every link in an
 * email to check it, which would otherwise unsubscribe people by accident.
 */
export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="mb-6 text-3xl">Unsubscribe</h1>
      <Suspense fallback={<p className="text-neutral-500">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  const { token } = await searchParams;
  const subscriber = typeof token === "string" ? await subscriberForUnsubscribe(token) : null;

  if (!subscriber || typeof token !== "string") {
    return (
      <p className="text-lg leading-relaxed">
        This unsubscribe link doesn&apos;t work. Please use the link at the bottom of your latest email, or{" "}
        <Link href="/about" className="underline underline-offset-4">
          send me a message
        </Link>{" "}
        and I&apos;ll take you off the list.
      </p>
    );
  }
  if (subscriber.status === "unsubscribed") {
    return <p className="text-lg">{subscriber.email} is already unsubscribed. You won&apos;t get any more emails.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="text-lg leading-relaxed">
        Stop sending emails to <strong className="font-medium">{subscriber.email}</strong>?
      </p>
      <UnsubscribeButton token={token} />
    </div>
  );
}
