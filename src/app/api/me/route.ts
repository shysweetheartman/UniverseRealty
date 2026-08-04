import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  adRewardStatus,
  marathonStatus,
  portfolioValue,
  round2,
  totalAccruedRent,
} from "@/lib/game";
import { serializeParcel, toOwnedParcel } from "@/lib/portfolio";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ user: null });

  const parcels = await prisma.parcel.findMany({
    where: { ownerId: user.id },
    include: { planet: true },
    orderBy: { purchasedAt: "desc" },
  });
  const now = new Date();
  const owned = parcels.map(toOwnedParcel);

  return NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      bucks: round2(user.bucks),
    },
    parcels: parcels.map((parcel) => serializeParcel(parcel, now)),
    pendingRent: totalAccruedRent(owned, now),
    portfolioValue: portfolioValue(owned),
    adReward: adRewardStatus(user.adRewardAt, now),
    marathon: marathonStatus(
      user.marathonStartedAt,
      user.marathonWatched,
      now,
    ),
  });
}
