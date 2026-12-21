import { translateMissions, untranslatedMission } from './missionTranslation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { nabApi } from '../../services/nab';
import { useTranslateTextMutation } from '../../services/translation/translationApi';
import { displayMissionImage } from './missionImage';
import GameSectionSkeleton from './GameSectionSkeleton';
import GameStoryImage from './GameStoryImage';

const api = nabApi.injectEndpoints({
  endpoints: builder => ({
    storyDetails: builder.mutation({ query: body => ({
      url: '/games/story-assistant/details', method: 'POST', body, timeout: 155000,
    }) }),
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

export const { useStoryDetailsMutation } = api;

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
    const match = heading.match(/^(.*?)\s+(?:[-–—:]\s*)?(?:(?:full )?walkthrough\b.*|(?:all )?(?:main(?: story)?|story|campaign)\s+(?:quests|missions|chapters|levels|operations|jobs|tales)\b.*)$/i);
    const listPage = guideSlug(link.getAttribute('href'));
    if (!match || !listPage) return [];
    const game = normalizedTitle(match[1]);
    if (game === name) return [{ title: heading, listPage, exact: true }];
    if (/\b(?:chapter|mission|quest|level|act)\s+\d+\b/i.test(match[1])) return [];
    const partial = game.startsWith(name + ' ') || (/[a-z]$/.test(name) && game.startsWith(name));
    return partial ? [{ title: heading, listPage }] : [];
  });
}

function readGuideList(html) {
  const page = parse(html);
  const allChapters = /walkthrough all chapters$/.test(normalizedTitle(page.querySelector('h1')?.textContent || ''));
  const content = page.querySelector('.entry-content');
  if (!content) return [];
  const missions = new Map();
  let allowUnheadedList = allChapters;
  let storyLevel = 0;
  let chapter = '';
  for (const node of content.querySelectorAll('h2, h3, h4, h5, h6, p, ol, ul')) {
    if (!node.matches('ol, ul')) {
      if (node.closest('li')) continue;
      const heading = node.matches('h2, h3, h4, h5, h6');
      const level = heading ? Number(node.tagName[1]) : 7;
      const label = normalizedTitle(node.textContent);
      if (heading || /^(?:more|related) guides/.test(label)) allowUnheadedList = false;
      if (heading && level <= storyLevel) storyLevel = 0;
      if (/^(?:chapter select|chapter selection|all chapters|chapters? list|main walkthrough|walkthrough)$/.test(label) ||
          /^(?:walkthrough )?(?:all )?(?:main(?: story)?|story|campaign)(?: (?:quests|missions|chapters|levels|operations|jobs|tales))?(?: (?:list|walkthrough))?$/.test(label)) {
        storyLevel = level;
      } else if (/\b(?:side|optional|collectibles|treasure hunts|dlc|expansion|achievements|trophies|more guides|related guides)\b/.test(label) && (heading || label.length <= 60)) {
        storyLevel = 0;
      } else if (heading) {
        chapter = node.textContent.trim();
      }
      continue;
    }
    if (node.parentElement?.closest('li')) continue;
    const chapterIndex = !storyLevel && allowUnheadedList;
    if (!storyLevel && !chapterIndex) continue;
    for (const link of node.querySelectorAll(':scope > li a[href]')) {
      if (link.closest('li')?.parentElement !== node) continue;
      const sourcePage = guideSlug(link.getAttribute('href'));
      const title = link.textContent.trim();
      if (chapterIndex && !/-chapter-\d+(?:-|$)/.test(sourcePage)) continue;
      if (sourcePage && title && !missions.has(sourcePage)) missions.set(sourcePage, { title, sourcePage, chapter, order: missions.size + 1 });
    }
  }
  return [...missions.values()];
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
  const name = normalizedTitle(title.replace(/\s*\((?:Xbox One(?:\s*&\s*Xbox Series X\|S)?|Xbox Series X\|S|PS4(?:\s*&\s*PS5)?|PS5)\)\s*$/i, ''));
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

export async function wikiMissionDraft(title, read) {
  const source = findSource(title);
  if (!source) return;
  const { game, listPage } = source;
  const guild = source === guildWars;
  const { data } = await read(guild ? '/games/missions/source/guild-wars-2'
    : { url: '/games/missions/source', params: { game, page: listPage } });
  const rows = guild ? data : readList(data, source);
  if (rows.length) return { rows, wikiGame: game, source: game + ' / ' + listPage,
    missionSource: { provider: guild ? game : 'mediawiki', listPage } };
}

export default function GameMissions({ gameId, title, searchTitle = '', onSearchTitleChange, alternateTitles, value, missionSource, onImport, disabled }) {
  const [save, { isLoading: saving }] = api.useSaveGameMissionsMutation();
  const [saved, setSaved] = useState(null);
  const [read] = api.useReadMissionWikiMutation();
  const [details] = useStoryDetailsMutation();
  const [readGuide] = api.useReadMissionGuideMutation();
  const [guides, setGuides] = useState(null);
  const [readGuildWars] = api.useReadGuildWarsMissionsMutation();
  const [readWikiImages] = api.useReadMissionWikiImagesMutation();
  const [translate] = useTranslateTextMutation();
  const [progress, setProgress] = useState('');
  const [removed, setRemoved] = useState(null);
  const latestTitle = useRef(title);
  latestTitle.current = title;
  const customTitle = searchTitle.trim();
  const searchKey = JSON.stringify([gameId, title, customTitle]);
  const [imageRevision, setImageRevision] = useState(0);
  const latestSearch = useRef(searchKey);
  latestSearch.current = searchKey;
  const searchNames = customTitle ? [customTitle] : [title, ...(alternateTitles || [])];
  const wikiSource = wikiGames.find(source => source.listPage === missionSource?.listPage);
  const powerpyx = missionSource?.provider === 'powerpyx';
  const guideDetails = powerpyx || ['fandom', 'gamepressure'].includes(missionSource?.provider);
  const missingGuide = mission => mission.sourcePage && (!mission.imageUrl || !mission.description?.trim());
  const missingImages = value?.filter(mission => !mission.imageUrl && mission.sourcePage) || [];

  const remaining = value?.filter(untranslatedMission).length || 0;
  useEffect(() => {
    latestSearch.current = searchKey;
    return () => { latestSearch.current = null; };
  }, [searchKey]);

  async function translateRemaining(rows, source) {
    const active = () => latestSearch.current === searchKey;
    if (!active() || !rows.some(untranslatedMission)) return;
    setProgress('در حال ترجمه مراحل…');
    try {
      const result = await translateMissions(rows, async text => {
        const response = await translate({ text, sourceLanguage: 'en', targetLanguage: 'fa' }).unwrap();
        return response.translation;
      }, active, (updated, done, total) => {
        setProgress('ترجمه متن مراحل ' + done + ' از ' + total);
        if (updated.some((row,i) => row !== rows[i])) {
          onImport(updated, source);
          setSaved(false);
        }
      });
      const count = result.filter(untranslatedMission).length;
      if (active() && count) toast.error('متن انگلیسی در ' + count + ' مرحله باقی ماند. می‌توانید دوباره تلاش کنید.');
      return result;
    } finally {
      setProgress('');
    }
  }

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

  async function readMissingGuideDetails(missions, guidePage, provider = 'powerpyx') {
    const updated = [...missions];
    const missing = missions.map((mission, index) => ({ mission, index }))
      .filter(({ mission }) => missingGuide(mission) && mission.sourcePage !== guidePage);
    for (let offset = 0; offset < missing.length; offset += 4) {
      if (latestSearch.current !== searchKey) return updated;
      const batch = missing.slice(offset, offset + 4);
      setProgress('دریافت راهنما و تصاویر مراحل ' + (offset + 1) + ' تا ' + (offset + batch.length) + ' از ' + missing.length);
      try {
        const { data } = await details({
          section: 'missions', title: customTitle || title || '', provider,
          rows: batch.map(({ mission }) => mission),
        }).unwrap();
        batch.forEach(({ mission, index }, i) => {
          const patch = data[i];
          updated[index] = {
            ...mission,
            ...(!mission.imageUrl && patch?.imageUrl && { imageUrl: patch.imageUrl }),
            ...(!mission.description?.trim() && patch?.description && { description: patch.description }),
          };
        });
      } catch { /* Remaining batches can still be imported. */ }
    }
    return updated;
  }

  async function refreshMissions() {
    if (!guideDetails && !wikiSource) {
      setImageRevision(previous => previous + 1);
      toast('منبعی برای جست‌وجوی تصویر ثبت نشده است. تصاویر فعلی دوباره بارگذاری می‌شوند.');
      return translateRemaining(value, missionSource);
    }
    let rows = value;
    setProgress('دریافت دوبارهٔ تصاویر مراحل…');
    try {
      const empty = value.map(row => ({ ...row, imageUrl: '' }));
      const fresh = guideDetails ? await readMissingGuideDetails(empty, missionSource.listPage, missionSource.provider)
        : await readMissingWikiImages(wikiSource.game, empty);
      if (latestSearch.current !== searchKey) return;
      rows = fresh.map((row, i) => ({ ...row, imageUrl: row.imageUrl || value[i].imageUrl }));
      if (rows.some((row, i) => row.imageUrl !== value[i].imageUrl || row.description !== value[i].description)) {
        onImport(rows, missionSource);
        setSaved(false);
      }
      const found = fresh.filter(row => row.imageUrl).length;
      if (found) toast.success('تصاویر ' + found + ' مرحله دریافت شد.');
      else toast.error('تصویر جدیدی پیدا نشد. تصاویر قبلی حفظ شدند.');
    } catch {
      if (latestSearch.current === searchKey) toast.error('دریافت تصاویر ناموفق بود. تصاویر قبلی حفظ شدند.');
    } finally {
      setProgress('');
    }
    if (latestSearch.current !== searchKey) return;
    setImageRevision(previous => previous + 1);
    await translateRemaining(rows, missionSource);
  }

  async function completeImages() {
    setProgress('در حال تکمیل مراحل…');
    try {
      const updated = guideDetails ? await readMissingGuideDetails(value, missionSource.listPage, missionSource.provider)
        : await readMissingWikiImages(wikiSource.game, value);
      if (latestTitle.current !== title || latestSearch.current !== searchKey) return;
      if (!updated.some((row, i) => row.imageUrl !== value[i].imageUrl || row.description !== value[i].description)) {
        toast.error(powerpyx ? 'اطلاعات جدیدی دریافت نشد. راهنمای کامل را از لینک هر مرحله باز کنید.' : 'برای این مراحل تصویری در منابع بررسی‌شده پیدا نشد.');
        return;
      }
      onImport(updated, missionSource);
      setSaved(false);
      await translateRemaining(updated, missionSource);
    } catch {
      toast.error('دریافت اطلاعات مراحل انجام نشد.');
    } finally {
      setProgress('');
    }
  }

  async function searchGuides(autoImport = false) {
    const names = [...new Set(searchNames.filter(name => typeof name === 'string').map(name => name.trim()))]
      .filter(name => name.length >= 2 && name.length <= 160).slice(0, 4);
    if (!names.length) {
      toast.error('نام بازی را وارد کنید.');
      return;
    }
    setProgress('در حال جست‌وجوی راهنمای مراحل…');
    try {
      const responses = await Promise.allSettled(names.map(async name => guideOptions((await readGuide({ title: name }).unwrap()).data, name)));
      if (latestSearch.current !== searchKey) return;
      const options = [...new Map(responses.flatMap(result => result.status === 'fulfilled' ? result.value : [])
        .map(option => [option.listPage, option])).values()].sort((a, b) => Number(Boolean(b.exact)) - Number(Boolean(a.exact)));
      setGuides({ searchKey, options });
      const exact = options.filter(option => option.exact);
      if (autoImport && !value?.length && exact.length === 1) {
        await importGuide(exact[0]);
        return;
      }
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
      if (latestSearch.current !== searchKey) return;
      setSaved(false);
      setRemoved(null);
      setGuides(null);
      const source = { provider: 'powerpyx', listPage };
      onImport(list, source);
      setProgress('در حال دریافت تصاویر مراحل…');
      const completed = await readMissingGuideDetails(list, listPage);
      if (latestSearch.current === searchKey) onImport(completed, source);
      await translateRemaining(completed, source);
    } catch (error) {
      if (latestSearch.current === searchKey) toast.error(error.message || 'دریافت فهرست از راهنما انجام نشد.');
    } finally {
      setProgress('');
    }
  }

  async function importMissions() {
    const source = searchNames.filter(name => typeof name === 'string').map(findSource).find(Boolean);
    if (!source) {
      return searchGuides(true);
    }
    const { game, listPage } = source;
    setProgress('در حال دریافت فهرست مراحل…');
    let importedList = false;
    try {
      const readPage = async page => (await read({ game, page }).unwrap()).data;
      const list = source === guildWars ? (await readGuildWars().unwrap()).data : readList(await readPage(listPage), source);
      if (!list.length) throw new Error('فهرست مراحل اصلی در داده‌های API پیدا نشد.');
      if (latestSearch.current !== searchKey) return;
      const importedSource = { provider: source === guildWars ? 'guild-wars-2' : 'mediawiki', listPage };
      importedList = true;
      setSaved(false);
      setRemoved(null);
      onImport(list, importedSource);
      if (source === guildWars) return await translateRemaining(list, importedSource);
      if (source === gta5 || source === gta6) {
        setProgress('در حال تکمیل تصاویر مراحل…');
        const completed = await readMissingWikiImages(game, list).catch(() => {
          toast.error('تکمیل تصاویر مراحل انجام نشد.');
          return list;
        });
        if (latestSearch.current === searchKey) onImport(completed, importedSource);
        await translateRemaining(completed, importedSource);
        return;
      }
      const results = [];
      let incomplete = 0;
      for (let index = 0; index < list.length; index += 3) {
        const batch = await Promise.all(list.slice(index, index + 3).map(async mission => {
          try {
            const page = parse(await readPage(mission.sourcePage));
            const description = [...page.children].find(node => node.tagName === 'P' && node.textContent.trim())?.textContent.trim() || '';
            return { ...mission, description: description || mission.description };
          } catch {
            incomplete++;
            return mission;
          }
        }));
        results.push(...batch);

        if (latestSearch.current !== searchKey) return;
        onImport([...results, ...list.slice(results.length)], importedSource);
        setProgress('دریافت مراحل ' + results.length + ' از ' + list.length);
      }
      if (incomplete) toast.error('دریافت جزئیات برای ' + incomplete + ' مرحله کامل نشد.');
      const translated = await translateRemaining(results, importedSource);
      if (latestSearch.current !== searchKey) return;
      if (results.some(mission => !mission.imageUrl)) {
        setProgress('در حال تکمیل تصاویر مراحل…');
        try {
          const completed = await readMissingWikiImages(game, translated || results);
          if (latestSearch.current !== searchKey) return;
          onImport(completed, importedSource);
        } catch {
          toast.error('بررسی منابع تکمیلی تصاویر انجام نشد.');
          return;
        }
      }
    } catch (failure) {
      if (latestSearch.current !== searchKey) return;
      if (!importedList) {
        await searchGuides();
        return;
      }
      toast.error(failure instanceof Error ? failure.message : 'تکمیل اطلاعات مراحل انجام نشد.');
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
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <h2 className="text-base font-semibold">مراحل داستانی</h2>
      {value?.length > 0 && <button type="button" onClick={refreshMissions}
        disabled={disabled || saving || Boolean(progress)}
        className="rounded-lg border border-blue-500 px-3 py-2 text-sm text-blue-600 disabled:opacity-50">
        ↻ رفرش ترجمه و تصاویر مراحل
      </button>}
    </div>
    <label className="mb-3 block max-w-md space-y-1">
      <span className="text-sm font-medium">نام بازی برای جست‌وجوی مراحل و شخصیت‌ها</span>
      <input type="search" dir="auto" maxLength={160} value={searchTitle} placeholder={title || 'نام بازی'}
        disabled={disabled || saving || Boolean(progress)} className="block w-full rounded-lg border-slate-300 dark:border-slate-700 dark:bg-slate-800"
        onChange={event => onSearchTitleChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            importMissions();
          }
        }} />
    </label>
    <button type="button" disabled={disabled || saving || Boolean(progress)} onClick={importMissions}
      className="rounded-lg bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50">پیدا کردن مراحل داستانی</button>
    <button type="button" disabled={disabled || saving || Boolean(progress)} onClick={() => searchGuides()}
      className="ms-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">جست‌وجوی راهنمای مراحل</button>
    {guides?.searchKey === searchKey && guides.options.length > 0 && <fieldset disabled={disabled || saving || Boolean(progress)} className="mt-3 space-y-2">
      <legend className="text-sm">راهنمای بازی را انتخاب کنید</legend>
      {guides.options.map(option => <button key={option.listPage} type="button" onClick={() => importGuide(option)}
        className="block rounded border px-3 py-2 text-sm"><bdi>{option.title}</bdi></button>)}
    </fieldset>}
    {(value?.length > 0 || removed) && <div className="mt-3 flex flex-wrap items-center gap-3">
      {remaining > 0 && <button type="button" disabled={disabled || saving || Boolean(progress)}
        onClick={() => translateRemaining(value, missionSource)}
        className="rounded-lg border border-blue-500 px-4 py-2 text-sm text-blue-600 disabled:opacity-50">
        ترجمهٔ مراحل باقی‌مانده ({remaining})
      </button>}
      {(guideDetails ? value?.some(missingGuide) : wikiSource && missingImages.length > 0) && <button type="button" onClick={completeImages}
        disabled={disabled || saving || Boolean(progress)} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">
        {powerpyx ? 'تکمیل راهنما و تصاویر' : 'تکمیل تصاویر مراحل'}
      </button>}
      <button type={gameId ? 'button' : 'submit'} disabled={disabled || saving || Boolean(progress)}
        className="rounded-lg border border-red-600 px-4 py-2 text-sm text-red-700 disabled:opacity-50 dark:text-red-400"
        onClick={gameId ? async () => {
          try {
            const { data } = await save({ id: gameId, missions: value, missionSource }).unwrap();
            if (data?.missions) onImport(data.missions, missionSource);
            setSaved(true);
            setRemoved(null);
            if (data?.pendingImages) {
              toast(`مراحل ثبت شدند. برای ${data.pendingImages} تصویر لینک اصلی ذخیره شد. برای تلاش دوباره، مراحل را مجدداً ثبت کنید.`, { duration: 7000 });
            } else toast.success('مراحل ثبت شدند.');
          } catch (error) {
            setSaved(false);
            const status = error.originalStatus || error.status;
            const reason = {
              401: 'دوباره وارد حساب شوید.',
              403: 'دسترسی ثبت مراحل را ندارید.',
              404: 'بازی پیدا نشد.',
              413: 'حجم اطلاعات مراحل بیش از حد مجاز است.',
              FETCH_ERROR: 'ارتباط با سرور برقرار نشد.',
              TIMEOUT_ERROR: 'زمان انتظار برای پاسخ سرور تمام شد.',
            }[status] || error.data?.description || error.data?.message || (status ? `کد خطا ${status}` : '');
            toast.error('ثبت مراحل تأیید نشد. ' + reason, { duration: 7000 });
          }
        } : undefined}>{saving ? 'در حال ثبت…' : removed ? 'ثبت حذف مراحل' : 'ثبت همهٔ مراحل'}</button>
      <button type="button" disabled={disabled || saving || Boolean(progress)}
        onClick={removed ? restoreMissions : removeMissions}
        className="rounded-lg border border-red-500 px-4 py-2 text-sm text-red-600 disabled:opacity-50 dark:text-red-400">
        {removed ? 'بازگردانی مراحل' : 'حذف همهٔ مراحل'}
      </button>
      <span role="status" className="text-sm">{removed ? 'حذف در انتظار ثبت' : (
        <>{value.length} مرحله · {value.filter(mission => mission.imageUrl).length} تصویر · {value.filter(row => row.description?.trim()).length} توضیح · {saved === false ? 'در انتظار ثبت' : 'ثبت‌شده'}</>
      )}</span>
    </div>}
    {progress && <p role="status" className="my-2 text-sm">{progress}</p>}
    {progress && !value?.length && <GameSectionSkeleton label="در حال دریافت مراحل داستانی" />}
    {value?.length > 0 && <ol tabIndex={0} aria-label="کارت‌های مراحل داستانی" className="mt-5 flex min-w-0 items-start gap-4 overflow-x-auto overscroll-x-contain pb-3">
      {value.map(mission => <li key={mission.sourcePage || mission.order} className="w-[23rem] max-w-[85vw] shrink-0 space-y-3 rounded-xl border-r-4 border-red-400 bg-red-50 p-4 dark:bg-red-950">
        <GameStoryImage key={imageRevision} src={displayMissionImage(mission.imageUrl)} pending={Boolean(progress)} />
        <div className="flex h-40 min-w-0 flex-col">
          <p className="text-sm text-slate-500">{[mission.chapter, mission.order].filter(Boolean).join(' · ')}</p>
          {!progress && untranslatedMission(mission) && <span className="text-xs text-amber-700">دارای متن انگلیسی</span>}
          <h3 className="line-clamp-2 shrink-0 font-semibold"><bdi>{mission.title}</bdi></h3>
          {powerpyx && /^[a-z0-9-]{1,200}$/.test(mission.sourcePage || '') &&
            <a href={guideOrigin + '/' + mission.sourcePage + '/'} target="_blank" rel="noopener noreferrer"
              className="mt-1 text-sm text-blue-700 underline dark:text-blue-300">راهنمای کامل مرحله در PowerPyx ↗</a>}
          {mission.description && <p dir="auto" tabIndex={0} aria-label={mission.title} className="mt-1 min-h-0 overflow-y-auto whitespace-pre-line text-sm leading-6">{mission.description}</p>}
        </div>
      </li>)}
    </ol>}
  </section>;
}
