"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Point = { t: number; price: number };

export function PriceChart({ data, target, currency }: { data: Point[]; target: number | null; currency: string }) {
  if (data.length < 2) {
    return (
      <div className="grid h-64 place-items-center text-sm text-muted">
        The graph appears after a couple of checks. Prices are read 4 times a day.
      </div>
    );
  }
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  const prices = data.map((d) => d.price);
  const lo = Math.min(...prices, target ?? Infinity);
  const hi = Math.max(...prices, target ?? -Infinity);
  const pad = (hi - lo) * 0.1 || hi * 0.05;

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            stroke="var(--line)"
          />
          <YAxis
            domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]}
            tickFormatter={fmt}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            stroke="var(--line)"
            width={64}
          />
          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
            labelFormatter={(t) => new Date(Number(t)).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
            formatter={(v) => [fmt(Number(v)), "Price"]}
          />
          {target != null && (
            <ReferenceLine y={target} stroke="var(--good)" strokeDasharray="5 4" label={{ value: "target", fill: "var(--good)", fontSize: 11, position: "insideTopRight" }} />
          )}
          <Line type="stepAfter" dataKey="price" stroke="var(--ink)" strokeWidth={2} dot={data.length < 40} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
