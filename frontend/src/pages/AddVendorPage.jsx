import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import LinkIcon from '@mui/icons-material/Link';

import PageHeader from '../components/PageHeader';
import StatsRow from '../components/StatsRow';
import SummaryList from '../components/SummaryList';
import ConnectionStatus from '../components/ConnectionStatus';
import AuthFields from '../auth/AuthFields';
import RequestPreview from '../auth/RequestPreview';
import {
  authTypesForProvider,
  buildAuthPayload,
  getAuthType,
  getPath,
  initialAuth,
  setPath,
  validateAuth,
} from '../auth/authTypes';
import {
  useCreateIntegrationMutation,
  useGetProvidersQuery,
  useTestConnectionMutation,
} from '../store/api';
import { errorMessage } from '../utils/errors';

const STEPS = ['Vendor and connection', 'Authentication', 'Sync'];
const MIN_INTERVAL = 10; // matches @Min(10) in CreateIntegrationDto

const SYNC_OPTIONS = [
  { value: '60', label: 'Every minute' },
  { value: '300', label: 'Every 5 minutes' },
  { value: '900', label: 'Every 15 minutes' },
  { value: '1800', label: 'Every 30 minutes' },
  { value: '3600', label: 'Every hour' },
  { value: 'custom', label: 'Custom interval' },
  { value: 'off', label: 'Off (don’t sync)' },
];

