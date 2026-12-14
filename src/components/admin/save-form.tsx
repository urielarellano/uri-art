"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";

type State = { error?: string; message?: string };
type Props = {
  /** Server action that saves the form. */
  action: (prev: State, formData: FormData) => Promise<State>;
  children: React.ReactNode;
};

/** A form with a green Save button that says when there are unsaved changes. */
export function SaveForm({ action, children }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const savedRef = useRef("");
  const [changed, setChanged] = useState(false);

  const check = () => {
    if (formRef.current) setChanged(serialize(new FormData(formRef.current)) !== savedRef.current);
  };

  const [state, save, pending] = useActionState<State, FormData>(async (prev, formData) => {
    const result = await action(prev, formData).catch(() => ({
      error: "Couldn't save. Check your connection and try again.",
    }));
    if (!result.error) savedRef.current = serialize(formData);
    check();
    return result;
  }, {});

  useEffect(() => {
    if (formRef.current && !savedRef.current) savedRef.current = serialize(new FormData(formRef.current));
  }, []);

  return (
    <form
      ref={formRef}
      // Not `action={…}`: React then resets the fields afterwards, which loses
      // what was typed if saving failed.
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => save(formData));
      }}
      onChange={check}
      className="flex flex-col gap-4"
    >
      {children}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button type="submit" disabled={pending} className="btn-save">
          {pending ? "Saving…" : "Save"}
        </button>
        <span role="status">
          {state.error && !pending && <span className="mr-4 text-red-700">{state.error}</span>}
          {changed && !pending && <span className="text-amber-700">Changes unsaved</span>}
          {!changed && !pending && state.message && <span className="text-green-700">{state.message}</span>}
        </span>
      </div>
    </form>
  );
}

function serialize(formData: FormData): string {
  return JSON.stringify([...formData.entries()]);
}
