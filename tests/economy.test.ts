import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  buyParcel,
  claimAdReward,
  claimMarathonAd,
  collectRent,
  startMarathon,
  upgradeParcel,
} from "@/lib/economy";
import {
  AD_REWARD_BUCKS,
  AD_REWARD_COOLDOWN_SECONDS,
  MARATHON_ADS,
  MARATHON_COOLDOWN_SECONDS,
  MARATHON_MIN_SECONDS_BETWEEN_ADS,
  MAX_UPGRADE_LEVEL,
  accruedRent,
  parcelPrice,
  rarityFor,
  round2,
  upgradeCost,
} from "@/lib/game";
import { createTestDb, type TestDb } from "./helpers/testDb";

let db: TestDb;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
  prisma = db.prisma;
}, 60000);

afterAll(async () => {
  await db.destroy();
});

beforeEach(async () => {
  await prisma.transaction.deleteMany();
  await prisma.parcel.deleteMany();
  await prisma.user.deleteMany();
});

async function makeUser(bucks: number): Promise<string> {
  const user = await prisma.user.create({
    data: { username: `u${Math.random().toString(36).slice(2)}`, passwordHash: "x", bucks },
  });
  return user.id;
}

function bucksOf(userId: string): Promise<number> {
  return prisma.user
    .findUniqueOrThrow({ where: { id: userId }, select: { bucks: true } })
    .then((user) => round2(user.bucks));
}

const LUNA_BASE = 60;

