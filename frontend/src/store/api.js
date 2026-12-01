import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/$/, '');

/**
 * All server calls go through RTK Query. Tags keep the list and the stat
 * cards fresh after a create or delete.
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl }),
  tagTypes: ['Provider', 'Integration', 'Stats'],
  endpoints: (build) => ({
    getProviders: build.query({
      query: () => '/providers',
      providesTags: ['Provider'],
    }),
    getAdapters: build.query({
      query: () => '/providers/adapters',
    }),
    getIntegrations: build.query({
      query: () => '/integrations',
      providesTags: (result = []) => [
        { type: 'Integration', id: 'LIST' },
        ...result.map((r) => ({ type: 'Integration', id: r._id })),
      ],
    }),
    getIntegrationStats: build.query({
      query: () => '/integrations/stats',
      providesTags: ['Stats'],
    }),
    createIntegration: build.mutation({
      query: (body) => ({ url: '/integrations', method: 'POST', body }),
      // May also create a provider.
      invalidatesTags: [{ type: 'Integration', id: 'LIST' }, 'Stats', 'Provider'],
    }),
    deleteIntegration: build.mutation({
      query: (id) => ({ url: `/integrations/${id}`, method: 'DELETE' }),
      invalidatesTags: (r, e, id) => [{ type: 'Integration', id: 'LIST' }, { type: 'Integration', id }, 'Stats'],
    }),
    testConnection: build.mutation({
      query: (body) => ({ url: '/integrations/test-connection', method: 'POST', body }),
    }),

    // ---- Fleet: live map, devices, sync logs ----
    getLivePositions: build.query({
      query: (integrationId) => ({ url: '/fleet/live', params: clean({ integrationId }) }),
    }),
    getVehicles: build.query({
      query: ({ integrationId, search } = {}) => ({ url: '/fleet/vehicles', params: clean({ integrationId, search }) }),
    }),
    getVehicleTrack: build.query({
      query: ({ integrationId, externalVehicleId, from, to }) => ({
        url: `/fleet/vehicles/${integrationId}/${encodeURIComponent(externalVehicleId)}/track`,
        params: clean({ from, to, limit: 5000 }),
      }),
    }),
    getSyncLogs: build.query({
      query: (params = {}) => ({ url: '/sync-logs', params: clean(params) }),
    }),
    getSyncLogSummary: build.query({
      query: () => '/sync-logs/summary',
    }),
    getDashboard: build.query({
      query: ({ range, integrationId, tz } = {}) => ({ url: '/dashboard', params: clean({ range, integrationId, tz }) }),
    }),
  }),
});

/** Drops empty values so they aren't sent as `?key=`. */
function clean(params) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}

export const {
  useGetProvidersQuery,
  useGetAdaptersQuery,
  useGetIntegrationsQuery,
  useGetIntegrationStatsQuery,
  useCreateIntegrationMutation,
  useDeleteIntegrationMutation,
  useTestConnectionMutation,
  useGetLivePositionsQuery,
  useGetVehiclesQuery,
  useGetVehicleTrackQuery,
  useGetSyncLogsQuery,
  useGetSyncLogSummaryQuery,
  useGetDashboardQuery,
} = api;
