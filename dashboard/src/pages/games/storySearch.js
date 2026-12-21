const key = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function searchAliases(title, alternatives = []) {
  const base = title.replace(/\s+[-–:]?\s*(?:remastered|(?:standard|deluxe|ultimate|definitive|gold|complete|game of the year) edition)$/i, '').trim();
  const aliases = [base, ...alternatives].filter(name => typeof name === 'string' && name.trim() &&
    name.length <= 200 && name !== title && !/^[A-Z\d]{1,5}$/.test(name.replace(/\s/g, '')) &&
    (name.match(/\d+/g) || []).join() === (title.match(/\d+/g) || []).join());
  return [...new Set(aliases)].slice(0, 3);
}

export function missingStoryRows(section, existing = [], suggestions) {
  const missions = section === 'missions';
  const identity = row => key(missions ? row.title : row.name);
  const names = new Set(existing.map(identity));
  const ids = new Set(existing.map(row => missions ? row.sourcePage : row.id).filter(Boolean));
  return suggestions.filter(row => {
    const id = missions ? row.sourcePage : row.id;
    const name = identity(row);
    if (!name || names.has(name) || ids.has(id)) return false;
    names.add(name);
    if (id) ids.add(id);
    return true;
  });
}

export function storyDescription(section, row) {
  const text = section === 'missions' ? row.description : row.description_fa;
  return /\p{Script=Arabic}/u.test(text || '') ? text : '';
}

export async function reviewStoryRows(section, rows, review) {
  const kept = [];
  for (let start = 0; start < rows.length; start += 24) {
    const batch = rows.slice(start, start + 24);
    const names = batch.map(row => (section === 'missions' ? row.title : row.name).slice(0, 80));
    const { exclude } = await review(names);
    kept.push(...batch.filter((_, i) => !exclude.includes(i)));
  }
  return kept;
}

export function storyFormRows(rows) {
  return rows.map(({ generated, unverified, ...row }) => row);
}

export function storyMatch(section, list, row) {
  const [id, name] = section === 'missions' ? ['sourcePage', 'title'] : ['id', 'name'];
  return list.find(item => row[id] && item[id] === row[id]) ||
    list.find(item => key(item[name]) === key(row[name]));
}

export function fillStoryRow(section, current, suggestion) {
  if (!suggestion) return current;
  const field = section === 'missions' ? 'description' : 'description_fa';
  const next = { ...current };
  if (!current.imageUrl && suggestion.imageUrl) next.imageUrl = suggestion.imageUrl;
  if (!storyDescription(section, current) && storyDescription(section, suggestion)) next[field] = suggestion[field];
  return next;
}

export function mergeStoryRows(section, existing, suggestions) {
  const updated = existing.map(row => fillStoryRow(section, row, storyMatch(section, suggestions, row)));
  const additions = missingStoryRows(section, existing, suggestions);
  if (section !== 'missions') return [...updated, ...additions];
  const last = Math.max(existing.length, ...existing.map(row => Number(row.order) || 0));
  return [...updated, ...additions.map((row, i) => ({ ...row, order: last + i + 1 }))];
}
