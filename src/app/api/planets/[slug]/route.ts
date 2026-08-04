import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const planet = await prisma.planet.findUnique({ where: { slug } });
  if (!planet) return jsonError("Unknown celestial body", 404);

  const [user, parcels] = await Promise.all([
    currentUser(),
    prisma.parcel.findMany({
      where: { planetId: planet.id },
      include: { owner: { select: { id: true, username: true } } },
    }),
  ]);

  return NextResponse.json({
    planet: {
      slug: planet.slug,
      name: planet.name,
      bodyType: planet.bodyType,
      description: planet.description,
      orbitAu: planet.orbitAu,
      gridSize: planet.gridSize,
      basePrice: planet.basePrice,
      rentMultiplier: planet.rentMultiplier,
      color: planet.color,
    },
    viewerId: user?.id ?? null,
    claimed: parcels.map((parcel) => ({
      id: parcel.id,
      x: parcel.x,
      y: parcel.y,
      rarity: parcel.rarity,
      upgradeLevel: parcel.upgradeLevel,
      ownerId: parcel.owner.id,
      ownerName: parcel.owner.username,
    })),
  });
}
