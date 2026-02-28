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

async function findNearestTown2k(lat: number, lng: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const query = `[out:json][timeout:12];
(
  node["place"="city"]["population"](around:80000,${lat},${lng});
  node["place"="town"]["population"](around:80000,${lat},${lng});
  node["place"="village"]["population"](around:80000,${lat},${lng});
);
out body;`;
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
    const elements = data?.elements || [];

    const candidates = elements
      .filter((el: any) => {
        const pop = parseInt(el.tags?.population || "0", 10);
        return el.tags?.name && pop >= 2000;
      })
      .map((el: any) => {
        const dist = haversine(lat, lng, el.lat, el.lon);
        return { name: el.tags.name, population: parseInt(el.tags.population, 10), dist };
      })
      .sort((a: any, b: any) => a.dist - b.dist);

    if (candidates.length > 0) {
      const best = candidates[0];
      console.log(`[Geo] Nearest town (2k+): ${best.name} (pop ${best.population}, ${best.dist.toFixed(1)} mi)`);
      return best.name;
    }

    return null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3959;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function reverseGeocode(lat: number, lng: number): Promise<LocationInfo | null> {
  const data14 = await nominatimReverse(lat, lng, 14);
  const data10 = await nominatimReverse(lat, lng, 10);

  const addr14 = data14?.address || {};
  const addr10 = data10?.address || {};

  const county = addr14.county || addr10.county || addr14.city_district || "Unknown";
  const state = addr14.state || addr10.state || "Unknown";
  const country = addr14.country || addr10.country || "Unknown";
  const postcode = addr14.postcode || addr10.postcode || undefined;
  const displayName = data14?.display_name || data10?.display_name || "";

  console.log("[Geo] Searching for nearest town with 2k+ population...");
  let nearestTown = await findNearestTown2k(lat, lng);

  if (!nearestTown) {
    const nominatimTown = extractTown(addr14) || extractTown(addr10) || null;
    if (nominatimTown) {
      console.log(`[Geo] No 2k+ town found, using Nominatim locality: ${nominatimTown}`);
      nearestTown = nominatimTown;
    }
  }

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
