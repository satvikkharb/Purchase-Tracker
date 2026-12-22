"use server";

import { eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { COOKIE, requireAuth, setSessionCookie } from "@/lib/auth";
import { checkProductNow } from "@/lib/checker";
import { db } from "@/lib/db";
import { alerts, categories, occasions, priceChecks, products } from "@/lib/schema";
import { scrapeProduct } from "@/lib/scraper";

const num = (v: FormDataEntryValue | null) => {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const id = (v: FormDataEntryValue | null) => {
  const n = num(v);
  return n && n > 0 ? n : null;
};
const str = (v: FormDataEntryValue | null) => {
  const s = v == null ? "" : String(v).trim();
  return s || null;
};

// ---------- auth ----------
export async function login(_: unknown, fd: FormData) {
  const pw = String(fd.get("password") ?? "");
  if (!process.env.APP_PASSWORD || pw !== process.env.APP_PASSWORD)
    return { error: "Wrong password." };
  await setSessionCookie();
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// ---------- products ----------
export async function addProduct(fd: FormData): Promise<{ error?: string; id?: number }> {
  await requireAuth();
  const url = str(fd.get("url"));
  if (!url) return { error: "Missing link." };

  const r = await scrapeProduct(url);
  if (!r.ok) return { error: r.message };

  const [row] = await db
    .insert(products)
    .values({
      url,
      site: r.site,
      title: str(fd.get("title")) ?? r.title,
      imageUrl: r.imageUrl,
      currency: r.currency,
      note: str(fd.get("note")),
      categoryId: id(fd.get("categoryId")),
      occasionId: id(fd.get("occasionId")),
      targetPrice: num(fd.get("targetPrice")),
      currentPrice: r.price,
      currentAvailable: r.available,
      scrapeMethod: r.method,
      lastCheckedAt: new Date(),
      lastOkAt: new Date(),
    })
    .returning({ id: products.id });
  await db.insert(priceChecks).values({
    productId: row.id,
    ok: true,
    price: r.price,
    available: r.available,
    method: r.method,
  });
  revalidatePath("/");
  return { id: row.id };
}

export async function updateProduct(fd: FormData) {
  await requireAuth();
  const pid = id(fd.get("id"));
  if (!pid) return;
  await db
    .update(products)
    .set({
      title: str(fd.get("title")) ?? undefined,
      note: str(fd.get("note")),
      categoryId: id(fd.get("categoryId")),
      occasionId: id(fd.get("occasionId")),
      targetPrice: num(fd.get("targetPrice")),
      dropPct: num(fd.get("dropPct")),
      notifyLows: fd.get("notifyLows") === "inherit" ? null : fd.get("notifyLows") === "on",
    })
    .where(eq(products.id, pid));
  revalidatePath(`/p/${pid}`);
  revalidatePath("/");
}

export async function setStatus(fd: FormData) {
  await requireAuth();
  const pid = id(fd.get("id"));
  const status = String(fd.get("status"));
  if (!pid || !["active", "paused", "purchased"].includes(status)) return;
  await db
    .update(products)
    .set({ status: status as "active" | "paused" | "purchased" })
    .where(eq(products.id, pid));
  revalidatePath(`/p/${pid}`);
  revalidatePath("/");
}

export async function deleteProduct(fd: FormData) {
  await requireAuth();
  const pid = id(fd.get("id"));
  if (pid) await db.delete(products).where(eq(products.id, pid));
  revalidatePath("/");
  redirect("/");
}

export async function checkNow(fd: FormData) {
  await requireAuth();
  const pid = id(fd.get("id"));
  if (!pid) return;
  await checkProductNow(pid);
  revalidatePath(`/p/${pid}`);
  revalidatePath("/");
  revalidatePath("/alerts");
}

// ---------- alerts ----------
export async function markAllRead() {
  await requireAuth();
  await db.update(alerts).set({ readAt: new Date() }).where(isNull(alerts.readAt));
  revalidatePath("/alerts");
  revalidatePath("/", "layout");
}

// ---------- categories & occasions ----------
export async function saveCategory(fd: FormData) {
  await requireAuth();
  const name = str(fd.get("name"));
  if (!name) return;
  const values = {
    name,
    emoji: str(fd.get("emoji")) ?? "🛍️",
    dropPct: num(fd.get("dropPct")),
    notifyLows: fd.get("notifyLows") === "on",
  };
  const cid = id(fd.get("id"));
  if (cid) await db.update(categories).set(values).where(eq(categories.id, cid));
  else await db.insert(categories).values(values);
  revalidatePath("/", "layout");
}

export async function deleteCategory(fd: FormData) {
  await requireAuth();
  const cid = id(fd.get("id"));
  if (cid) await db.delete(categories).where(eq(categories.id, cid));
  revalidatePath("/", "layout");
}

export async function saveOccasion(fd: FormData) {
  await requireAuth();
  const name = str(fd.get("name"));
  if (!name) return;
  const date = str(fd.get("date")); // yyyy-mm-dd or empty
  const m = date?.match(/^\d{4}-(\d{2})-(\d{2})$/);
  const values = {
    name,
    emoji: str(fd.get("emoji")) ?? "🎁",
    month: m ? Number(m[1]) : null,
    day: m ? Number(m[2]) : null,
  };
  const oid = id(fd.get("id"));
  if (oid) await db.update(occasions).set(values).where(eq(occasions.id, oid));
  else await db.insert(occasions).values(values);
  revalidatePath("/", "layout");
}

export async function deleteOccasion(fd: FormData) {
  await requireAuth();
  const oid = id(fd.get("id"));
  if (oid) await db.delete(occasions).where(eq(occasions.id, oid));
  revalidatePath("/", "layout");
}
