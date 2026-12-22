import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { EmailPreview } from "@/components/admin/email-preview";
import { requireAdmin } from "@/lib/auth";
import { cleanBlocks } from "@/lib/email/blocks";
import { loadEmailSettings, DAILY_LIMIT } from "@/lib/email/queue";
import { loadWeeklySettings, nextSlot } from "@/lib/email/weekly";
import { siteUrl } from "@/lib/site-url";
import { formatInZone } from "@/lib/timezone";
import { deleteEmail, retryFailed } from "../email-actions";
import { EmailEditor } from "./email-editor";

export default function EmailPage({ params }: PageProps<"/admin/emails/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      <Email params={params} />
    </Suspense>
  );
}

async function Email({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  // Everything the page needs in one round trip, instead of one query after another.
  const [{ data: email }, settings, weeklySettings, { data: first }, { count }] = await Promise.all([
    supabase
      .from("emails")
      .select("id, subject, preheader, blocks, status, kind, weekly_held, scheduled_at, sent_at")
      .eq("id", id)
      .maybeSingle(),
    loadEmailSettings(supabase),
    loadWeeklySettings(supabase),
    supabase.from("subscribers").select("first_name").eq("status", "confirmed").order("confirmed_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("subscribers").select("id", { count: "exact", head: true }).eq("status", "confirmed"),
  ]);
  if (!email) notFound();
  const blocks = cleanBlocks(email.blocks);
  const common = { footer: settings.footer, fallbackName: settings.fallbackName, siteUrl: siteUrl(), previewName: first?.first_name ?? "" };

  const back = (
    <Link href="/admin/emails" className="text-sm underline underline-offset-4">
      ← Emails
    </Link>
  );

  if (email.status === "sending" || email.status === "sent") {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <h1 className="text-xl">{email.subject || "(no subject)"}</h1>
        <Suspense fallback={null}>
          <Delivery id={id} status={email.status} sentAt={email.sent_at} timezone={settings.timezone} />
        </Suspense>
        <EmailPreview subject={email.subject} preheader={email.preheader} blocks={blocks} {...common} />
      </div>
    );
  }

  const isWeekly = email.kind === "weekly" && email.status === "draft";
  const weekly = isWeekly ? weeklySettings : null;
  return (
    // On wide screens, breaks out of the admin's narrow column (centered, up to 76rem) to fit the editor and preview side by side.
    <div className="flex flex-col gap-6 lg:relative lg:left-1/2 lg:w-[min(76rem,calc(100vw-3rem))] lg:-translate-x-1/2">
      {back}
      <h1 className="text-xl">{isWeekly ? "Weekly update" : email.status === "scheduled" ? "Scheduled email" : "New email"}</h1>
      <EmailEditor
        id={id}
        initialSubject={email.subject}
        initialPreheader={email.preheader}
        initialBlocks={blocks}
        status={email.status as "draft" | "scheduled"}
        weekly={weekly ? { held: email.weekly_held, nextLabel: formatInZone(nextSlot(weekly).toISOString(), weekly.timezone) } : null}
        scheduledLabel={email.scheduled_at ? formatInZone(email.scheduled_at, settings.timezone) : ""}
        timezone={settings.timezone}
        subscriberCount={count ?? 0}
        {...common}
      />
    </div>
  );
}

/** How far a sent email has got, and who it failed for. */
async function Delivery({ id, status, sentAt, timezone }: { id: string; status: string; sentAt: string | null; timezone: string }) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("email_recipients").select("to_email, status, error").eq("email_id", id);
  const rows = data ?? [];
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const failed = rows.filter((r) => r.status === "failed");
  const waiting = count("pending") + count("sending");

  async function retry() {
    "use server";
    await retryFailed(id);
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        <span className="text-2xl">{count("sent")}</span> of {rows.length - count("skipped")} sent
        {status === "sent" && sentAt && <span className="text-neutral-500"> · finished {formatInZone(sentAt, timezone)}</span>}
      </p>
      {waiting > 0 && (
        <p className="text-amber-700">
          {waiting} still waiting. Resend&apos;s free plan allows about {DAILY_LIMIT} emails a day, so the rest go out over the next
          day or two by themselves. Refresh this page to see progress.
        </p>
      )}
      {count("skipped") > 0 && <p className="text-neutral-500">{count("skipped")} skipped (unsubscribed before it reached them).</p>}
      {failed.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-red-700">{failed.length} failed:</p>
          <ul className="list-disc pl-5">
            {failed.map((r) => (
              <li key={r.to_email}>
                {r.to_email} <span className="text-neutral-500">· {r.error}</span>
              </li>
            ))}
          </ul>
          <form action={retry}>
            <button type="submit" className="btn-secondary">
              Try the failed ones again
            </button>
          </form>
        </div>
      )}
      <div>
        <ConfirmDelete action={deleteEmail.bind(null, id)} label="Delete this email and its history" confirmText="Delete this email and its sending history? This can't be undone." />
      </div>
    </div>
  );
}
