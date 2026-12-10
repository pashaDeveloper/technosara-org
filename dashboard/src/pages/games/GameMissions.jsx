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
    readGuildWarsMissions: builder.mutation({
      query: () => '/games/missions/source/guild-wars-2',
    }),
    readMissionWikiImages: builder.mutation({
      query: body => ({ url: '/games/missions/source/wiki-images', method: 'POST', body }),
    }),
  }),
});

const redDead = {
  game: 'red-dead-redemption-2',
  listPage: 'Missions_in_Redemption_2',
};
const tsushima = {
  game: 'ghost-of-tsushima',
  listPage: "Jin's_Journey",
};
const witcher = {
  game: 'the-witcher-3',
  listPage: 'The_Witcher_3_main_quests',
};
const gta5 = { game: 'gta-5', listPage: 'Missions_in_GTA_V' };
const gta6 = { game: 'gta-6', listPage: 'Missions_in_GTA_VI' };
const guildWars = { game: 'guild-wars-2', listPage: 'personal-story' };
const wikiGames = [redDead, tsushima, witcher, gta5, gta6];
const wikiImage = /^https:\/\/static\.wikia\.nocookie\.net\/(?:ghostoftsushima|reddead|witcher)\/images\//;
const guideImage = /^https:\/\/www\.powerpyx\.com\/wp-content\/uploads\//;
const guideOrigin = 'https://www.powerpyx.com';

function guideSlug(href) {
  if (!href || !URL.canParse(href, guideOrigin)) return '';
  const url = new URL(href, guideOrigin);
  return url.origin === guideOrigin && /^\/[a-z0-9][a-z0-9-]{0,199}\/?$/.test(url.pathname)
    ? url.pathname.replace(/^\/|\/$/g, '') : '';
}

function guideOptions(html, title) {
  const name = normalizedTitle(title);
  return [...parse(html).querySelectorAll('.entry-title a[href]')].flatMap(link => {
    const heading = link.textContent.trim();
    const match = heading.match(/^(.*?)\s+(?:[-–—:]\s*)?(?:walkthrough\b.*|(?:all )?(?:main|story|campaign)\s+(?:quests|missions|chapters|levels)\b.*)$/i);
    const listPage = guideSlug(link.getAttribute('href'));
    if (!match || !listPage) return [];
    const game = normalizedTitle(match[1]);
    return game === name || game.startsWith(name + ' ') ? [{ title: heading, listPage }] : [];
  });
}

function readGuideList(html) {
  const content = parse(html).querySelector('.entry-content');
  if (!content) return [];
  const missions = new Map();
  let sectionLevel = 0;
  for (const node of content.querySelectorAll('h2, h3, h4, ol, ul')) {
    const level = Number(node.tagName[1]);
    if (level && node.tagName.startsWith('H')) {
      if (sectionLevel && level <= sectionLevel) sectionLevel = 0;
      if (/^(?:all )?(?:main(?: story)?|story|campaign)(?: (?:quests|missions|chapters|levels))?(?: (?:list|walkthrough))?$/.test(normalizedTitle(node.textContent))) sectionLevel = level;
      continue;
    }
    if (!sectionLevel) continue;
    for (const link of node.querySelectorAll('li a[href]')) {
      const sourcePage = guideSlug(link.getAttribute('href'));
      const title = link.textContent.trim();
      if (sourcePage && title && !missions.has(sourcePage)) missions.set(sourcePage, { title, sourcePage, order: missions.size + 1 });
    }
  }
  return [...missions.values()];
}

function displayMissionImage(url) {
  if (wikiImage.test(url || '')) return apiUrl('/games/missions/source/image?url=' + encodeURIComponent(url));
  return guideImage.test(url || '') || /^https:\/\/gta\.wiki\/images\//.test(url || '') ||
    /^https:\/\/outlawdb\.com\/i\/1920\/img\/rdr2\/mission\/[a-z0-9-]+\/1\.webp$/.test(url || '') ||
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url || '') ? url : '';
}

