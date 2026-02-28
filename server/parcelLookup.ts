import { discoverParcelEndpoint } from "./gisScout";
import { reverseGeocode } from "./geoLookup";

interface ParcelResult {
  boundaries: number[][];
  source: string;
  sourceUrl?: string;
  parcelId?: string;
  owner?: string;
  address?: string;
}

async function queryWithTimeout(url: string, timeoutMs: number = 10000): Promise<any | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

function extractRings(data: any): number[][] {
  if (!data?.features?.length) return [];
  const geom = data.features[0].geometry;
  if (!geom) return [];
  if (geom.rings?.length > 0) {
    return geom.rings[0].map((c: number[]) => [c[1], c[0]]);
  }
  return [];
}

async function queryBLM_PLSS_Section(lat: number, lng: number): Promise<ParcelResult | null> {
  const delta = 0.001;
  const envelope = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const params = new URLSearchParams({
    geometry: envelope,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    outSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "FRSTDIVNO,PLSSID,FRSTDIVLAB",
    returnGeometry: "true",
    f: "json",
  });

  const url = `https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/2/query?${params}`;
  const data = await queryWithTimeout(url);
  const boundaries = extractRings(data);
  if (boundaries.length < 3) return null;

  const attrs = data.features[0].attributes || {};
  return {
    boundaries,
    source: "BLM PLSS - Section",
    sourceUrl: "https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/2",
    parcelId: attrs.PLSSID || undefined,
    address: attrs.FRSTDIVLAB ? `Section ${attrs.FRSTDIVNO || attrs.FRSTDIVLAB}` : undefined,
  };
}

async function queryBLM_PLSS_Intersected(lat: number, lng: number): Promise<ParcelResult | null> {
  const delta = 0.001;
  const envelope = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const params = new URLSearchParams({
    geometry: envelope,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    outSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "SECDIVID,SECDIVNO,SECDIVLAB,FRSTDIVNO,PLSSID,TWNSHPLAB",
    returnGeometry: "true",
    f: "json",
  });

  const url = `https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/3/query?${params}`;
  const data = await queryWithTimeout(url);
  const boundaries = extractRings(data);
  if (boundaries.length < 3) return null;

  const attrs = data.features[0].attributes || {};
  return {
    boundaries,
    source: "BLM PLSS - Quarter Section",
    sourceUrl: "https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/3",
    parcelId: attrs.SECDIVID || attrs.PLSSID || undefined,
    address: attrs.SECDIVLAB || (attrs.TWNSHPLAB ? `${attrs.TWNSHPLAB} Sec ${attrs.FRSTDIVNO}` : undefined),
  };
}

async function queryCensusTract(lat: number, lng: number): Promise<ParcelResult | null> {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    outSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "GEOID,NAME,BASENAME,STATE,COUNTY,TRACT",
    returnGeometry: "true",
    f: "json",
  });

  const url = `https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2023/MapServer/8/query?${params}`;
  const data = await queryWithTimeout(url);
  const boundaries = extractRings(data);
  if (boundaries.length < 3) return null;

  const attrs = data.features[0].attributes || {};
  return {
    boundaries,
    source: "Census TIGERweb - Tract",
    sourceUrl: "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2023/MapServer/8",
    parcelId: attrs.GEOID || undefined,
    address: attrs.NAME || undefined,
  };
}

async function queryGenericArcGIS(serviceUrl: string, serviceName: string, lat: number, lng: number): Promise<ParcelResult | null> {
  const params = new URLSearchParams({
    geometry: JSON.stringify({ x: lng, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    outSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    returnGeometry: "true",
    f: "json",
  });

  const url = `${serviceUrl}?${params}`;
  const data = await queryWithTimeout(url, 8000);
  const boundaries = extractRings(data);
  if (boundaries.length < 3) return null;

  const attrs = data?.features?.[0]?.attributes || {};
  return {
    boundaries,
    source: serviceName,
    sourceUrl: serviceUrl.replace(/\/query$/, ''),
    parcelId: attrs.PARCEL_ID || attrs.ParcelID || attrs.PIN || attrs.APN || attrs.PARCELID || attrs.PARCEL || undefined,
    owner: attrs.OWNER || attrs.OwnerName || attrs.OWNER_NAME || attrs.Owner || undefined,
    address: attrs.ADDRESS || attrs.SITUS || attrs.SitusAddress || attrs.ADDR || attrs.FULL_ADDRESS || undefined,
  };
}

async function queryCountyParcelsViaScout(lat: number, lng: number): Promise<ParcelResult | null> {
  try {
    const geo = await reverseGeocode(lat, lng);
    if (!geo || geo.county === "Unknown" || geo.state === "Unknown") return null;

    const countyName = geo.county.replace(/\s*County\s*/i, "").trim();
    const stateName = geo.state;

    console.log(`[GIS Scout] Discovering parcel endpoint for ${countyName} County, ${stateName}...`);
    const endpoint = await discoverParcelEndpoint(countyName, stateName);
    if (!endpoint) {
      console.log(`[GIS Scout] No endpoint found for ${countyName} County, ${stateName}`);
      return null;
    }

    console.log(`[GIS Scout] Found: ${endpoint.serviceName} -> ${endpoint.queryUrl}`);
    const result = await queryGenericArcGIS(
      `${endpoint.queryUrl}/query`,
      `GIS Scout: ${endpoint.serviceName}`,
      lat,
      lng
    );

    if (result) {
      console.log(`[GIS Scout] Got parcel boundaries from ${endpoint.serviceName}`);
    }
    return result;
  } catch (err) {
    console.log(`[GIS Scout] Error:`, err);
    return null;
  }
}

export async function lookupParcelBoundary(lat: number, lng: number): Promise<ParcelResult | null> {
  const [plssIntersected, plssSection, countyResult] = await Promise.all([
    queryBLM_PLSS_Intersected(lat, lng).catch(() => null),
    queryBLM_PLSS_Section(lat, lng).catch(() => null),
    queryCountyParcelsViaScout(lat, lng).catch(() => null),
  ]);

  if (countyResult) return countyResult;
  if (plssIntersected) return plssIntersected;
  if (plssSection) return plssSection;

  const census = await queryCensusTract(lat, lng).catch(() => null);
  if (census) return census;

  return null;
}
