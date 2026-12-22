import { defineConfig } from "drizzle-kit";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/schema.ts",
  out: "./drizzle",
  // Supabase: use the session-pooler/direct URL (port 5432) for schema changes.
  dbCredentials: { url: (process.env.DIRECT_URL ?? process.env.DATABASE_URL)! },
});
