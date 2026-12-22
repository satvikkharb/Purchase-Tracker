import assert from "node:assert/strict";
import { evaluate, lowMilestone } from "../src/lib/rules";
import { daysUntil } from "../src/lib/dates";

const DAY = 86_400_000;
const now = new Date("2026-12-22T10:00:00Z");
const hist = (prices: (number | null)[], avail: (boolean | null)[] = []) =>
  prices.map((price, i) => ({
    id: i, productId: 1, ok: true, price, available: avail[i] ?? true, method: "t", error: null,
    checkedAt: new Date(now.getTime() - (prices.length - i) * DAY),
  }));
const product: any = { id: 1, title: "Shoe", currency: "INR", targetPrice: 4000, status: "active",
  dropPct: null, notifyLows: null, categoryId: null, occasionId: null };
const base = { product, category: null, occasion: null, recentAlerts: [] as any[], available: true, now };

// all-time low needs >=3 prior points
assert.equal(lowMilestone(hist([5000, 5000]), 4000, now), null);
assert.equal(lowMilestone(hist([5000, 4800, 4900]), 4700, now)?.kind, "all-time");
// not lowest ever but lowest in 7 days (history covers it)
const h = hist([3000, 5000, 5200, 5100, 5300, 5000, 5100, 5200, 5000, 5100]);
assert.equal(lowMilestone(h, 4800, now)?.label, "Lowest in 1 week");
assert.equal(lowMilestone(h, 6000, now), null);

// buy trigger fires once, then only on a further drop
let a = evaluate({ ...base, prior: hist([4500, 4300, 4200]) as any, price: 3900 });
assert.deepEqual(a.map((x) => x.type), ["buy"]);
const prevBuy: any = { type: "buy", price: 3900, dedupeKey: "x", createdAt: new Date(now.getTime() - 3600_000) };
a = evaluate({ ...base, prior: hist([4500, 3900]) as any, recentAlerts: [prevBuy], price: 3900 });
assert.deepEqual(a.map((x) => x.type), []);
a = evaluate({ ...base, prior: hist([4500, 3900]) as any, recentAlerts: [prevBuy], price: 3700 });
assert.deepEqual(a.map((x) => x.type), ["buy"]);
// out of stock never triggers buy
a = evaluate({ ...base, prior: hist([4500, 4300, 4200]) as any, price: 3900, available: false });
assert.deepEqual(a.map((x) => x.type), []);
// restock
a = evaluate({ ...base, prior: hist([5000, 5000], [true, false]) as any, price: 5000, available: true });
assert.deepEqual(a.map((x) => x.type), ["restock"]);
// drop % via category default
a = evaluate({ ...base, category: { dropPct: 10, notifyLows: false } as any, prior: hist([5000, 5000]) as any, price: 4400 });
assert.deepEqual(a.map((x) => x.type), ["drop"]);
// occasion: 3 days left fires countdown + near-target
const occ: any = { id: 7, name: "Birthday", month: 12, day: 25 };
a = evaluate({ ...base, occasion: occ, prior: hist([4600, 4500]) as any, price: 4300 });
assert.deepEqual(a.map((x) => x.type).sort(), ["deadline", "deadline"]);
assert.equal(daysUntil(12, 25, now), 3);
assert.equal(daysUntil(12, 22, now), 0);
assert.equal(daysUntil(12, 21, now), 364);
console.log("all rule tests passed");
