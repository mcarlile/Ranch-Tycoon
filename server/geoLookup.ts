interface LocationInfo {
  nearestTown: string;
  county: string;
  state: string;
  country: string;
  postcode?: string;
  displayName: string;
}

export async function reverseGeocode(lat: number, lng: number): Promise<LocationInfo | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=12&addressdetails=1`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "RanchTycoon/1.0" },
    });
    clearTimeout(timeout);

    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data.address) return null;

    const addr = data.address;
    return {
      nearestTown: addr.city || addr.town || addr.village || addr.hamlet || addr.suburb || addr.municipality || "Unknown",
      county: addr.county || addr.city_district || addr.city || "Unknown",
      state: addr.state || "Unknown",
      country: addr.country || "Unknown",
      postcode: addr.postcode || undefined,
      displayName: data.display_name || "",
    };
  } catch {
    clearTimeout(timeout);
    return null;
  }
}
