import * as cheerio from "cheerio";

export type ScrapeResult =
  | {
      ok: true;
      title: string;
      price: number;
      currency: string;
      available: boolean | null; // null = page doesn't say
      imageUrl: string | null;
      site: string;
      method: string;
    }
  | {
      ok: false;
      site: string;
      reason: "invalid_url" | "blocked" | "http_error" | "network" | "no_price";
      message: string;
    };

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isPrivateHost(h: string): boolean {
  return (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
    h.includes(":") // IPv6 literals
  );
}

/** Parse "₹1,299.00", "1.299,00 €", "Rs. 4,000" into a number. */
export function parsePrice(raw: unknown): number | null {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  let s = String(raw).replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Whichever comes last is the decimal separator.
    s =
      lastComma > lastDot
        ? s.replace(/\./g, "").replace(",", ".")
        : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // "1,299" thousands vs "12,50" decimals
    s = /,\d{2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeCurrency(c: unknown, hint?: string): string {
  const s = String(c ?? "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(s)) return s;
  const h = hint ?? "";
  if (h.includes("₹") || /\bRs\.?/i.test(h)) return "INR";
  if (h.includes("€")) return "EUR";
  if (h.includes("£")) return "GBP";
  if (h.includes("$")) return "USD";
  return "INR";
}

function availabilityFrom(v: unknown): boolean | null {
  if (v == null) return null;
  const s = String(v).toLowerCase();
  if (/instock|limitedavailability|onlineonly|presale|preorder|backorder/.test(s))
    return true;
  if (/outofstock|soldout|discontinued/.test(s)) return false;
  return null;
}

type Candidate = {
  title?: string;
  price?: number;
  currency?: string;
  available?: boolean | null;
  image?: string;
};

function flattenJsonLd(node: unknown, out: Record<string, unknown>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => flattenJsonLd(n, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    out.push(o);
    if (o["@graph"]) flattenJsonLd(o["@graph"], out);
    if (o.mainEntity) flattenJsonLd(o.mainEntity, out);
  }
  return out;
}

function fromOffers(offers: unknown): Candidate {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  let best: Candidate = {};
  for (const raw of list) {
    const o = raw as Record<string, unknown>;
    const nested = o.offers ? fromOffers(o.offers) : null; // AggregateOffer
    const spec = o.priceSpecification as Record<string, unknown> | undefined;
    const price =
      parsePrice(o.price) ??
      parsePrice(o.lowPrice) ??
      parsePrice(spec?.price) ??
      nested?.price ??
      null;
    if (price == null) continue;
    const cand: Candidate = {
      price,
      currency: (o.priceCurrency ?? spec?.priceCurrency ?? nested?.currency) as
        | string
        | undefined,
      available: availabilityFrom(o.availability) ?? nested?.available ?? null,
    };
    // Prefer the cheapest in-stock offer.
    if (
      best.price == null ||
      (cand.available !== false && (best.available === false || price < best.price))
    )
      best = cand;
  }
  return best;
}

function extractJsonLd($: cheerio.CheerioAPI): Candidate | null {
  for (const el of $('script[type="application/ld+json"]').toArray()) {
    let data: unknown;
    try {
      data = JSON.parse($(el).contents().text().trim());
    } catch {
      continue;
    }
    for (const node of flattenJsonLd(data)) {
      const type = ([] as unknown[]).concat(node["@type"] ?? []).map(String);
      if (!type.some((t) => /Product|ProductGroup|IndividualProduct/i.test(t))) continue;
      let c = fromOffers(node.offers);
      if (c.price == null && Array.isArray(node.hasVariant)) {
        for (const v of node.hasVariant as Record<string, unknown>[]) {
          c = fromOffers(v.offers);
          if (c.price != null) break;
        }
      }
      if (c.price == null) continue;
      const img = Array.isArray(node.image) ? node.image[0] : node.image;
      return {
        ...c,
        title: typeof node.name === "string" ? node.name : undefined,
        image:
          typeof img === "string"
            ? img
            : ((img as Record<string, unknown> | undefined)?.url as string | undefined),
      };
    }
  }
  return null;
}

function extractMeta($: cheerio.CheerioAPI): Candidate | null {
  const m = (...names: string[]) => {
    for (const n of names) {
      const v =
        $(`meta[property="${n}"]`).attr("content") ??
        $(`meta[name="${n}"]`).attr("content") ??
        $(`meta[itemprop="${n}"]`).attr("content");
      if (v) return v;
    }
  };
  const price = parsePrice(
    m("product:price:amount", "og:price:amount", "twitter:data1", "price"),
  );
  if (price == null) return null;
  return {
    price,
    currency: m("product:price:currency", "og:price:currency", "priceCurrency"),
    available: availabilityFrom(m("product:availability", "og:availability", "availability")),
    title: m("og:title", "twitter:title"),
    image: m("og:image"),
  };
}

function extractMicrodata($: cheerio.CheerioAPI): Candidate | null {
  const el = $('[itemprop="price"]').first();
  if (!el.length) return null;
  const price = parsePrice(el.attr("content") ?? el.text());
  if (price == null) return null;
  const cur = $('[itemprop="priceCurrency"]').first();
  return {
    price,
    currency: cur.attr("content") ?? cur.text(),
    available: availabilityFrom($('[itemprop="availability"]').first().attr("href") ??
      $('[itemprop="availability"]').first().attr("content")),
  };
}

/** Site-specific selectors for the big Indian marketplaces. */
function extractSiteSpecific($: cheerio.CheerioAPI, site: string): Candidate | null {
  if (/(^|\.)amazon\./.test(site)) {
    const selectors = [
      "#corePrice_feature_div .a-price .a-offscreen",
      "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
      "#priceblock_ourprice",
      "#priceblock_dealprice",
      "#price_inside_buybox",
      ".a-price .a-offscreen",
    ];
    let txt = "";
    let price: number | null = null;
    for (const sel of selectors) {
      txt = $(sel).first().text();
      price = parsePrice(txt);
      if (price != null) break;
    }
    if (price == null) return null;
    const avail = $("#availability").text().toLowerCase();
    return {
      price,
      currency: normalizeCurrency(undefined, txt),
      available: /unavailable|out of stock/.test(avail)
        ? false
        : $("#add-to-cart-button").length || /in stock/.test(avail)
          ? true
          : null,
      title: $("#productTitle").text().trim() || undefined,
      image: $("#landingImage").attr("src") || undefined,
    };
  }
  return null;
}

function looksBlocked(status: number, html: string): boolean {
  if (status === 403 || status === 429 || status === 503 || status === 499) return true;
  const head = html.slice(0, 6000).toLowerCase();
  return (
    /captcha|robot check|are you a robot|access denied|unusual traffic|px-captcha|verify you are human|enable javascript and cookies/.test(
      head,
    ) && html.length < 60000
  );
}

type Fetched = { status: number; html: string };

async function plainFetch(url: URL): Promise<Fetched> {
  const res = await fetch(url.href, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-IN,en;q=0.9",
      "cache-control": "no-cache",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  return { status: res.status, html: await res.text() };
}

type Extracted =
  | { ok: true; value: Extract<ScrapeResult, { ok: true }> }
  | { ok: false; reason: "blocked" | "http_error" | "no_price"; message: string };

function extract(f: Fetched, url: URL, site: string, via: string): Extracted {
  if (looksBlocked(f.status, f.html)) {
    return { ok: false, reason: "blocked", message: `${site} blocked the request (HTTP ${f.status}).` };
  }
  if (f.status >= 400) {
    return { ok: false, reason: "http_error", message: `${site} returned HTTP ${f.status}.` };
  }
  const $ = cheerio.load(f.html);
  const attempts: [string, () => Candidate | null][] = [
    ["json-ld", () => extractJsonLd($)],
    ["site-specific", () => extractSiteSpecific($, site)],
    ["meta-tags", () => extractMeta($)],
    ["microdata", () => extractMicrodata($)],
  ];
  for (const [method, run] of attempts) {
    const c = run();
    if (!c || c.price == null) continue;
    const title =
      c.title?.trim() ||
      $('meta[property="og:title"]').attr("content")?.trim() ||
      $("title").first().text().trim() ||
      site;
    let image = c.image || $('meta[property="og:image"]').attr("content") || null;
    if (image) {
      try {
        image = new URL(image, url).href;
      } catch {
        image = null;
      }
    }
    return {
      ok: true,
      value: {
        ok: true,
        title: title.slice(0, 300),
        price: c.price,
        currency: normalizeCurrency(c.currency),
        available: c.available ?? null,
        imageUrl: image,
        site,
        method: `${via}${method}`,
      },
    };
  }
  return { ok: false, reason: "no_price", message: `Found no price in the page from ${site}.` };
}

/**
 * Reads the product's current price straight from the store's page.
 * Tier 1: plain HTTP fetch. Tier 2 (if blocked / no price / network error): headless browser.
 * The price is never user-supplied.
 */
export async function scrapeProduct(rawUrl: string): Promise<ScrapeResult> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
    if (!/^https?:$/.test(url.protocol)) throw new Error("scheme");
  } catch {
    return { ok: false, site: "", reason: "invalid_url", message: "That doesn't look like a valid link." };
  }
  const site = siteOf(url.href);
  if (isPrivateHost(url.hostname)) {
    return { ok: false, site, reason: "invalid_url", message: "Local and private addresses can't be tracked." };
  }

  // Tier 1
  let first: Extracted;
  try {
    first = extract(await plainFetch(url), url, site, "");
  } catch (e) {
    first = { ok: false, reason: "http_error", message: `Couldn't reach ${site}: ${(e as Error).message}` };
  }
  if (first.ok) return first.value;

  // Tier 2: real browser
  try {
    const { fetchRendered } = await import("./browser");
    const second = extract(await fetchRendered(url.href), url, site, "browser+");
    if (second.ok) return second.value;
    return {
      ok: false,
      site,
      reason: second.reason === "blocked" ? "blocked" : second.reason === "http_error" ? "http_error" : "no_price",
      message: `${second.message} (Tried a plain request and a headless browser.)`,
    };
  } catch (e) {
    return {
      ok: false,
      site,
      reason: first.reason,
      message: `${first.message} The headless browser also failed: ${(e as Error).message.split("\n")[0]}`,
    };
  }
}
