import localCards from "./cardImages.json";

export function displayImage(src, width = 448) {
  if (typeof src !== "string") return src;
  if (Object.hasOwn(localCards, src)) return localCards[src];
  if (src.startsWith("https://res.cloudinary.com/") && /\/image\/upload\/v\d+\//.test(src)) {
    return src.replace("/image/upload/", "/image/upload/c_limit,w_" + width + ",q_auto:good,f_webp/");
  }
  if (/^https:\/\/store-images\.(s-)?microsoft\.com\//.test(src)) {
    const url = new URL(src);
    url.searchParams.set("w", width);
    url.searchParams.set("h", width);
    return url.href;
  }
  return src;
}
