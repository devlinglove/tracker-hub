import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import DashboardOutlined from '@mui/icons-material/GridViewOutlined';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import SensorsOutlined from '@mui/icons-material/SensorsOutlined';
import NearMeOutlined from '@mui/icons-material/NearMeOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import SkipNextOutlined from '@mui/icons-material/SkipNextOutlined';

import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import IntegrationFilter from '../components/IntegrationFilter';
import BarChart, { ChartLegend } from '../charts/BarChart';
import { useGetDashboardQuery } from '../store/api';
import { errorMessage } from '../utils/errors';
import { formatDateTime, JOB_TYPES, LOG_STATUSES, timeAgo, VEHICLE_STATES } from '../utils/fleet';

const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const RANGE_LABEL = { '24h': 'last 24 hours', '7d': 'last 7 days', '30d': 'last 30 days' };
const fmt = new Intl.NumberFormat();
const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

// Status colours (fixed, never reused for a data series). Always shown with an icon + label.
const RUN_STATUS = {
  success: { color: '#0aac23', icon: CheckCircleOutline },
  partial: { color: '#fbb315', icon: WarningAmberOutlined },
  failed: { color: '#dc3c3d', icon: ErrorOutline },
};

const FLEET_ORDER = ['moving', 'idle', 'stopped', 'offline', 'noData'];
const fleetMeta = (k) => VEHICLE_STATES[k === 'noData' ? 'no-data' : k];

const hourFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });
const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dayHourFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric' });
const fullFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function DashboardPage() {
  const theme = useTheme();
  const [range, setRange] = useState('24h');
  const [integrationId, setIntegrationId] = useState('');

  const { data, isLoading, isFetching, error } = useGetDashboardQuery(
    { range, integrationId, tz: TIMEZONE },
    { pollingInterval: 60_000, skipPollingIfUnfocused: true },
  );

  const k = data?.kpis;
  const skippedColor = theme.palette.mode === 'dark' ? '#6B7280' : '#9CA3AF';

  const runSeries = useMemo(
    () => [
      { key: 'success', label: 'Success', ...RUN_STATUS.success },
      { key: 'partial', label: 'Partial', ...RUN_STATUS.partial },
      { key: 'failed', label: 'Failed', ...RUN_STATUS.failed },
      { key: 'skipped', label: 'Skipped', color: skippedColor, icon: SkipNextOutlined },
    ],
    [skippedColor],
  );
  const positionSeries = useMemo(() => [{ key: 'positions', label: 'Positions', color: theme.palette.primary.main }], [theme]);

  const formatTick = (t) => (range === '24h' ? hourFmt.format(new Date(t)) : range === '7d' ? dayHourFmt.format(new Date(t)) : dayFmt.format(new Date(t)));
  const formatTitle = (t) => (range === '30d' ? dayFmt.format(new Date(t)) : fullFmt.format(new Date(t)));

  return (
    <>
      <PageHeader
        icon={DashboardOutlined}
        title="Dashboard"
        action={
          <Typography variant="caption" color="text.secondary">
            {data ? `Updated ${timeAgo(data.generatedAt)}` : ''}
            {isFetching && !isLoading ? ' · refreshing…' : ''}
          </Typography>
        }
      />

      {/* Filters: one row, above everything they scope. */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 1, mb: 1.5 }}>
        <ToggleButtonGroup size="small" exclusive value={range} onChange={(_, v) => v && setRange(v)} aria-label="Time range">
          <ToggleButton value="24h" sx={{ px: 1.5 }}>24h</ToggleButton>
          <ToggleButton value="7d" sx={{ px: 1.5 }}>7 days</ToggleButton>
          <ToggleButton value="30d" sx={{ px: 1.5 }}>30 days</ToggleButton>
        </ToggleButtonGroup>
        <IntegrationFilter value={integrationId} onChange={setIntegrationId} />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mx: 1, mb: 1.5 }}>
          {errorMessage(error, 'Could not load the dashboard.')}
        </Alert>
      )}

      {/* KPI tiles */}
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, px: 1 }}>
        <StatCard icon={PowerOutlined} value={k ? `${k.activeIntegrations} / ${k.integrations}` : '—'} label="Active integrations" loading={isLoading} />
        <StatCard icon={MemoryOutlined} value={k ? fmt.format(k.devices) : '—'} label="Devices" loading={isLoading} />
        <StatCard icon={SensorsOutlined} value={k ? fmt.format(k.reporting) : '—'} label="Reporting (last hour)" loading={isLoading} />
        <StatCard icon={NearMeOutlined} value={k ? fmt.format(k.moving) : '—'} label="Moving now" loading={isLoading} />
        <StatCard icon={PlaceOutlined} value={k ? fmt.format(k.positionsIngested) : '—'} label={`Positions ingested, ${range}`} loading={isLoading} />
        <StatCard
          icon={TaskAltOutlined}
          value={k ? (k.successRate == null ? '—' : pct.format(k.successRate)) : '—'}
          label={k ? `Sync success · ${k.failedRuns} failed of ${k.runs}` : 'Sync success'}
          loading={isLoading}
        />
      </Box>

      <Box sx={{ display: 'grid', gap: 1.5, px: 1, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, mb: 1.5 }}>
        <Card title="Positions ingested" subtitle={`Inserted by location syncs, ${RANGE_LABEL[range]}`}>
          {isLoading ? <Skeleton variant="rounded" height={220} /> : (
            <BarChart
              data={data?.series || []}
              series={positionSeries}
              formatTick={formatTick}
              formatTitle={formatTitle}
              ariaLabel={`Positions ingested per period, ${RANGE_LABEL[range]}`}
            />
          )}
        </Card>

        <Card title="Fleet status" subtitle="Right now" action={<Button size="small" component={RouterLink} to="/live-map">Open map</Button>}>
          {isLoading ? <Skeleton variant="rounded" height={160} /> : <FleetBreakdown fleet={data?.fleet} />}
        </Card>
      </Box>

      <Box sx={{ display: 'grid', gap: 1.5, px: 1, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, mb: 1.5 }}>
        <Card title="Sync runs by result" subtitle={`Location and vehicle jobs, ${RANGE_LABEL[range]}`}>
          {isLoading ? <Skeleton variant="rounded" height={240} /> : (
            <>
              <ChartLegend series={runSeries} values={data?.runs} />
              <BarChart
                data={data?.series || []}
                series={runSeries}
                formatTick={formatTick}
                formatTitle={formatTitle}
                ariaLabel={`Sync runs by result per period, ${RANGE_LABEL[range]}`}
              />
            </>
          )}
        </Card>

        <Card title="Recent failures" subtitle={RANGE_LABEL[range]} action={<Button size="small" component={RouterLink} to="/sync-logs">All logs</Button>}>
          {isLoading ? <Skeleton variant="rounded" height={200} /> : <RecentFailures items={data?.recentFailures || []} />}
        </Card>
      </Box>

      <Box sx={{ px: 1 }}>
        <Card title="Integration health" noPadding>
          <IntegrationHealth rows={data?.integrations || []} loading={isLoading} />
        </Card>
      </Box>
    </>
  );
}

