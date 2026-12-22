import { Suspense } from "react";
import Link from "next/link";
import { Collapsible } from "@/components/admin/collapsible";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { requireAdmin } from "@/lib/auth";
import { loadEmailSettings } from "@/lib/email/queue";
import { ensureUpcomingWeekly, findWeeklyDraft, loadWeeklySettings, nextSlot } from "@/lib/email/weekly";
import { formatPostDate } from "@/lib/posts";
import { formatInZone } from "@/lib/timezone";
import { DEFAULT_SIGNUP } from "@/lib/subscribers";
import { deleteSubscriber } from "./actions";
import { createEmail } from "./email-actions";
import { EmailSettingsForm } from "./email-settings-form";
import { SignupTextForm } from "./signup-text-form";

const loading = <p className="text-sm text-neutral-500">Loading…</p>;

/** The email list: your emails (write, schedule, history), who's subscribed, and the home page signup box. */
export default function EmailsPage() {
  return (
    <div className="flex flex-col">
      <h1 className="mb-2 text-xl">Emails</h1>
      <Suspense fallback={null}>
        <SetupCheck />
      </Suspense>
      <Collapsible id="emails" title="Emails" defaultOpen>
        <Suspense fallback={loading}>
          <EmailList />
        </Suspense>
      </Collapsible>
      <Collapsible id="email-settings" title="Email settings">
        <Suspense fallback={loading}>
          <EmailSettingsBox />
        </Suspense>
      </Collapsible>
      <Collapsible id="subscribers" title="Subscribers">
        <Suspense fallback={loading}>
          <SubscriberList />
        </Suspense>
      </Collapsible>
      <Collapsible id="signup-box" title="Signup box">
        <Suspense fallback={loading}>
          <SignupBox />
        </Suspense>
      </Collapsible>
    </div>
  );
}

