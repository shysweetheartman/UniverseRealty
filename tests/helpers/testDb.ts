import { execFileSync } from "child_process";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { PLANET_SEEDS } from "@/lib/planets";

export interface TestDb {
  prisma: PrismaClient;
  destroy: () => Promise<void>;
}

/** Spins up an isolated SQLite database with the schema pushed and planets seeded. */
export async function createTestDb(): Promise<TestDb> {
  const dir = mkdtempSync(path.join(tmpdir(), "universe-realty-test-"));
  // SQLite tolerates a single writer only; one connection keeps concurrent
  // interactive transactions queued instead of deadlocking on the write lock.
  const url = `file:${path.join(dir, "test.db")}?connection_limit=1`;

  execFileSync("npx", ["prisma", "db", "push", "--skip-generate"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "ignore",
  });

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  for (const seed of PLANET_SEEDS) {
    await prisma.planet.create({ data: seed });
  }

  return {
    prisma,
    destroy: async () => {
      await prisma.$disconnect();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
