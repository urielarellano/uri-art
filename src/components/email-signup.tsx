"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { signUp, type SignupState } from "@/app/(site)/subscribe/actions";
import { Turnstile } from "@/components/turnstile";
import type { SignupSettings } from "@/lib/subscribers";

/** The home page's email signup box. Heading and text come from admin Emails. */
export function EmailSignup({ settings }: { settings: SignupSettings }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(signUp, {});
  const startedRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (startedRef.current) startedRef.current.value = String(Date.now());
  }, []);

  return (
    <section className="max-w-xl">
      <h2 className="text-xl">{settings.heading}</h2>
      {settings.text && <p className="mt-2 whitespace-pre-line text-neutral-600">{settings.text}</p>}
      {state.ok ? (
        <p role="status" className="mt-6 text-neutral-700">
          Almost done! Check your inbox for an email with a link to confirm. (Already subscribed? Then you&apos;re all set.)
        </p>
      ) : (
        <form
          // Not `action={…}`: React then empties the fields afterwards, losing what was typed if there's an error.
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            startTransition(() => action(formData));
          }}
          className="mt-6 flex flex-col gap-4"
        >
          <input ref={startedRef} type="hidden" name="started_at" defaultValue="" />
          {/* Hidden from people; bots that fill every field get filtered out. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              First name
              <input name="first_name" required autoComplete="given-name" maxLength={100} className="field" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>
                Last name <span className="text-neutral-500">(optional)</span>
              </span>
              <input name="last_name" autoComplete="family-name" maxLength={100} className="field" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input name="email" type="email" required autoComplete="email" maxLength={320} className="field" />
          </label>
          {/* A new key after each send: a spam-check token only works once. */}
          <Turnstile key={state.sent ?? 0} />
          {state.error && (
            <p role="alert" className="text-sm text-red-700">
              {state.error}
            </p>
          )}
          <button type="submit" disabled={pending} className="btn self-start">
            {pending ? "Signing up…" : "Sign up"}
          </button>
        </form>
      )}
    </section>
  );
}
