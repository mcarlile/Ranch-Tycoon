import { useRoute, useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { 
  Box, 
  Card, 
  CardContent, 
  Typography, 
  Button, 
  Paper,
  Divider,
  Grid,
  CircularProgress,
  Tabs,
  Tab,
  useMediaQuery,
  useTheme,
  Chip,
  Skeleton,
  Select,
  MenuItem,
  FormControl,
  InputLabel
} from '@mui/material';
import { OpenInNew as OpenInNewIcon, WaterDrop as WaterDropIcon, Terrain as TerrainIcon, SportsEsports as GamepadIcon } from '@mui/icons-material';
import { fetchRanch, fetchPlacedItems, lookupParcel, reverseGeocode, fetchGroundwater, fetchPrecipitation, fetchElevation, fetchElevationStats, fetchTaxHistory, fetchTemperature } from '@/lib/api';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { MapContainer, TileLayer, Marker, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useMemo, useState, useEffect } from 'react';
import type { Ranch, PlacedItem } from '@shared/schema';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

function MapBoundsUpdater({ boundaries, center }: { boundaries: number[][]; center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (boundaries.length >= 3) {
      const latLngs = boundaries.map(([lat, lng]) => L.latLng(lat, lng));
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
    } else {
      map.setView(center, 13);
    }
  }, [map, boundaries, center]);
  return null;
}

