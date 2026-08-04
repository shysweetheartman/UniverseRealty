import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { round2, totalAccruedRent } from "@/lib/game";
import { toOwnedParcel } from "@/lib/portfolio";

export async function POST() {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to collect rent", 401);

  const parcels = await prisma.parcel.findMany({
    where: { ownerId: user.id },
    include: { planet: true },
  });
  const now = new Date();
  const collected = totalAccruedRent(parcels.map(toOwnedParcel), now);
  if (collected <= 0) {
    return NextResponse.json({ collected: 0, credits: user.credits });
  }

  const credits = round2(user.credits + collected);
  await prisma.$transaction([
    prisma.parcel.updateMany({
      where: { ownerId: user.id },
      data: { collectedAt: now },
    }),
    prisma.user.update({ where: { id: user.id }, data: { credits } }),
    prisma.transaction.create({
      data: { userId: user.id, type: "rent", amount: collected },
    }),
  ]);

  return NextResponse.json({ collected, credits });
}