describe("buyParcel", () => {
  it("claims a parcel and debits its price", async () => {
    const userId = await makeUser(1000);
    const price = parcelPrice(
      { slug: "luna", basePrice: LUNA_BASE, rentMultiplier: 1, gridSize: 24 },
      rarityFor("luna", 2, 3),
    );

    const result = await buyParcel(userId, { slug: "luna", x: 2, y: 3 }, prisma);

    expect(result.ok).toBe(true);
    expect(await bucksOf(userId)).toBe(round2(1000 - price));
    expect(await prisma.parcel.count()).toBe(1);
    expect(await prisma.transaction.count({ where: { type: "purchase" } })).toBe(1);
  });

  it("rejects coordinates outside the grid and unknown planets", async () => {
    const userId = await makeUser(1000);
    expect(await buyParcel(userId, { slug: "luna", x: 99, y: 0 }, prisma)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(await buyParcel(userId, { slug: "nowhere", x: 0, y: 0 }, prisma)).toMatchObject({
      ok: false,
      status: 404,
    });
  });

  it("refuses a purchase the wallet cannot cover and leaves no parcel behind", async () => {
    const userId = await makeUser(10);
    const result = await buyParcel(userId, { slug: "luna", x: 1, y: 1 }, prisma);
    expect(result).toMatchObject({ ok: false, status: 402 });
    expect(await prisma.parcel.count()).toBe(0);
    expect(await bucksOf(userId)).toBe(10);
  });

  it("lets only one of two concurrent buyers claim the same parcel", async () => {
    const [a, b] = [await makeUser(1000), await makeUser(1000)];
    const results = await Promise.all([
      buyParcel(a, { slug: "luna", x: 4, y: 4 }, prisma),
      buyParcel(b, { slug: "luna", x: 4, y: 4 }, prisma),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await prisma.parcel.count()).toBe(1);
  });

  it("never lets concurrent purchases overdraw the same wallet", async () => {
    const userId = await makeUser(LUNA_BASE * 1.5);
    const results = await Promise.all([
      buyParcel(userId, { slug: "luna", x: 5, y: 5 }, prisma),
      buyParcel(userId, { slug: "luna", x: 6, y: 6 }, prisma),
      buyParcel(userId, { slug: "luna", x: 7, y: 7 }, prisma),
    ]);
    expect(results.some((result) => !result.ok)).toBe(true);
    expect(await bucksOf(userId)).toBeGreaterThanOrEqual(0);
  });
});

describe("upgradeParcel", () => {
  async function ownedParcel(userId: string, x = 8, y = 8) {
    const result = await buyParcel(userId, { slug: "luna", x, y }, prisma);
    if (!result.ok) throw new Error(result.message);
    return result.parcel;
  }

  it("banks rent at the old rate before raising the yield", async () => {
    const userId = await makeUser(5000);
    const parcel = await ownedParcel(userId);
    const anHourAgo = new Date(Date.now() - 3600_000);
    await prisma.parcel.update({
      where: { id: parcel.id },
      data: { collectedAt: anHourAgo },
    });
    const planet = {
      slug: "luna",
      basePrice: LUNA_BASE,
      rentMultiplier: 1,
      gridSize: 24,
    };
    const before = await bucksOf(userId);
    const cost = upgradeCost(planet, { rarity: parcel.rarity, upgradeLevel: 0 });

    const result = await upgradeParcel(userId, parcel.id, prisma);
    if (!result.ok) throw new Error(result.message);

    const expectedBanked = accruedRent(
      planet,
      { rarity: parcel.rarity, upgradeLevel: 0 },
      anHourAgo,
      new Date(),
    );
    expect(result.banked).toBeCloseTo(expectedBanked, 2);
    expect(await bucksOf(userId)).toBeCloseTo(before + result.banked - cost, 2);

    const stored = await prisma.parcel.findUniqueOrThrow({ where: { id: parcel.id } });
    expect(stored.upgradeLevel).toBe(1);
    expect(stored.collectedAt.getTime()).toBeGreaterThan(anHourAgo.getTime());
  });

  it("charges exactly once when the same upgrade is requested twice at once", async () => {
    const userId = await makeUser(5000);
    const parcel = await ownedParcel(userId, 9, 9);
    const before = await bucksOf(userId);
    const cost = upgradeCost(
      { slug: "luna", basePrice: LUNA_BASE, rentMultiplier: 1, gridSize: 24 },
      { rarity: parcel.rarity, upgradeLevel: 0 },
    );

    const results = await Promise.all([
      upgradeParcel(userId, parcel.id, prisma),
      upgradeParcel(userId, parcel.id, prisma),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const stored = await prisma.parcel.findUniqueOrThrow({ where: { id: parcel.id } });
    expect(stored.upgradeLevel).toBe(1);
    expect(await bucksOf(userId)).toBeCloseTo(before - cost, 2);
  });

  it("refuses upgrades on parcels owned by someone else and on maxed parcels", async () => {
    const owner = await makeUser(5000);
    const stranger = await makeUser(5000);
    const parcel = await ownedParcel(owner, 10, 10);

    expect(await upgradeParcel(stranger, parcel.id, prisma)).toMatchObject({
      ok: false,
      status: 404,
    });

    await prisma.parcel.update({
      where: { id: parcel.id },
      data: { upgradeLevel: MAX_UPGRADE_LEVEL },
    });
    expect(await upgradeParcel(owner, parcel.id, prisma)).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it("refuses an upgrade the wallet cannot cover", async () => {
    const userId = await makeUser(5000);
    const parcel = await ownedParcel(userId, 11, 11);
    await prisma.user.update({ where: { id: userId }, data: { bucks: 1 } });
    const before = await bucksOf(userId);

    expect(await upgradeParcel(userId, parcel.id, prisma)).toMatchObject({
      ok: false,
      status: 402,
    });
    const stored = await prisma.parcel.findUniqueOrThrow({ where: { id: parcel.id } });
    expect(stored.upgradeLevel).toBe(0);
    expect(await bucksOf(userId)).toBe(before);
  });
});

describe("claimAdReward", () => {
  it("pays a buck for the first sponsored break", async () => {
    const userId = await makeUser(100);
    const result = await claimAdReward(userId, prisma);
    if (!result.ok) throw new Error(result.message);

    expect(result.reward).toBe(AD_REWARD_BUCKS);
    expect(await bucksOf(userId)).toBe(100 + AD_REWARD_BUCKS);
    expect(result.adReward.available).toBe(false);
    expect(result.adReward.secondsRemaining).toBe(AD_REWARD_COOLDOWN_SECONDS);
    expect(await prisma.transaction.count({ where: { type: "ad_reward" } })).toBe(1);
  });

  it("refuses a second break inside the cooldown", async () => {
    const userId = await makeUser(100);
    const now = new Date();
    await claimAdReward(userId, prisma, now);

    const tooSoon = await claimAdReward(
      userId,
      prisma,
      new Date(now.getTime() + (AD_REWARD_COOLDOWN_SECONDS - 1) * 1000),
    );
    expect(tooSoon).toMatchObject({ ok: false, status: 429 });
    expect(await bucksOf(userId)).toBe(100 + AD_REWARD_BUCKS);
  });

  it("pays again once the cooldown has elapsed", async () => {
    const userId = await makeUser(100);
    const now = new Date();
    await claimAdReward(userId, prisma, now);

    const later = await claimAdReward(
      userId,
      prisma,
      new Date(now.getTime() + AD_REWARD_COOLDOWN_SECONDS * 1000),
    );
    expect(later.ok).toBe(true);
    expect(await bucksOf(userId)).toBe(100 + 2 * AD_REWARD_BUCKS);
  });

  it("pays only once when the same break is claimed twice at once", async () => {
    const userId = await makeUser(100);
    const results = await Promise.all([
      claimAdReward(userId, prisma),
      claimAdReward(userId, prisma),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await bucksOf(userId)).toBe(100 + AD_REWARD_BUCKS);
  });
});

describe("ad marathon", () => {
  /** A spot far enough after `from` that the gap check passes. */
  const nextSpot = (from: Date, spot: number) =>
    new Date(from.getTime() + spot * MARATHON_MIN_SECONDS_BETWEEN_ADS * 1000);

  it("pays a buck per spot for the length of the run", async () => {
    const userId = await makeUser(0);
    const start = new Date();
    await startMarathon(userId, prisma, start);

    for (let spot = 1; spot <= 3; spot++) {
      const result = await claimMarathonAd(userId, prisma, nextSpot(start, spot));
      if (!result.ok) throw new Error(result.message);
      expect(result.marathon.watched).toBe(spot);
      expect(result.marathon.remaining).toBe(MARATHON_ADS - spot);
    }

    expect(await bucksOf(userId)).toBe(3 * AD_REWARD_BUCKS);
    expect(
      await prisma.transaction.count({ where: { type: "ad_marathon" } }),
    ).toBe(3);
  });

  it("stops paying once the run is spent", async () => {
    const userId = await makeUser(0);
    const start = new Date();
    await startMarathon(userId, prisma, start);

    for (let spot = 1; spot <= MARATHON_ADS; spot++) {
      const result = await claimMarathonAd(userId, prisma, nextSpot(start, spot));
      expect(result.ok).toBe(true);
    }

    const extra = await claimMarathonAd(
      userId,
      prisma,
      nextSpot(start, MARATHON_ADS + 1),
    );
    expect(extra).toMatchObject({ ok: false, status: 429 });
    expect(await bucksOf(userId)).toBe(MARATHON_ADS * AD_REWARD_BUCKS);
  });

  it("rejects spots that arrive faster than a human could watch", async () => {
    const userId = await makeUser(0);
    const start = new Date();
    await startMarathon(userId, prisma, start);
    await claimMarathonAd(userId, prisma, nextSpot(start, 1));

    const tooFast = await claimMarathonAd(
      userId,
      prisma,
      new Date(
        start.getTime() +
          (MARATHON_MIN_SECONDS_BETWEEN_ADS + 1) * 1000,
      ),
    );
    expect(tooFast).toMatchObject({ ok: false, status: 429 });
    expect(await bucksOf(userId)).toBe(AD_REWARD_BUCKS);
  });

  it("pays one spot when the same one is claimed twice at once", async () => {
    const userId = await makeUser(0);
    await startMarathon(userId, prisma);

    const results = await Promise.all([
      claimMarathonAd(userId, prisma),
      claimMarathonAd(userId, prisma),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await bucksOf(userId)).toBe(AD_REWARD_BUCKS);
  });

  it("resumes an unfinished run instead of restarting it", async () => {
    const userId = await makeUser(0);
    const start = new Date();
    await startMarathon(userId, prisma, start);
    await claimMarathonAd(userId, prisma, nextSpot(start, 1));

    const resumed = await startMarathon(userId, prisma, nextSpot(start, 2));
    if (!resumed.ok) throw new Error(resumed.message);
    expect(resumed.marathon).toMatchObject({
      watched: 1,
      remaining: MARATHON_ADS - 1,
      active: true,
    });
  });

  it("refuses a fresh run until the day is up, then allows one", async () => {
    const userId = await makeUser(0);
    const start = new Date();
    await startMarathon(userId, prisma, start);
    for (let spot = 1; spot <= MARATHON_ADS; spot++) {
      await claimMarathonAd(userId, prisma, nextSpot(start, spot));
    }

    const sameDay = await startMarathon(
      userId,
      prisma,
      new Date(start.getTime() + (MARATHON_COOLDOWN_SECONDS - 1) * 1000),
    );
    expect(sameDay).toMatchObject({ ok: false, status: 429 });

    const nextDay = await startMarathon(
      userId,
      prisma,
      new Date(start.getTime() + MARATHON_COOLDOWN_SECONDS * 1000),
    );
    if (!nextDay.ok) throw new Error(nextDay.message);
    expect(nextDay.marathon).toMatchObject({
      watched: 0,
      remaining: MARATHON_ADS,
      active: true,
    });
  });
});

describe("collectRent", () => {
  it("pays banked rent once and resets the accrual clock", async () => {
    const userId = await makeUser(5000);
    const bought = await buyParcel(userId, { slug: "luna", x: 12, y: 12 }, prisma);
    if (!bought.ok) throw new Error(bought.message);
    const anHourAgo = new Date(Date.now() - 3600_000);
    await prisma.parcel.update({
      where: { id: bought.parcel.id },
      data: { collectedAt: anHourAgo },
    });
    const before = await bucksOf(userId);

    const first = await collectRent(userId, prisma);
    if (!first.ok) throw new Error(first.message);
    expect(first.collected).toBeGreaterThan(0);
    expect(await bucksOf(userId)).toBeCloseTo(before + first.collected, 2);

    const second = await collectRent(userId, prisma);
    if (!second.ok) throw new Error(second.message);
    expect(second.collected).toBe(0);
  });

  it("pays a given second of rent only once across concurrent collections", async () => {
    const userId = await makeUser(5000);
    const bought = await buyParcel(userId, { slug: "luna", x: 13, y: 13 }, prisma);
    if (!bought.ok) throw new Error(bought.message);
    await prisma.parcel.update({
      where: { id: bought.parcel.id },
      data: { collectedAt: new Date(Date.now() - 12 * 3600_000) },
    });
    const before = await bucksOf(userId);

    const results = await Promise.all([
      collectRent(userId, prisma),
      collectRent(userId, prisma),
    ]);
    const paid = results.reduce(
      (sum, result) => sum + (result.ok ? result.collected : 0),
      0,
    );
    expect(await bucksOf(userId)).toBeCloseTo(before + paid, 2);
    expect(results.filter((result) => result.ok && result.collected > 0)).toHaveLength(1);
  });

  it("is a no-op for a landlord with no parcels", async () => {
    const userId = await makeUser(100);
    expect(await collectRent(userId, prisma)).toMatchObject({
      ok: true,
      collected: 0,
      bucks: 100,
    });
  });
});
