/**
 * Auth type registry.
 *
 * Every auth method the UI can configure is described here once: its fields,
 * how those fields map into the `authentication` object sent to the API, and
 * what the resulting request to the vendor will look like.
 *
 * To add a new auth method, add one entry to AUTH_TYPES. No component changes.
 *
 * `value` must match what the backend's IngestionService.mapAuthentication()
 * switches on. Today that is 'none' | 'bearer' | 'apiKey' | 'basic'. The two
 * login flows use the values from AuthenticationType in
 * common/interfaces/authentication.interface.ts and are stored, but the
 * ingestion pipeline does not execute them yet (`runtimeSupported: true`).
 */

/** Field shape:
 * {
 *   path:      dot path inside the `authentication` payload, e.g. 'credentials.password'
 *   label:     visible label
 *   kind:      'text' | 'password' | 'url' | 'select' | 'number'
 *   required:  boolean
 *   default:   initial value
 *   options:   [{ value, label }] for selects
 *   helper:    helper text
 *   group:     section heading the field is rendered under
 *   showIf:    (values) => boolean, optional
 * }
 */

const loginFields = [
  {
    path: 'credentials.username',
    label: 'Username',
    kind: 'text',
    required: true,
    group: 'Credentials',
  },
  {
    path: 'credentials.password',
    label: 'Password',
    kind: 'password',
    required: true,
    group: 'Credentials',
  },
  {
    path: 'url',
    label: 'Login URL',
    kind: 'text',
    required: true,
    group: 'Login request',
    helper: 'Full URL, or a path relative to the base URL, e.g. /api/login',
  },
  {
    path: 'method',
    label: 'Method',
    kind: 'select',
    default: 'POST',
    options: [
      { value: 'POST', label: 'POST' },
      { value: 'GET', label: 'GET' },
    ],
    group: 'Login request',
  },
  {
    path: 'requestConfig.usernameField',
    label: 'Username field name',
    kind: 'text',
    default: 'username',
    required: true,
    group: 'Login request',
    helper: 'Key the vendor expects in the login body',
  },
  {
    path: 'requestConfig.passwordField',
    label: 'Password field name',
    kind: 'text',
    default: 'password',
    required: true,
    group: 'Login request',
  },
  {
    path: 'tokenConfig.accessTokenPath',
    label: 'Access token path',
    kind: 'text',
    default: 'access_token',
    required: true,
    group: 'Reading the response',
    helper: 'Dot path in the login response, e.g. data.token',
  },
  {
    path: 'tokenConfig.expiresInPath',
    label: 'Expires-in path',
    kind: 'text',
    default: 'expires_in',
    group: 'Reading the response',
    helper: 'Seconds until expiry. Leave empty if the vendor doesn’t send it',
  },
  {
    path: 'tokenConfig.headerName',
    label: 'Header name',
    kind: 'text',
    default: 'Authorization',
    group: 'Sending the token',
  },
  {
    path: 'tokenConfig.tokenType',
    label: 'Token prefix',
    kind: 'text',
    default: 'Bearer',
    group: 'Sending the token',
    helper: 'Leave empty to send the raw token',
  },
];

