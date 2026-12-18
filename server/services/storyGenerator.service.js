const { fork } = require('node:child_process');
const { existsSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { destination } = require('../scripts/install-story-model.cjs');

const available = () => process.env.STORY_GENERATOR !== 'off' && existsSync(destination);
let worker;
let idle;
let queue = Promise.resolve();
let queued = 0;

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
      idle = setTimeout(() => child.kill(), 90000);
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
  if (!available() || queued >= 4) return Promise.reject(new Error('Local model unavailable'));
  queued++;
  const result = queue.then(() => inference(job, signal)).finally(() => { queued--; });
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
  const { title, section, description = '' } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 200 ||
      !['missions', 'protagonists'].includes(section) || typeof description !== 'string' || description.length > 6000)
    return res.sendStatus(400);
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  try {
    const result = await generate({ title, section, description: description.slice(0, 1700) },
      AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]));
    const rows = suggestions(result.names, section);
    return res.json({ data: rows.length ? { rows, generated: true, source: 'Qwen3 • پیشنهاد مدل بدون تأیید منبع' } : null });
  } catch {
    if (!res.destroyed) return res.status(503).json({ message: 'مدل مولد محلی در دسترس نیست.' });
  }
}

async function writeDescriptions(context, patches, signal, run = generate) {
  const mission = context.section === 'missions';
  const field = mission ? 'description' : 'description_fa';
  const items = [];
  context.rows.forEach((row, i) => {
    if (row[field] && /\p{Script=Arabic}/u.test(row[field])) return;
    const source = patches[i][field] || row.description || '';
    items.push({ id: String(i), name: (mission ? row.title : row.name).slice(0, 130), source: source.slice(0, 350) });
  });
  if (!items.length) return;
  const result = await run({ title: context.title, section: context.section, items }, signal);
  for (const { id, source } of items) {
    const summary = result?.[id]?.trim?.();
    if (!validSummary(summary)) continue;
    if (source && /\p{Script=Arabic}/u.test(source) && summary.length < source.length / 4) continue;
    patches[id][field] = summary;
    patches[id].generated = true;
    if (!source) patches[id].unverified = true;
  }
}

module.exports = { available, generate, handler, suggestions, validSummary, writeDescriptions };
