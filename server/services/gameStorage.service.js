const { playableProducts, primaryProducts } = require('./xboxCatalog.service');
const { productUrl, selectTitle, xboxTitleRows } = require('./storeDescriptions.service');
const { steamId, details } = require('./steamDlc.service');
const { normalizePcRequirements } = require('../utils/pcRequirements');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
async function request(url, fetcher) {
  let response;
  try { response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(20000) }); }
  catch { throw fail('اتصال به منبع حجم ناموفق بود.', 502); }
  if (!response.ok) throw fail('اطلاعات حجم از فروشگاه دریافت نشد.', 502);
  const chunks = []; let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 12 * 1024 * 1024) throw fail('پاسخ فروشگاه بیش از حد بزرگ است.', 502);
    chunks.push(Buffer.from(chunk));
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw fail('پاسخ فروشگاه معتبر نیست.', 502); }
}
function xboxStorage(data) {
  const rows = [];
  const product = data.Product;
  const productTitle = (product?.LocalizedProperties?.find(row => row.Language === 'en-US') ||
    product?.LocalizedProperties?.[0])?.ProductTitle?.trim().slice(0, 250);
  const productId = product?.ProductId;
  for (const entry of product?.DisplaySkuAvailabilities || []) {
    for (const pkg of entry.Sku?.Properties?.Packages || []) {
      const names = (pkg.PlatformDependencies || []).map(row => row.PlatformName);
      const { PackageRank: rank, PackageFullName: name } = pkg;
      let platform = null;
      if (names.includes('Windows.Desktop')) platform = 'pc';
      else if (names.includes('Windows.Xbox')) {
        if (rank === 50000) platform = 'xbox_one';
        else if (rank === 51000) platform = 'xbox_series_xs';
        else if (/_xs(?:\.xvc)?$/i.test(name || '')) platform = 'xbox_series_xs';
        else if (/_x(?:\.xvc)?$/i.test(name || '')) platform = 'xbox_one';
        else platform = 'xbox';
      }
      if (!platform) continue;
      const version = String(pkg.PackageVersion || name || '').match(/\b\d+\.\d+\.\d+\.\d+\b|(?<=_)\d+\.\d+\.\d+\.\d+(?=_)/)?.[0];
      const packageId = typeof pkg.ContentId === 'string' ? pkg.ContentId.toLowerCase() : undefined;
      const metadata = {
        ...(productTitle && { product_title: productTitle }),
        ...(productId && { product_id: productId }),
        ...(version && { package_version: version }),
        ...(packageId && { package_id: packageId }),
        ...(typeof name === 'string' && name && { package_name: name.slice(0, 500) }),
      };
      for (const [field, kind] of [['MaxDownloadSizeInBytes', 'download'], ['MaxInstallSizeInBytes', 'install']]) {
        const bytes = Number(pkg[field]);
        if (Number.isSafeInteger(bytes) && bytes > 0) rows.push({ platform, kind, bytes, ...metadata });
      }
    }
  }
  const identified = new Set(rows.filter(row => row.package_id || row.package_version).map(row => `${row.platform}:${row.kind}:${row.bytes}`));
  const unique = new Map();
  for (const row of rows) {
    const key = `${row.platform}:${row.kind}:${row.bytes}`;
    if (!row.package_id && !row.package_version && identified.has(key)) continue;
    unique.set(JSON.stringify([key, row.package_id, row.package_version]), row);
  }
  return [...unique.values()];
}
function steamStorage(data) {
  const text = String(data.pc_requirements?.minimum || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
  const match = text.match(/Storage\s*:\s*([\d,.]+)\s*(TB|GB|MB)\b/i);
  if (!match) return [];
  const bytes = Math.round(Number(match[1].replace(/,/g, '')) * ({ TB: 1e12, GB: 1e9, MB: 1e6 })[match[2].toUpperCase()]);
  return Number.isSafeInteger(bytes) && bytes > 0 ? [{ platform: 'pc', kind: 'required', bytes }] : [];
}
function steamRequirements(data, source_url) {
  const fields = {};
  for (const tier of ['minimum', 'recommended']) {
    const html = data.pc_requirements?.[tier];
    if (typeof html !== 'string') continue;
    const value = html
      .replace(/<(?:br\b[^>]*|\/li|\/p)>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, entity => ({
        '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'",
      })[entity.toLowerCase()])
      .replace(/^\s*(?:minimum|recommended):\s*/i, '')
      .split('\n').map(line => line.trim()).filter(Boolean).join('\n');
    if (value) fields[tier] = value.slice(0, 12000);
  }
  if (fields.minimum || fields.recommended) return normalizePcRequirements({ ...fields, source_url });
}
async function read(input, fetcher = fetch) {
  const providers = input.providers || ['xbox', 'steam'];
  if (!Array.isArray(providers) || providers.length > 2 || providers.some(p => !['xbox', 'steam'].includes(p))) throw fail('منبع حجم معتبر نیست.');
  if (input.title !== undefined && (typeof input.title !== 'string' || input.title.trim().length < 2 || input.title.length > 200)) throw fail('نام کامل بازی را وارد کنید.');
  let links = [];
  const linkTitles = new Map();
  const suggestions = {};
  const selections = input.selected_sources || {};
  for (const key of ['official_stores', 'offers']) {
    let rows = input[key] || [];
    if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { throw fail('لینک‌های فروشگاه معتبر نیست.'); } }
    if (!Array.isArray(rows) || rows.length > 100) throw fail('لینک‌های فروشگاه معتبر نیست.');
    links.push(...rows.map(row => row?.url).filter(url => typeof url === 'string'));
    for (const row of rows) if (typeof row?.url === 'string' && typeof row.title === 'string') linkTitles.set(row.url, row.title);
  }
  if (input.url) links = [input.url];
  const sources = new Map();
  for (const url of links) {
    const id = steamId(url);
    if (id) { sources.set(`steam:${id}`, { provider: 'steam', id, source: `https://store.steampowered.com/app/${id}/`, title: linkTitles.get(url) }); continue; }
    try {
      const source = productUrl('xbox', url);
      const key = source.request.toLowerCase();
      const current = sources.get(key);
      if (!current || (source.source.includes('/games/store/') && !current.source.includes('/games/store/'))) {
        sources.set(key, { provider: 'xbox', ...source, title: linkTitles.get(url) });
      }
    } catch {}
  }
  if (sources.size > 10) throw fail('حداکثر ۱۰ لینک محصول را بررسی کنید.');
  function choose(provider, rows) {
    if (!input.suggest_editions) return selectTitle(rows, input.title);
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '');
    const title = normalize(input.title);
    const matches = rows.filter(row => {
      const name = normalize(row.title);
      return name === title || name.startsWith(title + ' ');
    });
    const candidates = [...new Map(matches.map(row => [row.url, row])).values()].slice(0, 20);
    const selected = candidates.find(row => row.url === selections[provider]);
    if (selected) return selected;
    if (candidates.length > 1 || (candidates.length === 1 && normalize(candidates[0].title) !== title)) {
      suggestions[provider] = candidates;
      return;
    }
    return selectTitle(rows, input.title);
  }
  if (input.suggest_editions && !input.url) {
    for (const provider of new Set(providers)) {
      const candidates = [...sources].filter(([, source]) => source.provider === provider);
      if (candidates.length < 2) continue;
      const selected = candidates.find(([, source]) => source.source === selections[provider]);
      if (!selected) suggestions[provider] = candidates.map(([, source]) => {
        const parts = new URL(source.source).pathname.split('/').filter(Boolean);
        const slug = parts.at(-2);
        return { url: source.source, title: source.title || (slug && !['game', 'app'].includes(slug) ? slug.replaceAll('-', ' ') : parts.at(-1)) };
      });
      for (const [key] of candidates) if (key !== selected?.[0]) sources.delete(key);
    }
  }
  const discovery = await Promise.all([...new Set(providers)].filter(provider => input.title && !suggestions[provider] && ![...sources.values()].some(source => source.provider === provider)).map(async provider => {
    try {
      const query = encodeURIComponent(input.title.trim());
      if (provider === 'steam') {
        const data = await request(`https://store.steampowered.com/api/storesearch/?term=${query}&l=english&cc=us`, fetcher);
        const rows = (data.items || []).filter(row => /^[1-9]\d{0,9}$/.test(String(row.id))).map(row => ({ title: row.name, url: `https://store.steampowered.com/app/${row.id}/` }));
        const match = choose(provider, rows);
        if (!match) return null;
        return { provider, id: steamId(match.url), source: match.url };
      }
      const rows = await xboxTitleRows(input.title, fetcher);
      const match = choose(provider, rows);
      return match ? { provider, ...productUrl('xbox', match.url) } : null;
    } catch (error) { return { provider, error: error.message, rows: [] }; }
  }));
  if (Object.keys(suggestions).length) return { results: [], suggestions };
  const errors = discovery.filter(row => row?.error);
  const resolved = [...sources.values(), ...discovery.filter(row => row && !row.error)].filter(source => providers.includes(source.provider));
  const results = await Promise.all(resolved.map(async source => {
    try {
      let rows;
      let pc_requirements;
      if (source.provider === 'steam') {
        const data = await details(source.id, fetcher);
        rows = steamStorage(data);
        pc_requirements = await require('./pcNotes.service').localizePcNotes(steamRequirements(data, source.source), fetcher);
      }
      else {
        let data = await request(source.request, fetcher);
        rows = xboxStorage(data);
        // Resolve one base game without summing a bundle's add-ons.
        if (!rows.length) {
          const ids = [...new Set((data.Product?.DisplaySkuAvailabilities || []).flatMap(row => row.Sku?.Properties?.BundledSkus || []).filter(row => row.IsPrimary === true && /^[a-z0-9]{12}$/i.test(row.BigId)).map(row => row.BigId))];
          if (!ids.length && data.Product?.DisplaySkuAvailabilities?.some(row => row.Sku?.Properties?.BundledSkus?.length)) {
            const root = new URL(source.source).pathname.split('/').filter(Boolean).at(-1).toUpperCase();
            const games = primaryProducts(await playableProducts(root, fetcher));
            if (games.length === 1 && games[0].product_id !== root) ids.push(games[0].product_id);
          }
          if (ids.length === 1) {
            const base = productUrl('xbox', `https://www.xbox.com/en-US/games/store/game/${ids[0]}`);
            data = await request(base.request, fetcher); rows = xboxStorage(data); source.source = base.source;
          }
        }
      }
      return { provider: source.provider, source_url: source.source, pc_requirements, rows: rows.map(row => ({ ...row, provider: source.provider, source_url: source.source, checked_at: new Date().toISOString() })), ...(!rows.length && { error: 'حجم قابل استناد در این محصول موجود نیست.' }) };
    } catch (error) { return { provider: source.provider, source_url: source.source, rows: [], error: error.message }; }
  }));
  results.push(...errors);
  return { results, ...(!results.length && { message: 'برای دریافت خودکار، نام بازی و پلتفرم را انتخاب کنید. حجم PlayStation در منابع فعلی قابل دریافت نیست.' }) };
}
module.exports = { read, xboxStorage, steamStorage };
