const DAY = 86_400_000;

/** Next date (>= today) on which a yearly month/day occurs. Feb 29 falls back to Feb 28 off-years. */
export function nextOccurrence(month: number, day: number, now = new Date()): Date {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let y = now.getUTCFullYear(); y <= now.getUTCFullYear() + 1; y++) {
    let d = new Date(Date.UTC(y, month - 1, day));
    if (d.getUTCMonth() !== month - 1) d = new Date(Date.UTC(y, month - 1, day - 1));
    if (d.getTime() >= today) return d;
  }
  return new Date(Date.UTC(now.getUTCFullYear() + 1, month - 1, day));
}

export function daysUntil(month: number, day: number, now = new Date()): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((nextOccurrence(month, day, now).getTime() - today) / DAY);
}

export function formatMonthDay(month: number, day: number): string {
  return new Date(Date.UTC(2024, month - 1, day)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
