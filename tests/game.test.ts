import { describe, expect, it } from "vitest";
import {
  AD_REWARD_COOLDOWN_SECONDS,
  BASE_RENT_PER_SECOND,
  MAX_UPGRADE_LEVEL,
  RARITIES,
  RENT_ACCRUAL_CAP_SECONDS,
  accruedRent,
  adRewardStatus,
  canAfford,
  formatBucks,
  hashCoordinates,
  parcelPrice,
  portfolioValue,
  rarityFor,
  rentPerDay,
  rentPerSecond,
  totalAccruedRent,
  upgradeCost,
  upgradeYieldMultiplier,
  type PlanetStats,
} from "@/lib/game";

const mars: PlanetStats = {
  slug: "mars",
  basePrice: 210,
  rentMultiplier: 1.9,
  gridSize: 28,
};

describe("rarity generation", () => {
  it("is deterministic for the same coordinates", () => {
    expect(hashCoordinates("mars", 3, 7)).toBe(hashCoordinates("mars", 3, 7));
    expect(rarityFor("mars", 3, 7)).toBe(rarityFor("mars", 3, 7));
  });

  it("differs across planets and coordinates", () => {
    expect(hashCoordinates("mars", 3, 7)).not.toBe(
      hashCoordinates("luna", 3, 7),
    );
    expect(hashCoordinates("mars", 3, 7)).not.toBe(hashCoordinates("mars", 7, 3));
  });

  it("only produces known rarities and stays roughly on the drop table", () => {
    const counts = new Map<string, number>();
    for (let x = 0; x < 60; x++) {
      for (let y = 0; y < 60; y++) {
        const rarity = rarityFor("mars", x, y);
        expect(RARITIES).toContain(rarity);
        counts.set(rarity, (counts.get(rarity) ?? 0) + 1);
      }
    }
    const total = 3600;
    expect((counts.get("common") ?? 0) / total).toBeGreaterThan(0.45);
    expect((counts.get("legendary") ?? 0) / total).toBeLessThan(0.03);
  });
});

describe("pricing", () => {
  it("scales the planet base price by rarity", () => {
    expect(parcelPrice(mars, "common")).toBe(210);
    expect(parcelPrice(mars, "legendary")).toBe(2520);
  });

  it("makes each upgrade twice as expensive as the previous one", () => {
    const first = upgradeCost(mars, { rarity: "common", upgradeLevel: 0 });
    const second = upgradeCost(mars, { rarity: "common", upgradeLevel: 1 });
    expect(first).toBe(157.5);
    expect(second).toBe(first * 2);
  });

  it("refuses to price an upgrade past the cap", () => {
    expect(() =>
      upgradeCost(mars, { rarity: "common", upgradeLevel: MAX_UPGRADE_LEVEL }),
    ).toThrow(/fully upgraded/);
  });
});

describe("yield", () => {
  it("compounds planet, rarity and upgrade multipliers", () => {
    const rate = rentPerSecond(mars, { rarity: "rare", upgradeLevel: 2 });
    expect(rate).toBeCloseTo(BASE_RENT_PER_SECOND * 1.9 * 3.4 * 1.8, 10);
  });

  it("adds 40% of base yield per upgrade level", () => {
    expect(upgradeYieldMultiplier(0)).toBe(1);
    expect(upgradeYieldMultiplier(MAX_UPGRADE_LEVEL)).toBeCloseTo(3, 10);
  });

  it("reports a daily figure", () => {
    const parcel = { rarity: "common", upgradeLevel: 0 } as const;
    expect(rentPerDay(mars, parcel)).toBeCloseTo(
      rentPerSecond(mars, parcel) * 86400,
      2,
    );
  });
});

describe("rent accrual", () => {
  const parcel = { rarity: "epic", upgradeLevel: 1 } as const;
  const start = new Date("2200-01-01T00:00:00Z");

  it("accrues linearly with elapsed time", () => {
    const oneHour = accruedRent(
      mars,
      parcel,
      start,
      new Date(start.getTime() + 3600_000),
    );
    const twoHours = accruedRent(
      mars,
      parcel,
      start,
      new Date(start.getTime() + 7200_000),
    );
    expect(twoHours).toBeCloseTo(oneHour * 2, 1);
  });

  it("caps at 24 hours of yield", () => {
    const capped = accruedRent(
      mars,
      parcel,
      start,
      new Date(start.getTime() + 10 * 86400_000),
    );
    expect(capped).toBeCloseTo(
      rentPerSecond(mars, parcel) * RENT_ACCRUAL_CAP_SECONDS,
      2,
    );
  });

  it("never goes negative for clock skew", () => {
    expect(
      accruedRent(mars, parcel, start, new Date(start.getTime() - 60_000)),
    ).toBe(0);
    expect(accruedRent(mars, parcel, start, start)).toBe(0);
  });

  it("sums a portfolio", () => {
    const owned = [
      { planet: mars, parcel, collectedAt: start },
      {
        planet: mars,
        parcel: { rarity: "common", upgradeLevel: 0 } as const,
        collectedAt: start,
      },
    ];
    const now = new Date(start.getTime() + 3600_000);
    expect(totalAccruedRent(owned, now)).toBeCloseTo(
      accruedRent(mars, owned[0].parcel, start, now) +
        accruedRent(mars, owned[1].parcel, start, now),
      2,
    );
    expect(totalAccruedRent([], now)).toBe(0);
  });
});

describe("portfolio and helpers", () => {
  it("values holdings at current market price", () => {
    expect(
      portfolioValue([
        {
          planet: mars,
          parcel: { rarity: "common", upgradeLevel: 3 },
          collectedAt: new Date(),
        },
        {
          planet: mars,
          parcel: { rarity: "epic", upgradeLevel: 0 },
          collectedAt: new Date(),
        },
      ]),
    ).toBe(210 + 1050);
  });

  it("allows a purchase that exactly drains the wallet", () => {
    expect(canAfford(210, 210)).toBe(true);
    expect(canAfford(209.99, 210)).toBe(false);
  });

  it("formats bucks with two decimals and a thousands separator", () => {
    expect(formatBucks(1234.5)).toBe("1,234.50 UB");
    expect(formatBucks(0)).toBe("0.00 UB");
  });
});

describe("sponsored breaks", () => {
  const now = new Date("2200-01-01T00:00:00Z");

  it("is available to a landlord who has never watched one", () => {
    expect(adRewardStatus(null, now)).toEqual({
      available: true,
      secondsRemaining: 0,
      nextAvailableAt: null,
    });
  });

  it("counts down the cooldown and unlocks exactly on time", () => {
    const watchedAt = new Date(now.getTime() - 60_000);
    const status = adRewardStatus(watchedAt, now);
    expect(status.available).toBe(false);
    expect(status.secondsRemaining).toBe(AD_REWARD_COOLDOWN_SECONDS - 60);

    const readyAt = new Date(
      watchedAt.getTime() + AD_REWARD_COOLDOWN_SECONDS * 1000,
    );
    expect(adRewardStatus(watchedAt, readyAt)).toMatchObject({
      available: true,
      secondsRemaining: 0,
    });
  });
});
