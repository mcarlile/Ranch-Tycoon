import axios from "axios";
import * as turf from "@turf/turf";
import { GoogleGenAI } from "@google/genai";

interface ElevationResult {
  elevationFt: number;
  elevationM: number;
  source: string;
}

interface ElevationStats {
  high: number;
  low: number;
  relief: number;
  mean: number;
  samples: number;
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

async function queryUSGSElevation(lat: number, lng: number): Promise<number | null> {
  try {
    const resp = await axios.get(`https://epqs.nationalmap.gov/v1/json`, {
      params: { x: lng, y: lat, units: "Feet", output: "json" },
      timeout: 10000,
    });
    const val = parseFloat(resp.data?.value);
    if (!isNaN(val) && val > -1000) return val;
    return null;
  } catch {
    return null;
  }
}

async function batchQueryElevations(points: number[][], concurrency: number = 5): Promise<number[]> {
  const results: number[] = [];
  for (let i = 0; i < points.length; i += concurrency) {
    const batch = points.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(([lng, lat]) => queryUSGSElevation(lat, lng))
    );
    for (const r of batchResults) {
      if (r !== null) results.push(r);
    }
  }
  return results;
}

export async function getElevationStats(boundaries: number[][]): Promise<ElevationStats | null> {
  if (!boundaries || boundaries.length < 3) return null;

  try {
    const coords = boundaries.map(([lat, lng]) => [lng, lat]);
    if (
      coords[0][0] !== coords[coords.length - 1][0] ||
      coords[0][1] !== coords[coords.length - 1][1]
    ) {
      coords.push([...coords[0]]);
    }

    const polygon = turf.polygon([coords]);
    const area = turf.area(polygon);
    const areaAcres = area / 4046.86;

    let cellSize: number;
    if (areaAcres > 500) {
      cellSize = 0.2;
    } else if (areaAcres > 100) {
      cellSize = 0.1;
    } else {
      cellSize = 0.05;
    }

    const bbox = turf.bbox(polygon);
    const grid = turf.pointGrid(bbox as turf.helpers.BBox, cellSize, {
      units: "kilometers",
      mask: polygon,
    });

    let samplePoints = grid.features.map((f) => f.geometry.coordinates);

    const maxSamples = 25;
    if (samplePoints.length > maxSamples) {
      const step = Math.ceil(samplePoints.length / maxSamples);
      samplePoints = samplePoints.filter((_, i) => i % step === 0);
    }

    if (samplePoints.length === 0) {
      const centroid = turf.centroid(polygon);
      samplePoints = [centroid.geometry.coordinates];
    }

    console.log(`[ElevationStats] Sampling ${samplePoints.length} points across ${Math.round(areaAcres)} acres (cell: ${cellSize}km)`);

    const elevations = await batchQueryElevations(samplePoints, 5);

    if (elevations.length === 0) return null;

    const high = Math.round(Math.max(...elevations));
    const low = Math.round(Math.min(...elevations));
    const mean = Math.round(elevations.reduce((a, b) => a + b, 0) / elevations.length);

    console.log(`[ElevationStats] High: ${high} ft, Low: ${low} ft, Relief: ${high - low} ft (${elevations.length} samples)`);

    return {
      high,
      low,
      relief: high - low,
      mean,
      samples: elevations.length,
      source: "USGS EPQS",
    };
  } catch (err: any) {
    console.error("[ElevationStats] Error:", err.message);
    return null;
  }
}
