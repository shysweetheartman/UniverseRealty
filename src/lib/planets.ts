export interface PlanetSeed {
  slug: string;
  name: string;
  bodyType: "planet" | "moon" | "dwarf" | "asteroid";
  description: string;
  orbitAu: number;
  gridSize: number;
  basePrice: number;
  rentMultiplier: number;
  color: string;
}

/**
 * The tradable universe. `orbitAu` drives the system-map layout, `basePrice`
 * and `rentMultiplier` drive the economy: closer, smaller bodies are cheap and
 * slow, the exotic outer worlds are expensive and lucrative.
 */
export const PLANET_SEEDS: PlanetSeed[] = [
  {
    slug: "luna",
    name: "Luna",
    bodyType: "moon",
    description:
      "Earth's own backyard. Cheap regolith plots and the shortest commute in the solar system.",
    orbitAu: 1,
    gridSize: 24,
    basePrice: 60,
    rentMultiplier: 1,
    color: "#c9c9d4",
  },
  {
    slug: "mercury",
    name: "Mercury",
    bodyType: "planet",
    description:
      "Scorched dayside, frozen poles, and solar farms that never stop printing Universe Bucks.",
    orbitAu: 0.39,
    gridSize: 20,
    basePrice: 95,
    rentMultiplier: 1.25,
    color: "#a98467",
  },
  {
    slug: "venus",
    name: "Venus",
    bodyType: "planet",
    description:
      "Cloud-deck aerostat districts floating above a pressure-cooked surface.",
    orbitAu: 0.72,
    gridSize: 22,
    basePrice: 140,
    rentMultiplier: 1.5,
    color: "#e0b46c",
  },
  {
    slug: "mars",
    name: "Mars",
    bodyType: "planet",
    description:
      "The blue-chip of off-world real estate. Everyone wants a plot on Valles Marineris.",
    orbitAu: 1.52,
    gridSize: 28,
    basePrice: 210,
    rentMultiplier: 1.9,
    color: "#d1603d",
  },
  {
    slug: "ceres",
    name: "Ceres",
    bodyType: "dwarf",
    description:
      "Belt logistics hub. Small parcels, steady water-ice royalties.",
    orbitAu: 2.77,
    gridSize: 16,
    basePrice: 260,
    rentMultiplier: 2.2,
    color: "#8d8d96",
  },
  {
    slug: "europa",
    name: "Europa",
    bodyType: "moon",
    description:
      "Ice shell claims over a hidden ocean. Drilling rights included.",
    orbitAu: 5.2,
    gridSize: 18,
    basePrice: 420,
    rentMultiplier: 3.1,
    color: "#bcd7e8",
  },
  {
    slug: "titan",
    name: "Titan",
    bodyType: "moon",
    description:
      "Methane lakefront property under an orange haze. Hydrocarbon rents are absurd.",
    orbitAu: 9.58,
    gridSize: 20,
    basePrice: 610,
    rentMultiplier: 4.2,
    color: "#e6a94f",
  },
  {
    slug: "triton",
    name: "Triton",
    bodyType: "moon",
    description:
      "Retrograde, cryovolcanic, and criminally undervalued by the inner-system crowd.",
    orbitAu: 30.07,
    gridSize: 16,
    basePrice: 880,
    rentMultiplier: 5.6,
    color: "#9fc0d9",
  },
  {
    slug: "pluto",
    name: "Pluto",
    bodyType: "dwarf",
    description:
      "The frontier. Heart-shaped nitrogen glaciers and the highest yields on record.",
    orbitAu: 39.48,
    gridSize: 14,
    basePrice: 1200,
    rentMultiplier: 7.5,
    color: "#d8c3a5",
  },
];

export function planetSeed(slug: string): PlanetSeed | undefined {
  return PLANET_SEEDS.find((planet) => planet.slug === slug);
}
