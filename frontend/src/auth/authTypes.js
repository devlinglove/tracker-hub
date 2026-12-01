/**
 * Auth types an integration can use.
 *
 * The provider decides the type (`provider.authentication.type`) and how the
 * credentials are sent (login endpoint, field names, placement, token paths).
 * An integration only supplies the secret values listed in `fields` here.
 *
 * `value` and the field `key`s must match the backend:
 *   AuthenticationType enum      (backend/src/common/enums/authentication-type.enum.ts)
 *   CREDENTIAL_FIELDS            (backend/src/trackers/auth/authentication.validator.ts)
 */

/** Field shape: { key, label, kind: 'text' | 'password' } — all required. */
export const AUTH_TYPES = [
  {
    value: 'NONE',
    label: 'No authentication',
    summary: 'The vendor API is open, or access is controlled by network rules.',
    fields: [],
  },
  {
    value: 'USERNAME_PASSWORD',
    label: 'Username and password',
    summary: 'Credentials issued by the vendor for this account.',
    fields: [
      { key: 'username', label: 'Username', kind: 'text' },
      { key: 'password', label: 'Password', kind: 'password' },
    ],
  },
  {
    value: 'APP_CREDENTIALS',
    label: 'App ID and secret',
    summary: 'An application ID and secret issued by the vendor.',
    fields: [
      { key: 'appId', label: 'App ID', kind: 'text' },
      { key: 'appSecret', label: 'App secret', kind: 'password' },
    ],
  },
  {
    value: 'API_KEY',
    label: 'API key',
    summary: 'A static key issued by the vendor.',
    fields: [{ key: 'apiKey', label: 'API key', kind: 'password' }],
  },
];

export const getAuthType = (value) => AUTH_TYPES.find((t) => t.value === value);

/** The auth type a provider uses. Providers without one are treated as NONE. */
export const providerAuthType = (provider) => provider?.authentication?.type || 'NONE';

/** Returns { [key]: message } for missing credentials. */
export function validateCredentials(type, credentials) {
  const errors = {};
  getAuthType(type)?.fields.forEach((f) => {
    if (!String(credentials?.[f.key] ?? '').trim()) errors[f.key] = `${f.label} is required`;
  });
  return errors;
}

/** Only the keys this type uses, trimmed. Undefined for NONE. */
export function buildCredentials(type, credentials) {
  const fields = getAuthType(type)?.fields ?? [];
  if (fields.length === 0) return undefined;
  return Object.fromEntries(fields.map((f) => [f.key, String(credentials?.[f.key] ?? '').trim()]));
}

// ---- request preview --------------------------------------------------------

export function mask(secret) {
  if (!secret || secret.length <= 6) return '••••';
  return `${secret.slice(0, 3)}••••${secret.slice(-2)}`;
}

/** Credentials renamed to the field names the provider says the vendor expects. */
function mappedCredentials(type, ac, c) {
  if (type === 'APP_CREDENTIALS') {
    return [
      [ac.appIdField || 'appId', c.appId || '…'],
      [ac.appSecretField || 'appSecret', mask(c.appSecret)],
    ];
  }
  return [
    [ac.usernameField || 'username', c.username || '…'],
    [ac.passwordField || 'password', mask(c.password)],
  ];
}

function placed(placement, pairs, method = 'GET') {
  if (placement === 'QUERY' || (placement === 'BODY' && method === 'GET')) {
    return { query: pairs, headers: [], body: [] };
  }
  if (placement === 'BODY') return { query: [], headers: [], body: pairs };
  return { query: [], headers: pairs, body: [] };
}

function requestLines(method, url, { query = [], headers = [], body = [] }) {
  const qs = query.length ? `?${query.map(([k, v]) => `${k}=${v}`).join('&')}` : '';
  const lines = [`${method} ${url}${qs}`];
  headers.forEach(([k, v]) => lines.push(`${k}: ${v}`));
  if (body.length) lines.push(`{ ${body.map(([k, v]) => `"${k}": "${v}"`).join(', ')} }`);
  return lines;
}

/**
 * What the backend will send, mirroring TrackerAuthService.resolve().
 * `{baseUrl}` is replaced by the caller.
 */
export function previewLines(provider, credentials = {}) {
  const ac = provider?.authentication ?? {};
  const type = providerAuthType(provider);
  const extra = Object.entries(ac.additionalHeaders ?? {}).map(([k, v]) => [k, String(v)]);
  const ep = provider?.endpoints?.locations;
  const dataMethod = ep?.method || 'GET';
  const dataUrl = `{baseUrl}${ep?.path || '/…'}`;

  if (type === 'NONE') {
    return requestLines(dataMethod, dataUrl, { headers: extra });
  }

  if (type === 'API_KEY') {
    const placement = ac.apiKeyPlacement || 'HEADER';
    const name =
      placement === 'HEADER' ? ac.apiKeyHeaderName || ac.apiKeyField || 'X-API-Key' : ac.apiKeyField || 'apiKey';
    const p = placed(placement, [[name, mask(credentials.apiKey)]], dataMethod);
    return requestLines(dataMethod, dataUrl, { ...p, headers: [...extra, ...p.headers] });
  }

  const pairs = mappedCredentials(type, ac, credentials);

  if (ac.endpoint) {
    const method = ac.method || 'POST';
    const placement = ac.credentialPlacement || (method === 'GET' ? 'QUERY' : 'BODY');
    const login = placed(placement, pairs, method);
    const prefix = ac.token?.type ?? 'Bearer';
    const loginUrl = /^https?:\/\//.test(ac.endpoint) ? ac.endpoint : `{baseUrl}${ac.endpoint}`;
    return [
      ...requestLines(method, loginUrl, { ...login, headers: [...extra, ...login.headers] }),
      `→ token = response.${ac.token?.responsePath || '?'}`,
      '',
      ...requestLines(dataMethod, dataUrl, {
        headers: [...extra, ['Authorization', prefix ? `${prefix} <token>` : '<token>']],
      }),
    ];
  }

  if (type === 'USERNAME_PASSWORD' && !ac.credentialPlacement) {
    return requestLines(dataMethod, dataUrl, {
      headers: [...extra, ['Authorization', `Basic base64(${credentials.username || 'username'}:${mask(credentials.password)})`]],
    });
  }

  const p = placed(ac.credentialPlacement || 'HEADER', pairs, dataMethod);
  return requestLines(dataMethod, dataUrl, { ...p, headers: [...extra, ...p.headers] });
}
