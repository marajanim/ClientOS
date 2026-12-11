import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

function makeClient() {
  const raw = process.env.DATABASE_URL || "mysql://root:@127.0.0.1:3306/clientos";
  const u = new URL(raw);
  const adapter = new PrismaMariaDb({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
    // Needed for MySQL 8 servers that use caching_sha2_password without SSL.
    allowPublicKeyRetrieval: true,
    // Keep DATETIME values in UTC.
    timezone: "Z",
  });
  return new PrismaClient({ adapter });
}

const globalForDb = globalThis as unknown as { __clientosDb?: ReturnType<typeof makeClient> };

export const db = globalForDb.__clientosDb ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForDb.__clientosDb = db;
