import { sb } from "./supabase";
import { formatINR } from "./utils";

// "Plots for Resale". Owner details live in separate admin-only tables, so
// nothing in this file (or any associate-facing screen) ever touches them.

export const BUCKET_PLANS = "resale-site-plans";
export const BUCKET_OWNER_DOCS = "resale-owner-docs";

export const RESALE_STATUS = {
  available: { label: "Available", cls: "bg-crimson text-white" },
  reserved: { label: "Reserved", cls: "bg-crimson/15 text-crimson-deep" },
  sold: { label: "Sold", cls: "bg-ink/10 text-ink/60" },
  unavailable: { label: "Unavailable", cls: "border border-crimson/30 bg-white/60 text-crimson" },
};

export const FACINGS = ["East", "West", "North", "South", "North-East", "North-West", "South-East", "South-West"];

// Budget is judged on total demand; area on Gaj.
export const BUDGETS = [
  { id: "any", label: "Any budget" },
  { id: "u10", label: "Under ₹10 L", max: 1000000 },
  { id: "10-20", label: "₹10 – 20 L", min: 1000000, max: 2000000 },
  { id: "20-30", label: "₹20 – 30 L", min: 2000000, max: 3000000 },
  { id: "30+", label: "₹30 L and above", min: 3000000 },
];
export const AREAS = [
  { id: "any", label: "Any area" },
  { id: "u100", label: "Under 100 Gaj", max: 100 },
  { id: "100-125", label: "100 – 125 Gaj", min: 100, max: 125 },
  { id: "125-150", label: "125 – 150 Gaj", min: 125, max: 150 },
  { id: "150+", label: "150 Gaj and above", min: 150 },
];

export function inRange(value, range) {
  if (!range || range.id === "any") return true;
  const v = Number(value) || 0;
  if (range.min != null && v < range.min) return false;
  if (range.max != null && v >= range.max) return false;
  return true;
}

export function formatGaj(n) {
  return `${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Gaj`;
}

