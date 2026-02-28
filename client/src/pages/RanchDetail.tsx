import { useRoute, useLocation } from 'wouter';
import { 
  Box, 
  Grid, 
  Card, 
  CardContent, 
  Typography, 
  Button, 
  Paper,
  Divider
} from '@mui/material';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import L from 'leaflet';
import { MOCK_RANCHES } from '@/lib/mockData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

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

export default function RanchDetail() {
  const [, params] = useRoute('/ranch/:id');
  const [, setLocation] = useLocation();
  
  const ranch = MOCK_RANCHES.find(r => r.id === params?.id) || MOCK_RANCHES[0];

  return (
    <Box sx={{ flexGrow: 1, p: 3, minHeight: '100vh' }}>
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
        </Paper>
      </Box>

      <Grid container spacing={3}>
        {/* 3D View / Satellite View Placeholder */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ height: '400px', p: 0.5, mb: 3 }}>
            <Box sx={{ 
              backgroundColor: '#404040', 
              color: '#fff', 
              p: 1, 
              fontFamily: '"VT323", monospace',
              display: 'flex',
              justifyContent: 'space-between'
            }}>
              <span>3D ISOMETRIC VIEW</span>
              <span>ZOOM: 100%</span>
            </Box>
            <MapContainer 
              center={[ranch.lat, ranch.lng]} 
              zoom={14} 
              style={{ height: 'calc(100% - 36px)', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
              <Marker position={[ranch.lat, ranch.lng]} />
            </MapContainer>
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
                    <Tooltip 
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
                <Typography variant="h4" fontFamily='"VT323", monospace'>{ranch.price}</Typography>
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
