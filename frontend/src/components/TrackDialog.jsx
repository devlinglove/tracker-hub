import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

import { DEFAULT_CENTER, DEFAULT_ZOOM, FitBounds, InvalidateSize, TILE_ATTRIBUTION, TILE_URL } from '../map/MapHelpers';
import { useGetVehicleTrackQuery } from '../store/api';
import { errorMessage } from '../utils/errors';
import { formatDateTime, vehicleLabel } from '../utils/fleet';

const RANGES = { '6h': 6, '24h': 24, '3d': 72, '7d': 168 };

/** Shows a vehicle's recorded positions (vehicle_positions) as a route. */
export default function TrackDialog({ vehicle, onClose }) {
  return (
    <Dialog open={Boolean(vehicle)} onClose={onClose} fullWidth maxWidth="lg">
      {vehicle && <TrackContent vehicle={vehicle} onClose={onClose} />}
    </Dialog>
  );
}

function TrackContent({ vehicle, onClose }) {
  const [range, setRange] = useState('24h');
  // Fixed per range selection so the query key doesn't change on every render.
  const from = useMemo(() => new Date(Date.now() - RANGES[range] * 3600 * 1000).toISOString(), [range]);

  const integrationId = typeof vehicle.integrationId === 'object' ? vehicle.integrationId._id : vehicle.integrationId;
  const { data: points = [], isFetching, error } = useGetVehicleTrackQuery({
    integrationId,
    externalVehicleId: vehicle.externalVehicleId,
    from,
  });

  const line = useMemo(() => points.map((p) => [p.latitude, p.longitude]), [points]);
  const first = points[0];
  const last = points[points.length - 1];
  const maxSpeed = points.reduce((m, p) => Math.max(m, p.speed || 0), 0);

  return (
    <>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ flex: 1 }}>
          Position history · {vehicleLabel(vehicle)}
          <Typography variant="body2" color="text.secondary">
            {vehicle.integrationName} · ID {vehicle.externalVehicleId}
          </Typography>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={range} onChange={(_, v) => v && setRange(v)} aria-label="Time range">
          {Object.keys(RANGES).map((r) => (
            <ToggleButton key={r} value={r} sx={{ px: 1.5 }}>
              {r}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {errorMessage(error, 'Could not load the track.')}
          </Alert>
        )}
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 1.5 }}>
          <Stat label="Points" value={isFetching ? '…' : points.length} />
          <Stat label="From" value={first ? formatDateTime(first.gpsTime) : '—'} />
          <Stat label="To" value={last ? formatDateTime(last.gpsTime) : '—'} />
          <Stat label="Max speed" value={points.length ? `${Math.round(maxSpeed)} km/h` : '—'} />
        </Box>
        <Box sx={{ position: 'relative', height: { xs: 360, md: 520 }, borderRadius: 1, overflow: 'hidden' }}>
          {isFetching && (
            <Box sx={{ position: 'absolute', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center', bgcolor: 'rgba(0,0,0,.15)' }}>
              <CircularProgress size={32} />
            </Box>
          )}
          {!isFetching && !error && points.length === 0 && (
            <Box sx={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 1000 }}>
              <Alert severity="info">No positions recorded in the last {range}.</Alert>
            </Box>
          )}
          <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} style={{ height: '100%', width: '100%' }}>
            <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
            <InvalidateSize />
            <FitBounds points={line} resetKey={`${range}:${points.length}`} maxZoom={16} />
            {line.length > 1 && <Polyline positions={line} pathOptions={{ color: '#8E44AD', weight: 4, opacity: 0.85 }} />}
            {first && (
              <CircleMarker center={[first.latitude, first.longitude]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#1FA463', fillOpacity: 1 }}>
                <Popup>Start · {formatDateTime(first.gpsTime)}</Popup>
              </CircleMarker>
            )}
            {last && last !== first && (
              <CircleMarker center={[last.latitude, last.longitude]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#C62828', fillOpacity: 1 }}>
                <Popup>
                  Latest · {formatDateTime(last.gpsTime)} · {Math.round(last.speed || 0)} km/h
                </Popup>
              </CircleMarker>
            )}
          </MapContainer>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </>
  );
}

function Stat({ label, value }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Box>
  );
}
