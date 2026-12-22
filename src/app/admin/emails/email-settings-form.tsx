import { SaveForm } from "@/components/admin/save-form";
import { NAME_TOKEN } from "@/lib/email/blocks";
import type { EmailSettings } from "@/lib/email/queue";
import type { WeeklySettings } from "@/lib/email/weekly";
import { allTimeZones, WEEKDAYS } from "@/lib/timezone";
import { saveEmailSettings } from "./email-actions";

export function EmailSettingsForm({ settings, weekly }: { settings: EmailSettings; weekly: WeeklySettings }) {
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
      <fieldset className="flex flex-col gap-3 border-t border-neutral-200 pt-4">
        <legend className="mb-1 text-sm font-medium">Weekly update</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="weekly_on" defaultChecked={weekly.on} />
          Send a weekly update of what&apos;s new (only when something was published or added by hand)
        </label>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          Every
          <select name="weekly_day" defaultValue={weekly.day} aria-label="Day" className="field w-auto">
            {WEEKDAYS.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          at
          <select name="weekly_hour" defaultValue={weekly.hour} aria-label="Hour" className="field w-auto">
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {`${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`}
              </option>
            ))}
          </select>
          <span className="text-neutral-500">in the time zone above</span>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Subject <span className="text-neutral-500">(you can edit it on each week&apos;s email too)</span>
          <input name="weekly_subject" defaultValue={weekly.subject} required maxLength={300} className="field" />
        </label>
      </fieldset>
    </SaveForm>
  );
}