function pointInPolygon(point: number[], vs: number[][]) {
    let x = point[0], y = point[1];
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        let xi = vs[i][0], yi = vs[i][1];
        let xj = vs[j][0], yj = vs[j][1];
        let intersect = ((yi > y) !== (yj > y))
            && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function mulberry32(a: number) {
    return function() {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
}

function IsometricPreview({ ranch, placedItemsData }: { ranch: Ranch, placedItemsData: PlacedItem[] }) {
  const tileSize = 8;
  const GRID_SIZE = 80;
  const rotation = -45;
  const zoom = 0.85;

  const placedItemsMap = useMemo(() => {
    const map: Record<string, string> = {};
    placedItemsData.forEach(item => {
      map[`${item.tileX}-${item.tileY}`] = item.itemType;
    });
    return map;
  }, [placedItemsData]);

  const boundaries = (ranch.boundaries as number[][] | null) || [];
  
  let minLat = Infinity, maxLat = -Infinity;
  let minLng = Infinity, maxLng = -Infinity;

  if (boundaries.length > 0) {
    boundaries.forEach((p: number[]) => {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
    });
  } else {
    minLat = ranch.lat - 0.01; maxLat = ranch.lat + 0.01;
    minLng = ranch.lng - 0.01; maxLng = ranch.lng + 0.01;
  }

  const grid = useMemo(() => {
    const seedNum = Math.floor((ranch.lat + ranch.lng) * 100000);
    const rng = mulberry32(seedNum);
    const result = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      const row = [];
      for (let x = 0; x < GRID_SIZE; x++) {
        const lat = minLat + (y / (GRID_SIZE - 1)) * (maxLat - minLat);
        const lng = minLng + (x / (GRID_SIZE - 1)) * (maxLng - minLng);
        let inside = true;
        if (boundaries.length > 0) inside = pointInPolygon([lat, lng], boundaries);
        if (!inside) { row.push(null); continue; }
        let elevation = Math.sin(x * 0.1) * Math.cos(y * 0.15) * 5 + Math.sin(x * 0.05 + y * 0.05) * 8 + (rng() * 2 - 1);
        elevation = Math.max(0, elevation + 8);
        let type = 0;
        if (elevation < 1.5) { type = 1; elevation = 1; } else {
          const noiseRoad = Math.sin(x * 0.1 + y * 0.1);
          if (noiseRoad > 0.9 && noiseRoad < 0.95 && type === 0) type = 3;
          if (type === 0 && elevation > 3 && elevation < 10 && rng() > 0.9) type = 2;
        }
        row.push({ type, elevation: Math.floor(elevation), baseColor: elevation > 12 ? '#5d8a5e' : (elevation > 8 ? '#497f4a' : '#3d7f3e') });
      }
      result.push(row);
    }
    return result;
  }, [ranch.id, minLat, maxLat, minLng, maxLng]);

  return (
    <Box 
      sx={{ 
        width: '100%', height: '100%', backgroundColor: '#1a3a1a', overflow: 'hidden', position: 'relative',
        backgroundImage: 'radial-gradient(#112211 1px, transparent 1px)', backgroundSize: '20px 20px',
        pointerEvents: 'none',
      }}
    >
      <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Box sx={{
          transform: `scale(${zoom}) rotateX(60deg) rotateZ(${rotation}deg)`,
          transformStyle: 'preserve-3d',
          width: tileSize * GRID_SIZE, height: tileSize * GRID_SIZE,
          position: 'relative',
        }}>
          {grid.map((row, y) => (
            row.map((cell, x) => {
              if (cell === null) return null;
              const placed = placedItemsMap[`${x}-${y}`];
              return (
                <Box key={`${x}-${y}`}
                  sx={{
                    position: 'absolute', width: tileSize, height: tileSize, left: x * tileSize, top: y * tileSize,
                    backgroundColor: placed === 'road' ? '#8b7355' : cell.type === 1 ? '#4a90e2' : cell.type === 3 ? '#8b7355' : cell.baseColor,
                    transform: `translateZ(${cell.elevation * 2}px)`, transformStyle: 'preserve-3d',
                    boxShadow: 'inset 0 0 2px rgba(0,0,0,0.3)',
                  }}>
                  {cell.type !== 1 && (<Box sx={{ position: 'absolute', width: '100%', height: `${cell.elevation * 2 + 10}px`, background: '#5a3d24', bottom: 0, left: 0, transformOrigin: 'bottom', transform: 'rotateX(-90deg)' }} />)}
                  {cell.type !== 1 && (<Box sx={{ position: 'absolute', width: `${cell.elevation * 2 + 10}px`, height: '100%', background: '#4a3018', top: 0, right: 0, transformOrigin: 'right', transform: 'rotateY(90deg)' }} />)}
                  {placed === 'house' && (
                    <Box sx={{ position: 'absolute', width: tileSize * 2, height: tileSize * 2, backgroundColor: '#e0e0e0', bottom: 0, left: 0, transform: 'translateZ(0px)', transformStyle: 'preserve-3d', zIndex: 5, boxShadow: 'inset -2px -2px 0px rgba(0,0,0,0.2)' }}>
                      <Box sx={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: '#a33', transform: 'translateZ(10px)', border: '1px solid rgba(0,0,0,0.5)' }} />
                      <Box sx={{ position: 'absolute', width: '100%', height: '10px', backgroundColor: '#ccc', bottom: 0, left: 0, transformOrigin: 'bottom', transform: 'rotateX(-90deg)', border: '1px solid rgba(0,0,0,0.2)' }} />
                      <Box sx={{ position: 'absolute', width: '10px', height: '100%', backgroundColor: '#bbb', top: 0, right: 0, transformOrigin: 'right', transform: 'rotateY(90deg)', border: '1px solid rgba(0,0,0,0.2)' }} />
                    </Box>
                  )}
                  {cell.type === 2 && placed !== 'house' && placed !== 'road' && (
                    <Box sx={{
                      position: 'absolute', width: tileSize * 0.8, height: tileSize * 2.5,
                      backgroundColor: '#1a4314', bottom: '50%', left: '10%',
                      transform: `rotateX(-90deg) rotateY(${-rotation}deg)`,
                      transformOrigin: 'bottom center', boxShadow: 'inset -2px 0 4px rgba(0,0,0,0.5)', zIndex: 2
                    }} />
                  )}
                </Box>
              );
            })
          ))}
        </Box>
      </Box>
    </Box>
  );
}


