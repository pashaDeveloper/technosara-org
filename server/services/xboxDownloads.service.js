const { matchingTitle } = require('./xboxCatalog.service');
const platforms = new Map([[0, 'Xbox One'], [1, 'Xbox Series X|S'], [9, 'Windows PC']]);
// https://www.xbox.com/en-US/regions
const markets = [
  'GB', 'US', 'AL', 'DZ', 'AR', 'AU', 'AT', 'BH', 'BE', 'BO', 'BA', 'BR', 'BG', 'CA', 'CL', 'CN',
  'CO', 'CR', 'HR', 'CY', 'CZ', 'DK', 'EC', 'EG', 'SV', 'EE', 'FI', 'FR', 'GE', 'DE', 'GR', 'GT',
  'HN', 'HK', 'HU', 'IS', 'IN', 'ID', 'IE', 'IL', 'IT', 'JP', 'KR', 'KW', 'LV', 'LY', 'LI', 'LT',
  'LU', 'MY', 'MT', 'MX', 'MD', 'ME', 'MA', 'NL', 'NZ', 'NI', 'MK', 'NO', 'OM', 'PA', 'PY', 'PE',
  'PH', 'PL', 'PT', 'QA', 'RO', 'RU', 'SA', 'RS', 'SG', 'SK', 'SI', 'ZA', 'ES', 'SE', 'CH', 'TW',
  'TH', 'TN', 'TR', 'UA', 'AE', 'UY', 'VN',
];

function platformId(pkg) {
  const name = pkg.PlatformDependencies?.[0]?.PlatformName;
  if (name === 'Windows.Xbox') {
    if (pkg.PackageRank === 50000) return 0;
    if (pkg.PackageRank === 51000) return 1;
  }
  if (['Windows.Desktop', 'Windows.Universal'].includes(name) && pkg.PackageFormat?.toLowerCase() === 'msixvc') return 9;
}

async function getJson(url, fetcher, headers) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(10000), redirect: 'error', headers });
  if (!response.ok) throw new Error('Xbox download provider unavailable');
  return response.json();
}

async function catalogProducts(ids, market, fetcher) {
  const catalog = new URL('https://displaycatalog.mp.microsoft.com/v7.0/products');
  catalog.search = new URLSearchParams({ bigIds: ids.join(','), market, languages: `en-${market},en-US,neutral`, 'MS-CV': 'DGU1mcuYo0WMMp+F.1' });
  try {
    const { Products } = await getJson(catalog, fetcher);
    if (!Array.isArray(Products)) throw new Error('Invalid Xbox catalog response');
    return Products.filter(item => ids.includes(item.ProductId));
  } catch (cause) {
    throw Object.assign(new Error('Xbox catalog lookup failed', { cause }), { provider: 'catalog' });
  }
}

function bundledIds(product) {
  return [...new Set((product.DisplaySkuAvailabilities || []).flatMap(({ Sku }) =>
    (Sku?.Properties?.BundledSkus || []).map(item => item.BigId))
    .filter(value => typeof value === 'string' && /^[A-Z0-9]{12}$/.test(value) && value !== product.ProductId))];
}

async function bundleTitles(id, fetcher = fetch) {
  const [product] = await catalogProducts([id], 'GB', fetcher);
  const ids = product ? bundledIds(product).slice(0, 20) : [];
  if (!ids.length) return [];
  return (await catalogProducts(ids, 'GB', fetcher)).flatMap(product => {
    const title = product.LocalizedProperties?.[0]?.ProductTitle;
    return title ? [{ id: product.ProductId, title, bundleId: id }] : [];
  });
}

async function catalogPackages(ids, market, fetcher) {
  const products = await catalogProducts(ids, market, fetcher);
  const present = new Set(products.map(product => product.ProductId));
  const children = [...new Set(products.flatMap(bundledIds))].filter(id => !present.has(id));
  for (let offset = 0; offset < children.length; offset += 20) {
    products.push(...await catalogProducts(children.slice(offset, offset + 20), market, fetcher));
  }
  const selected = new Set(ids);
  const title = row => row.LocalizedProperties?.[0]?.ProductTitle;
  for (const root of products.filter(row => present.has(row.ProductId))) {
    const childIds = bundledIds(root);
    const candidates = products.filter(row => childIds.includes(row.ProductId));
    const match = matchingTitle(title(root), candidates, title);
    for (const row of match ? [match] : candidates) selected.add(row.ProductId);
  }
  return products.filter(product => selected.has(product.ProductId)).flatMap(product => {
    const packages = (product.DisplaySkuAvailabilities || []).flatMap(({ Sku }) =>
      Sku?.SkuType === 'full' ? Sku.Properties?.Packages || [] : []);
    return packages.flatMap(pkg => {
      const platform = platformId(pkg);
      const contentId = pkg.ContentId?.toLowerCase();
      const size = pkg.MaxDownloadSizeInBytes;
      if (platform === undefined || !contentId || !Number.isSafeInteger(size) || size <= 0) return [];
      return [{ platform, contentId, size, market, productId: product.ProductId }];
    });
  });
}

async function resolvePackages(packages, fetcher) {
  const requests = new Map();
  for (const pkg of packages) {
    const key = `${pkg.platform}:${pkg.contentId}:${pkg.size}`;
    if (!requests.has(key)) requests.set(key, pkg);
  }
  const results = await Promise.allSettled([...requests.values()].map(async ({ platform, contentId, size, market, productId }) => {
    const endpoint = new URL('https://xbox.skydevil.xyz/Game/GetGamePackage');
    endpoint.search = new URLSearchParams({ contentId, platform, size });
    const headers = { 'X-Organization': 'XboxDownload', 'X-Author': 'Devil' };
    const body = await getJson(endpoint, fetcher, headers).catch(error => {
      if (error.name !== 'TimeoutError') throw error;
      return getJson(endpoint, fetcher, headers);
    });
    const data = body.Data ?? body.data;
    if (String(body.Code ?? body.code) !== '200' || !URL.canParse(data?.Url ?? data?.url)) return null;
    const url = new URL(data.Url ?? data.url);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        !url.hostname.endsWith('.xboxlive.com')) return null;
    const fileSize = Number(data.Size ?? data.size);
    return { platform: platforms.get(platform), market, productId, size: Number.isSafeInteger(fileSize) && fileSize > 0 ? fileSize : size,
      filename: url.pathname.split('/').at(-1), url: url.href };
  }));
  const failed = results.filter(result => result.status === 'rejected').length;
  if (failed && failed === results.length) {
    throw Object.assign(new Error('SkyDevil download lookup failed', { cause: results[0].reason }), { provider: 'skydevil' });
  }
  const rows = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  const unique = new Map(rows.map(row => [`${row.platform}:${row.url}`, row]));
  return { rows: [...unique.values()], partial: failed > 0 };
}

async function lookup(productId, market, fetcher = fetch) {
  return resolvePackages(await catalogPackages([productId], market, fetcher), fetcher);
}

async function lookupAll(productId, fetcher = fetch) {
  const ids = Array.isArray(productId) ? productId : [productId];
  const results = [];
  for (let offset = 0; offset < markets.length; offset += 24) {
    const batch = markets.slice(offset, offset + 24);
    results.push(...await Promise.allSettled(batch.map(market => catalogPackages(ids, market, fetcher))));
  }
  if (results.every(result => result.status === 'rejected')) throw results[0].reason;
  const packages = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const { rows, partial } = await resolvePackages(packages, fetcher);
  return { rows, partial: partial || results.some(result => result.status === 'rejected') };
}

module.exports = { catalogProducts, bundledIds, lookup, lookupAll, bundleTitles };
