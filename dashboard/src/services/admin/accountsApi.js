import { nabApi } from "../nab";

const accountsApi = nabApi.injectEndpoints({
  endpoints: builder => ({
    accounts: builder.query({
      query: ({ kind, ...params }) => ({ url: `/admin/accounts/${kind}`, params }),
      providesTags: ["Accounts"],
    }),
    changeAccount: builder.mutation({
      query: ({ kind, id, ...body }) => ({
        url: `/admin/accounts/${kind}/${id}`, method: "PATCH", body,
      }),
      invalidatesTags: ["Accounts"],
    }),
  }),
});

export const { useAccountsQuery, useChangeAccountMutation } = accountsApi;