const sequelNumbers = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };

function normalizedTitle(title) {
  return title.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/^(?:the )/, '')
    .replace(/\bwithcer\b/g, 'witcher')
    .replace(/(?:^| )(ii|iii|iv|v|vi|vii|viii|ix|x)(?= |$)/g, (_, number) => ' ' + sequelNumbers[number])
    .replace(/^witcher (?:چار|چهار)$/, 'witcher 4').trim();
}

function findSource(title) {
  const name = normalizedTitle(title);
  if (/^(?:grand theft auto|gta|جی تی ای)\s*5(?: (?:enhanced|legacy|premium edition))?$/.test(name)) return gta5;
  if (/^(?:grand theft auto|gta|جی تی ای)\s*6$/.test(name)) return gta6;
  if (name === 'guild wars 2') return guildWars;
  if (/^witcher 3(?:\b|$)/.test(name)) return witcher;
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
  function addMission(link, chapter, description) {
    const path = link?.getAttribute('href');
    if (!path || /[#?]/.test(path)) return;
    const sourcePage = decodeURIComponent(path.replace(/^\/(?:wiki|w)\//, ''));
    if (seen.has(sourcePage)) return;
    seen.add(sourcePage);
    missions.push({ title: link.textContent.trim(), sourcePage, chapter, order: missions.length + 1, ...(description && { description }) });
  }

  if (source === gta5 || source === gta6) {
    let active = false;
    let chapter = '';
    for (const element of content.children) {
      const heading = element.querySelector('h2, h3, h4') || (element.matches('h2,h3,h4') ? element : null);
      if (heading?.matches('h2')) {
        chapter = heading.textContent.trim();
        active = source === gta5 ? chapter === 'Main Story Missions' : /^(?:Prologue$|Chapter \d+\b)/i.test(chapter);
      } else if (active && source === gta5 && heading?.matches('h3')) {
        chapter = heading.textContent.trim();
      }
      if (!active || !element.matches('table.wikitable')) continue;
      const columns = [...(element.rows[0]?.cells || [])].map(cell => cell.textContent.trim());
      const titleColumn = columns.findIndex(value => /^(?:Title|Mission)$/.test(value));
      const descriptionColumn = columns.indexOf('Description');
      if (titleColumn < 0) continue;
      for (const row of [...element.rows].slice(1)) {
        const link = row.cells[titleColumn]?.querySelector('a[href^="/w/"]:not(.new):not(.mw-file-description)');
        const description = row.cells[descriptionColumn]?.cloneNode(true);
        description?.querySelectorAll('sup.reference').forEach(node => node.remove());
        addMission(link, chapter, description?.textContent.replace(/\s+/g, ' ').trim());
      }
    }
    return missions;
  }

  if (source === witcher) {
    let chapter = '';
    for (const element of content.querySelectorAll('h2, h3, table')) {
      if (element.matches('h2, h3')) {
        chapter = (element.querySelector('.mw-headline') || element).textContent.trim();
        if (/^(?:hearts of stone|blood and wine|expansions?|dlc|see also)\b/i.test(chapter)) break;
        continue;
      }
      const headings = [...(element.rows[0]?.cells || [])];
      const column = headings.findIndex(cell => /^(?:quest(?: name)?|name)$/i.test(cell.textContent.trim()));
      if (column < 0) continue;
      for (const row of [...element.rows].slice(1)) {
        addMission(row.cells[column]?.querySelector('a[href^="/wiki/"]:not(.new)'), chapter);
      }
    }
    return missions;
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
  const [guides, setGuides] = useState(null);
  const [readGuildWars] = api.useReadGuildWarsMissionsMutation();
  const [readWikiImages] = api.useReadMissionWikiImagesMutation();
  const [translate] = useTranslateTextMutation();
  const [progress, setProgress] = useState('');
  const [removed, setRemoved] = useState(null);
  const latestTitle = useRef(title);
  latestTitle.current = title;
  const wikiSource = wikiGames.find(source => source.listPage === missionSource?.listPage);
  const missingImages = value?.filter(mission => !mission.imageUrl && mission.sourcePage) || [];

  async function readMissingWikiImages(game, missions) {
    const missing = missions.filter(mission => !mission.imageUrl && mission.sourcePage);
    const images = new Map();
    for (let index = 0; index < missing.length; index += 10) {
      const pages = missing.slice(index, index + 10).map(mission => mission.sourcePage);
      const { data } = await readWikiImages({ game, pages }).unwrap();
      for (const [page, url] of Object.entries(data)) images.set(page, url);
    }
    return missions.map(mission => !mission.imageUrl && images.has(mission.sourcePage)
      ? { ...mission, imageUrl: images.get(mission.sourcePage) } : mission);
  }

  async function completeWikiImages() {
    setProgress('در حال دریافت تصاویر مراحل…');
    try {
      const updated = await readMissingWikiImages(wikiSource.game, value);
      if (latestTitle.current !== title) return;
      if (!updated.some((mission, index) => mission.imageUrl && !value[index].imageUrl)) {
        toast.error('برای این مراحل تصویری در منابع بررسی‌شده پیدا نشد.');
        return;
      }
      onImport(updated, missionSource);
      setSaved(false);
    } catch {
      toast.error('دریافت تصاویر از ویکی انجام نشد.');
    } finally {
      setProgress('');
    }
  }

  async function searchGuides() {
    const names = [...new Set([title, ...(alternateTitles || [])].filter(name => typeof name === 'string').map(name => name.trim()))]
      .filter(name => name.length >= 2 && name.length <= 160).slice(0, 4);
    if (!names.length) {
      toast.error('نام بازی را وارد کنید.');
      return;
    }
    setProgress('در حال جست‌وجوی راهنمای مراحل…');
    try {
      const responses = await Promise.allSettled(names.map(async name => guideOptions((await readGuide({ title: name }).unwrap()).data, name)));
      if (latestTitle.current !== title) return;
      const options = [...new Map(responses.flatMap(result => result.status === 'fulfilled' ? result.value : [])
        .map(option => [option.listPage, option])).values()];
      setGuides({ title, options });
      if (!options.length) toast.error(responses.every(result => result.status === 'rejected')
        ? 'دریافت راهنما از منبع انجام نشد.' : 'راهنمای مراحل اصلی برای این عنوان پیدا نشد.');
    } finally {
      setProgress('');
    }
  }

  async function importGuide({ listPage }) {
    setProgress('در حال دریافت فهرست مراحل…');
    try {
      const list = readGuideList((await readGuide({ slug: listPage }).unwrap()).data);
      if (!list.length) throw new Error('فهرست مراحل اصلی در این راهنما پیدا نشد.');
      if (latestTitle.current !== title) return;
      setSaved(false);
      setRemoved(null);
      setGuides(null);
      onImport(list, { provider: 'powerpyx', listPage });
    } catch (error) {
      if (latestTitle.current === title) toast.error(error.message || 'دریافت فهرست از راهنما انجام نشد.');
    } finally {
      setProgress('');
    }
  }

  async function importMissions() {
    const source = [title, ...(alternateTitles || [])].filter(name => typeof name === 'string').map(findSource).find(Boolean);
    if (!source) {
      return searchGuides();
    }
    const { game, listPage } = source;
    setProgress('در حال دریافت فهرست مراحل…');
    try {
      const readPage = async page => (await read({ game, page }).unwrap()).data;
      const list = source === guildWars ? (await readGuildWars().unwrap()).data : readList(await readPage(listPage), source);
      if (!list.length) throw new Error('فهرست مراحل اصلی در داده‌های API پیدا نشد.');
      if (latestTitle.current !== title) return;
      const importedSource = { provider: source === guildWars ? 'guild-wars-2' : 'mediawiki', listPage };
      setSaved(false);
      setRemoved(null);
      onImport(list, importedSource);
      if (source === guildWars) return;
      if (source === gta5 || source === gta6) {
        setProgress('در حال تکمیل تصاویر مراحل…');
        const completed = await readMissingWikiImages(game, list);
        if (latestTitle.current === title) onImport(completed, importedSource);
        return;
      }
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
            const page = parse(await readPage(mission.sourcePage));
            const description = [...page.children].find(node => node.tagName === 'P' && node.textContent.trim())?.textContent.trim() || '';
            const [translatedTitle, translatedDescription] = await Promise.allSettled([persian(mission.title), persian(description)]);
            if (translatedTitle.status !== 'fulfilled' || translatedDescription.status !== 'fulfilled') incomplete++;
            return { ...mission, title: translatedTitle.value || mission.title, description: translatedDescription.value || description };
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
      if (results.some(mission => !mission.imageUrl)) {
        setProgress('در حال تکمیل تصاویر مراحل…');
        try {
          const completed = await readMissingWikiImages(game, results);
          if (latestTitle.current !== title) return;
          onImport(completed, importedSource);
        } catch {
          toast.error('بررسی منابع تکمیلی تصاویر انجام نشد.');
          return;
        }
      }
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
    <button type="button" disabled={disabled || saving || Boolean(progress)} onClick={importMissions}
      className="rounded-lg bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50">دریافت مراحل از API</button>
    <button type="button" disabled={disabled || saving || Boolean(progress)} onClick={searchGuides}
      className="ms-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">جست‌وجوی راهنمای مراحل</button>
    {guides?.title === title && guides.options.length > 0 && <fieldset disabled={disabled || saving || Boolean(progress)} className="mt-3 space-y-2">
      <legend className="text-sm">راهنمای بازی را انتخاب کنید</legend>
      {guides.options.map(option => <button key={option.listPage} type="button" onClick={() => importGuide(option)}
        className="block rounded border px-3 py-2 text-sm"><bdi>{option.title}</bdi></button>)}
    </fieldset>}
    {(value?.length > 0 || removed) && <div className="mt-3 flex flex-wrap items-center gap-3">
      {wikiSource && missingImages.length > 0 && <button type="button" onClick={completeWikiImages}
        disabled={disabled || saving || Boolean(progress)} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">
        تکمیل تصاویر مراحل
      </button>}
      <button type={gameId ? 'button' : 'submit'} disabled={disabled || saving || Boolean(progress)}
        className="rounded-lg border border-red-600 px-4 py-2 text-sm text-red-700 disabled:opacity-50 dark:text-red-400"
        onClick={gameId ? async () => {
          try {
            const { data } = await save({ id: gameId, missions: value, missionSource }).unwrap();
            if (data?.missions) onImport(data.missions, missionSource);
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
    {value?.length > 0 && <ol tabIndex={0} aria-label="کارت‌های مراحل داستانی" className="mt-5 flex min-w-0 items-start gap-4 overflow-x-auto overscroll-x-contain pb-3">
      {value.map(mission => <li key={mission.sourcePage || mission.order} className="w-[23rem] max-w-[85vw] shrink-0 space-y-3 rounded-xl border-r-4 border-red-400 bg-red-50 p-4 dark:bg-red-950">
        <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg bg-white/70 text-sm text-slate-500 dark:bg-slate-900/60">
          {displayMissionImage(mission.imageUrl) ? <img src={displayMissionImage(mission.imageUrl)} alt="" loading="lazy" className="h-full w-full object-contain" /> : 'تصویر موجود نیست'}
        </div>
        <div className="flex h-40 min-w-0 flex-col">
          <p className="text-sm text-slate-500">{[mission.chapter, mission.order].filter(Boolean).join(' · ')}</p>
          <h3 className="line-clamp-2 shrink-0 font-semibold"><bdi>{mission.title}</bdi></h3>
          {mission.description && <p dir="auto" tabIndex={0} aria-label={mission.title} className="mt-1 min-h-0 overflow-y-auto whitespace-pre-line text-sm leading-6">{mission.description}</p>}
        </div>
      </li>)}
    </ol>}
  </section>;
}
