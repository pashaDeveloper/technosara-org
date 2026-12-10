import DownloadBadges from './DownloadBadges';
import DownloadChoices from './DownloadChoices';

export default function XboxDownloads({ input, selectedId, setInput, market, setMarket, candidates, choose, request, search, isSaved }) {
  const data = request.currentData?.data;
  return <section className="space-y-3">
    <h2 className="font-semibold">لینک‌های دانلود Xbox</h2>
    <div className="grid grid-cols-2 items-end gap-2">
      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
        URL / ProductID
        <input type="text" dir="ltr" placeholder="URL / ProductID" value={input}
          onChange={event => setInput(event.target.value)}
          className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900" />
      </label>
      <DownloadChoices label="منطقهٔ Xbox" value={market} onChange={setMarket} clearable={false}
        options={[{ value: 'GB', label: 'بریتانیا' }, { value: 'US', label: 'آمریکا' }]} />
    </div>
    {candidates?.length > 1 && <DownloadChoices label="نسخهٔ دقیق Xbox را انتخاب کنید" value={selectedId} onChange={choose}
      options={candidates.map(item => ({ value: item.id, label: `${item.title} (${item.id})` }))} />}
    {(request.isFetching || search.isFetching) && <p role="status">در حال دریافت لینک‌های Xbox…</p>}
    {(request.isError || search.isError) && <p role="status">ارتباط با منبع لینک‌های دانلود Xbox برقرار نشد.</p>}
    {data?.partial && <p role="status">دریافت لینک بعضی از بسته‌ها کامل نشد.</p>}
    {data?.rows.length === 0 && <p role="status">لینک دانلودی برای این نسخه و منطقه پیدا نشد.</p>}
    {data?.rows.length > 0 && <details><summary className="cursor-pointer text-sm">لینک‌های پیدا‌شدهٔ Xbox ({data.rows.length})</summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
      {data.rows.map(row => (
        <li key={row.platform + row.url} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <DownloadBadges row={row} saved={isSaved({ ...row, region: row.market })} />
        </li>
      ))}
    </ul></details>}
  </section>;
}
