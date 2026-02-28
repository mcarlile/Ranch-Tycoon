import axios from "axios";
import { GoogleGenAI } from "@google/genai";

interface ElevationResult {
  elevationFt: number;
  elevationM: number;
  source: string;
}

async function fetchElevationFromOpenMeteo(lat: number, lng: number): Promise<ElevationResult | null> {
  try {
    const resp = await axios.get("https://api.open-meteo.com/v1/elevation", {
      params: { latitude: lat, longitude: lng },
      timeout: 8000,
    });
    const elev = resp.data?.elevation?.[0];
    if (typeof elev === "number" && !isNaN(elev)) {
      return {
        elevationM: Math.round(elev),
        elevationFt: Math.round(elev * 3.28084),
        source: "Open-Meteo",
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchElevationFromOpenTopoData(lat: number, lng: number): Promise<ElevationResult | null> {
  try {
    const resp = await axios.get(`https://api.opentopodata.org/v1/ned10m?locations=${lat},${lng}`, {
      timeout: 8000,
    });
    const elev = resp.data?.results?.[0]?.elevation;
    if (typeof elev === "number" && !isNaN(elev)) {
      return {
        elevationM: Math.round(elev),
        elevationFt: Math.round(elev * 3.28084),
        source: "USGS NED 10m",
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchElevationFromGemini(lat: number, lng: number): Promise<ElevationResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `What is the elevation at coordinates ${lat}, ${lng}? Search for the exact elevation at this GPS location.

Return ONLY a JSON object: {"elevationFt": number, "elevationM": number}
No markdown, no explanation.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || "";
    const braceStart = text.indexOf("{");
    const braceEnd = text.lastIndexOf("}");
    if (braceStart !== -1 && braceEnd > braceStart) {
      const parsed = JSON.parse(text.substring(braceStart, braceEnd + 1));
      const ft = Number(parsed.elevationFt);
      const m = Number(parsed.elevationM);
      if (ft > 0 || m > 0) {
        return {
          elevationFt: ft || Math.round(m * 3.28084),
          elevationM: m || Math.round(ft / 3.28084),
          source: "Gemini",
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function lookupElevation(lat: number, lng: number): Promise<ElevationResult> {
  const openMeteo = await fetchElevationFromOpenMeteo(lat, lng);
  if (openMeteo) {
    console.log(`[Elevation] ${openMeteo.elevationFt} ft from Open-Meteo`);
    return openMeteo;
  }

  const openTopo = await fetchElevationFromOpenTopoData(lat, lng);
  if (openTopo) {
    console.log(`[Elevation] ${openTopo.elevationFt} ft from OpenTopoData`);
    return openTopo;
  }

  const gemini = await fetchElevationFromGemini(lat, lng);
  if (gemini) {
    console.log(`[Elevation] ${gemini.elevationFt} ft from Gemini`);
    return gemini;
  }

  return { elevationFt: 0, elevationM: 0, source: "unknown" };
}
