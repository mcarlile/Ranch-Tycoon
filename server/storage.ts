import { ranches, placedItems, type Ranch, type InsertRanch, type PlacedItem, type InsertPlacedItem } from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";

export interface IStorage {
  getRanches(): Promise<Ranch[]>;
  getRanch(id: number): Promise<Ranch | undefined>;
  createRanch(ranch: InsertRanch): Promise<Ranch>;
  deleteRanch(id: number): Promise<void>;
  getPlacedItems(ranchId: number): Promise<PlacedItem[]>;
  setPlacedItem(item: InsertPlacedItem): Promise<PlacedItem>;
  removePlacedItem(ranchId: number, tileX: number, tileY: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getRanches(): Promise<Ranch[]> {
    return db.select().from(ranches);
  }

  async getRanch(id: number): Promise<Ranch | undefined> {
    const [ranch] = await db.select().from(ranches).where(eq(ranches.id, id));
    return ranch;
  }

  async createRanch(ranch: InsertRanch): Promise<Ranch> {
    const [created] = await db.insert(ranches).values(ranch).returning();
    return created;
  }

  async deleteRanch(id: number): Promise<void> {
    await db.delete(placedItems).where(eq(placedItems.ranchId, id));
    await db.delete(ranches).where(eq(ranches.id, id));
  }

  async getPlacedItems(ranchId: number): Promise<PlacedItem[]> {
    return db.select().from(placedItems).where(eq(placedItems.ranchId, ranchId));
  }

  async setPlacedItem(item: InsertPlacedItem): Promise<PlacedItem> {
    await db.delete(placedItems).where(
      and(
        eq(placedItems.ranchId, item.ranchId),
        eq(placedItems.tileX, item.tileX),
        eq(placedItems.tileY, item.tileY)
      )
    );
    const [created] = await db.insert(placedItems).values(item).returning();
    return created;
  }

  async removePlacedItem(ranchId: number, tileX: number, tileY: number): Promise<void> {
    await db.delete(placedItems).where(
      and(
        eq(placedItems.ranchId, ranchId),
        eq(placedItems.tileX, tileX),
        eq(placedItems.tileY, tileY)
      )
    );
  }
}

export const storage = new DatabaseStorage();
