// Prisma validates DATABASE_URL when a client is constructed, which happens as
// soon as `@/lib/db` is imported. Tests always talk to their own throwaway
// database, so any placeholder keeps that module import-safe.
process.env.DATABASE_URL ??= "file:./prisma/test-placeholder.db";
process.env.SESSION_SECRET ??= "test-secret";
