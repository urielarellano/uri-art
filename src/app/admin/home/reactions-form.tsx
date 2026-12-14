import { SaveForm } from "@/components/admin/save-form";
import { saveReactionEmojis } from "./actions";

/** The emojis visitors can react with at the bottom of art and writing pages. */
export function ReactionsForm({ emojis }: { emojis: string[] }) {
  return (
    <SaveForm action={saveReactionEmojis}>
      <label className="flex flex-col gap-1 text-sm">
        Emojis visitors can react with
        <input name="emojis" defaultValue={emojis.join(" ")} placeholder="❤️ 🔥 😮 😂 😢" className="field text-xl tracking-widest" />
        <span className="text-xs text-neutral-500">
          Up to 10, in the order they should appear. To pick emojis, click in the box and press <kbd>Win</kbd> + <kbd>.</kbd>{" "}
          on Windows or <kbd>Ctrl</kbd> + <kbd>Cmd</kbd> + <kbd>Space</kbd> on a Mac. Leave empty to turn reactions off.
          Taking an emoji away hides its reactions; adding it back brings them back.
        </span>
      </label>
    </SaveForm>
  );
}
