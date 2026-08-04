import type { Parcel, Planet } from "@prisma/client";
import {
  accruedRent,
  parcelPrice,
  rentPerDay,
  type OwnedParcel,
  type Rarity,
} from "@/lib/game";

export type ParcelWithPlanet = Parcel & { planet: Planet };

export interface SerializedParcel {
  id: string;
  x: number;
  y: number;
  rarity: Rarity;
  upgradeLevel: number;
  purchasePrice: number;
  value: number;
  rentPerDay: number;
  pendingRent: number;
  collectedAt: string;
  planet: {
    slug: string;
    name: string;
    color: string;
    gridSize: number;
    basePrice: number;
    rentMultiplier: number;
  };
}

export function toOwnedParcel(parcel: ParcelWithPlanet): OwnedParcel {
  return {
    planet: {
      slug: parcel.planet.slug,
      basePrice: parcel.planet.basePrice,
      rentMultiplier: parcel.planet.rentMultiplier,
      gridSize: parcel.planet.gridSize,
    },
    parcel: {
      rarity: parcel.rarity as Rarity,
      upgradeLevel: parcel.upgradeLevel,
    },
    collectedAt: parcel.collectedAt,
  };
}

export function serializeParcel(
  parcel: ParcelWithPlanet,
  now: Date,
): SerializedParcel {
  const owned = toOwnedParcel(parcel);
  return {
    id: parcel.id,
    x: parcel.x,
    y: parcel.y,
    rarity: owned.parcel.rarity,
    upgradeLevel: parcel.upgradeLevel,
    purchasePrice: parcel.purchasePrice,
    value: parcelPrice(owned.planet, owned.parcel.rarity),
    rentPerDay: rentPerDay(owned.planet, owned.parcel),
    pendingRent: accruedRent(owned.planet, owned.parcel, parcel.collectedAt, now),
    collectedAt: parcel.collectedAt.toISOString(),
    planet: {
      slug: parcel.planet.slug,
      name: parcel.planet.name,
      color: parcel.planet.color,
      gridSize: parcel.planet.gridSize,
      basePrice: parcel.planet.basePrice,
      rentMultiplier: parcel.planet.rentMultiplier,
    },
  };
}
