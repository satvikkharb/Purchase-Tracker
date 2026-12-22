import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("🛍️"),
  // Default alert behaviour for every product in this category.
  // Percentage drop vs. the previous check that should notify (null = off).
  dropPct: doublePrecision("drop_pct"),
  // Notify on "lowest in N days / since tracking began" milestones.
  notifyLows: boolean("notify_lows").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
}).enableRLS();

export const occasions = pgTable("occasions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("🎁"),
  // Recurs every year on this month/day. Null until you set a date.
  month: integer("month"),
  day: integer("day"),
}).enableRLS();

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull(),
    site: text("site").notNull(),
    title: text("title").notNull(),
    imageUrl: text("image_url"),
    currency: text("currency").notNull().default("INR"),
    note: text("note"), // e.g. "size 9", "black"
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    occasionId: integer("occasion_id").references(() => occasions.id, {
      onDelete: "set null",
    }),
    // Buy trigger: notify when price <= targetPrice and in stock.
    targetPrice: doublePrecision("target_price"),
    // Per-product overrides of the category defaults (null = inherit).
    dropPct: doublePrecision("drop_pct"),
    notifyLows: boolean("notify_lows"),
    status: text("status", { enum: ["active", "paused", "purchased"] })
      .notNull()
      .default("active"),
    currentPrice: doublePrecision("current_price"),
    currentAvailable: boolean("current_available"),
    scrapeMethod: text("scrape_method"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("products_status_checked_idx").on(t.status, t.lastCheckedAt)],
).enableRLS();

export const priceChecks = pgTable(
  "price_checks",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ok: boolean("ok").notNull(),
    price: doublePrecision("price"),
    available: boolean("available"),
    method: text("method"),
    error: text("error"),
  },
  (t) => [index("price_checks_product_time_idx").on(t.productId, t.checkedAt)],
).enableRLS();

export const alerts = pgTable(
  "alerts",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    // buy = crossed your target; low = milestone; drop = % drop;
    // restock = back in stock; deadline = occasion approaching; broken = tracking failing
    type: text("type", {
      enum: ["buy", "low", "drop", "restock", "deadline", "broken"],
    }).notNull(),
    // Dedupe key: same key is never alerted twice (e.g. "buy:3499", "low:30d:3499")
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    price: doublePrecision("price"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
  },
  (t) => [index("alerts_product_idx").on(t.productId, t.createdAt)],
).enableRLS();

export type Category = typeof categories.$inferSelect;
export type Occasion = typeof occasions.$inferSelect;
export type Product = typeof products.$inferSelect;
export type PriceCheck = typeof priceChecks.$inferSelect;
export type Alert = typeof alerts.$inferSelect;
