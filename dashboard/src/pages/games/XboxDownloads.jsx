import { FiTrash2 } from 'react-icons/fi';
import DownloadBadges from './DownloadBadges';

export default function XboxDownloads({ input, selectedIds, setInput, name, setName, onSearch, rows, candidates, toggleEdition, request, search, isSaved, onRemove }) {
  const data = request.currentData?.data;
  const provider = request.error?.data?.provider;
  return <section className="space-y-3">
    <h2 className="font-semibold">لینک‌های دانلود Xbox</h2>
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
      URL / ProductID
      <input type="text" dir="ltr" placeholder="URL / ProductID" value={input}
        onChange={event => setInput(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900" />
    </label>
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex min-w-0 flex-1 flex-col gap-2 text-sm font-medium">
        نام بازی در Xbox
        <input type="search" dir="auto" maxLength={200} value={name}
          className="min-w-0 rounded-xl border p-3" onChange={event => setName(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onSearch();
            }
          }} />
      </label>
      <button type="button" className="rounded border px-3 py-2" disabled={name.trim().length < 2}
        onClick={onSearch}>جست‌وجو در Xbox</button>
    </div>
    {candidates.length > 0 && <fieldset className="space-y-2">
      <legend className="text-sm font-medium">نسخه‌های Xbox را برای دریافت لینک انتخاب کنید</legend>
      <ul className="max-h-60 space-y-1 overflow-y-auto rounded-xl border p-2">
        {candidates.map(item => <li key={item.id}>
          <label className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">
            <input type="checkbox" checked={selectedIds.includes(item.id)} disabled={selectedIds.length >= 20 && !selectedIds.includes(item.id)}
              onChange={() => toggleEdition(item.id)} />
            <bdi>{item.title} ({item.id})</bdi>
            {item.bundleId && <span className="text-xs">در بسته</span>}
          </label>
        </li>)}
      </ul>
    </fieldset>}
    {search.isFetching && <p role="status">در حال جست‌وجوی نسخه‌های Xbox…</p>}
    {request.isFetching && <p role="status">در حال دریافت لینک‌های Xbox…</p>}
    {search.isError && <p role="status">جست‌وجوی نسخه‌ها در کاتالوگ Xbox انجام نشد. شناسهٔ محصول را هم می‌توانید مستقیم وارد کنید.</p>}
    {request.isError && <div role="status" className="flex flex-wrap items-center gap-2">
      <p>{provider === 'catalog' ? 'دریافت اطلاعات بسته‌ها از کاتالوگ Xbox انجام نشد.'
        : provider === 'skydevil' ? 'منبع SkyDevil لینک بسته‌های انتخاب‌شده را برنگرداند.'
          : 'درخواست دریافت لینک‌های Xbox ناموفق بود.'}</p>
      <button type="button" className="rounded border px-2 py-1 text-sm" onClick={request.refetch}>تلاش دوباره</button>
    </div>}
    {search.currentData && !search.isFetching && !candidates.length && <p role="status">عنوانی در Xbox پیدا نشد.</p>}
    {search.currentData?.partial && <p role="status">دریافت فهرست نسخه‌های Xbox کامل نشد.</p>}
    {data?.partial && <p role="status">دریافت لینک بعضی از بسته‌ها یا مناطق کامل نشد.</p>}
    {data?.rows.length === 0 && <p role="status">لینک دانلودی برای نسخه‌های انتخاب‌شده پیدا نشد.</p>}
    {rows.length > 0 && <details open><summary className="cursor-pointer text-sm">لینک‌های Xbox ({rows.length})</summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
      {rows.map(row => (
        <li key={row.platform + row.url} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <DownloadBadges row={row} saved={isSaved(row)} />
          {row.productId && <bdi className="text-xs">{candidates.find(item => item.id === row.productId)?.title || row.productId}</bdi>}
          <button type="button" aria-label={`حذف لینک ${row.filename || row.platform}`} title="حذف لینک"
            className="ms-auto shrink-0 rounded-full p-2 text-red-600 hover:bg-red-100" onClick={() => onRemove(row)}>
            <FiTrash2 aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul></details>}
  </section>;
}
