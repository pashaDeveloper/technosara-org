import { useEffect, useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query';
import { nabApi } from '../../services/nab';
import { capabilityPlatform } from './capabilitySourceUtils';
import DownloadBadges from './DownloadBadges';
import XboxDownloads from './XboxDownloads';
import DownloadChoices from './DownloadChoices';
import { FiTrash2 } from 'react-icons/fi';
import { toast } from 'react-hot-toast';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    playstationPackageDownloads: builder.query({
      query: title => ({ url: '/games/playstation-downloads', params: { title } }),
    }),
    xboxDownloadTitles: builder.query({
      query: title => ({ url: '/games/xbox-download-titles', params: { title } }),
    }),
    xboxPackageDownloads: builder.query({
      query: params => ({ url: '/games/xbox-downloads', params }),
    }),
  }),
});

export default function GameDownloadLinks({ value, onChange, selectedIds, platforms, title, productId, ready, saveDownloads, savedLinks }) {
  const [platformId, setPlatformId] = useState('');
  const [url, setUrl] = useState('');
  const [gb, setGb] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const choices = platforms.filter(platform => selectedIds.includes(platform._id));
  const rows = JSON.parse(value || '[]');
  const [searchTitle, setSearchTitle] = useState('');
  const [xboxInput, setXboxInput] = useState(null);
  const [market, setMarket] = useState('GB');
  const [sonyChoice, setSonyChoice] = useState(null);
  const name = title?.trim() || '';
  useEffect(() => {
    if (!ready || name.length < 2) return;
    const timer = setTimeout(() => setSearchTitle(name), 700);
    return () => clearTimeout(timer);
  }, [name, ready]);
  const activeTitle = ready && name === searchTitle && name.length >= 2 ? name : '';
  const xboxValue = xboxInput?.title === name ? xboxInput.value : productId || '';
  const chooseXbox = value => setXboxInput({ title: name, value });
  const xboxSearch = api.useXboxDownloadTitlesQuery(activeTitle || skipToken);
  const xboxCandidates = xboxSearch.currentData?.data;
  const inputId = xboxValue.trim().match(/(?:^|\/)([a-z0-9]{12})(?=$|[/?#])/i)?.[1]?.toUpperCase();
  const xboxId = inputId || (!xboxValue && xboxCandidates?.length === 1 ? xboxCandidates[0].id : '');
  const xbox = api.useXboxPackageDownloadsQuery(activeTitle && xboxId ? { productId: xboxId, market } : skipToken);
  const sony = api.usePlaystationPackageDownloadsQuery(activeTitle || skipToken);
  const sonyRows = (sony.currentData?.data || []).filter(row => row.kind !== 'dlc');
  const editions = [...new Set(sonyRows.map(row => row.title))];
  const selectedEdition = sonyChoice?.title === name ? sonyChoice.edition : '';
  const edition = editions.length === 1 ? editions[0] : editions.includes(selectedEdition) ? selectedEdition : '';
  const results = sonyRows.filter(row => row.title === edition);
  const pending = xbox.isFetching || xboxSearch.isFetching || sony.isFetching;
  const needsChoice = (!xboxId && xboxCandidates?.length > 1) || (editions.length > 1 && !edition);
  const candidates = activeTitle ? [
    ...(xbox.currentData?.data?.rows || []).map(row => ({ platform: row.platform, url: row.url, bytes: row.size,
      region: row.market, filename: row.filename, provider: 'skydevil', gameCode: xboxId })),
    ...results.map(row => {
      const platform = choices.find(item => capabilityPlatform(item) === row.platform.toLowerCase());
      return { ...row, platform_id: platform?._id };
    }),
  ] : [];
  const linkKey = row => JSON.stringify([row.platform.toLowerCase(), row.region || '', row.url]);
  const savedKeys = new Set((savedLinks || []).map(linkKey));
  const isSaved = row => savedKeys.has(linkKey(row));
  const formKeys = new Set(rows.map(linkKey));
  const allAdded = candidates.length > 0 && candidates.every(row => formKeys.has(linkKey(row)));
  const allSaved = allAdded && candidates.every(isSaved);
  const merged = [...new Map([...rows, ...candidates].map(row => [linkKey(row), row])).values()];

  async function registerLinks() {
    if (!saveDownloads) {
      onChange(JSON.stringify(merged));
      toast('لینک‌ها آماده‌اند و همراه بازی ذخیره می‌شوند.');
      return;
    }
    setSaving(true);
    try {
      await saveDownloads(merged);
      onChange(JSON.stringify(merged));
      toast.success('لینک‌های دانلود ثبت شدند.');
    } catch (failure) {
      toast.error(failure.message || 'ثبت لینک‌ها انجام نشد.');
    } finally {
      setSaving(false);
    }
  }

  function addLink(platform, row) {
    if (!rows.some(item => item.platform_id === platform?._id && item.url === row.url)) {
      onChange(JSON.stringify([...rows, { ...row, platform_id: platform?._id, platform: platform?.name || platform?.name_en || row.platform }]));
    }
  }

  function add() {
    const platform = choices.find(item => item._id === platformId);
    const link = URL.canParse(url.trim()) ? new URL(url.trim()) : null;
    if (!platform || !link || !['https:', 'http:'].includes(link.protocol) || link.username || link.password || link.href.length > 4000) {
      setError('یک پلتفرم و نشانی دانلود معتبر وارد کنید.');
      return;
    }
    const bytes = gb ? Math.round(Number(gb) * 1e9) : undefined;
    if (gb && (!Number.isSafeInteger(bytes) || bytes <= 0)) {
      setError('حجم دانلود باید مثبت باشد.');
      return;
    }
    addLink(platform, { url: link.href, bytes, provider: 'manual' });
    setUrl('');
    setGb('');
    setError('');
  }

  return <fieldset disabled={saving} className="min-w-0 space-y-3" aria-label="لینک‌های دانلود">
    <XboxDownloads input={xboxValue} selectedId={xboxId} setInput={chooseXbox} market={market} setMarket={setMarket}
      candidates={xboxCandidates} choose={chooseXbox} request={xbox} search={xboxSearch} isSaved={isSaved} />
    <h3 className="pt-3 font-semibold">لینک‌های دانلود PlayStation</h3>
    {editions.length > 1 && <DownloadChoices label="نسخهٔ دقیق PlayStation را انتخاب کنید" value={edition}
      onChange={option => setSonyChoice({ title: name, edition: option })}
      options={editions.map(option => ({ value: option, label: option }))} />}
    {sony.isFetching && <p role="status">در حال دریافت لینک‌های PlayStation…</p>}
    {sony.isError && <p role="status">دریافت لینک‌های PlayStation انجام نشد.</p>}
    {sony.isSuccess && !sonyRows.length && <p role="status">بسته‌ای برای این عنوان پیدا نشد.</p>}
    {results?.length > 0 && <details><summary className="cursor-pointer text-sm">لینک‌های پیدا‌شدهٔ PlayStation ({results.length})</summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
      {results.map((row, index) => {
        return <li key={row.url + index} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <DownloadBadges row={row} saved={isSaved(row)} />
          {row.title && <bdi className="min-w-0 break-words text-sm">{row.title}</bdi>}
        </li>;
      })}
    </ul></details>}
    <button type="button" disabled={!activeTitle || pending || needsChoice || !candidates.length || merged.length > 1000 || allSaved || (!saveDownloads && allAdded)}
      onClick={registerLinks}
      className="rounded bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">
      {allSaved ? 'همهٔ لینک‌ها ثبت شده‌اند' : !saveDownloads && allAdded ? 'همهٔ لینک‌ها به فرم اضافه شده‌اند' : 'ثبت همهٔ لینک‌های دانلود'}
    </button>
    {saving && <div role="status" className="space-y-1">
      <p className="text-sm">در حال ثبت لینک‌های دانلود…</p>
      <progress aria-label="پیشرفت ثبت لینک‌های دانلود" className="block h-2 w-full accent-emerald-600" />
    </div>}
    <h3 className="pt-3 font-semibold">ثبت دستی لینک دانلود</h3>
    <div className="w-full max-w-[14rem]">
      <DownloadChoices label="پلتفرم لینک دانلود" value={platformId} onChange={setPlatformId}
        options={choices.map(platform => ({ value: platform._id, label: platform.name || platform.name_en }))} />
    </div>
    <div className="flex flex-wrap gap-2">
      <input type="url" aria-label="نشانی دانلود" placeholder="https://" dir="ltr" value={url}
        onChange={event => setUrl(event.target.value)} className="min-w-0 flex-1 rounded border p-2" />
      <input type="number" min="0.001" step="any" aria-label="حجم دانلود به گیگابایت" placeholder="حجم (GB)" value={gb}
        onChange={event => setGb(event.target.value)} className="w-32 rounded border p-2" />
      <button type="button" onClick={add} disabled={!choices.length || rows.length >= 1000} className="rounded border px-3 py-2 disabled:opacity-50">افزودن لینک</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {rows.length > 0 && <details><summary className="cursor-pointer text-sm">لینک‌های ثبت‌شده در فرم ({rows.length})</summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
      {rows.map((row, index) => <li key={(row.platform_id || row.platform) + row.url} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
        <DownloadBadges row={row} saved={isSaved(row)} />
        <button type="button" aria-label={`حذف لینک ${row.platform}`} title="حذف لینک" className="ms-auto shrink-0 rounded-full p-2 text-red-600 hover:bg-red-100"
          onClick={() => onChange(JSON.stringify(rows.filter((_, position) => position !== index)))}><FiTrash2 aria-hidden="true" /></button>
      </li>)}
    </ul></details>}
  </fieldset>;
}
