const { fork } = require('node:child_process');
const { existsSync } = require('node:fs');
const { randomUUID, createHash } = require('node:crypto');
const { destination } = require('../scripts/install-story-model.cjs');

const available = () => process.env.STORY_GENERATOR !== 'off' && existsSync(destination);
let worker;
let idle;
let queue = Promise.resolve();
let queued = 0;
const cache = new Map();

// Keep native inference outside the HTTP process and share one memory-mapped model.
function inference(job, signal) {
  signal?.throwIfAborted();
  clearTimeout(idle);
  if (!worker?.connected) {
    worker = fork(require.resolve('./storyGenerator.worker.cjs'), [], { execArgv: [], windowsHide: true });
    worker.on('error', () => { /* An active request also handles this error. */ });
  }
  const child = worker;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(stop, 90000);
    function done(error, result) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      child.off('message', receive);
      child.off('exit', stop);
      child.off('error', stop);
      idle = setTimeout(() => {
        if (worker === child) worker = undefined;
        child.kill();
      }, 300000);
      idle.unref();
      if (error) reject(error);
      else resolve(result);
    }
    function stop() {
      worker = undefined;
      child.kill();
      done(new Error('Local generation interrupted'));
    }
    function receive(message) {
      done(message.error ? new Error(message.error) : null, message.result);
    }
    child.once('message', receive);
    child.once('exit', stop);
    child.once('error', stop);
    signal?.addEventListener('abort', stop, { once: true });
    child.send(job);
  });
}

function generate(job, signal) {
  if (!available()) return Promise.reject(new Error('Local model unavailable'));
  const key = createHash('sha256').update(JSON.stringify(job)).digest('hex');
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (queued >= 4) return Promise.reject(new Error('Local model busy'));
  queued++;
  const result = queue.then(async () => {
    signal?.throwIfAborted();
    if (cache.has(key)) return cache.get(key);
    const output = await inference(job, signal);
    if (cache.size >= 128) cache.delete(cache.keys().next().value);
    cache.set(key, output);
    return output;
  }).finally(() => { queued--; });
  queue = result.catch(() => {});
  return result;
}

function validSummary(value) {
  return typeof value === 'string' && value.length <= 360 && !/[<>{}\n]|https?:|(\S{3,}\s+)\1{2}/i.test(value)
    && (value.match(/\p{Script=Arabic}/gu) || []).length >= 12;
}

function suggestions(names, section) {
  const seen = new Set();
  const rows = [];
  for (const raw of Array.isArray(names) ? names.slice(0, 40) : []) {
    if (typeof raw !== 'string') continue;
    const name = raw.trim();
    const key = name.toLowerCase();
    if (name.length > 100 || !/\p{L}/u.test(name) || /[<>{}\n]|https?:|^(?:none|unknown|n\/a|null|chapter \d+|mission \d+)$/i.test(name)
        || seen.has(key)) continue;
    seen.add(key);
    rows.push(section === 'missions' ? { title: name, order: rows.length + 1 }
      : { name, role: 'character', id: 'manual-' + randomUUID() });
  }
  return rows;
}

async function handler(req, res) {
  const { title, section, description = '', candidates } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 200 ||
      !['missions', 'protagonists'].includes(section) || typeof description !== 'string' || description.length > 6000)
    return res.sendStatus(400);
  if (candidates !== undefined && (!Array.isArray(candidates) || !candidates.length || candidates.length > 24 ||
      candidates.some(name => typeof name !== 'string' || name.length > 80))) return res.sendStatus(400);
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  try {
    const job = candidates ? { title, section, candidates: candidates.map((name, i) => ({ id: String(i), name })) }
      : { title, section, description: description.slice(0, 1700) };
    const result = await generate(job,
      AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]));
    if (candidates) return res.json({ exclude: job.candidates.flatMap(({ id }) =>
      result.exclude.includes(id) ? [Number(id)] : []) });
    const rows = suggestions(result.names, section);
    return res.json({ data: rows.length ? { rows, generated: true, source: 'Qwen3 • پیشنهاد مدل بدون تأیید منبع' } : null });
  } catch {
    if (!res.destroyed) return res.status(503).json({ message: 'مدل مولد محلی در دسترس نیست.' });
  }
}

async function writeDescriptions(context, patches, signal, run = generate, evidence = []) {
  const mission = context.section === 'missions';
  const field = mission ? 'description' : 'description_fa';
  const items = [];
  context.rows.forEach((row, i) => {
    const summarize = ![row[field], patches[i][field]].some(value => /\p{Script=Arabic}/u.test(value || ''));
    const images = (evidence[i]?.images || []).map((url, key) => ({
      key: String(key), filename: url.split(/[?#]/)[0].split('/revision/')[0].split('/').pop().slice(0, 100),
      caption: evidence[i]?.captions?.[key] || undefined,
    }));
    const normalize = value => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const key = normalize(mission ? row.title : row.name);
    const exact = images.filter(item => key.length >= 4 && normalize(item.filename.replace(/\.[^.]+$/, '')) === key);
    if (exact.length === 1) {
      patches[i].imageUrl = evidence[i].images[Number(exact[0].key)];
      images.length = 0;
    } else if (images.length === 1) images.length = 0;
    if (!summarize && !images.length) return;
    const source = evidence[i]?.source || row.description || '';
    items.push({ id: String(i), name: (mission ? row.title : row.name).slice(0, 130),
      source: source.slice(0, summarize ? 350 : 100), summarize, images });
  });
  if (!items.length) return;
  const result = await run({ title: context.title, section: context.section, items }, signal);
  for (const { id, source, images, summarize } of items) {
    const selection = result?.[id]?.image;
    if (selection === 'none' && !evidence[id]?.lead) delete patches[id].imageUrl;
    else if (images.some(choice => choice.key === selection)) patches[id].imageUrl = evidence[id].images[Number(selection)];
    if (!summarize) continue;
    const summary = result?.[id]?.summary?.trim?.();
    if (!validSummary(summary)) continue;
    if (source && /\p{Script=Arabic}/u.test(source) && summary.length < source.length / 4) continue;
    patches[id][field] = summary;
    patches[id].generated = true;
    if (!source) patches[id].unverified = true;
  }
}

module.exports = { available, generate, handler, suggestions, validSummary, writeDescriptions };
