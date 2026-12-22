import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { checkNow, deleteProduct, setStatus, updateProduct } from "@/app/actions";
import { PriceChart } from "@/components/PriceChart";
import { daysUntil, formatMonthDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { ago, money } from "@/lib/format";
import { lowMilestone } from "@/lib/rules";
import { alerts, categories, occasions, priceChecks, products } from "@/lib/schema";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const pid = Number((await params).id);
  if (!Number.isInteger(pid)) notFound();
  const [p] = await db.select().from(products).where(eq(products.id, pid));
  if (!p) notFound();

  const [cats, occs, history, recent] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.id)),
    db.select().from(occasions).orderBy(asc(occasions.id)),
    db.select().from(priceChecks).where(eq(priceChecks.productId, pid)).orderBy(asc(priceChecks.checkedAt)),
    db.select().from(alerts).where(eq(alerts.productId, pid)).orderBy(desc(alerts.createdAt)).limit(8),
  ]);
  const category = cats.find((c) => c.id === p.categoryId);
  const occasion = occs.find((o) => o.id === p.occasionId);

  const ok = history.filter((h) => h.ok && h.price != null) as (typeof history[number] & { price: number })[];
  const prices = ok.map((h) => h.price);
  const min = prices.length ? Math.min(...prices) : null;
  const max = prices.length ? Math.max(...prices) : null;
  const avg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
  const minAt = min != null ? ok.find((h) => h.price === min)?.checkedAt : null;
  const priorToLatest = ok.slice(0, -1);
  const lowNow =
    p.currentPrice != null && p.currentAvailable !== false ? lowMilestone(priorToLatest, p.currentPrice, new Date()) : null;
  const atTarget = p.targetPrice != null && p.currentPrice != null && p.currentPrice <= p.targetPrice && p.currentAvailable !== false;
  const days = occasion?.month && occasion.day ? daysUntil(occasion.month, occasion.day) : null;
  const failures = history.filter((h) => !h.ok).slice(-3).reverse();

  return (
    <div className="space-y-6">
      <Link href="/" className="text-sm text-muted hover:text-ink">← All products</Link>

      <div className="flex flex-col gap-4 sm:flex-row">
        {p.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt="" className="h-32 w-32 rounded-2xl bg-surface object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold leading-snug tracking-tight">{p.title}</h1>
          <p className="mt-1 text-sm text-muted">
            <a href={p.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">{p.site} ↗</a>
            {p.note ? ` · ${p.note}` : ""} · checked {ago(p.lastCheckedAt)} · via {p.scrapeMethod ?? "—"}
          </p>
          <div className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className={`text-3xl font-semibold tracking-tight ${atTarget ? "text-good" : ""}`}>
              {p.currentPrice != null ? money(p.currentPrice, p.currency) : "—"}
            </span>
            {p.currentAvailable === false && <span className="rounded-full bg-bad/15 px-2 py-0.5 text-xs font-medium text-bad">Out of stock</span>}
            {atTarget && <span className="rounded-full bg-good/15 px-2 py-0.5 text-xs font-medium text-good">At or under target. Buy now.</span>}
            {lowNow && <span className="rounded-full bg-good/15 px-2 py-0.5 text-xs font-medium text-good">{lowNow.label}</span>}
            {p.status !== "active" && <span className="rounded-full bg-line px-2 py-0.5 text-xs font-medium text-muted">{p.status}</span>}
          </div>
          {p.consecutiveFailures > 0 && (
            <p className="mt-2 text-sm text-warn">
              Last {p.consecutiveFailures} check{p.consecutiveFailures > 1 ? "s" : ""} failed: {p.lastError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2 sm:flex-col">
          <form action={checkNow}><input type="hidden" name="id" value={p.id} /><button className="btn btn-primary">Check now</button></form>
          {p.status === "purchased" ? (
            <form action={setStatus}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="active" /><button className="btn">Track again</button></form>
          ) : (
            <form action={setStatus}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="purchased" /><button className="btn">Mark purchased</button></form>
          )}
          {p.status !== "purchased" && (
            <form action={setStatus}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value={p.status === "paused" ? "active" : "paused"} /><button className="btn">{p.status === "paused" ? "Resume" : "Pause"}</button></form>
          )}
        </div>
      </div>

      <section className="card p-4">
        <div className="mb-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Lowest seen" value={min != null ? money(min, p.currency) : "—"} sub={minAt ? minAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : undefined} />
          <Stat label="Highest seen" value={max != null ? money(max, p.currency) : "—"} />
          <Stat label="Average" value={avg != null ? money(avg, p.currency) : "—"} />
          <Stat label="Readings" value={String(ok.length)} sub={`since ${p.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`} />
        </div>
        <PriceChart data={ok.map((h) => ({ t: h.checkedAt.getTime(), price: h.price }))} target={p.targetPrice} currency={p.currency} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card p-4">
          <h2 className="mb-3 font-semibold">Alert rules</h2>
          <form action={updateProduct} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={p.id} />
            <div className="sm:col-span-2">
              <label className="label">Name</label>
              <input name="title" defaultValue={p.title} className="input" />
            </div>
            <div>
              <label className="label">Category</label>
              <select name="categoryId" defaultValue={p.categoryId ?? ""} className="input">
                <option value="">None</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Occasion</label>
              <select name="occasionId" defaultValue={p.occasionId ?? ""} className="input">
                <option value="">None</option>
                {occs.map((o) => <option key={o.id} value={o.id}>{o.emoji} {o.name}{o.month && o.day ? ` (${formatMonthDay(o.month, o.day)})` : " (no date set)"}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Buy at or below ({p.currency})</label>
              <input name="targetPrice" defaultValue={p.targetPrice ?? ""} inputMode="decimal" className="input" placeholder="No target" />
            </div>
            <div>
              <label className="label">Note</label>
              <input name="note" defaultValue={p.note ?? ""} className="input" />
            </div>
            <div>
              <label className="label">Alert on drop of at least (%)</label>
              <input name="dropPct" defaultValue={p.dropPct ?? ""} inputMode="decimal" className="input" placeholder={category?.dropPct != null ? `Category default: ${category.dropPct}%` : "Off"} />
            </div>
            <div>
              <label className="label">Milestone lows (e.g. “lowest in 3 weeks”)</label>
              <select name="notifyLows" defaultValue={p.notifyLows == null ? "inherit" : p.notifyLows ? "on" : "off"} className="input">
                <option value="inherit">Use category default ({(category?.notifyLows ?? true) ? "on" : "off"})</option>
                <option value="on">Always notify</option>
                <option value="off">Never notify</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between">
              <button className="btn btn-primary">Save</button>
              {occasion && (
                <p className="text-xs text-muted">
                  {occasion.month && occasion.day
                    ? `${occasion.name} is in ${days} day${days === 1 ? "" : "s"}. Within 30 days I send countdown reminders and treat anything within 10% of your target as a buy.`
                    : `Set a date for ${occasion.name} under Categories to enable countdown alerts.`}
                </p>
              )}
            </div>
          </form>
        </section>

        <aside className="space-y-6">
          <section className="card p-4">
            <h2 className="mb-2 font-semibold">Recent alerts</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-muted">None yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {recent.map((a) => (
                  <li key={a.id}>
                    <p className="font-medium leading-snug">{a.title}</p>
                    <p className="text-xs text-muted">{a.body} · {ago(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {failures.length > 0 && (
            <section className="card p-4">
              <h2 className="mb-2 font-semibold">Recent failed checks</h2>
              <ul className="space-y-1 text-xs text-muted">
                {failures.map((f) => <li key={f.id}>{ago(f.checkedAt)}: {f.error}</li>)}
              </ul>
            </section>
          )}
          <form action={deleteProduct}>
            <input type="hidden" name="id" value={p.id} />
            <button className="btn btn-danger w-full">Delete product and history</button>
          </form>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="text-lg font-semibold tracking-tight">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
