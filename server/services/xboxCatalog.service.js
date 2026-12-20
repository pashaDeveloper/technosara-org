const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const titleId = value => {
  const text = String(value ?? '');
  if (!/^\d{1,20}$/.test(text)) throw fail('شناسهٔ Xbox معتبر نیست.');
  return text;
};
async function fetchCatalog(fetcher, url) {
  const request = () => fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  return request().catch(() => request());
}
async function readProduct(productId, fetcher) {
  let response, data;
  try {
    response = await fetchCatalog(fetcher, `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${productId}&market=US&languages=en-US&fieldsTemplate=Details`);
    data = await response.json();
  } catch { throw fail('دریافت شناسهٔ نسخه از کاتالوگ Xbox ناموفق بود.', 502); }
  if (!response.ok || !Array.isArray(data.Products)) throw fail('پاسخ کاتالوگ Xbox معتبر نیست.', 502);
  const product = data.Products.find(row => row.ProductId === productId);
  if (!product) throw fail('نسخهٔ Xbox در کاتالوگ پیدا نشد.', 404);
  return product;
}
function matchingTitle(title, rows, getName) {
  if (!title?.trim()) return null;
  const name = title.trim().toLowerCase();
  const matches = rows.filter(row => getName(row)?.trim().toLowerCase() === name);
  return matches.length === 1 ? matches[0] : null;
}
async function playableProducts(root, fetcher) {
  let rootTitle;
  const mappings = [];
  const queue = [{ id: root, depth: 0 }];
  const visited = new Set();
  for (const link of queue) {
    if (visited.has(link.id)) continue;
    visited.add(link.id);
    if (visited.size > 64) throw fail('تعداد نسخه‌های مرتبط Xbox بیش از حد مجاز است.', 409);
    const product = await readProduct(link.id, fetcher);
    if (!link.depth) rootTitle = product.LocalizedProperties?.[0]?.ProductTitle;
    const titleIds = [...new Set((product.AlternateIds || []).filter(row => row.IdType === 'XboxTitleId').map(row => titleId(row.Value)))];
    // Prefer the primary game. Some bundles mark no child as primary.
    if (!titleIds.length && link.depth < 3) {
      const primary = [...new Set((product.DisplaySkuAvailabilities || []).flatMap(row => row.Sku?.Properties?.BundledSkus || []).filter(row => row.IsPrimary === true && /^[a-z0-9]{12}$/i.test(row.BigId)).map(row => row.BigId))];
      const bundled = [...new Set((product.DisplaySkuAvailabilities || []).flatMap(row => row.Sku?.Properties?.BundledSkus || [])
        .map(row => row.BigId).filter(value => /^[a-z0-9]{12}$/i.test(value)))];
      const children = primary.length === 1 ? primary : bundled.length <= 8 ? bundled : [];
      for (const child of children) queue.push({ id: child, depth: link.depth + 1 });
    }
    const generations = product.Properties?.XboxConsoleGenCompatible || [];
    const devices = generations.flatMap(value => value === 'ConsoleGen8' ? ['XboxOne'] : value === 'ConsoleGen9' ? ['XboxSeries'] : []);
    for (const title_id of titleIds) mappings.push({ product_id: link.id, title_id, title: { titleId: title_id, name: product.LocalizedProperties?.[0]?.ProductTitle || link.id, devices } });
  }
  if (rootTitle && mappings.length > 1) {
    const match = matchingTitle(rootTitle, mappings, row => row.title.name);
    if (match) match.matchesBundleTitle = true;
  }
  return mappings;
}
function primaryProducts(games) {
  const match = games.find(row => row.matchesBundleTitle);
  return match ? [match] : games;
}
module.exports = { playableProducts, primaryProducts, matchingTitle };
