import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { normalizePgConnectionString } from "./db/connection-string";

export default defineConfig({
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    // Uses unpooled connection for migrations when available (e.g. Neon)
    url:
      normalizePgConnectionString(
        process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
      ) ?? "",
  },
  strict: true,
  verbose: true,
});
