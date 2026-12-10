import { useRef, useState } from 'react';
import { nabApi } from '../../services/nab';
import { useTranslateTextMutation } from '../../services/translation/translationApi';
import { apiUrl } from '../../utils/apiUrl';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    readGameProtagonists: builder.mutation({
      query: title => ({ url: '/games/protagonists', params: { title } }),
    }),
    readCharacterImageChoices: builder.query({
      query: ({ id, title }) => ({ url: '/games/protagonists/' + id + '/images', params: { title } }),
    }),
    saveGameCharacters: builder.mutation({
      query: ({ id, protagonists }) => ({ url: '/games/' + id + '/autosave', method: 'PATCH', body: { protagonists } }),
      invalidatesTags: ['Game'],
    }),
  }),
});

const roleLabels = { protagonist: 'قهرمان', antagonist: 'شخصیت مقابل', supporting: 'شخصیت فرعی', character: 'شخصیت بازی' };
const photoSrc = url => url.startsWith('https://static.wikia.nocookie.net/')
  ? apiUrl('/games/missions/source/image?url=' + encodeURIComponent(url)) : url;

function CharacterRow({ character, title, disabled, onPick }) {
  const [open, setOpen] = useState(false);
  const { currentData, isFetching, isError, refetch } = api.useReadCharacterImageChoicesQuery({ id: character.id, title }, { skip: !open });
  const selected = character.imageSourceUrl || character.imageUrl;
  return <li className="w-[23rem] max-w-[85vw] shrink-0 space-y-3 rounded-xl border-r-4 border-blue-400 bg-blue-50 p-4 dark:bg-blue-950">
    <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg bg-white/70 text-sm text-slate-500 dark:bg-slate-900/60">
      {character.imageUrl ? <img src={photoSrc(character.imageUrl)} alt="" loading="lazy" className="h-full w-full object-contain" /> : 'تصویر موجود نیست'}
    </div>
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <bdi>{character.name}</bdi>
        <p className="text-xs text-slate-500">{roleLabels[character.role || 'protagonist']}</p>
      </div>
      <button type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(value => !value)}
        className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50">{open ? 'بستن عکس‌ها' : 'پیشنهاد عکس'}</button>
    </div>
    {(character.description_fa || character.description) && <p dir="auto" className="break-words text-sm leading-6">{character.description_fa || character.description}</p>}
    {open && <>
      {isFetching && <p role="status" className="text-sm">در حال دریافت عکس‌ها…</p>}
      {isError && <p role="status" className="text-sm">دریافت عکس‌ها انجام نشد. <button type="button" className="underline" onClick={refetch}>تلاش دوباره</button></p>}
      {currentData?.data?.length === 0 && <p role="status" className="text-sm">عکسی برای این شخصیت در منابع متصل پیدا نشد.</p>}
      {currentData?.data?.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {currentData.data.map(image => <button key={image.url} type="button" disabled={disabled} aria-pressed={selected === image.url}
          aria-label={image.title} title={image.title} onClick={() => onPick(image.url)}
          className="overflow-hidden rounded-lg border border-slate-300 text-xs aria-pressed:border-emerald-600 aria-pressed:ring-2 aria-pressed:ring-emerald-600">
          <img src={photoSrc(image.url)} alt="" loading="lazy" className="aspect-video w-full object-contain" />
          <span className="block p-1">{selected === image.url ? 'انتخاب شده · ' : ''}{image.source}</span>
        </button>)}
      </div>}
    </>}
  </li>;
}

