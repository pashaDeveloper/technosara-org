const { normalizePcRequirements } = require('../utils/pcRequirements');
const translator = require('./translation.service');

async function translateNote(text, fetcher) {
  const fps = text.match(/^(\d+)\s*FPS\s*\((\d+x\d+)\)$/i);
  if (fps) return `${fps[1]} فریم بر ثانیه با وضوح ${fps[2]}`;
  const memory = text.match(/^VRAM\s*(\d+)\s*GB$/i);
  if (memory) return `${memory[1]} گیگابایت حافظهٔ گرافیکی`;
  if (/^SSD required\.?$/i.test(text)) return 'استفاده از SSD الزامی است.';
  if (/^SSD recommend(ed)?\.?$/i.test(text)) return 'استفاده از SSD توصیه می‌شود.';
  const { translation } = await translator.translatePersian(text, fetcher, {
    sourceLanguage: 'en', targetLanguage: 'fa', longText: true,
  });
  return translation;
}

async function localizePcNotes(input, fetcher = fetch) {
  const data = normalizePcRequirements(input);
  if (!data) return data;
  const translations = new Map();
  let result = data;
  for (const tier of ['minimum', 'recommended']) {
    const row = data[tier];
    const text = row?.additional_notes?.trim();
    if (!text || row.additional_notes_fa?.trim() || !/[a-z]/i.test(text) || /[آ-ی]/.test(text)) continue;
    // Keep the original and retry on recovery if the translation service is unavailable.
    if (!translations.has(text)) translations.set(text, await translateNote(text, fetcher).catch(() => null));
    const fa = translations.get(text);
    if (fa && fa.length <= 12000 && /[آ-ی]/.test(fa)) {
      result = { ...result, [tier]: { ...row, additional_notes_fa: fa } };
    }
  }
  return result;
}

module.exports = { localizePcNotes };
