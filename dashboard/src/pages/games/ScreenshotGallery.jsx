import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { FiImage, FiTrash2, FiUpload } from 'react-icons/fi';
import { FaXbox, FaSteam, FaPlaystation, FaBrain } from 'react-icons/fa';
import SendButton from '../../components/shared/button/SendButton';
import GameImageAsset from './GameImageAsset';
import { isStoredMedia } from './mediaUploadUtils';
import { useFetchCardCoverSourceMutation } from './StoreCoverPicker';
import { nabApi } from '../../services/nab';
import { uniqueScreenshots } from './uniqueScreenshots.mjs';

const { useScreenshotSamplesMutation } = nabApi.injectEndpoints({ endpoints: builder => ({
  screenshotSamples: builder.mutation({ query: urls => ({ url: '/games/media/screenshot-samples', method: 'POST', body: { urls } }) }),
}) });

function ScreenshotSources({ gamebrainShots, title, xbox, sony, disabled, replace }) {
  const [fetchMedia] = useFetchCardCoverSourceMutation();
  const [sample] = useScreenshotSamplesMutation();
  const [progress, setProgress] = useState('');
  const request = useRef(null);
  const [loading, setLoading] = useState('');
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState([]);
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function show(provider, label) {
    setPreview(null);
    setProgress('');
    setLoading(provider);
    try {
      let shots = gamebrainShots;
      if (provider !== 'gamebrain') {
        const source = provider === 'steam' ? { title } : { url: provider === 'sony' ? sony : xbox };
        const task = fetchMedia({ provider, ...source, media: 'screenshots' });
        request.current = task;
        const { data } = await task.unwrap();
        if (request.current !== task) return;
        shots = data?.screenshots;
      }
      const urls = [...new Set((shots || []).map(item => typeof item === 'string' ? item : item?.url || item?.image)
        .filter(url => /^https?:\/\//i.test(url)))];
      if (!urls.length) return toast.error('این منبع اسکرین‌شاتی برای بازی ندارد.');
      const samples = new Map();
      if (urls.length > 1) {
        for (let i = 0; i < urls.length; i += 4) {
          setProgress('بررسی تکراری‌ها ' + i + ' از ' + urls.length);
          const group = urls.slice(i, i + 4);
          const task = sample(group);
          request.current = task;
          const result = await task;
          if (request.current !== task) return;
          if (result.error) break;
          group.forEach((url, j) => samples.set(url, result.data?.data?.[j]));
        }
      }
      const unique = uniqueScreenshots(urls.map(url => ({ url })), samples).map(row => row.url);
      setSelected(unique);
      setPreview({ provider, label, urls, duplicates: urls.length - unique.length,
        unchecked: urls.length > 1 ? urls.filter(url => !samples.get(url)).length : 0 });
    } catch (error) {
      if (error.name !== 'AbortError') toast.error(error.data?.description || 'دریافت تصاویر ناموفق بود.');
    } finally {
      request.current = null;
      setLoading('');
    }
  }

  const sources = [
    ['gamebrain', 'GameBrain', FaBrain, gamebrainShots?.length, 'ابتدا بازی را از GameBrain انتخاب کنید'],
    ['xbox', 'Xbox', FaXbox, xbox, 'ابتدا نسخه Xbox را انتخاب کنید'],
    ['steam', 'Steam', FaSteam, title?.trim(), 'نام بازی را وارد کنید'],
    ['sony', 'PlayStation', FaPlaystation, sony, 'ابتدا نسخه PlayStation را انتخاب کنید'],
  ];
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      {sources.map(([id, label, Icon, available, hint]) => <button key={id} type="button"
        title={available ? label : hint} disabled={disabled || !!loading || !available}
        aria-pressed={preview?.provider === id} onClick={() => show(id, label)}
        className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:border-blue-500 aria-pressed:bg-blue-600 aria-pressed:text-white disabled:opacity-40">
        <Icon />{loading === id ? progress || 'در حال دریافت…' : label}
      </button>)}
    </div>
    {preview && <fieldset disabled={disabled} className="space-y-3 rounded-xl border p-3">
      <legend>پیش‌نمایش {preview.label}</legend>
      {preview.duplicates > 0 && <p className="text-sm">{preview.duplicates} تصویر احتمالاً تکراری است. برای افزودن آن‌ها دوباره تیک بزنید.</p>}
      {preview.unchecked > 0 && <p className="text-sm">بررسی {preview.unchecked} تصویر ممکن نبود. این تصاویر در انتخاب اولیه باقی ماندند.</p>}
      <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto md:grid-cols-4">
        {preview.urls.map((url, index) => <label key={url} className="relative cursor-pointer">
          <img src={url} loading="lazy" alt="" className="aspect-video w-full rounded-lg object-cover" />
          <input type="checkbox" className="absolute right-2 top-2 h-5 w-5" aria-label={`انتخاب تصویر ${index + 1}`}
            checked={selected.includes(url)} onChange={event => setSelected(event.target.checked
              ? [...selected, url] : selected.filter(item => item !== url))} />
        </label>)}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <button type="button" className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-40"
          disabled={!selected.length} onClick={() => {
            if (replace(preview.urls.filter(url => selected.includes(url)))) setPreview(null);
          }}>اعمال تصاویر انتخابی ({selected.length})</button>
        <button type="button" onClick={() => setSelected(selected.length ? [] : preview.urls)}>
          {selected.length ? 'لغو انتخاب همه' : 'انتخاب همه'}</button>
        <button type="button" onClick={() => setPreview(null)}>انصراف</button>
      </div>
    </fieldset>}
  </div>;
}

export default function ScreenshotGallery({ gamebrainShots, sonyUrl, value, onChange, gameTitle, selectedXboxUrl, disabled: locked, onBusyChange, onPendingChange }) {
  const rows = useRef([]), counter = useRef(0), assets = useRef(new Map()), batch = useRef(false), active = useRef(new Set());
  const latest = useRef(); latest.current = { onChange, onBusyChange };
  const [batching, setBatching] = useState(false), [completed, setCompleted] = useState(0);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [sample] = useScreenshotSamplesMutation();
  const [scanning, setScanning] = useState(false);
  const disabled = locked || scanning;
  const scan = useRef(null);
  useEffect(() => () => { scan.current?.abort(); scan.current = null; }, []);
  async function deduplicate() {
    if (batch.current || disabled || active.current.size || pendingIds.size) return;
    const original = rows.current;
    const urls = [...new Set(original.map(row => row.url).filter(Boolean))];
    batch.current = true;
    setScanning(true);
    setCompleted(0);
    latest.current.onBusyChange?.(true);
    const samples = new Map();
    try {
      for (let i = 0; i < urls.length; i += 4) {
        const group = urls.slice(i, i + 4);
        const task = sample(group);
        scan.current = task;
        const { data } = await task.unwrap();
        if (scan.current !== task || rows.current !== original) return;
        group.forEach((url, j) => samples.set(url, data[j]));
        setCompleted(samples.size);
      }
      const kept = uniqueScreenshots(original, samples);
      const removed = original.length - kept.length;
      const failed = urls.filter(url => !samples.get(url)).length;
      if (removed) update(kept);
      toast.success(removed + ' تصویر تکراری حذف شد.' + (failed ? ' بررسی ' + failed + ' تصویر ممکن نبود.' : ''));
    } catch (error) {
      if (error.name !== 'AbortError') toast.error('بررسی کامل نشد. گالری تغییر نکرد.');
    } finally {
      if (scan.current || !urls.length) {
        scan.current = null;
        batch.current = false;
        setScanning(false);
        latest.current.onBusyChange?.(active.current.size > 0);
      }
    }
  }
  let input; try { input = JSON.parse(value || '[]'); } catch { input = []; }
  if (!Array.isArray(input)) input = [];
  if (JSON.stringify(rows.current.map(row => row.url)) !== JSON.stringify(input)) rows.current = input.map(url => rows.current.find(row => row.url === url) || { id: ++counter.current, url });
  function update(next) { rows.current = next; latest.current.onChange(JSON.stringify(next.map(row => row.url))); }
  function clearGallery() {
    if (disabled || batch.current || active.current.size || !rows.current.length) return;
    const count = rows.current.length.toLocaleString('fa-IR');
    if (window.confirm(`هر ${count} مورد از گالری اسکرین‌شات‌های این بازی حذف شود؟`)) update([]);
  }
  function uploadState(id, busy) { if (busy) active.current.add(id); else active.current.delete(id); latest.current.onBusyChange?.(batch.current || active.current.size > 0); }
  async function uploadAll() {
    if (batch.current || disabled) return;
    batch.current = true; setBatching(true); setCompleted(0); latest.current.onBusyChange?.(true);
    let failed = 0, uploaded = 0;
    const ids = rows.current.map(row => row.id);
    try {
      for (const id of ids) {
        try { const result = await assets.current.get(id)?.upload({ ignoreDisabled: true, silent: true }); if (result) uploaded++; }
        catch { failed++; }
        setCompleted(count => count + 1);
      }
      if (failed) toast.error(`${failed} تصویر آپلود نشد؛ تصاویر موفق حفظ شدند. دوباره تلاش کنید.`);
      else toast.success(uploaded ? `${uploaded} تصویر آپلود شد.` : 'همه تصاویر قبلاً آپلود شده‌اند.');
    } finally { batch.current = false; setBatching(false); latest.current.onBusyChange?.(active.current.size > 0); }
  }
  return <section className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">اسکرین‌شات‌ها ({rows.current.length})</h3>{(batching || pendingIds.size > 0 || rows.current.some(row => row.url && !isStoredMedia(row.url))) && <SendButton type="button" label={batching ? `${completed} / ${rows.current.length}` : 'آپلود همه تصاویر'} icon={FiUpload} disabled={disabled || batching || !rows.current.length} onClick={uploadAll} />}</div>
    <div className="flex flex-wrap items-center gap-4">
    <button type="button" className="text-sm font-medium text-blue-600 disabled:opacity-50 dark:text-blue-400"
      disabled={disabled || batching || scanning || pendingIds.size > 0 || rows.current.length < 2}
      onClick={deduplicate}>
      {scanning ? 'در حال بررسی تصاویر… ' + completed : 'شناسایی و حذف تصاویر تکراری'}
    </button>
    <button type="button" onClick={clearGallery}
      disabled={disabled || batching || active.current.size > 0 || !rows.current.length}
      className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-600 enabled:hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:enabled:hover:bg-red-950">
      <FiTrash2 aria-hidden="true" />حذف همه تصاویر
    </button>
    </div>
    <ScreenshotSources key={JSON.stringify([gameTitle, selectedXboxUrl, sonyUrl])}
      gamebrainShots={gamebrainShots} title={gameTitle} xbox={selectedXboxUrl} sony={sonyUrl}
      disabled={disabled || batching || active.current.size > 0}
      replace={urls => {
        if (rows.current.length && !window.confirm('تصاویر فعلی گالری با تصاویر انتخاب‌شده جایگزین شوند؟')) return false;
        update(urls.map(url => ({ id: ++counter.current, url })));
        return true;
      }} />
    <div tabIndex={0} aria-label="گالری اسکرین‌شات‌ها؛ برای دیدن تصاویر بیشتر افقی اسکرول کنید" className="flex min-w-0 flex-nowrap items-start gap-4 overflow-x-auto overscroll-x-contain pb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">{rows.current.map((row, index) => <div key={row.id} className="w-72 max-w-[85vw] shrink-0 space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:w-96">
      <GameImageAsset onRemove={() => update(rows.current.filter(item => item.id !== row.id))} wide ref={asset => { if (asset) assets.current.set(row.id, asset); else assets.current.delete(row.id); }} value={row.url} onChange={url => update(rows.current.map(item => item.id === row.id ? { ...item, url } : item))} label={`اسکرین‌شات ${index + 1}`} fieldName="screenshot" gameTitle={gameTitle} disabled={disabled || batching} onUploading={busy => uploadState(row.id, busy)} onPendingChange={pending => { setPendingIds(current => { if (current.has(row.id) === pending) return current; const next = new Set(current); pending ? next.add(row.id) : next.delete(row.id); return next; }); onPendingChange?.(`screenshot-${row.id}`, pending); }} />
    </div>)}</div>
    <div className="flex flex-wrap gap-2">
      <SendButton type="button" label="افزودن تصویر" icon={FiImage} disabled={disabled || batching} onClick={() => update([...rows.current, { id: ++counter.current, url: '' }])} />
    </div>
  </section>;
}
