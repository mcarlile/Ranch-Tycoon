import { GoogleGenAI } from "@google/genai";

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
  imageUrls: string[];
  listingStatus: string;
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

function extractJsonFromText(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenced) {
    return JSON.parse(fenced[1]);
  }

  const braceStart = text.indexOf('{');
  const braceEnd = text.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    return JSON.parse(text.substring(braceStart, braceEnd + 1));
  }

  throw new Error("No JSON found in response");
}

export async function extractListingData(url: string): Promise<ListingData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const validatedUrl = validateListingUrl(url);

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `Perform a deep search of this land/property listing: ${validatedUrl}

CRITICAL REQUIREMENTS:
1. PRICE: Locate the 'Asking Price' or 'List Price'. This is the MOST IMPORTANT field.
   - Search the listing URL directly first.
   - If price is not visible, search for the property address or APN on Zillow, Redfin, Realtor, or county assessor to find the asking price.
   - If price is listed as "Price on Request" or "Contact for Price", set askingPrice to 0.
   - The price must be a whole number in USD (no dollar signs, no commas).
2. IMAGES: Extract up to 5 direct URLs for property photos from the listing.
   - These must be actual image URLs (http/https links to .jpg, .jpeg, .png, or .webp files).
   - Look in the listing's photo gallery or carousel source.
3. LOCATION: Find precise GPS coordinates (latitude/longitude) for the property center.
   - Search for the property address or APN to verify coordinates.
   - These must NOT be 0.
4. TECHNICALS: Find the APN (Assessor Parcel Number) from the listing or county records.
5. ADDRESS: The full street/location address as it would appear on Google Maps.
   If no street address exists, use the nearest road or landmark with city/state/zip.

You MUST respond with ONLY a JSON object (no markdown, no explanation, no extra text) with exactly these fields:
{
  "apn": "string - assessor parcel number",
  "acres": number,
  "askingPrice": number,
  "county": "string",
  "state": "string - two letter code",
  "lat": number,
  "lng": number,
  "description": "string - 1-2 sentence property description",
  "name": "string - a short property name",
  "address": "string - full address",
  "imageUrls": ["string array of up to 5 photo URLs"],
  "listingStatus": "string - Active, Pending, Sold, or Unknown"
}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || "";
    console.log("[ListingExtractor] Raw response length:", text.length);

    if (!text) {
      throw new Error("No response from Gemini");
    }

    const parsed = extractJsonFromText(text);

    const rawImages: string[] = Array.isArray(parsed.imageUrls) ? parsed.imageUrls : [];
    const imageUrls = rawImages
      .map((u: any) => String(u).trim())
      .filter((u: string) => u.startsWith('http'))
      .slice(0, 5);

    const result: ListingData = {
      apn: String(parsed.apn || ""),
      acres: Math.round(Number(parsed.acres)) || 0,
      askingPrice: Number(parsed.askingPrice) || 0,
      county: String(parsed.county || ""),
      state: String(parsed.state || ""),
      lat: Number(parsed.lat || parsed.latitude) || 0,
      lng: Number(parsed.lng || parsed.longitude) || 0,
      description: String(parsed.description || ""),
      name: String(parsed.name || "New Ranch"),
      address: String(parsed.address || ""),
      imageUrls,
      listingStatus: String(parsed.listingStatus || "Unknown"),
    };

    console.log("[ListingExtractor] Extracted:", JSON.stringify({
      name: result.name,
      price: result.askingPrice,
      acres: result.acres,
      lat: result.lat,
      lng: result.lng,
      images: result.imageUrls.length,
    }));

    return validateExtractedData(result);
  } catch (err: any) {
    console.error("[ListingExtractor] Error:", err.message || err);
    if (err.message?.includes("JSON") || err.message?.includes("parse")) {
      throw new Error("Failed to parse listing data from search results. Try a different listing URL.");
    }
    throw new Error(err.message || "Failed to extract listing data");
  }
}
