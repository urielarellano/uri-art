/**
 * Change a field's value as if it had been typed: forms notice it (the admin's
 * "Changes unsaved") and React's own bookkeeping stays right. Browser-only.
 */
export function setTyped(input: HTMLInputElement | null, text: string) {
  if (!input) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
