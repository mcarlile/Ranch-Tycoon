import { queryClient } from "./queryClient";
import type { Ranch, PlacedItem } from "@shared/schema";

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export async function fetchRanches(): Promise<Ranch[]> {
  return fetchJson("/api/ranches");
}

export async function fetchRanch(id: number): Promise<Ranch> {
  return fetchJson(`/api/ranches/${id}`);
}

export async function createRanch(data: {
  name: string;
  description: string;
  price: number;
  priceStr: string;
  acres: number;
  lat: number;
  lng: number;
  boundaries: number[][];
  waterRights: string;
  mlsLink: string;
  image: string;
  addedBy: string;
  county?: string;
  state?: string;
  nearestTown?: string;
  elevation?: string;
  drivingDistance?: string;
  apn?: string;
}): Promise<Ranch> {
  const ranch = await fetchJson<Ranch>("/api/ranches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  queryClient.invalidateQueries({ queryKey: ["ranches"] });
  return ranch;
}

export async function extractListing(url: string): Promise<{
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
  nearestTown: string;
  elevation: string;
  drivingDistance: string;
  listingStatus: string;
}> {
  return fetchJson("/api/listings/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
}

export async function deleteRanch(id: number): Promise<void> {
  return fetchJson(`/api/ranches/${id}`, { method: "DELETE" });
}

export async function fetchPlacedItems(ranchId: number): Promise<PlacedItem[]> {
  return fetchJson(`/api/ranches/${ranchId}/items`);
}

export async function placeItem(ranchId: number, tileX: number, tileY: number, itemType: string): Promise<PlacedItem> {
  return fetchJson(`/api/ranches/${ranchId}/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tileX, tileY, itemType }),
  });
}

export async function removeItem(ranchId: number, tileX: number, tileY: number): Promise<void> {
  return fetchJson(`/api/ranches/${ranchId}/items`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tileX, tileY }),
  });
}

export async function lookupParcel(lat: number, lng: number): Promise<{
  boundaries: number[][];
  source: string;
  sourceUrl?: string;
  parcelId?: string;
  owner?: string;
  address?: string;
}> {
  return fetchJson(`/api/parcels/lookup?lat=${lat}&lng=${lng}`);
}

export async function reverseGeocode(lat: number, lng: number): Promise<{
  nearestTown: string;
  county: string;
  state: string;
  country: string;
  postcode?: string;
  displayName: string;
}> {
  return fetchJson(`/api/geo/reverse?lat=${lat}&lng=${lng}`);
}

export async function fetchGroundwater(lat: number, lng: number, radius: number = 5): Promise<{
  wells: {
    siteCode: string;
    siteName: string;
    latitude: number;
    longitude: number;
    wellDepth?: number;
    aquiferType?: string;
    measurements: { date: string; depthFt: number }[];
  }[];
  searchRadiusMiles: number;
  totalSites: number;
}> {
  return fetchJson(`/api/water/groundwater?lat=${lat}&lng=${lng}&radius=${radius}`);
}

export async function fetchElevation(lat: number, lng: number): Promise<{
  elevationFt: number;
  elevationM: number;
  source: string;
}> {
  return fetchJson(`/api/elevation?lat=${lat}&lng=${lng}`);
}

export async function fetchElevationStats(boundaries: number[][]): Promise<{
  high: number;
  low: number;
  relief: number;
  mean: number;
  samples: number;
  source: string;
}> {
  return fetchJson("/api/elevation/stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ boundaries }),
  });
}

export async function fetchTaxHistory(apn: string, county: string, state: string): Promise<{
  year: number;
  assessedValue: number;
  taxAmount: number;
  status: string;
}[]> {
  return fetchJson(`/api/tax/history?apn=${encodeURIComponent(apn)}&county=${encodeURIComponent(county)}&state=${encodeURIComponent(state)}`);
}

export async function fetchPrecipitation(lat: number, lng: number, years: number = 30): Promise<{
  year: number;
  inches: number;
}[]> {
  return fetchJson(`/api/water/precipitation?lat=${lat}&lng=${lng}&years=${years}`);
}

export async function fetchTemperature(lat: number, lng: number, startYear: number, endYear: number): Promise<{
  monthly: { month: string; avgHigh: number; avgLow: number }[];
  startYear: number;
  endYear: number;
}> {
  return fetchJson(`/api/weather/temperature?lat=${lat}&lng=${lng}&startYear=${startYear}&endYear=${endYear}`);
}
