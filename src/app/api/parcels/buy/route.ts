import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { prisma } from "@/lib/db";
import { canAfford, parcelPrice, rarityFor, round2 } from "@/lib/game";
import { serializeParcel } from "@/lib/portfolio";

const schema = z.object({
  slug: z.string().min(1),
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
});

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to claim parcels", 401);

  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;
  const { slug, x, y } = body.data;

  const planet = await prisma.planet.findUnique({ where: { slug } });
  if (!planet) return jsonError("Unknown celestial body", 404);
  if (x >= planet.gridSize || y >= planet.gridSize) {
    return jsonError("Those coordinates are off the map", 400);
  }

  const rarity = rarityFor(planet.slug, x, y);
  const price = parcelPrice(planet, rarity);
  if (!canAfford(user.credits, price)) {
    return jsonError("Not enough credits for this parcel", 402);
  }

  const existing = await prisma.parcel.findUnique({
    where: { planetId_x_y: { planetId: planet.id, x, y } },
  });
  if (existing) return jsonError("That parcel is already claimed", 409);

  try {
    const parcel = await prisma.$transaction(async (tx) => {
      const created = await tx.parcel.create({
        data: {
          planetId: planet.id,
          ownerId: user.id,
          x,
          y,
          rarity,
          purchasePrice: price,
        },
        include: { planet: true },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { credits: round2(user.credits - price) },
      });
      await tx.transaction.create({
        data: {
          userId: user.id,
          parcelId: created.id,
          type: "purchase",
          amount: -price,
        },
      });
      return created;
    });

    return NextResponse.json({
      parcel: serializeParcel(parcel, new Date()),
      credits: round2(user.credits - price),
    });
  } catch {
    return jsonError("That parcel was just claimed by someone else", 409);
  }
}
