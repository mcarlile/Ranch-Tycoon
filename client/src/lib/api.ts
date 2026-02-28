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
}): Promise<Ranch> {
  const ranch = await fetchJson<Ranch>("/api/ranches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  queryClient.invalidateQueries({ queryKey: ["ranches"] });
  return ranch;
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
  parcelId?: string;
  owner?: string;
  address?: string;
}> {
  return fetchJson(`/api/parcels/lookup?lat=${lat}&lng=${lng}`);
}
