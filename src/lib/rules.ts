import { daysUntil } from "./dates";
import { money } from "./format";
import type { Alert, Category, Occasion, PriceCheck, Product } from "./schema";

export type AlertDraft = Pick<Alert, "type" | "dedupeKey" | "title" | "body" | "price">;

const DAY = 86_400_000;
const LOW_WINDOWS = [90, 30, 21, 7]; // days, checked largest first
const DEADLINE_STEPS = [14, 7, 3, 1];
const DEADLINE_RELAX = 1.1; // within an occasion window, "good enough" = 10% over target

export type LowInfo = { label: string; kind: "all-time" | "window" };

/** Is `price` a milestone low versus earlier readings? Pure; used by rules and the UI. */
export function lowMilestone(
  prior: Pick<PriceCheck, "checkedAt" | "price">[],
  price: number,
  now: Date,
): LowInfo | null {
  const pts = prior.filter((p) => p.price != null) as { checkedAt: Date; price: number }[];
  if (pts.length < 3) return null; // not enough history to call anything a "low"
  const earliest = Math.min(...pts.map((p) => p.checkedAt.getTime()));
  const trackedDays = Math.floor((now.getTime() - earliest) / DAY);
  if (price < Math.min(...pts.map((p) => p.price))) {
    return {
      kind: "all-time",
      label:
        trackedDays >= 1
          ? `Lowest since tracking began (${trackedDays} day${trackedDays === 1 ? "" : "s"} ago)`
          : "Lowest since tracking began",
    };
  }
  for (const w of LOW_WINDOWS) {
    if (trackedDays < w) continue; // history doesn't cover the window yet
    const inWin = pts.filter((p) => p.checkedAt.getTime() >= now.getTime() - w * DAY);
    if (inWin.length >= 2 && price < Math.min(...inWin.map((p) => p.price))) {
      return {
        kind: "window",
        label: w % 7 === 0 ? `Lowest in ${w / 7} week${w === 7 ? "" : "s"}` : `Lowest in ${w} days`,
      };
    }
  }
  return null;
}

export function evaluate(input: {
  product: Product;
  category: Category | null;
  occasion: Occasion | null;
  /** Successful readings BEFORE this check, oldest→newest. */
  prior: PriceCheck[];
  /** Alerts for this product from the last 90 days. */
  recentAlerts: Alert[];
  price: number;
  available: boolean | null;
  now: Date;
}): AlertDraft[] {
  const { product: p, category, occasion, prior, recentAlerts, price, available, now } = input;
  const out: AlertDraft[] = [];
  const cur = p.currency;
  const inStock = available !== false;
  const prev = prior.at(-1);
  const has = (key: string) => recentAlerts.some((a) => a.dedupeKey === key);
  const dropPct = p.dropPct ?? category?.dropPct ?? null;
  const notifyLows = p.notifyLows ?? category?.notifyLows ?? true;

  const low = inStock ? lowMilestone(prior, price, now) : null;

  // Restock
  if (prev && prev.available === false && available === true) {
    out.push({
      type: "restock",
      dedupeKey: `restock:${now.toISOString().slice(0, 13)}`,
      title: `Back in stock: ${p.title}`,
      body: `Available again at ${money(price, cur)}.`,
      price,
    });
  }

  // Buy trigger. Re-alerts only if the price falls further than the last "buy" alert
  // in the current below-target streak.
  let buyFired = false;
  if (p.targetPrice != null && inStock && price <= p.targetPrice) {
    const lastAbove = [...prior].reverse().find((c) => c.price != null && c.price > p.targetPrice!);
    const streakStart = lastAbove ? lastAbove.checkedAt.getTime() : 0;
    const lastBuy = recentAlerts
      .filter((a) => a.type === "buy" && a.createdAt.getTime() > streakStart)
      .map((a) => a.price ?? Infinity)
      .reduce((m, v) => Math.min(m, v), Infinity);
    if (price < lastBuy) {
      buyFired = true;
      out.push({
        type: "buy",
        dedupeKey: `buy:${price}:${now.toISOString().slice(0, 10)}`,
        title: `Buy now: ${p.title}`,
        body:
          `${money(price, cur)} is at or under your ${money(p.targetPrice, cur)} target.` +
          (low ? ` ${low.label}.` : ""),
        price,
      });
    }
  }

  // Milestone lows (skipped if a buy alert already covers this reading)
  let lowFired = false;
  if (!buyFired && notifyLows && low) {
    const key = `low:${low.kind}:${price}`;
    const alreadyLower = recentAlerts.some(
      (a) => a.type === "low" && a.price != null && a.price <= price && now.getTime() - a.createdAt.getTime() < 7 * DAY,
    );
    if (!has(key) && !alreadyLower) {
      lowFired = true;
      out.push({
        type: "low",
        dedupeKey: key,
        title: `${low.label}: ${p.title}`,
        body: `${money(price, cur)} now${prev?.price ? ` (was ${money(prev.price, cur)})` : ""}.`,
        price,
      });
    }
  }

  // Percentage drop since the previous check
  if (!buyFired && !lowFired && dropPct != null && inStock && prev?.price) {
    const pct = ((prev.price - price) / prev.price) * 100;
    const key = `drop:${price}`;
    if (pct >= dropPct && !has(key)) {
      out.push({
        type: "drop",
        dedupeKey: key,
        title: `Price down ${pct.toFixed(0)}%: ${p.title}`,
        body: `${money(prev.price, cur)} → ${money(price, cur)}.`,
        price,
      });
    }
  }

  // Occasion deadline: relax the target and send countdown reminders
  if (occasion?.month && occasion.day && p.status === "active") {
    const left = daysUntil(occasion.month, occasion.day, now);
    const year = now.getUTCFullYear();
    if (left <= 30) {
      const near =
        !buyFired &&
        inStock &&
        p.targetPrice != null &&
        price <= p.targetPrice * DEADLINE_RELAX;
      const nearKey = `deadline-near:${occasion.id}:${year}:${price}`;
      if (near && !has(nearKey) && price > p.targetPrice!) {
        out.push({
          type: "deadline",
          dedupeKey: nearKey,
          title: `${occasion.name} in ${left} day${left === 1 ? "" : "s"}: ${p.title}`,
          body: `${money(price, cur)} is within 10% of your ${money(p.targetPrice!, cur)} target. With the date this close, it's worth buying.`,
          price,
        });
      }
      const step = DEADLINE_STEPS.filter((s) => s >= left).at(-1);
      if (step != null) {
        const key = `deadline-step:${occasion.id}:${year}:${step}`;
        if (!has(key)) {
          out.push({
            type: "deadline",
            dedupeKey: key,
            title: `${left} day${left === 1 ? "" : "s"} to ${occasion.name}: ${p.title}`,
            body: inStock
              ? `Still not bought. Currently ${money(price, cur)}${p.targetPrice != null ? ` (target ${money(p.targetPrice, cur)})` : ""}. Order soon so it arrives in time.`
              : `Still not bought and it's currently out of stock. Consider an alternative.`,
            price,
          });
        }
      }
    }
  }

  return out;
}

export function brokenAlert(p: Product, failures: number, error: string): AlertDraft | null {
  if (failures !== 3 && failures !== 12) return null;
  return {
    type: "broken",
    dedupeKey: `broken:${failures}`,
    title: `Tracking is failing: ${p.title}`,
    body: `${failures} checks in a row failed (${error}). The page may have changed or started blocking requests.`,
    price: null,
  };
}
