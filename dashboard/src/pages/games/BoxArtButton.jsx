import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { FiDownload, FiSearch } from 'react-icons/fi';
import SendButton from '../../components/shared/button/SendButton';
import { nabApi } from '../../services/nab';

const api = nabApi.injectEndpoints({ endpoints: builder => ({
  fetchPhysicalBoxArt: builder.mutation({ query: body => ({ url: '/games/media/boxart', method: 'POST', body }) }),
}) });

function CoverSearch({ title, platformId, platformName, disabled, onSelect }) {
  const [fetchCover] = api.useFetchPhysicalBoxArtMutation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const inputId = React.useId();
  const label = 'جست‌وجوی کاور ' + platformName;

  function reset() {
    request.current?.abort();
    request.current = null;
    setLoading(false);
    setResults([]);
    setError('');
  }
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function search() {
    if (disabled || loading || query.trim().length < 2) return;
    reset();
    setLoading(true);
    // A custom title must not be overridden by the main game's Xbox URL.
    const pending = fetchCover({ title: query.trim(), platform_id: platformId });
    request.current = pending;
    try {
      const { data } = await pending.unwrap();
      if (request.current !== pending) return;
      const rows = (data?.candidates || [data]).filter(row => row?.high_quality);
      setResults(rows);
      if (!rows.length) setError('کاوری برای این نام و پلتفرم پیدا نشد.');
    } catch (failure) {
      if (request.current === pending) setError(failure.data?.description || failure.data?.message || 'جست‌وجوی کاور ناموفق بود.');
    } finally {
      if (request.current === pending) setLoading(false);
    }
  }

  return <Popover open={open} onOpenChange={next => {
    reset();
    if (next) setQuery(title || '');
    setOpen(next);
  }}>
    <PopoverTrigger asChild>
      <button type="button" disabled={disabled} title={label} aria-label={label}
        className="grid h-9 w-9 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
        <FiSearch aria-hidden="true" size={17} />
      </button>
    </PopoverTrigger>
    <PopoverContent dir="rtl" align="end" aria-label={label} className="w-96 max-w-[calc(100vw-1rem)] space-y-3 text-sm">
      <label htmlFor={inputId} className="block font-medium">{label}</label>
      <div className="flex gap-2">
        <input id={inputId} dir="auto" maxLength={200} autoComplete="off" placeholder="نام انگلیسی بازی" value={query}
          onChange={event => { reset(); setQuery(event.target.value); }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void search(); }
          }}
          className="min-w-0 flex-1 rounded-lg border px-2 py-1.5 dark:bg-slate-800" />
        <button type="button" onClick={search} disabled={disabled || loading || query.trim().length < 2}
          className="rounded-lg bg-emerald-700 px-3 text-white disabled:opacity-50">جست‌وجو</button>
      </div>
      {loading && <p role="status">در حال جست‌وجوی کاور…</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {results.length > 0 && <>
        <p className="text-xs">با انتخاب تصویر، هر دو کیفیت کاور همین پلتفرم جایگزین می‌شوند.</p>
        <div className="grid max-h-[45vh] grid-cols-2 gap-2 overflow-y-auto">
          {results.map(row => <button key={row.source_url || row.high_quality} type="button" disabled={disabled}
            onClick={() => { onSelect(row); setOpen(false); }}
            className="rounded-lg border p-2 hover:border-emerald-600">
            <img src={row.low_quality || row.high_quality} alt="" loading="lazy" className="h-36 w-full object-contain" />
            <span dir="auto" className="mt-1 block text-xs">{row.title}</span>
          </button>)}
        </div>
      </>}
    </PopoverContent>
  </Popover>;
}

export default function BoxArtButton({ title, platformId, platformName, complete, onSelect, xboxUrl, exactXbox, disabled, onApply, onBusyChange }) {
  const [fetchCover] = api.useFetchPhysicalBoxArtMutation();
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const generation = useRef(0), locked = useRef(false);
  const latest = useRef(); latest.current = { onApply, onBusyChange };
  useEffect(() => {
    ++generation.current; locked.current = false; setLoading(false); setCandidates([]);
    return () => { ++generation.current; if (locked.current) latest.current.onBusyChange?.(false); locked.current = false; };
  }, [title, platformId, xboxUrl, exactXbox]);
  async function load() {
    if (disabled || complete || locked.current) return;
    if (!title?.trim()) { toast.error('ابتدا نام بازی را انتخاب کنید.'); return; }
    const version = ++generation.current;
    locked.current = true; setLoading(true); latest.current.onBusyChange?.(true);
    try {
      const response = await fetchCover({ title, platform_id: platformId, xbox_url: xboxUrl || undefined, exact_xbox: exactXbox || undefined }).unwrap();
      if (version !== generation.current) return;
      const result = response.data;
      if (result?.candidates?.length) { setCandidates(result.candidates); return; }
      if (!result?.high_quality) throw new Error('کاور جعبه پیدا نشد.');
      latest.current.onApply(result);
      toast.success(`جلد جلو دریافت شد: ${result.title}`);
    } catch (error) {
      if (version === generation.current) toast.error(error.data?.description || (error.data?.message !== 'Error' && error.data?.message) || error.message || 'دریافت کاور ناموفق بود.');
    } finally {
      if (version === generation.current) { locked.current = false; setLoading(false); latest.current.onBusyChange?.(false); }
    }
  }
  return <div>
    <div className="flex items-center gap-2">
      <CoverSearch key={title} title={title} platformId={platformId} platformName={platformName}
        disabled={disabled || loading} onSelect={row => { setCandidates([]); onSelect(row); }} />
      <SendButton type="button" label={loading ? 'در حال دریافت…' : 'دریافت کاور جعبه'} icon={FiDownload} disabled={disabled || complete || loading} onClick={load} />
    </div>
    {candidates.length > 0 && <div className="mt-2 rounded-lg border p-2">
      <p className="mb-2 text-xs">چند کاور پیدا شد؛ کاور مناسب را انتخاب کنید.</p>
      <div className="flex flex-wrap gap-2">{candidates.map((cover, index) => <button type="button" key={cover.source_url} disabled={disabled || loading} onClick={() => { latest.current.onApply(cover); setCandidates([]); toast.success('کاور انتخاب شد.'); }} className="w-24 rounded border p-1 disabled:opacity-50">
        <img src={cover.low_quality} alt={cover.title} className="h-28 w-full object-contain" />
        <span className="text-xs">{cover.title} ({index + 1})</span>
      </button>)}</div>
      <button type="button" onClick={() => setCandidates([])} className="mt-2 text-xs">بستن</button>
    </div>}
  </div>;
}
