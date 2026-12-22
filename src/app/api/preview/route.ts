import { NextResponse } from "next/server";
import { scrapeProduct } from "@/lib/scraper";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url) return NextResponse.json({ ok: false, message: "Paste a link first." }, { status: 400 });
  return NextResponse.json(await scrapeProduct(url));
}
