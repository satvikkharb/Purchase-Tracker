import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { count, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { alerts } from "@/lib/schema";
import { COOKIE, verifySessionToken } from "@/lib/auth";
import { logout } from "./actions";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  title: "Purchase Tracker",
  description: "One wish list for everything you want to buy, with price tracking and buy alerts.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const authed = await verifySessionToken((await cookies()).get(COOKIE)?.value);
  const unread = authed
    ? (await db.select({ n: count() }).from(alerts).where(isNull(alerts.readAt)))[0].n
    : 0;

  return (
    <html lang="en" className={geist.variable}>
      <body className="min-h-screen">
        {authed && (
          <header className="border-b border-line bg-surface/70 backdrop-blur sticky top-0 z-10">
            <div className="mx-auto flex max-w-6xl items-center gap-5 px-4 py-3">
              <Link href="/" className="font-semibold tracking-tight">
                🛒 Purchase Tracker
              </Link>
              <nav className="flex items-center gap-4 text-sm text-muted">
                <Link href="/" className="hover:text-ink">Products</Link>
                <Link href="/alerts" className="hover:text-ink">
                  Alerts
                  {unread > 0 && (
                    <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink">
                      {unread}
                    </span>
                  )}
                </Link>
                <Link href="/settings" className="hover:text-ink">Categories</Link>
              </nav>
              <form action={logout} className="ml-auto">
                <button className="text-sm text-muted hover:text-ink">Log out</button>
              </form>
            </div>
          </header>
        )}
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
