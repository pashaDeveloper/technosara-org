import React, { useEffect, useRef, useState } from 'react';
import { FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import SendButton from '../../components/shared/button/SendButton';
import PcRequirements, { readPcRequirements } from './PcRequirements';
import { nabApi } from '../../services/nab';
import { capabilityPlatform } from './capabilitySourceUtils';
import { downloadStorage } from './downloadStorage';
import DownloadChoices from './DownloadChoices';
const api = nabApi.injectEndpoints({ endpoints: builder => ({
  fetchGameStorage: builder.mutation({ query: body => ({ url: '/games/storage/source', method: 'POST', body }) }),
}) });
const kinds = { download: 'حداکثر حجم دانلود بسته', install: 'حجم نصب', required: 'فضای موردنیاز' };
const platformLabels = { pc: 'PC', xbox: 'Xbox (نسل نامشخص)', xbox_one: 'Xbox One', xbox_series_xs: 'Xbox Series X|S' };
function storageSource(row) {
  if (row.product_id) return row.product_id.toUpperCase();
  if (row.provider === 'xbox' && URL.canParse(row.source_url)) {
    const id = new URL(row.source_url).pathname.split('/').filter(Boolean).at(-1);
    if (/^[a-z0-9]{12}$/i.test(id)) return id.toUpperCase();
  }
  return row.source_url;
}
function storageProduct(row) {
  if (row.product_title) return row.product_title;
  if (row.provider !== 'xbox' || !URL.canParse(row.source_url)) return '';
  const path = new URL(row.source_url).pathname;
  const slug = path.match(/\/games\/store\/([^/]+)\//i)?.[1];
  return slug && slug !== 'game' ? slug.replaceAll('-', ' ') : '';
}
const storagePlatform = platform => capabilityPlatform(platform) || ([platform.code, platform.value, platform.slug, platform.name_en, platform.name, platform.short_name].some(value => /^(?:microsoft)?xbox(?:360|one|seriesx|seriesxs|series|sx)?$/.test(String(value || '').toLowerCase().replace(/[^a-z0-9]/g, ''))) ? 'xbox' : null);
export default function GameStorage({ value, onChange, requirements, onRequirementsChange, title, officialStores, offers, selectedIds, platforms, downloads, disabled, onBusyChange, ready = true, autoFetch = true }) {
  const [fetchStorage] = api.useFetchGameStorageMutation();
  const [loading, setLoading] = useState(false), [messages, setMessages] = useState([]);
  const [suggestions, setSuggestions] = useState({});
  const [selections, setSelections] = useState({});
  const [manual, setManual] = useState({ platform_id: '', kind: 'install', gb: '', source_url: '' });
  const [manualOpen, setManualOpen] = useState(false);
  const version = useRef(0), latest = useRef(), locked = useRef(false);
  let rows; try { rows = JSON.parse(value || '[]'); } catch { rows = []; }
  const downloadSizes = downloadStorage(downloads);
  const savedRequirements = readPcRequirements(requirements);
  const choices = (platforms.data?.data || []).filter(row => selectedIds.includes(row._id));
  const families = choices.map(storagePlatform);
  const providers = [...new Set(families.flatMap(family => family === 'pc' ? ['steam', 'xbox'] : family?.startsWith('xbox') ? ['xbox'] : []))];
  const requestKey = JSON.stringify([title, officialStores, offers, selectedIds, providers, ready]);
  latest.current = { rows, onChange, onBusyChange, title, officialStores, offers, providers, families, choices, disabled };
  useEffect(() => {
    ++version.current; setLoading(false); setMessages([]);
    setSuggestions({}); setSelections({});
    const needsRequirements = providers.includes('steam') && !savedRequirements;
    const timer = autoFetch && ready && title?.trim().length >= 2 && providers.length && (!rows.length || needsRequirements) ? setTimeout(() => load(true), 700) : null;
    return () => { clearTimeout(timer); ++version.current; if (locked.current) latest.current.onBusyChange?.(false); locked.current = false; };
  }, [requestKey, autoFetch]);
  async function load(automatic = false, selectedSources = {}) {
    const input = latest.current;
    if (locked.current || (!automatic && input.disabled)) return;
    if (!input.title?.trim() || !input.providers.length) { setMessages(['نام بازی و پلتفرم PC یا Xbox را انتخاب کنید. حجم PlayStation در منابع فعلی قابل دریافت نیست.']); return; }
    locked.current = true; latest.current.onBusyChange?.(true);
    const current = ++version.current; setLoading(true); setMessages([]);
    try {
      const response = await fetchStorage({ title: input.title, official_stores: input.officialStores, offers: input.offers,
        providers: input.providers, suggest_editions: true, selected_sources: selectedSources }).unwrap();
      if (current !== version.current) return;
      const data = response.data;
      setSuggestions(data.suggestions || {});
      if (data.suggestions && Object.keys(data.suggestions).length) return;
      const found = data.results?.find(result => result.pc_requirements)?.pc_requirements;
      if (found && input.families.includes('pc')) onRequirementsChange(JSON.stringify(found));
      const existing = [...latest.current.rows];
      for (const result of data.results || []) for (const row of result.rows || []) {
        if (row.platform === 'pc' && !input.families.includes('pc')) continue;
        if (row.platform.startsWith('xbox') && !input.families.some(family => family?.startsWith('xbox'))) continue;
        const matching = row.platform === 'xbox' ? [] : input.choices.filter(platform => storagePlatform(platform) === row.platform);
        if (matching.length === 1) row.platform_id = matching[0]._id;
        // Keep distinct package sizes and manual choices; refresh evidence for identical rows.
        const sameSize = old => old.provider === row.provider && old.kind === row.kind && storageSource(old) === storageSource(row) && old.bytes === row.bytes;
        const samePackage = old => sameSize(old) && (!old.package_id && !old.package_version ||
          (old.package_id === row.package_id && old.package_version === row.package_version));
        if (row.provider === 'xbox' && row.platform.startsWith('xbox_')) {
          for (let i = existing.length - 1; i >= 0; i--) {
            if (existing[i].platform === 'xbox' && samePackage(existing[i])) existing.splice(i, 1);
          }
        }
        const index = existing.findIndex(old => old.platform === row.platform && samePackage(old));
        if (index < 0) existing.push(row); else existing[index] = { ...existing[index], ...row };
        for (let i = existing.length - 1; i > index && index >= 0; i--) {
          if (existing[i].platform === row.platform && samePackage(existing[i])) existing.splice(i, 1);
        }
      }
      latest.current.onChange(JSON.stringify(existing));
      setMessages([data.message, ...(data.results || []).filter(row => row.error).map(row => `${row.provider}: ${row.error}`)].filter(Boolean));
    } catch (error) { if (current === version.current) setMessages([error.data?.description || error.data?.message || 'دریافت حجم ناموفق بود.']); }
    finally { if (current === version.current) { locked.current = false; setLoading(false); latest.current.onBusyChange?.(false); } }
  }
  function add() {
    const platform = choices.find(row => row._id === manual.platform_id);
    const bytes = Math.round(Number(manual.gb) * 1e9);
    let validUrl = false;
    try { const url = new URL(manual.source_url); validUrl = url.protocol === 'https:' && !url.username && !url.password; } catch {}
    if (!platform || !Number.isSafeInteger(bytes) || bytes <= 0 || !validUrl) { setMessages(['پلتفرم، حجم مثبت و لینک HTTPS منبع را وارد کنید.']); return; }
    onChange(JSON.stringify([...rows, { platform_id: platform._id, platform: platform.name_en || platform.name || platform._id, kind: manual.kind, bytes, provider: 'manual', source_url: manual.source_url, checked_at: new Date().toISOString() }]));
    setManual({ platform_id: '', kind: 'install', gb: '', source_url: '' }); setMessages([]);
    setManualOpen(false);
  }
  return <section className="mt-5 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">حجم بازی در پلتفرم‌ها</h2><SendButton type="button" label={loading ? 'در حال دریافت اطلاعات…' : providers.includes('steam') ? 'دریافت حجم و سیستم موردنیاز' : 'بررسی دوبارهٔ حجم'} icon={FiRefreshCw} disabled={disabled || loading} onClick={() => load()} /></div>
    {Object.keys(suggestions).length > 0 && <fieldset disabled={disabled || loading} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <legend className="px-1 text-sm font-medium">انتخاب نسخه برای دریافت حجم</legend>
      {Object.entries(suggestions).map(([provider, options]) => (
        <DownloadChoices key={provider} label={provider === 'xbox' ? 'نسخهٔ Xbox' : 'نسخهٔ Steam'}
          value={selections[provider]} onChange={url => setSelections(current => ({ ...current, [provider]: url }))}
          options={options.map(option => ({ value: option.url, label: option.title }))} />
      ))}
      <button type="button" disabled={Object.entries(suggestions).some(([provider, options]) => !options.some(option => option.url === selections[provider]))}
        onClick={() => load(false, selections)} className="rounded border px-3 py-2 text-sm disabled:opacity-50">دریافت حجم نسخهٔ انتخاب‌شده</button>
    </fieldset>}
    <p className="text-xs text-slate-500">حجم با انتخاب نام بازی و پلتفرم به‌صورت خودکار دریافت می‌شود. حجم دانلود، نصب و فضای موردنیاز متفاوت‌اند و با آپدیت تغییر می‌کنند. نسل کنسول بعضی بسته‌های Xbox مشخص نیست. حجم PlayStation در منابع فعلی قابل دریافت نیست.</p>
    {!rows.length && !downloadSizes.length && <p className="text-sm text-slate-500">حجمی ثبت نشده است.</p>}
    {providers.includes('steam') && <section className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
      <h3 className="font-semibold">سیستم موردنیاز PC</h3>
      <PcRequirements requirements={savedRequirements} />
    </section>}
    <div className="grid gap-2">{rows.map((row, index) => {
      const platformId = row.platform_id?._id || row.platform_id;
      const platform = (platforms.data?.data || []).find(item => item._id === platformId) || (typeof row.platform_id === 'object' ? row.platform_id : null);
      const platformName = platform?.name_fa || platform?.name || platform?.name_en;
      const checkedAt = row.checked_at && !Number.isNaN(Date.parse(row.checked_at)) ? new Date(row.checked_at).toLocaleDateString('fa-IR') : null;
      const badge = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs leading-5';
      return <div key={`${row.source_url}:${row.bytes}:${index}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
        {row.platform && <span className={badge + ' bg-slate-200/70 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200'}>{platformLabels[row.platform] || row.platform}</span>}
        <strong dir="ltr" className={badge + ' bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}>{new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(row.bytes / 1e9)} GB</strong>
        {kinds[row.kind] && <span className={badge + ' bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'}>{kinds[row.kind]}</span>}
        {storageProduct(row) && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{storageProduct(row)}</bdi>}
        {row.provider === 'xbox' && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{row.package_version ? `نسخهٔ بسته ${row.package_version}` : 'نسخهٔ بسته نامشخص'}</bdi>}
        {row.package_name && <bdi title={row.package_name} className={badge + ' max-w-full break-all bg-slate-200/70 dark:bg-slate-700'}>{row.package_name}</bdi>}
        {platformName && <span className={badge + ' bg-slate-200/70 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}>{platformName}</span>}
        {row.source_url && <a href={row.source_url} target="_blank" rel="noreferrer" className={badge + ' bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-950 dark:text-blue-300'}>منبع{row.provider ? ` (${row.provider})` : ''} ↗</a>}
        {checkedAt && <span className={badge + ' bg-slate-200/70 text-slate-500 dark:bg-slate-700 dark:text-slate-300'}>بررسی: {checkedAt}</span>}
        <button type="button" aria-label="حذف حجم" title="حذف حجم" disabled={disabled || loading} onClick={() => onChange(JSON.stringify(rows.filter((_, i) => i !== index)))} className="ms-auto rounded-full p-2 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950"><FiTrash2 aria-hidden="true" /></button>
      </div>;
    })}</div>
    <div className="grid gap-2">{downloadSizes.map(row => (
      <div key={row.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
        <bdi className="rounded-full bg-slate-200/70 px-2.5 py-1 text-xs dark:bg-slate-700">{row.platform}</bdi>
        <strong dir="ltr" className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(row.bytes / 1e9)} GB</strong>
        <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs text-violet-800 dark:bg-violet-950 dark:text-violet-300">{row.kind === 'base' ? 'بازی پایه' : row.kind === 'latest' ? 'آخرین بسته' : 'حجم دانلود'}</span>
        {[...new Set([...row.regions, ...row.gameCodes, ...row.versions])].map(label => <bdi key={label} className="rounded-full bg-slate-200/70 px-2.5 py-1 text-xs dark:bg-slate-700">{label}</bdi>)}
      </div>
    ))}</div>
    {messages.map((message, index) => <p role="status" key={index} className="text-sm text-amber-600">{message}</p>)}
    <div className="!mt-2 border-t border-slate-200 pt-3 dark:border-slate-700">
      {!manualOpen && <button type="button" disabled={disabled || loading} onClick={() => setManualOpen(true)}
        className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
        افزودن حجم <FiPlus aria-hidden="true" />
      </button>}
      {manualOpen && <fieldset aria-label="ثبت دستی حجم" disabled={disabled || loading}
        className="grid min-w-0 grid-cols-2 items-end gap-2 xl:grid-cols-[minmax(0,8rem)_minmax(0,9rem)_minmax(0,5rem)_minmax(0,1fr)_auto]">
      <DownloadChoices label="پلتفرم ثبت دستی حجم" value={manual.platform_id} onChange={platform_id => setManual({ ...manual, platform_id })}
        options={choices.map(p => ({ value: p._id, label: p.name || p.name_en }))} />
      <DownloadChoices label="نوع حجم" value={manual.kind} onChange={kind => setManual({ ...manual, kind })} clearable={false}
        options={Object.entries(kinds).map(([value, label]) => ({ value, label }))} />
      <label className="min-w-0 text-sm">حجم (GB)
        <input type="number" min="0.001" step="any" value={manual.gb} onChange={e => setManual({ ...manual, gb: e.target.value })} className="mt-1 block w-full min-w-0 rounded border bg-transparent p-2" />
      </label>
      <label className="col-span-2 min-w-0 text-sm xl:col-span-1">لینک منبع حجم
        <input type="url" dir="ltr" placeholder="https://" value={manual.source_url} onChange={e => setManual({ ...manual, source_url: e.target.value })} className="mt-1 block w-full min-w-0 rounded border bg-transparent p-2" />
      </label>
      <div className="col-span-2 flex gap-2 xl:col-span-1">
        <button type="button" onClick={add} className="rounded border px-2 py-2 text-sm">ثبت</button>
        <button type="button" onClick={() => setManualOpen(false)} className="rounded px-2 py-2 text-sm">لغو</button>
      </div>
      </fieldset>}
    </div>
  </section>;
}
