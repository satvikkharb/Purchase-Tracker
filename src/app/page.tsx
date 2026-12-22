import Link from "next/link";
import { and, asc, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { AddProduct } from "@/components/AddProduct";
import { ProductCard } from "@/components/ProductCard";
import { db } from "@/lib/db";
import { daysAgo } from "@/lib/format";
import { ensureSeed } from "@/lib/seed";
import { categories, occasions, priceChecks, products } from "@/lib/schema";

type SP = { cat?: string; occ?: string; status?: string };

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  await ensureSeed();

  const [cats, occs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db.select().from(occasions).orderBy(asc(occasions.id)),
  ]);

  const showPurchased = sp.status === "purchased";
  const filters = [showPurchased ? eq(products.status, "purchased") : ne(products.status, "purchased")];
  if (sp.cat) filters.push(eq(products.categoryId, Number(sp.cat)));
  if (sp.occ) filters.push(eq(products.occasionId, Number(sp.occ)));

  const list = await db.select().from(products).where(and(...filters)).orderBy(desc(products.createdAt));

  const since = daysAgo(60);
  const checks = list.length
    ? await db
        .select({ productId: priceChecks.productId, price: priceChecks.price })
        .from(priceChecks)
        .where(and(inArray(priceChecks.productId, list.map((p) => p.id)), eq(priceChecks.ok, true), gte(priceChecks.checkedAt, since)))
        .orderBy(asc(priceChecks.checkedAt))
    : [];
  const series = new Map<number, number[]>();
  for (const c of checks) if (c.price != null) series.set(c.productId, [...(series.get(c.productId) ?? []), c.price]);

  const href = (next: Partial<SP>) => {
    const q = new URLSearchParams();
    const merged = { ...sp, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/?${s}` : "/";
  };

  return (
    <div className="space-y-6">
      <AddProduct categories={cats} occasions={occs} />

      <div className="flex flex-wrap items-center gap-2">
        <Link href={href({ cat: undefined })} className="chip" data-on={!sp.cat}>All</Link>
        {cats.map((c) => (
          <Link key={c.id} href={href({ cat: String(c.id) })} className="chip" data-on={sp.cat === String(c.id)}>
            {c.emoji} {c.name}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        {occs.map((o) => (
          <Link key={o.id} href={href({ occ: sp.occ === String(o.id) ? undefined : String(o.id) })} className="chip" data-on={sp.occ === String(o.id)}>
            {o.emoji} {o.name}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        <Link href={href({ status: showPurchased ? undefined : "purchased" })} className="chip" data-on={showPurchased}>
          ✓ Purchased
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          <p className="text-lg font-medium text-ink">{showPurchased ? "Nothing purchased yet" : "Your list is empty"}</p>
          <p className="mt-1 text-sm">Paste a product link above and I&apos;ll check whether it can be tracked.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <ProductCard
              key={p.id}
              p={p}
              category={cats.find((c) => c.id === p.categoryId)}
              occasion={occs.find((o) => o.id === p.occasionId)}
              series={series.get(p.id) ?? []}
            />
          ))}
        </div>
      )}
    </div>
  );
}
