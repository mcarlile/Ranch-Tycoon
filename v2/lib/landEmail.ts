// Turns Land.com notification emails into structured listing events.
// Pure functions: no network calls, and tracking links are decoded, never opened.

export type LandEmail = { id: string; from: string; subject: string; date: string; html: string };

export type ListingEvent = {
  emailId: string;
  date: string;
  kind: "saved" | "update";
  listingId: string | null; // Land.com's own id: stable across every email about a property
  url: string | null;
  address: string | null; // as written; rural listings often have no house number
  city: string | null;
  state: string | null;
  zip: string | null;
  county: string | null;
  price: number | null;
  acres: number | null;
  imageUrl: string | null;
  changes: string[];
};

export type Ranch = Omit<ListingEvent, "emailId" | "date" | "kind" | "changes"> & {
  status: string | null; // null = Land.com has never emailed a status; do not assume available
  savedAt: string | null;
  lastEmailAt: string;
  addressQuality: "street" | "vague"; // vague = do not trust a geocoder with it
  apn: string | null; // only when the listing's address contains one
  history: { date: string; note: string }[];
};

const SENDER = /@(?:[\w-]+\.)*land\.com$/i;
const PRICE_ACRES = /\$\s*([\d,]+)\s*(?:-|•|\u2013)\s*([\d,.]+)\s*acres?/i;
const PLACE = /^(.*?),?\s*([^,]+),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/;
const CHANGE = /^(Status changed|Price (?:reduced|increased|changed)|New media|New |Updated )/i;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", bull: "•", ndash: "\u2013" };
function decodeEntities(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? whole;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const num = (s: string) => { const n = Number(s.replace(/,/g, "")); return Number.isFinite(n) ? n : null; };
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** Recover the destination from a Mandrill click-tracking link. */
export function unwrapLink(href: string): string | null {
  try {
    const u = new URL(href);
    if (u.hostname === "www.land.com" || u.hostname === "land.com") return u.href;
    if (u.hostname !== "mandrillapp.com" && u.hostname !== "clicks.landsofamerica.com") return null;
    const outer = JSON.parse(Buffer.from(u.searchParams.get("p") ?? "", "base64url").toString("utf8"));
    const target = new URL(JSON.parse(outer.p).url);
    return /^(www\.)?land\.com$/.test(target.hostname) ? target.href : null;
  } catch {
    return null;
  }
}

type Token = { type: "text" | "img"; value: string } | { type: "link"; id: string; url: string };

function tokenize(html: string): Token[] {
  const out: Token[] = [];
  const clean = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(style|script|title)\b[\s\S]*?<\/\1>/gi, "");
  for (const m of clean.matchAll(/<([^>]+)>|([^<]+)/g)) {
    if (m[2] !== undefined) {
      const text = decodeEntities(m[2]).replace(/\s+/g, " ").trim();
      if (text) out.push({ type: "text", value: text });
      continue;
    }
    const attr = (name: string) => {
      const a = m[1].match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
      return a ? decodeEntities(a[2] ?? a[3] ?? "") : "";
    };
    if (/^a\s/i.test(m[1])) {
      const url = unwrapLink(attr("href"));
      const id = url && new URL(url).pathname.match(/^\/property\/[^/]+\/(\d+)\/?$/);
      if (url && id) out.push({ type: "link", id: id[1], url });
    } else if (/^img\s/i.test(m[1])) {
      const src = attr("src");
      if (src.startsWith("https://assets.land.com/")) out.push({ type: "img", value: src });
    }
  }
  return out;
}

export function parseLandEmail(email: LandEmail): ListingEvent[] {
  if (!SENDER.test(email.from.replace(/^.*<|>.*$/g, "").trim())) return [];
  const kind = /property saved/i.test(email.subject) ? "saved" : /favorite property alert/i.test(email.subject) ? "update" : null;
  if (!kind) return [];

  const events: ListingEvent[] = [];
  let cur: ListingEvent | null = null;
  let link: { id: string; url: string } | null = null;
  let img: string | null = null;
  let county: string | null = null;

  for (const t of tokenize(email.html)) {
    if (t.type === "link") { if (t.id !== link?.id) img = null; link = t; continue; }
    if (t.type === "img") { img ??= t.value; continue; }

    const pa = t.value.match(PRICE_ACRES);
    if (pa) {
      const slug = link?.url.match(/\/property\/([\d.]+)-acres?-in-/); // saved emails round acreage; the slug does not
      const inCounty = link?.url.match(/-in-(.+)-county-[a-z-]+\/\d+/);
      cur = {
        emailId: email.id, date: email.date, kind,
        listingId: link?.id ?? null,
        url: link ? link.url.split("?")[0] : null,
        address: null, city: null, state: null, zip: null,
        county: inCounty ? titleCase(inCounty[1].replace(/-/g, " ")) : null,
        price: num(pa[1]), acres: slug ? num(slug[1]) : num(pa[2]),
        imageUrl: img, changes: [],
      };
      events.push(cur);
      continue;
    }
    if (!cur) continue;
    const place = cur.zip ? null : t.value.match(PLACE);
    if (place) {
      cur.address = place[1].replace(/^[,\s]+|[,\s]+$/g, "") || null;
      cur.city = place[2].trim(); cur.state = place[3]; cur.zip = place[4];
    } else if (CHANGE.test(t.value)) {
      cur.changes.push(t.value);
    } else {
      county ??= t.value.match(/search for land in (.+?) County/i)?.[1] ?? null;
    }
  }
  // The "Continue your search" footer describes the single property in a saved email.
  if (kind === "saved" && events.length === 1) events[0].county = county ?? events[0].county;
  return events;
}

