const GameDownloadLinks = require('../models/gameDownloadLinks.model');

function parse(value) {
  if (value === undefined) return;
  try {
    const links = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(links) || links.length > 1000) throw new Error();
    const document = new GameDownloadLinks({ links });
    if (document.validateSync(['links'])) throw new Error();
    return document.toObject().links;
  } catch {
    throw Object.assign(new Error('Invalid download links'), { status: 400 });
  }
}

async function save(gameId, links, contentId = null) {
  if (links === undefined) return;
  await GameDownloadLinks.updateOne({ game_id: gameId, content_id: contentId },
    { $set: { links } }, { upsert: true, runValidators: true });
}

function read(gameId) {
  return GameDownloadLinks.find({ game_id: gameId }).lean();
}

function gameLinks(game, record) {
  if (record) return record.links;
  const legacy = [
    ['Xbox', game.xbox_download_links],
    ['PlayStation', game.playstation_download_links],
  ].flatMap(([platform, links]) => (links || '').split(/\r?\n/).map(url => url.trim()).filter(Boolean)
    .map(url => ({ platform, url, provider: 'manual' })));
  return [...(game.download_links || []), ...legacy];
}

module.exports = { parse, save, read, gameLinks };