function Card({ title, subtitle, action, children, noPadding }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, px: 2, pt: 1.5, pb: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h2">{title}</Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        {action}
      </Box>
      <Box sx={{ px: noPadding ? 0 : 2, pb: noPadding ? 0 : 2, pt: noPadding ? 0 : 3 }}>{children}</Box>
    </Paper>
  );
}

/** One segmented bar (parts of the whole fleet) plus a labelled list with counts. */
function FleetBreakdown({ fleet }) {
  if (!fleet) return null;
  const total = FLEET_ORDER.reduce((s, k) => s + (fleet[k] || 0), 0);
  if (!total) {
    return (
      <Typography variant="body2" color="text.secondary">
        No vehicles yet.
      </Typography>
    );
  }
  const parts = FLEET_ORDER.filter((k) => fleet[k] > 0);
  return (
    <>
      <Box sx={{ display: 'flex', height: 14, gap: '2px', mb: 2 }} role="img" aria-label={parts.map((k) => `${fleetMeta(k).label} ${fleet[k]}`).join(', ')}>
        {parts.map((k, i) => (
          <Tooltip key={k} title={`${fleetMeta(k).label}: ${fleet[k]} (${pct.format(fleet[k] / total)})`}>
            <Box
              sx={{
                flex: fleet[k],
                minWidth: 4,
                bgcolor: fleetMeta(k).color,
                borderTopLeftRadius: i === 0 ? 4 : 0,
                borderBottomLeftRadius: i === 0 ? 4 : 0,
                borderTopRightRadius: i === parts.length - 1 ? 4 : 0,
                borderBottomRightRadius: i === parts.length - 1 ? 4 : 0,
              }}
            />
          </Tooltip>
        ))}
      </Box>
      <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr auto auto', columnGap: 1.25, rowGap: 0.75, alignItems: 'center' }}>
        {FLEET_ORDER.map((k) => (
          <Box key={k} sx={{ display: 'contents' }}>
            <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: fleetMeta(k).color }} />
            <Typography component="dt" variant="body2">
              {fleetMeta(k).label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 700, textAlign: 'right' }}>
              {fmt.format(fleet[k] || 0)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right', minWidth: 44 }}>
              {pct.format((fleet[k] || 0) / total)}
            </Typography>
          </Box>
        ))}
      </Box>
    </>
  );
}

