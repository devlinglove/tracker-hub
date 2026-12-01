import { useEffect, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Skeleton,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';

import PageHeader from '../components/PageHeader';
import StatsRow from '../components/StatsRow';
import { getAuthType } from '../auth/authTypes';
import { useDeleteIntegrationMutation, useGetIntegrationsQuery } from '../store/api';
import { errorMessage } from '../utils/errors';

// Keys match IntegrationStatus in the backend schema.
const STATUS_COLOR = { ACTIVE: 'success', ERROR: 'error', INACTIVE: 'default' };

function syncText(polling) {
  if (!polling?.enabled) return 'Off';
  const s = polling.intervalSeconds;
  if (s % 3600 === 0) return s === 3600 ? 'Every hour' : `Every ${s / 3600} hours`;
  if (s % 60 === 0) return s === 60 ? 'Every minute' : `Every ${s / 60} minutes`;
  return `Every ${s} seconds`;
}

export default function VendorRegistrationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: rows = [], isLoading, error, refetch } = useGetIntegrationsQuery();
  const [deleteIntegration, { isLoading: deleting }] = useDeleteIntegrationMutation();

  const [toast, setToast] = useState(location.state?.created ? `Saved “${location.state.created}”` : null);
  const [confirm, setConfirm] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  // Clear router state so the toast doesn't come back on refresh.
  useEffect(() => {
    if (location.state?.created) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const doDelete = async () => {
    setDeleteError(null);
    try {
      await deleteIntegration(confirm._id).unwrap();
      setToast(`Deleted “${confirm.name}”`);
      setConfirm(null);
    } catch (err) {
      setDeleteError(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader icon={PowerOutlined} title="API Vendor Registration" />
      <StatsRow />

      <Paper variant="outlined" sx={{ mx: 1, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, pt: 1.5, pb: 1 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h2" component="h2">
              Registered vendors
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Vendor tracker APIs TrackerHub syncs locations from
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/api-vendors/new">
            Add vendor
          </Button>
        </Box>
        <Divider sx={{ mx: 2 }} />

        {error && (
          <Alert severity="error" sx={{ m: 2 }} action={<Button color="inherit" onClick={refetch}>Retry</Button>}>
            {errorMessage(error)}
          </Alert>
        )}

        {!isLoading && !error && rows.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6, px: 2 }}>
            <Typography variant="h3" sx={{ mb: 0.5 }}>
              No vendors registered yet
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Add a vendor’s tracker API to start receiving vehicle locations.
            </Typography>
            <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/api-vendors/new">
              Add vendor
            </Button>
          </Box>
        ) : (
          <TableContainer sx={{ px: 1, pb: 1 }}>
            <Table size="small" sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Integration</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell>API Base URL</TableCell>
                  <TableCell>Authentication</TableCell>
                  <TableCell>Sync</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right" sx={{ width: 56 }}>
                    <span className="sr-only">Actions</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading
                  ? [0, 1, 2].map((i) => (
                      <TableRow key={i}>
                        {Array.from({ length: 7 }).map((_, j) => (
                          <TableCell key={j}>
                            <Skeleton />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  : rows.map((r) => {
                      const vendor = typeof r.providerId === 'object' ? r.providerId : null;
                      return (
                        <TableRow key={r._id} hover>
                          <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                          <TableCell>{vendor?.name ?? '—'}</TableCell>
                          <TableCell
                            sx={{ color: 'text.secondary', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {r.baseUrl || vendor?.baseUrl || '—'}
                          </TableCell>
                          <TableCell>{getAuthType(r.authenticationType)?.label ?? r.authenticationType ?? '—'}</TableCell>
                          <TableCell>{syncText(r.polling)}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              variant="outlined"
                              label={r.status ?? 'unknown'}
                              color={STATUS_COLOR[r.status] ?? 'default'}
                              sx={{ textTransform: 'capitalize' }}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title="Delete">
                              <IconButton size="small" aria-label={`Delete ${r.name}`} onClick={() => setConfirm(r)}>
                                <DeleteOutline fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Dialog open={Boolean(confirm)} onClose={() => !deleting && setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: '1rem', fontWeight: 700 }}>Delete “{confirm?.name}”?</DialogTitle>
        <DialogContent>
          <DialogContentText variant="body2">
            TrackerHub stops syncing from this vendor account. Locations already received are kept.
          </DialogContentText>
          {deleteError && <Alert severity="error" sx={{ mt: 2 }}>{deleteError}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setConfirm(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={doDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete integration'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={5000}
        onClose={() => setToast(null)}
        message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      />
    </>
  );
}
