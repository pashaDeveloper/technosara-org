import React, { useEffect, useId, useRef, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';

export default function StoreTitleSearch({ query, fetchGame, disabled, onApply, label, includeSteam = false, compact = false }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [nameQuery, setNameQuery] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);

  function reset() {
    request.current?.abort();
    request.current = null;
    setCandidates([]);
    setLoading(false);
    setError('');
  }
  useEffect(() => {
    setOpen(false);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [query]);

  async function searchNames() {
    if (nameQuery.trim().length < 2 || loading) return;
    request.current?.abort();
    setLoading(true);
    setError('');
    setCandidates([]);
    const pending = fetchGame({ title: nameQuery.trim(), suggest: true, ...(includeSteam && { includeSteam: true }) });
    request.current = pending;
    try {
      const { data } = await pending.unwrap();
      if (request.current !== pending) return;
      setCandidates(data);
      if (!data.length) setError('بازی‌ای با این نام در فروشگاه‌ها پیدا نشد.');
    } catch (failure) {
      if (request.current === pending) setError(failure.data?.description || failure.data?.message || 'جست‌وجو ناموفق بود.');
    } finally {
      if (request.current === pending) setLoading(false);
    }
  }

  return <Popover open={open} onOpenChange={next => {
      reset();
      if (next) setNameQuery(query || '');
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <button type="button" title={label} aria-label={label} disabled={disabled}
          className={compact ? "grid h-8 w-8 place-items-center bg-slate-700 text-white hover:bg-slate-600 disabled:opacity-50" : "grid h-7 w-7 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"}>
          <FiSearch aria-hidden="true" size={15} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" dir="rtl" aria-label={label} className="w-80 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm">
        <label htmlFor={inputId} className="block font-medium">{label}</label>
        <div className="flex gap-2">
          <input id={inputId} value={nameQuery} dir="auto" maxLength={200} placeholder="بخشی از نام بازی" autoComplete="off"
            onChange={event => { reset(); setNameQuery(event.target.value); }} className="h-8 min-w-0 flex-1 rounded-md border-slate-300 px-2 text-xs dark:bg-slate-800"
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              searchNames();
            }} />
          <button type="button" onClick={searchNames} disabled={loading || nameQuery.trim().length < 2}
            className="rounded-md border px-2 text-xs disabled:opacity-50">جست‌وجو</button>
        </div>
        {includeSteam && <p dir="ltr" className="text-center text-xs text-slate-500">Xbox · Steam · PlayStation</p>}
        {loading && <p role="status">در حال جست‌وجو…</p>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {candidates.length > 0 && <ul className="max-h-56 space-y-1 overflow-y-auto">
          {candidates.map(item => <li key={item.url}>
            <button type="button" disabled={disabled} onClick={() => { onApply(item); setOpen(false); }}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-2 text-start hover:bg-slate-100 dark:hover:bg-slate-700">
              <span dir="auto">{item.title}</span>
              <span className="shrink-0 text-xs text-slate-500">{item.provider === 'steam' ? 'Steam' : item.provider === 'xbox' ? 'Xbox' : 'PlayStation'}</span>
            </button>
          </li>)}
        </ul>}
      </PopoverContent>
    </Popover>;
}
