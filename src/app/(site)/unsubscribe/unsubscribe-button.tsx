"use client";

import { useActionState } from "react";
import { confirmUnsubscribe, type UnsubscribeState } from "./actions";

export function UnsubscribeButton({ token }: { token: string }) {
  const [state, action, pending] = useActionState<UnsubscribeState>(() => confirmUnsubscribe(token), {});
  if (state.done) {
    return <p role="status" className="text-lg">Done. You won&apos;t get any more emails. Sorry to see you go!</p>;
  }
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Unsubscribing…" : "Unsubscribe"}
      </button>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
