import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  Step,
  StepLabel,
  Stepper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import LinkIcon from '@mui/icons-material/Link';

import PageHeader from '../components/PageHeader';
import StatsRow from '../components/StatsRow';
import SummaryList from '../components/SummaryList';
import ConnectionStatus from '../components/ConnectionStatus';
import ConnectionSteps from '../components/ConnectionSteps';
import AuthFields from '../auth/AuthFields';
import RequestPreview from '../auth/RequestPreview';
import { buildCredentials, getAuthType, providerAuthType, validateCredentials } from '../auth/authTypes';
import ProviderFields from '../provider/ProviderFields';
import {
  buildProviderPayload,
  codeFromName,
  initialProviderDraft,
  setPath,
  validateProviderDraft,
} from '../provider/providerForm';
import {
  useCreateIntegrationMutation,
  useGetAdaptersQuery,
  useGetProvidersQuery,
  useTestConnectionMutation,
} from '../store/api';
import { errorMessage } from '../utils/errors';

const STEPS = ['Provider', 'Integration', 'Sync and save'];
const MIN_INTERVAL = 30; // matches @Min(30) on polling.intervalSeconds
const DEFAULT_TIMEZONE = 'Asia/Karachi'; // matches the schema default

const SYNC_OPTIONS = [
  { value: '60', label: 'Every minute' },
  { value: '300', label: 'Every 5 minutes' },
  { value: '900', label: 'Every 15 minutes' },
  { value: '1800', label: 'Every 30 minutes' },
  { value: '3600', label: 'Every hour' },
  { value: 'custom', label: 'Custom interval' },
  { value: 'off', label: 'Off (don’t sync)' },
];

const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [DEFAULT_TIMEZONE, 'UTC'];
  }
})();

const grid3 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } };

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const cleanUrl = (url) => url.trim().replace(/\/+$/, '');

/** Errors for step 2 are prefixed so they can't collide with provider field paths. */
const CRED = 'cred.';
const INT = 'int.';

