import React, { useState } from "react";
import ControlPanel from "./ControlPanel";
import { nabApi } from "../services/nab";

const { useSupportInboxQuery } = nabApi.injectEndpoints({
  endpoints: builder => ({
    supportInbox: builder.query({
      query: page => ({ url: "/support-messages", params: { page } }),
      keepUnusedDataFor: 0,
    }),
  }),
});

export default function SupportInbox() {
  const [page, setPage] = useState(1);
  const { currentData, isFetching, isError, refetch } = useSupportInboxQuery(page, {
    pollingInterval: page === 1 ? 30000 : 0,
  });
  const button = "rounded-lg border px-3 py-2 text-sm disabled:opacity-40";
  return (
    <ControlPanel>
      <section dir="rtl" className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">پیام‌های کاربران</h1>
          <button className={button} disabled={isFetching} onClick={() => refetch()}>به‌روزرسانی</button>
        </div>
        {isError && <p role="alert">دریافت پیام‌ها ناموفق بود. دوباره تلاش کنید.</p>}
        {!currentData && isFetching && <p>در حال دریافت پیام‌ها…</p>}
        {currentData?.data.length === 0 && <p>پیامی ثبت نشده است.</p>}
        {currentData?.data.map(({ _id, sender, text, kind, createdAt }) => (
          <article key={_id} className="space-y-3 rounded-xl border bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <header className="flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded bg-orange-50 px-2 py-1 text-orange-800">{kind === "ticket" ? "تیکت" : "پیام"}</span>
              <strong>{sender?.name || "کاربر حذف‌شده"}</strong>
              <bdi className="break-all">{sender?.phone || (sender?.email?.endsWith(".invalid") ? "" : sender?.email)}</bdi>
              <time className="mr-auto text-xs" dateTime={createdAt}>{new Date(createdAt).toLocaleString("fa-IR")}</time>
            </header>
            <p dir="auto" className="whitespace-pre-wrap break-words leading-7">{text}</p>
          </article>
        ))}
        {(page > 1 || currentData?.hasMore) && <nav className="flex items-center justify-center gap-4">
          <button className={button} disabled={page === 1 || isFetching} onClick={() => setPage(page - 1)}>قبلی</button>
          {page.toLocaleString("fa-IR")}
          <button className={button} disabled={!currentData?.hasMore || isFetching} onClick={() => setPage(page + 1)}>بعدی</button>
        </nav>}
      </section>
    </ControlPanel>
  );
}
