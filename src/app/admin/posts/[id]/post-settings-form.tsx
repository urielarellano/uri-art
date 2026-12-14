import { DateTimeInput } from "@/components/admin/date-time-input";
import { SaveForm } from "@/components/admin/save-form";
import { isScheduled } from "@/lib/publish-time";
import { savePost } from "../actions";

type Props = {
  post: {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    published: boolean;
    published_at: string | null;
  };
};

export function PostSettingsForm({ post }: Props) {
  return (
    <SaveForm action={savePost}>
      <input type="hidden" name="id" value={post.id} />
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input name="title" defaultValue={post.title} required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={post.slug} className="field" />
        <span className="text-xs text-neutral-500">The post will live at /writing/{post.slug}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Short summary (optional, shown in the post list)
        <textarea name="excerpt" defaultValue={post.excerpt ?? ""} rows={2} className="field" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={post.published} />
        Published
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Go live at (optional)
        <DateTimeInput name="publish_at" defaultValue={isScheduled(post) ? post.published_at : null} className="field self-start" />
        <span className="text-xs text-neutral-500">
          With Published ticked, the post appears on the site at this time (your computer&apos;s time zone). Empty: right away.
        </span>
      </label>
    </SaveForm>
  );
}
