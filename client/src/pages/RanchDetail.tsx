import { useRoute, useLocation } from 'wouter';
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
  ToggleButtonGroup
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import HomeIcon from '@mui/icons-material/Home';
import AddRoadIcon from '@mui/icons-material/AddRoad';
import DeleteIcon from '@mui/icons-material/Delete';
import PanToolIcon from '@mui/icons-material/PanTool';
import ExploreIcon from '@mui/icons-material/Explore';
import { MOCK_RANCHES } from '@/lib/mockData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { MapContainer, TileLayer, Marker, Polygon } from 'react-leaflet';
import L from 'leaflet';
import { useMemo, useState, useRef } from 'react';

// Fix Leaflet icon issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Mock historic precip data
const precipData = Array.from({ length: 50 }).map((_, i) => ({
  year: 1974 + i,
  inches: 12 + Math.sin(i) * 5 + Math.random() * 4
}));

// Ray-casting algorithm for point in polygon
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

// Simple seeded random number generator
function mulberry32(a: number) {
    return function() {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
}

function IsometricMap({ ranch }: { ranch: any }) {
  const tileSize = 8;
  const GRID_SIZE = 80;
  
  const [rotation, setRotation] = useState(-45);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // Builder tools
  const [activeTool, setActiveTool] = useState<string>('pan');
  const [placedItems, setPlacedItems] = useState<Record<string, string>>({});

  const boundaries = ranch.boundaries || [];
  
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

  // Generate grid terrain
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
        
        let type = 0; // grass
        
        if (elevation < 1.5) {
            type = 1; // water
            elevation = 1;
        } else {
            const noiseRoad = Math.sin(x * 0.1 + y * 0.1);
            if (noiseRoad > 0.9 && noiseRoad < 0.95 && type === 0) type = 3; // default road
            if (type === 0 && elevation > 3 && elevation < 10 && rng() > 0.9) type = 2; // tree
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
    if (activeTool === 'pan' || cellType === 1) return; // Can't build on water right now

    const key = `${x}-${y}`;
    
    setPlacedItems(prev => {
      const next = { ...prev };
      
      if (activeTool === 'eraser') {
        delete next[key];
      } else {
        // Can build 3x3 houses, etc but for prototype a 1x1 or 2x2 css block works
        next[key] = activeTool;
      }
      return next;
    });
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
      
      {/* Top Left: Compass */}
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
          {/* Compass needle */}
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

      {/* Toolbox HUD (Bottom Left) */}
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
          onChange={(e, val) => { if(val) setActiveTool(val) }}
          size="small"
          sx={{ backgroundColor: '#dfdfdf' }}
        >
          <ToggleButton value="pan" title="Pan Map">
            <PanToolIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="house" title="Build House">
            <HomeIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="road" title="Build Road">
            <AddRoadIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="eraser" title="Demolish">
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
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r - 45)}>↺</Button>
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r + 45)}>↻</Button>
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
        {/* 3D Transform Container */}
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

              const placedItem = placedItems[`${x}-${y}`];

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
                      placedItem === 'road' ? '#8b7355' : // built road
                      cell.type === 1 ? '#4a90e2' : // water
                      cell.type === 3 ? '#8b7355' : // dirt road
                      cell.baseColor, // grass variant
                    
                    transform: `translateZ(${cell.elevation * 2}px)`,
                    transformStyle: 'preserve-3d',
                    boxShadow: 'inset 0 0 2px rgba(0,0,0,0.3)',
                    
                    '&:hover': activeTool !== 'pan' ? {
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        inset: 0,
                        backgroundColor: 'rgba(255,255,255,0.4)',
                        zIndex: 10
                      }
                    } : {},

                    // Dirt walls for cliffs
                    ...(cell.type !== 1 ? {
                      '& > .wall-south': {
                        content: '""',
                        position: 'absolute',
                        width: '100%',
                        height: `${cell.elevation * 2 + 10}px`,
                        background: '#5a3d24',
                        bottom: 0,
                        left: 0,
                        transformOrigin: 'bottom',
                        transform: 'rotateX(-90deg)',
                      },
                      '& > .wall-east': {
                        content: '""',
                        position: 'absolute',
                        width: `${cell.elevation * 2 + 10}px`,
                        height: '100%',
                        background: '#4a3018',
                        top: 0,
                        right: 0,
                        transformOrigin: 'right',
                        transform: 'rotateY(90deg)',
                      }
                    } : {})
                  }}
                >
                  {cell.type !== 1 && <Box className="wall-south" />}
                  {cell.type !== 1 && <Box className="wall-east" />}

                  {/* Built House */}
                  {placedItem === 'house' && (
                    <Box sx={{
                      position: 'absolute',
                      width: tileSize * 2, // span slightly outside
                      height: tileSize * 2,
                      backgroundColor: '#e0e0e0', // house walls
                      bottom: 0,
                      left: 0,
                      transform: 'translateZ(0px)', // sit on ground
                      transformStyle: 'preserve-3d',
                      zIndex: 5,
                      boxShadow: 'inset -2px -2px 0px rgba(0,0,0,0.2)'
                    }}>
                      {/* House Roof */}
                      <Box sx={{
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        backgroundColor: '#a33', // red roof
                        transform: 'translateZ(10px)', // roof height
                        border: '1px solid rgba(0,0,0,0.5)'
                      }} />
                      {/* House South Wall */}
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
                      {/* House East Wall */}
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

                  {/* Natural Tree */}
                  {cell.type === 2 && placedItem !== 'house' && placedItem !== 'road' && (
                    <Box sx={{
                      position: 'absolute',
                      width: tileSize * 0.8,
                      height: tileSize * 2.5,
                      backgroundColor: '#1a4314',
                      bottom: '50%',
                      left: '10%',
                      transform: `rotateX(-90deg) rotateY(${-rotation}deg)`, // Billboard counter-rotation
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
  
  const ranch = MOCK_RANCHES.find(r => r.id === params?.id) || MOCK_RANCHES[0];

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 1, sm: 3 }, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ mb: 3 }}>
        <Button onClick={() => setLocation('/')} sx={{ mb: 2 }}>
          &lt; Back to Region Map
        </Button>
        <Paper elevation={0} sx={{ p: 2, display: 'inline-block', width: '100%' }}>
          <Typography variant="h3" component="h1" color="primary">
            {ranch.name}
          </Typography>
          <Typography variant="subtitle1" sx={{ mt: 1 }}>
            {ranch.description}
          </Typography>
          <Typography variant="caption" sx={{ mt: 1, display: 'block', color: 'text.secondary' }}>
            Contributed by: {ranch.addedBy}
          </Typography>
        </Paper>
      </Box>

      <Grid container spacing={3}>
        {/* Isometric View - Main Focus */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ height: '600px', p: 0.5, mb: 3, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ 
              backgroundColor: '#404040', 
              color: '#fff', 
              p: 1, 
              fontFamily: '"VT323", monospace',
              display: 'flex',
              justifyContent: 'space-between',
              borderBottom: '2px solid #808080'
            }}>
              <span>VIRTUAL ISOMETRIC PROPERTY VIEW</span>
              <span>TOPOGRAPHIC DATA LOADED</span>
            </Box>
            <Box sx={{ flexGrow: 1, width: '100%', position: 'relative' }}>
              <IsometricMap ranch={ranch} />
            </Box>
          </Paper>

          {/* Precipitation Chart */}
          <Card>
            <CardContent>
              <Typography variant="h5" gutterBottom color="primary">
                Historic Precipitation (50 Years)
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Box sx={{ height: 250, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={precipData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#808080" />
                    <XAxis dataKey="year" stroke="#000" />
                    <YAxis stroke="#000" />
                    <RechartsTooltip 
                      contentStyle={{ 
                        backgroundColor: '#c3c7cb', 
                        border: '2px solid',
                        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                        borderRadius: 0
                      }} 
                    />
                    <Bar dataKey="inches" fill="#2d5f2e" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Right Column Data */}
        <Grid item xs={12} md={4}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h5" gutterBottom color="primary">
                Property Metadata
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">List Price</Typography>
                <Typography variant="h4" fontFamily='"VT323", monospace'>{ranch.priceStr}</Typography>
              </Box>
              <Box sx={{ my: 2 }}>
                <Typography variant="overline" color="text.secondary">Total Acres</Typography>
                <Typography variant="h4" fontFamily='"VT323", monospace'>{ranch.acres} AC</Typography>
              </Box>
              <Box sx={{ mt: 3 }}>
                <Button 
                  variant="contained" 
                  color="primary" 
                  fullWidth 
                  onClick={() => window.open(ranch.mlsLink, '_blank')}
                >
                  View Original Listing
                </Button>
              </Box>
            </CardContent>
          </Card>

          {/* Satellite Map Module */}
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
              <Typography variant="subtitle2" gutterBottom fontFamily='"VT323", monospace' fontSize="1.2rem">
                SATELLITE LOCATION
              </Typography>
              <Box sx={{ height: '200px', width: '100%', border: '2px solid #404040' }}>
                <MapContainer 
                  center={[ranch.lat, ranch.lng]} 
                  zoom={13} 
                  style={{ height: '100%', width: '100%' }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  />
                  {ranch.boundaries && ranch.boundaries.length > 0 ? (
                    <Polygon 
                      positions={ranch.boundaries as [number, number][]} 
                      pathOptions={{ color: '#ffeb3b', weight: 3, fillColor: '#ffeb3b', fillOpacity: 0.2 }} 
                    />
                  ) : (
                    <Marker position={[ranch.lat, ranch.lng]} />
                  )}
                </MapContainer>
              </Box>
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
                <Typography variant="body1" fontWeight="500">{ranch.waterRights}</Typography>
              </Box>

              <Paper elevation={0} sx={{ p: 2, backgroundColor: '#a5b5a5', border: '1px solid #404040' }}>
                <Typography variant="subtitle2" gutterBottom fontFamily='"VT323", monospace' fontSize="1.2rem">
                  WELL COMPLETION API PING
                </Typography>
                <Typography variant="caption" display="block" color="text.secondary" mb={1}>
                  Radius: 5 miles from centroid
                </Typography>
                <Grid container spacing={1}>
                  <Grid item xs={6}>
                    <Typography variant="caption">Avg Static Level</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace'>
                      {Math.floor(Math.random() * 100 + 50)} ft
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption">Avg Total Depth</Typography>
                    <Typography variant="h6" fontFamily='"VT323", monospace'>
                      {Math.floor(Math.random() * 400 + 200)} ft
                    </Typography>
                  </Grid>
                </Grid>
              </Paper>

            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}