const gameWikis = [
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
]);

const storedImageUrl = new RegExp(
  '^https://(?:commons\\.wikimedia\\.org/wiki/Special:FilePath/|upload\\.wikimedia\\.org/wikipedia/commons/|' +
  'gta\\.wiki/images/|static\\.wikia\\.nocookie\\.net/(?:' + [...fandomCommunities.keys()].join('|') +
  ')/images/|res\\.cloudinary\\.com/[^/]+/image/upload/)',
);

function fandomImage(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== 'https://static.wikia.nocookie.net' || url.username || url.password) return null;
  const [, community, section] = url.pathname.split('/');
  const wiki = fandomCommunities.get(community);
  if (!wiki || section !== 'images') return null;
  url.searchParams.set('format', 'original');
  return { url, headers: { referer: `https://${wiki}.fandom.com/` } };
}

module.exports = { fandomImage, gameWikis, storedImageUrl };
