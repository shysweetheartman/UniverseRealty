import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";
import {
  AD_REWARD_BUCKS,
  AD_REWARD_COOLDOWN_SECONDS,
  MARATHON_ADS,
  MARATHON_COOLDOWN_SECONDS,
  MARATHON_MIN_SECONDS_BETWEEN_ADS,
  MAX_UPGRADE_LEVEL,
  accruedRent,
  adRewardStatus,
  type AdRewardStatus,
  marathonStatus,
  type MarathonStatus,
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
const BUCKS_EPSILON = 1e-9;

type Db = PrismaClient | Prisma.TransactionClient;

class InsufficientBucks extends Error {}
class Conflict extends Error {}

function failure(message: string, status: number): EconomyFailure {
  return { ok: false, status, message };
}

/**
 * Conditionally debits a wallet in a single statement so two concurrent
 * requests can never spend the same bucks twice. Returns false when the
 * balance no longer covers the amount.
 */
async function debit(db: Db, userId: string, amount: number): Promise<boolean> {
  const result = await db.user.updateMany({
    where: { id: userId, bucks: { gte: amount - BUCKS_EPSILON } },
    data: { bucks: { decrement: amount } },
  });
  return result.count === 1;
}

async function bucksOf(db: Db, userId: string): Promise<number> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { bucks: true },
  });
  return round2(user.bucks);
}

export async function buyParcel(
  userId: string,
  input: { slug: string; x: number; y: number },
  prisma: PrismaClient = defaultPrisma,
): Promise<EconomyResult<{ parcel: SerializedParcel; bucks: number }>> {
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
        throw new InsufficientBucks("Not enough bucks for this parcel");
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
        bucks: await bucksOf(tx, userId),
      };
    });
  } catch (error) {
    if (error instanceof InsufficientBucks) return failure(error.message, 402);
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
  EconomyResult<{ parcel: SerializedParcel; bucks: number; banked: number }>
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
          data: { bucks: { increment: banked } },
        });
        await tx.transaction.create({
          data: { userId, parcelId: parcel.id, type: "rent", amount: banked },
        });
      }
      if (!(await debit(tx, userId, cost))) {
        throw new InsufficientBucks("Not enough bucks for this upgrade");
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
        bucks: await bucksOf(tx, userId),
        banked,
      };
    });
  } catch (error) {
    if (error instanceof InsufficientBucks) return failure(error.message, 402);
    if (error instanceof Conflict) return failure(error.message, 409);
    throw error;
  }
}

/**
 * Pays out a sponsored break. The cooldown is enforced by the update's own
 * `where` clause, so replaying the request cannot mint extra bucks.
 */
export async function claimAdReward(
  userId: string,
  prisma: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<
  EconomyResult<{ reward: number; bucks: number; adReward: AdRewardStatus }>
> {
  const readyBefore = new Date(
    now.getTime() - AD_REWARD_COOLDOWN_SECONDS * 1000,
  );

  const claimed = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ adRewardAt: null }, { adRewardAt: { lte: readyBefore } }],
    },
    data: { bucks: { increment: AD_REWARD_BUCKS }, adRewardAt: now },
  });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { bucks: true, adRewardAt: true },
  });
  if (!user) return failure("Sign in to watch a sponsored break", 401);

  if (claimed.count !== 1) {
    const status = adRewardStatus(user.adRewardAt, now);
    return failure(
      `Next sponsored break unlocks in ${status.secondsRemaining}s`,
      429,
    );
  }

  await prisma.transaction.create({
    data: { userId, type: "ad_reward", amount: AD_REWARD_BUCKS },
  });

  return {
    ok: true,
    reward: AD_REWARD_BUCKS,
    bucks: round2(user.bucks),
    adReward: adRewardStatus(user.adRewardAt, now),
  };
}

type MarathonResult = EconomyResult<{
  bucks: number;
  marathon: MarathonStatus;
}>;

async function marathonOf(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<{ bucks: number; marathon: MarathonStatus } | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { bucks: true, marathonStartedAt: true, marathonWatched: true },
  });
  if (!user) return null;

  return {
    bucks: round2(user.bucks),
    marathon: marathonStatus(
      user.marathonStartedAt,
      user.marathonWatched,
      now,
    ),
  };
}

/**
 * Opens a marathon run. Only one run per cooldown window is allowed, which is
 * what caps the marathon's payout at `MARATHON_ADS` bucks a day — enforced by
 * the update's `where` clause so two taps cannot open two runs.
 */
export async function startMarathon(
  userId: string,
  prisma: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<MarathonResult> {
  const staleBefore = new Date(
    now.getTime() - MARATHON_COOLDOWN_SECONDS * 1000,
  );

  const started = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { marathonStartedAt: null },
        { marathonStartedAt: { lte: staleBefore } },
      ],
    },
    data: { marathonStartedAt: now, marathonWatched: 0, marathonRewardAt: null },
  });

  const state = await marathonOf(prisma, userId, now);
  if (!state) return failure("Sign in to watch a marathon", 401);

  if (started.count !== 1) {
    // An unfinished run from this window is resumable; a finished one is not.
    if (state.marathon.active) return { ok: true, ...state };

    return failure(
      `Next marathon unlocks in ${state.marathon.secondsUntilNextRun}s`,
      429,
    );
  }

  return { ok: true, ...state };
}

/**
 * Pays out one spot of a marathon. The run length, the run's own cooldown and a
 * minimum gap between spots all live in the `where` clause, so a client looping
 * this endpoint cannot outrun the cap.
 */
export async function claimMarathonAd(
  userId: string,
  prisma: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<EconomyResult<{ reward: number; bucks: number; marathon: MarathonStatus }>> {
  const runStartedAfter = new Date(
    now.getTime() - MARATHON_COOLDOWN_SECONDS * 1000,
  );
  const gapBefore = new Date(
    now.getTime() - MARATHON_MIN_SECONDS_BETWEEN_ADS * 1000,
  );

  const claimed = await prisma.user.updateMany({
    where: {
      id: userId,
      marathonStartedAt: { gt: runStartedAfter },
      marathonWatched: { lt: MARATHON_ADS },
      OR: [{ marathonRewardAt: null }, { marathonRewardAt: { lte: gapBefore } }],
    },
    data: {
      bucks: { increment: AD_REWARD_BUCKS },
      marathonWatched: { increment: 1 },
      marathonRewardAt: now,
    },
  });

  const state = await marathonOf(prisma, userId, now);
  if (!state) return failure("Sign in to watch a marathon", 401);

  if (claimed.count !== 1) {
    return failure(
      state.marathon.remaining === 0
        ? "Marathon complete"
        : "That spot came too fast to count",
      429,
    );
  }

  await prisma.transaction.create({
    data: { userId, type: "ad_marathon", amount: AD_REWARD_BUCKS },
  });

  return { ok: true, reward: AD_REWARD_BUCKS, ...state };
}

export async function collectRent(
  userId: string,
  prisma: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<EconomyResult<{ collected: number; bucks: number }>> {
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
        bucks: await bucksOf(tx, userId),
      };
    }

    await tx.user.update({
      where: { id: userId },
      data: { bucks: { increment: collected } },
    });
    await tx.transaction.create({
      data: { userId, type: "rent", amount: collected },
    });
    return {
      ok: true as const,
      collected,
      bucks: await bucksOf(tx, userId),
    };
  });
}
