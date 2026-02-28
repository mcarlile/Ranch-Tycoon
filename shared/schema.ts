import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, jsonb, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const ranches = pgTable("ranches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  price: integer("price").notNull(),
  priceStr: text("price_str").notNull(),
  acres: integer("acres").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  boundaries: jsonb("boundaries").$type<number[][]>().default([]),
  waterRights: text("water_rights").notNull().default("Unknown"),
  mlsLink: text("mls_link").notNull(),
  image: text("image").notNull().default("https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop"),
  addedBy: text("added_by").notNull().default("Anonymous"),
  county: text("county").notNull().default(""),
  state: text("state").notNull().default(""),
  nearestTown: text("nearest_town").notNull().default(""),
  elevation: text("elevation").notNull().default(""),
  drivingDistance: text("driving_distance").notNull().default(""),
  apn: text("apn").notNull().default(""),
});

export const placedItems = pgTable("placed_items", {
  id: serial("id").primaryKey(),
  ranchId: integer("ranch_id").notNull(),
  tileX: integer("tile_x").notNull(),
  tileY: integer("tile_y").notNull(),
  itemType: text("item_type").notNull(),
});

export const insertRanchSchema = createInsertSchema(ranches).omit({ id: true });
export const insertPlacedItemSchema = createInsertSchema(placedItems).omit({ id: true });

export type InsertRanch = z.infer<typeof insertRanchSchema>;
export type Ranch = typeof ranches.$inferSelect;
export type InsertPlacedItem = z.infer<typeof insertPlacedItemSchema>;
export type PlacedItem = typeof placedItems.$inferSelect;
