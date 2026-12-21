import { useEffect, useRef, useState } from 'react';
import { nabApi } from '../../services/nab';
import { wikiMissionDraft, useStoryDetailsMutation } from './GameMissions';
import { fillStoryRow, missingStoryRows, reviewStoryRows, searchAliases, storyDescription, storyFormRows, storyMatch } from './storySearch';
import { apiUrl } from '../../utils/apiUrl';
import GameStoryImage from './GameStoryImage';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    storyTargets: builder.mutation({ query: () => '/games/story-assistant' }),
    storyWiki: builder.mutation({ query: request => request }),
    storyGenerate: builder.mutation({ query: body => ({
      url: '/games/story-assistant/generate', method: 'POST', body, timeout: 110000,
    }) }),
    storySuggestions: builder.mutation({ query: body => ({
      url: '/games/story-assistant', method: 'POST', body, timeout: 120000,
    }) }),
    applyStory: builder.mutation({
      query: ({ id, ...body }) => ({ url: '/games/story-assistant/' + id, method: 'PATCH', body }),
      invalidatesTags: [{ type: 'Game', id: 'games' }],
    }),
  }),
});
const sections = { missions: 'مراحل', protagonists: 'شخصیت‌ها' };
const button = 'rounded-lg border px-3 py-2 text-sm disabled:opacity-50';
function SearchProgress({ progress }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = since => Math.max(0, Math.floor((now - since) / 1000));
  const wait = seconds(progress.since);
  return <div className="space-y-2 rounded-lg border border-violet-200 bg-white p-3 text-sm dark:bg-slate-800">
    <div className="flex flex-wrap gap-3 tabular-nums">
      <span>زمان کل {seconds(progress.start)} ثانیه</span>
      <span>انتظار برای پاسخ فعلی {wait} ثانیه</span>
      <span>پاسخ‌های دریافت‌شده {progress.responses}</span>
      {progress.errors > 0 && <span className="text-amber-700">درخواست ناموفق {progress.errors}</span>}
    </div>
    {progress.total > 0 && <>
      <progress className="h-2 w-full accent-violet-600" aria-label="پیشرفت این بخش" value={progress.done} max={progress.total} />
      <p>{progress.done} از {progress.total} مورد بررسی شد • {progress.photos} تصویر • {progress.translated} توضیح فارسی</p>
      <p className="break-words" dir="auto">{progress.names}</p>
    </>}
    {wait >= 30 && <p className="text-amber-700 dark:text-amber-300">هنوز پاسخی به این درخواست نرسیده است. مهلت انتظار {progress.limit} ثانیه است.</p>}
  </div>;
}
function previewUrl(url) {
  return /^https:\/\/(?:static\.wikia\.nocookie\.net|www\.thesmackdownhotel\.com)\//.test(url || '')
    ? apiUrl('/games/missions/source/image?url=' + encodeURIComponent(url)) : url;
}

