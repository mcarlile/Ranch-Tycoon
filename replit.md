# Ranch Tycoon

A collaborative web app where users build virtual ranches. Users can browse, create, and explore ranch properties with an interactive isometric 3D view inspired by Roller Coaster Tycoon 2.

## Architecture

- **Frontend:** React + Material UI (RCT2 retro theme), Leaflet maps, Recharts
- **Backend:** Express.js API
- **Database:** PostgreSQL via Drizzle ORM (Neon serverless driver)
- **Routing:** wouter (frontend), Express (backend API)

## Key Features

- Homepage with ranch cards + interactive Leaflet map
- Sort/filter by price, acreage, contributor
- Create ranch dialog with MLS listing link
- Ranch detail page with:
  - CSS-based isometric 3D terrain (80x80 grid, ray-cast parcel boundaries)
  - Compass, pan/zoom/rotate controls
  - Construction toolbox (houses, roads, eraser) - persisted to DB
  - Satellite map with parcel polygon overlay
  - Precipitation chart (50yr)
  - Water report & well completion data

## Data Model

- `ranches` - name, description, price, acres, lat/lng, boundaries (jsonb), waterRights, mlsLink, image, addedBy
- `placed_items` - ranchId, tileX, tileY, itemType (house/road)

## API Routes

- `GET /api/ranches` - list all ranches
- `GET /api/ranches/:id` - get single ranch
- `POST /api/ranches` - create ranch
- `GET /api/ranches/:id/items` - get placed items for ranch
- `POST /api/ranches/:id/items` - place item on ranch
- `DELETE /api/ranches/:id/items` - remove item from ranch
- `GET /api/parcels/lookup?lat=&lng=` - lookup parcel boundaries from BLM PLSS / Census GIS

## GIS Integration

Server-side parcel boundary lookup queries real public GIS services:
1. **BLM PLSS Quarter Section** (layer 3) - finest granularity, covers western US
2. **BLM PLSS Section** (layer 2) - full section boundaries
3. **Census TIGERweb** - census tract boundaries as fallback
