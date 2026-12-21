const gameWikis = [
  [/^dying light\b/, 'dyinglight', 'Dying Light Wiki'],
  [/^borderlands\b/, 'borderlands', 'Borderlands Wiki'],
  [/^elden ring\b/, 'eldenring', 'Elden Ring Wiki'],
  [/^call of duty\b/, 'callofduty', 'Call of Duty Wiki'],
  [/^metal gear\b/, 'metalgear', 'Metal Gear Wiki'],
  [/^uncharted\b/, 'uncharted', 'Uncharted Wiki'],
  [/^nba 2k\b|^nba 2k\d/, 'nba2k', 'NBA 2K Wiki'],
  [/^tekken(?:\b|\d)/, 'tekken', 'Tekken Wiki'],
  [/^street fighter(?:\b|\d)/, 'streetfighter', 'Street Fighter Wiki'],
  [/^mortal kombat(?:\b|\d)/, 'mortalkombat', 'Mortal Kombat Wiki'],
  [/^soulcalibur\b/, 'soulcalibur', 'Soulcalibur Wiki'],
  [/^dead or alive\b/, 'deadoralive', 'Dead or Alive Wiki'],
  [/^(?:the )?witcher\b/, 'witcher', 'Witcher Wiki'],
  [/^red dead redemption\b/, 'reddead', 'Red Dead Wiki'],
  [/^ghost of (?:tsushima|yotei)\b/, 'ghostfranchise', 'Ghost Wiki'],
  [/^far\s*cry\b/, 'farcry', 'Far Cry Wiki'],
  [/^(?:resident evil|biohazard)\b/, 'residentevil', 'Resident Evil Wiki'],
  [/^(?:the )?last of us\b/, 'thelastofus', 'The Last of Us Wiki'],
  [/^god of war\b/, 'godofwar', 'God of War Wiki'],
  [/^assassin\s*s creed\b/, 'assassinscreed', 'Assassin’s Creed Wiki'],
  [/^cyberpunk\b/, 'cyberpunk', 'Cyberpunk Wiki'],
  [/^fallout\b/, 'fallout', 'Fallout Wiki'],
  [/^halo\b/, 'halo', 'Halo Wiki'],
];

const fandomCommunities = new Map([
  ...gameWikis.map(([, community]) => [community, community]),
  ['reddeadredemption', 'reddead'],
  ['ghostoftsushima', 'ghostfranchise'],
  ['mkwikia', 'mortalkombat'],
]);

const storedImageUrl = new RegExp(
  '^https://(?:commons\\.wikimedia\\.org/wiki/Special:FilePath/|upload\\.wikimedia\\.org/wikipedia/commons/|' +
  'drop-assets\\.ea\\.com/images/|www\\.thesmackdownhotel\\.com/images/|' +
  'gta\\.wiki/images/|static\\.wikia\\.nocookie\\.net/[a-z][a-z0-9-]{0,62}/images/|res\\.cloudinary\\.com/[^/]+/image/upload/)',
);

function fandomImage(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== 'https://static.wikia.nocookie.net' || url.username || url.password) return null;
  const [, community, section] = url.pathname.split('/');
  const wiki = fandomCommunities.get(community) ||
    (/^[a-z][a-z0-9-]{0,62}$/.test(community) && /^\/[^/]+\/images\/[\da-f]\/[\da-f]{2}\/[^/]+\.(?:jpg|jpeg|webp|png|gif|avif)(?:\/revision\/|$)/i.test(url.pathname) && community);
  if (!wiki || section !== 'images') return null;
  url.searchParams.set('format', 'original');
  return { url, headers: { referer: `https://${wiki}.fandom.com/` } };
}

function characterImageSource(value) {
  const fandom = fandomImage(value);
  if (fandom) return fandom;
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== 'https://www.thesmackdownhotel.com' || url.username || url.password ||
      url.search || url.hash || !/^\/images\/.+\.(?:avif|webp|png|jpe?g)$/i.test(url.pathname)) return null;
  return { url };
}

module.exports = { characterImageSource, fandomImage, gameWikis, storedImageUrl };
