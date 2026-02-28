interface LocationInfo {
  nearestTown: string;
  county: string;
  state: string;
  country: string;
  postcode?: string;
  displayName: string;
}

function extractTown(addr: any): string | null {
  return addr.city || addr.town || addr.village || addr.hamlet || addr.suburb || addr.municipality || addr.locality || addr.place || null;
}

async function nominatimReverse(lat: number, lng: number, zoom: number): Promise<any | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=${zoom}&addressdetails=1`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "RanchTycoon/1.0" },
    });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.address ? data : null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function findNearestPlace(lat: number, lng: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const query = `[out:json][timeout:8];(node["place"~"city|town|village"](around:50000,${lat},${lng}););out body 1;`;
    const resp = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "RanchTycoon/1.0",
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    const data = await resp.json();
    const el = data?.elements?.[0];
    if (el?.tags?.name) return el.tags.name;
    return null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<LocationInfo | null> {
  const data14 = await nominatimReverse(lat, lng, 14);
  const data10 = await nominatimReverse(lat, lng, 10);

  const addr14 = data14?.address || {};
  const addr10 = data10?.address || {};

  let nearestTown = extractTown(addr14) || extractTown(addr10) || null;

  if (!nearestTown) {
    console.log("[Geo] No town from Nominatim, trying Overpass nearby search...");
    nearestTown = await findNearestPlace(lat, lng);
  }

  const county = addr14.county || addr10.county || addr14.city_district || "Unknown";
  const state = addr14.state || addr10.state || "Unknown";
  const country = addr14.country || addr10.country || "Unknown";
  const postcode = addr14.postcode || addr10.postcode || undefined;
  const displayName = data14?.display_name || data10?.display_name || "";

  console.log(`[Geo] Reverse: town=${nearestTown}, county=${county}, state=${state}`);

  return {
    nearestTown: nearestTown || "Unknown",
    county,
    state,
    country,
    postcode,
    displayName,
  };
}
