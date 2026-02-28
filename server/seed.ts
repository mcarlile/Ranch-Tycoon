import { db } from "./db";
import { ranches } from "@shared/schema";

export async function seedDatabase() {
  const existing = await db.select().from(ranches);
  if (existing.length > 0) return;

  await db.insert(ranches).values([
    {
      name: "Whispering Pines",
      description: "A beautiful 500-acre property with rolling hills and a large lake. Perfect for grazing cattle or building a retreat.",
      price: 2500000,
      priceStr: "$2,500,000",
      acres: 500,
      lat: 39.7392,
      lng: -104.9903,
      boundaries: [[39.734, -104.996], [39.742, -104.998], [39.746, -104.988], [39.741, -104.982], [39.735, -104.985]],
      waterRights: "Senior water rights attached (1890 priority)",
      mlsLink: "https://www.land.com/property/1",
      image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop",
      addedBy: "TycoonMaster99"
    },
    {
      name: "Golden Valley Ranch",
      description: "Flat, fertile land suitable for farming or development. Includes a 3-bedroom ranch house and two large barns.",
      price: 1200000,
      priceStr: "$1,200,000",
      acres: 250,
      lat: 40.015,
      lng: -105.2705,
      boundaries: [[40.011, -105.275], [40.019, -105.273], [40.018, -105.265], [40.012, -105.266]],
      waterRights: "Well permit only (Domestic use)",
      mlsLink: "https://www.zillow.com/property/2",
      image: "https://images.unsplash.com/photo-1590486803833-1c5dc8ddd4c8?w=800&auto=format&fit=crop",
      addedBy: "RanchBuilder2024"
    },
    {
      name: "Red Rock Canyon Estate",
      description: "Dramatic red rock formations with a seasonal creek. Ideal for a private retreat or recreational hunting.",
      price: 4100000,
      priceStr: "$4,100,000",
      acres: 850,
      lat: 39.2908,
      lng: -106.0028,
      boundaries: [[39.28, -106.015], [39.295, -106.012], [39.3, -105.99], [39.285, -105.995], [39.282, -106.005]],
      waterRights: "No water rights, cistern required",
      mlsLink: "https://www.redfin.com/property/3",
      image: "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=800&auto=format&fit=crop",
      addedBy: "TycoonMaster99"
    }
  ]);
}
