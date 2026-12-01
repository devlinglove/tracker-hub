import { Fragment, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  Collapse,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Switch,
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
import SyncOutlined from '@mui/icons-material/SyncOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import SkipNextOutlined from '@mui/icons-material/SkipNextOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import RefreshIcon from '@mui/icons-material/Refresh';

import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import IntegrationFilter from '../components/IntegrationFilter';
import { useGetSyncLogsQuery, useGetSyncLogSummaryQuery } from '../store/api';
import { errorMessage } from '../utils/errors';
import { formatDateTime, formatDuration, JOB_TYPES, LOG_STATUSES, timeAgo } from '../utils/fleet';

const REFRESH_MS = 30_000;

function StatusChip({ status }) {
  const s = LOG_STATUSES[status] || { label: status, chip: 'default' };
  return <Chip size="small" label={s.label} color={s.chip} variant={s.chip === 'default' ? 'outlined' : 'filled'} />;
}

export default function SyncLogsPage() {
  const [integrationId, setIntegrationId] = useState('');
  const [jobType, setJobType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(25);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const polling = { pollingInterval: autoRefresh ? REFRESH_MS : 0, skipPollingIfUnfocused: true };

  const summary = useGetSyncLogSummaryQuery(undefined, polling);
  const logs = useGetSyncLogsQuery({ integrationId, jobType, status, page: page + 1, limit }, polling);

  const last24h = summary.data?.last24h || {};
  const latest = summary.data?.latest || [];
  const items = logs.data?.items || [];

  const filter = (fn) => (v) => {
    fn(v);
    setPage(0);
  };

  const refresh = () => {
    summary.refetch();
    logs.refetch();
  };

  return (
    <>
      <PageHeader
        icon={SyncOutlined}
        title="Sync Logs"
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FormControlLabel
              control={<Switch size="small" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />}
              label={<Typography variant="body2">Auto-refresh</Typography>}
            />
            <Tooltip title="Refresh">
              <span>
                <IconButton size="small" onClick={refresh} disabled={logs.isFetching} aria-label="Refresh logs">
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        }
      />

      <Typography variant="caption" color="text.secondary" sx={{ px: 1, display: 'block', mb: 0.75 }}>
        Last 24 hours
      </Typography>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, px: 1 }}>
        <StatCard icon={CheckCircleOutline} value={last24h.success ?? 0} label="Successful runs" loading={summary.isLoading} />
        <StatCard icon={ErrorOutline} value={last24h.failed ?? 0} label="Failed runs" loading={summary.isLoading} />
        <StatCard icon={WarningAmberOutlined} value={last24h.partial ?? 0} label="Partial runs" loading={summary.isLoading} />
        <StatCard icon={SkipNextOutlined} value={last24h.skipped ?? 0} label="Skipped runs" loading={summary.isLoading} />
      </Box>

      {(summary.error || logs.error) && (
        <Alert severity="error" sx={{ mx: 1, mb: 1.5 }}>
          {errorMessage(summary.error || logs.error, 'Could not load sync logs.')}
        </Alert>
      )}

      {/* Latest run of each job */}
      <Paper variant="outlined" sx={{ mx: 1, mb: 2, borderRadius: 2 }}>
        <Typography variant="h2" sx={{ px: 2, pt: 1.5, pb: 1 }}>
          Current job status
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Integration</TableCell>
                <TableCell>Job</TableCell>
                <TableCell>Last result</TableCell>
                <TableCell>Last run</TableCell>
                <TableCell align="right">Fetched</TableCell>
                <TableCell>Error</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {summary.isLoading && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton />
                  </TableCell>
                </TableRow>
              )}
              {!summary.isLoading && latest.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                      No jobs have run yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {latest.map((l) => (
                <TableRow key={l._id} hover sx={{ cursor: 'pointer' }} onClick={() => { setIntegrationId(l.integrationId); setJobType(l.jobType); setStatus(''); setPage(0); }}>
                  <TableCell sx={{ fontWeight: 600 }}>{l.integrationName || <Tooltip title={String(l.integrationId)}><span>Deleted integration</span></Tooltip>}</TableCell>
                  <TableCell>{JOB_TYPES[l.jobType] || l.jobType}</TableCell>
                  <TableCell>
                    <StatusChip status={l.status} />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title={formatDateTime(l.startedAt)}>
                      <span>{timeAgo(l.startedAt)}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell align="right">{l.recordsFetched ?? 0}</TableCell>
                  <TableCell sx={{ maxWidth: 360, color: 'error.main' }}>
                    <Typography variant="body2" noWrap title={l.errorMessage}>
                      {l.status === 'failed' || l.status === 'partial' ? l.errorMessage || '—' : '—'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* All runs */}
      <Paper variant="outlined" sx={{ mx: 1, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 2, pt: 1.5, pb: 1 }}>
          <Typography variant="h2" sx={{ flex: 1, minWidth: 120 }}>
            Job runs
          </Typography>
          <IntegrationFilter value={integrationId} onChange={filter(setIntegrationId)} />
          <TextField select label="Job" value={jobType} onChange={(e) => filter(setJobType)(e.target.value)} sx={{ minWidth: 140 }} fullWidth={false}>
            <MenuItem value="">All jobs</MenuItem>
            {Object.entries(JOB_TYPES).map(([k, label]) => (
              <MenuItem key={k} value={k}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField select label="Result" value={status} onChange={(e) => filter(setStatus)(e.target.value)} sx={{ minWidth: 140 }} fullWidth={false}>
            <MenuItem value="">All results</MenuItem>
            {Object.entries(LOG_STATUSES).map(([k, s]) => (
              <MenuItem key={k} value={k}>
                {s.label}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Started</TableCell>
                <TableCell>Integration</TableCell>
                <TableCell>Job</TableCell>
                <TableCell>Result</TableCell>
                <TableCell align="right">Fetched</TableCell>
                <TableCell align="right">Inserted</TableCell>
                <TableCell align="right">Updated</TableCell>
                <TableCell align="right">Failed</TableCell>
                <TableCell align="right">Duration</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {logs.isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 10 }).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!logs.isLoading && items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10}>
                    <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                      No job runs match the filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {items.map((l) => (
                <LogRow key={l._id} log={l} />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={logs.data?.total ?? 0}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={limit}
          onRowsPerPageChange={(e) => {
            setLimit(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50, 100]}
        />
      </Paper>
    </>
  );
}

function LogRow({ log: l }) {
  const [open, setOpen] = useState(false);
  const hasError = Boolean(l.errorMessage);

  return (
    <Fragment>
      <TableRow hover sx={{ '& > td': { borderBottom: open ? 'none' : undefined } }}>
        <TableCell padding="checkbox">
          <IconButton size="small" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Hide details' : 'Show details'} aria-expanded={open}>
            {open ? <KeyboardArrowUp fontSize="small" /> : <KeyboardArrowDown fontSize="small" />}
          </IconButton>
        </TableCell>
        <TableCell sx={{ whiteSpace: 'nowrap' }}>
          {formatDateTime(l.startedAt)}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {timeAgo(l.startedAt)}
          </Typography>
        </TableCell>
        <TableCell>
          {l.integrationName || <Tooltip title={String(l.integrationId)}><span>Deleted integration</span></Tooltip>}
          {l.providerName && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {l.providerName}
            </Typography>
          )}
        </TableCell>
        <TableCell>{JOB_TYPES[l.jobType] || l.jobType}</TableCell>
        <TableCell>
          <StatusChip status={l.status} />
          {hasError && !open && (
            <Typography variant="caption" color="error" noWrap sx={{ display: 'block', maxWidth: 220 }} title={l.errorMessage}>
              {l.errorMessage}
            </Typography>
          )}
        </TableCell>
        <TableCell align="right">{l.recordsFetched ?? 0}</TableCell>
        <TableCell align="right">{l.recordsInserted ?? 0}</TableCell>
        <TableCell align="right">{l.recordsUpdated ?? 0}</TableCell>
        <TableCell align="right" sx={{ color: l.recordsFailed ? 'error.main' : undefined }}>
          {l.recordsFailed ?? 0}
        </TableCell>
        <TableCell align="right">{formatDuration(l.durationMs)}</TableCell>
      </TableRow>
      <TableRow>
        <TableCell colSpan={10} sx={{ py: 0 }}>
          <Collapse in={open} unmountOnExit>
            <Box sx={{ py: 1.5, px: 1, display: 'grid', gap: 1 }}>
              <Detail label="Completed" value={formatDateTime(l.completedAt)} />
              {l.httpStatus != null && <Detail label="HTTP status" value={l.httpStatus} />}
              {hasError && (
                <Alert severity={l.status === 'partial' ? 'warning' : 'error'} sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {l.errorMessage}
                </Alert>
              )}
              {l.metadata && Object.keys(l.metadata).length > 0 && (
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Details
                  </Typography>
                  <Box
                    component="pre"
                    sx={{ m: 0, mt: 0.5, p: 1.25, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, overflow: 'auto', maxHeight: 240 }}
                  >
                    {JSON.stringify(l.metadata, null, 2)}
                  </Box>
                </Box>
              )}
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </Fragment>
  );
}

function Detail({ label, value }) {
  return (
    <Typography variant="body2">
      <Box component="span" sx={{ color: 'text.secondary', mr: 1 }}>
        {label}
      </Box>
      {value}
    </Typography>
  );
}
