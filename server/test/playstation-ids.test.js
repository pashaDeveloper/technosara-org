const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../models/game.model');
const { lookup } = require('../services/psxhub.service');

test('PlayStation product IDs survive model serialization and hydration', () => {
  for (const id of ['BLES12345', 'BLUS12345', 'BCES12345', 'BCUS12345', 'BLJM12345',
    'NPUB12345', 'NPEB12345', 'EP1234-NPEB12345_00-ABCDEFGHIJKLMNOP', 'CUSA12345', 'PPSA12345_00']) {
    const game = new Game({ playstation_product_id: ' ' + id.toLowerCase() + ' ' });
    assert.ifError(game.validateSync(['playstation_product_id']));
    assert.equal(Game.hydrate(game.toObject()).playstation_product_id, id);
  }
  for (const id of ['BLES1234', 'BLES123456', 'XXXX12345', '9NH18TKPS522']) {
    assert.ok(new Game({ playstation_product_id: id }).validateSync(['playstation_product_id']));
  }
});

test('PS3 downloads retain the title ID', async () => {
  const { downloads } = await lookup('Sample', async () => Response.json({
    games: [{ title: 'Sample', console: 'PS3', gameTitle: 'BLES12345',
      latestVersionPieces: [{ url: 'https://example.dl.playstation.net/game.pkg' }] }]
  }));
  assert.equal(downloads[0].gameCode, 'BLES12345');
});