const grid3 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } };

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function AddVendorPage() {
  const navigate = useNavigate();
  const compact = useMediaQuery((t) => t.breakpoints.down('sm'));

  const { data: providers = [], isLoading: providersLoading, error: providersError } = useGetProvidersQuery();
  const [createIntegration, { isLoading: saving, error: saveError }] = useCreateIntegrationMutation();
  const [testConnection] = useTestConnectionMutation();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ providerId: '', name: '', baseUrl: '', sync: '300', customSeconds: 120 });
  const [auth, setAuth] = useState(null);
  const [errors, setErrors] = useState({});
  const [test, setTest] = useState({ state: 'idle', message: '' });

  const provider = providers.find((p) => p._id === form.providerId);
  const availableAuthTypes = useMemo(() => authTypesForProvider(provider), [provider]);
  const authDef = getAuthType(auth?.type);

  // A test result only applies to the exact settings it was run with.
  const fingerprint = JSON.stringify([form.providerId, form.baseUrl.trim(), auth]);
  useEffect(() => {
    setTest((t) => (t.state === 'idle' ? t : { state: 'idle', message: '' }));
  }, [fingerprint]);

  // ---- field handlers ------------------------------------------------------

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const selectProvider = (providerId) => {
    const p = providers.find((x) => x._id === providerId);
    setForm((f) => ({ ...f, providerId, baseUrl: f.baseUrl || p?.defaultBaseUrl || '' }));
    setErrors((e) => ({ ...e, providerId: undefined }));

    const allowed = authTypesForProvider(p).map((t) => t.value);
    if (p?.defaultAuthType && allowed.includes(p.defaultAuthType)) {
      setAuth(initialAuth(p.defaultAuthType, p.authDefaults));
    } else if (auth && !allowed.includes(auth.type)) {
      setAuth(null);
    }
  };

  const selectAuthType = (type) => {
    if (auth?.type === type) return;
    let next = initialAuth(type, provider?.defaultAuthType === type ? provider.authDefaults : undefined);
    // Keep anything already typed into a field the new type also has.
    if (auth) {
      getAuthType(type).fields.forEach((f) => {
        const prev = getPath(auth, f.path);
        if (prev !== undefined && prev !== '') next = setPath(next, f.path, prev);
      });
    }
    setAuth(next);
    setErrors({});
  };

  const setAuthField = (path, value) => {
    setAuth((a) => setPath(a, path, value));
    setErrors((e) => ({ ...e, [path]: undefined }));
  };

  // ---- validation ----------------------------------------------------------

  const stepErrors = (s) => {
    const e = {};
    if (s === 0) {
      if (!form.providerId) e.providerId = 'Choose the tracker vendor';
      if (!form.name.trim()) e.name = 'Give this integration a name';
      if (!form.baseUrl.trim()) e.baseUrl = 'Enter the vendor API base URL';
      else if (!isHttpUrl(form.baseUrl.trim())) e.baseUrl = 'Use a full URL starting with https:// or http://';
    }
    if (s === 1) {
      if (!auth) e.authType = 'Choose how this integration signs in';
      else Object.assign(e, validateAuth(auth));
    }
    if (s === 2 && form.sync === 'custom') {
      const n = Number(form.customSeconds);
      if (!Number.isFinite(n) || n < MIN_INTERVAL) e.customSeconds = `Use ${MIN_INTERVAL} seconds or more`;
    }
    return e;
  };

  const validateStep = (s) => {
    const e = stepErrors(s);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ---- actions -------------------------------------------------------------

  const runTest = async () => {
    if (!validateStep(0)) return setStep(0);
    if (!validateStep(1)) return;

    setTest({ state: 'testing', message: '' });
    try {
      const result = await testConnection({
        providerId: form.providerId,
        baseUrl: form.baseUrl.trim(),
        authentication: buildAuthPayload(auth),
      }).unwrap();
      setTest(
        result.ok
          ? { state: 'ok', message: `Connected, ${result.recordsFetched} vehicle${result.recordsFetched === 1 ? '' : 's'}` }
          : { state: 'failed', message: result.message || 'Connection failed' },
      );
    } catch (err) {
      setTest({ state: 'failed', message: errorMessage(err) });
    }
  };

  const submit = async () => {
    for (const s of [0, 1, 2]) {
      if (!validateStep(s)) return setStep(s);
    }
    const pollingEnabled = form.sync !== 'off';
    const interval = form.sync === 'custom' ? Number(form.customSeconds) : Number(form.sync);

    const payload = {
      providerId: form.providerId,
      name: form.name.trim(),
      baseUrl: form.baseUrl.trim().replace(/\/$/, ''),
      authentication: buildAuthPayload(auth),
      pollingEnabled,
      ...(pollingEnabled ? { pollingIntervalSeconds: interval } : {}),
    };

    try {
      await createIntegration(payload).unwrap();
      navigate('/api-vendors', { state: { created: payload.name } });
    } catch {
      /* error shown from mutation state */
    }
  };

  const syncLabel =
    form.sync === 'off'
      ? 'Off'
      : form.sync === 'custom'
        ? `Every ${form.customSeconds} seconds`
        : SYNC_OPTIONS.find((o) => o.value === form.sync)?.label;

  // ---- render --------------------------------------------------------------

  return (
    <>
      <PageHeader icon={PowerOutlined} title="API Vendor Registration" />
      <StatsRow />

      <Paper variant="outlined" sx={{ mx: 1, borderRadius: 2 }}>
        <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
          <Typography variant="h2" component="h2">
            Add Vendor
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Connect a vendor tracker API
          </Typography>
        </Box>
        <Divider sx={{ mx: 2 }} />

        <Box sx={{ px: 2, py: 2 }}>
          <Stepper activeStep={step} alternativeLabel={compact} sx={{ mb: 3, maxWidth: 640 }}>
            {STEPS.map((label, i) => (
              <Step key={label} completed={i < step}>
                <StepLabel slotProps={{ label: { sx: { fontSize: '0.8125rem' } } }}>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {step === 0 && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              {providersError && <Alert severity="error">Couldn’t load vendors. {errorMessage(providersError)}</Alert>}
              {!providersLoading && !providersError && providers.length === 0 && (
                <Alert severity="info">No vendors exist yet. Create one with POST /api/providers, then reload.</Alert>
              )}
              <Box sx={grid3}>
                <TextField
                  select
                  label="Vendor"
                  required
                  value={form.providerId}
                  onChange={(e) => selectProvider(e.target.value)}
                  error={Boolean(errors.providerId)}
                  helperText={errors.providerId}
                  disabled={providersLoading}
                >
                  {providers.map((p) => (
                    <MenuItem key={p._id} value={p._id} disabled={!p.isActive}>
                      {p.name}
                      {!p.isActive && (
                        <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                          inactive
                        </Typography>
                      )}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="API Base URL"
                  required
                  placeholder="https://api.vendor.com/v1"
                  value={form.baseUrl}
                  onChange={(e) => setField('baseUrl', e.target.value)}
                  error={Boolean(errors.baseUrl)}
                  helperText={errors.baseUrl}
                  inputMode="url"
                />
                <TextField
                  label="Integration name"
                  required
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  error={Boolean(errors.name)}
                  helperText={errors.name || 'Unique per vendor, e.g. Lahore depot fleet'}
                />
              </Box>
            </Box>
          )}

          {step === 1 && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={grid3}>
                <TextField
                  select
                  label="Authentication type"
                  required
                  value={auth?.type ?? ''}
                  onChange={(e) => selectAuthType(e.target.value)}
                  error={Boolean(errors.authType)}
                  helperText={errors.authType || authDef?.summary}
                >
                  {availableAuthTypes.map((t) => (
                    <MenuItem key={t.value} value={t.value}>
                      {t.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>

              {auth && <AuthFields auth={auth} errors={errors} onFieldChange={setAuthField} />}

              {auth && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                  <Button
                    variant="outlined"
                    startIcon={<LinkIcon />}
                    onClick={runTest}
                    disabled={test.state === 'testing'}
                    sx={{ minHeight: 36 }}
                  >
                    Test connection
                  </Button>
                  <ConnectionStatus state={test.state} message={test.message} />
                </Box>
              )}

              {auth && <RequestPreview auth={auth} baseUrl={form.baseUrl} />}
            </Box>
          )}

          {step === 2 && (
            <Box sx={{ display: 'grid', gap: 2.5 }}>
              <Box sx={grid3}>
                <TextField select label="Sync interval" value={form.sync} onChange={(e) => setField('sync', e.target.value)}>
                  {SYNC_OPTIONS.map((o) => (
                    <MenuItem key={o.value} value={o.value}>
                      {o.label}
                    </MenuItem>
                  ))}
                </TextField>
                {form.sync === 'custom' && (
                  <TextField
                    label="Seconds between syncs"
                    type="number"
                    value={form.customSeconds}
                    onChange={(e) => setField('customSeconds', e.target.value)}
                    error={Boolean(errors.customSeconds)}
                    helperText={errors.customSeconds || `Minimum ${MIN_INTERVAL} seconds`}
                    slotProps={{ htmlInput: { min: MIN_INTERVAL, step: 10 } }}
                  />
                )}
              </Box>

              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>
                  Check before saving
                </Typography>
                <SummaryList
                  items={[
                    ['Vendor', provider?.name || '—'],
                    ['Integration name', form.name || '—'],
                    ['API Base URL', form.baseUrl || '—'],
                    ['Authentication', authDef?.label || '—'],
                    ['Connection test', test.state === 'ok' ? test.message : 'Not run for these settings'],
                    ['Sync', syncLabel],
                  ]}
                />
              </Box>

              {saveError && (
                <Alert severity="error">Integration wasn’t saved. {errorMessage(saveError)}</Alert>
              )}
            </Box>
          )}
        </Box>

        <Divider sx={{ mx: 2 }} />
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, px: 2, py: 1.25 }}>
          {step > 0 && (
            <Button onClick={() => setStep((s) => s - 1)} disabled={saving} sx={{ mr: 'auto' }}>
              Back
            </Button>
          )}
          <Button variant="outlined" onClick={() => navigate('/api-vendors')} disabled={saving}>
            Cancel
          </Button>
          {step < STEPS.length - 1 ? (
            <Button variant="contained" onClick={() => validateStep(step) && setStep((s) => s + 1)}>
              Continue
            </Button>
          ) : (
            <Button variant="contained" onClick={submit} disabled={saving}>
              {saving ? 'Saving…' : 'Save integration'}
            </Button>
          )}
        </Box>
      </Paper>
    </>
  );
}
