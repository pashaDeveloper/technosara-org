function matches(a, b) {
  if (Math.abs(a.ratio / b.ratio - 1) > 0.005 || a.rgb.length !== b.rgb.length) return false;
  // Allow compression noise, but reject localized changes such as a new HUD.
  let total = 0;
  for (let i = 0; i < a.rgb.length; i++) {
    const delta = Math.abs(a.rgb.charCodeAt(i) - b.rgb.charCodeAt(i));
    if (delta > 16) return false;
    total += delta;
    if (total > a.rgb.length * 1.5) return false;
  }
  return true;
}

export function uniqueScreenshots(rows, samples) {
  const seen = new Set();
  const kept = [];
  return rows.filter(({ url }) => {
    if (!url) return true;
    if (seen.has(url)) return false;
    seen.add(url);
    const sample = samples.get(url);
    if (!sample) return true;
    const candidate = { ratio: sample.ratio, rgb: atob(sample.pixels) };
    if (kept.some(other => matches(candidate, other))) return false;
    kept.push(candidate);
    return true;
  });
}
