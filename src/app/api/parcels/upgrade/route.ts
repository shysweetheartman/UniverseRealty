import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { prisma } from "@/lib/db";
import { MAX_UPGRADE_LEVEL, canAfford, round2, upgradeCost } from "@/lib/game";
import { serializeParcel, toOwnedParcel } from "@/lib/portfolio";

const schema = z.object({ parcelId: z.string().min(1) });

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to upgrade parcels", 401);

  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;

  const parcel = await prisma.parcel.findUnique({
    where: { id: body.data.parcelId },
    include: { planet: true },
  });
  if (!parcel || parcel.ownerId !== user.id) {
    return jsonError("You do not own that parcel", 404);
  }
  if (parcel.upgradeLevel >= MAX_UPGRADE_LEVEL) {
    return jsonError("This parcel is already fully upgraded", 409);
  }

  const owned = toOwnedParcel(parcel);
  const cost = upgradeCost(owned.planet, owned.parcel);
  if (!canAfford(user.credits, cost)) {
    return jsonError("Not enough credits for this upgrade", 402);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.parcel.update({
      where: { id: parcel.id },
      data: { upgradeLevel: { increment: 1 } },
      include: { planet: true },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { credits: round2(user.credits - cost) },
    });
    await tx.transaction.create({
      data: {
        userId: user.id,
        parcelId: parcel.id,
        type: "upgrade",
        amount: -cost,
      },
    });
    return next;
  });

  return NextResponse.json({
    parcel: serializeParcel(updated, new Date()),
    credits: round2(user.credits - cost),
  });
}
