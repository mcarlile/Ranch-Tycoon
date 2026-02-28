import { useState } from 'react';
import { useLocation } from 'wouter';
import { 
  Box, 
  Card, 
  CardContent, 
  CardMedia, 
  Typography, 
  Button, 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions, 
  TextField,
  Paper
} from '@mui/material';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { MOCK_RANCHES } from '@/lib/mockData';

// Fix Leaflet icon issue in React
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

export default function Home() {
  const [, setLocation] = useLocation();
  const [ranches, setRanches] = useState(MOCK_RANCHES);
  const [openDialog, setOpenDialog] = useState(false);
  const [newRanch, setNewRanch] = useState({ name: '', description: '', link: '' });

  const handleCreate = () => {
    // Mock adding a ranch
    setRanches([
      ...ranches,
      {
        id: Math.random().toString(),
        name: newRanch.name || 'New Ranch',
        description: newRanch.description || 'A beautiful new property.',
        price: 'TBD',
        acres: 0,
        lat: 39.5 + (Math.random() * 2 - 1),
        lng: -105.0 + (Math.random() * 2 - 1),
        waterRights: 'Unknown',
        mlsLink: newRanch.link,
        image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop'
      }
    ]);
    setOpenDialog(false);
    setNewRanch({ name: '', description: '', link: '' });
  };

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 1, sm: 3 }, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Paper elevation={0} sx={{ p: 1, display: 'inline-block' }}>
          <Typography variant="h4" component="h1" color="primary">
            Ranch Tycoon
          </Typography>
        </Paper>
        <Button variant="contained" color="primary" onClick={() => setOpenDialog(true)}>
          Build New Ranch
        </Button>
      </Box>

      <Box sx={{ display: 'flex', flexGrow: 1, gap: 2, flexDirection: { xs: 'column', md: 'row' }, minHeight: 0 }}>
        {/* Left Column: List */}
        <Box sx={{ 
          width: { xs: '100%', md: '300px' }, 
          flexShrink: 0, 
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          pr: 1
        }}>
          {ranches.map((ranch) => (
            <Card 
              key={ranch.id} 
              sx={{ 
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'row',
                height: '80px',
                mb: 0
              }}
              onClick={() => setLocation(`/ranch/${ranch.id}`)}
            >
              <CardMedia
                component="img"
                image={ranch.image}
                alt={ranch.name}
                sx={{ width: 80, borderRight: '2px solid #404040' }}
              />
              <CardContent sx={{ p: 1, '&:last-child': { pb: 1 }, flexGrow: 1, overflow: 'hidden' }}>
                <Typography variant="subtitle2" component="div" noWrap sx={{ fontFamily: '"VT323", monospace', fontSize: '1.2rem', lineHeight: 1 }}>
                  {ranch.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', mt: 0.5, lineHeight: 1.2 }}>
                  {ranch.price}
                </Typography>
                <Typography variant="caption" fontWeight="bold" sx={{ fontSize: '0.7rem' }}>
                  {ranch.acres} AC
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        {/* Right Column: Map */}
        <Box sx={{ flexGrow: 1, height: { xs: '400px', md: '100%' } }}>
          <Paper sx={{ height: '100%', p: 0.5 }}>
            <MapContainer 
              center={[39.7392, -104.9903]} 
              zoom={7} 
              style={{ height: '100%', width: '100%', border: '2px solid #404040' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {ranches.map(ranch => (
                <Marker key={ranch.id} position={[ranch.lat, ranch.lng]}>
                  <Popup>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="subtitle1" fontFamily='"VT323", monospace' fontSize="1.2rem">
                        {ranch.name}
                      </Typography>
                      <Button 
                        size="small" 
                        variant="contained" 
                        color="primary"
                        onClick={() => setLocation(`/ranch/${ranch.id}`)}
                        sx={{ mt: 1, fontSize: '0.9rem', py: 0.2 }}
                      >
                        View Details
                      </Button>
                    </Box>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </Paper>
        </Box>
      </Box>

      {/* Create Dialog */}
      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Survey New Land</DialogTitle>
        <DialogContent sx={{ mt: 2 }}>
          <TextField
            autoFocus
            margin="dense"
            label="Ranch Name"
            fullWidth
            variant="outlined"
            value={newRanch.name}
            onChange={(e) => setNewRanch({ ...newRanch, name: e.target.value })}
            sx={{ mb: 2, mt: 1 }}
          />
          <TextField
            margin="dense"
            label="Description"
            fullWidth
            multiline
            rows={3}
            variant="outlined"
            value={newRanch.description}
            onChange={(e) => setNewRanch({ ...newRanch, description: e.target.value })}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="MLS Listing Link (Zillow, Redfin, etc)"
            fullWidth
            variant="outlined"
            value={newRanch.link}
            onChange={(e) => setNewRanch({ ...newRanch, link: e.target.value })}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setOpenDialog(false)}>Cancel</Button>
          <Button onClick={handleCreate} variant="contained" color="primary">Construct</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}