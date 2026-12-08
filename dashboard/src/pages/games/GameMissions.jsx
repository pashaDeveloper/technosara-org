import { useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { nabApi } from '../../services/nab';
import { useTranslateTextMutation } from '../../services/translation/translationApi';
import { apiUrl } from '../../utils/apiUrl';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    saveGameMissions: builder.mutation({
      query: ({ id, missions, missionSource }) => ({
        url: '/games/' + id + '/autosave', method: 'PATCH',
        body: { missions, missionSource },
      }),
    }),
    readMissionWiki: builder.mutation({
      query: ({ game, page }) => ({ url: '/games/missions/source', params: { game, page } }),
    }),
    readMissionGuide: builder.mutation({
      query: params => ({ url: '/games/missions/source/guide', params }),
    }),
  }),
});

const redDead = {
  title: 'Red Dead Redemption 2',
  game: 'red-dead-redemption-2',
  wiki: 'https://reddead.fandom.com',
  listPage: 'Missions_in_Redemption_2',
};
const tsushima = {
  title: 'Ghost of Tsushima',
  game: 'ghost-of-tsushima',
  wiki: 'https://ghostfranchise.fandom.com',
  listPage: "Jin's_Journey",
};
const guideOrigin = 'https://www.powerpyx.com';
const guideSlugPattern = /^[a-z0-9][a-z0-9-]{0,199}$/;
const wikiImage = /^https:\/\/static\.wikia\.nocookie\.net\/(?:ghostoftsushima|reddead)\/images\//;
const guideImage = /^https:\/\/www\.powerpyx\.com\/wp-content\/uploads\//;

function missionImage(page, game) {
  const selector = game
    ? 'aside .pi-image img, img.pi-image-thumbnail, img[data-relevant="1"][data-image-key]'
    : '.entry-content img.wp-image, .entry-content img[class*="wp-image-"]';
  const allowed = game ? wikiImage : guideImage;
  for (const img of page.querySelectorAll(selector)) {
    const url = [img.getAttribute('data-src'), img.getAttribute('src')].find(src => allowed.test(src || ''));
    if (url) return url;
  }
  return '';
}

function displayMissionImage(url) {
  if (wikiImage.test(url || '')) return apiUrl('/games/missions/source/image?url=' + encodeURIComponent(url));
  return guideImage.test(url || '') ? url : '';
}

function guideSlug(link) {
  const href = link.getAttribute('href') || '';
  if (!href.startsWith(guideOrigin + '/')) return '';
  const slug = href.slice(guideOrigin.length + 1).replace(/\/$/, '');
  return guideSlugPattern.test(slug) ? slug : '';
}