export default function AddVendorPage() {
  const navigate = useNavigate();
  const compact = useMediaQuery((t) => t.breakpoints.down('sm'));

  const { data: providers = [], isLoading: providersLoading, error: providersError } = useGetProvidersQuery();
  const { data: adapters = [] } = useGetAdaptersQuery();
  const [createIntegration, { isLoading: saving, error: saveError }] = useCreateIntegrationMutation();
  const [testConnection] = useTestConnectionMutation();

  const [step, setStep] = useState(0);
  const [mode, setMode] = useState('new'); // 'new' | 'existing'
  const [draft, setDraft] = useState(initialProviderDraft);
  const [providerId, setProviderId] = useState('');
  const [form, setForm] = useState({ name: '', baseUrl: '', sync: '300', customSeconds: 120, timezone: DEFAULT_TIMEZONE });
  const [credentials, setCredentials] = useState({});
  const [errors, setErrors] = useState({});
  const [test, setTest] = useState({ state: 'idle', message: '' });

  const existingProvider = providers.find((p) => p._id === providerId);
  const draftPayload = useMemo(() => buildProviderPayload(draft), [draft]);
  // The provider this integration will use, saved or not. Same shape either way.
  const provider = mode === 'new' ? draftPayload : existingProvider;

  const authType = providerAuthType(provider);
  const authDef = getAuthType(authType);
  const effectiveBaseUrl = form.baseUrl.trim() || provider?.baseUrl || '';

  // Credentials for a different auth type don't carry over.
  const lastAuthType = useRef(authType);
  useEffect(() => {
    if (lastAuthType.current !== authType) setCredentials({});
    lastAuthType.current = authType;
  }, [authType]);

  // A test result only applies to the exact settings it was run with.
  const fingerprint = JSON.stringify([mode, mode === 'new' ? draftPayload : providerId, form.baseUrl.trim(), credentials]);
  useEffect(() => {
    setTest((t) => (t.state === 'idle' ? t : { state: 'idle', message: '' }));
  }, [fingerprint]);

  // ---- field handlers ------------------------------------------------------

  const clearError = (key) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

  const setDraftField = (path, value) => {
    setDraft((d) => {
      let next = setPath(d, path, value);
      if (path === 'code') next.codeEdited = value.trim() !== '';
      if (path === 'name' && !d.codeEdited) next = { ...next, code: codeFromName(value) };
      return next;
    });
    clearError(path);
    if (path === 'name') clearError('code');
  };

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearError(INT + key);
  };

  const setCredential = (key, value) => {
    setCredentials((c) => ({ ...c, [key]: value }));
    clearError(CRED + key);
  };

  // ---- validation ----------------------------------------------------------

  const stepErrors = (s) => {
    const e = {};
    if (s === 0) {
      if (mode === 'existing') {
        if (!providerId) e.providerId = 'Choose a provider';
      } else {
        Object.assign(e, validateProviderDraft(draft));
        const clash = providers.find((p) => p.code === draft.code.trim().toUpperCase());
        if (!e.code && clash) e.code = `${clash.name} already uses this code. Choose “Existing provider” to add an integration to it`;
      }
    }
    if (s === 1) {
      if (!form.name.trim()) e[`${INT}name`] = 'Give this integration a name';
      if (form.baseUrl.trim() && !isHttpUrl(form.baseUrl.trim()))
        e[`${INT}baseUrl`] = 'Use a full URL starting with https:// or http://';
      Object.entries(validateCredentials(authType, credentials)).forEach(([k, v]) => (e[CRED + k] = v));
    }
    if (s === 2) {
      if (form.sync === 'custom') {
        const n = Number(form.customSeconds);
        if (!Number.isFinite(n) || n < MIN_INTERVAL) e[`${INT}customSeconds`] = `Use ${MIN_INTERVAL} seconds or more`;
      }
      if (!form.timezone) e[`${INT}timezone`] = 'Choose a timezone';
    }
    return e;
  };

  const validateStep = (s) => {
    const e = stepErrors(s);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const credentialErrors = Object.fromEntries(
    Object.entries(errors)
      .filter(([k, v]) => k.startsWith(CRED) && v)
      .map(([k, v]) => [k.slice(CRED.length), v]),
  );

  // ---- actions -------------------------------------------------------------

  /** Provider reference + connection fields shared by test and save. */
  const connectionFields = () => {
    const creds = buildCredentials(authType, credentials);
    return {
      ...(mode === 'new' ? { provider: draftPayload } : { providerId }),
      ...(form.baseUrl.trim() ? { baseUrl: cleanUrl(form.baseUrl) } : {}),
      authenticationType: authType,
      ...(creds ? { credentials: creds } : {}),
    };
  };

  const runTest = async () => {
    if (!validateStep(0)) return setStep(0);
    if (!validateStep(1)) return;

    setTest({ state: 'testing', message: '' });
    try {
      const result = await testConnection(connectionFields()).unwrap();
      setTest(
        result.ok
          ? {
              state: 'ok',
              message: result.verified ? 'Authentication works' : result.message || 'Nothing to verify',
              result,
            }
          : { state: 'failed', message: result.message || 'Connection failed', result },
      );
    } catch (err) {
      setTest({ state: 'failed', message: errorMessage(err) });
    }
  };

  const submit = async () => {
    for (const s of [0, 1, 2]) {
      if (!validateStep(s)) return setStep(s);
    }
    const enabled = form.sync !== 'off';
    const intervalSeconds = form.sync === 'custom' ? Number(form.customSeconds) : Number(form.sync);

    const payload = {
      ...connectionFields(),
      name: form.name.trim(),
      polling: enabled ? { enabled, intervalSeconds } : { enabled },
      timezone: form.timezone,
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

  const intField = (key, helper) => ({
    value: form[key],
    onChange: (e) => setField(key, e.target.value),
    error: Boolean(errors[INT + key]),
    helperText: errors[INT + key] || helper,
  });

  // ---- render --------------------------------------------------------------

  return (
    <>
      <PageHeader icon={PowerOutlined} title="API Vendor Registration" />
      <StatsRow />

      <Paper variant="outlined" sx={{ mx: 1, borderRadius: 2 }}>
        <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
          <Typography variant="h2" component="h2">
            Add integration
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Connect a tracker provider account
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
            <Box sx={{ display: 'grid', gap: 2.5 }}>
              <ToggleButtonGroup
                exclusive
                size="small"
                color="primary"
                value={mode}
                onChange={(_, v) => {
                  if (!v) return;
                  setMode(v);
                  setErrors({});
                }}
                aria-label="Provider"
                sx={{ justifySelf: 'start' }}
              >
                <ToggleButton value="new">New provider</ToggleButton>
                <ToggleButton value="existing" disabled={providers.length === 0 && !providersLoading}>
                  Existing provider
                </ToggleButton>
              </ToggleButtonGroup>

              {providersError && <Alert severity="error">Couldn’t load providers. {errorMessage(providersError)}</Alert>}

              {mode === 'new' ? (
                <ProviderFields draft={draft} errors={errors} onChange={setDraftField} adapters={adapters} />
              ) : (
                <Box sx={{ display: 'grid', gap: 2 }}>
                  <Box sx={grid3}>
                    <TextField
                      select
                      label="Provider"
                      required
                      value={providerId}
                      onChange={(e) => {
                        setProviderId(e.target.value);
                        clearError('providerId');
                      }}
                      error={Boolean(errors.providerId)}
                      helperText={errors.providerId || 'Add another account to a provider you already set up'}
                      disabled={providersLoading}
                    >
                      {providers.map((p) => (
                        <MenuItem key={p._id} value={p._id} disabled={!p.isActive}>
                          {p.name}
                          <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                            {p.code}
                            {!p.isActive && ' · inactive'}
                          </Typography>
                        </MenuItem>
                      ))}
                    </TextField>
                  </Box>
                  {existingProvider && (
                    <SummaryList
                      items={[
                        ['Base URL', existingProvider.baseUrl || '—'],
                        ['Authentication', getAuthType(providerAuthType(existingProvider))?.label ?? '—'],
                        ['Adapter', existingProvider.adapterKey || '—'],
                        [
                          'Locations endpoint',
                          existingProvider.endpoints?.locations
                            ? `${existingProvider.endpoints.locations.method} ${existingProvider.endpoints.locations.path}`
                            : '—',
                        ],
                      ]}
                    />
                  )}
                </Box>
              )}
            </Box>
          )}

          {step === 1 && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={grid3}>
                <TextField
                  label="Integration name"
                  required
                  {...intField('name', `Unique per provider, e.g. Lahore depot fleet`)}
                />
                <TextField
                  label="API Base URL override"
                  placeholder={provider?.baseUrl || 'https://api.provider.com'}
                  inputMode="url"
                  {...intField('baseUrl', provider?.baseUrl ? `Leave empty to use ${provider.baseUrl}` : 'Leave empty to use the provider’s URL')}
                />
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600 }}>
                  Authentication
                </Typography>
                <Typography variant="body2">{authDef?.label ?? authType}</Typography>
                <Typography variant="caption" color="text.secondary">
                  Set by {provider?.name || 'the provider'}. Enter this account’s credentials.
                </Typography>
              </Box>

              <AuthFields type={authType} credentials={credentials} errors={credentialErrors} onFieldChange={setCredential} />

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
              {test.state !== 'testing' && <ConnectionSteps result={test.result} />}

              <RequestPreview provider={provider} credentials={credentials} baseUrl={effectiveBaseUrl} />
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
                    {...intField('customSeconds', `Minimum ${MIN_INTERVAL} seconds`)}
                    slotProps={{ htmlInput: { min: MIN_INTERVAL, step: 10 } }}
                  />
                )}
                <Autocomplete
                  options={TIMEZONES}
                  value={form.timezone}
                  onChange={(_, value) => setField('timezone', value ?? '')}
                  disableClearable
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Timezone"
                      required
                      error={Boolean(errors[`${INT}timezone`])}
                      helperText={errors[`${INT}timezone`] || 'Used to read provider timestamps'}
                    />
                  )}
                />
              </Box>

              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>
                  Check before saving
                </Typography>
                <SummaryList
                  items={[
                    [
                      'Provider',
                      provider ? `${provider.name} (${mode === 'new' ? 'new, created on save' : 'existing'})` : '—',
                    ],
                    ['Integration name', form.name || '—'],
                    ['API Base URL', form.baseUrl.trim() ? cleanUrl(form.baseUrl) : `${provider?.baseUrl || '—'} (provider default)`],
                    ['Authentication', authDef?.label || '—'],
                    ['Connection test', test.state === 'ok' ? test.message : 'Not run for these settings'],
                    ['Sync', syncLabel],
                    ['Timezone', form.timezone],
                  ]}
                />
              </Box>

              {saveError && <Alert severity="error">Integration wasn’t saved. {errorMessage(saveError)}</Alert>}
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
              {saving ? 'Saving…' : mode === 'new' ? 'Save provider and integration' : 'Save integration'}
            </Button>
          )}
        </Box>
      </Paper>
    </>
  );
}
