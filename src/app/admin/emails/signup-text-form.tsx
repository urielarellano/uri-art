import { SaveForm } from "@/components/admin/save-form";
import type { SignupSettings } from "@/lib/subscribers";
import { saveSignupText } from "./actions";

export function SignupTextForm({ settings }: { settings: SignupSettings }) {
  return (
    <SaveForm action={saveSignupText}>
      <label className="flex flex-col gap-1 text-sm">
        Heading
        <input name="heading" defaultValue={settings.heading} required maxLength={200} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Text under the heading <span className="text-neutral-500">(optional)</span>
        <textarea name="text" defaultValue={settings.text} rows={3} maxLength={1000} className="field" />
      </label>
    </SaveForm>
  );
}
