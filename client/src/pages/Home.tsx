import { useState, useMemo } from 'react';
import { useLocation } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { 
  Box, 
  Card, 
  CardContent, 
  Typography, 
  Button, 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions, 
  TextField,
  Paper,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Tooltip,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
} from '@mui/material';
import { ExpandMore as ExpandMoreIcon, Delete as DeleteIcon, ViewList as ViewListIcon, Map as MapIcon } from '@mui/icons-material';
import { ToggleButton, ToggleButtonGroup, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useEffect } from 'react';
import { fetchRanches, createRanch, deleteRanch, extractListing } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import type { Ranch } from '@shared/schema';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

function FitAllMarkers({ ranches }: { ranches: Ranch[] }) {
  const map = useMap();
  useEffect(() => {
    if (ranches.length === 0) return;
    if (ranches.length === 1) {
      map.setView([ranches[0].lat, ranches[0].lng], 10);
      return;
    }
    const bounds = L.latLngBounds(ranches.map(r => L.latLng(r.lat, r.lng)));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
  }, [map, ranches]);
  return null;
}

export default function Home() {
  const [, setLocation] = useLocation();
  const [openDialog, setOpenDialog] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Ranch | null>(null);
  const [newRanch, setNewRanch] = useState({ name: '', description: '', link: '', addedBy: '', price: 0, priceStr: '', acres: 0, lat: 0, lng: 0, address: '', county: '', state: '', nearestTown: '', elevation: '', drivingDistance: '', apn: '' });
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extractSuccess, setExtractSuccess] = useState(false);
  
  const [sortBy, setSortBy] = useState('price-desc');
  const [filterByContributor, setFilterByContributor] = useState('all');
  const [viewMode, setViewMode] = useState<'map' | 'table'>('map');

  const { data: ranches = [], isLoading } = useQuery<Ranch[]>({
    queryKey: ['ranches'],
    queryFn: fetchRanches,
  });

  const createMutation = useMutation({
    mutationFn: createRanch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ranches'] });
      setOpenDialog(false);
      setNewRanch({ name: '', description: '', link: '', addedBy: '', price: 0, priceStr: '', acres: 0, lat: 0, lng: 0, address: '', county: '', state: '', nearestTown: '', elevation: '', drivingDistance: '', apn: '' });
      setExtractError('');
      setExtractSuccess(false);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteRanch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ranches'] });
      setDeleteConfirm(null);
    }
  });

  const contributors = useMemo(() => {
    const unique = new Set(ranches.map(r => r.addedBy));
    return Array.from(unique);
  }, [ranches]);

  const displayedRanches = useMemo(() => {
    let result = [...ranches];
    
    if (filterByContributor !== 'all') {
      result = result.filter(r => r.addedBy === filterByContributor);
    }
    
    result.sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'acres-asc') return a.acres - b.acres;
      if (sortBy === 'acres-desc') return b.acres - a.acres;
      return 0;
    });
    
    return result;
  }, [ranches, sortBy, filterByContributor]);

  const handleExtract = async () => {
    if (!newRanch.link) return;
    setExtracting(true);
    setExtractError('');
    setExtractSuccess(false);
    try {
      const data = await extractListing(newRanch.link);
      const extractedPrice = data.askingPrice || 0;
      setNewRanch(prev => ({
        ...prev,
        name: data.name || prev.name,
        description: data.description || prev.description,
        price: extractedPrice,
        priceStr: extractedPrice > 0 ? `$${extractedPrice.toLocaleString()}` : '',
        acres: data.acres || prev.acres,
        lat: data.lat || prev.lat,
        lng: data.lng || prev.lng,
        address: data.address || prev.address,
        county: data.county || prev.county,
        state: data.state || prev.state,
        nearestTown: data.nearestTown || prev.nearestTown,
        elevation: data.elevation || prev.elevation,
        drivingDistance: data.drivingDistance || prev.drivingDistance,
        apn: data.apn || prev.apn,
      }));
      setExtractSuccess(true);
      if (!data.lat && !data.lng) {
        setExtractError('Coordinates not found — please enter lat/lng manually or they will default to Colorado.');
      }
    } catch (err: any) {
      setExtractError(err.message || 'Failed to extract listing data');
    } finally {
      setExtracting(false);
    }
  };

  const handleCreate = () => {
    const price = newRanch.price || 1500000;
    const priceStr = `$${price.toLocaleString()}`;
    createMutation.mutate({
      name: newRanch.name || 'New Ranch',
      description: newRanch.description || 'A beautiful new property.',
      price,
      priceStr,
      acres: Math.round(newRanch.acres) || 300,
      lat: newRanch.lat || (39.5 + (Math.random() * 2 - 1)),
      lng: newRanch.lng || (-105.0 + (Math.random() * 2 - 1)),
      boundaries: [],
      waterRights: 'Unknown',
      mlsLink: newRanch.link || '',
      image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop',
      addedBy: newRanch.addedBy || 'Anonymous',
      county: newRanch.county || '',
      state: newRanch.state || '',
      nearestTown: newRanch.nearestTown || '',
      elevation: newRanch.elevation || '',
      drivingDistance: newRanch.drivingDistance || '',
      apn: newRanch.apn || '',
    });
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 1, sm: 3 }, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Paper elevation={0} sx={{ p: 1, display: 'inline-block' }}>
          <Typography variant="h4" component="h1" color="primary">
            Ranch Tycoon
          </Typography>
        </Paper>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <ToggleButtonGroup
            value={viewMode}
            exclusive
            onChange={(_, val) => val && setViewMode(val)}
            size="small"
            data-testid="toggle-view-mode"
            sx={{
              '& .MuiToggleButton-root': {
                fontFamily: '"VT323", monospace',
                fontSize: '0.9rem',
                py: 0.5,
                px: 1.5,
                border: '2px solid',
                borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                backgroundColor: '#c3c7cb',
                color: '#000',
                '&.Mui-selected': {
                  backgroundColor: '#2d5f2e',
                  color: '#fff',
                  borderColor: '#404040 #dfdfdf #dfdfdf #404040',
                },
              },
            }}
          >
            <ToggleButton value="map" data-testid="button-view-map"><MapIcon sx={{ fontSize: 18, mr: 0.5 }} /> Map</ToggleButton>
            <ToggleButton value="table" data-testid="button-view-table"><ViewListIcon sx={{ fontSize: 18, mr: 0.5 }} /> Table</ToggleButton>
          </ToggleButtonGroup>
          <Button data-testid="button-create-ranch" variant="contained" color="primary" onClick={() => setOpenDialog(true)}>
            Build New Ranch
          </Button>
        </Box>
      </Box>

      <Accordion
        defaultExpanded={false}
        disableGutters
        sx={{
          mb: 2,
          backgroundColor: '#c3c7cb',
          border: '2px solid',
          borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
          '&:before': { display: 'none' },
          boxShadow: 'none',
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          sx={{
            minHeight: 36,
            '& .MuiAccordionSummary-content': { my: 0.5 },
            backgroundColor: '#c3c7cb',
          }}
          data-testid="button-toggle-filters"
        >
          <Typography fontFamily='"VT323", monospace' fontSize="1.1rem">
            FILTERS & SORTING
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0, pb: 1, px: 1 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Sort By</InputLabel>
              <Select
                data-testid="select-sort"
                value={sortBy}
                label="Sort By"
                onChange={(e) => setSortBy(e.target.value)}
                sx={{ backgroundColor: '#fff' }}
              >
                <MenuItem value="price-desc">Price (High to Low)</MenuItem>
                <MenuItem value="price-asc">Price (Low to High)</MenuItem>
                <MenuItem value="acres-desc">Acreage (High to Low)</MenuItem>
                <MenuItem value="acres-asc">Acreage (Low to High)</MenuItem>
              </Select>
            </FormControl>
            
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Contributor</InputLabel>
              <Select
                data-testid="select-contributor"
                value={filterByContributor}
                label="Contributor"
                onChange={(e) => setFilterByContributor(e.target.value)}
                sx={{ backgroundColor: '#fff' }}
              >
                <MenuItem value="all">All Contributors</MenuItem>
                {contributors.map(c => (
                  <MenuItem key={c} value={c}>{c}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </AccordionDetails>
      </Accordion>

      {viewMode === 'map' ? (
        <Box sx={{ display: 'flex', flexGrow: 1, gap: 2, flexDirection: { xs: 'column', md: 'row' }, minHeight: 0 }}>
          <Box sx={{ 
            width: { xs: '100%', md: '300px' }, 
            flexShrink: 0, 
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            pr: 1
          }}>
            {displayedRanches.map((ranch) => (
              <Tooltip 
                key={ranch.id}
                placement="right"
                title={
                  <Box sx={{ p: 1, textAlign: 'center' }}>
                    <Typography variant="subtitle2" fontFamily='"VT323", monospace' fontSize="1.2rem">
                      {ranch.name}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>{ranch.description}</Typography>
                    <Typography variant="caption" display="block" sx={{ mb: 1 }}>Added by: {ranch.addedBy}</Typography>
                    <Button variant="contained" size="small" color="primary" sx={{ py: 0, fontSize: '0.8rem' }}>
                      Click to View Ranch
                    </Button>
                  </Box>
                }
                componentsProps={{
                  tooltip: {
                    sx: {
                      bgcolor: '#c3c7cb',
                      color: '#000',
                      border: '2px solid #404040',
                      boxShadow: '4px 4px 0px rgba(0,0,0,0.5)',
                    }
                  }
                }}
              >
                <Card 
                  data-testid={`card-ranch-${ranch.id}`}
                  sx={{ 
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'row',
                    mb: 0,
                    position: 'relative',
                  }}
                  onClick={() => setLocation(`/ranch/${ranch.id}`)}
                >
                  <CardContent sx={{ p: 1, '&:last-child': { pb: 1 }, flexGrow: 1, overflow: 'hidden' }}>
                    <Typography variant="subtitle2" component="div" noWrap sx={{ fontFamily: '"VT323", monospace', fontSize: '1.2rem', lineHeight: 1 }}>
                      {ranch.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', mt: 0.5, lineHeight: 1.2 }}>
                      {ranch.priceStr} • {ranch.acres} AC
                    </Typography>
                    {(ranch.county || ranch.state || ranch.nearestTown) && (
                      <Typography variant="caption" sx={{ display: 'block', fontSize: '0.65rem', color: '#666', lineHeight: 1.2 }}>
                        {ranch.nearestTown ? `${ranch.nearestTown} · ` : ''}{[ranch.county ? `${ranch.county} Co.` : '', ranch.state].filter(Boolean).join(', ')}
                      </Typography>
                    )}
                    {ranch.elevation && (
                      <Typography variant="caption" sx={{ display: 'block', fontSize: '0.6rem', color: '#888', lineHeight: 1.2 }}>
                        {ranch.elevation}{ranch.drivingDistance ? ` · Closest intl. airport: ${ranch.drivingDistance}` : ''}
                      </Typography>
                    )}
                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#2d5f2e', fontWeight: 'bold' }}>
                      By {ranch.addedBy}
                    </Typography>
                  </CardContent>
                  <IconButton
                    data-testid={`button-delete-ranch-${ranch.id}`}
                    size="small"
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirm(ranch); }}
                    sx={{ 
                      position: 'absolute', top: 4, right: 4,
                      color: '#888', opacity: 0.5,
                      '&:hover': { color: '#c00', opacity: 1, backgroundColor: 'rgba(255,0,0,0.08)' },
                      width: 24, height: 24,
                    }}
                  >
                    <DeleteIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Card>
              </Tooltip>
            ))}
          </Box>

          <Box sx={{ flexGrow: 1, height: { xs: '400px', md: '100%' } }}>
            <Paper sx={{ height: '100%', p: 0.5 }}>
              <MapContainer 
                center={[39.7392, -104.9903]} 
                zoom={5} 
                style={{ height: '100%', width: '100%', border: '2px solid #404040' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <FitAllMarkers ranches={displayedRanches} />
                {displayedRanches.map(ranch => (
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
      ) : (
        <Box sx={{ flexGrow: 1, overflow: 'auto', minHeight: 0 }}>
          <TableContainer component={Paper} sx={{ border: '2px solid', borderColor: '#dfdfdf #404040 #404040 #dfdfdf' }}>
            <Table size="small" stickyHeader data-testid="table-ranches">
              <TableHead>
                <TableRow sx={{ '& th': { backgroundColor: '#c3c7cb', fontFamily: '"VT323", monospace', fontSize: '1rem', fontWeight: 'bold', borderBottom: '2px solid #404040', whiteSpace: 'nowrap' } }}>
                  <TableCell>Name</TableCell>
                  <TableCell align="right">Price</TableCell>
                  <TableCell align="right">Acres</TableCell>
                  <TableCell>County</TableCell>
                  <TableCell>State</TableCell>
                  <TableCell>Nearest Town</TableCell>
                  <TableCell>Elevation</TableCell>
                  <TableCell>Closest Intl. Airport</TableCell>
                  <TableCell>APN</TableCell>
                  <TableCell>Added By</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {displayedRanches.map((ranch) => (
                  <TableRow
                    key={ranch.id}
                    data-testid={`row-ranch-${ranch.id}`}
                    hover
                    sx={{ cursor: 'pointer', '& td': { fontFamily: '"VT323", monospace', fontSize: '0.95rem', py: 0.75 } }}
                    onClick={() => setLocation(`/ranch/${ranch.id}`)}
                  >
                    <TableCell data-testid={`text-name-${ranch.id}`} sx={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ranch.name}
                    </TableCell>
                    <TableCell data-testid={`text-price-${ranch.id}`} align="right" sx={{ whiteSpace: 'nowrap' }}>{ranch.priceStr}</TableCell>
                    <TableCell data-testid={`text-acres-${ranch.id}`} align="right">{ranch.acres}</TableCell>
                    <TableCell data-testid={`text-county-${ranch.id}`}>{ranch.county || '—'}</TableCell>
                    <TableCell data-testid={`text-state-${ranch.id}`}>{ranch.state || '—'}</TableCell>
                    <TableCell data-testid={`text-town-${ranch.id}`}>{ranch.nearestTown || '—'}</TableCell>
                    <TableCell data-testid={`text-elev-${ranch.id}`}>{ranch.elevation || '—'}</TableCell>
                    <TableCell data-testid={`text-airport-${ranch.id}`}>{ranch.drivingDistance || '—'}</TableCell>
                    <TableCell data-testid={`text-apn-${ranch.id}`} sx={{ fontSize: '0.8rem !important' }}>{ranch.apn || '—'}</TableCell>
                    <TableCell align="center">
                      <IconButton
                        data-testid={`button-delete-ranch-table-${ranch.id}`}
                        size="small"
                        onClick={(e) => { e.stopPropagation(); setDeleteConfirm(ranch); }}
                        sx={{ color: '#888', '&:hover': { color: '#c00' }, width: 28, height: 28 }}
                      >
                        <DeleteIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      <Dialog open={openDialog} onClose={() => { setOpenDialog(false); setExtractError(''); setExtractSuccess(false); }} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: '"VT323", monospace', fontSize: '1.5rem' }}>Survey New Land</DialogTitle>
        <DialogContent sx={{ mt: 1 }}>
          <TextField
            autoFocus
            margin="dense"
            label="Your Name"
            fullWidth
            variant="outlined"
            value={newRanch.addedBy}
            onChange={(e) => setNewRanch({ ...newRanch, addedBy: e.target.value })}
            data-testid="input-added-by"
            sx={{ mb: 2, mt: 1 }}
          />

          <Paper sx={{ p: 1.5, mb: 2, backgroundColor: '#f0f4f0', border: '1px solid #c0c0c0' }}>
            <Typography variant="caption" fontFamily='"VT323", monospace' fontSize="1rem" display="block" mb={1}>
              PASTE A LISTING LINK TO AUTO-FILL
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                margin="dense"
                label="Listing URL (Land.com, Zillow, Redfin, etc)"
                fullWidth
                variant="outlined"
                size="small"
                value={newRanch.link}
                onChange={(e) => setNewRanch({ ...newRanch, link: e.target.value })}
                data-testid="input-mls-link"
              />
              <Button
                data-testid="button-fetch-listing"
                variant="contained"
                color="primary"
                disabled={extracting || !newRanch.link}
                onClick={handleExtract}
                sx={{ mt: 1, minWidth: 120, fontFamily: '"VT323", monospace', fontSize: '1rem', textTransform: 'none' }}
              >
                {extracting ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : 'Fetch Details'}
              </Button>
            </Box>
            {extractError && (
              <Typography color="error" variant="caption" display="block" mt={1}>
                {extractError}
              </Typography>
            )}
            {extracting && (
              <Typography variant="caption" display="block" mt={1} color="text.secondary" fontFamily='"VT323", monospace'>
                Searching the web for property details... this may take 10-20 seconds
              </Typography>
            )}
            {extractSuccess && !extracting && (
              <Typography variant="caption" display="block" mt={1} color="success.main" fontFamily='"VT323", monospace' fontSize="0.95rem">
                Property details extracted and filled in below!
              </Typography>
            )}
          </Paper>

          <TextField
            margin="dense"
            label="Ranch Name"
            fullWidth
            variant="outlined"
            value={newRanch.name}
            onChange={(e) => setNewRanch({ ...newRanch, name: e.target.value })}
            data-testid="input-ranch-name"
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="Description"
            fullWidth
            multiline
            rows={2}
            variant="outlined"
            value={newRanch.description}
            onChange={(e) => setNewRanch({ ...newRanch, description: e.target.value })}
            data-testid="input-description"
            sx={{ mb: 2 }}
          />
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mb: 2 }}>
            <TextField
              margin="dense"
              label="Address (Google Maps)"
              fullWidth
              variant="outlined"
              value={newRanch.address}
              onChange={(e) => setNewRanch({ ...newRanch, address: e.target.value })}
              data-testid="input-address"
            />
            {newRanch.address && (
              <Button
                data-testid="button-open-maps"
                variant="outlined"
                size="small"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(newRanch.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ mt: 1.5, minWidth: 90, fontFamily: '"VT323", monospace', fontSize: '0.9rem', textTransform: 'none' }}
              >
                Open Map
              </Button>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <TextField
              margin="dense"
              label="Price ($)"
              variant="outlined"
              type="number"
              value={newRanch.price || ''}
              onChange={(e) => {
                const p = parseInt(e.target.value) || 0;
                setNewRanch({ ...newRanch, price: p, priceStr: `$${p.toLocaleString()}` });
              }}
              data-testid="input-price"
              sx={{ flex: 1 }}
            />
            <TextField
              margin="dense"
              label="Acres"
              variant="outlined"
              type="number"
              value={newRanch.acres || ''}
              onChange={(e) => setNewRanch({ ...newRanch, acres: parseInt(e.target.value) || 0 })}
              data-testid="input-acres"
              sx={{ flex: 1 }}
            />
          </Box>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              margin="dense"
              label="Latitude"
              variant="outlined"
              type="number"
              inputProps={{ step: 0.0001 }}
              value={newRanch.lat || ''}
              onChange={(e) => setNewRanch({ ...newRanch, lat: parseFloat(e.target.value) || 0 })}
              data-testid="input-lat"
              sx={{ flex: 1 }}
            />
            <TextField
              margin="dense"
              label="Longitude"
              variant="outlined"
              type="number"
              inputProps={{ step: 0.0001 }}
              value={newRanch.lng || ''}
              onChange={(e) => setNewRanch({ ...newRanch, lng: parseFloat(e.target.value) || 0 })}
              data-testid="input-lng"
              sx={{ flex: 1 }}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => { setOpenDialog(false); setExtractError(''); setExtractSuccess(false); }}>Cancel</Button>
          <Button data-testid="button-submit-ranch" onClick={handleCreate} variant="contained" color="primary" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Building...' : 'Construct'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: '"VT323", monospace', fontSize: '1.5rem' }}>Demolish Ranch?</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to permanently delete <strong>{deleteConfirm?.name}</strong>? This will remove the ranch and all placed buildings.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setDeleteConfirm(null)} data-testid="button-cancel-delete">Cancel</Button>
          <Button
            data-testid="button-confirm-delete"
            onClick={() => deleteConfirm && deleteMutation.mutate(deleteConfirm.id)}
            variant="contained"
            color="error"
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? 'Demolishing...' : 'Demolish'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
