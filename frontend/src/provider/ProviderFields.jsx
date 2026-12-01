import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Autocomplete,
  Box,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import { AUTH_TYPES } from '../auth/authTypes';
import { CREDENTIAL_PLACEMENTS, HTTP_METHODS, REQUEST_PLACEMENTS, usesLogin } from './providerForm';

const grid3 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } };
const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '0.8125rem' };

function Section({ title, caption, children }) {
  return (
    <Box component="section" sx={{ display: 'grid', gap: 1.5 }}>
      <Box>
        <Typography variant="h3">{title}</Typography>
        {caption && (
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        )}
      </Box>
      {children}
    </Box>
  );
}

function More({ title, children }) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&::before': { display: 'none' } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 40, '& .MuiAccordionSummary-content': { my: 0.75 } }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ display: 'grid', gap: 2 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

/**
 * Renders every provider field. `field(path)` wires value, onChange and
 * error/helper text for a draft path such as 'auth.endpoint'.
 */
export default function ProviderFields({ draft, errors, onChange, adapters = [] }) {
  const field = (path, helper) => {
    const value = path.split('.').reduce((acc, k) => acc?.[k], draft);
    return {
      id: `provider-${path}`,
      value: value ?? '',
      onChange: (e) => onChange(path, e.target.value),
      error: Boolean(errors[path]),
      helperText: errors[path] || helper,
    };
  };
  const json = (path, label, helper) => (
    <TextField
      {...field(path, helper)}
      label={label}
      multiline
      minRows={2}
      placeholder='{ "key": "value" }'
      slotProps={{ htmlInput: { style: mono, spellCheck: false } }}
    />
  );
  const select = (path, label, options, helper) => (
    <TextField {...field(path, helper)} select label={label}>
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
  const methods = HTTP_METHODS.map((m) => ({ value: m, label: m }));

  const a = draft.auth;
  const login = usesLogin(a);
  const isUserPass = a.type === 'USERNAME_PASSWORD';
  const isCredentialPair = isUserPass || a.type === 'APP_CREDENTIALS';

  const placementHelper = login
    ? 'Where the login request carries the credentials. Auto: body for POST, query for GET'
    : isUserPass
      ? 'Sent on every request. Auto: HTTP Basic auth'
      : 'Sent on every request. Auto: headers';

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <Section title="Provider" caption="The tracker company, e.g. eDrive. One provider can have many integrations.">
        <Box sx={grid3}>
          <TextField {...field('name')} label="Provider name" required />
          <TextField
            {...field('code', 'Unique. Stored in capitals')}
            label="Code"
            required
            slotProps={{ htmlInput: { style: { textTransform: 'uppercase' } } }}
          />
          <Autocomplete
            freeSolo
            options={adapters}
            value={draft.adapterKey}
            onChange={(_, v) => onChange('adapterKey', v ?? '')}
            onInputChange={(_, v) => onChange('adapterKey', v)}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Adapter"
                required
                error={Boolean(errors.adapterKey)}
                helperText={errors.adapterKey || 'Adapter in backend/src/trackers/adaptors that fetches this provider’s locations'}
              />
            )}
          />
          <TextField {...field('baseUrl')} label="Base URL" required placeholder="https://api.provider.com" inputMode="url" />
          <TextField {...field('description')} label="Description" sx={{ gridColumn: { lg: 'span 2' } }} />
        </Box>
      </Section>

      <Section title="Authentication" caption="How TrackerHub signs in to this provider. Integrations only supply the secret values.">
        <Box sx={grid3}>
          {select(
            'auth.type',
            'Authentication type',
            AUTH_TYPES.map((t) => ({ value: t.value, label: t.label })),
            AUTH_TYPES.find((t) => t.value === a.type)?.summary,
          )}

          {isCredentialPair && (
            <TextField
              {...field('auth.endpoint', 'Path like /api/login, or a full URL. Leave empty to send credentials on every request')}
              label="Login endpoint"
            />
          )}
          {login && select('auth.method', 'Login method', methods)}
          {isCredentialPair &&
            select('auth.credentialPlacement', 'Send credentials in', [{ value: 'AUTO', label: 'Auto' }, ...CREDENTIAL_PLACEMENTS], placementHelper)}

          {isUserPass && (
            <>
              <TextField {...field('auth.usernameField', 'Default: username')} label="Username field name" placeholder="username" />
              <TextField {...field('auth.passwordField', 'Default: password')} label="Password field name" placeholder="password" />
            </>
          )}
          {a.type === 'APP_CREDENTIALS' && (
            <>
              <TextField {...field('auth.appIdField', 'Default: appId')} label="App ID field name" placeholder="appId" />
              <TextField {...field('auth.appSecretField', 'Default: appSecret')} label="App secret field name" placeholder="appSecret" />
            </>
          )}

          {a.type === 'API_KEY' && (
            <>
              {select('auth.apiKeyPlacement', 'Send key in', CREDENTIAL_PLACEMENTS)}
              {a.apiKeyPlacement === 'HEADER' ? (
                <TextField {...field('auth.apiKeyHeaderName', 'Default: X-API-Key')} label="Header name" placeholder="X-API-Key" />
              ) : (
                <TextField {...field('auth.apiKeyField', 'Default: apiKey')} label="Key field name" placeholder="apiKey" />
              )}
            </>
          )}
        </Box>

        {login && (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Reading the login response
            </Typography>
            <Box sx={grid3}>
              <TextField {...field('auth.tokenResponsePath', 'Dot path, e.g. data.token')} label="Token path" required />
              <TextField
                {...field('auth.tokenType', 'Sent as “Authorization: <prefix> <token>”. Empty sends the raw token')}
                label="Token prefix"
              />
              <TextField {...field('auth.expiresInPath', 'Seconds until expiry. Empty: 30 minutes')} label="Expires-in path" />
            </Box>
            <More title="Token refresh (optional)">
              <Box sx={grid3}>
                <TextField {...field('auth.refreshTokenPath', 'Dot path in the login response')} label="Refresh token path" />
                <TextField {...field('auth.refreshEndpoint', 'e.g. /api/token/refresh')} label="Refresh endpoint" />
                {a.refreshEndpoint.trim() && select('auth.refreshMethod', 'Refresh method', methods)}
              </Box>
            </More>
          </>
        )}

        <More title="Additional headers (optional)">
          {json('auth.additionalHeaders', 'Headers sent with every request', 'JSON object, e.g. { "X-Tenant": "42" }')}
        </More>
      </Section>

      <Section title="Endpoints" caption="Paths are relative to the base URL. Saved with the provider; the provider's adapter uses them.">
        <EndpointFields
          title="Locations"
          prefix="endpoints.locations"
          ep={draft.endpoints.locations}
          field={field}
          json={json}
          select={select}
          methods={methods}
          onChange={onChange}
          required
        />
        <EndpointFields
          title="Vehicles"
          prefix="endpoints.vehicles"
          ep={draft.endpoints.vehicles}
          field={field}
          json={json}
          select={select}
          methods={methods}
          onChange={onChange}
        />
        <EndpointFields
          title="History"
          prefix="endpoints.history"
          ep={draft.endpoints.history}
          field={field}
          json={json}
          select={select}
          methods={methods}
          onChange={onChange}
        />
      </Section>
    </Box>
  );
}

