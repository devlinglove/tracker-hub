import { useDeferredValue, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import RouteOutlined from '@mui/icons-material/RouteOutlined';

import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import IntegrationFilter from '../components/IntegrationFilter';
import TrackDialog from '../components/TrackDialog';
import { useGetVehiclesQuery } from '../store/api';
import { errorMessage } from '../utils/errors';
import { coords, formatDateTime, stateOf, timeAgo, VEHICLE_STATES, vehicleLabel } from '../utils/fleet';
import NearMeOutlined from '@mui/icons-material/NearMeOutlined';
import PauseCircleOutline from '@mui/icons-material/PauseCircleOutline';
import CloudOffOutlined from '@mui/icons-material/CloudOffOutlined';

export default function DevicesPage() {
  const [integrationId, setIntegrationId] = useState('');
  const [search, setSearch] = useState('');
  const [state, setState] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [trackFor, setTrackFor] = useState(null);
  const deferredSearch = useDeferredValue(search.trim());

  const { data: vehicles = [], isLoading, isFetching, error, refetch } = useGetVehiclesQuery(
    { integrationId, search: deferredSearch },
    { pollingInterval: 60_000, skipPollingIfUnfocused: true },
  );

  const counts = useMemo(() => {
    const c = {};
    vehicles.forEach((v) => (c[v.state] = (c[v.state] || 0) + 1));
    return c;
  }, [vehicles]);

  const rows = useMemo(() => (state ? vehicles.filter((v) => v.state === state) : vehicles), [vehicles, state]);
  const pageRows = rows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const resetPage = (fn) => (v) => {
    fn(v);
    setPage(0);
  };

  return (
    <>
      <PageHeader
        icon={MemoryOutlined}
        title="Devices"
        action={
          <Tooltip title="Refresh">
            <span>
              <IconButton size="small" onClick={refetch} disabled={isFetching} aria-label="Refresh devices">
                <RefreshIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        }
      />

      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5, px: 1 }}>
        <StatCard icon={MemoryOutlined} value={vehicles.length} label="Devices" loading={isLoading} />
        <StatCard icon={NearMeOutlined} value={counts.moving || 0} label="Moving" loading={isLoading} />
        <StatCard icon={PauseCircleOutline} value={(counts.idle || 0) + (counts.stopped || 0)} label="Idle / Stopped" loading={isLoading} />
        <StatCard icon={CloudOffOutlined} value={(counts.offline || 0) + (counts['no-data'] || 0)} label="Offline / No data" loading={isLoading} />
      </Box>

      <Paper variant="outlined" sx={{ mx: 1, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 2, pt: 1.5, pb: 1 }}>
          <TextField
            placeholder="Search plate, vehicle ID or IMEI"
            value={search}
            onChange={(e) => resetPage(setSearch)(e.target.value)}
            sx={{ maxWidth: 320 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
          <IntegrationFilter value={integrationId} onChange={resetPage(setIntegrationId)} />
          <TextField select label="Status" value={state} onChange={(e) => resetPage(setState)(e.target.value)} sx={{ minWidth: 160 }} fullWidth={false}>
            <MenuItem value="">All statuses</MenuItem>
            {Object.entries(VEHICLE_STATES).map(([k, s]) => (
              <MenuItem key={k} value={k}>
                {s.label} ({counts[k] || 0})
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mx: 2, mb: 1 }}>
            {errorMessage(error, 'Could not load devices.')}
          </Alert>
        )}

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Vehicle</TableCell>
                <TableCell>Vehicle ID</TableCell>
                <TableCell>IMEI</TableCell>
                <TableCell>Integration</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Speed</TableCell>
                <TableCell>Ignition</TableCell>
                <TableCell>Last position</TableCell>
                <TableCell>Last seen</TableCell>
                <TableCell align="right">Track</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 10 }).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10}>
                    <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                      {vehicles.length ? 'No devices match the filters.' : 'No devices yet. They appear after the first vehicle sync.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {pageRows.map((v) => {
                const st = stateOf(v.state);
                const p = v.lastPosition;
                return (
                  <TableRow key={v._id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{vehicleLabel(v)}</TableCell>
                    <TableCell>{v.externalVehicleId}</TableCell>
                    <TableCell>{v.imei || '—'}</TableCell>
                    <TableCell>
                      {v.integrationName || '—'}
                      {v.providerName && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {v.providerName}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={st.label}
                        icon={<Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: st.color, ml: '8px !important' }} />}
                        variant="outlined"
                      />
                      {!v.isActive && <Chip size="small" label="Inactive" sx={{ ml: 0.5 }} />}
                    </TableCell>
                    <TableCell align="right">{p ? `${Math.round(p.speed || 0)} km/h` : '—'}</TableCell>
                    <TableCell>{p?.ignition == null ? '—' : p.ignition ? 'On' : 'Off'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{p ? coords(p.latitude, p.longitude) : '—'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title={p ? formatDateTime(p.gpsTime) : ''}>
                        <span>{p ? timeAgo(p.gpsTime) : 'Never'}</span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" variant="outlined" startIcon={<RouteOutlined fontSize="small" />} onClick={() => setTrackFor(v)}>
                        History
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={rows.length}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50, 100]}
        />
      </Paper>

      <TrackDialog vehicle={trackFor} onClose={() => setTrackFor(null)} />
    </>
  );
}
