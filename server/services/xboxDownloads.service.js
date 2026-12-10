const platforms = new Map([[0, 'Xbox One'], [1, 'Xbox Series X|S'], [9, 'Windows PC']]);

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

async function lookup(productId, market, fetcher = fetch) {
  const catalog = new URL('https://displaycatalog.mp.microsoft.com/v7.0/products');
  catalog.search = new URLSearchParams({ bigIds: productId, market, languages: `en-${market},neutral`, 'MS-CV': 'DGU1mcuYo0WMMp+F.1' });
  const { Products } = await getJson(catalog, fetcher);
  if (!Array.isArray(Products)) throw new Error('Invalid Xbox catalog response');
  const product = Products.find(item => item.ProductId === productId);
  const packages = product?.DisplaySkuAvailabilities?.find(item => item.Sku?.SkuType === 'full')?.Sku.Properties?.Packages || [];
  const requests = new Map();
  for (const pkg of packages) {
    const platform = platformId(pkg);
    const contentId = pkg.ContentId?.toLowerCase();
    const size = pkg.MaxDownloadSizeInBytes;
    if (platform === undefined || !contentId || !Number.isSafeInteger(size) || size <= 0) continue;
    requests.set(`${platform}:${contentId}:${size}`, { platform, contentId, size });
  }
  const results = await Promise.allSettled([...requests.values()].map(async ({ platform, contentId, size }) => {
    const endpoint = new URL('https://xbox.skydevil.xyz/Game/GetGamePackage');
    endpoint.search = new URLSearchParams({ contentId, platform, size });
    const body = await getJson(endpoint, fetcher, { 'X-Organization': 'XboxDownload', 'X-Author': 'Devil' });
    const data = body.Data ?? body.data;
    if (String(body.Code ?? body.code) !== '200' || !URL.canParse(data?.Url ?? data?.url)) return null;
    const url = new URL(data.Url ?? data.url);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        !url.hostname.endsWith('.xboxlive.com')) return null;
    const fileSize = Number(data.Size ?? data.size);
    return { platform: platforms.get(platform), market, size: Number.isSafeInteger(fileSize) && fileSize > 0 ? fileSize : size,
      filename: url.pathname.split('/').at(-1), url: url.href };
  }));
  const failed = results.filter(result => result.status === 'rejected').length;
  if (failed && failed === results.length) throw new Error('SkyDevil download lookup failed');
  const rows = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  const unique = new Map(rows.map(row => [`${row.platform}:${row.url}`, row]));
  return { rows: [...unique.values()], partial: failed > 0 };
}

module.exports = { lookup };
