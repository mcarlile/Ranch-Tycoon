# Ranch Tycoon

A collaborative web app where users build virtual ranches. Users can browse, create, and explore ranch properties with an interactive isometric 3D view inspired by Roller Coaster Tycoon 2.

## Architecture

- **Frontend:** React + Material UI (RCT2 retro theme), Leaflet maps, Recharts
- **Backend:** Express.js API
- **Database:** PostgreSQL via Drizzle ORM (Neon serverless driver)
- **Routing:** wouter (frontend), Express (backend API)

## Key Features

- Homepage with ranch cards + interactive Leaflet map (auto-fits all markers)
- Map/Table view toggle — table shows all attributes for side-by-side comparison
- Collapsible filter/sort accordion (price, acreage, contributor)
- Delete ranch with confirmation dialog (cascades to placed items)
- Create ranch dialog with Gemini-powered auto-fill from listing URLs (extracts APN, price, acres, lat/lng, description)
- Supports Land.com, Zillow, Redfin, and other listing sites via Gemini search grounding
- Mobile-responsive detail page with tab bar (Ranch / Details)
- Ranch detail page with:
  - Static isometric 3D terrain preview (80x80 grid, ray-cast parcel boundaries)
  - "Enter Tycoon Mode" button overlay on preview
  - Satellite map with parcel polygon overlay (real BLM PLSS boundaries)
- Tycoon Mode (`/ranch/:id/tycoon`) — full-screen interactive building experience:
  - Compass, pan/zoom/rotate controls
  - Construction toolbox (houses, roads, eraser) - persisted to DB
  - Item counts (houses, roads, total)
  - Back button to return to detail page
  - Real location metadata (nearest town, county, state, country via OSM Nominatim)
  - Real precipitation chart (Open-Meteo Historical Weather API)
  - Historic temperature chart with time range selector (5/10/20/30 years) — avg monthly highs & lows
  - Real USGS groundwater well data (NWIS API)

## Data Model

- `ranches` - name, description, price, acres, lat/lng, boundaries (jsonb), waterRights, mlsLink, image, addedBy, county, state, nearestTown, elevation, drivingDistance
- `placed_items` - ranchId, tileX, tileY, itemType (house/road)

## API Routes

- `GET /api/ranches` - list all ranches
- `GET /api/ranches/:id` - get single ranch
- `POST /api/ranches` - create ranch
- `DELETE /api/ranches/:id` - delete ranch (cascades to placed items)
- `GET /api/ranches/:id/items` - get placed items for ranch
- `POST /api/ranches/:id/items` - place item on ranch
- `DELETE /api/ranches/:id/items` - remove item from ranch
- `POST /api/listings/extract` - extract listing data from URL via Gemini (name, price, acres, lat/lng, address)
- `GET /api/parcels/lookup?lat=&lng=` - lookup parcel boundaries (Gemini GIS Scout → BLM PLSS → Census)
- `GET /api/geo/reverse?lat=&lng=` - reverse geocode for location metadata (OSM Nominatim)
- `GET /api/water/groundwater?lat=&lng=&radius=` - USGS NWIS groundwater well data
- `GET /api/water/precipitation?lat=&lng=&years=` - Open-Meteo historical precipitation
- `GET /api/elevation?lat=&lng=` - elevation lookup (Open-Meteo → OpenTopoData → Gemini fallback)
- `POST /api/elevation/stats` - stochastic polygon elevation sampling via USGS EPQS (body: `{boundaries: number[][]}`, returns high/low/relief/mean)
- `GET /api/weather/temperature?lat=&lng=&startYear=&endYear=` - Open-Meteo historic temperature (avg monthly highs/lows)
- `GET /api/tax/history?apn=&county=&state=` - historic tax records via Gemini grounded search (APN required)

## External Data Sources (all free, no API keys)

1. **BLM PLSS** - parcel/section boundaries (gis.blm.gov)
2. **Census TIGERweb** - census tract boundaries (tigerweb.geo.census.gov)
3. **OSM Nominatim** - reverse geocoding (nominatim.openstreetmap.org)
4. **Open-Meteo** - historical weather/precipitation + elevation (archive-api.open-meteo.com, api.open-meteo.com)
5. **USGS NWIS** - groundwater well monitoring (waterservices.usgs.gov)
6. **OpenTopoData** - USGS NED 10m elevation fallback (api.opentopodata.org)
7. **USGS EPQS** - National Map elevation point query for polygon sampling (epqs.nationalmap.gov)
8. **Overpass API** - OSM nearby place search for nearest town with 2k+ population (overpass-api.de)

## Gemini AI Integration (requires GEMINI_API_KEY)

- **Listing Extractor** (`server/listingExtractor.ts`): Extracts property details from listing URLs using Gemini 2.5 Flash with google_search tool + urlContext fallback for images. Domain-allowlisted for security. NOTE: `responseMimeType: "application/json"` CANNOT be used with `tools` — must parse JSON from text manually.
- **GIS Scout** (`server/gisScout.ts`): Uses Gemini to discover county-specific ArcGIS REST endpoints for parcel data. Three-tier strategy:
  1. Gemini searches for county/state GIS portal and discovers the ArcGIS FeatureServer URL
  2. Validates the discovered endpoint responds correctly
  3. Caches results in memory (county+state key) so subsequent lookups are instant
- Parcel lookup priority: GIS Scout (county parcels) → BLM PLSS (section/quarter-section) → Census TIGERweb (tract)
- **Tax Lookup** (`server/taxLookup.ts`): Uses Gemini with googleSearch to find county tax collector records by APN. Returns year, assessed value, tax amount, and payment status. JSON parsed from text (same constraint as listing extractor).
