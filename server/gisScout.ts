interface DiscoveredEndpoint {
  queryUrl: string;
  layerId: number;
  serviceName: string;
}

const endpointCache = new Map<string, DiscoveredEndpoint | null>();

export async function discoverParcelEndpoint(county: string, state: string): Promise<DiscoveredEndpoint | null> {
  const cacheKey = `${county.toLowerCase()}_${state.toLowerCase()}`;
  if (endpointCache.has(cacheKey)) {
    return endpointCache.get(cacheKey) || null;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const prompt = `Find the public ArcGIS REST FeatureServer or MapServer URL that serves parcel boundary data for ${county} County, ${state}.

Search for:
1. The county's GIS website or open data portal
2. ArcGIS REST endpoints containing parcel or cadastral layers
3. Look for URLs containing "FeatureServer" or "MapServer" with "/query" capability
4. Statewide parcel portals for ${state} if no county-specific server exists

The endpoint must:
- Be a public ArcGIS REST service (no authentication required)
- Serve polygon geometry (parcel boundaries)
- Support spatial queries (intersects)
- Return geometry in the response

Return ONLY a JSON object with these fields (no markdown, no explanation):
- queryUrl: the full REST endpoint URL up to and including the layer number, e.g. "https://gis.county.gov/arcgis/rest/services/Parcels/FeatureServer/0"
- layerId: the layer number (integer)
- serviceName: a human-readable name like "Douglas County GIS Parcels"

If you cannot find a working public endpoint, return: {"queryUrl": "", "layerId": -1, "serviceName": "none"}`;

  try {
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
      endpointCache.set(cacheKey, null);
      return null;
    }

    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p: any) => p.text);

    if (!textPart?.text) {
      endpointCache.set(cacheKey, null);
      return null;
    }

    let jsonStr = textPart.text.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1];
    }

    const parsed = JSON.parse(jsonStr);

    if (!parsed.queryUrl || parsed.layerId === -1 || parsed.serviceName === "none") {
      endpointCache.set(cacheKey, null);
      return null;
    }

    let queryUrl = String(parsed.queryUrl).trim();
    if (queryUrl.endsWith('/query')) {
      queryUrl = queryUrl.replace(/\/query$/, '');
    }

    const result: DiscoveredEndpoint = {
      queryUrl,
      layerId: Number(parsed.layerId) || 0,
      serviceName: String(parsed.serviceName),
    };

    const isValid = await validateEndpoint(result);
    if (isValid) {
      endpointCache.set(cacheKey, result);
      return result;
    }

    endpointCache.set(cacheKey, null);
    return null;
  } catch {
    endpointCache.set(cacheKey, null);
    return null;
  }
}

async function validateEndpoint(endpoint: DiscoveredEndpoint): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`${endpoint.queryUrl}?f=json`, { signal: controller.signal });
    clearTimeout(timeout);
    if (!resp.ok) return false;
    const data = await resp.json();
    return !!(data.type || data.geometryType || data.fields || data.name);
  } catch {
    return false;
  }
}

export function getCachedEndpointCount(): number {
  return endpointCache.size;
}
