/**
 * Draft state, validation and API payload for creating a provider.
 *
 * The payload matches CreateProviderDto in
 * backend/src/providers/dto/create-provider.dto.ts. The draft keeps every
 * value as a string (or boolean) so inputs stay controlled; JSON fields are
 * parsed when the payload is built.
 */

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH'];

export const CREDENTIAL_PLACEMENTS = [
  { value: 'BODY', label: 'Body' },
  { value: 'QUERY', label: 'Query parameters' },
  { value: 'HEADER', label: 'Headers' },
];

export const REQUEST_PLACEMENTS = [
  { value: 'QUERY', label: 'Query parameters' },
  { value: 'BODY', label: 'Body' },
];

const endpointDraft = (enabled) => ({
  enabled,
  method: 'GET',
  path: '',
  authRequired: true,
  placement: 'QUERY',
  parameters: '',
  headers: '',
  body: '',
  dataPath: '',
  paginationPath: '',
  totalPath: '',
});

export const initialProviderDraft = () => ({
  name: '',
  code: '',
  codeEdited: false,
  adapterKey: '',
  baseUrl: '',
  description: '',
  auth: {
    type: 'USERNAME_PASSWORD',
    endpoint: '',
    method: 'POST',
    credentialPlacement: 'AUTO', // AUTO = leave unset, backend picks
    usernameField: '',
    passwordField: '',
    appIdField: '',
    appSecretField: '',
    apiKeyField: '',
    apiKeyPlacement: 'HEADER',
    apiKeyHeaderName: '',
    tokenResponsePath: '',
    tokenType: 'Bearer',
    expiresInPath: '',
    refreshTokenPath: '',
    refreshEndpoint: '',
    refreshMethod: 'POST',
    additionalHeaders: '',
  },
  endpoints: {
    locations: endpointDraft(true),
    vehicles: endpointDraft(false),
    history: endpointDraft(false),
  },
});

/** e.g. "e-Drive Tracking" → "E_DRIVE_TRACKING" */
export const codeFromName = (name) =>
  name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const usesLogin = (auth) =>
  (auth.type === 'USERNAME_PASSWORD' || auth.type === 'APP_CREDENTIALS') && auth.endpoint.trim() !== '';

// ---- helpers ----------------------------------------------------------------

export function getPath(obj, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  const next = { ...obj };
  let cursor = next;
  keys.slice(0, -1).forEach((k) => {
    cursor[k] = { ...(cursor[k] || {}) };
    cursor = cursor[k];
  });
  cursor[keys[keys.length - 1]] = value;
  return next;
}

/** undefined for empty input, the object for valid JSON objects, null when invalid. */
export function parseJsonObject(text) {
  if (!text.trim()) return undefined;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const trimmed = (v) => (typeof v === 'string' ? v.trim() : v);

/** Drops undefined / empty-string values (keeps false and 0). */
function compact(obj) {
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined || v === '') return;
    out[k] = v;
  });
  return Object.keys(out).length ? out : undefined;
}

// ---- validation -------------------------------------------------------------

/** Returns { [draftPath]: message }. Paths match the keys ProviderFields uses. */
export function validateProviderDraft(d) {
  const e = {};
  const required = (path, label) => {
    if (!String(getPath(d, path) ?? '').trim()) e[path] = `${label} is required`;
  };
  const json = (path, label) => {
    if (parseJsonObject(getPath(d, path) ?? '') === null) e[path] = `${label} must be a JSON object, e.g. { "key": "value" }`;
  };

  required('name', 'Provider name');
  required('code', 'Code');
  if (d.code.trim() && !/^[A-Za-z0-9_-]+$/.test(d.code.trim())) e.code = 'Use letters, numbers, - and _ only';
  required('adapterKey', 'Adapter');
  required('baseUrl', 'Base URL');
  if (d.baseUrl.trim() && !isHttpUrl(d.baseUrl.trim())) e.baseUrl = 'Use a full URL starting with https:// or http://';

  if (usesLogin(d.auth)) required('auth.tokenResponsePath', 'Token path');
  json('auth.additionalHeaders', 'Additional headers');

  ['locations', 'vehicles', 'history'].forEach((key) => {
    const ep = d.endpoints[key];
    if (!ep.enabled) return;
    required(`endpoints.${key}.path`, 'Path');
    json(`endpoints.${key}.parameters`, 'Parameters');
    json(`endpoints.${key}.headers`, 'Headers');
    json(`endpoints.${key}.body`, 'Body');
  });

  return e;
}

