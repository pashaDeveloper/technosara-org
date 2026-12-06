import { useState } from 'react';
import { nabApi } from '../../services/nab';
import { useTranslateTextMutation } from '../../services/translation/translationApi';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    saveGameMissions: builder.mutation({
      query: ({ id, missions }) => ({
        url: '/games/' + id + '/autosave', method: 'PATCH',
        body: { missions, missionSource: { provider: 'mediawiki', listPage } },
      }),
    }),
    readMissionWiki: builder.mutation({
      query: page => ({ url: '/games/missions/source', params: { page } }),
    }),
  }),
});

const wiki = 'https://reddead.fandom.com';
const listPage = 'Missions_in_Redemption_2';
function parse(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.querySelector('.mw-parser-output') || template.content;
}

function readList(html) {
  const missions = [];
  const seen = new Set();
  let section = '';
  for (const element of parse(html).children) {
    if (element.matches('h2, .mw-heading2')) {
      section = element.querySelector('.mw-headline, h2')?.textContent.trim() || element.textContent.trim();
    }
    const chapter = section.match(/^Chapter (\d+)/i)?.[1];
    const epilogue = section.match(/^Epilogue,? Part (\d+)/i)?.[1];
    if (element.tagName !== 'OL' || (!chapter && !epilogue)) continue;
    for (const entry of element.children) {
      const link = entry.querySelector('a[href^="/wiki/"]:not(.new)');
      if (!link || link.getAttribute('href').includes('#')) continue;
      const sourcePage = decodeURIComponent(link.getAttribute('href').slice(6));
      if (seen.has(sourcePage)) continue;
      seen.add(sourcePage);
      missions.push({ title: link.textContent.trim(), sourcePage, chapter: chapter ? 'فصل ' + chapter : 'اپیلوگ ' + epilogue, order: missions.length + 1 });
    }
  }
  return missions;
}

export default function GameMissions({ gameId, title, value, onImport, disabled }) {
  const [save, { isLoading: saving }] = api.useSaveGameMissionsMutation();
  const [saved, setSaved] = useState(null);
  const [read] = api.useReadMissionWikiMutation();
  const [translate] = useTranslateTextMutation();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const supported = /red[\s-]*dead[\s-]*redemption[\s-]*(2|ii)\b|رد\s*دد.*[۲2]/i.test(title || '');

  async function importMissions() {
    setError('');
    setProgress('در حال دریافت فهرست مراحل…');
    try {
      const list = readList((await read(listPage).unwrap()).data);
      if (!list.length) throw new Error('فهرست مأموریت‌ها در ویکی پیدا نشد.');
      const results = [];
      let incomplete = 0;
      const persian = async text => text ? (await translate({ text, sourceLanguage: 'en', targetLanguage: 'fa' }).unwrap()).translation : '';
      for (let index = 0; index < list.length; index += 3) {
        const batch = await Promise.all(list.slice(index, index + 3).map(async mission => {
          try {
            const page = parse((await read(mission.sourcePage).unwrap()).data);
            const description = [...page.children].find(node => node.tagName === 'P' && node.textContent.trim())?.textContent.trim() || '';
            const image = page.querySelector('aside .pi-image img');
            const imageUrl = image?.getAttribute('data-src') || image?.getAttribute('src') || '';
            const [translatedTitle, translatedDescription] = await Promise.allSettled([persian(mission.title), persian(description)]);
            if (translatedTitle.status !== 'fulfilled' || translatedDescription.status !== 'fulfilled') incomplete++;
            return { ...mission, title: translatedTitle.value || mission.title, description: translatedDescription.value || description,
              imageUrl: /^https:\/\/static\.wikia\.nocookie\.net\//i.test(imageUrl) ? imageUrl : '' };
          } catch {
            incomplete++;
            return mission;
          }
        }));
        results.push(...batch);

        setProgress('دریافت مراحل ' + results.length + ' از ' + list.length);
      }
      setSaved(false);
      onImport(results);
      if (incomplete) setError('دریافت جزئیات یا ترجمه برای ' + incomplete + ' مرحله کامل نشد.');
    } catch (failure) {
      setError(failure.message || 'دریافت مراحل از ویکی انجام نشد.');
    } finally {
      setProgress('');
    }
  }

  return <section className="border-t border-slate-200 pt-5 dark:border-slate-700">
    <h2 className="mb-3 text-base font-semibold">مراحل داستانی</h2>
    {supported && <button type="button" disabled={disabled || Boolean(progress)} onClick={importMissions}
      className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50">دریافت مراحل از ویکی</button>}
    {value?.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type={gameId ? 'button' : 'submit'} disabled={disabled || saving || Boolean(progress)}
        className="rounded-lg border border-emerald-600 px-4 py-2 text-sm text-emerald-700 disabled:opacity-50"
        onClick={gameId ? async () => {
          try {
            await save({ id: gameId, missions: value }).unwrap();
            setSaved(true);
          } catch {
            setSaved(false);
            setError('ثبت مراحل انجام نشد.');
          }
        } : undefined}>{saving ? 'در حال ثبت…' : 'ثبت همهٔ مراحل'}</button>
      <span role="status" className="text-sm">{value.length} مرحله · {value.filter(mission => mission.imageUrl).length} تصویر · {saved === false ? 'در انتظار ثبت' : 'ثبت‌شده'}</span>
    </div>}
    {progress && <p role="status" className="my-2 text-sm">{progress}</p>}
    {error && <p role="alert" className="my-2 text-sm text-red-500">{error}</p>}
    {value?.length > 0 && <ol className="ms-3 mt-5 border-s-2 border-emerald-300">
      {value.map(mission => <li key={mission.sourcePage} className="relative pb-6 ps-6 last:pb-0">
        <span aria-hidden="true" className="absolute -start-[11px] top-1 size-5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-gray-900" />
        <p className="text-sm text-slate-500">{mission.chapter} · {mission.order}</p>
        <a href={wiki + '/wiki/' + encodeURIComponent(mission.sourcePage)} target="_blank" rel="noreferrer" className="font-semibold">{mission.title}</a>
        {mission.description && <p className="mt-1 text-sm leading-6">{mission.description}</p>}
        {mission.imageUrl && <img src={mission.imageUrl} alt={mission.title} loading="lazy" className="mt-2 max-h-40 max-w-full rounded-lg object-cover" />}
      </li>)}
    </ol>}
  </section>;
}
