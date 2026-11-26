# TrackerHub frontend

React (JavaScript) + Vite + React Router + MUI + Redux Toolkit / RTK Query.
No Next.js.

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:4000/api
npm install
npm run dev               # http://localhost:3000
```

Port 3000 matches the backend's default CORS origin (`FRONTEND_URL`).

## Routes

| Path | Page |
| --- | --- |
| `/api-vendors` | Stats, registered vendors, delete |
| `/api-vendors/new` | Add Vendor: vendor and connection → authentication (with test connection) → sync |
| `/dashboard`, `/live-map`, `/devices`, `/reports`, `/settings` | Placeholders |

## Structure

```
src/
  store/
    api.js        RTK Query: providers, integrations, stats, create, delete, test-connection
    uiSlice.js    light/dark theme
    index.js
  auth/
    authTypes.js  auth type registry (fields, validation, payload, preview)
    AuthFields.jsx, RequestPreview.jsx
  layout/         AppShell, Sidebar, Topbar, Logo
  components/     PageHeader, StatCard, StatsRow, ConnectionStatus, SummaryList
  pages/          VendorRegistrationPage, AddVendorPage, PlaceholderPage
  theme.js        TrackerHub palette (purple #8E44AD, green #1FA463), Inter
```

## Auth types

`none`, `apiKey`, `bearer`, `basic`, `appCredentials` (appCid + appSecret),
`login_token`, `login_refresh_token`. Each is one entry in
`src/auth/authTypes.js`; the matching backend rules live in
`backend/src/trackers/auth/authentication.validator.ts`.

To add one, add an entry to `AUTH_TYPES` here and follow "Adding a new auth
type" in the backend README.
