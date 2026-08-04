import type { Rarity } from "@/lib/game";

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#64748b",
  uncommon: "#22c55e",
  rare: "#3b82f6",
  epic: "#a855f7",
  legendary: "#f59e0b",
};

export const OWNED_BY_ME_COLOR = "#34d399";
export const OWNED_BY_OTHER_COLOR = "#ef4444";

export interface ClaimedParcel {
  id: string;
  x: number;
  y: number;
  rarity: Rarity;
  upgradeLevel: number;
  ownerId: string;
  ownerName: string;
}

export interface ParcelCoords {
  x: number;
  y: number;
}

export function parcelKey(x: number, y: number): string {
  return `${x}:${y}`;
}

/** Tile colour: ownership wins over rarity, because who owns it matters more. */
export function tileColor(
  rarity: Rarity,
  claimed: ClaimedParcel | undefined,
  viewerId: string | null,
): string {
  if (!claimed) return RARITY_COLOR[rarity];
  return claimed.ownerId === viewerId ? OWNED_BY_ME_COLOR : OWNED_BY_OTHER_COLOR;
}

/** Claimed plots stand proud of the surface, and each upgrade adds a storey. */
export function tileHeight(claimed: ClaimedParcel | undefined): number {
  if (!claimed) return 0.12;
  return 0.4 + 0.45 * claimed.upgradeLevel;
}
