export function asArray(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function imageUrl(value) {
  const source = typeof value === "string" ? value : value?.url || value?.image || value?.src;
  if (typeof source !== "string") return "";
  try {
    const url = new URL(source, "https://example.invalid");
    if (url.origin === "https://example.invalid" && source.startsWith("/")) return url.pathname + url.search;
    return /^https?:\/\//i.test(source) ? url.href : "";
  } catch {
    return "";
  }
}

export function smallImage(src) {
  if (!src || !/^https:\/\//i.test(src)) return "";
  try {
    const url = new URL(src);
    if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/image/upload/")) {
      return src.replace("/image/upload/", "/image/upload/c_limit,w_40,h_40,q_35,f_webp/");
    }
    if ((url.hostname.endsWith(".arvanstorage.ir") && url.pathname.includes("/game/")) ||
        (url.hostname === "img.gamebrain.co" && url.pathname.startsWith("/games/"))) {
      const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");
      return api + "/games/image-preview?url=" + encodeURIComponent(src);
    }
    if (["store-images.s-microsoft.com", "store-images.microsoft.com"].includes(url.hostname)) {
      url.searchParams.set("w", "48");
      url.searchParams.set("h", "48");
      return url.href;
    }
  } catch {}
  return "";
}

export function gameImage(value, fallback, metadata) {
  const src = imageUrl(value?.high_quality) || imageUrl(value) || imageUrl(value?.low_quality);
  const embedded = [value?.blurDataURL, metadata?.blurDataURL, value?.preview_url, metadata?.preview_url]
    .find(url => typeof url === "string" && /^data:image\/(?:webp|jpe?g|png);base64,/i.test(url));
  const preview = embedded || [value?.thumbnail, value?.thumbnail_url, value?.preview, value?.preview_url, value?.low_res, value?.low_quality, metadata?.preview_url, metadata?.thumbnail_url, metadata?.low_quality, metadata?.image_storage?.arvan?.preview, metadata?.image_storage?.cloudinary?.preview, fallback]
      .map(imageUrl).find((url) => url && url !== src);
  return { src, preview };
}

export const formatNumber = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
