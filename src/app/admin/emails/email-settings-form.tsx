import { SaveForm } from "@/components/admin/save-form";
import { NAME_TOKEN } from "@/lib/email/blocks";
import type { EmailSettings } from "@/lib/email/queue";
import { allTimeZones } from "@/lib/timezone";
import { saveEmailSettings } from "./email-actions";

export function EmailSettingsForm({ settings }: { settings: EmailSettings }) {
  const zones = allTimeZones();
  if (!zones.includes(settings.timezone)) zones.unshift(settings.timezone);
  return (
    <SaveForm action={saveEmailSettings}>
      <label className="flex flex-col gap-1 text-sm">
        My time zone
        <select name="timezone" defaultValue={settings.timezone} className="field">
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <span className="text-neutral-500">Scheduled times (and the weekly update, later) use this. Change it when you move.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Word for {NAME_TOKEN} when someone has no first name
        <input name="fallback" defaultValue={settings.fallbackName} required maxLength={40} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        End-of-email note <span className="text-neutral-500">(added to every email, above the unsubscribe line; optional)</span>
        <textarea name="footer" defaultValue={settings.footer} rows={4} maxLength={2000} className="field" />
      </label>
    </SaveForm>
  );
}
