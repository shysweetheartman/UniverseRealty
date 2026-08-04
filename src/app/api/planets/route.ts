import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const planets = await prisma.planet.findMany({
    orderBy: { orbitAu: "asc" },
    include: { _count: { select: { parcels: true } } },
  });

  return NextResponse.json({
    planets: planets.map((planet) => ({
      slug: planet.slug,
      name: planet.name,
      bodyType: planet.bodyType,
      description: planet.description,
      orbitAu: planet.orbitAu,
      gridSize: planet.gridSize,
      basePrice: planet.basePrice,
      rentMultiplier: planet.rentMultiplier,
      color: planet.color,
      claimedParcels: planet._count.parcels,
      totalParcels: planet.gridSize * planet.gridSize,
    })),
  });
}
