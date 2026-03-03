interface WellSite {
  siteCode: string;
  siteName: string;
  latitude: number;
  longitude: number;
  wellDepth?: number;
  aquiferType?: string;
  measurements: { date: string; depthFt: number }[];
}

interface WaterReport {
  wells: WellSite[];
  searchRadiusMiles: number;
  totalSites: number;
}

interface PrecipYear {
  year: number;
  inches: number;
}

interface MonthlyTemp {
  month: string;
  avgHigh: number;
  avgLow: number;
}

interface TemperatureReport {
  monthly: MonthlyTemp[];
  startYear: number;
  endYear: number;
}

export async function fetchGroundwaterData(lat: number, lng: number, radiusMiles: number = 5): Promise<WaterReport> {
  const degPerMile = 1 / 69;
  const delta = radiusMiles * degPerMile;

  const bBox = `${(lng - delta).toFixed(4)},${(lat - delta).toFixed(4)},${(lng + delta).toFixed(4)},${(lat + delta).toFixed(4)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const url = `https://waterservices.usgs.gov/nwis/gwlevels/?format=json&bBox=${bBox}&siteType=GW&siteStatus=all`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!resp.ok) return { wells: [], searchRadiusMiles: radiusMiles, totalSites: 0 };

    const data = await resp.json();
    const timeSeries = data?.value?.timeSeries || [];

    const wellMap = new Map<string, WellSite>();
    for (const series of timeSeries) {
      const info = series.sourceInfo || {};
      const geoLoc = info.geoLocation?.geogLocation;
      const siteCode = info.siteCode?.[0]?.value || "Unknown";

      const variable = series.variable || {};
      const variableCode = variable.variableCode?.[0]?.value || "";
      const isDepthBelowSurface = variableCode === "72019" || 
        (variable.variableName || "").toLowerCase().includes("depth") ||
        (variable.variableDescription || "").toLowerCase().includes("below");

      if (!isDepthBelowSurface) continue;

      const measurements: { date: string; depthFt: number }[] = [];
      const values = series.values?.[0]?.value || [];
      for (const v of values.slice(-5)) {
        const depth = parseFloat(v.value);
        if (!isNaN(depth) && depth >= 0 && depth < 2000) {
          measurements.push({
            date: v.dateTime?.split("T")[0] || "",
            depthFt: depth,
          });
        }
      }

      if (measurements.length === 0) continue;

      const siteProps = info.siteProperty || [];
      const wellDepthProp = siteProps.find((p: any) => p.name === "wellDepthVa");
      const aquiferProp = siteProps.find((p: any) => p.name === "aquiferCd");

      if (!wellMap.has(siteCode)) {
        wellMap.set(siteCode, {
          siteCode,
          siteName: info.siteName || "Unknown",
          latitude: geoLoc?.latitude || lat,
          longitude: geoLoc?.longitude || lng,
          wellDepth: wellDepthProp?.value ? parseFloat(wellDepthProp.value) : undefined,
          aquiferType: aquiferProp?.value || undefined,
          measurements,
        });
      }
    }

    const wells = Array.from(wellMap.values()).slice(0, 20);

    return {
      wells,
      searchRadiusMiles: radiusMiles,
      totalSites: timeSeries.length,
    };
  } catch {
    clearTimeout(timeout);
    return { wells: [], searchRadiusMiles: radiusMiles, totalSites: 0 };
  }
}

export async function fetchHistoricPrecipitation(lat: number, lng: number, yearsBack: number = 30): Promise<PrecipYear[]> {
  const endYear = new Date().getFullYear() - 1;
  const startYear = endYear - yearsBack + 1;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${startYear}-01-01&end_date=${endYear}-12-31&daily=precipitation_sum&timezone=auto`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!resp.ok) return [];

    const data = await resp.json();
    const dates: string[] = data?.daily?.time || [];
    const precip: (number | null)[] = data?.daily?.precipitation_sum || [];

    const yearlyTotals: Record<number, number> = {};
    for (let i = 0; i < dates.length; i++) {
      const year = parseInt(dates[i].substring(0, 4));
      const mm = precip[i] ?? 0;
      yearlyTotals[year] = (yearlyTotals[year] || 0) + mm;
    }

    const mmToInches = 0.0393701;
    return Object.entries(yearlyTotals)
      .map(([year, mm]) => ({
        year: parseInt(year),
        inches: +(mm * mmToInches).toFixed(1),
      }))
      .sort((a, b) => a.year - b.year);
  } catch {
    clearTimeout(timeout);
    return [];
  }
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export async function fetchHistoricTemperature(lat: number, lng: number, startYear: number, endYear: number): Promise<TemperatureReport> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${startYear}-01-01&end_date=${endYear}-12-31&daily=temperature_2m_max,temperature_2m_min&timezone=auto&temperature_unit=fahrenheit`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!resp.ok) return { monthly: [], startYear, endYear };

    const data = await resp.json();
    const dates: string[] = data?.daily?.time || [];
    const highs: (number | null)[] = data?.daily?.temperature_2m_max || [];
    const lows: (number | null)[] = data?.daily?.temperature_2m_min || [];

    const monthlyHighs: Record<number, number[]> = {};
    const monthlyLows: Record<number, number[]> = {};
    for (let m = 0; m < 12; m++) {
      monthlyHighs[m] = [];
      monthlyLows[m] = [];
    }

    for (let i = 0; i < dates.length; i++) {
      const month = parseInt(dates[i].substring(5, 7)) - 1;
      if (highs[i] != null) monthlyHighs[month].push(highs[i]!);
      if (lows[i] != null) monthlyLows[month].push(lows[i]!);
    }

    const monthly: MonthlyTemp[] = MONTH_NAMES.map((name, m) => {
      const hArr = monthlyHighs[m];
      const lArr = monthlyLows[m];
      return {
        month: name,
        avgHigh: hArr.length > 0 ? +(hArr.reduce((a, b) => a + b, 0) / hArr.length).toFixed(1) : 0,
        avgLow: lArr.length > 0 ? +(lArr.reduce((a, b) => a + b, 0) / lArr.length).toFixed(1) : 0,
      };
    });

    return { monthly, startYear, endYear };
  } catch {
    clearTimeout(timeout);
    return { monthly: [], startYear, endYear };
  }
}
