import { apiUrl } from '../../utils/apiUrl.js';

export function displayMissionImage(url) {
  if (typeof url !== 'string') return '';
  if (/^https:\/\/static\.wikia\.nocookie\.net\/[a-z][a-z0-9-]{0,62}\/images\//.test(url)) {
    return apiUrl('/games/missions/source/image?url=' + encodeURIComponent(url));
  }
  return /^https:\/\/www\.powerpyx\.com\/wp-content\/uploads\//.test(url) ||
    /^https:\/\/www\.gamepressure\.com\/[a-z0-9-]+\/gfx\/word\//.test(url) ||
    /^https:\/\/gta\.wiki\/images\//.test(url) ||
    /^https:\/\/outlawdb\.com\/i\/1920\/img\/rdr2\/mission\/[a-z0-9-]+\/1\.webp$/.test(url) ||
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) ? url : '';
}
