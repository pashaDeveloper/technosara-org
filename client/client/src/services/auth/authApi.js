/**
 * Title: Write a program using JavaScript on AuthApi
 * Author: Hasibul Islam
 * Portfolio: https://devhasibulislam.vercel.app
 * Linkedin: https://linkedin.com/in/devhasibulislam
 * GitHub: https://github.com/devhasibulislam
 * Facebook: https://facebook.com/devhasibulislam
 * Instagram: https://instagram.com/devhasibulislam
 * Twitter: https://twitter.com/devhasibulislam
 * Pinterest: https://pinterest.com/devhasibulislam
 * WhatsApp: https://wa.me/8801906315901
 * Telegram: devhasibulislam
 * Date: 09, November 2023
 */

const { canimApi } = require("../canim");

const authApi = canimApi.injectEndpoints({
  endpoints: (builder) => ({
    sendSupportMessage: builder.mutation({
      query: (body) => ({
        url: "/support-messages",
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        body,
      }),
    }),
    profileStep: builder.mutation({
      query: ({ sendCode, ...body }) => ({
        url: sendCode ? "/user/profile-code" : "/user/complete-profile",
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        body,
      }),
      invalidatesTags: (result, error, args) => result && !args.sendCode ? ["User"] : [],
    }),
    otpAuth: builder.mutation({
      query: (body) => ({
        url: body.code ? "/user/verify-code" : "/user/send-code",
        method: "POST",
        body,
      }),
    }),

    // persist login
    persistLogin: builder.query({
      query: () => ({
        url: "/user/me",
        method: "GET",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      }),

      providesTags: ["User"],
    }),
  }),
});

export const {
  useSendSupportMessageMutation,
  useProfileStepMutation,
  useOtpAuthMutation,
  usePersistLoginQuery,
} = authApi;
