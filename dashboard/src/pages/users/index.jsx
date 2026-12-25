import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { toast } from "react-hot-toast";
import ControlPanel from "../ControlPanel";
import { useAccountsQuery, useChangeAccountMutation } from "@/services/admin/accountsApi";

const actions = {
  approve: ["تأیید حساب", "این حساب تأیید و فعال می‌شود و امکان ورود خواهد داشت."],
  enable: ["فعال‌سازی", "صاحب حساب می‌تواند دوباره وارد شود. نشست‌های قبلی معتبر نخواهند شد."],
  disable: ["غیرفعال‌سازی", "دسترسی حساب و همهٔ نشست‌های فعلی قطع می‌شود. اطلاعات حساب باقی می‌ماند."],
  signOut: ["خروج از همه دستگاه‌ها", "نشست‌های فعلی بسته می‌شوند. ورود دوباره همچنان امکان‌پذیر است."],
  rename: ["ویرایش نام", "نام نمایشی حساب را وارد کنید."],
  archive: ["حذف حساب", "حساب از فهرست حذف می‌شود و در پنل امکان بازیابی ندارد. اطلاعات در پایگاه داده باقی می‌ماند."],
};
const filters = { all: "همه وضعیت‌ها", unapproved: "تأییدنشده", approved: "تأییدشده", active: "فعال", inactive: "غیرفعال" };
const input = "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800";
const button = input + " hover:border-indigo-500 disabled:opacity-40";
const primary = "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";
const number = n => n.toLocaleString("fa-IR");
const date = value => value ? new Date(value).toLocaleDateString("fa-IR") : "—";

function ConfirmAction({ row, kind, action, close }) {
  const dialog = useRef(null);
  const [change, { isLoading }] = useChangeAccountMutation();
  const [error, setError] = useState("");
  const [title, description] = actions[action];
  const danger = ["disable", "archive", "signOut"].includes(action);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (isLoading) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await change({ kind, id: row._id, version: row.sessionVersion, action, ...values }).unwrap();
      toast.success(title + " با موفقیت انجام شد.");
      close();
    } catch (e) {
      setError(e.data?.description || "تغییر ثبت نشد. دسترسی و اتصال را بررسی کنید.");
    }
  }
  return (
    <dialog ref={dialog} dir="rtl" aria-labelledby="account-dialog-title"
      onCancel={e => { e.preventDefault(); if (!isLoading) close(); }}
      className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-6 text-right text-gray-800 shadow-xl backdrop:bg-black/40 dark:bg-gray-800 dark:text-white">
      <form onSubmit={submit} className="space-y-4">
        <h2 id="account-dialog-title" className="text-lg font-bold">{title}</h2>
        <div className="break-words">
          <strong>{row.name}</strong>
          <div className="text-sm"><bdi>{row.phone || row.email}</bdi></div>
        </div>
        <p className="text-sm leading-7">{description}</p>
        {action === "rename" ?
          <input aria-label="نام" name="name" className={input + " w-full"} defaultValue={row.name} required maxLength={100} /> :
          <label className="block text-sm">یادداشت مدیرکل (اختیاری)
            <textarea name="reason" maxLength={300} rows={2} className={input + " mt-2 w-full"} />
          </label>}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={isLoading} onClick={close} className={button}>انصراف</button>
          <button disabled={isLoading} className={danger ? "rounded-lg bg-red-600 px-4 py-2 text-sm text-white" : primary}>
            {isLoading ? "در حال ثبت…" : title}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function AccountRow({ row, kind, choose }) {
  const owner = row.role === "superAdmin";
  const active = row.status === "active";
  const approved = owner || row.approvalReview?.status === "approved";
  const role = owner ? "مدیرکل" : kind === "admins" ? "مدیر" : "کاربر";
  const actionButton = (action, style = button) => (
    <button className={style} onClick={() => choose({ row, action })}>{actions[action][0]}</button>
  );
  return (
    <li className="grid items-center gap-4 p-4 lg:grid-cols-12 lg:px-6">
      <div className="min-w-0 lg:col-span-4">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="break-all">{row.name}</strong>
          <span className="text-xs text-gray-500 dark:text-gray-400">{role}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 break-all text-sm text-gray-500 dark:text-gray-400">
          <bdi>{row.phone}</bdi><bdi>{row.email}</bdi>
        </div>
      </div>
      <div className="space-y-2 lg:col-span-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={"rounded-full px-3 py-1 " + (active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800")}>
            {active ? "فعال" : "غیرفعال"}
          </span>
          <span>{approved ? "تأییدشده" : "تأییدنشده"}</span>
        </div>
        <span className="block text-xs text-gray-500 dark:text-gray-400">عضویت {date(row.createdAt)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:col-span-5 lg:justify-end">
        {owner ? <span className="text-sm">حساب محافظت‌شده</span> : <>
          {!approved && actionButton("approve", primary)}
          {active ? actionButton("disable", button + " text-red-600 dark:text-red-400") : approved && actionButton("enable", primary)}
          <details className="w-full text-sm">
            <summary className="cursor-pointer text-indigo-600 dark:text-indigo-300 lg:text-left">جزئیات و عملیات بیشتر</summary>
            <div className="mt-3 space-y-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
              <p>آخرین تغییر دسترسی {date(row.accessChangedAt)}</p>
              {row.approvalReview?.reviewedAt && <p>تاریخ تأیید {date(row.approvalReview.reviewedAt)}</p>}
              {row.accessReason && <p className="break-words">{row.accessReason}</p>}
              <div className="flex flex-wrap gap-2">
                {actionButton("rename")}
                {active ? actionButton("signOut") : actionButton("archive", button + " text-red-500")}
              </div>
            </div>
          </details>
        </>}
      </div>
    </li>
  );
}

