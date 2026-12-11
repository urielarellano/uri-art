"use client";

type Props = {
  /** Server action that deletes, already bound to the item. */
  action: () => Promise<void>;
  label: string;
  confirmText: string;
};

/** A red "Delete…" button that asks before doing anything. */
export function ConfirmDelete({ action, label, confirmText }: Props) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
    >
      <button type="submit" className="text-sm text-red-700 hover:underline">
        {label}
      </button>
    </form>
  );
}
