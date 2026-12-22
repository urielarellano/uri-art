"use client";

import { useState } from "react";
import { ArtTile } from "@/components/admin/art-tile";
import type { AdminArtTile, ArtFilters } from "@/lib/admin-art";
import { loadMoreArt } from "./actions";

/** The admin art grid: the first page from the server, and a "Load more" button for the rest. */
export function ArtGridMore({ initial, total, filters }: { initial: AdminArtTile[]; total: number; filters: ArtFilters }) {
  const [tiles, setTiles] = useState(initial);
  const [count, setCount] = useState(total);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const more = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await loadMoreArt(filters, tiles.length);
      if (result.error) throw new Error(result.error);
      // Skip any piece already shown (one uploaded meanwhile shifts the pages).
      setTiles((current) => [...current, ...result.tiles.filter((t) => !current.some((c) => c.id === t.id))]);
      setCount(result.total);
    } catch {
      setError("Couldn't load more. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {tiles.map((art) => (
          <li key={art.id}>
            <ArtTile art={art} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {tiles.length < count && (
          <button type="button" onClick={more} disabled={loading} className="btn-secondary">
            {loading ? "Loading…" : "Load more"}
          </button>
        )}
        <span className="text-neutral-500">
          Showing {tiles.length} of {count}
        </span>
        {error && <span className="text-red-700">{error}</span>}
      </div>
    </div>
  );
}
