interface ListingData {
  apn: string;
  acres: number;
  askingPrice: number;
  county: string;
  state: string;
  lat: number;
  lng: number;
  description: string;
  name: string;
  address: string;
}

const ALLOWED_DOMAINS = [
  'land.com', 'www.land.com',
  'zillow.com', 'www.zillow.com',
  'redfin.com', 'www.redfin.com',
  'realtor.com', 'www.realtor.com',
  'landwatch.com', 'www.landwatch.com',
  'landandfarm.com', 'www.landandfarm.com',
  'landflip.com', 'www.landflip.com',
  'landsofamerica.com', 'www.landsofamerica.com',
  'crexi.com', 'www.crexi.com',
  'loopnet.com', 'www.loopnet.com',
  'unitedcountry.com', 'www.unitedcountry.com',
];

export function validateListingUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error("URL must use http or https");
  }

  const hostname = parsed.hostname.toLowerCase();
  const isAllowed = ALLOWED_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d));
  if (!isAllowed) {
    throw new Error(`Domain not supported. Supported sites: Land.com, Zillow, Redfin, Realtor, LandWatch, LandAndFarm, LandFlip, Crexi, LoopNet, United Country`);
  }

  if (url.length > 2000) {
    throw new Error("URL is too long");
  }

  return url;
}

function validateExtractedData(data: ListingData): ListingData {
  if (data.lat !== 0 && (data.lat < -90 || data.lat > 90)) {
    data.lat = 0;
  }
  if (data.lng !== 0 && (data.lng < -180 || data.lng > 180)) {
    data.lng = 0;
  }
  if (data.acres < 0) data.acres = 0;
  if (data.askingPrice < 0) data.askingPrice = 0;
  return data;
}

export async function extractListingData(url: string): Promise<ListingData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const validatedUrl = validateListingUrl(url);

  const prompt = `Search for the land listing at this URL: ${validatedUrl}

Extract the following details about this property. If some info is not directly on the listing page, use your Search tool to find the APN and verify the location coordinates. For latitude and longitude, search for the property address or parcel location to get precise GPS coordinates - these are critical and must not be left as 0.

Return your answer as a single JSON object with exactly these fields (no markdown, no explanation, ONLY the JSON object):
- apn: the Assessor Parcel Number (string, empty string if not found)
- acres: acreage as a number
- askingPrice: asking price as integer (no commas or dollar sign)
- county: county name without "County" suffix (string)
- state: two-letter state code (string)
- lat: latitude of the property center (number, be as precise as possible)
- lng: longitude of the property center (number, be as precise as possible)
- description: a brief 1-2 sentence description of the property (string)
- name: a short descriptive name for the property, like "Sierra Pines Retreat" (string)
- address: the full street/location address as it would appear on Google Maps (string, e.g. "1234 County Road 42, Soda Springs, CA 95728"). If no street address, use the nearest landmark or road with city/state/zip.`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
      }),
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Gemini API error: ${(err as any).error?.message || response.statusText}`);
  }

  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const textPart = parts.find((p: any) => p.text);

  if (!textPart?.text) {
    throw new Error("No response from Gemini");
  }

  let jsonStr = textPart.text.trim();
  const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    jsonStr = jsonMatch[1];
  }

  try {
    const parsed = JSON.parse(jsonStr);

    const result: ListingData = {
      apn: String(parsed.apn || ""),
      acres: Math.round(Number(parsed.acres)) || 0,
      askingPrice: Number(parsed.askingPrice) || 0,
      county: String(parsed.county || ""),
      state: String(parsed.state || ""),
      lat: Number(parsed.lat) || 0,
      lng: Number(parsed.lng) || 0,
      description: String(parsed.description || ""),
      name: String(parsed.name || "New Ranch"),
      address: String(parsed.address || ""),
    };

    return validateExtractedData(result);
  } catch {
    throw new Error("Failed to parse listing data from search results. Try a different listing URL.");
  }
}