function RecentFailures({ items }) {
  if (!items.length) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'success.main' }}>
        <CheckCircleOutline fontSize="small" />
        <Typography variant="body2">No failed runs in this period.</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ display: 'grid', gap: 1.25 }}>
      {items.map((f) => {
        const Icon = RUN_STATUS[f.status]?.icon || ErrorOutline;
        return (
          <Box key={f._id} sx={{ display: 'flex', gap: 1 }}>
            <Icon fontSize="small" sx={{ color: RUN_STATUS[f.status]?.color, mt: 0.25 }} aria-label={LOG_STATUSES[f.status]?.label} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {f.integrationName || 'Deleted integration'} · {JOB_TYPES[f.jobType] || f.jobType}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {LOG_STATUSES[f.status]?.label} · {timeAgo(f.startedAt)}
                {f.httpStatus ? ` · HTTP ${f.httpStatus}` : ''}
              </Typography>
              {f.errorMessage && (
                <Typography variant="caption" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={f.errorMessage}>
                  {f.errorMessage}
                </Typography>
              )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

const INTEGRATION_STATUS_COLOR = { ACTIVE: 'success', ERROR: 'error', INACTIVE: 'default' };

function LastRun({ run }) {
  if (!run) {
    return (
      <Typography variant="body2" color="text.secondary">
        Never run
      </Typography>
    );
  }
  const s = LOG_STATUSES[run.status] || { label: run.status, chip: 'default' };
  return (
    <Tooltip title={[formatDateTime(run.startedAt), run.errorMessage].filter(Boolean).join(' — ')}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Chip size="small" label={s.label} color={s.chip} variant={s.chip === 'default' ? 'outlined' : 'filled'} />
        <Typography variant="caption" color="text.secondary" noWrap>
          {timeAgo(run.startedAt)}
        </Typography>
      </Box>
    </Tooltip>
  );
}

function IntegrationHealth({ rows, loading }) {
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Integration</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Polling</TableCell>
            <TableCell align="right">Vehicles</TableCell>
            <TableCell align="right">Reporting</TableCell>
            <TableCell>Last location sync</TableCell>
            <TableCell>Last vehicle sync</TableCell>
            <TableCell align="right">Failed runs</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={8}>
                <Skeleton />
              </TableCell>
            </TableRow>
          )}
          {!loading && rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={8}>
                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                  No integrations yet.{' '}
                  <RouterLink to="/api-vendors/new">Add one</RouterLink>
                </Typography>
              </TableCell>
            </TableRow>
          )}
          {rows.map((r) => (
            <TableRow key={r._id} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {r.name}
                </Typography>
                {r.providerName && (
                  <Typography variant="caption" color="text.secondary">
                    {r.providerName}
                  </Typography>
                )}
              </TableCell>
              <TableCell>
                <Chip size="small" label={r.status} color={INTEGRATION_STATUS_COLOR[r.status] || 'default'} variant="outlined" />
              </TableCell>
              <TableCell>{r.pollingEnabled ? `Every ${Math.round((r.intervalSeconds || 300) / 60)} min` : 'Off'}</TableCell>
              <TableCell align="right">{fmt.format(r.vehicles)}</TableCell>
              <TableCell align="right">
                {fmt.format(r.reporting)}
                {r.vehicles > 0 && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {pct.format(r.reporting / r.vehicles)}
                  </Typography>
                )}
              </TableCell>
              <TableCell>
                <LastRun run={r.lastLocations} />
              </TableCell>
              <TableCell>
                <LastRun run={r.lastVehicles} />
              </TableCell>
              <TableCell align="right" sx={{ color: r.failedRuns ? 'error.main' : undefined, fontWeight: r.failedRuns ? 700 : undefined }}>
                {r.failedRuns}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
