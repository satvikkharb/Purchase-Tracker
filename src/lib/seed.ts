import { db } from "./db";
import { categories, occasions } from "./schema";

export async function ensureSeed() {
  const existing = await db.select({ id: categories.id }).from(categories).limit(1);
  if (existing.length) return;
  await db.insert(categories).values([
    { name: "Needs", emoji: "🧦", dropPct: 15, notifyLows: false, sortOrder: 0 },
    { name: "Wants", emoji: "✨", dropPct: null, notifyLows: true, sortOrder: 1 },
    { name: "Girlfriend", emoji: "💝", dropPct: null, notifyLows: true, sortOrder: 2 },
  ]);
  await db.insert(occasions).values([
    { name: "Birthday", emoji: "🎂" },
    { name: "Anniversary", emoji: "💍" },
  ]);
}
