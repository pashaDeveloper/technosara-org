import { capabilityPlatform } from './capabilitySourceUtils.js';

const normalize = title => title.toLowerCase().replace(/[™®©]/g, '').trim();

export function xboxEditions(found, inputId, title) {
  // The server expands bundle IDs into their packages during lookup.
  if (inputId) {
    const parent = found.find(item => item.id === inputId) || { id: inputId, title };
    return { candidates: [parent, ...found.filter(item => item.id !== inputId)], ids: [inputId] };
  }
  const matches = found.length === 1 ? found : found.filter(item => normalize(item.title) === normalize(title));
  return { candidates: found, ids: matches.length === 1 ? [matches[0].id] : [] };
}

export function consoleLinks(xbox, sony, choices, existing) {
  const links = xbox.map(row => existing.find(item => item.provider === 'skydevil'
    && item.platform.toLowerCase() === row.platform.toLowerCase() && item.url === row.url)
    || { platform: row.platform, url: row.url, bytes: row.size, region: row.market,
      filename: row.filename, provider: 'skydevil', gameCode: row.productId });
  return [...links, ...sony].map(row => {
    const key = capabilityPlatform({ name: row.platform }) || row.platform.toLowerCase();
    const platform = choices.find(item => capabilityPlatform(item) === key);
    return platform ? { ...row, platform_id: platform._id } : row;
  });
}
