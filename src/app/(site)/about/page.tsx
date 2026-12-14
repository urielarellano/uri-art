import type { Metadata } from "next";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="mb-8 text-3xl">About</h1>
      <p className="text-xl leading-relaxed">I&apos;m Uri. This is the crap I have been creating.</p>

      <section className="mt-20">
        <h2 className="mb-6 text-xl">Send your feelings</h2>
        <ContactForm />
      </section>
    </main>
  );
}
