import { SaveForm } from "@/components/admin/save-form";
import { updateSeries } from "../../art/actions";

type Props = {
  series: { id: string; title: string; slug: string; description: string | null; is_story: boolean; published: boolean };
};

export function SeriesForm({ series }: Props) {
  return (
    <SaveForm action={updateSeries}>
      <input type="hidden" name="id" value={series.id} />
      <label className="flex flex-col gap-1 text-sm">
        Name
        <input name="title" defaultValue={series.title} required className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Description (optional)
        <textarea name="description" defaultValue={series.description ?? ""} rows={4} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={series.slug} className="field" />
        <span className="text-xs text-neutral-500">The series lives at /art/series/{series.slug}</span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_story" defaultChecked={series.is_story} />
        Ordered story (unchecked is a collection)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={series.published} />
        Published (unchecked hides the series page; its pieces still show in Finished/Sketches)
      </label>
    </SaveForm>
  );
}
