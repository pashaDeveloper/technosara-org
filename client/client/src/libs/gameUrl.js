export function gameUrl(game) {
  const suffix = `-${game.id}`;
  const legacySlug = Number.isSafeInteger(game.id) && game.id > 0 && game.slug?.endsWith(suffix);
  const titleSlug = game.title?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  const slug = (legacySlug ? game.slug.slice(0, -suffix.length) : game.slug) || titleSlug || "game";
  return `/game/${encodeURIComponent(slug)}/${encodeURIComponent(game._id)}`;
}
