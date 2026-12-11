import { Suspense } from "react";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { requireAdmin } from "@/lib/auth";
import { deleteMessage, setMessageRead } from "./actions";

export default function MessagesPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl">Messages</h1>
      <p className="text-sm text-neutral-500">From the contact box on the About page. Reply opens your email app.</p>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
        <MessageList />
      </Suspense>
    </div>
  );
}

async function MessageList() {
  const { supabase } = await requireAdmin();
  const { data: messages, error } = await supabase
    .from("messages")
    .select("id, name, email, body, read, created_at")
    .order("created_at", { ascending: false });
  if (error) return <p className="text-sm text-red-700">Couldn&apos;t load messages: {error.message}</p>;
  if (!messages?.length) return <p className="text-sm text-neutral-500">No messages yet.</p>;

  return (
    <ul className="flex flex-col gap-4">
      {messages.map((m) => (
        <li key={m.id} className={`rounded border p-4 ${m.read ? "border-neutral-200" : "border-neutral-900"}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className={m.read ? "" : "font-semibold"}>
              {m.name || "No name"} · {m.email}
            </span>
            <span className="text-xs text-neutral-500">{new Date(m.created_at).toLocaleString()}</span>
          </div>
          <p className="mt-3 whitespace-pre-line">{m.body}</p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Re: your message")}`} className="underline">
              Reply
            </a>
            <form action={setMessageRead.bind(null, m.id, !m.read)}>
              <button type="submit" className="text-neutral-500 hover:text-neutral-900">
                Mark as {m.read ? "unread" : "read"}
              </button>
            </form>
            <ConfirmDelete action={deleteMessage.bind(null, m.id)} label="Delete" confirmText="Delete this message?" />
          </div>
        </li>
      ))}
    </ul>
  );
}
