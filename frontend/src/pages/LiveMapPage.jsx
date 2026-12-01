import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  FormControlLabel,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Skeleton,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import 'leaflet/dist/leaflet.css';

import PageHeader from '../components/PageHeader';
import IntegrationFilter from '../components/IntegrationFilter';
import { clusterIcon, vehicleIcon } from '../map/mapIcons';
import { DEFAULT_CENTER, DEFAULT_ZOOM, FitBounds, FlyTo, TILE_ATTRIBUTION, TILE_URL } from '../map/MapHelpers';
import { useGetLivePositionsQuery } from '../store/api';
import { errorMessage } from '../utils/errors';
import { coords, formatDateTime, stateOf, timeAgo, VEHICLE_STATES, vehicleLabel } from '../utils/fleet';

const REFRESH_MS = 30_000;
const MAP_STATES = ['moving', 'idle', 'stopped', 'offline'];
const keyOf = (p) => `${p.integrationId}:${p.externalVehicleId}`;

export default function LiveMapPage() {
  const [integrationId, setIntegrationId] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [selected, setSelected] = useState(null);

  const { data: positions = [], isLoading, isFetching, error, fulfilledTimeStamp } = useGetLivePositionsQuery(
    integrationId || undefined,
    { pollingInterval: autoRefresh ? REFRESH_MS : 0, skipPollingIfUnfocused: true },
  );

  const counts = useMemo(() => {
    const c = Object.fromEntries(MAP_STATES.map((s) => [s, 0]));
    positions.forEach((p) => (c[p.state] = (c[p.state] || 0) + 1));
    return c;
  }, [positions]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return positions
      .filter((p) => !hidden.has(p.state))
      .filter(
        (p) =>
          !q ||
          vehicleLabel(p).toLowerCase().includes(q) ||
          p.externalVehicleId.toLowerCase().includes(q) ||
          (p.imei || '').toLowerCase().includes(q),
      )
      .sort((a, b) => vehicleLabel(a).localeCompare(vehicleLabel(b)));
  }, [positions, hidden, search]);

  const allPoints = useMemo(() => positions.map((p) => [p.latitude, p.longitude]), [positions]);
  const selectedPos = visible.find((p) => keyOf(p) === selected);
  const flyTarget = useMemo(
    () => (selectedPos ? [selectedPos.latitude, selectedPos.longitude] : null),
    // Only fly when the selection changes, not on every poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected],
  );

  const toggleState = (s) =>
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });

  return (
    <>
      <PageHeader
        icon={PlaceOutlined}
        title="Live Map"
        action={
          <Typography variant="caption" color="text.secondary">
            {fulfilledTimeStamp ? `Updated ${formatDateTime(fulfilledTimeStamp)}` : ''}
            {isFetching && !isLoading ? ' · refreshing…' : ''}
          </Typography>
        }
      />

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 1, mb: 1.5 }}>
        <IntegrationFilter
          value={integrationId}
          onChange={(v) => {
            setIntegrationId(v);
            setSelected(null);
          }}
        />
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {MAP_STATES.map((s) => {
            const { label, color } = VEHICLE_STATES[s];
            const off = hidden.has(s);
            return (
              <Chip
                key={s}
                label={`${label} · ${counts[s] || 0}`}
                onClick={() => toggleState(s)}
                variant={off ? 'outlined' : 'filled'}
                aria-pressed={!off}
                icon={<Box component="span" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color, ml: '8px !important' }} />}
                sx={{ opacity: off ? 0.55 : 1 }}
              />
            );
          })}
        </Box>
        <Box sx={{ flex: 1 }} />
        <FormControlLabel
          control={<Switch size="small" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />}
          label={<Typography variant="body2">Auto-refresh (30s)</Typography>}
        />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mx: 1, mb: 1.5 }}>
          {errorMessage(error, 'Could not load vehicle positions.')}
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '300px 1fr' },
          gap: 1.5,
          px: 1,
          height: { md: 'calc(100vh - 290px)' },
          minHeight: 420,
        }}
      >
        {/* Vehicle list */}
        <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, order: { xs: 2, md: 1 }, maxHeight: { xs: 360, md: 'none' } }}>
          <Box sx={{ p: 1.25 }}>
            <TextField
              placeholder="Search plate, ID or IMEI"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
              {visible.length} of {positions.length} vehicles
            </Typography>
          </Box>
          <List dense sx={{ overflow: 'auto', flex: 1, py: 0 }}>
            {isLoading &&
              Array.from({ length: 6 }).map((_, i) => (
                <Box key={i} sx={{ px: 2, py: 1 }}>
                  <Skeleton width="60%" />
                  <Skeleton width="40%" />
                </Box>
              ))}
            {!isLoading && visible.length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                {positions.length ? 'No vehicles match the filters.' : 'No positions yet. They appear after the first location sync.'}
              </Typography>
            )}
            {visible.map((p) => {
              const k = keyOf(p);
              const st = stateOf(p.state);
              return (
                <ListItemButton
                  key={k}
                  selected={selected === k}
                  onClick={() => setSelected(k)}
                  sx={{ borderRadius: 1, mx: 0.5, alignItems: 'flex-start' }}
                >
                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: st.color, mt: 0.9, mr: 1.25, flexShrink: 0 }} />
                  <ListItemText
                    primary={vehicleLabel(p)}
                    secondary={`${st.label} · ${Math.round(p.speed || 0)} km/h · ${timeAgo(p.gpsTime)}`}
                    primaryTypographyProps={{ fontWeight: 600, noWrap: true }}
                    secondaryTypographyProps={{ noWrap: true }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Paper>

        {/* Map */}
        <Paper variant="outlined" sx={{ overflow: 'hidden', minHeight: 420, order: { xs: 1, md: 2 } }}>
          <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} style={{ height: '100%', minHeight: 420, width: '100%' }} preferCanvas>
            <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
            <FitBounds points={allPoints} resetKey={integrationId || 'all'} />
            <FlyTo target={flyTarget} />
            <MarkerClusterGroup chunkedLoading iconCreateFunction={clusterIcon} maxClusterRadius={60} showCoverageOnHover={false}>
              {visible.map((p) => {
                const k = keyOf(p);
                return (
                  <Marker
                    key={k}
                    position={[p.latitude, p.longitude]}
                    icon={vehicleIcon(p.state, p.heading, selected === k)}
                    eventHandlers={{ click: () => setSelected(k) }}
                  >
                    <Popup>
                      <VehiclePopup p={p} />
                    </Popup>
                  </Marker>
                );
              })}
            </MarkerClusterGroup>
          </MapContainer>
        </Paper>
      </Box>
    </>
  );
}

function VehiclePopup({ p }) {
  const st = stateOf(p.state);
  const rows = [
    ['Status', st.label],
    ['Speed', `${Math.round(p.speed || 0)} km/h`],
    ['Heading', `${Math.round(p.heading || 0)}°`],
    ['Ignition', p.ignition == null ? '—' : p.ignition ? 'On' : 'Off'],
    ['GPS time', formatDateTime(p.gpsTime)],
    ['Location', coords(p.latitude, p.longitude)],
    ['Integration', p.integrationName || '—'],
    ['Provider', p.providerName || '—'],
    ['Vehicle ID', p.externalVehicleId],
    ...(p.imei ? [['IMEI', p.imei]] : []),
  ];
  return (
    <Box sx={{ minWidth: 220, fontFamily: 'Inter, sans-serif' }}>
      <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{vehicleLabel(p)}</Typography>
      <Box component="table" sx={{ borderCollapse: 'collapse', fontSize: 12 }}>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <Box component="td" sx={{ color: '#6B7280', pr: 1.5, py: 0.15 }}>
                {k}
              </Box>
              <Box component="td" sx={{ py: 0.15 }}>{v}</Box>
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
