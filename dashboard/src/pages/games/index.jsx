import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import ControlPanel from '../ControlPanel';
import useCatalogListState from '../../hooks/useCatalogListState';
import PlatformInput from '../platforms/components/PlatformInput';
import AddButton from '../../components/shared/button/AddButton';
import Pagination from '../../components/shared/pagination/Pagination';
import SkeletonItem from '../../components/shared/skeleton/SkeletonItem';
import DeleteModal from '../../components/shared/modal/DeleteModal';
import Edit from '../../components/icons/Edit';
import { useGetGamesQuery, useDeleteGameMutation, useGetGameCapabilityOptionsQuery, useGetGamePlatformOptionsQuery, useUpdateGamePublicationStatusMutation } from '../../services/games/gameApi';
import { gameStatusFields, statuses } from './definitions';
import StoryAssistant from './StoryAssistant';

const publicationStatuses = [
  { value: 'published', label: 'فعال' },
  { value: 'archived', label: 'غیرفعال' },
  { value: 'draft', label: 'پیش‌نویس' },
];

function PublicationStatusMenu({ menu, game, close, change }) {
  const menuRef = useRef(null);
  const status = game.publication_status || 'published';

  useLayoutEffect(() => {
    const element = menuRef.current;
    element.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - element.offsetWidth - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - element.offsetHeight - 8))}px`;
    element.querySelector('[aria-pressed="true"]')?.focus();
  }, [menu]);

  return createPortal(
    <div ref={menuRef} dir="rtl" role="group" aria-label={'وضعیت انتشار ' + game.title}
      className="fixed z-50 w-36 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-white"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={event => { if (event.key === 'Escape') close(true); }}>
      {publicationStatuses.map(item => <button key={item.value} type="button" aria-pressed={status === item.value}
        className="block w-full rounded-lg px-3 py-2 text-right hover:bg-slate-100 aria-pressed:font-semibold dark:hover:bg-slate-700"
        onClick={() => change(item.value)}>{item.label}</button>)}
    </div>,
    document.body,
  );
}

function platformNames(game, options) {
  const selected = (game.platform_ids || []).map(item => typeof item === 'object' ? item : options.find(platform => platform._id === item)).filter(Boolean);
  const rows = selected.length ? selected : (game.platforms || []);
  const consoles = rows.map(item => {
    const name = typeof item === 'string' ? item : item.name || item.name_en || item.title || item.value || item.code;
    const key = (typeof item === 'string' ? item : [item.name, item.name_en, item.code, item.value].filter(Boolean).join(' ')).normalize('NFKC').toLowerCase().replace(/[\s_\-\u200c|]/g, '');
    if (/gamepass|cloud|xcloud|geforcenow|stadia|\u06af\u06cc\u0645\u067e\u0633|\u06a9\u0644\u0648\u062f|\u0627\u0628\u0631\u06cc/.test(key)) return null;
    const rank = /playstation|ps[1-5]|psp|psvita|\u067e\u0644\u06cc\u0627\u0633\u062a\u06cc\u0634\u0646/.test(key) ? 0
      : /xbox|\u0627\u06cc\u06a9\u0633\u0628\u0627\u06a9\u0633/.test(key) ? 1
      : /nintendo|switch|wii|gamecube|\u0646\u06cc\u0646\u062a\u0646\u062f\u0648|\u0633\u0648\u06cc\u06cc\u0686/.test(key) ? 2 : -1;
    return name && rank >= 0 ? {name, rank} : null;
  }).filter(Boolean).sort((a, b) => a.rank - b.rank);
  return [...new Set(consoles.map(item => item.name))].join(' / ');
}
export default function GameList() {
  const { data: platformOptions } = useGetGamePlatformOptionsQuery();
  const { page, setPage, search, setSearch, listQuery } = useCatalogListState();
  const [params, setParams] = useSearchParams();
  const { data: capabilityCatalog } = useGetGameCapabilityOptionsQuery();
  const capabilityOptions = [...gameStatusFields, ...(capabilityCatalog?.data || [])
    .filter(item => !['cross_save', 'achievements'].includes(item.key))];
  const capability = params.get('capability') || '';
  const status = statuses.some(item => item.value === params.get('status')) ? params.get('status') : '';
  const publicationStatus = publicationStatuses.find(item => item.value === params.get('publication_status'))?.value || '';
  const { currentData: result, isFetching, error, refetch } = useGetGamesQuery({
    page, limit: 10, search, status: status || undefined, capability: capability || undefined,
    publication_status: publicationStatus || undefined,
  }, { refetchOnMountOrArgChange: true });
  const [remove, { isLoading }] = useDeleteGameMutation();
  const [update, { isLoading: isUpdating }] = useUpdateGamePublicationStatusMutation();
  const [statusMenu, setStatusMenu] = useState(null);
  const menuGame = result?.data?.find(game => game._id === statusMenu?.id);
  const totalPages = Math.max(1, Math.ceil((result?.total || 0) / 10));
  useEffect(() => { if (result && page > totalPages) setPage(totalPages, { replace: true }); }, [result, page, totalPages]);

  function openStatusMenu(game, trigger, x, y) {
    if (!isUpdating && !isFetching) setStatusMenu({ id: game._id, trigger, x, y });
  }

  function closeStatusMenu(restoreFocus = false) {
    setStatusMenu(null);
    if (restoreFocus) statusMenu?.trigger.focus();
  }

  async function changePublicationStatus(value) {
    closeStatusMenu(true);
    if (value === (menuGame.publication_status || 'published') || isUpdating || isFetching) return;
    try {
      await update({ id: menuGame._id, publication_status: value }).unwrap();
      toast.success('وضعیت انتشار ذخیره شد.');
    } catch (error) {
      toast.error(error.data?.message || 'تغییر وضعیت انتشار ناموفق بود.');
    }
  }

  async function removeRecord(id) {
    try {
      const response = await remove({ id }).unwrap();
      if (response.acknowledgement === false) throw response;
      toast.success(response.description || 'بازی حذف شد.');
    } catch (error) { toast.error(error.data?.description || error.data?.message || 'حذف بازی ناموفق بود.'); }
  }
  return <ControlPanel>
    <StoryAssistant />
    <div className="flex flex-wrap items-center gap-3">
      <PlatformInput aria-label="جست‌وجوی بازی" placeholder="جست‌وجوی عنوان بازی…" value={search} onChange={event => setSearch(event.target.value)} />
      <select aria-label="وضعیت عرضهٔ بازی" className="rounded-xl border-slate-200 dark:bg-slate-800" value={status} onChange={event => { const next = new URLSearchParams(params); next.set('page', '1'); event.target.value ? next.set('status', event.target.value) : next.delete('status'); setParams(next); }}>
        <option value="">همه وضعیت‌های عرضه</option>{statuses.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <select aria-label="فیلتر وضعیت انتشار در سایت" className="rounded-xl border-slate-200 dark:bg-slate-800" value={publicationStatus} onChange={event => {
        const next = new URLSearchParams(params);
        next.set('page', '1');
        if (event.target.value) next.set('publication_status', event.target.value);
        else next.delete('publication_status');
        setParams(next);
      }}>
        <option value="">همه وضعیت‌های انتشار</option>
        {publicationStatuses.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <select aria-label="قابلیت بازی" className="rounded-xl border-slate-200 dark:bg-slate-800" value={capability} onChange={event => {
        const next = new URLSearchParams(params);
        next.set('page', '1');
        if (event.target.value) next.set('capability', event.target.value);
        else next.delete('capability');
        setParams(next);
      }}>
        <option value="">همهٔ قابلیت‌ها</option>
        {capabilityOptions.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      <AddButton link={'/games/add' + listQuery} />
    </div>
    {error ? <div role="alert" className="mt-6 text-red-500">دریافت بازی‌ها ناموفق بود. <button type="button" onClick={refetch}>تلاش دوباره</button></div> : isFetching && !result ? <SkeletonItem repeat={5} /> : !result?.data?.length ? <p className="py-12 text-center text-slate-500">بازی‌ای پیدا نشد.</p> : <div className="mt-6 overflow-x-auto"><div className="min-w-[850px] space-y-2">{result.data.map(game => {
      const currentStatus = game.publication_status || 'published';
      const isActive = currentStatus === 'published';
      const statusLabel = publicationStatuses.find(item => item.value === currentStatus)?.label;
      return <article key={game._id} className="flex flex-nowrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800"
        onContextMenu={event => {
          event.preventDefault();
          openStatusMenu(game, event.currentTarget.firstElementChild, event.clientX, event.clientY);
        }}>
      <button type="button" title={statusLabel} aria-label={`وضعیت انتشار ${game.title}، ${statusLabel}`}
        aria-expanded={statusMenu?.id === game._id} aria-disabled={isUpdating || isFetching}
        className="relative flex h-3 w-3 shrink-0 rounded-full"
        onClick={event => {
          const bounds = event.currentTarget.getBoundingClientRect();
          openStatusMenu(game, event.currentTarget, bounds.left, bounds.bottom + 4);
        }}>
        {isActive && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-green-400 motion-safe:animate-ping" />}
        <span aria-hidden="true" className={`relative h-full w-full rounded-full ${isActive ? 'bg-green-500' : 'bg-yellow-400'}`} />
      </button>
      {(game.image || game.cover_media_id?.url) ? <img src={game.image || game.cover_media_id.url} alt={game.title} loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-700" />}
        <h2 dir="auto" title={game.title} className="w-64 min-w-0 shrink-0 truncate text-right text-sm font-normal">{game.title}</h2>
        <span dir="auto" className="min-w-0 flex-1 truncate text-right text-sm font-normal text-slate-500" title={game.developer_ids?.map(company => company.name || company.name_en || company.name_fa).filter(Boolean).join(' / ')}>{game.developer_ids?.map(company => company.name || company.name_en || company.name_fa).filter(Boolean).join(' / ') || game.developer || '\u2014'}</span>
      <time dateTime={game.release_date || undefined} className="shrink-0 whitespace-nowrap text-sm font-normal text-slate-500">{game.release_date && !Number.isNaN(Date.parse(game.release_date)) ? new Date(game.release_date).toLocaleDateString('fa-IR') : '\u2014'}</time>
      <p dir="auto" className="min-w-0 flex-1 truncate text-right text-sm font-normal text-slate-500" title={platformNames(game, platformOptions?.data || [])}>{platformNames(game, platformOptions?.data || []) || '\u2014'}</p>
      <Link className="edit-button" aria-label={'ویرایش ' + game.title} to={'/games/update/' + game._id + listQuery}><Edit className="h-5 w-5" /></Link>
      <DeleteModal message={`آیا از حذف بازی «${game.title}» اطمینان دارید؟`} isLoading={isLoading} onDelete={() => removeRecord(game._id)} />
    </article>;
    })}</div></div>}
    {menuGame && <PublicationStatusMenu menu={statusMenu} game={menuGame} close={closeStatusMenu} change={changePublicationStatus} />}
    <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
  </ControlPanel>;
}