function Accounts() {
  const [kind, setKind] = useState("users");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [selection, choose] = useState(null);
  const { currentData: data, isFetching, isError, refetch } = useAccountsQuery(
    { kind, page, filter, search }, { refetchOnMountOrArgChange: true }
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = term.trim().replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
      if (normalized !== search) { setPage(1); setSearch(normalized); }
    }, 300);
    return () => clearTimeout(timer);
  }, [term, search]);
  useEffect(() => {
    if (data && page > data.pages) setPage(data.pages);
  }, [data, page]);
  return (
    <section dir="rtl" className="space-y-5 text-gray-800 dark:text-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">کاربران و مدیران</h1>
        <button className={button} disabled={isFetching} onClick={refetch}>تازه‌سازی</button>
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 p-4 dark:border-gray-700">
          <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
            {["users", "admins"].map(key => (
              <button key={key} aria-pressed={kind === key}
                onClick={() => { setKind(key); setPage(1); setFilter("all"); setTerm(""); setSearch(""); }}
                className={kind === key ? primary : "rounded-lg px-4 py-2 text-sm"}>
                {key === "users" ? "کاربران" : "مدیران"}
              </button>
            ))}
          </div>
          <input type="search" dir="auto" aria-label="جستجوی حساب" className={input + " min-w-0 flex-auto text-right"}
            placeholder="نام، ایمیل یا شماره موبایل" maxLength={100} value={term} onChange={e => setTerm(e.target.value)} />
          <select aria-label="وضعیت حساب" className={input} value={filter}
            onChange={e => { setFilter(e.target.value); setPage(1); }}>
            {Object.entries(filters).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
          </select>
        </div>
        {isError ? <p role="alert" className="p-8 text-center">دریافت فهرست انجام نشد. دسترسی را بررسی و دوباره تلاش کنید.</p> :
          !data ? <p role="status" className="p-8 text-center">در حال دریافت حساب‌ها…</p> :
          !data.rows.length ? <p className="p-8 text-center">حسابی پیدا نشد.</p> :
          <ul aria-busy={isFetching} className="divide-y divide-gray-100 dark:divide-gray-700">
            {data.rows.map(row => <AccountRow key={row._id} row={row} kind={kind} choose={choose} />)}
          </ul>}
        {data && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 p-4 text-sm dark:border-gray-700">
          <span>{number(data.total)} حساب</span>
          <div className="flex items-center gap-3">
            <button disabled={page === 1} className={button} onClick={() => setPage(page - 1)}>قبلی</button>
            <span>{number(page)} از {number(data.pages)}</span>
            <button disabled={page >= data.pages} className={button} onClick={() => setPage(page + 1)}>بعدی</button>
          </div>
        </div>}
      </div>
      {selection && <ConfirmAction {...selection} kind={kind} close={() => choose(null)} />}
    </section>
  );
}

export default function Users() {
  const admin = useOutletContext();
  return <ControlPanel>{admin?.role === "superAdmin" ? <Accounts /> :
    <p role="alert">فقط مدیرکل به مدیریت حساب‌ها دسترسی دارد.</p>}</ControlPanel>;
}
