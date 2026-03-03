import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertRanchSchema, insertPlacedItemSchema } from "@shared/schema";
import { lookupParcelBoundary } from "./parcelLookup";
import { reverseGeocode } from "./geoLookup";
import { fetchGroundwaterData, fetchHistoricPrecipitation, fetchHistoricTemperature } from "./waterData";
import { extractListingData, validateListingUrl } from "./listingExtractor";
import { lookupElevation, getElevationStats } from "./elevationLookup";
import { getTaxHistory } from "./taxLookup";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.post("/api/listings/extract", async (req, res) => {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ message: "url is required" });
    }
    try {
      validateListingUrl(url);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
    try {
      const data = await extractListingData(url);
      return res.json(data);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Failed to extract listing data" });
    }
  });

  app.get("/api/parcels/lookup", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }

    try {
      const result = await lookupParcelBoundary(lat, lng);
      if (result) {
        return res.json(result);
      }
      return res.json({ boundaries: [], source: "none", message: "No parcel found at these coordinates" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Parcel lookup failed" });
    }
  });

  app.get("/api/geo/reverse", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }
    try {
      const result = await reverseGeocode(lat, lng);
      return res.json(result || { nearestTown: "Unknown", county: "Unknown", state: "Unknown", country: "Unknown", displayName: "" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Geocoding failed" });
    }
  });

  app.get("/api/water/groundwater", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const radius = parseFloat(req.query.radius as string) || 5;
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }
    try {
      const result = await fetchGroundwaterData(lat, lng, radius);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Groundwater lookup failed" });
    }
  });

  app.get("/api/water/precipitation", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const years = parseInt(req.query.years as string) || 30;
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }
    try {
      const result = await fetchHistoricPrecipitation(lat, lng, years);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Precipitation lookup failed" });
    }
  });

  app.get("/api/weather/temperature", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const startYear = parseInt(req.query.startYear as string) || new Date().getFullYear() - 10;
    const endYear = parseInt(req.query.endYear as string) || new Date().getFullYear() - 1;
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }
    try {
      const result = await fetchHistoricTemperature(lat, lng, startYear, endYear);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Temperature lookup failed" });
    }
  });

  app.get("/api/elevation", async (req, res) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ message: "lat and lng query params required" });
    }
    try {
      const result = await lookupElevation(lat, lng);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Elevation lookup failed" });
    }
  });

  app.post("/api/elevation/stats", async (req, res) => {
    const { boundaries } = req.body;
    if (!Array.isArray(boundaries) || boundaries.length < 3) {
      return res.status(400).json({ message: "boundaries array with at least 3 coordinate pairs required" });
    }
    try {
      const stats = await getElevationStats(boundaries);
      if (!stats) {
        return res.status(404).json({ message: "Could not compute elevation stats" });
      }
      return res.json(stats);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Elevation stats lookup failed" });
    }
  });

  app.get("/api/tax/history", async (req, res) => {
    const apn = req.query.apn as string;
    const county = req.query.county as string || "";
    const state = req.query.state as string || "";
    if (!apn) {
      return res.status(400).json({ message: "apn query parameter required" });
    }
    try {
      const records = await getTaxHistory(apn, county, state);
      return res.json(records);
    } catch (err: any) {
      return res.status(500).json({ message: err.message || "Tax lookup failed" });
    }
  });

  app.get("/api/ranches", async (_req, res) => {
    const ranches = await storage.getRanches();
    res.json(ranches);
  });

  app.get("/api/ranches/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid ID" });

    const ranch = await storage.getRanch(id);
    if (!ranch) return res.status(404).json({ message: "Ranch not found" });

    res.json(ranch);
  });

  app.post("/api/ranches", async (req, res) => {
    const parsed = insertRanchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid ranch data", errors: parsed.error.flatten() });
    }

    const ranch = await storage.createRanch(parsed.data);
    res.status(201).json(ranch);
  });

  app.delete("/api/ranches/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid ID" });

    const ranch = await storage.getRanch(id);
    if (!ranch) return res.status(404).json({ message: "Ranch not found" });

    await storage.deleteRanch(id);
    res.status(204).send();
  });

  app.get("/api/ranches/:id/items", async (req, res) => {
    const ranchId = parseInt(req.params.id);
    if (isNaN(ranchId)) return res.status(400).json({ message: "Invalid ID" });

    const items = await storage.getPlacedItems(ranchId);
    res.json(items);
  });

  app.post("/api/ranches/:id/items", async (req, res) => {
    const ranchId = parseInt(req.params.id);
    if (isNaN(ranchId)) return res.status(400).json({ message: "Invalid ID" });

    const parsed = insertPlacedItemSchema.safeParse({ ...req.body, ranchId });
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid item data", errors: parsed.error.flatten() });
    }

    const item = await storage.setPlacedItem(parsed.data);
    res.status(201).json(item);
  });

  app.delete("/api/ranches/:id/items", async (req, res) => {
    const ranchId = parseInt(req.params.id);
    if (isNaN(ranchId)) return res.status(400).json({ message: "Invalid ID" });

    const { tileX, tileY } = req.body;
    if (typeof tileX !== "number" || typeof tileY !== "number") {
      return res.status(400).json({ message: "tileX and tileY are required" });
    }

    await storage.removePlacedItem(ranchId, tileX, tileY);
    res.status(204).send();
  });

  return httpServer;
}