export const AUTH_TYPES = [
  {
    value: 'none',
    label: 'No authentication',
    summary: 'The vendor API is open, or access is controlled by network rules.',
    runtimeSupported: true,
    fields: [],
    preview: () => ['GET {baseUrl}/…', '(no auth headers)'],
  },
  {
    value: 'apiKey',
    label: 'API key',
    summary: 'A static key sent in a header or a query parameter.',
    runtimeSupported: true,
    fields: [
      { path: 'credentials.apiKey', label: 'API key', kind: 'password', required: true, group: 'Credentials' },
      {
        path: 'placement',
        label: 'Send key in',
        kind: 'select',
        default: 'header',
        options: [
          { value: 'header', label: 'Header' },
          { value: 'query', label: 'Query parameter' },
        ],
        group: 'Placement',
      },
      {
        path: 'headerName',
        label: 'Header or parameter name',
        kind: 'text',
        default: 'X-API-Key',
        required: true,
        group: 'Placement',
      },
    ],
    preview: (a) =>
      a.placement === 'query'
        ? [`GET {baseUrl}/…?${a.headerName || 'key'}=${mask(a.credentials?.apiKey)}`]
        : ['GET {baseUrl}/…', `${a.headerName || 'X-API-Key'}: ${mask(a.credentials?.apiKey)}`],
  },
  {
    value: 'bearer',
    label: 'Bearer token',
    summary: 'A long-lived token issued by the vendor.',
    runtimeSupported: true,
    fields: [
      { path: 'credentials.accessToken', label: 'Access token', kind: 'password', required: true, group: 'Credentials' },
    ],
    preview: (a) => ['GET {baseUrl}/…', `Authorization: Bearer ${mask(a.credentials?.accessToken)}`],
  },
  {
    value: 'basic',
    label: 'Basic auth',
    summary: 'Username and password on every request.',
    runtimeSupported: true,
    fields: [
      { path: 'credentials.username', label: 'Username', kind: 'text', required: true, group: 'Credentials' },
      { path: 'credentials.password', label: 'Password', kind: 'password', required: true, group: 'Credentials' },
    ],
    preview: (a) => ['GET {baseUrl}/…', `Authorization: Basic base64(${a.credentials?.username || 'username'}:${mask(a.credentials?.password)})`],
  },
  {
    value: 'appCredentials',
    label: 'App ID and secret',
    summary: 'An application ID (appCid) and secret (appSecret) sent with every request.',
    runtimeSupported: true,
    fields: [
      { path: 'credentials.appCid', label: 'App CID', kind: 'text', required: true, group: 'Credentials' },
      { path: 'credentials.appSecret', label: 'App secret', kind: 'password', required: true, group: 'Credentials' },
      {
        path: 'placement',
        label: 'Send in',
        kind: 'select',
        default: 'header',
        options: [
          { value: 'header', label: 'Headers' },
          { value: 'query', label: 'Query parameters' },
        ],
        group: 'Placement',
      },
      {
        path: 'appCidField',
        label: 'App CID field name',
        kind: 'text',
        default: 'appCid',
        required: true,
        group: 'Placement',
        helper: 'Header or parameter name the vendor expects',
      },
      {
        path: 'appSecretField',
        label: 'App secret field name',
        kind: 'text',
        default: 'appSecret',
        required: true,
        group: 'Placement',
      },
    ],
    preview: (a) => {
      const cid = `${a.appCidField || 'appCid'}`;
      const sec = `${a.appSecretField || 'appSecret'}`;
      const cidVal = a.credentials?.appCid || '…';
      return a.placement === 'query'
        ? [`GET {baseUrl}/…?${cid}=${cidVal}&${sec}=${mask(a.credentials?.appSecret)}`]
        : ['GET {baseUrl}/…', `${cid}: ${cidVal}`, `${sec}: ${mask(a.credentials?.appSecret)}`];
    },
  },
  {
    value: 'login_token',
    label: 'Login for token',
    summary: 'Call a login endpoint with credentials, then reuse the returned token until it expires.',
    runtimeSupported: true,
    fields: loginFields,
    preview: loginPreview,
  },
  {
    value: 'login_refresh_token',
    label: 'Login with refresh token',
    summary: 'Like login for token, but renews with a refresh token instead of logging in again.',
    runtimeSupported: true,
    fields: [
      ...loginFields,
      {
        path: 'tokenConfig.refreshTokenPath',
        label: 'Refresh token path',
        kind: 'text',
        default: 'refresh_token',
        required: true,
        group: 'Reading the response',
      },
      {
        path: 'refreshConfig.url',
        label: 'Refresh URL',
        kind: 'text',
        required: true,
        group: 'Refreshing',
        helper: 'e.g. /api/token/refresh',
      },
      {
        path: 'refreshConfig.refreshTokenField',
        label: 'Refresh token field name',
        kind: 'text',
        default: 'refresh_token',
        group: 'Refreshing',
      },
    ],
    preview: (a) => [
      ...loginPreview(a),
      '',
      `When expired: POST ${a.refreshConfig?.url || '/refresh'} { ${a.refreshConfig?.refreshTokenField || 'refresh_token'}: … }`,
    ],
  },
];

function loginPreview(a) {
  const body = `{ "${a.requestConfig?.usernameField || 'username'}": "${a.credentials?.username || '…'}", "${
    a.requestConfig?.passwordField || 'password'
  }": "${mask(a.credentials?.password)}" }`;
  const prefix = a.tokenConfig?.tokenType ? `${a.tokenConfig.tokenType} ` : '';
  return [
    `${a.method || 'POST'} ${a.url || '/login'}  ${body}`,
    `→ token = response.${a.tokenConfig?.accessTokenPath || 'access_token'}`,
    '',
    'GET {baseUrl}/…',
    `${a.tokenConfig?.headerName || 'Authorization'}: ${prefix}<token>`,
  ];
}

function mask(secret) {
  if (!secret) return '••••';
  if (secret.length <= 6) return '••••';
  return `${secret.slice(0, 3)}••••${secret.slice(-2)}`;
}

export const getAuthType = (value) => AUTH_TYPES.find((t) => t.value === value);

/**
 * Which auth types to offer for a provider. Providers don't declare this yet;
 * when the backend adds `supportedAuthTypes` (and optionally `authDefaults`)
 * to TrackerProvider, the UI picks it up automatically.
 */
export function authTypesForProvider(provider) {
  const allowed = provider?.supportedAuthTypes;
  if (!Array.isArray(allowed) || allowed.length === 0) return AUTH_TYPES;
  return AUTH_TYPES.filter((t) => allowed.includes(t.value));
}

// ---- path helpers ---------------------------------------------------------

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

/** Initial `authentication` object for a type, with defaults applied. */
export function initialAuth(typeValue, providerDefaults = {}) {
  const def = getAuthType(typeValue);
  let auth = { type: typeValue };
  def?.fields.forEach((f) => {
    const fromProvider = getPath(providerDefaults, f.path);
    const value = fromProvider ?? f.default;
    if (value !== undefined) auth = setPath(auth, f.path, value);
  });
  return auth;
}

/** Returns { [path]: message } for missing/invalid fields. */
export function validateAuth(auth) {
  const def = getAuthType(auth?.type);
  const errors = {};
  if (!def) return { type: 'Choose how this integration signs in' };
  def.fields.forEach((f) => {
    if (f.showIf && !f.showIf(auth)) return;
    const v = getPath(auth, f.path);
    if (f.required && (v === undefined || v === null || String(v).trim() === '')) {
      errors[f.path] = `${f.label} is required`;
    }
  });
  return errors;
}

/** Strips empty optional values so the stored object stays clean. */
export function buildAuthPayload(auth) {
  const def = getAuthType(auth.type);
  let out = { type: auth.type };
  def.fields.forEach((f) => {
    if (f.showIf && !f.showIf(auth)) return;
    const v = getPath(auth, f.path);
    if (v === undefined || v === null || String(v).trim() === '') return;
    out = setPath(out, f.path, typeof v === 'string' ? v.trim() : v);
  });
  return out;
}
