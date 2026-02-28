import { useRoute, useLocation } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { 
  Box, 
  Typography, 
  Button, 
  Divider,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  CircularProgress,
  Chip
} from '@mui/material';
import { Add as AddIcon, Remove as RemoveIcon, Home as HomeIcon, Delete as DeleteIcon, PanTool as PanToolIcon, Timeline as RoadIcon, ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { fetchRanch, fetchPlacedItems, placeItem, removeItem } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { useMemo, useState, useRef } from 'react';
import type { Ranch, PlacedItem } from '@shared/schema';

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

function InteractiveIsometricMap({ ranch, placedItemsData }: { ranch: Ranch, placedItemsData: PlacedItem[] }) {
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

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom(prev => Math.min(Math.max(0.5, prev + (e.deltaY > 0 ? -0.1 : 0.1)), 3));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeTool === 'pan') {
      setIsDragging(true);
      dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStartRef.current.x, y: e.clientY - dragStartRef.current.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }); setRotation(-45); };

  const handleTileClick = (x: number, y: number, cellType: number) => {
    if (activeTool === 'pan' || cellType === 1) return;
    if (activeTool === 'eraser') {
      removeMutation.mutate({ tileX: x, tileY: y });
    } else {
      placeMutation.mutate({ tileX: x, tileY: y, itemType: activeTool });
    }
  };

  const placedCount = placedItemsData.length;
  const houseCount = placedItemsData.filter(i => i.itemType === 'house').length;
  const roadCount = placedItemsData.filter(i => i.itemType === 'road').length;

  return (
    <Box
      sx={{ 
        width: '100%', height: '100%', backgroundColor: '#1a3a1a', overflow: 'hidden', position: 'relative',
        backgroundImage: 'radial-gradient(#112211 1px, transparent 1px)', backgroundSize: '20px 20px',
        cursor: activeTool === 'pan' ? (isDragging ? 'grabbing' : 'grab') : 'crosshair'
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <Box sx={{
        position: 'absolute', top: 20, left: 20, zIndex: 10,
        width: 60, height: 60, backgroundColor: 'rgba(195, 199, 203, 0.8)',
        border: '2px solid #404040', borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '2px 2px 5px rgba(0,0,0,0.5)'
      }}>
        <Box sx={{ position: 'relative', width: '100%', height: '100%', transform: `rotate(${rotation + 45}deg)`, transition: 'transform 0.3s ease' }}>
          <Typography sx={{ position: 'absolute', top: 2, left: '50%', transform: 'translateX(-50%)', fontWeight: 'bold', color: '#c00', fontSize: '0.8rem', fontFamily: '"VT323", monospace' }}>N</Typography>
          <Typography sx={{ position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>S</Typography>
          <Typography sx={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>E</Typography>
          <Typography sx={{ position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', fontFamily: '"VT323", monospace' }}>W</Typography>
          <Box sx={{ position: 'absolute', top: '20%', left: 'calc(50% - 2px)', width: 4, height: '30%', backgroundColor: '#c00', clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }} />
          <Box sx={{ position: 'absolute', bottom: '20%', left: 'calc(50% - 2px)', width: 4, height: '30%', backgroundColor: '#404040', clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }} />
        </Box>
      </Box>

      <Box sx={{
        position: 'absolute', bottom: 20, left: 20, zIndex: 10,
        backgroundColor: 'rgba(195, 199, 203, 0.95)', border: '2px solid #404040', p: 1
      }}>
        <Typography variant="caption" fontFamily='"VT323", monospace' display="block" mb={0.5} fontSize="1rem">
          CONSTRUCTION TOOLBOX
        </Typography>
        <ToggleButtonGroup value={activeTool} exclusive onChange={(_, val) => { if(val) setActiveTool(val) }} size="small" sx={{ backgroundColor: '#dfdfdf' }}>
          <ToggleButton value="pan" title="Pan Map" data-testid="tool-pan"><PanToolIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="house" title="Build House" data-testid="tool-house"><HomeIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="road" title="Build Road" data-testid="tool-road"><RoadIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="eraser" title="Demolish" data-testid="tool-eraser"><DeleteIcon fontSize="small" /></ToggleButton>
        </ToggleButtonGroup>
        <Box sx={{ mt: 1, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          <Chip size="small" label={`${houseCount} houses`} sx={{ fontFamily: '"VT323", monospace', fontSize: '0.8rem', height: 20 }} />
          <Chip size="small" label={`${roadCount} roads`} sx={{ fontFamily: '"VT323", monospace', fontSize: '0.8rem', height: 20 }} />
          <Chip size="small" label={`${placedCount} total`} variant="outlined" sx={{ fontFamily: '"VT323", monospace', fontSize: '0.8rem', height: 20 }} />
        </Box>
      </Box>

      <Box sx={{ 
        position: 'absolute', top: 10, right: 10, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 1,
        backgroundColor: 'rgba(195, 199, 203, 0.8)', border: '2px solid #404040', p: 1
      }}>
        <Typography variant="caption" fontFamily='"VT323", monospace' textAlign="center">ZOOM: {Math.round(zoom * 100)}%</Typography>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
          <IconButton size="small" onClick={() => setZoom(z => Math.min(3, z + 0.2))} sx={{ backgroundColor: '#dfdfdf', border: '1px solid #404040', borderRadius: 0 }}><AddIcon fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => setZoom(z => Math.max(0.5, z - 0.2))} sx={{ backgroundColor: '#dfdfdf', border: '1px solid #404040', borderRadius: 0 }}><RemoveIcon fontSize="small" /></IconButton>
        </Box>
        <Divider sx={{ borderColor: '#404040', my: 0.5 }} />
        <Typography variant="caption" fontFamily='"VT323", monospace' textAlign="center">ROTATE</Typography>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r - 45)}>&#8634;</Button>
          <Button variant="contained" size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setRotation(r => r + 45)}>&#8635;</Button>
        </Box>
        <Button size="small" onClick={resetView} sx={{ mt: 1, fontSize: '0.7rem' }}>Reset View</Button>
      </Box>

      <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `translate(${pan.x}px, ${pan.y}px)` }}>
        <Box sx={{
          transform: `scale(${zoom}) rotateX(60deg) rotateZ(${rotation}deg)`,
          transformStyle: 'preserve-3d',
          width: tileSize * GRID_SIZE, height: tileSize * GRID_SIZE,
          position: 'relative', transition: isDragging ? 'none' : 'transform 0.3s ease'
        }}>
          {grid.map((row, y) => (
            row.map((cell, x) => {
              if (cell === null) return null;
              const placed = placedItemsMap[`${x}-${y}`];
              return (
                <Box key={`${x}-${y}`} onClick={() => handleTileClick(x, y, cell.type)}
                  sx={{
                    position: 'absolute', width: tileSize, height: tileSize, left: x * tileSize, top: y * tileSize,
                    backgroundColor: placed === 'road' ? '#8b7355' : cell.type === 1 ? '#4a90e2' : cell.type === 3 ? '#8b7355' : cell.baseColor,
                    transform: `translateZ(${cell.elevation * 2}px)`, transformStyle: 'preserve-3d',
                    boxShadow: 'inset 0 0 2px rgba(0,0,0,0.3)',
                    '&:hover': activeTool !== 'pan' ? { outline: '1px solid rgba(255,255,255,0.6)', zIndex: 100 } : {},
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
                      transformOrigin: 'bottom center', boxShadow: 'inset -2px 0 4px rgba(0,0,0,0.5)',
                      transition: isDragging ? 'none' : 'transform 0.3s ease', zIndex: 2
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

export default function TycoonMode() {
  const [, params] = useRoute('/ranch/:id/tycoon');
  const [, setLocation] = useLocation();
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

  if (ranchLoading || !ranch) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#1a3a1a' }}>
        <CircularProgress sx={{ color: '#4caf50' }} />
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Box sx={{ 
        backgroundColor: '#404040', color: '#fff', p: 1, fontFamily: '"VT323", monospace',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        borderBottom: '2px solid',
        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
        zIndex: 20
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton size="small" onClick={() => setLocation(`/ranch/${ranchId}`)} sx={{ color: '#fff' }} data-testid="button-exit-tycoon">
            <ArrowBackIcon fontSize="small" />
          </IconButton>
          <Typography fontFamily='"VT323", monospace' fontSize="1.2rem" data-testid="text-tycoon-title">
            TYCOON MODE — {ranch.name.toUpperCase()}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography fontFamily='"VT323", monospace' fontSize="0.9rem" sx={{ color: '#aaa' }}>
            {ranch.acres} AC | {ranch.priceStr}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setLocation(`/ranch/${ranchId}`)}
            sx={{ color: '#fff', borderColor: '#808080', fontFamily: '"VT323", monospace', fontSize: '0.85rem', textTransform: 'none' }}
            data-testid="button-back-to-details"
          >
            Exit to Details
          </Button>
        </Box>
      </Box>
      <Box sx={{ flexGrow: 1, position: 'relative' }}>
        <InteractiveIsometricMap ranch={ranch} placedItemsData={placedItemsData} />
      </Box>
    </Box>
  );
}