// ---- payload ----------------------------------------------------------------

function buildAuthentication(a) {
  const base = { type: a.type };
  const extra = parseJsonObject(a.additionalHeaders) ?? undefined;

  if (a.type === 'API_KEY') {
    return compact({
      ...base,
      apiKeyField: trimmed(a.apiKeyField),
      apiKeyPlacement: a.apiKeyPlacement,
      apiKeyHeaderName: a.apiKeyPlacement === 'HEADER' ? trimmed(a.apiKeyHeaderName) : undefined,
      additionalHeaders: extra,
    });
  }

  if (a.type === 'USERNAME_PASSWORD' || a.type === 'APP_CREDENTIALS') {
    const login = usesLogin(a);
    const fields =
      a.type === 'USERNAME_PASSWORD'
        ? { usernameField: trimmed(a.usernameField), passwordField: trimmed(a.passwordField) }
        : { appIdField: trimmed(a.appIdField), appSecretField: trimmed(a.appSecretField) };
    return compact({
      ...base,
      endpoint: login ? trimmed(a.endpoint) : undefined,
      method: login ? a.method : undefined,
      credentialPlacement: a.credentialPlacement === 'AUTO' ? undefined : a.credentialPlacement,
      ...fields,
      token: login
        ? {
            responsePath: trimmed(a.tokenResponsePath),
            type: trimmed(a.tokenType), // '' = send the raw token
            ...compact({
              expiresInPath: trimmed(a.expiresInPath),
              refreshTokenPath: trimmed(a.refreshTokenPath),
              refreshEndpoint: trimmed(a.refreshEndpoint),
              refreshMethod: a.refreshEndpoint.trim() ? a.refreshMethod : undefined,
            }),
          }
        : undefined,
      additionalHeaders: extra,
    });
  }

  return compact({ ...base, additionalHeaders: extra });
}

function buildEndpoint(ep) {
  const parameters = parseJsonObject(ep.parameters) ?? undefined;
  return compact({
    method: ep.method,
    path: trimmed(ep.path),
    authRequired: ep.authRequired,
    request: compact({
      placement: parameters ? ep.placement : undefined,
      parameters,
      headers: parseJsonObject(ep.headers) ?? undefined,
      body: parseJsonObject(ep.body) ?? undefined,
    }),
    response: compact({
      dataPath: trimmed(ep.dataPath),
      paginationPath: trimmed(ep.paginationPath),
      totalPath: trimmed(ep.totalPath),
    }),
  });
}

/** CreateProviderDto body. Call after validateProviderDraft passes. */
export function buildProviderPayload(d) {
  const endpoints = {};
  if (d.endpoints.locations.enabled) endpoints.locations = buildEndpoint(d.endpoints.locations);
  if (d.endpoints.vehicles.enabled) endpoints.vehicles = buildEndpoint(d.endpoints.vehicles);
  if (d.endpoints.history.enabled) endpoints.history = buildEndpoint(d.endpoints.history);

  return compact({
    name: d.name.trim(),
    code: d.code.trim(),
    adapterKey: d.adapterKey.trim(),
    baseUrl: d.baseUrl.trim().replace(/\/+$/, ''),
    description: d.description.trim(),
    authentication: buildAuthentication(d.auth),
    endpoints,
  });
}