// ---------- Units: Gaj is the house unit; anything typed in metres or feet is converted ----------
const SQM_TO_GAJ = 1.19599; // 1 sq m = 1.19599 sq yd (Gaj)
const FT_PER_M = 3.28084;
export const AREA_UNITS = [
  { id: "gaj", label: "Gaj" },
  { id: "sq_ft", label: "Sq ft" },
  { id: "sq_m", label: "Sq m" },
];
export const DIM_UNITS = [
  { id: "ft", label: "Feet", short: "ft", perFoot: 1 },
  { id: "m", label: "Metres", short: "m", perFoot: 1 / FT_PER_M },
];
export const round2 = (n) => Math.round(n * 100) / 100;
export function areaToGaj(value, unit) {
  const v = Number(value);
  if (!(v > 0)) return null;
  if (unit === "sq_ft") return v / 9;
  if (unit === "sq_m") return v * SQM_TO_GAJ;
  return v;
}
// "20 x 45", "20 × 45 ft", "6 x 13.7 m": returns { l, w, unit } or null when it isn't a plain size.
const UNIT_WORDS = { ft: "ft", feet: "ft", foot: "ft", "'": "ft", m: "m", mtr: "m", mtrs: "m", meter: "m", meters: "m", metre: "m", metres: "m" };
export function parseDims(text, defaultUnit = "ft") {
  const m = String(text || "").trim().match(/^(\d+(?:\.\d+)?)\s*(?:x|×|\*|by)\s*(\d+(?:\.\d+)?)\s*([a-z']*)\.?$/i);
  if (!m) return null;
  const word = m[3].toLowerCase();
  if (word && !UNIT_WORDS[word]) return null;
  const l = Number(m[1]), w = Number(m[2]);
  if (!(l > 0) || !(w > 0)) return null;
  return { l, w, unit: word ? UNIT_WORDS[word] : defaultUnit, explicit: !!word };
}
const feetOf = (n, unit) => (unit === "m" ? n * FT_PER_M : n);
export const dimsAreaGaj = (d) => (feetOf(d.l, d.unit) * feetOf(d.w, d.unit)) / 9;
const trim1 = (n) => String(Math.round(n * 10) / 10);
// Plot sizes are kept in feet, the way they are quoted in Jaipur.
export const dimsInFeetText = (d) => `${trim1(feetOf(d.l, d.unit))} × ${trim1(feetOf(d.w, d.unit))} ft`;

// The picture used as a listing's thumbnail: the small preview if there is one, else an image plan itself.
export const thumbPathOf = (p) => p.site_plan_thumb_path || (isImagePath(p.site_plan_path) ? p.site_plan_path : null);

export const isImagePath = (p) => /\.(png|jpe?g|webp)$/i.test(p || "");
export const fileExt = (name) => (String(name || "").split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");

// What an associate shares with a customer — property facts only, never owner details.
export function shareText(p, opts = {}) {
  const { link, contactName, contactPhone } = opts;
  return [
    "PinkCity Real Estate",
    `${p.scheme} — Plot ${p.plot_number}`,
    p.location,
    "",
    `Area: ${formatGaj(p.area_gaj)}`,
    p.facing ? `Facing: ${p.facing}` : null,
    p.dimensions ? `Plot size: ${p.dimensions}` : null,
    `Rate: ${formatINR(p.rate_per_gaj)} per Gaj`,
    `Total demand: ${formatINR(p.total_demand)}`,
    p.registration_amount != null ? `Registration: ${formatINR(p.registration_amount)}` : null,
    `Status: ${RESALE_STATUS[p.status]?.label || p.status}`,
    link ? "" : null,
    link ? `View details & site plan: ${link}` : null,
    contactName ? `Contact: ${contactName}${contactPhone ? ` · ${contactPhone}` : ""}` : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

// Native share sheet where the phone has one, otherwise copy to the clipboard.
export async function shareOrCopy(text, title) {
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

export async function signedUrl(bucket, path, seconds = 3600, downloadName) {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, seconds, downloadName ? { download: downloadName } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export async function signedUrls(bucket, paths, seconds = 3600) {
  if (!paths.length) return {};
  const { data } = await sb.storage.from(bucket).createSignedUrls(paths, seconds);
  const out = {};
  for (const row of data || []) if (row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

export function friendlyError(e) {
  if (e && e.code === "23505") return "A plot with this scheme and plot number already exists.";
  return (e && e.message) || "Something went wrong. Please try again.";
}

// ---------- Freshness ----------
// A plot nobody has re-confirmed for this long gets flagged, so old listings don't mislead clients.
export const STALE_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export function daysSinceConfirmed(p, now = Date.now()) {
  const t = new Date(p.last_confirmed_at || p.updated_at || p.created_at).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((now - t) / DAY));
}
export function confirmLabel(p, now) {
  const d = daysSinceConfirmed(p, now);
  if (d === 0) return "Confirmed today";
  if (d === 1) return "Confirmed yesterday";
  return `Confirmed ${d} days ago`;
}
// Only plots that can still be sold are worth flagging.
export function isStale(p, now) {
  return !p.archived && (p.status === "available" || p.status === "reserved") && daysSinceConfirmed(p, now) >= STALE_DAYS;
}

// ---------- Sorting ----------
export const SORTS = [
  { id: "newest", label: "Newest first" },
  { id: "price_low", label: "Price: low to high" },
  { id: "price_high", label: "Price: high to low" },
  { id: "size_big", label: "Size: biggest first" },
  { id: "stale_first", label: "Needs confirming first" },
];
export function sortPlots(list, sort) {
  const by = {
    newest: (a, b) => String(b.created_at).localeCompare(String(a.created_at)),
    price_low: (a, b) => (Number(a.total_demand) || 0) - (Number(b.total_demand) || 0),
    price_high: (a, b) => (Number(b.total_demand) || 0) - (Number(a.total_demand) || 0),
    size_big: (a, b) => (Number(b.area_gaj) || 0) - (Number(a.area_gaj) || 0),
    stale_first: (a, b) => String(a.last_confirmed_at || "").localeCompare(String(b.last_confirmed_at || "")),
  }[sort] || (() => 0);
  return list.slice().sort(by);
}

export function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// ---------- Public links ----------
export const COMPANY_NAME = "PinkCity Real Estate";
export const COMPANY_PHONE = "+919358830405";
export const COMPANY_PHONE_SHOWN = "+91 93588 30405";

// Public plots live on the main website: pinkcityproperties.com/resale/KD-96?a=<associate share code>.
// The code tells the page whose name and number to show. (The CRM's own /p pages still work for
// links that were already shared.)
export const PUBLIC_SITE = "https://pinkcityproperties.com";
export function publicPlotUrl(code, ref, origin = PUBLIC_SITE) {
  if (!code) return "";
  return `${origin}/resale/${encodeURIComponent(code)}${ref ? `?a=${encodeURIComponent(ref)}` : ""}`;
}
export function publicCatalogueUrl(ref, origin = PUBLIC_SITE) {
  return `${origin}/resale${ref ? `?a=${encodeURIComponent(ref)}` : ""}`;
}
export function waLink(phone, text) {
  const digits = String(phone || "").replace(/\D/g, "");
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text || "")}`;
}
