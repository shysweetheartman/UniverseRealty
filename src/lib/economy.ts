import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";
import {
  MAX_UPGRADE_LEVEL,
  accruedRent,
  parcelPrice,
  rarityFor,
  round2,
  upgradeCost,
} from "@/lib/game";
import { serializeParcel, toOwnedParcel, type SerializedParcel } from "@/lib/portfolio";

export interface EconomyFailure {
  ok: false;
  status: number;
  message: string;
}

export type EconomyResult<T> = ({ ok: true } & T) | EconomyFailure;

/** Tolerance mirroring `canAfford`, so a purchase may exactly drain a wallet. */
const CREDIT_EPSILON = 1e-9;

type Db = PrismaClient | Prisma.TransactionClient;

class InsufficientCredits extends Error {}
class Conflict extends Error {}

function failure(message: string, status: number): EconomyFailure {
  return { ok: false, status, message };
}

/**
 * Conditionally debits a wallet in a single statement so two concurrent
 * requests can never spend the same credits twice. Returns false when the
 * balance no longer covers the amount.
 */
async function debit(db: Db, userId: string, amount: number): Promise<boolean> {
  const result = await db.user.updateMany({
    where: { id: userId, credits: { gte: amount - CREDIT_EPSILON } },
    data: { credits: { decrement: amount } },
  });
  return result.count === 1;
}

async function creditsOf(db: Db, userId: string): Promise<number> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { credits: true },
  });
  return round2(user.credits);
}

export async function buyParcel(
  userId: string,
  input: { slug: string; x: number; y: number },
  prisma: PrismaClient = defaultPrisma,
): Promise<EconomyResult<{ parcel: SerializedParcel; credits: number }>> {
  const planet = await prisma.planet.findUnique({ where: { slug: input.slug } });
  if (!planet) return failure("Unknown celestial body", 404);
  if (input.x >= planet.gridSize || input.y >= planet.gridSize) {
    return failure("Those coordinates are off the map", 400);
  }

  const rarity = rarityFor(planet.slug, input.x, input.y);
  const price = parcelPrice(planet, rarity);

  try {
    return await prisma.$transaction(async (tx) => {
      const parcel = await tx.parcel.create({
        data: {
          planetId: planet.id,
          ownerId: userId,
          x: input.x,
          y: input.y,
          rarity,
          purchasePrice: price,
        },
        include: { planet: true },
      });
      if (!(await debit(tx, userId, price))) {
        throw new InsufficientCredits("Not enough credits for this parcel");
      }
      await tx.transaction.create({
        data: {
          userId,
          parcelId: parcel.id,
          type: "purchase",
          amount: -price,
        },
      });
      return {
        ok: true as const,
        parcel: serializeParcel(parcel, new Date()),
        credits: await creditsOf(tx, userId),
      };
    });
  } catch (error) {
    if (error instanceof InsufficientCredits) return failure(error.message, 402);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return failure("That parcel is already claimed", 409);
    }
    throw error;
  }
}

export async function upgradeParcel(
  userId: string,
  parcelId: string,
  prisma: PrismaClient = defaultPrisma,
): Promise<
  EconomyResult<{ parcel: SerializedParcel; credits: number; banked: number }>
> {
  const parcel = await prisma.parcel.findUnique({
    where: { id: parcelId },
    include: { planet: true },
  });
  if (!parcel || parcel.ownerId !== userId) {
    return failure("You do not own that parcel", 404);
  }
  if (parcel.upgradeLevel >= MAX_UPGRADE_LEVEL) {
    return failure("This parcel is already fully upgraded", 409);
  }

  const owned = toOwnedParcel(parcel);
  const cost = upgradeCost(owned.planet, owned.parcel);
  const now = new Date();
  const banked = accruedRent(owned.planet, owned.parcel, parcel.collectedAt, now);

  try {
    return await prisma.$transaction(async (tx) => {
      // Bank rent earned at the old rate first, otherwise the upgrade would
      // retroactively pay out already-elapsed time at the new, higher rate.
      const claimed = await tx.parcel.updateMany({
        where: {
          id: parcel.id,
          ownerId: userId,
          upgradeLevel: parcel.upgradeLevel,
          collectedAt: parcel.collectedAt,
        },
        data: { upgradeLevel: { increment: 1 }, collectedAt: now },
      });
      if (claimed.count !== 1) {
        throw new Conflict("That parcel changed while you were upgrading it");
      }
      if (banked > 0) {
        await tx.user.update({
          where: { id: userId },
          data: { credits: { increment: banked } },
        });
        await tx.transaction.create({
          data: { userId, parcelId: parcel.id, type: "rent", amount: banked },
        });
      }
      if (!(await debit(tx, userId, cost))) {
        throw new InsufficientCredits("Not enough credits for this upgrade");
      }
      await tx.transaction.create({
        data: { userId, parcelId: parcel.id, type: "upgrade", amount: -cost },
      });
      const updated = await tx.parcel.findUniqueOrThrow({
        where: { id: parcel.id },
        include: { planet: true },
      });
      return {
        ok: true as const,
        parcel: serializeParcel(updated, now),
        credits: await creditsOf(tx, userId),
        banked,
      };
    });
  } catch (error) {
    if (error instanceof InsufficientCredits) return failure(error.message, 402);
    if (error instanceof Conflict) return failure(error.message, 409);
    throw error;
  }
}

export async function collectRent(
  userId: string,
  prisma: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<EconomyResult<{ collected: number; credits: number }>> {
  const parcels = await prisma.parcel.findMany({
    where: { ownerId: userId },
    include: { planet: true },
  });

  return prisma.$transaction(async (tx) => {
    let collected = 0;
    for (const parcel of parcels) {
      const owned = toOwnedParcel(parcel);
      const pending = accruedRent(
        owned.planet,
        owned.parcel,
        parcel.collectedAt,
        now,
      );
      if (pending <= 0) continue;
      // Only bank rent for parcels whose timestamp we actually advance, so a
      // double-clicked collect cannot pay the same seconds out twice.
      const settled = await tx.parcel.updateMany({
        where: { id: parcel.id, collectedAt: parcel.collectedAt },
        data: { collectedAt: now },
      });
      if (settled.count === 1) collected += pending;
    }

    collected = round2(collected);
    if (collected <= 0) {
      return {
        ok: true as const,
        collected: 0,
        credits: await creditsOf(tx, userId),
      };
    }

    await tx.user.update({
      where: { id: userId },
      data: { credits: { increment: collected } },
    });
    await tx.transaction.create({
      data: { userId, type: "rent", amount: collected },
    });
    return {
      ok: true as const,
      collected,
      credits: await creditsOf(tx, userId),
    };
  });
}
