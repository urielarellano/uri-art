"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { Turnstile } from "@/components/turnstile";
import { sendMessage, type ContactState } from "./actions";

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendMessage, {});
  const startedRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (startedRef.current) startedRef.current.value = String(Date.now());
  }, []);

  if (state.ok) return <p className="text-neutral-700">Thanks! Your message was sent.</p>;

  return (
    <form
      // Not `action={…}`: React then empties the fields afterwards, losing the message if there's an error.
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => action(formData));
      }}
      className="flex flex-col gap-4"
    >
      <input ref={startedRef} type="hidden" name="started_at" defaultValue="" />
      {/* Hidden from people; bots that fill every field get filtered out. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span>
          Your name <span className="text-neutral-500">(required)</span>
        </span>
        <input name="name" required autoComplete="name" maxLength={200} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>
          Your email <span className="text-neutral-500">(required)</span>
        </span>
        <input name="email" type="email" required autoComplete="email" maxLength={320} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>
          Message <span className="text-neutral-500">(required)</span>
        </span>
        <textarea name="message" required rows={6} maxLength={5000} className="field" />
      </label>
      {/* A new key after each send: a spam-check token only works once. */}
      <Turnstile key={state.sent ?? 0} />
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
