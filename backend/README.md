# TrackerHub API (NestJS)

Pulls vehicle locations from tracker vendors on a schedule (BullMQ + MongoDB).

```bash
cp .env.example .env
npm install
npm run start:dev        # http://localhost:4000/api
```

Requires MongoDB and Redis.

## Integration endpoints

| Method | Path | |
| --- | --- | --- |
| GET  | `/api/providers` | Tracker vendors |
| GET  | `/api/integrations` | Integrations (credentials never returned) |
| GET  | `/api/integrations/stats` | `{ vendorsRegistered, devicesRegistered, ... }` |
| POST | `/api/integrations/test-connection` | Sign in and fetch locations once, nothing saved |
| POST | `/api/integrations` | Create |
| PUT  | `/api/integrations/:id` | Update. Empty credential fields keep stored values |
| DELETE | `/api/integrations/:id` | Delete |

## Authentication types

All defined in `src/common/interfaces/authentication.interface.ts`, validated in
`src/trackers/auth/authentication.validator.ts`, applied in
`src/trackers/auth/tracker-auth.service.ts`.

| `type` | Fields |
| --- | --- |
| `none` | |
| `apiKey` | `credentials.apiKey`, `placement` (`header`/`query`), `headerName` |
| `bearer` | `credentials.accessToken` |
| `basic` | `credentials.username`, `credentials.password` |
| `appCredentials` | `credentials.appCid`, `credentials.appSecret`, `placement` (`header`/`query`), `appCidField` (default `appCid`), `appSecretField` (default `appSecret`) |
| `login_token` | `url`, `method`, `credentials.username/password`, `requestConfig.usernameField/passwordField`, `tokenConfig.accessTokenPath/expiresInPath/tokenType/headerName` |
| `login_refresh_token` | as `login_token` plus `tokenConfig.refreshTokenPath`, `refreshConfig.url/refreshTokenField` |

Example, app credentials sent as headers:

```json
{
  "type": "appCredentials",
  "credentials": { "appCid": "my-app", "appSecret": "s3cret" },
  "placement": "header",
  "appCidField": "appCid",
  "appSecretField": "appSecret"
}
```

`credentials` are encrypted with `CREDENTIAL_ENCRYPTION_KEY` before saving.
Login tokens are cached per integration and renewed on expiry or on a 401.

### Adding a new auth type

1. Add it to `AuthenticationType` and the `IntegrationAuthentication` union.
2. Add its field rules to `AUTH_RULES` in `authentication.validator.ts`.
3. Handle it in `TrackerAuthService.resolve()`.
4. Add the matching entry in the frontend's `src/auth/authTypes.js`.

### Per-vendor auth

Providers can declare `supportedAuthTypes`, `defaultAuthType`, `authDefaults`
and `defaultBaseUrl`; the registration form uses them to limit and prefill the
auth step.
