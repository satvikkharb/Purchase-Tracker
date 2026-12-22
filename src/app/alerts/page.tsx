import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { markAllRead } from "@/app/actions";
import { db } from "@/lib/db";
import { ago } from "@/lib/format";
import { alerts, products } from "@/lib/schema";

const BADGE: Record<string, { label: string; cls: string }> = {
  buy: { label: "Buy now", cls: "bg-good/15 text-good" },
  low: { label: "Price low", cls: "bg-good/15 text-good" },
  drop: { label: "Price drop", cls: "bg-good/15 text-good" },
  restock: { label: "Restock", cls: "bg-accent/15 text-accent" },
  deadline: { label: "Deadline", cls: "bg-warn/15 text-warn" },
  broken: { label: "Tracking issue", cls: "bg-bad/15 text-bad" },
};

export default async function AlertsPage() {
  const rows = await db
    .select({ a: alerts, p: products })
    .from(alerts)
    .innerJoin(products, eq(alerts.productId, products.id))
    .orderBy(desc(alerts.createdAt))
    .limit(100);
  const unread = rows.filter((r) => !r.a.readAt).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Alerts</h1>
        {unread > 0 && (
          <form action={markAllRead}><button className="btn">Mark all read</button></form>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          No alerts yet. You&apos;ll see buy triggers, new lows, restocks and occasion reminders here.
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ a, p }) => (
            <li key={a.id}>
              <Link href={`/p/${p.id}`} className={`card block p-4 ${a.readAt ? "opacity-70" : ""}`}>
                <div className="mb-1 flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${BADGE[a.type].cls}`}>{BADGE[a.type].label}</span>
                  <span className="text-muted">{ago(a.createdAt)}{a.emailedAt ? " · emailed" : ""}</span>
                  {!a.readAt && <span className="ml-auto h-2 w-2 rounded-full bg-accent" />}
                </div>
                <p className="font-medium leading-snug">{a.title}</p>
                <p className="text-sm text-muted">{a.body}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