export default function RanchDetail() {
  const [, params] = useRoute('/ranch/:id');
  const [, setLocation] = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileTab, setMobileTab] = useState(0);
  const [ranchTabLoaded, setRanchTabLoaded] = useState(false);
  
  const ranchId = parseInt(params?.id || '0');

  const { data: ranch, isLoading: ranchLoading } = useQuery<Ranch>({
    queryKey: ['ranch', ranchId],
    queryFn: () => fetchRanch(ranchId),
    enabled: ranchId > 0,
  });

  const { data: placedItemsData = [] } = useQuery<PlacedItem[]>({
    queryKey: ['placedItems', ranchId],
    queryFn: () => fetchPlacedItems(ranchId),
    enabled: ranchId > 0,
  });

  const { data: parcelData, isLoading: parcelLoading } = useQuery({
    queryKey: ['parcel', ranch?.lat, ranch?.lng],
    queryFn: () => lookupParcel(ranch!.lat, ranch!.lng),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  const { data: geoData, isLoading: geoLoading } = useQuery({
    queryKey: ['geo', ranch?.lat, ranch?.lng],
    queryFn: () => reverseGeocode(ranch!.lat, ranch!.lng),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  const { data: groundwaterData, isLoading: gwLoading } = useQuery({
    queryKey: ['groundwater', ranch?.lat, ranch?.lng],
    queryFn: () => fetchGroundwater(ranch!.lat, ranch!.lng, 5),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  const { data: precipData, isLoading: precipLoading } = useQuery({
    queryKey: ['precipitation', ranch?.lat, ranch?.lng],
    queryFn: () => fetchPrecipitation(ranch!.lat, ranch!.lng, 30),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  const { data: elevationData, isLoading: elevLoading } = useQuery({
    queryKey: ['elevation', ranch?.lat, ranch?.lng],
    queryFn: () => fetchElevation(ranch!.lat, ranch!.lng),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  const resolvedBoundaries = useMemo(() => {
    const stored = (ranch?.boundaries as number[][] | null) || [];
    const gis = parcelData?.boundaries || [];
    return gis.length >= 3 ? gis : stored;
  }, [ranch?.boundaries, parcelData?.boundaries]);

  const { data: elevStats, isLoading: elevStatsLoading } = useQuery({
    queryKey: ['elevationStats', ranch?.id, resolvedBoundaries.length],
    queryFn: () => fetchElevationStats(resolvedBoundaries),
    enabled: !!ranch && resolvedBoundaries.length >= 3 && !parcelLoading,
    staleTime: Infinity,
    retry: 1,
  });

  const taxCounty = geoData?.county || ranch?.county || "";
  const taxState = geoData?.state || ranch?.state || "";
  const taxApn = ranch?.apn || parcelData?.parcelId || "";

  const { data: taxData, isLoading: taxLoading, error: taxError } = useQuery({
    queryKey: ['taxHistory', taxApn, taxCounty],
    queryFn: () => fetchTaxHistory(taxApn, taxCounty, taxState),
    enabled: !!ranch && !!taxApn && taxApn.length > 0,
    staleTime: Infinity,
    retry: 1,
  });

  const currentYear = new Date().getFullYear();
  const [tempRange, setTempRange] = useState('10');
  const tempEndYear = currentYear - 1;
  const tempStartYear = tempEndYear - parseInt(tempRange) + 1;

  const { data: tempData, isLoading: tempLoading } = useQuery({
    queryKey: ['temperature', ranch?.lat, ranch?.lng, tempStartYear, tempEndYear],
    queryFn: () => fetchTemperature(ranch!.lat, ranch!.lng, tempStartYear, tempEndYear),
    enabled: !!ranch,
    staleTime: Infinity,
    retry: 1,
  });

  if (ranchLoading || !ranch) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const boundaries = resolvedBoundaries;
  const googleMapsUrl = `https://www.google.com/maps?q=${ranch.lat},${ranch.lng}`;

  const avgWellDepth = groundwaterData?.wells?.length
    ? (groundwaterData.wells.reduce((sum, w) => sum + (w.wellDepth || 0), 0) / groundwaterData.wells.filter(w => w.wellDepth).length)
    : null;

  const avgStaticLevel = groundwaterData?.wells?.length
    ? (() => {
        const allMeasurements = groundwaterData.wells.flatMap(w => w.measurements);
        if (allMeasurements.length === 0) return null;
        return allMeasurements.reduce((sum, m) => sum + m.depthFt, 0) / allMeasurements.length;
      })()
    : null;

  const ranchTabContent = (
    <>
      <Paper sx={{ height: { xs: '400px', md: '600px' }, p: 0.5, mb: 3, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ 
          backgroundColor: '#404040', 
          color: '#fff', 
          p: 1, 
          fontFamily: '"VT323", monospace',
          display: 'flex',
          justifyContent: 'space-between',
          borderBottom: '2px solid #808080',
          fontSize: { xs: '0.75rem', sm: '1rem' }
        }}>
          <span>VIRTUAL ISOMETRIC PROPERTY VIEW</span>
          <span>PREVIEW MODE</span>
        </Box>
        <Box sx={{ flexGrow: 1, width: '100%', position: 'relative' }}>
          <IsometricPreview ranch={ranch} placedItemsData={placedItemsData} />
          <Box sx={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
            p: 2, display: 'flex', justifyContent: 'center', alignItems: 'center',
            pointerEvents: 'auto',
          }}>
            <Button
              data-testid="button-enter-tycoon"
              variant="contained"
              size="large"
              startIcon={<GamepadIcon />}
              onClick={() => setLocation(`/ranch/${ranch.id}/tycoon`)}
              sx={{
                fontFamily: '"VT323", monospace',
                fontSize: '1.3rem',
                px: 4, py: 1,
                backgroundColor: '#2e7d32',
                border: '2px solid',
                borderColor: '#4caf50 #1b5e20 #1b5e20 #4caf50',
                '&:hover': { backgroundColor: '#388e3c' },
                textTransform: 'none',
                letterSpacing: 1,
              }}
            >
              Enter Tycoon Mode
            </Button>
          </Box>
        </Box>
      </Paper>

    </>
  );

  const detailsTabContent = (
    <>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h5" gutterBottom color="primary">
            Property Metadata
          </Typography>
          <Divider sx={{ my: 1 }} />
          <Box sx={{ my: 2 }}>
            <Typography variant="overline" color="text.secondary">List Price</Typography>
            <Typography variant="h4" fontFamily='"VT323", monospace' data-testid="text-price">{ranch.priceStr}</Typography>
          </Box>
          <Box sx={{ my: 2 }}>
            <Typography variant="overline" color="text.secondary">Total Acres</Typography>
            <Typography variant="h4" fontFamily='"VT323", monospace' data-testid="text-acres">{ranch.acres} AC</Typography>
          </Box>

          <Divider sx={{ my: 2 }} />

          {geoLoading ? (
            <Box sx={{ my: 2 }}>
              <Skeleton variant="text" width="60%" />
              <Skeleton variant="text" width="80%" />
              <Skeleton variant="text" width="50%" />
            </Box>
          ) : geoData ? (
            <>
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">Nearest Town</Typography>
                <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-nearest-town">{geoData.nearestTown}</Typography>
              </Box>
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">County</Typography>
                <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-county">{geoData.county}</Typography>
              </Box>
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">State / Country</Typography>
                <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-state-country">
                  {geoData.state}, {geoData.country}
                </Typography>
              </Box>
              {geoData.postcode && (
                <Box sx={{ my: 2 }}>
                  <Typography variant="overline" color="text.secondary">Postal Code</Typography>
                  <Typography variant="body1" fontFamily='"VT323", monospace' data-testid="text-postcode">{geoData.postcode}</Typography>
                </Box>
              )}
            </>
          ) : null}

          <Divider sx={{ my: 2 }} />

          {elevLoading ? (
            <Box sx={{ my: 2 }}>
              <Skeleton variant="text" width="40%" />
              <Skeleton variant="text" width="60%" />
            </Box>
          ) : elevationData && elevationData.elevationFt > 0 ? (
            <>
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">Elevation (Center)</Typography>
                <Typography variant="h5" fontFamily='"VT323", monospace' data-testid="text-elevation">
                  {elevationData.elevationFt.toLocaleString()} ft
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  ({elevationData.elevationM.toLocaleString()} m) · Source: {elevationData.source}
                </Typography>
              </Box>
            </>
          ) : null}

          {elevStatsLoading ? (
            <Box sx={{ my: 2 }}>
              <Skeleton variant="text" width="60%" />
              <Skeleton variant="rectangular" height={60} />
            </Box>
          ) : elevStats ? (
            <Box sx={{ my: 2 }}>
              <Typography variant="overline" color="text.secondary">Terrain Relief</Typography>
              <Grid container spacing={1} sx={{ mt: 0.5 }}>
                <Grid size={{ xs: 4 }}>
                  <Paper variant="outlined" sx={{ p: 1, textAlign: 'center', bgcolor: 'rgba(76,175,80,0.08)' }}>
                    <Typography variant="caption" color="text.secondary">High</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-elev-high" color="success.main">
                      {elevStats.high.toLocaleString()}'
                    </Typography>
                  </Paper>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <Paper variant="outlined" sx={{ p: 1, textAlign: 'center', bgcolor: 'rgba(33,150,243,0.08)' }}>
                    <Typography variant="caption" color="text.secondary">Low</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-elev-low" color="info.main">
                      {elevStats.low.toLocaleString()}'
                    </Typography>
                  </Paper>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <Paper variant="outlined" sx={{ p: 1, textAlign: 'center', bgcolor: 'rgba(255,152,0,0.08)' }}>
                    <Typography variant="caption" color="text.secondary">Drop</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-elev-relief" color="warning.main">
                      {elevStats.relief.toLocaleString()}'
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                {elevStats.samples} sample points · {elevStats.source}
              </Typography>
            </Box>
          ) : null}

          {ranch.drivingDistance && (
            <Box sx={{ my: 2 }}>
              <Typography variant="overline" color="text.secondary">Closest International Airport</Typography>
              <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-driving-distance">
                {ranch.drivingDistance}
              </Typography>
            </Box>
          )}

          <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Button 
              data-testid="button-view-listing"
              variant="contained" 
              color="primary" 
              fullWidth 
              onClick={() => window.open(ranch.mlsLink, '_blank')}
            >
              View Original Listing
            </Button>
            <Button 
              data-testid="button-view-google-maps"
              variant="outlined" 
              color="primary" 
              fullWidth 
              endIcon={<OpenInNewIcon />}
              onClick={() => window.open(googleMapsUrl, '_blank')}
            >
              View in Google Maps
            </Button>
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ mb: 3, position: 'relative', zIndex: 0, isolation: 'isolate' }}>
        <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
            <Typography variant="subtitle2" fontFamily='"VT323", monospace' fontSize="1.2rem">LOCATION</Typography>
            <Button
              data-testid="button-google-maps"
              size="small"
              variant="outlined"
              endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
              onClick={() => window.open(googleMapsUrl, '_blank')}
              sx={{ fontFamily: '"VT323", monospace', fontSize: '0.85rem', py: 0, textTransform: 'none' }}
            >
              Google Maps
            </Button>
          </Box>
          <Box sx={{ height: '250px', width: '100%', border: '2px solid #404040' }}>
            <MapContainer 
              center={[ranch.lat, ranch.lng]} 
              zoom={13} 
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
              <MapBoundsUpdater boundaries={boundaries} center={[ranch.lat, ranch.lng]} />
              {boundaries.length >= 3 && (
                <Polygon 
                  positions={boundaries as [number, number][]} 
                  pathOptions={{ color: '#ff5722', weight: 3, fillColor: '#ffeb3b', fillOpacity: 0.15, dashArray: '8 4' }} 
                />
              )}
              <Marker position={[ranch.lat, ranch.lng]} />
            </MapContainer>
          </Box>
          {parcelLoading && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
              <CircularProgress size={12} />
              <Typography variant="caption" color="text.secondary" fontFamily='"VT323", monospace'>
                Querying county GIS records...
              </Typography>
            </Box>
          )}
          {parcelData && parcelData.source !== 'none' && (
            <Box sx={{ mt: 1, p: 1, backgroundColor: '#a5b5a5', border: '1px solid #808080' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="0.85rem" data-testid="text-parcel-source">
                  GIS Source: {parcelData.source}
                </Typography>
                {parcelData.sourceUrl && (
                  <Button
                    data-testid="link-parcel-source"
                    component="a"
                    href={parcelData.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="small"
                    variant="text"
                    sx={{ 
                      minWidth: 0, 
                      p: '0 4px', 
                      fontFamily: '"VT323", monospace', 
                      fontSize: '0.8rem',
                      textTransform: 'none',
                      lineHeight: 1.2,
                    }}
                    endIcon={<OpenInNewIcon sx={{ fontSize: '0.75rem !important' }} />}
                  >
                    View Service
                  </Button>
                )}
              </Box>
              {parcelData.parcelId && (
                <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="0.85rem" display="block" data-testid="text-parcel-id">
                  Parcel ID: {parcelData.parcelId}
                </Typography>
              )}
              {parcelData.owner && (
                <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="0.85rem" display="block">
                  Owner: {parcelData.owner}
                </Typography>
              )}
              {parcelData.address && (
                <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="0.85rem" display="block">
                  Situs: {parcelData.address}
                </Typography>
              )}
            </Box>
          )}
          {parcelData && parcelData.source === 'none' && (
            <Typography variant="caption" color="text.secondary" fontFamily='"VT323", monospace' sx={{ mt: 0.5, display: 'block' }}>
              No parcel boundary found in public GIS records
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            {ranch.lat.toFixed(6)}, {ranch.lng.toFixed(6)}
          </Typography>
        </CardContent>
      </Card>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h5" gutterBottom color="secondary">
            Water Report
          </Typography>
          <Divider sx={{ my: 1 }} />
          
          <Box sx={{ my: 2 }}>
            <Typography variant="overline" color="text.secondary">Water Rights</Typography>
            <Typography variant="body1" fontWeight="500" data-testid="text-water-rights">{ranch.waterRights}</Typography>
          </Box>

          <Paper elevation={0} sx={{ p: 2, backgroundColor: '#a5b5a5', border: '1px solid #404040', mb: 2, position: 'relative', zIndex: 0, isolation: 'isolate' }}>
            <Typography variant="subtitle2" gutterBottom fontFamily='"VT323", monospace' fontSize="1.2rem">
              HISTORIC PRECIPITATION
            </Typography>
            <Typography variant="caption" display="block" color="text.secondary" mb={1}>
              Source: Open-Meteo Historical Weather API ({precipData?.length || 0} years)
            </Typography>
            {precipLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 4, justifyContent: 'center' }}>
                <CircularProgress size={20} />
                <Typography variant="body2" fontFamily='"VT323", monospace'>Fetching precipitation records...</Typography>
              </Box>
            ) : precipData && precipData.length > 0 ? (
              <Box sx={{ height: 200, width: '100%', position: 'relative', zIndex: 0, overflow: 'hidden' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={precipData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#808080" />
                    <XAxis dataKey="year" stroke="#000" fontSize={10} />
                    <YAxis stroke="#000" unit='"' />
                    <RechartsTooltip 
                      contentStyle={{ 
                        backgroundColor: '#c3c7cb', 
                        border: '2px solid',
                        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                        borderRadius: 0
                      }}
                      formatter={(value: number) => [`${value}"`, 'Precipitation']}
                      wrapperStyle={{ zIndex: 10 }}
                    />
                    <Bar dataKey="inches" fill="#2d5f2e" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                No precipitation data available for this location.
              </Typography>
            )}
          </Paper>

          <Paper elevation={0} sx={{ p: 2, backgroundColor: '#a5b5a5', border: '1px solid #404040', mb: 2, position: 'relative', zIndex: 0, isolation: 'isolate' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
              <Typography variant="subtitle2" fontFamily='"VT323", monospace' fontSize="1.2rem">
                HISTORIC TEMPERATURE
              </Typography>
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel sx={{ fontSize: '0.75rem', fontFamily: '"VT323", monospace' }}>Time Range</InputLabel>
                <Select
                  data-testid="select-temp-range"
                  value={tempRange}
                  label="Time Range"
                  onChange={(e) => setTempRange(e.target.value)}
                  sx={{ backgroundColor: '#fff', fontSize: '0.85rem', fontFamily: '"VT323", monospace', height: 32, border: '1px solid #404040' }}
                >
                  <MenuItem value="5">5 Years</MenuItem>
                  <MenuItem value="10">10 Years</MenuItem>
                  <MenuItem value="20">20 Years</MenuItem>
                  <MenuItem value="30">30 Years</MenuItem>
                </Select>
              </FormControl>
            </Box>
            <Typography variant="caption" display="block" color="text.secondary" mb={1}>
              Source: Open-Meteo Historical Weather API ({tempStartYear}–{tempEndYear}) · Avg monthly highs & lows (°F)
            </Typography>
            {tempLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 4, justifyContent: 'center' }}>
                <CircularProgress size={20} />
                <Typography variant="body2" fontFamily='"VT323", monospace'>Fetching temperature records...</Typography>
              </Box>
            ) : tempData && tempData.monthly.length > 0 ? (
              <Box sx={{ height: 220, width: '100%', position: 'relative', zIndex: 0, overflow: 'hidden' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={tempData.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#808080" />
                    <XAxis dataKey="month" stroke="#000" fontSize={10} />
                    <YAxis stroke="#000" unit="°" domain={['auto', 'auto']} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#c3c7cb',
                        border: '2px solid',
                        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                        borderRadius: 0
                      }}
                      formatter={(value: number, name: string) => [`${value}°F`, name === 'avgHigh' ? 'Avg High' : 'Avg Low']}
                      wrapperStyle={{ zIndex: 10 }}
                    />
                    <Legend 
                      formatter={(value: string) => value === 'avgHigh' ? 'Avg High' : 'Avg Low'} 
                      wrapperStyle={{ fontFamily: '"VT323", monospace', fontSize: '0.9rem' }}
                    />
                    <Line type="monotone" dataKey="avgHigh" stroke="#d32f2f" strokeWidth={2} dot={{ r: 3 }} name="avgHigh" />
                    <Line type="monotone" dataKey="avgLow" stroke="#1976d2" strokeWidth={2} dot={{ r: 3 }} name="avgLow" />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                No temperature data available for this location.
              </Typography>
            )}
          </Paper>

          <Paper elevation={0} sx={{ p: 2, backgroundColor: '#a5b5a5', border: '1px solid #404040', mb: 2 }}>
            <Typography variant="subtitle2" gutterBottom fontFamily='"VT323", monospace' fontSize="1.2rem">
              USGS NWIS GROUNDWATER DATA
            </Typography>
            <Typography variant="caption" display="block" color="text.secondary" mb={1}>
              Source: USGS National Water Information System | Radius: 5 miles
            </Typography>

            {gwLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
                <CircularProgress size={16} />
                <Typography variant="body2" fontFamily='"VT323", monospace'>Querying USGS water services...</Typography>
              </Box>
            ) : groundwaterData ? (
              <>
                <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                  <Chip 
                    icon={<WaterDropIcon />}
                    label={`${groundwaterData.totalSites} monitoring wells found`}
                    size="small"
                    variant="outlined"
                    data-testid="chip-well-count"
                    sx={{ fontFamily: '"VT323", monospace' }}
                  />
                </Box>

                <Grid container spacing={1} sx={{ mb: 2 }}>
                  <Grid size={{ xs: 6 }}>
                    <Typography variant="caption">Avg Static Water Level</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-static-level">
                      {avgStaticLevel !== null ? `${avgStaticLevel.toFixed(1)} ft` : 'N/A'}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <Typography variant="caption">Avg Well Depth</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace' data-testid="text-total-depth">
                      {avgWellDepth !== null && !isNaN(avgWellDepth) ? `${avgWellDepth.toFixed(0)} ft` : 'N/A'}
                    </Typography>
                  </Grid>
                </Grid>

                {groundwaterData.wells.length > 0 && (
                  <Box sx={{ maxHeight: 200, overflowY: 'auto', border: '1px solid #808080', backgroundColor: '#c3c7cb' }}>
                    <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', fontFamily: '"VT323", monospace' }}>
                      <thead>
                        <tr>
                          <Box component="th" sx={{ p: 0.5, borderBottom: '1px solid #808080', textAlign: 'left' }}>Site</Box>
                          <Box component="th" sx={{ p: 0.5, borderBottom: '1px solid #808080', textAlign: 'left' }}>Name</Box>
                          <Box component="th" sx={{ p: 0.5, borderBottom: '1px solid #808080', textAlign: 'right' }}>Depth (ft)</Box>
                          <Box component="th" sx={{ p: 0.5, borderBottom: '1px solid #808080', textAlign: 'right' }}>Last Level</Box>
                        </tr>
                      </thead>
                      <tbody>
                        {groundwaterData.wells.slice(0, 10).map((well, idx) => {
                          const lastMeasurement = well.measurements[well.measurements.length - 1];
                          return (
                            <tr key={idx}>
                              <Box component="td" sx={{ p: 0.5, borderBottom: '1px solid #ccc' }} data-testid={`text-well-site-${idx}`}>
                                <a
                                  href={`https://waterdata.usgs.gov/nwis/gwlevels?site_no=${well.siteCode}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: '#1565c0', textDecoration: 'underline' }}
                                  data-testid={`link-well-site-${idx}`}
                                >
                                  {well.siteCode}
                                </a>
                              </Box>
                              <Box component="td" sx={{ p: 0.5, borderBottom: '1px solid #ccc', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {well.siteName}
                              </Box>
                              <Box component="td" sx={{ p: 0.5, borderBottom: '1px solid #ccc', textAlign: 'right' }}>
                                {well.wellDepth ? `${well.wellDepth}` : '-'}
                              </Box>
                              <Box component="td" sx={{ p: 0.5, borderBottom: '1px solid #ccc', textAlign: 'right' }}>
                                {lastMeasurement ? `${lastMeasurement.depthFt} ft` : '-'}
                              </Box>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Box>
                  </Box>
                )}

                {groundwaterData.wells.length === 0 && (
                  <Typography variant="body2" color="text.secondary" fontFamily='"VT323", monospace'>
                    No USGS monitoring wells found within 5 miles.
                  </Typography>
                )}
              </>
            ) : null}
          </Paper>
        </CardContent>
      </Card>

      {taxApn && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h5" gutterBottom color="secondary">
              Tax History
            </Typography>
            <Typography variant="caption" display="block" color="text.secondary" mb={1}>
              APN: {taxApn} · Source: Gemini Grounded Search
            </Typography>
            <Divider sx={{ my: 1 }} />

            {taxLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 3, justifyContent: 'center' }}>
                <CircularProgress size={16} />
                <Typography variant="body2" fontFamily='"VT323", monospace'>Searching county tax records...</Typography>
              </Box>
            ) : taxError ? (
              <Paper elevation={0} sx={{ p: 2, backgroundColor: '#f8d7da', border: '1px solid #f5c6cb' }}>
                <Typography variant="body2" fontFamily='"VT323", monospace' color="error" data-testid="text-tax-error">
                  Failed to retrieve tax records: {(taxError as Error).message || 'Gemini could not find tax data for this parcel.'}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  The county tax portal may not be indexed or the APN format may differ from what the assessor uses.
                </Typography>
              </Paper>
            ) : taxData && taxData.length > 0 ? (
              <Box sx={{ overflowX: 'auto', border: '1px solid #808080', backgroundColor: '#c3c7cb' }}>
                <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', fontFamily: '"VT323", monospace' }}>
                  <thead>
                    <tr>
                      <Box component="th" sx={{ p: 1, borderBottom: '2px solid #808080', textAlign: 'left' }}>Year</Box>
                      <Box component="th" sx={{ p: 1, borderBottom: '2px solid #808080', textAlign: 'right' }}>Assessed Value</Box>
                      <Box component="th" sx={{ p: 1, borderBottom: '2px solid #808080', textAlign: 'right' }}>Tax Amount</Box>
                      <Box component="th" sx={{ p: 1, borderBottom: '2px solid #808080', textAlign: 'center' }}>Status</Box>
                    </tr>
                  </thead>
                  <tbody>
                    {taxData.map((record, idx) => (
                      <tr key={idx}>
                        <Box component="td" sx={{ p: 1, borderBottom: '1px solid #ccc' }} data-testid={`text-tax-year-${idx}`}>
                          {record.year}
                        </Box>
                        <Box component="td" sx={{ p: 1, borderBottom: '1px solid #ccc', textAlign: 'right' }} data-testid={`text-tax-assessed-${idx}`}>
                          ${record.assessedValue.toLocaleString()}
                        </Box>
                        <Box component="td" sx={{ p: 1, borderBottom: '1px solid #ccc', textAlign: 'right' }} data-testid={`text-tax-amount-${idx}`}>
                          ${record.taxAmount.toLocaleString()}
                        </Box>
                        <Box component="td" sx={{ p: 1, borderBottom: '1px solid #ccc', textAlign: 'center' }}>
                          <Chip
                            label={record.status}
                            size="small"
                            color={record.status === 'Paid' ? 'success' : record.status === 'Delinquent' ? 'error' : 'default'}
                            variant="outlined"
                            data-testid={`chip-tax-status-${idx}`}
                            sx={{ fontFamily: '"VT323", monospace', fontSize: '0.8rem', height: 22 }}
                          />
                        </Box>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" fontFamily='"VT323", monospace' sx={{ py: 2 }}>
                No tax records found for this parcel.
              </Typography>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 1, sm: 3 }, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ mb: { xs: 1, md: 3 } }}>
        <Button onClick={() => setLocation('/')} sx={{ mb: 1 }} size={isMobile ? 'small' : 'medium'}>
          &lt; Back to Region Map
        </Button>
        <Paper elevation={0} sx={{ p: { xs: 1, sm: 2 }, display: 'inline-block', width: '100%' }}>
          <Typography variant={isMobile ? 'h5' : 'h3'} component="h1" color="primary">
            {ranch.name}
          </Typography>
          <Typography variant={isMobile ? 'body2' : 'subtitle1'} sx={{ mt: 0.5 }}>
            {ranch.description}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1, alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              Contributed by: {ranch.addedBy}
            </Typography>
            {geoData && (
              <Chip 
                size="small" 
                label={`${geoData.nearestTown}, ${geoData.county}`} 
                variant="outlined"
                data-testid="chip-location"
                sx={{ fontFamily: '"VT323", monospace', fontSize: '0.8rem' }}
              />
            )}
          </Box>
        </Paper>
      </Box>

      {isMobile ? (
        <>
          <Paper sx={{ mb: 2, borderBottom: '2px solid #404040' }}>
            <Tabs
              value={mobileTab}
              onChange={(_, v) => setMobileTab(v)}
              variant="fullWidth"
              data-testid="tabs-mobile"
              sx={{
                '& .MuiTab-root': {
                  fontFamily: '"VT323", monospace',
                  fontSize: '1.1rem',
                  minHeight: 48,
                },
                '& .Mui-selected': {
                  backgroundColor: 'rgba(45, 95, 46, 0.1)',
                },
              }}
            >
              <Tab icon={<WaterDropIcon />} iconPosition="start" label="Details" data-testid="tab-details" />
              <Tab icon={<TerrainIcon />} iconPosition="start" label="Ranch" data-testid="tab-ranch" onClick={() => setRanchTabLoaded(true)} />
            </Tabs>
          </Paper>
          {mobileTab === 0 && detailsTabContent}
          {mobileTab === 1 && ranchTabLoaded && ranchTabContent}
        </>
      ) : (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            {detailsTabContent}
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            {ranchTabContent}
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