function normalizedTitle(title) {
  return title.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function guideCandidates(html, query, titles) {
  const search = parse(html);
  const candidates = [];
  for (const link of search.querySelectorAll('.entry-title a[href]')) {
    const heading = link.textContent.trim();
    const match = heading.match(/^(.*?)\s+(?:[-–—]\s*)?(?:walkthrough(?:\s*[-–—:]?\s*all\s+(?:missions|quests|chapters|tales|levels))?|(?:main|story|campaign)\s+(?:missions|quests|chapters|tales|levels)(?:\s+list|\s+walkthrough)?)$/i);
    if (match) {
      const title = match[1].trim();
      const name = normalizedTitle(title);
      if (!name || !(name === query || name.startsWith(query + ' '))) continue;
      const exact = titles.includes(name);
      if (!exact && !link.closest('article')?.classList.contains('category-' + name.replaceAll(' ', '-'))) continue;
      const slug = guideSlug(link);
      if (slug) candidates.push({ title, listPage: slug, exact });
    }
  }
  return candidates;
}

function readGuideList(html) {
  const content = parse(html).querySelector('.entry-content');
  if (!content) return [];
  const missions = [];
  const seen = new Set();
  let headingLevel = 0;
  let chapter = '';
  for (const element of content.children) {
    if (/^H[2-4]$/.test(element.tagName)) {
      const level = Number(element.tagName[1]);
      const heading = normalizedTitle(element.textContent);
      if (headingLevel && level <= headingLevel) headingLevel = 0;
      if (/^(?:(?:all|story) )?main(?: story| campaign)?(?: (?:missions|quests|chapters|tales|levels))?(?: list| walkthrough)?$|^(?:story|campaign) (?:missions|quests|chapters|levels)$/.test(heading)) {
        headingLevel = level;
        chapter = '';
      } else if (headingLevel && /\b(?:side|optional|dlc|post story|post game)\b/.test(heading)) {
        headingLevel = 0;
      } else if (headingLevel) {
        chapter = element.textContent.trim();
      }
    }
    if (!headingLevel || !element.matches('ol, ul')) continue;
    for (const link of element.querySelectorAll('li a[href]')) {
      const sourcePage = guideSlug(link);
      const title = link.textContent.trim();
      if (!sourcePage || !title || seen.has(sourcePage)) continue;
      seen.add(sourcePage);
      missions.push({ title, sourcePage, chapter, order: missions.length + 1 });
    }
  }
  return missions;
}

function missionHref(source, mission) {
  if (source?.provider === 'powerpyx') {
    return guideSlugPattern.test(mission.sourcePage || '') ? guideOrigin + '/' + mission.sourcePage + '/' : undefined;
  }
  const wiki = source?.listPage === tsushima.listPage ? tsushima.wiki : redDead.wiki;
  return wiki + '/wiki/' + encodeURIComponent(mission.sourcePage);
}

function findSource(title) {
  if (/\b(?:ghost|ghsot|ghos)[\s-]+(?:of|og)[\s-]+(?:tsushima|thusima|thusia)\b|(?:گوست|گاست|شبح)\s*(?:آف\s*)?تسوشیما/i.test(title)) return tsushima;
  if (/red[\s-]*dead[\s-]*redemption[\s-]*(2|ii)\b|رد\s*دد.*[۲2]/i.test(title)) return redDead;
}

function parse(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.querySelector('.mw-parser-output') || template.content;
}

function readList(html, source) {
  const missions = [];
  const seen = new Set();
  const content = parse(html);
  function addMission(link, chapter) {
    if (!link || link.getAttribute('href').includes('#')) return;
    const sourcePage = decodeURIComponent(link.getAttribute('href').slice(6));
    if (seen.has(sourcePage)) return;
    seen.add(sourcePage);
    missions.push({ title: link.textContent.trim(), sourcePage, chapter, order: missions.length + 1 });
  }

  if (source === tsushima) {
    addMission(content.querySelector('p a[href="/wiki/Prologue"]'), 'پیش‌درآمد');
  }
  let section = '';
  for (const element of content.children) {
    if (element.matches('h2, .mw-heading2')) {
      section = element.querySelector('.mw-headline, h2')?.textContent.trim() || element.textContent.trim();
    }
    if (source === tsushima) {
      const act = section.match(/^Act (\d+)\b/i)?.[1];
      if (act && element.matches('table.article-table')) {
        for (const link of element.querySelectorAll('td:nth-child(2) a[href^="/wiki/"]:not(.new)')) {
          addMission(link, 'پردهٔ ' + act);
        }
      }
      continue;
    }
    const chapter = section.match(/^Chapter (\d+)/i)?.[1];
    const epilogue = section.match(/^Epilogue,? Part (\d+)/i)?.[1];
    if (element.tagName !== 'OL' || (!chapter && !epilogue)) continue;
    for (const entry of element.children) {
      const link = entry.querySelector('a[href^="/wiki/"]:not(.new)');
      addMission(link, chapter ? 'فصل ' + chapter : 'اپیلوگ ' + epilogue);
    }
  }
  return missions;
}

export default function GameMissions({ gameId, title, alternateTitles, value, missionSource, onImport, disabled }) {
  const [save, { isLoading: saving }] = api.useSaveGameMissionsMutation();
  const [saved, setSaved] = useState(null);
  const [read] = api.useReadMissionWikiMutation();
  const [readGuide] = api.useReadMissionGuideMutation();
  const [translate] = useTranslateTextMutation();
  const [progress, setProgress] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [removed, setRemoved] = useState(null);
  const latestTitle = useRef(title);
  latestTitle.current = title;

  async function searchMissions() {
    setSuggestions(null);
    const titles = [...new Set([title, ...(alternateTitles || [])]
      .filter(name => typeof name === 'string').map(name => name.trim())
      .filter(name => name.length <= 160 && normalizedTitle(name)))];
    if (!titles.length) {
      toast.error('ابتدا نام بازی را وارد کنید.');
      return;
    }
    const wikiSources = [...new Set(titles.map(findSource).filter(Boolean))];
    const names = [...new Set([...titles, ...wikiSources.map(source => source.title)].map(normalizedTitle))];
    const series = names.map(name => name.replace(/\s+(?:\d+|[ivx]+)$/i, ''))
      .concat(names.map(name => name.split(' ').slice(0, 2).join(' ')));
    const queries = [...new Set([...names.slice(0, 3), ...series])].slice(0, 5);
    setProgress('در حال جست‌وجوی عنوان‌های مشابه…');
    try {
      const responses = await Promise.allSettled(queries.map(async query => {
        const { data } = await readGuide({ title: query }).unwrap();
        return guideCandidates(data, query, names);
      }));
      if (latestTitle.current !== title) return;
      const options = new Map(wikiSources.map(source => [source.game, { ...source, exact: true }]));
      let failed = false;
      for (const response of responses) {
        if (response.status === 'rejected') failed = true;
        else for (const option of response.value) {
          if (wikiSources.some(source => normalizedTitle(source.title) === normalizedTitle(option.title))) continue;
          options.set(option.listPage, option);
        }
      }
      if (failed) toast.error('جست‌وجو در بعضی منابع کامل نشد. می‌توانید دوباره تلاش کنید.');
      else if (!options.size) toast.error('راهنمای مراحل داستانی برای این نام پیدا نشد.');
      if (options.size) {
        setSuggestions({ title, options: [...options.values()].sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 10) });
      }
    } finally {
      setProgress('');
    }
  }

  async function importMissions(option) {
    const { game, listPage } = option;
    setProgress('در حال دریافت فهرست مراحل…');
    try {
      const readPage = async page => (await read({ game, page }).unwrap()).data;
      const list = game
        ? readList(await readPage(listPage), game === tsushima.game ? tsushima : redDead)
        : readGuideList((await readGuide({ slug: listPage }).unwrap()).data);
      if (!list.length) throw new Error('فهرست مشخصی از مراحل اصلی بازی در راهنما پیدا نشد.');
      if (latestTitle.current !== title) return;
      const importedSource = { provider: game ? 'mediawiki' : 'powerpyx', listPage };
      setSaved(false);
      setRemoved(null);
      setSuggestions(null);
      onImport(list, importedSource);
      const results = [];
      let incomplete = 0;
      const persian = async text => {
        if (!text) return '';
        const request = translate({ text, sourceLanguage: 'en', targetLanguage: 'fa' });
        const timer = setTimeout(() => request.abort(), 12000);
        try {
          return (await request.unwrap()).translation;
        } finally {
          clearTimeout(timer);
        }
      };
      for (let index = 0; index < list.length; index += 3) {
        const batch = await Promise.all(list.slice(index, index + 3).map(async mission => {
          try {
            const page = game
              ? parse(await readPage(mission.sourcePage))
              : parse((await readGuide({ slug: mission.sourcePage }).unwrap()).data);
            const description = game ? [...page.children].find(node => node.tagName === 'P' && node.textContent.trim())?.textContent.trim() || '' : '';
            const imageUrl = missionImage(page, game);
            const [translatedTitle, translatedDescription] = await Promise.allSettled([persian(mission.title), persian(description)]);
            if (translatedTitle.status !== 'fulfilled' || translatedDescription.status !== 'fulfilled') incomplete++;
            return { ...mission, title: translatedTitle.value || mission.title, description: translatedDescription.value || description,
              imageUrl };
          } catch {
            incomplete++;
            return mission;
          }
        }));
        results.push(...batch);

        if (latestTitle.current !== title) return;
        onImport([...results, ...list.slice(results.length)], importedSource);
        setProgress('دریافت مراحل ' + results.length + ' از ' + list.length);
      }
      if (incomplete) toast.error('دریافت جزئیات یا ترجمه برای ' + incomplete + ' مرحله کامل نشد.');
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'دریافت مراحل داستانی انجام نشد. دوباره تلاش کنید.');
    } finally {
      setProgress('');
    }
  }

  function removeMissions() {
    setRemoved({ missions: value, missionSource, saved });
    setSaved(false);
    onImport([], null);
  }

  function restoreMissions() {
    onImport(removed.missions, removed.missionSource);
    setSaved(removed.saved);
    setRemoved(null);
  }

  return <section className="border-t border-slate-200 pt-5 dark:border-slate-700">
    <h2 className="mb-3 text-base font-semibold">مراحل داستانی</h2>
    <button type="button" disabled={disabled || saving || Boolean(progress)} onClick={searchMissions}
      className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50">جست‌وجوی راهنمای مراحل</button>
    {suggestions && suggestions.title === title && <fieldset disabled={disabled || saving || Boolean(progress)} className="mt-4">
      <legend className="mb-2 text-sm font-medium">عنوان بازی را برای دریافت مراحل انتخاب کنید</legend>
      <ul className="flex flex-wrap gap-2">
        {suggestions.options.map(option => <li key={option.game || option.listPage}>
          <button type="button" onClick={() => importMissions(option)}
            className="rounded-lg border border-slate-400 px-3 py-2 text-sm hover:border-emerald-600 disabled:opacity-50">
            <bdi>{option.title}</bdi>
            <span className="ms-2 text-xs text-slate-500">{option.game ? 'ویکی بازی' : 'PowerPyx'}</span>
          </button>
        </li>)}
      </ul>
    </fieldset>}
    {(value?.length > 0 || removed) && <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type={gameId ? 'button' : 'submit'} disabled={disabled || saving || Boolean(progress)}
        className="rounded-lg border border-emerald-600 px-4 py-2 text-sm text-emerald-700 disabled:opacity-50"
        onClick={gameId ? async () => {
          try {
            await save({ id: gameId, missions: value, missionSource }).unwrap();
            setSaved(true);
            setRemoved(null);
          } catch {
            setSaved(false);
            toast.error('ثبت مراحل انجام نشد.');
          }
        } : undefined}>{saving ? 'در حال ثبت…' : removed ? 'ثبت حذف مراحل' : 'ثبت همهٔ مراحل'}</button>
      <button type="button" disabled={disabled || saving || Boolean(progress)}
        onClick={removed ? restoreMissions : removeMissions}
        className="rounded-lg border border-red-500 px-4 py-2 text-sm text-red-600 disabled:opacity-50 dark:text-red-400">
        {removed ? 'بازگردانی مراحل' : 'حذف همهٔ مراحل'}
      </button>
      <span role="status" className="text-sm">{removed ? 'حذف در انتظار ثبت' : (
        <>{value.length} مرحله · {value.filter(mission => mission.imageUrl).length} تصویر · {saved === false ? 'در انتظار ثبت' : 'ثبت‌شده'}</>
      )}</span>
    </div>}
    {progress && <p role="status" className="my-2 text-sm">{progress}</p>}
    {value?.length > 0 && <ol className="ms-3 mt-5 border-s-2 border-emerald-300">
      {value.map(mission => <li key={mission.sourcePage} className="relative pb-6 ps-6 last:pb-0">
        <span aria-hidden="true" className="absolute -start-[11px] top-1 size-5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-gray-900" />
        <p className="text-sm text-slate-500">{mission.chapter} · {mission.order}</p>
        <a href={missionHref(missionSource, mission)} target="_blank" rel="noreferrer" className="font-semibold">{mission.title}</a>
        {mission.description && <p className="mt-1 text-sm leading-6">{mission.description}</p>}
        {displayMissionImage(mission.imageUrl) && <img src={displayMissionImage(mission.imageUrl)} alt={mission.title} loading="lazy" className="mt-2 max-h-40 max-w-full rounded-lg object-cover" />}
      </li>)}
    </ol>}
  </section>;
}
