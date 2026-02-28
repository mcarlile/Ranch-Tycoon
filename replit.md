# Ranch Tycoon

A collaborative web app where users build virtual ranches. Users can browse, create, and explore ranch properties with an interactive isometric 3D view inspired by Roller Coaster Tycoon 2.

## Architecture

- **Frontend:** React + Material UI (RCT2 retro theme), Leaflet maps, Recharts
- **Backend:** Express.js API
- **Database:** PostgreSQL via Drizzle ORM (Neon serverless driver)
- **Routing:** wouter (frontend), Express (backend API)

## Key Features

- Homepage with ranch cards + interactive Leaflet map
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
  - Real USGS groundwater well data (NWIS API)

## Data Model

- `ranches` - name, description, price, acres, lat/lng, boundaries (jsonb), waterRights, mlsLink, image, addedBy
- `placed_items` - ranchId, tileX, tileY, itemType (house/road)

## API Routes

- `GET /api/ranches` - list all ranches
- `GET /api/ranches/:id` - get single ranch
- `POST /api/ranches` - create ranch
- `DELETE /api/ranches/:id` - delete ranch (cascades to placed items)
- `GET /api/ranches/:id/items` - get placed items for ranch
- `POST /api/ranches/:id/items` - place item on ranch
- `DELETE /api/ranches/:id/items` - remove item from ranch
- `GET /api/parcels/lookup?lat=&lng=` - lookup parcel boundaries from BLM PLSS / Census GIS
- `GET /api/geo/reverse?lat=&lng=` - reverse geocode for location metadata (OSM Nominatim)
- `GET /api/water/groundwater?lat=&lng=&radius=` - USGS NWIS groundwater well data
- `GET /api/water/precipitation?lat=&lng=&years=` - Open-Meteo historical precipitation

## External Data Sources (all free, no API keys)

1. **BLM PLSS** - parcel/section boundaries (gis.blm.gov)
2. **Census TIGERweb** - census tract boundaries (tigerweb.geo.census.gov)
3. **OSM Nominatim** - reverse geocoding (nominatim.openstreetmap.org)
4. **Open-Meteo** - historical weather/precipitation (archive-api.open-meteo.com)
5. **USGS NWIS** - groundwater well monitoring (waterservices.usgs.gov)