export default function StoryAssistant({ game, onImport, disabled }) {
  const [targets] = api.useStoryTargetsMutation();
  const [suggest] = api.useStorySuggestionsMutation();
  const [details] = useStoryDetailsMutation();
  const [generate] = api.useStoryGenerateMutation();
  const [useModel, setUseModel] = useState(Boolean(game));
  const [autoFill, setAutoFill] = useState(true);
  const [wiki] = api.useStoryWikiMutation();
  const [apply] = api.useApplyStoryMutation();
  const [drafts, setDrafts] = useState([]);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const run = useRef(null);
  const fast = useRef(false);
  const pendingModel = useRef(null);
  const [progress, setProgress] = useState({});
  const latest = useRef();
  latest.current = { disabled, onImport };
  useEffect(() => () => { run.current?.abort(); }, []);

  async function search() {
    const controller = new AbortController();
    run.current = controller;
    const { signal } = controller;
    fast.current = !useModel;
    const start = Date.now();
    setProgress({ start, since: start, responses: 0, errors: 0, fast: fast.current });
    async function read(request, limit = 45, model = false) {
      signal.throwIfAborted();
      const since = Date.now();
      setProgress(p => ({ ...p, since, limit }));
      const cancel = () => request.abort();
      const timer = setTimeout(cancel, limit * 1000);
      if (model) pendingModel.current = cancel;
      signal.addEventListener('abort', cancel, { once: true });
      try {
        const result = await request.unwrap();
        setProgress(p => ({ ...p, responses: p.responses + 1 }));
        return result;
      } catch (error) {
        if (!signal.aborted && !(model && fast.current)) setProgress(p => ({ ...p, errors: p.errors + 1 }));
        throw error;
      } finally {
        clearTimeout(timer);
        pendingModel.current = null;
        signal.removeEventListener('abort', cancel);
      }
    }
    setRunning(true);
    setStatus('در حال جست‌وجوی منابع…');
    let found = 0;
    try {
      const games = game ? [game] : (await read(targets())).data;
      const tasks = games.flatMap(item => Object.keys(sections)
        .filter(key => game || !item[key]).map(section => ({ item, section })));
      setDrafts([]);
      for (const [index, { item, section }] of tasks.entries()) {
        signal.throwIfAborted();
        const title = item.title?.trim();
        if (!title) continue;
        const label = `${index + 1} از ${tasks.length} • ${title} • ${sections[section]}`;
        setStatus(label + ' • جست‌وجوی ویکی');
        setProgress(p => ({ ...p, total: 0 }));
        let draft, failed = false, modelError = false;
        if (section === 'missions') {
          try { draft = await wikiMissionDraft(title, request => read(wiki(request))); }
          catch { failed = true; }
        }
        signal.throwIfAborted();
        if (!draft) {
          setStatus(label + ' • جست‌وجوی فهرست در منابع اینترنتی');
          const aliases = searchAliases(title, item.alternate_titles || []);
          const description = section === 'protagonists' && typeof item.description === 'string'
            ? item.description.slice(0, 6000) : undefined;
          try { draft = (await read(suggest({ title, section, aliases, description }), 120)).data; }
          catch { failed = true; }
        }
        signal.throwIfAborted();
        if (!draft?.rows?.length && !fast.current && !game?.[section]?.length) {
          setStatus(`در حال پیشنهاد ${sections[section]} با مدل محلی Qwen3…`);
          const description = typeof item.description === 'string' ? item.description.slice(0, 1700) : '';
          try { draft = (await read(generate({ title, section, description }), 110, true)).data; }
          catch { modelError = !fast.current; }
        }
        signal.throwIfAborted();
        if (draft || game?.[section]?.length) {
          const current = game?.[section] || [];
          let proposed = draft?.rows || [];
          if (!fast.current && proposed.length && !draft.generated) {
            try {
              let reviewedCount = 0;
              const reviewed = await reviewStoryRows(section, proposed, async candidates => {
                signal.throwIfAborted();
                setStatus(label + ' • بررسی فهرست با Qwen3 • ' + reviewedCount + ' از ' + proposed.length + ' بررسی شد');
                const result = await read(generate({ title, section, candidates }), 110, true);
                reviewedCount += candidates.length;
                return result;
              });
              if (reviewed.length) proposed = reviewed;
              else draft = { ...draft, needsReview: true };
            } catch { modelError = !fast.current; }
            signal.throwIfAborted();
          }
          const candidates = [...proposed];
          for (const row of current) {
            if (!storyMatch(section, proposed, row) && (!row.imageUrl || !storyDescription(section, row))) candidates.push(row);
          }
          const prepared = candidates.map(row => {
            const existing = storyMatch(section, current, row);
            return existing ? fillStoryRow(section, row, existing) : row;
          });
          const patches = new Map();
          const missing = prepared.filter(row => !row.imageUrl || !storyDescription(section, row));
          let done = 0, photos = 0, translated = 0;
          for (let offset = 0; offset < missing.length; offset += 4) {
            signal.throwIfAborted();
            const batch = missing.slice(offset, offset + 4);
            const names = batch.map(row => row.title || row.name).join(' • ');
            setProgress(p => ({ ...p, total: missing.length, done, photos, translated, names }));
            const loadBatch = model => {
              setStatus(label + (model ? ' • عکس و متن فارسی با منابع و Qwen3' : ' • عکس و ترجمه از منابع اینترنتی'));
              return read(details({ title: draft?.matchedTitle || title, section, rows: batch, generate: model,
                provider: draft?.missionSource?.provider || game?.missionSource?.provider, wikiGame: draft?.wikiGame }),
                model ? 155 : 55, model);
            };
            const model = !fast.current && !modelError;
            try {
              const { data, generatorError } = await loadBatch(model).catch(error => {
                if (!model || signal.aborted || !fast.current) throw error;
                return loadBatch(false);
              });
              if (generatorError) modelError = true;
              batch.forEach((row, i) => {
                patches.set(row, data[i]);
                if (data[i]?.imageUrl || row.imageUrl) photos++;
                if (storyDescription(section, { ...row, ...data[i] })) translated++;
              });
              done += batch.length;
            } catch { failed = true; }
          }
          signal.throwIfAborted();
          const rows = prepared.map(row => ({ ...row, ...patches.get(row) }));
          const updates = rows.filter(row => {
            const old = storyMatch(section, current, row);
            return old && ((!old.imageUrl && row.imageUrl) || (!storyDescription(section, old) && storyDescription(section, row)));
          });
          const ready = [...updates, ...missingStoryRows(section, current, rows)];
          draft = { ...draft, rows: ready.length ? ready : undefined, partial: failed };
        }
        if (draft?.rows) found++;
        const result = { id: item._id, title, section, ...draft, modelError,
          error: draft ? draft.rows ? '' : 'مورد تازه‌ای پیدا نشد' : failed ? 'دریافت ناموفق' : 'فهرستی پیدا نشد' };
        if (game && autoFill && useModel && result.rows?.length && !result.generated &&
            !result.needsReview && !result.rows.some(row => row.unverified) && !modelError && !latest.current.disabled) {
          latest.current.onImport(section, storyFormRows(result.rows), result.missionSource);
          result.saved = true;
        }
        setDrafts(previous => [...previous, result]);
      }
      setStatus(tasks.length ? `از ${tasks.length} بخش، ${found} فهرست برای بررسی آماده است.` : 'بخش خالی پیدا نشد.');
    } catch {
      setStatus(signal.aborted ? 'جست‌وجو متوقف شد.' : 'دریافت فهرست بازی‌ها انجام نشد.');
    } finally { setRunning(false); }
  }

  async function save(list) {
    setSaving(true);
    for (const draft of list) {
      const { id, title, section, rows, missionSource } = draft;
      let patch;
      try {
        if (game) onImport(section, storyFormRows(rows), missionSource);
        else await apply({ id, title, section, rows, missionSource }).unwrap();
        patch = { saved: true, error: '' };
      } catch (error) {
        patch = { error: error.data?.message || 'ثبت انجام نشد.' };
      }
      setDrafts(previous => previous.map(row => row === draft ? { ...row, ...patch } : row));
    }
    setSaving(false);
  }

  const selected = drafts.filter(d => d.checked && !d.saved);
  return <section dir="rtl" className="my-3 space-y-3 rounded-xl border border-violet-200 bg-violet-50 p-4 dark:bg-slate-900">
    <h2 className="font-bold">دستیار هوش مصنوعی رایگان مراحل و شخصیت‌ها</h2>
    <p className="text-sm">{game ? 'دستیار مراحل و شخصیت‌ها را همراه با تصویر و توضیح فارسی جست‌وجو می‌کند و موارد ناقص را تکمیل می‌کند.' : 'بخش‌های خالی همهٔ بازی‌ها بررسی می‌شوند.'}
      {' '}فهرست‌ها ممکن است ناقص باشند. قبل از ثبت، نام‌ها و ترتیب مراحل را بررسی کنید.
      {!game && ' تا پایان جست‌وجو این صفحه را باز نگه دارید.'}</p>
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={useModel} disabled={running || saving} onChange={event => setUseModel(event.target.checked)} />
      بررسی مراحل و شخصیت‌ها، انتخاب تصویر و تکمیل توضیحات با Qwen3 محلی
    </label>
    {game && useModel && <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={autoFill} disabled={running || saving} onChange={event => setAutoFill(event.target.checked)} />
      درج خودکار نتایج دارای منبع در فرم (پیشنهادهای بدون منبع نیاز به تأیید دارند)
    </label>}
    <div className="flex flex-wrap items-center gap-2">
      {running ? <button type="button" className={button} onClick={() => run.current?.abort()}>توقف جست‌وجو</button>
        : <button type="button" className={button + ' bg-violet-700 text-white'}
          disabled={disabled || saving || (game && !game.title?.trim())} onClick={search}>
          {game ? 'پیدا کردن مراحل و شخصیت‌ها با هوش مصنوعی' : 'بررسی همهٔ بازی‌ها'}
        </button>}
      {!game && selected.length > 0 && <button type="button" disabled={saving || running} className={button}
        onClick={() => save(selected)}>ثبت موارد انتخاب‌شده ({selected.length})</button>}
      {running && !progress.fast && <button type="button" className={button} onClick={() => {
        fast.current = true;
        setProgress(p => ({ ...p, fast: true }));
        pendingModel.current?.();
      }}>ادامهٔ سریع بدون Qwen3</button>}
      <span role="status" className="text-sm">{saving ? 'در حال ثبت…' : status}</span>
    </div>
    {running && <SearchProgress progress={progress} />}
    {drafts.length > 0 && <div className="max-h-96 space-y-2 overflow-auto text-sm">
      {drafts.map((draft, index) => <div key={index} className="rounded-lg border bg-white p-2 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {!game && draft.rows && !draft.saved && <input type="checkbox" disabled={saving}
            aria-label={sections[draft.section] + ' ' + draft.title} checked={Boolean(draft.checked)}
            onChange={() => setDrafts(prev => prev.map(row => row === draft ? { ...row, checked: !row.checked } : row))} />}
          <bdi>{draft.matchedTitle || draft.title}</bdi> • {sections[draft.section]}
          {draft.modelError && <span className="text-amber-700">مدل محلی پاسخ نداد. جست‌وجوی منابع انجام شد.</span>}
          {draft.generated && <strong className="text-amber-700">فهرست پیشنهادی مدل، بدون تأیید منبع</strong>}
          {draft.needsReview && <span>مدل هیچ موردی را تأیید نکرد. فهرست منبع را بررسی کنید.</span>}
          {draft.error && <span>{draft.error}</span>}
          {draft.saved ? <span>{game ? 'به فرم اضافه شد' : 'ثبت شد'}</span> : draft.rows &&
            <button type="button" className={button} disabled={disabled || saving}
              onClick={() => save([draft])}>{game ? 'افزودن به فرم' : 'ثبت این فهرست'}</button>}
        </div>
        {draft.rows && <details className="mt-1">
          <summary className="cursor-pointer">بررسی {draft.rows.length} مورد • {draft.rows.filter(row => row.imageUrl).length} تصویر • {draft.rows.filter(row => storyDescription(draft.section, row)).length} توضیح فارسی</summary>
          {draft.partial && <p>دریافت بعضی منابع کامل نشد.</p>}
          {draft.source && <bdi className="me-2">{draft.source}</bdi>}
          {draft.url && <a href={draft.url} className="underline" target="_blank" rel="noreferrer">مشاهدهٔ منبع</a>}
          <ol className="list-inside list-decimal">{draft.rows.map((row, i) =>
            <li key={row.id || row.sourcePage || i} className="border-t py-2"><bdi>{row.title || row.name}</bdi>
              {row.generated && <span className="ms-2 text-xs text-violet-700">{row.unverified ? 'متن مدل بدون منبع' : 'نگارش با Qwen3'}</span>}
              {row.imageUrl && <div className="mt-1 w-32"><GameStoryImage src={previewUrl(row.imageUrl)} /></div>}
              <p dir="auto" className="text-xs leading-6">{storyDescription(draft.section, row) || row.description}</p>
              {!draft.saved && draft.rows.length > 1 && <button type="button" disabled={saving}
                className="ms-3 p-1 text-xs text-red-600" onClick={() => setDrafts(previous => previous.map(item =>
                  item === draft ? { ...item, rows: item.rows.filter(entry => entry !== row)
                    .map((entry, pos) => item.section === 'missions' ? { ...entry, order: pos + 1 } : entry) } : item))}>
                حذف از پیشنهادها
              </button>}
            </li>)}</ol>
        </details>}
      </div>)}
    </div>}
  </section>;
}
