import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { portfolioValue, rentPerDay, round2 } from "@/lib/game";
import { toOwnedParcel } from "@/lib/portfolio";

export async function GET() {
  const users = await prisma.user.findMany({
    include: { parcels: { include: { planet: true } } },
  });

  const rows = users.map((user) => {
    const owned = user.parcels.map(toOwnedParcel);
    return {
      username: user.username,
      parcels: owned.length,
      credits: round2(user.credits),
      portfolioValue: portfolioValue(owned),
      dailyRent: round2(
        owned.reduce(
          (sum, entry) => sum + rentPerDay(entry.planet, entry.parcel),
          0,
        ),
      ),
    };
  });

  rows.sort(
    (a, b) => b.portfolioValue + b.credits - (a.portfolioValue + a.credits),
  );

  return NextResponse.json({ leaderboard: rows.slice(0, 25) });
}