/** Lists the settings the email list still needs, if any (names only, never values). */
async function SetupCheck() {
  await requireAdmin();
  const missing = [
    ["RESEND_API_KEY", "sends the emails"],
    ["SUPABASE_SECRET_KEY", "saves signups and sends emails"],
    ["CRON_SECRET", "lets Supabase's 5-minute timer send scheduled emails"],
    ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "spam check, shown in the form"],
    ["TURNSTILE_SECRET_KEY", "spam check, on the server"],
  ].filter(([name]) => !process.env[name]);
  if (!missing.length) return null;
  return (
    <div className="my-4 rounded border border-amber-600 bg-amber-50 p-4 text-sm">
      <p className="font-medium text-amber-700">Not fully set up: these settings are missing.</p>
      <ul className="mt-2 list-disc pl-5">
        {missing.map(([name, what]) => (
          <li key={name}>
            <code>{name}</code> <span className="text-neutral-500">({what})</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-neutral-600">
        Add them to <code>.env.local</code> (on this computer) and in Vercel → Settings → Environment Variables (the live site), then
        restart or redeploy.
      </p>
    </div>
  );
}

const STATUS = {
  confirmed: { label: "Subscribed", className: "text-green-700" },
  pending: { label: "Hasn't confirmed yet", className: "text-amber-700" },
  unsubscribed: { label: "Unsubscribed", className: "text-neutral-500" },
} as const;

async function SubscriberList() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("subscribers")
    .select("id, email, first_name, last_name, status, created_at, confirmed_at, unsubscribed_at")
    .order("created_at", { ascending: false });
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    return (
      <p className="text-sm text-red-700">
        {missing ? "Not set up yet: run supabase/2026-12-email-signup.sql in the Supabase SQL editor." : `Couldn't load subscribers: ${error.message}`}
      </p>
    );
  }
  const count = (status: keyof typeof STATUS) => data.filter((s) => s.status === status).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <span className="text-2xl">{count("confirmed")}</span> subscribed
        <span className="text-neutral-500">
          {" "}
          · {count("pending")} waiting to confirm · {count("unsubscribed")} unsubscribed
        </span>
      </p>
      <p className="text-sm text-neutral-500">
        People are only on the list once they click the link in the confirmation email. Remove takes someone off completely,
        for example if they ask you to delete their details.
      </p>
      {data.length ? (
        <ul className="flex flex-col divide-y divide-neutral-200 border-y border-neutral-200">
          {data.map((s) => {
            const status = STATUS[s.status as keyof typeof STATUS];
            const since = s.status === "confirmed" ? s.confirmed_at : s.status === "unsubscribed" ? s.unsubscribed_at : s.created_at;
            return (
              <li key={s.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    {s.first_name} {s.last_name}
                    <span className="text-neutral-500"> · {s.email}</span>
                  </p>
                  <p className={`text-xs ${status?.className ?? ""}`}>
                    {status?.label ?? s.status}
                    {since && <span className="text-neutral-500"> · {formatPostDate(since)}</span>}
                  </p>
                </div>
                <ConfirmDelete
                  action={deleteSubscriber.bind(null, s.id)}
                  label="Remove"
                  confirmText={`Remove ${s.email} from the list completely? This can't be undone.`}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">No one yet.</p>
      )}
    </div>
  );
}

async function SignupBox() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("site_settings").select("signup_heading, signup_text").eq("id", 1).maybeSingle();
  const settings = data ? { heading: data.signup_heading, text: data.signup_text } : DEFAULT_SIGNUP;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-neutral-500">
        The box on the home page where people sign up. They give their first name (last name optional) and email. To show
        or hide it, or move it, go to{" "}
        <Link href="/admin" className="underline underline-offset-4">
          Home
        </Link>{" "}
        → Home page sections → Email signup.
      </p>
      <SignupTextForm settings={settings} />
    </div>
  );
}

const EMAIL_STATUS = {
  draft: { label: "Draft", className: "text-neutral-500" },
  scheduled: { label: "Scheduled", className: "text-green-700" },
  sending: { label: "Sending", className: "text-amber-700" },
  sent: { label: "Sent", className: "text-neutral-500" },
} as const;

async function EmailList() {
  const { supabase } = await requireAdmin();
  // One round trip for all three, instead of one after another.
  const [{ data, error }, weekly, draft] = await Promise.all([
    supabase
      .from("emails")
      .select("id, subject, kind, status, scheduled_at, sent_at, updated_at")
      .or("kind.eq.manual,status.neq.draft") // The weekly draft waiting for its time is shown separately, above.
      .order("updated_at", { ascending: false })
      .limit(50),
    loadWeeklySettings(supabase),
    findWeeklyDraft(supabase),
  ]);
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    return (
      <p className="text-sm text-red-700">
        {missing ? "Not set up yet: run supabase/2026-12-email-compose.sql in the Supabase SQL editor." : `Couldn't load emails: ${error.message}`}
      </p>
    );
  }
  const timezone = weekly.timezone;
  const upcoming = await ensureUpcomingWeekly(supabase, weekly, draft);
  return (
    <div className="flex flex-col gap-4">
      {upcoming && (
        <Link href={`/admin/emails/${upcoming.id}`} className="block rounded border border-neutral-300 p-4 text-sm hover:border-neutral-500">
          <span className="font-medium">Weekly update</span>
          <span className="block text-neutral-500">
            {upcoming.held ? "On hold: skips " : "Next goes out "}
            {formatInZone(nextSlot(weekly).toISOString(), timezone)}
            {upcoming.held && ", then carries on"}
          </span>
          <span className="block text-xs text-neutral-500">See what&apos;s in it, add your own writing, or hold this week →</span>
        </Link>
      )}
      <form action={createEmail}>
        <button type="submit" className="btn">
          New email
        </button>
      </form>
      {data.length ? (
        <ul className="flex flex-col divide-y divide-neutral-200 border-y border-neutral-200">
          {data.map((e) => {
            const status = EMAIL_STATUS[e.status as keyof typeof EMAIL_STATUS];
            const when = e.status === "sent" ? e.sent_at : e.status === "draft" ? e.updated_at : e.scheduled_at;
            return (
              <li key={e.id} className="py-3 text-sm">
                <Link href={`/admin/emails/${e.id}`} className="underline-offset-4 hover:underline">
                  {e.subject || "(no subject)"}
                </Link>
                {e.kind === "weekly" && <span className="ml-2 text-xs text-neutral-500">weekly update</span>}
                <p className={`text-xs ${status.className}`}>
                  {status.label}
                  {when && <span className="text-neutral-500"> · {formatInZone(when, timezone)}</span>}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">No emails yet.</p>
      )}
    </div>
  );
}

async function EmailSettingsBox() {
  const { supabase } = await requireAdmin();
  const [settings, weekly] = await Promise.all([loadEmailSettings(supabase), loadWeeklySettings(supabase)]);
  return <EmailSettingsForm settings={settings} weekly={weekly} />;
}
