import React, { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { FaPlaystation, FaSteam, FaXbox } from 'react-icons/fa';
import { FiRefreshCw } from 'react-icons/fi';
import SendButton from '../../components/shared/button/SendButton';
import DlcCards, { dlcCover } from './DlcCards';
import GameSectionSkeleton from './GameSectionSkeleton';
import { nabApi } from '../../services/nab';
import { runDlcBatch, consoleFormSource, dlcKey } from './dlcFormUtils';
import { useSavedResourceStatusQuery } from './resourceStatusApi';

const api = nabApi.enhanceEndpoints({ addTagTypes: ['Catalog'] }).injectEndpoints({ endpoints: builder => ({
  discoverDraftSteamDlc: builder.mutation({ query: body => ({ url: '/games/dlc/discover', timeout: 60000, method: 'POST', body }) }),
  previewSteamDlc: builder.mutation({ query: body => ({ url: '/games/dlc/preview', timeout: 45000, method: 'POST', body }) }),
  importSteamDlc: builder.mutation({ query: ({ id, ...body }) => ({ url: `/games/${id}/dlc/import`, timeout: 90000, method: 'POST', body }), invalidatesTags: ['Catalog'] }),
}) });
const { useDiscoverDraftSteamDlcMutation, usePreviewSteamDlcMutation, useImportSteamDlcMutation } = api;
import { importMessage as message, missingSteps, notifyImport } from './importFeedback';

const providerName = provider => provider === 'playstation' ? 'PlayStation' : provider === 'xbox' ? 'Xbox' : 'Steam';
const providerIcons = { playstation: FaPlaystation, xbox: FaXbox, steam: FaSteam };
export default forwardRef(function GameDlcImport({ xboxProductId, gameId, title, psxhubTitle, officialStores, offers, disabled, onBusyChange, autoFetch = true, storedItems = [], onPreviewChange }, ref) {
  const [discover] = useDiscoverDraftSteamDlcMutation(), [preview] = usePreviewSteamDlcMutation(), [importDlc] = useImportSteamDlcMutation();
  const [list, setList] = useState(null), [results, setResults] = useState({}), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [chosenProvider, setSelectedProvider] = useState(null);
  const [coverChecks, setCoverChecks] = useState({});
  const [coverRepairs, setCoverRepairs] = useState({});
  const [progress, setProgress] = useState(null);
  const tabId = useId();
  const generation = useRef(0), request = useRef(null), running = useRef(false);
  const resourceStatus = useSavedResourceStatusQuery(gameId, { skip: !gameId, pollingInterval: busy ? 2000 : 0, refetchOnMountOrArgChange: true });
  useEffect(() => { if (gameId && !busy) resourceStatus.refetch(); }, [busy, gameId]);
  const persisted = resourceStatus.currentData?.data?.dlc || storedItems;
  const displayResults = { ...results };
  for (const item of persisted) {
    const key = dlcKey(item);
    const current = displayResults[key];
    if (!current || (current.state === 'error' && !item.complete)) {
      displayResults[key] = { ...current, ...item, download_links: current?.download_links?.length ? current.download_links : item.download_links };
    }
  }
  for (const [key, repair] of Object.entries(coverRepairs)) {
    if (repair.result) displayResults[key] = { ...displayResults[key], ...repair.result };
  }
  const formSource = consoleFormSource(title, officialStores, offers);
  const input = formSource ? { ...formSource, psxhub_title: psxhubTitle } : {};
  const sourceKey = formSource ? JSON.stringify(input) : '[]';
  const previousSource = useRef(sourceKey);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  async function batch(items, targetId, version = generation.current) {
    let firstFailure;
    let processed = 0;
    const report = await runDlcBatch(items, async item => {
      const completed = persisted.find(row => dlcKey(row) === dlcKey(item) && row.complete);
      const saved = completed || (results[dlcKey(item)]?.state === 'done' ? results[dlcKey(item)] : undefined);
      const needsXboxDownloads = item.provider === 'xbox' && !saved?.download_links?.length;
      const needsPsxhubDownloads = item.psxhub?.links.some(link => !saved?.download_links?.some(row => row.url === link.url));
      if (targetId && saved && !needsXboxDownloads && !needsPsxhubDownloads) return saved;
      setProgress({ item, processed, total: items.length });
      request.current = targetId ? importDlc({ ...input, id: targetId, provider: item.provider, app_id: item.app_id, parent_app_id: item.parent_app_id })
        : preview({ ...input, provider: item.provider, app_id: item.app_id, parent_app_id: item.parent_app_id });
      const response = await request.current.unwrap().catch(error => {
        if (error?.name === 'AbortError') throw new Error('بررسی این مورد متوقف شد. می‌توانید دوباره تلاش کنید.');
        throw error;
      });
      if (targetId && response.data.complete === false) throw new Error(response.data.message || missingSteps(response.data, 'dlc'));
      return { ...response.data, checkedXboxDownloads: Boolean(targetId && needsXboxDownloads), registered: Boolean(targetId), uploaded: Boolean(targetId), complete: Boolean(targetId), state: targetId ? 'done' : 'ready' };
    }, (item, result) => {
      if (result.state !== 'loading') { processed++; setProgress(null); }
      if (result.state === 'error' && !firstFailure) {
        firstFailure = (item.title || item.app_id) + ' — ' + result.message;
        notifyImport('DLC', firstFailure);
      }
      setResults(previous => ({ ...previous, [dlcKey(item)]: { ...previous[dlcKey(item)], ...result } }));
    }, () => version === generation.current);
    if (version === generation.current && report.failed > 1) notifyImport('DLC', `${report.failed} مورد ناموفق بود. ${firstFailure}`);
    return report;
  }
  async function load(version = generation.current) {
    if (running.current) return;
    running.current = true; setBusy(true); setError(''); setResults({}); setCoverRepairs({});
    try {
      request.current = discover(input);
      const response = await request.current.unwrap();
      if (version !== generation.current) return;
      const retained = xboxProductId && response.data.parents?.some(row => row.provider === 'xbox' && row.app_id === xboxProductId)
        ? persisted.filter(row => row.provider !== 'xbox') : persisted;
      const merged = [...new Map([...retained, ...response.data.items].map(item => [dlcKey(item), item])).values()];
      setList({ ...response.data, items: merged });
      const failures = response.data.errors || [];
      if (failures.length) notifyImport('دریافت فهرست DLC', providerName(failures[0].provider) + ' — ' + failures[0].message);
      const completed = new Set(persisted.filter(item => item.complete).map(dlcKey));
      const pending = merged.filter(item => !completed.has(dlcKey(item)));
      const saved = merged.filter(item => completed.has(dlcKey(item)));
      await batch([...pending, ...saved], gameId || null, version);
    } catch (error) {
      if (version === generation.current) { setError(message(error)); notifyImport('DLC', message(error)); }
    }
    finally { if (version === generation.current) { running.current = false; setBusy(false); } }
  }
  useEffect(() => {
    const version = ++generation.current;
    request.current?.abort(); running.current = false;
    setProgress(null); setList(null); setResults({}); setCoverChecks({}); setCoverRepairs({}); setError(''); setBusy(sourceKey !== '[]');
    const sourceChanged = previousSource.current !== sourceKey;
    if (sourceChanged) setSelectedProvider(xboxProductId ? 'xbox' : null);
    previousSource.current = sourceKey;
    if (!autoFetch && !sourceChanged) {
      setList({ items: storedItems, errors: [] });
      setResults(Object.fromEntries(storedItems.map(item => [dlcKey(item), { ...item, state: item.complete ? 'done' : 'error' }])));
      setBusy(false); return;
    }
    const timer = sourceKey === '[]' ? null : setTimeout(() => load(version), 1000);
    return () => { clearTimeout(timer); ++generation.current; request.current?.abort(); };
  }, [sourceKey, gameId, autoFetch]);

  async function run(items, targetId) {
    if (running.current) return { saved: 0, failed: items.length };
    const version = generation.current;
    running.current = true; setBusy(true); setError('');
    try { return await batch(items, targetId, version); }
    finally { if (version === generation.current) { running.current = false; setBusy(false); } }
  }
  useImperativeHandle(ref, () => ({
    async save(id) {
      const pending = (list?.items || []).filter(item => displayResults[dlcKey(item)]?.state !== 'done');
      const report = await run(pending, id);
      return { ...report, failed: report.failed + (list?.errors?.length || 0) + (error ? 1 : 0) };
    },
  }));
  const items = list?.items ?? persisted;
  const repairingCover = Object.values(coverRepairs).some(repair => repair.pending);
  async function refreshCover(item) {
    const key = dlcKey(item);
    if (!gameId || busy || disabled || repairingCover) return;
    const version = generation.current;
    setCoverRepairs(previous => ({ ...previous, [key]: { ...previous[key], pending: true, error: '' } }));
    try {
      const { data } = await importDlc({
        ...input, id: gameId, provider: item.provider, app_id: item.app_id,
        parent_app_id: item.parent_app_id || displayResults[key]?.content?.source_data?.parent_app_id,
        refresh_cover: true,
      }).unwrap();
      if (version === generation.current && !data.complete) notifyImport('DLC', item.title + ' — ' + missingSteps(data, 'dlc'));
      if (version === generation.current) setCoverRepairs(previous => ({
        ...previous, [key]: { result: { ...data, state: data.complete ? 'done' : 'error' } },
      }));
    } catch (error) {
      if (version === generation.current) notifyImport('کاور DLC', item.title + ' — ' + message(error));
      if (version === generation.current) setCoverRepairs(previous => ({
        ...previous, [key]: { ...previous[key], pending: false, error: message(error) },
      }));
    }
  }
  const coverEntries = items.map(item => {
    const key = dlcKey(item);
    return { key, url: dlcCover(item, displayResults[key]) };
  }).filter(entry => entry.url);
  const pendingCovers = coverEntries.flatMap(({ key, url }) => {
    const check = coverChecks[key];
    return check?.url === url && check.state === 'loading' ? [{ key, ...check }] : [];
  });
  useEffect(() => {
    const pending = Object.entries(coverChecks).filter(([, check]) => check.state === 'loading');
    if (!pending.length) return;
    const deadline = Math.min(...pending.map(([, check]) => check.deadline));
    const timer = setTimeout(() => {
      setCoverChecks(previous => {
        const next = { ...previous };
        for (const [key, check] of pending) {
          if (previous[key] === check && check.deadline <= Date.now()) next[key] = { ...check, state: 'error' };
        }
        return next;
      });
    }, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [coverChecks]);
  function reloadAllCovers() {
    const incomplete = items.filter(item => displayResults[dlcKey(item)]?.state === 'error');
    if (incomplete.length) notifyImport('کاور DLC', 'این دکمه فقط کاورها را بررسی می‌کند. برای ثبت از «تلاش دوباره فقط برای موارد ناقص» استفاده کنید.');
    const attempt = String(Date.now());
    const checks = coverEntries.map(({ key, url }) => {
      try {
        const retryUrl = new URL(url, window.location.href);
        retryUrl.searchParams.set('_cover_retry', attempt);
        return [key, { url, retryUrl: retryUrl.href, state: 'loading', deadline: Number(attempt) + 20000 }];
      } catch {
        return [key, { url, state: 'error' }];
      }
    });
    setCoverChecks(Object.fromEntries(checks));
  }
  function recordCoverCheck(key, url, src, state) {
    if (state === 'error' && coverChecks[key]?.retryUrl === src && coverChecks[key].state === 'loading') {
      const item = items.find(row => dlcKey(row) === key);
      notifyImport('کاور DLC', (item?.title || key) + ' — مرورگر نتوانست تصویر کاور را از آدرس ذخیره‌شده بارگیری کند.');
    }
    setCoverChecks(previous => {
      const check = previous[key]?.url === url ? previous[key] : undefined;
      if (src !== (check?.retryUrl || url) || check?.state === state) return previous;
      return { ...previous, [key]: { ...check, url, state } };
    });
  }
  const ready = items.filter(item => ['ready', 'done'].includes(displayResults[dlcKey(item)]?.state)).length;
  const done = items.filter(item => displayResults[dlcKey(item)]?.state === 'done').length;
  const providers = ['playstation', 'xbox', ...(items.some(item => item.provider === 'steam' || !item.provider) ? ['steam'] : [])];
  const selectedProvider = providers.includes(chosenProvider) ? chosenProvider :
    providers.find(provider => items.some(item => (item.provider || 'steam') === provider)) || providers[0];
  const visibleItems = items.filter(item => (item.provider || 'steam') === selectedProvider);
  const visibleDone = visibleItems.filter(item => displayResults[dlcKey(item)]?.state === 'done').length;
  useEffect(() => { if (list) onPreviewChange?.(items.map(item => ({ ...item, ...results[dlcKey(item)] }))); }, [list, results, onPreviewChange]);
  return <section className="min-w-0 space-y-4 border-t border-slate-200 pt-5 dark:border-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-semibold">DLC</h2>
      {sourceKey !== '[]' && <SendButton type="button" label="به‌روزرسانی" icon={FiRefreshCw} disabled={busy || disabled || repairingCover} onClick={() => load()} />}
    </div>
    {psxhubTitle && <p className="text-sm text-slate-500">عنوان PSXHub <bdi>{psxhubTitle}</bdi></p>}
    {pendingCovers.map(({ key, url, retryUrl }) => <img key={key} hidden alt="" src={retryUrl} onLoad={event => recordCoverCheck(key, url, retryUrl, event.currentTarget.naturalWidth > 0 ? 'loaded' : 'error')} onError={() => recordCoverCheck(key, url, retryUrl, 'error')} />)}
    {busy && <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span role="status">{progress ? <>
        پردازش مورد <bdi>{(progress.processed + 1).toLocaleString('fa-IR')} از {progress.total.toLocaleString('fa-IR')}</bdi>
        {' · '}{providerName(progress.item.provider)} — <bdi>{progress.item.title || progress.item.app_id}</bdi>
      </> : 'در حال دریافت فهرست DLC…'}</span>
      {progress && <button type="button" className="text-blue-600" onClick={() => request.current?.abort()}>رد کردن این مورد</button>}
    </div>}
    <div role="tablist" aria-label="فروشگاه DLC" dir="ltr" className="mx-auto flex w-full max-w-3xl justify-center gap-2 sm:gap-3">
      {providers.map((provider, index) => {
        const Icon = providerIcons[provider] || FaSteam;
        const selected = selectedProvider === provider;
        return <button key={provider} id={`${tabId}-${provider}`} type="button" role="tab" aria-selected={selected} aria-controls={`${tabId}-panel`} tabIndex={selected ? 0 : -1} onClick={() => setSelectedProvider(provider)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? providers.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + providers.length) % providers.length;
          setSelectedProvider(providers[next]);
          event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
        }} className={`inline-flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-t-md border border-green-300 px-2 py-3 text-sm text-green-500 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 dark:border-blue-600 dark:text-blue-500 dark:hover:bg-gray-900 dark:focus-visible:ring-blue-500 sm:px-4 ${selected ? 'border-b-4 border-b-green-500 bg-green-50 font-semibold dark:border-b-blue-500 dark:bg-gray-900' : ''}`}>
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          <span>{providerName(provider)}</span>
          <span className="rounded bg-green-100 px-1.5 tabular-nums text-green-700 dark:bg-blue-950 dark:text-blue-300">{new Intl.NumberFormat('fa-IR').format(items.filter(item => (item.provider || 'steam') === provider).length)}</span>
        </button>;
      })}
    </div>
    <div id={`${tabId}-panel`} role="tabpanel" tabIndex={0} className="min-w-0 border-t border-slate-200 pt-3 dark:border-slate-700" aria-labelledby={`${tabId}-${selectedProvider}`}>
      {coverEntries.length > 0 && <div dir="rtl" className="mb-3 flex justify-start">
        <SendButton type="button" label={pendingCovers.length ? 'در حال بارگیری کاورها…' : 'بارگیری دوبارهٔ همهٔ کاورها'} icon={FiRefreshCw} disabled={busy || disabled || repairingCover || pendingCovers.length > 0} onClick={reloadAllCovers} />
      </div>}
      {visibleItems.length > 0 && <p role="status" className="mb-3 text-right text-sm text-green-700">
        {gameId ? `${visibleDone.toLocaleString('fa-IR')} از ${visibleItems.length.toLocaleString('fa-IR')} افزونه ثبت شد` : `${visibleItems.length.toLocaleString('fa-IR')} افزونه پیدا شد`}
      </p>}
      <DlcCards items={visibleItems} results={displayResults} coverChecks={coverChecks} onCoverCheck={recordCoverCheck} coverRepairs={coverRepairs} onRefreshCover={gameId ? refreshCover : undefined} refreshDisabled={busy || disabled || repairingCover || pendingCovers.length > 0} />
      {!visibleItems.length && busy && <GameSectionSkeleton label="DLC: هنوز اطلاعاتی نمایش داده نشده است" />}
      {!visibleItems.length && !busy && sourceKey !== '[]' && <p className="py-2 text-center text-sm text-slate-400">DLCای یافت نشد.</p>}
    </div>
    {list && <>
        {items.some(item => displayResults[dlcKey(item)]?.state === 'error') && <button type="button" disabled={busy || disabled} onClick={() => run(items.filter(item => displayResults[dlcKey(item)]?.state === 'error'), gameId)} className="text-sm text-blue-600">تلاش دوباره فقط برای موارد ناقص</button>}
        {gameId && ready > done && <button type="button" disabled={busy || disabled} onClick={() => run(items.filter(item => results[dlcKey(item)]?.state === 'ready'), gameId)} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">اتصال محتواها به بازی ذخیره‌شده</button>}
        {list.errors.length > 0 && <details className="text-xs text-red-600"><summary className="cursor-pointer">خطاهای دریافت ({list.errors.length})</summary>{list.errors.map(row => <p key={`${row.provider}:${row.app_id}`} className="mt-2">{providerName(row.provider)}: {row.message}</p>)}</details>}
    </>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </section>;
});