function EndpointFields({ title, prefix, ep, field, json, select, methods, onChange, required }) {
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, display: 'grid', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {title}
          {required && (
            <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
              required
            </Typography>
          )}
        </Typography>
        {!required && (
          <FormControlLabel
            control={<Switch size="small" checked={ep.enabled} onChange={(e) => onChange(`${prefix}.enabled`, e.target.checked)} />}
            label={<Typography variant="caption">{ep.enabled ? 'Enabled' : 'Not used'}</Typography>}
            sx={{ mr: 0 }}
          />
        )}
      </Box>

      {ep.enabled && (
        <>
          <Box sx={grid3}>
            {select(`${prefix}.method`, 'Method', methods)}
            <TextField {...field(`${prefix}.path`)} label="Path" required placeholder="/api/vehicles/locations" />
            <TextField
              {...field(`${prefix}.dataPath`, 'Dot path to the list in the response. Empty: whole response')}
              label="Response data path"
            />
          </Box>
          <FormControlLabel
            control={<Switch size="small" checked={ep.authRequired} onChange={(e) => onChange(`${prefix}.authRequired`, e.target.checked)} />}
            label={<Typography variant="body2">Requires authentication</Typography>}
          />
          <More title="Request and pagination options">
            <Box sx={grid3}>
              {select(`${prefix}.placement`, 'Send parameters in', REQUEST_PLACEMENTS, 'Body only applies to non-GET methods')}
              <TextField {...field(`${prefix}.paginationPath`)} label="Pagination path" />
              <TextField {...field(`${prefix}.totalPath`)} label="Total count path" />
            </Box>
            <Box sx={grid3}>
              {json(`${prefix}.parameters`, 'Parameters')}
              {json(`${prefix}.headers`, 'Headers')}
              {json(`${prefix}.body`, 'Body')}
            </Box>
          </More>
        </>
      )}
    </Box>
  );
}
