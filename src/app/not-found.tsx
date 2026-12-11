import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-start justify-center px-6 py-24">
        <h1 className="text-3xl">That page doesn&apos;t exist, comrade.</h1>
        <Link href="/" className="mt-6 text-sm text-neutral-500 hover:text-neutral-900">
          ← Back home
        </Link>
      </main>
    </>
  );
}
