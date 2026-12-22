import { and, asc, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "./db";
import { sendDigest, type AlertWithProduct } from "./notify";
import { brokenAlert, evaluate, type AlertDraft } from "./rules";
import { scrapeProduct } from "./scraper";
import { alerts, categories, occasions, priceChecks, products, type Product } from "./schema";

async function checkOne(p: Product): Promise<AlertWithProduct[]> {
  const now = new Date();
  const [category] = p.categoryId
    ? await db.select().from(categories).where(eq(categories.id, p.categoryId))
    : [];
  const [occasion] = p.occasionId
    ? await db.select().from(occasions).where(eq(occasions.id, p.occasionId))
    : [];

  const result = await scrapeProduct(p.url);
  let drafts: AlertDraft[] = [];

  if (result.ok) {
    const prior = await db
      .select()
      .from(priceChecks)
      .where(and(eq(priceChecks.productId, p.id), eq(priceChecks.ok, true)))
      .orderBy(asc(priceChecks.checkedAt));
    const recentAlerts = await db
      .select()
      .from(alerts)
      .where(
        and(eq(alerts.productId, p.id), gte(alerts.createdAt, new Date(now.getTime() - 90 * 86_400_000))),
      );

    await db.insert(priceChecks).values({
      productId: p.id,
      checkedAt: now,
      ok: true,
      price: result.price,
      available: result.available,
      method: result.method,
    });
    await db
      .update(products)
      .set({
        currentPrice: result.price,
        currentAvailable: result.available,
        scrapeMethod: result.method,
        lastCheckedAt: now,
        lastOkAt: now,
        consecutiveFailures: 0,
        lastError: null,
        imageUrl: p.imageUrl ?? result.imageUrl,
      })
      .where(eq(products.id, p.id));

    if (p.status === "active") {
      drafts = evaluate({
        product: p,
        category: category ?? null,
        occasion: occasion ?? null,
        prior,
        recentAlerts,
        price: result.price,
        available: result.available,
        now,
      });
    }
  } else {
    const failures = p.consecutiveFailures + 1;
    await db.insert(priceChecks).values({
      productId: p.id,
      checkedAt: now,
      ok: false,
      error: result.message,
    });
    await db
      .update(products)
      .set({ lastCheckedAt: now, consecutiveFailures: failures, lastError: result.message })
      .where(eq(products.id, p.id));
    const b = brokenAlert(p, failures, result.message);
    if (b) drafts = [b];
  }

  if (drafts.length === 0) return [];
  const rows = await db
    .insert(alerts)
    .values(drafts.map((d) => ({ ...d, productId: p.id })))
    .returning();
  return rows.map((alert) => ({ alert, product: p }));
}

async function emailAndMark(items: AlertWithProduct[]) {
  if (items.length === 0) return;
  if (await sendDigest(items)) {
    const now = new Date();
    for (const { alert } of items)
      await db.update(alerts).set({ emailedAt: now }).where(eq(alerts.id, alert.id));
  }
}

/** Manual "check now" for one product. */
export async function checkProductNow(id: number) {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  if (!p) return;
  await emailAndMark(await checkOne(p));
}

/** Scheduled run: every active product not checked in the last `minGapMinutes`. */
export async function runScheduledChecks(opts: { budgetMs?: number; minGapMinutes?: number } = {}) {
  const budgetMs = opts.budgetMs ?? 240_000;
  const gap = new Date(Date.now() - (opts.minGapMinutes ?? 120) * 60_000);
  const started = Date.now();

  const due = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.status, "active"),
        or(isNull(products.lastCheckedAt), lt(products.lastCheckedAt, gap)),
      ),
    )
    .orderBy(sql`${products.lastCheckedAt} asc nulls first`);

  const fresh: AlertWithProduct[] = [];
  let checked = 0;
  let failed = 0;
  const queue = [...due];
  const hostLast = new Map<string, number>();

  async function worker() {
    while (queue.length && Date.now() - started < budgetMs) {
      const p = queue.shift()!;
      // Be polite: space out hits to the same host.
      const last = hostLast.get(p.site) ?? 0;
      const wait = Math.max(0, last + 1500 - Date.now());
      hostLast.set(p.site, Date.now() + wait);
      if (wait) await new Promise((r) => setTimeout(r, wait));
      try {
        const got = await checkOne(p);
        fresh.push(...got);
        checked++;
      } catch (e) {
        failed++;
        console.error("check failed", p.id, e);
      }
    }
  }
  // Two workers: the headless-browser tier is memory-hungry on serverless.
  await Promise.all([worker(), worker()]);
  await emailAndMark(fresh);
  return { due: due.length, checked, failed, alerts: fresh.length, skipped: queue.length };
}

export async function latestHistory(productId: number) {
  return db
    .select()
    .from(priceChecks)
    .where(eq(priceChecks.productId, productId))
    .orderBy(desc(priceChecks.checkedAt));
}
