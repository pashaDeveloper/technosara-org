import React, { useEffect, useRef, useState } from 'react';
import { FaPlaystation, FaXbox } from 'react-icons/fa';
import StoreTitleSearch from './StoreTitleSearch';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { useFetchStoreDescriptionsMutation } from './StoreDescriptions';

const ps3Id = /^(?:(?:B[LC][EUJAK]S|BLJM|NP[EUJAHK][A-Z])\d{5}(?:_\d{2})?|[A-Z]{2}\d{4}-(?:B[LC][EUJAK]S|BLJM|NP[EUJAHK][A-Z])\d{5}_\d{2}-[A-Z0-9]{16})$/i;

const stores = [
  { id: 'sony', name: 'PlayStation', example: 'BLES12345 / PPSA15304', Icon: FaPlaystation },
  { id: 'xbox', name: 'Xbox', example: '9NNX1VVR3KNQ', Icon: FaXbox },
];

export function storeProductId(provider, value) {
  try {
    const url = new URL(value);
    if (provider === 'sony' && url.hostname === 'store.playstation.com') {
      return url.pathname.match(/\/(?:product)\/[A-Z]{2}\d{4}-((?:PPSA|CUSA|(?:B[LC][EUJAK]S|BLJM|NP[EUJAHK][A-Z]))\d{5})_\d{2}-/i)?.[1].toUpperCase() || '';
    }
    if (provider === 'xbox' && ['xbox.com', 'www.xbox.com'].includes(url.hostname)) {
      return url.pathname.match(/\/([A-Z0-9]{12})\/?$/i)?.[1].toUpperCase() || '';
    }
  } catch {}
  return '';
}

export default function StoreGameLookup({ query, disabled, onApply, onPs3Id, savedIds }) {
  const [fetchGame] = useFetchStoreDescriptionsMutation();
  const [activeStore, setActiveStore] = useState(null);
  const [draftIds, setDraftIds] = useState({});
  const productId = provider => draftIds[provider] ?? savedIds?.[provider] ?? '';
  const sonyId = productId('sony');
  const xboxId = productId('xbox');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [error, setError] = useState('');
  const request = useRef(null);

  useEffect(() => {
    setLoading(false);
    setResult(null);
    setCandidates([]);
    setError('');
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [query, sonyId, xboxId, activeStore]);

  async function search(provider, url) {
    request.current?.abort();
    setLoading(true);
    setError('');
    setResult(null);
    setCandidates([]);
    const title = query?.trim() || '';
    const id = productId(provider).trim();
    const link = url || (!id && /^https:\/\//i.test(title) ? title : '');
    const pending = fetchGame({ provider, ...(link ? { url: link } : { title, ...(id ? { product_id: id } : {}) }) });
    request.current = pending;
    try {
      const response = await pending.unwrap();
      if (request.current !== pending) return;
      if (provider === 'xbox' && !url && /^[A-Z0-9]{12}$/.test(id)) {
        if (storeProductId('xbox', response.data.url) !== id) {
          setError('شناسهٔ پاسخ Xbox با شناسهٔ واردشده یکسان نیست.');
          return;
        }
        onApply(response.data, id);
        setDraftIds(previous => ({ ...previous, xbox: undefined }));
        setActiveStore(null);
      } else setResult(response.data);
    } catch (failure) {
      if (request.current !== pending) return;
      const choices = failure.data?.candidates || [];
      setCandidates(choices.map(choice => ({ ...choice, provider })));
      if (!choices.length) setError(failure.data?.description || failure.data?.message || 'جست‌وجوی فروشگاه ناموفق بود.');
    } finally {
      if (request.current === pending) setLoading(false);
    }
  }

  return <div className="flex items-center gap-1">
    <StoreTitleSearch query={query} fetchGame={fetchGame} disabled={disabled} onApply={onApply} label="جست‌وجوی نام دقیق بازی" />
    {stores.map(({ id, name, example, Icon }) => {
      const code = productId(id);
      const ps3 = id === 'sony' && ps3Id.test(code.trim());
      function applyId() {
        onPs3Id(code.trim().toUpperCase());
        setActiveStore(null);
      }
      const canSearch = Boolean(code.trim() || query?.trim());
      return <Popover key={id} open={activeStore === id}
        onOpenChange={open => setActiveStore(previous => open ? id : previous === id ? null : previous)}>
        <PopoverTrigger asChild>
          <button type="button" title={`جست‌وجو در ${name}`} aria-label={`جست‌وجو در ${name}`} disabled={disabled}
            className="grid h-7 w-7 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            <Icon aria-hidden="true" size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" dir="rtl" aria-label={`جست‌وجو در ${name}`} className="w-64 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm">
          <label className="block font-medium" htmlFor={`store-product-id-${id}`}>{`شناسهٔ محصول ${name}`}</label>
          <div className="flex gap-2">
            <input id={`store-product-id-${id}`} type="text" dir="ltr" value={code} maxLength={60} autoComplete="off"
              spellCheck={false} placeholder={example} disabled={disabled}
              onChange={event => setDraftIds(previous => ({ ...previous, [id]: event.target.value.toUpperCase() }))}
              onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (!disabled && !loading && canSearch) ps3 ? applyId() : search(id);
              }}
              className="h-8 min-w-0 flex-1 rounded-md border-slate-300 px-2 text-xs dark:border-slate-600 dark:bg-slate-800" />
            <button type="button" className="rounded-md border px-2 text-xs disabled:opacity-50"
              disabled={disabled || loading || !canSearch} onClick={() => search(id)}>{id === 'xbox' && code.trim() ? 'اعمال شناسه' : 'جست‌وجو'}</button>
          </div>
          {id === 'xbox' && <p className="text-xs text-slate-500">این شناسه منبع همهٔ اطلاعات Xbox بازی می‌شود.</p>}
          {ps3 && <button type="button" disabled={disabled || loading} onClick={applyId}
            className="w-full rounded-md bg-emerald-700 px-2 py-2 text-xs text-white">ثبت شناسه PS3 در فرم</button>}
          {loading && <p role="status">در حال جست‌وجو…</p>}
          {error && <p role="alert" className="text-red-600">{error}</p>}
          {candidates.map(item => <button key={item.url} type="button" disabled={disabled}
            className="block w-full rounded px-2 py-1 text-start hover:bg-slate-100 dark:hover:bg-slate-700"
            onClick={() => search(id, item.url)}><span dir="auto">{item.title}</span></button>)}
          {result && <button type="button" disabled={disabled} onClick={() => {
            onApply(result, code.trim());
            setDraftIds(previous => ({ ...previous, [id]: undefined }));
            setActiveStore(null);
          }} className="block w-full rounded px-2 py-1 text-start hover:bg-slate-100 dark:hover:bg-slate-700">
            انتخاب <span dir="auto">{result.title}</span>
          </button>}
        </PopoverContent>
      </Popover>;
    })}
  </div>;
}
