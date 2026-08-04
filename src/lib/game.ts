export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface PlanetStats {
  slug: string;
  basePrice: number;
  rentMultiplier: number;
  gridSize: number;
}

export interface ParcelStats {
  rarity: Rarity;
  upgradeLevel: number;
}

export const RARITIES: Rarity[] = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
];

export const RARITY_PRICE_MULTIPLIER: Record<Rarity, number> = {
  common: 1,
  uncommon: 1.6,
  rare: 2.8,
  epic: 5,
  legendary: 12,
};

export const RARITY_RENT_MULTIPLIER: Record<Rarity, number> = {
  common: 1,
  uncommon: 1.8,
  rare: 3.4,
  epic: 6.5,
  legendary: 18,
};

/** Rent produced by an un-upgraded common parcel on a 1x planet, per second. */
export const BASE_RENT_PER_SECOND = 0.0006;

export const MAX_UPGRADE_LEVEL = 5;

/** Rent stops accruing once a parcel has banked this many seconds of yield. */
export const RENT_ACCRUAL_CAP_SECONDS = 24 * 60 * 60;

export const STARTING_BUCKS = 2500;

/** Sponsored break: watch the full spot, pocket a buck, wait ten minutes. */
export const AD_REWARD_BUCKS = 1;
export const AD_REWARD_COOLDOWN_SECONDS = 10 * 60;
export const AD_WATCH_SECONDS = 15;

export interface AdRewardStatus {
  available: boolean;
  secondsRemaining: number;
  nextAvailableAt: string | null;
}

/** When the next sponsored break unlocks for a landlord. */
export function adRewardStatus(
  lastRewardAt: Date | null,
  now: Date,
): AdRewardStatus {
  if (!lastRewardAt) {
    return { available: true, secondsRemaining: 0, nextAvailableAt: null };
  }
  const readyAt = new Date(
    lastRewardAt.getTime() + AD_REWARD_COOLDOWN_SECONDS * 1000,
  );
  const secondsRemaining = Math.max(
    0,
    Math.ceil((readyAt.getTime() - now.getTime()) / 1000),
  );
  return {
    available: secondsRemaining === 0,
    secondsRemaining,
    nextAvailableAt: readyAt.toISOString(),
  };
}

/** The one and only currency of the tradable universe. */
export const CURRENCY_NAME = "Universe Bucks";
export const CURRENCY_SYMBOL = "UB";

/**
 * Deterministic 32-bit hash so every client renders the same universe without
 * needing a row in the database for each of the millions of unclaimed parcels.
 */
export function hashCoordinates(slug: string, x: number, y: number): number {
  let hash = 2166136261;
  const input = `${slug}:${x}:${y}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function rarityFor(slug: string, x: number, y: number): Rarity {
  const roll = hashCoordinates(slug, x, y) % 1000;
  if (roll < 6) return "legendary";
  if (roll < 46) return "epic";
  if (roll < 166) return "rare";
  if (roll < 416) return "uncommon";
  return "common";
}

export function parcelPrice(planet: PlanetStats, rarity: Rarity): number {
  return round2(planet.basePrice * RARITY_PRICE_MULTIPLIER[rarity]);
}

export function upgradeCost(planet: PlanetStats, parcel: ParcelStats): number {
  if (parcel.upgradeLevel >= MAX_UPGRADE_LEVEL) {
    throw new Error("Parcel is already fully upgraded");
  }
  const base = parcelPrice(planet, parcel.rarity);
  return round2(base * 0.75 * Math.pow(2, parcel.upgradeLevel));
}

/** Each upgrade level adds 40% of the parcel's base yield. */
export function upgradeYieldMultiplier(upgradeLevel: number): number {
  return 1 + 0.4 * upgradeLevel;
}

export function rentPerSecond(planet: PlanetStats, parcel: ParcelStats): number {
  return (
    BASE_RENT_PER_SECOND *
    planet.rentMultiplier *
    RARITY_RENT_MULTIPLIER[parcel.rarity] *
    upgradeYieldMultiplier(parcel.upgradeLevel)
  );
}

export function rentPerDay(planet: PlanetStats, parcel: ParcelStats): number {
  return round2(rentPerSecond(planet, parcel) * 86400);
}

/**
 * Rent banked by a parcel between `collectedAt` and `now`, clamped to the
 * accrual cap so idle players do not bank unbounded yield.
 */
export function accruedRent(
  planet: PlanetStats,
  parcel: ParcelStats,
  collectedAt: Date,
  now: Date,
): number {
  const elapsedSeconds = (now.getTime() - collectedAt.getTime()) / 1000;
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  const seconds = Math.min(elapsedSeconds, RENT_ACCRUAL_CAP_SECONDS);
  return round2(rentPerSecond(planet, parcel) * seconds);
}

export interface OwnedParcel {
  planet: PlanetStats;
  parcel: ParcelStats;
  collectedAt: Date;
}

export function totalAccruedRent(owned: OwnedParcel[], now: Date): number {
  return round2(
    owned.reduce(
      (sum, entry) =>
        sum + accruedRent(entry.planet, entry.parcel, entry.collectedAt, now),
      0,
    ),
  );
}

export function portfolioValue(owned: OwnedParcel[]): number {
  return round2(
    owned.reduce(
      (sum, entry) => sum + parcelPrice(entry.planet, entry.parcel.rarity),
      0,
    ),
  );
}

export function canAfford(bucks: number, price: number): boolean {
  return bucks + 1e-9 >= price;
}

export function formatBucks(amount: number): string {
  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${CURRENCY_SYMBOL}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
