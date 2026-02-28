import { useRoute, useLocation } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { 
  Box, 
  Card, 
  CardContent, 
  Typography, 
  Button, 
  Paper,
  Divider,
  Grid,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  CircularProgress,
  Tabs,
  Tab,
  useMediaQuery,
  useTheme,
  Chip,
  Skeleton
} from '@mui/material';
import { Add as AddIcon, Remove as RemoveIcon, Home as HomeIcon, Delete as DeleteIcon, PanTool as PanToolIcon, Timeline as RoadIcon, OpenInNew as OpenInNewIcon, WaterDrop as WaterDropIcon, Terrain as TerrainIcon } from '@mui/icons-material';
import { fetchRanch, fetchPlacedItems, placeItem, removeItem, lookupParcel, reverseGeocode, fetchGroundwater, fetchPrecipitation } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import { MapContainer, TileLayer, Marker, Polygon } from 'react-leaflet';
import L from 'leaflet';
import { useMemo, useState, useRef } from 'react';
import type { Ranch, PlacedItem } from '@shared/schema';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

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

function IsometricMap({ ranch, placedItemsData }: { ranch: Ranch, placedItemsData: PlacedItem[] }) {
  const tileSize = 8;
  const GRID_SIZE = 80;
  
  const [rotation, setRotation] = useState(-45);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const [activeTool, setActiveTool] = useState<string>('pan');

  const placeMutation = useMutation({
    mutationFn: (vars: { tileX: number; tileY: number; itemType: string }) =>
      placeItem(ranch.id, vars.tileX, vars.tileY, vars.itemType),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['placedItems', ranch.id] }),
  });

  const removeMutation = useMutation({
    mutationFn: (vars: { tileX: number; tileY: number }) =>
      removeItem(ranch.id, vars.tileX, vars.tileY),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['placedItems', ranch.id] }),
  });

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
        if (boundaries.length > 0) {
          inside = pointInPolygon([lat, lng], boundaries);
        }

        if (!inside) {
          row.push(null); 
          continue;
        }

        let elevation = Math.sin(x * 0.1) * Math.cos(y * 0.15) * 5 + 
                        Math.sin(x * 0.05 + y * 0.05) * 8 +
                        (rng() * 2 - 1);
        
        elevation = Math.max(0, elevation + 8);
        
        let type = 0;
        
        if (elevation < 1.5) {
            type = 1;
            elevation = 1;
        } else {
            const noiseRoad = Math.sin(x * 0.1 + y * 0.1);
            if (noiseRoad > 0.9 && noiseRoad < 0.95 && type === 0) type = 3;
            if (type === 0 && elevation > 3 && elevation < 10 && rng() > 0.9) type = 2;
        }
        
        row.push({
            type,
            elevation: Math.floor(elevation),
            baseColor: elevation > 12 ? '#5d8a5e' : (elevation > 8 ? '#497f4a' : '#3d7f3e')
        });
      }
      result.push(row);
    }
    return result;
  }, [ranch.id, minLat, maxLat, minLng, maxLng]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.min(Math.max(0.5, prev + zoomDelta), 3));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeTool === 'pan') {
      setIsDragging(true);
      dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(-45);
  };

  const handleTileClick = (x: number, y: number, cellType: number) => {
    if (activeTool === 'pan' || cellType === 1) return;
    
    if (activeTool === 'eraser') {
      removeMutation.mutate({ tileX: x, tileY: y });
    } else {
      placeMutation.mutate({ tileX: x, tileY: y, itemType: activeTool });
    }
  };

  return (
    <Box 
      sx={{ 
        width: '100%', 
        height: '100%', 
        backgroundColor: '#1a3a1a', 
        overflow: 'hidden',
        position: 'relative',
        backgroundImage: 'radial-gradient(#112211 1px, transparent 1px)',
        backgroundSize: '20px 20px',
        cursor: activeTool === 'pan' ? (isDragging ? 'grabbing' : 'grab') : 'crosshair'
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      
      {/* Compass */}
      <Box sx={{
        position: 'absolute',
        top: 20,
        left: 20,
        zIndex: 10,
        width: 60,
        height: 60,
        backgroundColor: 'rgba(195, 199, 203, 0.8)',
        border: '2px solid #404040',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '2px 2px 5px rgba(0,0,0,0.5)'
      }}>
        <Box sx={{
          position: 'relative',
          width: '100%',
          height: '100%',
          transform: `rotate(${rotation + 45}deg)`,
          transition: 'transform 0.3s ease'
        }}>
          <Typography sx={{ position: 'absolute', top: 2, left: '50%', transform: 'translateX(-50%)', fontWeight: 'bold', color: '#c00', fontSize: '0.8rem', fontFamily: '"VT323", monospace' }}>N</Typography>
          <Typography sx={{ position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>S</Typography>
          <Typography sx={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>E</Typography>
          <Typography sx={{ position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>W</Typography>
          <Box sx={{
            position: 'absolute',
            top: '20%',
            left: 'calc(50% - 2px)',
            width: 4,
            height: '30%',
            backgroundColor: '#c00',
            clipPath: 'polygon(50% 0, 100% 100%, 0 100%)'
          }} />
          <Box sx={{
            position: 'absolute',
            bottom: '20%',
            left: 'calc(50% - 2px)',
            width: 4,
            height: '30%',
            backgroundColor: '#404040',
            clipPath: 'polygon(0 0, 100% 0, 50% 100%)'
          }} />
        </Box>
      </Box>

      {/* Toolbox */}
      <Box sx={{
        position: 'absolute',
        bottom: 20,
        left: 20,
        zIndex: 10,
        backgroundColor: 'rgba(195, 199, 203, 0.9)',
        border: '2px solid #404040',
        p: 1
      }}>
        <Typography variant="caption" fontFamily='"VT323", monospace' display="block" mb={0.5}>
          CONSTRUCTION TOOLBOX
        </Typography>
        <ToggleButtonGroup
          value={activeTool}
          exclusive
          onChange={(_, val) => { if(val) setActiveTool(val) }}
          size="small"
          sx={{ backgroundColor: '#dfdfdf' }}
        >
          <ToggleButton value="pan" title="Pan Map" data-testid="tool-pan">
            <PanToolIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="house" title="Build House" data-testid="tool-house">
            <HomeIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="road" title="Build Road" data-testid="tool-road">
            <RoadIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="eraser" title="Demolish" data-testid="tool-eraser">
            <DeleteIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* Controls HUD */}
      <Box sx={{ 
        position: 'absolute', 
        top: 10, 
        right: 10, 
        zIndex: 10, 
        display: 'flex', 
        flexDirection: 'column',
        gap: 1,
        backgroundColor: 'rgba(195, 199, 203, 0.8)',
        border: '2px solid #404040',
        p: 1
      }}>
        <Typography variant="caption" fontFamily='"VT323", monospace' textAlign="center">
          ZOOM: {Math.round(zoom * 100)}%
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
          <IconButton size="small" onClick={() => setZoom(z => Math.min(3, z + 0.2))} sx={{ backgroundColor: '#dfdfdf', border: '1px solid #404040', borderRadius: 0 }}>
            <AddIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={() => setZoom(z => Math.max(0.5, z - 0.2))} sx={{ backgroundColor: '#dfdfdf', border: '1px solid #404040', borderRadius: 0 }}>
            <RemoveIcon fontSize="small" />
          </IconButton>
        </Box>
        <Divider sx={{ borderColor: '#404040', my: 0.5 }} />
        <Typography variant="caption" fontFamily='"VT323", monospace' textAlign="center">
          ROTATE
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r - 45)}>&#8634;</Button>
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r + 45)}>&#8635;</Button>
        </Box>
        <Button size="small" onClick={resetView} sx={{ mt: 1, fontSize: '0.7rem' }}>Reset View</Button>
      </Box>

      {/* Panning Container */}
      <Box sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `translate(${pan.x}px, ${pan.y}px)`
      }}>
        <Box sx={{
          transform: `scale(${zoom}) rotateX(60deg) rotateZ(${rotation}deg)`,
          transformStyle: 'preserve-3d',
          width: tileSize * GRID_SIZE,
          height: tileSize * GRID_SIZE,
          position: 'relative',
          transition: isDragging ? 'none' : 'transform 0.3s ease'
        }}>
          {grid.map((row, y) => (
            row.map((cell, x) => {
              if (cell === null) return null;

              const placed = placedItemsMap[`${x}-${y}`];

              return (
                <Box
                  key={`${x}-${y}`}
                  onClick={() => handleTileClick(x, y, cell.type)}
                  sx={{
                    position: 'absolute',
                    width: tileSize,
                    height: tileSize,
                    left: x * tileSize,
                    top: y * tileSize,
                    backgroundColor: 
                      placed === 'road' ? '#8b7355' :
                      cell.type === 1 ? '#4a90e2' :
                      cell.type === 3 ? '#8b7355' :
                      cell.baseColor,
                    
                    transform: `translateZ(${cell.elevation * 2}px)`,
                    transformStyle: 'preserve-3d',
                    boxShadow: 'inset 0 0 2px rgba(0,0,0,0.3)',
                    
                    '&:hover': activeTool !== 'pan' ? {
                      outline: '1px solid rgba(255,255,255,0.6)',
                      zIndex: 100
                    } : {},
                  }}
                >
                  {cell.type !== 1 && (
                    <Box sx={{
                      position: 'absolute',
                      width: '100%',
                      height: `${cell.elevation * 2 + 10}px`,
                      background: '#5a3d24',
                      bottom: 0,
                      left: 0,
                      transformOrigin: 'bottom',
                      transform: 'rotateX(-90deg)',
                    }} />
                  )}
                  {cell.type !== 1 && (
                    <Box sx={{
                      position: 'absolute',
                      width: `${cell.elevation * 2 + 10}px`,
                      height: '100%',
                      background: '#4a3018',
                      top: 0,
                      right: 0,
                      transformOrigin: 'right',
                      transform: 'rotateY(90deg)',
                    }} />
                  )}

                  {placed === 'house' && (
                    <Box sx={{
                      position: 'absolute',
                      width: tileSize * 2,
                      height: tileSize * 2,
                      backgroundColor: '#e0e0e0',
                      bottom: 0,
                      left: 0,
                      transform: 'translateZ(0px)',
                      transformStyle: 'preserve-3d',
                      zIndex: 5,
                      boxShadow: 'inset -2px -2px 0px rgba(0,0,0,0.2)'
                    }}>
                      <Box sx={{
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        backgroundColor: '#a33',
                        transform: 'translateZ(10px)',
                        border: '1px solid rgba(0,0,0,0.5)'
                      }} />
                      <Box sx={{
                        position: 'absolute',
                        width: '100%',
                        height: '10px',
                        backgroundColor: '#ccc',
                        bottom: 0,
                        left: 0,
                        transformOrigin: 'bottom',
                        transform: 'rotateX(-90deg)',
                        border: '1px solid rgba(0,0,0,0.2)'
                      }} />
                      <Box sx={{
                        position: 'absolute',
                        width: '10px',
                        height: '100%',
                        backgroundColor: '#bbb',
                        top: 0,
                        right: 0,
                        transformOrigin: 'right',
                        transform: 'rotateY(90deg)',
                        border: '1px solid rgba(0,0,0,0.2)'
                      }} />
                    </Box>
                  )}

                  {cell.type === 2 && placed !== 'house' && placed !== 'road' && (
                    <Box sx={{
                      position: 'absolute',
                      width: tileSize * 0.8,
                      height: tileSize * 2.5,
                      backgroundColor: '#1a4314',
                      bottom: '50%',
                      left: '10%',
                      transform: `rotateX(-90deg) rotateY(${-rotation}deg)`,
                      transformOrigin: 'bottom center',
                      boxShadow: 'inset -2px 0 4px rgba(0,0,0,0.5)',
                      transition: isDragging ? 'none' : 'transform 0.3s ease',
                      zIndex: 2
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

  if (ranchLoading || !ranch) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const storedBoundaries = (ranch.boundaries as number[][] | null) || [];
  const gisBoundaries = parcelData?.boundaries || [];
  const boundaries = gisBoundaries.length >= 3 ? gisBoundaries : storedBoundaries;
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
          <span>TOPOGRAPHIC DATA LOADED</span>
        </Box>
        <Box sx={{ flexGrow: 1, width: '100%', position: 'relative' }}>
          <IsometricMap ranch={ranch} placedItemsData={placedItemsData} />
        </Box>
      </Paper>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h5" gutterBottom color="primary">
            Historic Precipitation
          </Typography>
          <Typography variant="caption" display="block" color="text.secondary" mb={1}>
            Source: Open-Meteo Historical Weather API ({precipData?.length || 0} years)
          </Typography>
          <Divider sx={{ my: 1 }} />
          {precipLoading ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 4, justifyContent: 'center' }}>
              <CircularProgress size={20} />
              <Typography variant="body2" fontFamily='"VT323", monospace'>Fetching precipitation records...</Typography>
            </Box>
          ) : precipData && precipData.length > 0 ? (
            <Box sx={{ height: 250, width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={precipData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#808080" />
                  <XAxis dataKey="year" stroke="#000" fontSize={11} />
                  <YAxis stroke="#000" unit='"' />
                  <RechartsTooltip 
                    contentStyle={{ 
                      backgroundColor: '#c3c7cb', 
                      border: '2px solid',
                      borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                      borderRadius: 0
                    }}
                    formatter={(value: number) => [`${value}"`, 'Precipitation']}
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
        </CardContent>
      </Card>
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

      <Card sx={{ mb: 3 }}>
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
          <Box sx={{ height: '200px', width: '100%', border: '2px solid #404040' }}>
            <MapContainer 
              center={[ranch.lat, ranch.lng]} 
              zoom={boundaries.length >= 3 ? 15 : 13} 
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
              {boundaries.length >= 3 ? (
                <Polygon 
                  positions={boundaries as [number, number][]} 
                  pathOptions={{ color: '#ffeb3b', weight: 3, fillColor: '#ffeb3b', fillOpacity: 0.2 }} 
                />
              ) : (
                <Marker position={[ranch.lat, ranch.lng]} />
              )}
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
            <Box sx={{ mt: 1, p: 0.5, backgroundColor: '#a5b5a5', border: '1px solid #808080' }}>
              <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="0.85rem" display="block" data-testid="text-parcel-source">
                GIS Source: {parcelData.source}
              </Typography>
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
                                {well.siteCode}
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
              <Tab icon={<TerrainIcon />} iconPosition="start" label="Ranch" data-testid="tab-ranch" />
              <Tab icon={<WaterDropIcon />} iconPosition="start" label="Details" data-testid="tab-details" />
            </Tabs>
          </Paper>
          {mobileTab === 0 && ranchTabContent}
          {mobileTab === 1 && detailsTabContent}
        </>
      ) : (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 8 }}>
            {ranchTabContent}
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            {detailsTabContent}
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