const APN = /\b\d{2,4}(?:-\d{2,4}){2,}\b/;
export function addressQuality(address: string | null): "street" | "vague" {
  if (!address || APN.test(address)) return "vague";
  return /^\d+\s+(?!ac\b|acres?\b)[A-Za-z]/i.test(address) ? "street" : "vague";
}

/** Fold events (any order, duplicates fine) into one record per property. */
export function mergeEvents(events: ListingEvent[]): Ranch[] {
  const ranches = new Map<string, Ranch>();
  const seen = new Set<string>();
  const placeKey = (e: ListingEvent) => [e.address, e.city, e.state, e.zip].join("|").toLowerCase();
  const byPlace = new Map<string, string>();
  for (const e of events) if (e.listingId && e.address) byPlace.set(placeKey(e), e.listingId);

  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const key = e.listingId ?? byPlace.get(placeKey(e)) ?? placeKey(e);
    if (seen.has(`${e.emailId}:${key}`)) continue;
    seen.add(`${e.emailId}:${key}`);

    const { emailId: _i, date, kind, changes, ...facts } = e;
    let r = ranches.get(key);
    if (!r) ranches.set(key, (r = { ...facts, status: null, savedAt: null, lastEmailAt: date, addressQuality: "vague", apn: null, history: [] }));
    const oldPrice = r.price;
    const oldUrl = r.url;
    for (const [k, v] of Object.entries(facts)) if (v !== null) (r as any)[k] = v;
    if (oldUrl && !/\/property\/1\//.test(oldUrl)) r.url = oldUrl; // keep the descriptive link
    if (kind === "saved") { r.savedAt ??= date; r.history.push({ date, note: `Saved at $${e.price?.toLocaleString("en-US")}` }); }
    for (const c of changes) {
      r.history.push({ date, note: c });
      r.status = c.match(/^Status changed from .+ to (.+)$/i)?.[1] ?? r.status;
    }
    if (kind === "update" && oldPrice !== null && e.price !== null && oldPrice !== e.price && !changes.some((c) => /^price/i.test(c)))
      r.history.push({ date, note: `Price seen moving from $${oldPrice.toLocaleString("en-US")} to $${e.price.toLocaleString("en-US")}` });
    r.lastEmailAt = date;
    r.addressQuality = addressQuality(r.address);
    r.apn = r.address?.match(APN)?.[0] ?? null;
  }
  return [...ranches.values()];
}

const STATES: Record<string, string> = { "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO", "connecticut": "CT", "delaware": "DE", "florida": "FL", "georgia": "GA", "hawaii": "HI", "idaho": "ID", "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", "kentucky": "KY", "louisiana": "LA", "maine": "ME", "maryland": "MD", "massachusetts": "MA", "michigan": "MI", "minnesota": "MN", "mississippi": "MS", "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV", "new-hampshire": "NH", "new-jersey": "NJ", "new-mexico": "NM", "new-york": "NY", "north-carolina": "NC", "north-dakota": "ND", "ohio": "OH", "oklahoma": "OK", "oregon": "OR", "pennsylvania": "PA", "rhode-island": "RI", "south-carolina": "SC", "south-dakota": "SD", "tennessee": "TN", "texas": "TX", "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA", "west-virginia": "WV", "wisconsin": "WI", "wyoming": "WY" };

/** What a Land.com link itself says about a property. The page is not opened. */
export function listingFromUrl(link: string): { listingId: string; url: string; acres: number | null; county: string | null; state: string | null } | null {
  if (!URL.canParse(link)) return null;
  const u = new URL(link);
  const m = /^(www\.)?land\.com$/.test(u.hostname) && u.pathname.match(/^\/property\/([^/]+)\/(\d+)\/?$/);
  if (!m) return null;
  const c = m[1].match(/^([\d.]+)-acres?-in-(.+)-county-([a-z-]+)$/);
  return { listingId: m[2], url: `https://www.land.com${u.pathname}`, acres: c ? num(c[1]) : null, county: c ? titleCase(c[2].replace(/-/g, " ")) : null, state: c ? STATES[c[3]] ?? null : null };
}
