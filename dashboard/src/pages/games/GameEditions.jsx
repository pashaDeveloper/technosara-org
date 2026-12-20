import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { nabApi } from '../../services/nab';

const api = nabApi.injectEndpoints({ endpoints: builder => ({
  discoverGameEditions: builder.mutation({ query: body => ({ url: '/games/editions/discover', method: 'POST', body, timeout: 90000 }) }),
  savedGameEditions: builder.query({ query: id => '/games/' + id + '/editions' }),
  saveGameEditions: builder.mutation({ query: ({ id, items, visibility }) => ({ url: '/games/' + id + '/editions', method: 'POST', body: { items, visibility } }) })
}) });
const names = { xbox:'Xbox', steam:'Steam', sony:'PlayStation', search:'جست‌وجو', translation:'ترجمه' };

export default forwardRef(function GameEditions({ gameId, title, xboxProductId, stores, autoFetch, disabled }, ref) {
  const saved = api.useSavedGameEditionsQuery(gameId, { skip: !gameId, refetchOnMountOrArgChange:true });
  const [discover, search] = api.useDiscoverGameEditionsMutation();
  const [submit, saving] = api.useSaveGameEditionsMutation();
  const [rows,setRows] = useState([]);
  const [query,setQuery] = useState('');
  const [message,setMessage] = useState('');
  const [pending,setPending] = useState({});
  const [changes,setChanges] = useState({});
  const sequence = useRef(0);
  const items = [...new Map([...rows,...(saved.currentData?.data || [])].map(r=>[r.slug,r])).values()];
  const drafts = Object.values(pending);
  const isChecked = row => row._id ? changes[row._id] ?? (row.show_in_comparison !== false) : !!pending[row.slug];
  const selected = drafts.filter(isChecked);
  const visibility = Object.entries(changes).map(([id,visible])=>({id,visible}));
  const dirty = visibility.length || selected.length;
  function toggle(row,checked) {
    if(row._id) {
      const next = {...changes};
      if(checked === (row.show_in_comparison !== false)) delete next[row._id];
      else next[row._id] = checked;
      setChanges(next);
    } else {
      const next = {...pending};
      if(checked) next[row.slug] = row;
      else delete next[row.slug];
      setPending(next);
    }
    setMessage('');
  }
  async function find(custom='') {
    const version = ++sequence.current;
    setMessage('');
    try {
      const { data } = await discover({title:custom || title,xboxProductId:custom?'':xboxProductId,stores:custom?[]:stores}).unwrap();
      if(version !== sequence.current) return;
      setRows(data.items);
      setMessage([!data.items.length && 'نسخه‌ای پیدا نشد.',data.errors.length>0 && 'دریافت ناقص از ' + data.errors.map(e=>names[e]).join('، ')].filter(Boolean).join(' '));
    } catch { if(version===sequence.current) setMessage('جست‌وجوی نسخه‌ها ناموفق بود. دوباره تلاش کنید.'); }
  }
  useEffect(()=>{
    if(!autoFetch || !title || sequence.current || saved.isFetching || saved.currentData?.data?.length) return;
    const timer=setTimeout(()=>find(),1000);
    return ()=>clearTimeout(timer);
  },[autoFetch,title,xboxProductId,stores,saved.isFetching,saved.currentData]);
  async function save(id) {
    if(!dirty) return;
    try {
      await submit({id,items:selected,visibility}).unwrap();
      if(gameId) await saved.refetch().unwrap();
      setChanges({});
      setPending({});
      setMessage('تغییرات نسخه‌ها ذخیره شد.');
    } catch {
      setMessage('ذخیره نسخه‌ها ناموفق بود. دوباره تلاش کنید.');
      return {failed:dirty};
    }
  }
  useImperativeHandle(ref,()=>({save}));
  const locked = disabled || saving.isLoading || saved.isFetching;
  const visible = [...new Map([...items,...drafts].map(r=>[r.slug,r])).values()];
  return <section className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-700">
    <h3 className="font-bold">نسخه‌های بازی</h3>
    {saved.isFetching && <p role="status">در حال دریافت نسخه‌های ثبت‌شده…</p>}
    {!!saved.currentData?.data?.length && <p className="text-sm">نسخه‌های تیک‌خورده در کلاینت نمایش داده می‌شوند. برداشتن تیک، اطلاعات نسخه را پاک نمی‌کند.</p>}
    <div className="flex flex-wrap gap-2">
      <input dir="auto" aria-label="نام بازی برای جست‌وجوی نسخه‌ها" className="min-w-0 flex-1 rounded-lg border bg-transparent p-2" placeholder={title || 'نام بازی'} value={query} onChange={e=>setQuery(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!locked && !search.isLoading) find(query.trim());}}}/>
      <button type="button" className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50" disabled={locked || search.isLoading || !(query.trim() || title || xboxProductId)} onClick={()=>find(query.trim())}>{search.isLoading?'در حال جست‌وجو…':'جست‌وجوی نسخه‌ها'}</button>
    </div>
    <p role="status" className="text-sm">{saved.isError?'دریافت نسخه‌های ثبت‌شده ناموفق بود.':message}</p>
    {visible.length>0 && <div className="flex flex-wrap gap-3 text-sm">
      <button type="button" disabled={locked} onClick={()=>setPending(Object.fromEntries(visible.filter(r=>!r._id || pending[r.slug]).map(r=>[r.slug,r])))}>انتخاب همه نسخه‌های جدید</button>
      <button type="button" disabled={locked} onClick={()=>{setPending({});setChanges({});setMessage('');}}>لغو تغییرات</button>
    </div>}
    {visible.map(r=>{
      const checked=isChecked(r);
      return <article key={r.slug} className="space-y-2 rounded-xl border border-slate-400/40 p-3 text-sm">
        <label className="flex items-center gap-3">
          <input type="checkbox" disabled={locked} checked={checked} onChange={e=>toggle(r,e.target.checked)}/>
          {r.cover && <img loading="lazy" src={r.cover} alt="" className="h-20 w-20 rounded-lg object-contain"/>}
          <span className="min-w-0 break-words"><b dir="auto">{r.name}</b> {r._id && <span className={checked?'text-emerald-600':'text-amber-600'}>{checked?' · ثبت شده':' · غیرفعال'}{changes[r._id] !== undefined && ' (در انتظار ذخیره)'}</span>}<br/>
            <bdi>{[names[r.provider],...(r.platforms || []),r.edition_type].filter(Boolean).join(' · ')}</bdi><br/>
            {r.release_date && new Date(r.release_date).toLocaleDateString('fa-IR')}</span>
        </label>
        <a className="text-blue-500 underline" href={r.store_url} target="_blank" rel="noreferrer">{r.product_id}</a>
        {!!r.included?.length && <details><summary>محتوای همراه ({r.included.length})</summary><ul dir="auto">{r.included.map(t=><li key={t}>{t}</li>)}</ul></details>}
        {checked && r.product_id ? <textarea aria-label={'توضیحات '+r.name} disabled={locked} className="w-full rounded-lg border bg-transparent p-2" rows={4} dir="auto" value={r.description} onChange={e=>setPending({...pending,[r.slug]:{...r,description:e.target.value}})}/> : <p dir="auto" className="line-clamp-3">{r.description}</p>}
      </article>;
    })}
    {!!dirty && <p className="text-sm">{visible.filter(isChecked).length} نسخه برای نمایش انتخاب شده است. تغییرات همراه بازی ذخیره می‌شود. {gameId && <button type="button" className="rounded-lg bg-emerald-600 p-2 text-white" disabled={locked} onClick={()=>save(gameId)}>ذخیره تغییرات نسخه‌ها</button>}</p>}
  </section>;
});
