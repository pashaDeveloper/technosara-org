import { useEffect, useMemo, useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query';
import { nabApi } from '../../services/nab';
import { capabilityPlatform } from './capabilitySourceUtils';
import DownloadBadges from './DownloadBadges';
import XboxDownloads from './XboxDownloads';
import DownloadChoices from './DownloadChoices';
import { toast } from 'react-hot-toast';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    playstationPackageDownloads: builder.query({
      query: title => ({ url: '/games/playstation-downloads', params: { title, suggest: 1 } }),
    }),
    xboxDownloadTitles: builder.query({
      query: params => ({ url: '/games/xbox-download-titles', params }),
    }),
    xboxPackageDownloads: builder.query({
      query: params => ({ url: '/games/xbox-downloads', params }),
    }),
  }),
});

export default function GameDownloadLinks({ value, onChange, selectedIds, platforms, title, productId, ready, saveDownloads, savedLinks, psxhubTitle, onPsxhubTitleChange }) {
  const [platformId, setPlatformId] = useState('');
  const [url, setUrl] = useState('');
  const [gb, setGb] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const choices = platforms.filter(platform => selectedIds.includes(platform._id));
  const rows = JSON.parse(value || '[]');
  const [searchTitle, setSearchTitle] = useState('');
  const [xboxInput, setXboxInput] = useState(null);
  const [xboxNameInput, setXboxNameInput] = useState(null);
  const [xboxNameSearch, setXboxNameSearch] = useState(null);
  const [xboxSelection, setXboxSelection] = useState(null);
  const [excludedXboxLinks, setExcludedXboxLinks] = useState(new Set());
  const [sonyInput, setSonyInput] = useState(null);
  const [sonySearch, setSonySearch] = useState(null);
  const name = title?.trim() || '';
  useEffect(() => {
    if (!ready || name.length < 2) return;
    const timer = setTimeout(() => setSearchTitle(name), 700);
    return () => clearTimeout(timer);
  }, [name, ready]);
  const activeTitle = ready && name === searchTitle && name.length >= 2 ? name : '';
  const xboxValue = xboxInput?.title === name ? xboxInput.value : productId || '';
  const chooseXbox = value => setXboxInput({ title: name, value });
  const inputId = xboxValue.trim().match(/(?:^|\/)([a-z0-9]{12})(?=$|[/?#])/i)?.[1]?.toUpperCase();
  const xboxName = xboxNameInput?.name === name ? xboxNameInput.value : name;
  const xboxQuery = xboxNameSearch?.name === name ? xboxNameSearch.value : activeTitle;
  const xboxSearch = api.useXboxDownloadTitlesQuery(ready && (xboxQuery || inputId)
    ? { title: xboxQuery || undefined, productId: inputId } : skipToken);
  const foundXbox = xboxSearch.currentData?.data || [];
  const hasBundleItems = foundXbox.some(item => item.bundleId === inputId && item.bundleId);
  const xboxCandidates = foundXbox.filter(item => !hasBundleItems || item.id !== inputId);
  if (inputId && !hasBundleItems && !xboxCandidates.some(item => item.id === inputId)) {
    xboxCandidates.unshift({ id: inputId, title: name });
  }
  const selectionKey = JSON.stringify([name, inputId, xboxQuery]);
  const defaultXboxIds = inputId && !hasBundleItems ? [inputId] : xboxCandidates.length === 1 ? [xboxCandidates[0].id] : [];
  const xboxIds = (xboxSelection?.key === selectionKey ? xboxSelection.ids : defaultXboxIds)
    .filter(id => xboxCandidates.some(item => item.id === id));
  const xbox = api.useXboxPackageDownloadsQuery(ready && !xboxSearch.isFetching && xboxIds.length
    ? { productId: [...xboxIds].sort().join(','), market: 'all' } : skipToken);
  const xboxLinkKey = row => JSON.stringify([row.platform.toLowerCase(), row.url]);
  const xboxExclusionKey = row => JSON.stringify([name, xboxLinkKey(row)]);
  const xboxRows = (xbox.currentData?.data?.rows || []).filter(row => !excludedXboxLinks.has(xboxExclusionKey(row)));
  const sonySearchTitle = sonySearch?.name === name ? sonySearch.title : activeTitle;
  const sony = api.usePlaystationPackageDownloadsQuery(ready && sonySearchTitle ? sonySearchTitle : skipToken);
  const sonyRows = sony.currentData?.data;
  const sonyOptions = useMemo(() => [...new Map((sonyRows || []).map(row => {
    const title = row.edition || row.title;
    return [title.toLowerCase(), { value: title, label: title }];
  })).values()], [sonyRows]);
  const edition = sonyOptions.find(option => option.value === psxhubTitle)?.value || '';
  const results = (sonyRows || []).filter(row => row.kind !== 'dlc' && row.title.toLowerCase() === edition.toLowerCase());
  const soleEdition = sonyOptions.length === 1 ? sonyOptions[0].value : '';
  useEffect(() => {
    if (soleEdition && !psxhubTitle && soleEdition.toLowerCase() === sonySearchTitle.toLowerCase()) {
      onPsxhubTitleChange(soleEdition);
    }
  }, [soleEdition, psxhubTitle, sonySearchTitle, onPsxhubTitleChange]);
  const pending = xbox.isFetching || xboxSearch.isFetching || sony.isFetching;
  const candidates = ready ? [
    ...xboxRows.map(row => rows.find(item => item.provider === 'skydevil' && xboxLinkKey(item) === xboxLinkKey(row))
      || { platform: row.platform, url: row.url, bytes: row.size,
        region: row.market, filename: row.filename, provider: 'skydevil', gameCode: row.productId }),
    ...results.map(row => {
      const platform = choices.find(item => capabilityPlatform(item) === row.platform.toLowerCase());
      return { ...row, platform_id: platform?._id };
    }),
  ] : [];
  const linkKey = row => JSON.stringify([row.platform.toLowerCase(), row.region || '', row.url]);
  const savedKeys = new Set((savedLinks || []).map(linkKey));
  const isSaved = row => savedKeys.has(linkKey(row));
  const isXboxSaved = row => (savedLinks || []).some(item => xboxLinkKey(item) === xboxLinkKey(row));
  const formKeys = new Set(rows.map(linkKey));
  const allAdded = candidates.length > 0 && candidates.every(row => formKeys.has(linkKey(row)));
  const allSaved = allAdded && candidates.every(isSaved);
  const merged = [...new Map([...rows, ...candidates].map(row => [linkKey(row), row])).values()];

  function removeXboxLink(row) {
    setExcludedXboxLinks(previous => new Set([...previous, xboxExclusionKey(row)]));
    const remaining = rows.filter(item => xboxLinkKey(item) !== xboxLinkKey(row));
    if (remaining.length !== rows.length) onChange(JSON.stringify(remaining));
  }

  function toggleXboxEdition(id) {
    const ids = xboxIds.includes(id) ? xboxIds.filter(item => item !== id) : [...xboxIds, id];
    setXboxSelection({ key: selectionKey, ids });
  }

  function searchXbox() {
    const query = xboxName.trim();
    if (query.length < 2) return;
    if (query === xboxQuery && !xboxSearch.isUninitialized) xboxSearch.refetch();
    else setXboxNameSearch({ name, value: query });
  }

  function searchSony() {
    const query = (sonyInput?.name === name ? sonyInput.title : name).trim();
    if (query.length < 2) return;
    if (query === sonySearchTitle) {
      if (!sony.isUninitialized) sony.refetch();
      return;
    }
    onPsxhubTitleChange('');
    setSonySearch({ name, title: query });
  }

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
    <XboxDownloads input={xboxValue} selectedIds={xboxIds} setInput={chooseXbox} rows={xboxRows}
      name={xboxName} setName={value => setXboxNameInput({ name, value })} onSearch={searchXbox}
      candidates={xboxCandidates} toggleEdition={toggleXboxEdition} request={xbox} search={xboxSearch}
      isSaved={isXboxSaved} onRemove={removeXboxLink} />
    <h3 className="pt-3 font-semibold">لینک‌های دانلود PlayStation از PSXHub</h3>
    <div className="flex flex-wrap gap-2">
      <input type="search" dir="auto" aria-label="نام بازی در PSXHub" maxLength={200}
        className="min-w-0 flex-1 rounded border p-2" value={sonyInput?.name === name ? sonyInput.title : name}
        onChange={event => setSonyInput({ name, title: event.target.value })}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            searchSony();
          }
        }} />
      <button type="button" className="rounded border px-3 py-2" onClick={searchSony}>جست‌وجو در PSXHub</button>
    </div>
    {sonyOptions.length > 0 && <DownloadChoices label="عنوان بازی و DLC در PSXHub" value={edition}
      onChange={onPsxhubTitleChange} options={sonyOptions} clearable={false} />}
    {sony.isFetching && <p role="status">در حال دریافت لینک‌های PlayStation…</p>}
    {sony.isError && <p role="status">دریافت لینک‌های PlayStation انجام نشد.</p>}
    {sony.currentData && !sony.isFetching && !sony.isError && !sonyOptions.length && <p role="status">عنوانی در PSXHub پیدا نشد. نام انگلیسی کوتاه‌تر بازی را جست‌وجو کنید.</p>}
    {edition && !results.length && <p role="status">برای این عنوان فقط لینک DLC پیدا شد.</p>}
    {results?.length > 0 && <details><summary className="cursor-pointer text-sm">لینک‌های پیدا‌شدهٔ PlayStation ({results.length})</summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
      {results.map((row, index) => {
        return <li key={row.url + index} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <DownloadBadges row={row} saved={isSaved(row)} />
          {row.title && <bdi className="min-w-0 break-words text-sm">{row.title}</bdi>}
        </li>;
      })}
    </ul></details>}
    <button type="button" disabled={!ready || pending || !candidates.length || merged.length > 1000 || allSaved || (!saveDownloads && allAdded)}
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
  </fieldset>;
}
