import { GoogleGenAI, Type } from "@google/genai";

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

export async function extractListingData(url: string): Promise<ListingData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const validatedUrl = validateListingUrl(url);

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `
    Perform a deep search of this listing: ${validatedUrl}
    
    CRITICAL REQUIREMENTS:
    1. PRICE: Locate the 'Asking Price' or 'List Price'. If the main listing doesn't show it, search for the address on other platforms to confirm. The price must be a whole number in USD with no dollar signs or commas. If price is 'Price on Request', set askingPrice to 0.
    2. IMAGES: Extract a list of up to 5 direct URLs for the property photos. These must be the actual .jpg, .jpeg, .png, or .webp image links from the listing gallery.
    3. TECHNICALS: Find the APN and acreage from the listing or county assessor records.
    4. LOCATION: Find precise GPS latitude and longitude for the property center. Search for the address or APN to verify. These must NOT be 0.
    5. ADDRESS: The full street/location address as it would appear on Google Maps. If no street address, use nearest road or landmark with city/state/zip.
    
    Return the data in the specified JSON format.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            apn: { type: Type.STRING },
            acres: { type: Type.NUMBER },
            askingPrice: { type: Type.NUMBER },
            county: { type: Type.STRING },
            state: { type: Type.STRING },
            lat: { type: Type.NUMBER },
            lng: { type: Type.NUMBER },
            description: { type: Type.STRING },
            name: { type: Type.STRING },
            address: { type: Type.STRING },
            imageUrls: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            listingStatus: { type: Type.STRING },
          },
          required: ["apn", "askingPrice", "imageUrls", "lat", "lng", "name", "acres"],
        },
        tools: [{ googleSearch: {} }],
      },
    });

    const parsed = JSON.parse(response.text || "{}");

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
      lat: Number(parsed.lat) || 0,
      lng: Number(parsed.lng) || 0,
      description: String(parsed.description || ""),
      name: String(parsed.name || "New Ranch"),
      address: String(parsed.address || ""),
      imageUrls,
      listingStatus: String(parsed.listingStatus || "Unknown"),
    };

    return validateExtractedData(result);
  } catch (err: any) {
    console.error("[ListingExtractor] Error:", err.message || err);
    if (err.message?.includes("JSON") || err.message?.includes("parse")) {
      throw new Error("Failed to parse listing data from search results. Try a different listing URL.");
    }
    throw new Error(err.message || "Failed to extract listing data");
  }
}