export default function GameProtagonists({ gameId, title, alternateTitles, value, onImport, disabled }) {
  const [lookup] = api.useReadGameProtagonistsMutation();
  const [translate] = useTranslateTextMutation();
  const [saveCharacters, { isLoading: saving }] = api.useSaveGameCharactersMutation();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const latestValue = useRef(value);
  latestValue.current = value;
  const latestTitle = useRef(title);
  latestTitle.current = title;

  async function load() {
    const titles = [...new Set([title, ...(alternateTitles || [])]
      .filter(name => typeof name === 'string').map(name => name.trim()).filter(Boolean))].slice(0, 3);
    if (!titles.length) {
      setStatus('ابتدا عنوان بازی را وارد کنید.');
      return;
    }
    setLoading(true);
    setStatus('');
    let failed = false;
    try {
      for (const name of titles) {
        try {
          const { data } = await lookup(name).unwrap();
          if (latestTitle.current !== title) return;
          if (data.length) {
            const existing = new Map((latestValue.current || []).map(character => [character.id, character]));
            const imported = data.map(character => {
              const saved = existing.get(character.id);
              existing.delete(character.id);
              return { ...character,
                ...(saved?.imageUrl && { imageUrl: saved.imageUrl, imageSourceUrl: saved.imageSourceUrl }),
                ...(saved?.description === character.description && saved?.description_fa && { description_fa: saved.description_fa }),
              };
            });
            onImport([...imported, ...existing.values()]);
            setSourceTitle(name);
            setStatus('در حال ترجمهٔ توضیحات شخصیت‌ها…');
            for (let index = 0; index < imported.length; index += 5) {
              await Promise.all(imported.slice(index, index + 5).map(async (character, offset) => {
                if (!character.description || character.description_fa) return;
                const request = translate({ text: character.description, sourceLanguage: 'en', targetLanguage: 'fa' });
                const timeout = setTimeout(() => request.abort(), 10000);
                try {
                  const { translation } = await request.unwrap();
                  if (translation) imported[index + offset] = { ...character, description_fa: translation };
                } catch {
                  // Keep the original description available when translation fails.
                } finally {
                  clearTimeout(timeout);
                }
              }));
              if (latestTitle.current !== title) return;
              onImport([...imported, ...existing.values()]);
            }
            setStatus('شخصیت‌ها دریافت شدند و آمادهٔ ثبت هستند.');
            return;
          }
        } catch {
          failed = true;
        }
      }
      if (latestTitle.current === title) {
        setStatus(failed ? 'دریافت شخصیت‌ها از ویکی‌دیتا کامل نشد.' : 'در ویکی‌دیتا شخصیتی برای این عنوان ثبت نشده است.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    try {
      const { data } = await saveCharacters({ id: gameId, protagonists: value }).unwrap();
      onImport(data.protagonists);
      setStatus('شخصیت‌ها در دیتابیس ثبت شدند.');
    } catch (error) {
      setStatus(error.data?.message || 'ثبت شخصیت‌ها انجام نشد. دوباره تلاش کنید.');
    }
  }

  return <section className="space-y-3 border-t border-slate-200 pt-2 dark:border-slate-700">
    <h2 className="text-base font-semibold">شخصیت‌های بازی</h2>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={load} disabled={disabled || loading || saving}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm text-white disabled:opacity-50">
        {loading ? 'در حال دریافت…' : 'دریافت شخصیت‌ها از API'}
      </button>
      {value?.length > 0 && <button type={gameId ? 'button' : 'submit'} onClick={gameId ? save : undefined}
        disabled={disabled || loading || saving} className="rounded-lg border border-blue-600 px-4 py-2 text-sm disabled:opacity-50">
        {saving ? 'در حال ثبت…' : gameId ? 'ثبت شخصیت‌ها در دیتابیس' : 'ثبت بازی و شخصیت‌ها'}
      </button>}
    </div>
    {status && <p role="status" className="text-sm">{status}</p>}
    {value?.length > 0 && <ul tabIndex={0} aria-label="کارت‌های شخصیت‌ها" className="flex min-w-0 items-start gap-4 overflow-x-auto overscroll-x-contain pb-3">
      {value.map(character => <CharacterRow key={character.id} character={character} title={sourceTitle || title || ''} disabled={disabled || loading || saving}
        onPick={url => {
          if (url === (character.imageSourceUrl || character.imageUrl)) return;
          onImport(value.map(row => row.id === character.id ? { ...row, imageSourceUrl: undefined, imageUrl: url } : row));
          setStatus('عکس انتخاب شد. برای ذخیره در Cloudinary، شخصیت‌ها را ثبت کنید.');
        }} />)}
    </ul>}
  </section>;
}
