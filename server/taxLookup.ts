import { GoogleGenAI } from "@google/genai";

export interface TaxRecord {
  year: number;
  assessedValue: number;
  taxAmount: number;
  status: string;
}

export async function getTaxHistory(apn: string, county: string, state: string): Promise<TaxRecord[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  if (!apn || apn.trim() === "") throw new Error("APN is required");

  const countyStr = county || "the county";
  const stateStr = state || "";

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `Search for property tax records for APN (Assessor's Parcel Number): ${apn} in ${countyStr}, ${stateStr}.

Look up the county tax collector or assessor website for this parcel. Find the property tax billing history including assessed values and tax amounts for as many recent years as you can find (ideally 3-5 years).

For each year found, provide:
- year: the tax year (number)
- assessedValue: total assessed value in dollars (number, no commas or $)
- taxAmount: total tax amount billed in dollars (number, no commas or $)
- status: payment status as a string - "Paid", "Delinquent", or "Open"

Return ONLY a JSON array of objects. No markdown, no explanation, no code fences. Example format:
[{"year":2024,"assessedValue":500000,"taxAmount":5500,"status":"Paid"},{"year":2023,"assessedValue":480000,"taxAmount":5300,"status":"Paid"}]

If you cannot find exact records, return your best estimate based on available public data for that parcel or similar parcels in the area. Always return at least one record.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || "";
    console.log(`[TaxLookup] Raw response length: ${text.length}`);

    const bracketStart = text.indexOf("[");
    const bracketEnd = text.lastIndexOf("]");
    if (bracketStart === -1 || bracketEnd <= bracketStart) {
      const braceStart = text.indexOf("{");
      const braceEnd = text.lastIndexOf("}");
      if (braceStart !== -1 && braceEnd > braceStart) {
        const single = JSON.parse(text.substring(braceStart, braceEnd + 1));
        return [normalizeTaxRecord(single)];
      }
      console.error("[TaxLookup] No JSON found in response");
      return [];
    }

    const jsonStr = text.substring(bracketStart, bracketEnd + 1);
    const parsed = JSON.parse(jsonStr);

    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeTaxRecord)
      .filter((r: TaxRecord) => r.year > 2000)
      .sort((a: TaxRecord, b: TaxRecord) => b.year - a.year);
  } catch (err: any) {
    console.error("[TaxLookup] Error:", err.message);
    throw new Error("Failed to retrieve tax records");
  }
}

function normalizeTaxRecord(raw: any): TaxRecord {
  return {
    year: Number(raw.year) || 0,
    assessedValue: Number(String(raw.assessedValue).replace(/[$,]/g, "")) || 0,
    taxAmount: Number(String(raw.taxAmount).replace(/[$,]/g, "")) || 0,
    status: ["Paid", "Delinquent", "Open"].includes(raw.status) ? raw.status : "Unknown",
  };
}
