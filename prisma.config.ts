import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Read from .env. Not needed for `prisma generate`, only for migrate/seed.
    url: process.env.DATABASE_URL ?? "",
  },
});
