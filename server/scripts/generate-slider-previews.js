const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

async function generate() {
  const client = path.resolve(__dirname, "../../client/client");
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
  if (process.argv[2]) {
    const response = await fetch(process.argv[2]);
    if (!response.ok) throw new Error('Slider HTTP ' + response.status);
    const { slides } = await response.json();
    for (const { image } of slides) {
      if (!image.startsWith("https://res.cloudinary.com/")) continue;
      const result = await fetch(image, { redirect: "error", signal: AbortSignal.timeout(20000) });
      if (!result.ok) throw new Error('Image HTTP ' + result.status);
      images.push([image, Buffer.from(await result.arrayBuffer())]);
    }
  }

  const previews = {};
  for (const [url, file] of images) {
    const buffer = await sharp(file).resize(16, 16, { fit: "inside" }).webp({ quality: 45 }).toBuffer();
    previews[url] = "data:image/webp;base64," + buffer.toString("base64");
  }
  fs.writeFileSync(path.join(client, "src/components/home/sliderPreviews.json"), JSON.stringify(previews, null, 2) + "\n");
}

generate().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
