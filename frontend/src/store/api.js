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
      invalidatesTags: [{ type: 'Integration', id: 'LIST' }, 'Stats'],
    }),
    deleteIntegration: build.mutation({
      query: (id) => ({ url: `/integrations/${id}`, method: 'DELETE' }),
      invalidatesTags: (r, e, id) => [{ type: 'Integration', id: 'LIST' }, { type: 'Integration', id }, 'Stats'],
    }),
    testConnection: build.mutation({
      query: (body) => ({ url: '/integrations/test-connection', method: 'POST', body }),
    }),
  }),
});

export const {
  useGetProvidersQuery,
  useGetIntegrationsQuery,
  useGetIntegrationStatsQuery,
  useCreateIntegrationMutation,
  useDeleteIntegrationMutation,
  useTestConnectionMutation,
} = api;
