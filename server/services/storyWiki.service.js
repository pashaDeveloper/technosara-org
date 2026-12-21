const { gameWikis } = require('../utils/gameCharacterImageSources');

function communityFor(title) {
  const key = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const known = gameWikis.find(([pattern]) => pattern.test(key));
  if (known) return known[1];
  const slug = key.replaceAll(' ', '');
  if (/^[a-z][a-z0-9]{2,62}$/.test(slug)) return slug;
}

async function findChapters(title, request) {
  const community = communityFor(title);
  if (!community || /[|#<>{}\[\]]/.test(title)) return;
  const origin = 'https://' + community + '.fandom.com';
  const signal = AbortSignal.timeout(9000);
  async function query(params) {
    const url = new URL('/api.php', origin);
    url.search = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params });
    const res = await request(url.href, { signal, redirect: 'error' });
    if (res.ok) return res.json();
  }
  const names = ['main quests', 'story missions', 'campaign missions', 'chapters', 'missions', 'levels']
    .flatMap(kind => [title + ' ' + kind, kind[0].toUpperCase() + kind.slice(1) + ' in ' + title])
    .map(name => 'Category:' + name);
  const info = await query({ prop: 'categoryinfo', titles: names.join('|') });
  const listPage = names.find(name => info?.query?.pages?.some(page =>
    page.title === name && page.categoryinfo?.pages > 0));
  if (!listPage) return;
  const entries = new Set();
  let cursor;
  do {
    const batch = await query({ list: 'categorymembers', cmtitle: listPage, cmnamespace: '0',
      cmlimit: '100', ...(cursor && { cmcontinue: cursor }) });
    if (!batch?.query?.categorymembers) return;
    for (const { title: page } of batch.query.categorymembers) {
      if (page && page.length <= 200 && !/^(?:list of |side quests?$|gallery$)|\/(?:gallery|transcript)$/i.test(page)) entries.add(page);
    }
    const next = batch.continue?.cmcontinue;
    if (next && next === cursor) return;
    cursor = next;
  } while (cursor && entries.size < 150);
  const rank = name => /^(?:prelude|prologue|intro(?:duction)?)$/i.test(name) ? -1 : /^epilogue$/i.test(name) ? 1 : 0;
  const rows = [...entries].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true }))
    .slice(0, 150).map((name, i) => ({ title: name, sourcePage: name, order: i + 1 }));
  if (rows.length) return {
    rows, source: 'فهرست ویکی بازی • ترتیب مراحل نیاز به بررسی دارد',
    url: origin + '/wiki/' + encodeURIComponent(listPage.replaceAll(' ', '_')),
    missionSource: { provider: 'fandom', listPage },
  };
}

module.exports = { communityFor, findChapters };
