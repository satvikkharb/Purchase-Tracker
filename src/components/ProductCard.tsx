import Link from "next/link";
import { daysUntil } from "@/lib/dates";
import { ago, money } from "@/lib/format";
import type { Category, Occasion, Product } from "@/lib/schema";
import { Sparkline } from "./Sparkline";

export function ProductCard({
  p,
  category,
  occasion,
  series,
}: {
  p: Product;
  category?: Category;
  occasion?: Occasion;
  series: number[];
}) {
  const atTarget =
    p.targetPrice != null && p.currentPrice != null && p.currentPrice <= p.targetPrice && p.currentAvailable !== false;
  const broken = p.consecutiveFailures >= 3;
  const days = occasion?.month && occasion.day ? daysUntil(occasion.month, occasion.day) : null;

  return (
    <Link href={`/p/${p.id}`} className="card flex flex-col gap-3 p-4 transition-shadow hover:shadow-md">
      <div className="flex gap-3">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-lg bg-bg object-cover" />
        ) : (
          <div className="grid h-20 w-20 shrink-0 place-items-center rounded-lg bg-bg text-2xl">{category?.emoji ?? "🛍️"}</div>
        )}
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-medium leading-snug">{p.title}</p>
          <p className="mt-1 truncate text-xs text-muted">
            {p.site}{p.note ? ` · ${p.note}` : ""}
          </p>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className={`text-xl font-semibold tracking-tight ${atTarget ? "text-good" : ""}`}>
            {p.currentPrice != null ? money(p.currentPrice, p.currency) : "—"}
          </p>
          {p.targetPrice != null && (
            <p className="text-xs text-muted">target {money(p.targetPrice, p.currency)}</p>
          )}
        </div>
        <div className="w-28"><Sparkline values={series} good={atTarget} /></div>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
        {atTarget && <span className="rounded-full bg-good/15 px-2 py-0.5 text-good">Buy now</span>}
        {p.currentAvailable === false && <span className="rounded-full bg-bad/15 px-2 py-0.5 text-bad">Out of stock</span>}
        {broken && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-warn">Check failing</span>}
        {p.status === "paused" && <span className="rounded-full bg-line px-2 py-0.5 text-muted">Paused</span>}
        {p.status === "purchased" && <span className="rounded-full bg-line px-2 py-0.5 text-muted">Purchased</span>}
        {category && <span className="rounded-full bg-line px-2 py-0.5">{category.emoji} {category.name}</span>}
        {occasion && (
          <span className="rounded-full bg-line px-2 py-0.5">
            {occasion.emoji} {occasion.name}{days != null ? ` · ${days}d` : ""}
          </span>
        )}
        <span className="ml-auto text-muted">checked {ago(p.lastCheckedAt)}</span>
      </div>
    </Link>
  );
}
