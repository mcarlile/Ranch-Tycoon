import { useRoute, useLocation } from 'wouter';
import { 
  Box, 
  Card, 
  CardContent, 
  Typography, 
  Button, 
  Paper,
  Divider,
  Grid
} from '@mui/material';
import { MOCK_RANCHES } from '@/lib/mockData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { MapContainer, TileLayer, Marker, Polygon } from 'react-leaflet';
import L from 'leaflet';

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

function IsometricMap({ ranch }: { ranch: any }) {
  const tileSize = 20; // smaller px for higher resolution
  const GRID_SIZE = 45; // larger grid
  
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
    // fallback if no boundaries
    minLat = ranch.lat - 0.01; maxLat = ranch.lat + 0.01;
    minLng = ranch.lng - 0.01; maxLng = ranch.lng + 0.01;
  }

  // Generate grid based on boundaries
  const grid = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      // Map grid back to lat/lng
      const lat = minLat + (y / (GRID_SIZE - 1)) * (maxLat - minLat);
      const lng = minLng + (x / (GRID_SIZE - 1)) * (maxLng - minLng);
      
      let inside = true;
      if (boundaries.length > 0) {
        inside = pointInPolygon([lat, lng], boundaries);
      }

      if (!inside) {
        row.push(null); // outside property
        continue;
      }

      // Inside property terrain generation
      let type = 0; // grass
      
      // procedural water/road using coordinate math
      const noise = Math.sin(x * 0.2) + Math.cos(y * 0.2);
      if (noise > 1.2 && noise < 1.6) type = 1; // waterway
      
      const noiseRoad = Math.sin(x * 0.5 + y * 0.5);
      if (noiseRoad > 1.3 && type === 0) type = 3; // dirt road
      
      // Random trees
      if (type === 0 && Math.random() > 0.85) type = 2;
      
      row.push(type);
    }
    grid.push(row);
  }

  return (
    <Box sx={{ 
      width: '100%', 
      height: '100%', 
      backgroundColor: '#1a3a1a', 
      overflow: 'hidden',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      backgroundImage: 'radial-gradient(#112211 1px, transparent 1px)',
      backgroundSize: '20px 20px'
    }}>
      {/* 3D Transform Container */}
      <Box sx={{
        transform: 'rotateX(60deg) rotateZ(-45deg)',
        transformStyle: 'preserve-3d',
        width: tileSize * GRID_SIZE,
        height: tileSize * GRID_SIZE,
        position: 'relative',
      }}>
        {grid.map((row, y) => (
          row.map((type, x) => {
            if (type === null) return null; // don't render outside boundaries

            return (
              <Box
                key={`${x}-${y}`}
                sx={{
                  position: 'absolute',
                  width: tileSize,
                  height: tileSize,
                  left: x * tileSize,
                  top: y * tileSize,
                  backgroundColor: 
                    type === 1 ? '#4a90e2' : // water
                    type === 3 ? '#8b7355' : // dirt road
                    '#3d7f3e', // grass
                  border: '1px solid rgba(0,0,0,0.1)',
                  boxSizing: 'border-box',
                  transformStyle: 'preserve-3d',
                  cursor: 'pointer',
                  '&:hover': {
                    opacity: 0.8,
                    border: '1px solid #fff',
                    transform: 'translateZ(2px)'
                  },
                  transition: 'transform 0.1s'
                }}
                title={`Tile (${x},${y})`}
              >
                {/* Tree object sticking up */}
                {type === 2 && (
                  <Box sx={{
                    position: 'absolute',
                    width: tileSize * 0.6,
                    height: tileSize * 1.5,
                    backgroundColor: '#1a4314',
                    bottom: '50%',
                    left: '20%',
                    transform: 'rotateX(-90deg) rotateY(-45deg)',
                    transformOrigin: 'bottom center',
                    boxShadow: 'inset -3px 0 6px rgba(0,0,0,0.5)'
                  }} />
                )}
              </Box>
            );
          })
        ))}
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
          <Paper sx={{ height: '600px', p: 0.5, mb: 3 }}>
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
              <span>PARCEL SHAPE ANALYZED</span>
            </Box>
            <Box sx={{ height: 'calc(100% - 36px)', width: '100%' }}>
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