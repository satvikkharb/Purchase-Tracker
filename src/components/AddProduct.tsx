"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addProduct } from "@/app/actions";
import type { Category, Occasion } from "@/lib/schema";
import type { ScrapeResult } from "@/lib/scraper";
import { money } from "@/lib/format";

export function AddProduct({
  categories,
  occasions,
}: {
  categories: Category[];
  occasions: Occasion[];
}) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setResult(null);
    setError(null);
    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setResult(await res.json());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setChecking(false);
    }
  }

  function save(fd: FormData) {
    startSave(async () => {
      const r = await addProduct(fd);
      if (r.error) setError(r.error);
      else if (r.id) {
        setUrl("");
        setResult(null);
        router.push(`/p/${r.id}`);
      }
    });
  }

  return (
    <div className="card p-4">
      <form onSubmit={check} className="flex flex-col gap-2 sm:flex-row">
        <input
          className="input"
          placeholder="Paste a product link from Amazon, Flipkart, Myntra, H&M, Zara, Uniqlo…"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setResult(null);
          }}
          required
          type="url"
        />
        <button className="btn btn-primary shrink-0" disabled={checking || !url}>
          {checking ? "Checking page…" : "Check link"}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-bad">{error}</p>}

      {result && !result.ok && (
        <div className="mt-3 rounded-xl border border-line p-3 text-sm">
          <p className="font-semibold text-bad">✕ Can&apos;t track this one yet</p>
          <p className="mt-1 text-muted">{result.message}</p>
          {result.reason === "blocked" && (
            <p className="mt-1 text-muted">
              {result.site} actively blocks automated readers, so this app can&apos;t see its prices. The same
              product on another store (Myntra, Ajio, Amazon…) usually works.
            </p>
          )}
        </div>
      )}

      {result?.ok && (
        <form action={save} className="mt-4 space-y-4">
          <input type="hidden" name="url" value={url} />
          <div className="flex gap-3 rounded-xl border border-line p-3">
            {result.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={result.imageUrl} alt="" className="h-20 w-20 rounded-lg object-cover" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-good">✓ Trackable via {result.method}</p>
              <p className="truncate font-medium">{result.title}</p>
              <p className="text-sm text-muted">
                {result.site} · <span className="font-semibold text-ink">{money(result.price, result.currency)}</span>
                {result.available === false ? " · out of stock" : result.available ? " · in stock" : ""}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="label">Category</label>
              <select name="categoryId" className="input" defaultValue="">
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Occasion (optional)</label>
              <select name="occasionId" className="input" defaultValue="">
                <option value="">None</option>
                {occasions.map((o) => (
                  <option key={o.id} value={o.id}>{o.emoji} {o.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Buy at or below ({result.currency})</label>
              <input name="targetPrice" inputMode="decimal" className="input" placeholder="e.g. 4000" />
            </div>
            <div>
              <label className="label">Note (size, colour…)</label>
              <input name="note" className="input" placeholder="Size 9" />
            </div>
          </div>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Adding…" : "Start tracking"}
          </button>
        </form>
      )}
    </div>
  );
}
