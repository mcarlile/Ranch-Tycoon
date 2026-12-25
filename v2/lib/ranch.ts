import { listingFromUrl } from "./landEmail";

export type Ranch = {
  id: string; listing_id: string | null; url: string | null; name: string | null; address: string | null; city: string | null; state: string | null;
  zip: string | null; county: string | null; apn: string | null; price: number | null; acres: number | null; lat: number | null; lng: number | null;
  image_url: string | null; status: string | null; notes: string | null; source: string; listing_as_of: string | null; created_at: string; updated_at: string;
};
export type Fact = { key: string; value: string; source: string; is_estimate: boolean; updated_at: string };
export type RanchDetail = { ranch: Ranch; facts: Fact[]; history: { at: string; note: string }[] };
export class InputError extends Error {}

const TEXT: Record<string, number> = { url: 1000, name: 200, address: 300, city: 100, state: 40, zip: 10, county: 100, apn: 100, image_url: 1000, status: 40, notes: 10_000 };
const NUMBER: Record<string, [number, number]> = { price: [0, 1e10], acres: [0, 1e7], lat: [-90, 90], lng: [-180, 180] };

/** Keep known fields and fail loudly on malformed ones. A Land.com link also fills in what it says about the property. */
export function cleanRanch(raw: Record<string, unknown>, adding: boolean): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const [k, max] of Object.entries(TEXT)) {
    if (raw[k] === undefined) continue;
    const v = raw[k] === null ? "" : String(raw[k]).trim();
    if (v.length > max) throw new InputError(`${k} is too long.`);
    if (v && (k === "url" || k === "image_url") && !(URL.canParse(v) && /^https?:$/.test(new URL(v).protocol))) throw new InputError("Links must start with http.");
    out[k] = v || null;
  }
  for (const [k, [min, max]] of Object.entries(NUMBER)) {
    if (raw[k] === undefined) continue;
    const s = raw[k] === null ? "" : String(raw[k]).replace(/[$,\s]/g, "");
    const n = Number(s);
    if (s && !(Number.isFinite(n) && n >= min && n <= max)) throw new InputError(`${k} must be a number from ${min} to ${max}.`);
    out[k] = s ? n : null;
  }
  const listing = typeof out.url === "string" ? listingFromUrl(out.url) : null;
  if (listing) {
    out.url = listing.url; out.listing_id = listing.listingId;
    if (adding) { out.acres ??= listing.acres; out.county ??= listing.county; out.state ??= listing.state; }
  }
  if (adding && !out.name && !out.address && !out.url && (out.lat == null || out.lng == null)) throw new InputError("Give a listing link, an address, a name or a map point.");
  return out;
}

export function cleanFacts(raw: unknown): Omit<Fact, "updated_at">[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > 50) throw new InputError("Send 1 to 50 facts.");
  return raw.map((f) => {
    const key = String(f?.key ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const value = String(f?.value ?? "").trim(), source = String(f?.source ?? "").trim();
    if (!/^[a-z][a-z0-9_]{0,59}$/.test(key)) throw new InputError("Each fact needs a short name made of letters, numbers and underscores.");
    if (!value || value.length > 50_000) throw new InputError(`${key} needs a value under 50,000 characters.`);
    if (!source || source.length > 500) throw new InputError(`${key} needs a source.`);
    if (typeof f.is_estimate !== "boolean") throw new InputError(`${key} must say whether it is an estimate.`);
    return { key, value, source, is_estimate: f.is_estimate };
  });
}

export const money = (n: number | null) => (n == null ? "Price unknown" : `$${n.toLocaleString("en-US")}`);
export const acresText = (n: number | null) => (n == null ? "Acreage unknown" : `${n.toLocaleString("en-US")} acres`);
export const titleOf = (r: Ranch) => r.name ?? r.address ?? ([r.city ?? (r.county && `${r.county} County`), r.state].filter(Boolean).join(", ") || r.url || "Unnamed ranch");
export const placeOf = (r: Ranch) => [r.city, r.county && `${r.county} County`, r.state].filter(Boolean).join(", ");
export const gone = (s: string | null) => /sold|off market/i.test(s ?? "");
