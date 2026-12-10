export function downloadStorage(value) {
  const rows = typeof value === 'string' ? JSON.parse(value || '[]') : value || [];
  const groups = new Map();
  for (const row of rows) {
    if (row.kind === 'dlc' || !Number.isSafeInteger(row.bytes) || row.bytes <= 0) continue;
    const splitPackage = row.provider === 'psxhub' && row.gameCode && row.partNumber != null;
    const key = JSON.stringify([row.platform, row.region, row.gameCode, row.kind, row.version,
      splitPackage ? null : row.url]);
    if (!groups.has(key)) groups.set(key, { ...row, bytes: 0, urls: new Set(), key });
    const group = groups.get(key);
    if (group.urls.has(row.url)) continue;
    group.urls.add(row.url);
    group.bytes += row.bytes;
  }
  const sizes = new Map();
  for (const group of groups.values()) {
    const key = JSON.stringify([group.platform, group.kind, group.bytes]);
    if (!sizes.has(key)) sizes.set(key, { ...group, key, regions: new Set(), gameCodes: new Set(), versions: new Set() });
    const size = sizes.get(key);
    if (group.region) size.regions.add(group.region);
    if (group.gameCode) size.gameCodes.add(group.gameCode);
    if (group.version) size.versions.add(group.version);
  }
  return [...sizes.values()];
}
