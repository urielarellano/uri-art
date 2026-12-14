"use client";

import { useActionState } from "react";
import { importGoogleDoc, type ActionState } from "../posts/actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(importGoogleDoc, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Google Doc link
        <input
          name="link"
          type="url"
          required
          placeholder="https://docs.google.com/document/d/…"
          className="field"
        />
      </label>
      <p className="text-xs text-neutral-500">
        The doc must be shared as &ldquo;Anyone with the link&rdquo;. Importing the same doc again updates its post.
      </p>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn self-start">
        {pending ? "Importing…" : "Import"}
      </button>
    </form>
  );
}
