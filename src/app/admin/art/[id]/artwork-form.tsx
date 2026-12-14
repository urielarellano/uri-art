import { SaveForm } from "@/components/admin/save-form";
import { updateArtwork } from "../actions";

type Props = {
  art: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    category: string;
    made_on: string | null;
    published: boolean;
  };
};

export function ArtworkForm({ art }: Props) {
  return (
    <SaveForm action={updateArtwork}>
      <input type="hidden" name="id" value={art.id} />
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input name="title" defaultValue={art.title} className="field" />
      </label>
      <div className="flex gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name="category" value="finished" defaultChecked={art.category === "finished"} />
          Finished piece
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="category" value="sketch" defaultChecked={art.category === "sketch"} />
          Sketch
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Description (optional)
        <textarea name="description" defaultValue={art.description ?? ""} rows={4} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Date made (optional)
        <input type="date" name="made_on" defaultValue={art.made_on ?? ""} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        URL name
        <input name="slug" defaultValue={art.slug} className="field" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={art.published} />
        Published
      </label>
    </SaveForm>
  );
}
