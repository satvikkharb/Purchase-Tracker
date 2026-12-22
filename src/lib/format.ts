export function money(n: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function ago(d: Date | null | undefined, now = new Date()): string {
  if (!d) return "never";
  const s = Math.max(0, (now.getTime() - d.getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)}m ago`;
  if (s < 129_600) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86_400)}d ago`;
}

export function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 86_400_000);
}
