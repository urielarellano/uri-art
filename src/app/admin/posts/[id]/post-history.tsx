"use client";

import { useEffect, useState } from "react";
import type { VersionInfo } from "../editor-actions";

type Props = {
  load: () => Promise<VersionInfo[]>;
  /** Changes when there may be new versions. */
  refreshKey: number;
  published: boolean;
  onRestore: (versionId: string) => void;
  onRestorePublished: () => void;
};

/** Earlier versions of a draft. Restoring one keeps the current text as a version too. */
export function PostHistory({ load, refreshKey, published, onRestore, onRestorePublished }: Props) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    load().then(
      (list) => {
        if (!current) return;
        setVersions(list);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [load, refreshKey]);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg">History</h2>
      <p className="text-sm text-neutral-500">
        &ldquo;Save draft&rdquo; adds a version, and one is added automatically about every 10 minutes while you write.
        Restoring a version keeps the current text here too. Publishing clears the history.
      </p>
      {failed && <p className="text-sm text-red-700">Couldn&apos;t load the history.</p>}
      {(published || Boolean(versions?.length)) && (
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
          {published && <Row label="Published version" detail="What visitors see now" onRestore={onRestorePublished} />}
          {versions?.map((v) => (
            <Row
              key={v.id}
              label={new Date(v.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              detail={[
                v.automatic ? "Automatic" : "Saved by you",
                v.title || "Untitled",
                `${v.words} word${v.words === 1 ? "" : "s"}`,
                `${v.artworks} artwork${v.artworks === 1 ? "" : "s"}`,
              ].join(" · ")}
              onRestore={() => onRestore(v.id)}
            />
          ))}
        </ul>
      )}
      {versions?.length === 0 && !published && <p className="text-sm text-neutral-500">No versions yet.</p>}
    </section>
  );
}

function Row({ label, detail, onRestore }: { label: string; detail: string; onRestore: () => void }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block">{label}</span>
        <span className="block truncate text-xs text-neutral-500">{detail}</span>
      </span>
      <button type="button" onClick={onRestore} className="btn-secondary shrink-0">
        Restore
      </button>
    </li>
  );
}
