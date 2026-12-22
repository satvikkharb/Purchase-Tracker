import { Resend } from "resend";
import type { Alert, Product } from "./schema";

export type AlertWithProduct = { alert: Alert; product: Product };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Sends one digest email. Returns true if sent. No-ops when email isn't configured. */
export async function sendDigest(items: AlertWithProduct[]): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  if (!key || !to || items.length === 0) return false;

  const base = process.env.APP_URL ?? "";
  const rows = items
    .map(
      ({ alert, product }) => `
      <tr><td style="padding:12px 0;border-bottom:1px solid #eee">
        <div style="font-weight:600">${esc(alert.title)}</div>
        <div style="color:#444;margin:4px 0">${esc(alert.body)}</div>
        <a href="${esc(product.url)}">Open product page</a>
        ${base ? ` · <a href="${esc(base)}/p/${product.id}">Price history</a>` : ""}
      </td></tr>`,
    )
    .join("");

  const first = items[0].alert;
  const subject =
    items.length === 1 ? first.title : `${items.length} price alerts: ${first.title}`;

  try {
    const { error } = await new Resend(key).emails.send({
      from: process.env.ALERT_EMAIL_FROM ?? "Purchase Tracker <onboarding@resend.dev>",
      to,
      subject,
      html: `<div style="font-family:system-ui,sans-serif;max-width:560px"><table width="100%">${rows}</table></div>`,
    });
    if (error) {
      console.error("Resend error", error);
      return false;
    }
    return true;
  } catch (e) {
    console.error("Email failed", e);
    return false;
  }
}
