import { PrismaClient } from "@prisma/client";
import { PLANET_SEEDS } from "../src/lib/planets";

const prisma = new PrismaClient();

async function main() {
  for (const planet of PLANET_SEEDS) {
    await prisma.planet.upsert({
      where: { slug: planet.slug },
      update: {
        name: planet.name,
        bodyType: planet.bodyType,
        description: planet.description,
        orbitAu: planet.orbitAu,
        gridSize: planet.gridSize,
        basePrice: planet.basePrice,
        rentMultiplier: planet.rentMultiplier,
        color: planet.color,
      },
      create: planet,
    });
  }
  console.log(`Seeded ${PLANET_SEEDS.length} celestial bodies.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
