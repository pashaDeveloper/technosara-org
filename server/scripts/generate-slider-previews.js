const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

async function generate() {
  const client = path.resolve(__dirname, "../../client/client");
  const { encode } = require(require.resolve("blurhash", { paths: [client] }));
  const art = path.resolve(__dirname, "../assets/slider");
  const images = fs.readdirSync(art).filter(name => /\.(png|webp|jpe?g)$/i.test(name))
    .map(name => ["/api/slider/art/" + name, path.join(art, name)]);
  const local = [
    ...require(path.join(client, "src/components/home/gameSlides.json")).map(item => item.image),
    "/assets/products/gaming/ps5-slim.png",
    "/assets/products/gaming/xbox-series-x.png",
  ];
  for (const url of local) images.push([url, path.join(client, "public", url)]);

  // Pass the public slider endpoint to include the currently published CDN assets.
  for (const endpoint of process.argv[2] ? [process.argv[2], new URL("home-services", process.argv[2])] : []) {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error('Slider HTTP ' + response.status);
    const { slides, items } = await response.json();
    for (const { image } of slides || items) {
      if (!image?.startsWith("https://res.cloudinary.com/")) continue;
      const result = await fetch(image, { redirect: "error", signal: AbortSignal.timeout(20000) });
      if (!result.ok) throw new Error('Image HTTP ' + result.status);
      images.push([image, Buffer.from(await result.arrayBuffer())]);
    }
  }

  const previews = {};
  for (const [url, file] of images) {
    const { data, info: { width, height } } = await sharp(file)
      .resize(64, 64, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = new Uint8ClampedArray(data);
    const hash = encode(pixels, width, height, 5, 4);
    // BlurHash stores RGB only. Keep the silhouette of transparent artwork separately.
    let alpha;
    if (pixels.some((v, i) => i % 4 === 3 && v < 255)) {
      for (let i = 0; i < pixels.length; i += 4) pixels.fill(pixels[i + 3], i, i + 3);
      alpha = encode(pixels, width, height, 5, 4);
    }
    previews[url] = { hash, alpha, width, height };
  }
  fs.writeFileSync(path.join(client, "src/components/home/sliderPreviews.json"), JSON.stringify(previews, null, 2) + "\n");
}

generate().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
