"use client";

import {
  parcelKey,
  tileColor,
  type ClaimedParcel,
  type ParcelCoords,
} from "@/components/parcels";
import { rarityFor } from "@/lib/game";

interface ParcelGridProps {
  slug: string;
  gridSize: number;
  claimed: Map<string, ClaimedParcel>;
  viewerId: string | null;
  selected: ParcelCoords | null;
  onSelect: (coords: ParcelCoords) => void;
}

/** Flat, keyboard-navigable fallback for the 3D surface. */
export function ParcelGrid({
  slug,
  gridSize,
  claimed,
  viewerId,
  selected,
  onSelect,
}: ParcelGridProps) {
  return (
    <div
      className="grid gap-[2px]"
      style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: gridSize * gridSize }).map((_, index) => {
        const x = index % gridSize;
        const y = Math.floor(index / gridSize);
        const owner = claimed.get(parcelKey(x, y));
        const rarity = rarityFor(slug, x, y);
        const isSelected = selected?.x === x && selected?.y === y;
        return (
          <button
            key={parcelKey(x, y)}
            type="button"
            aria-label={`Parcel ${x},${y} (${rarity})`}
            aria-pressed={isSelected}
            onClick={() => onSelect({ x, y })}
            className={`aspect-square rounded-[2px] transition ${
              isSelected ? "ring-2 ring-white" : ""
            }`}
            style={{
              background: tileColor(rarity, owner, viewerId),
              opacity: owner ? 1 : 0.55,
            }}
          />
        );
      })}
    </div>
  );
}
