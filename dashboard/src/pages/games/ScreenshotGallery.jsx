import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { FiImage, FiUpload } from 'react-icons/fi';
import { FaXbox, FaSteam, FaPlaystation, FaBrain } from 'react-icons/fa';
import SendButton from '../../components/shared/button/SendButton';
import GameImageAsset from './GameImageAsset';
import { isStoredMedia } from './mediaUploadUtils';
import { useFetchCardCoverSourceMutation } from './StoreCoverPicker';

function ScreenshotSources({ gamebrainShots, title, xbox, sony, disabled, replace }) {
  const [fetchMedia] = useFetchCardCoverSourceMutation();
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
      setSelected(urls);
      setPreview({ provider, label, urls });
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
        <Icon />{loading === id ? 'در حال دریافت…' : label}
      </button>)}
    </div>
    {preview && <fieldset disabled={disabled} className="space-y-3 rounded-xl border p-3">
      <legend>پیش‌نمایش {preview.label}</legend>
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

export default function ScreenshotGallery({ gamebrainShots, sonyUrl, value, onChange, gameTitle, selectedXboxUrl, disabled, onBusyChange, onPendingChange }) {
  const rows = useRef([]), counter = useRef(0), assets = useRef(new Map()), batch = useRef(false), active = useRef(new Set());
  const latest = useRef(); latest.current = { onChange, onBusyChange };
  const [batching, setBatching] = useState(false), [completed, setCompleted] = useState(0);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  let input; try { input = JSON.parse(value || '[]'); } catch { input = []; }
  if (!Array.isArray(input)) input = [];
  if (JSON.stringify(rows.current.map(row => row.url)) !== JSON.stringify(input)) rows.current = input.map(url => rows.current.find(row => row.url === url) || { id: ++counter.current, url });
  function update(next) { rows.current = next; latest.current.onChange(JSON.stringify(next.map(row => row.url))); }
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
