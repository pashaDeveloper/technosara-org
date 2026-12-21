const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createHash } = require('node:crypto');
const size = process.env.STORY_MODEL || '4B';
if (!['4B', '1.7B'].includes(size)) throw new Error('STORY_MODEL must be 4B or 1.7B');
const file = `Qwen3-${size}-Q4_K_M.gguf`;
const destination = path.resolve(__dirname, '../.cache', file);
const [revision, digest] = size === '4B'
  ? ['22c9fc8a8c7700b76a1789366280a6a5a1ad1120', 'f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a']
  : ['d7f544eead698dbd1f15126ef60b45a1e1933222', 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897'];
const url = `https://huggingface.co/unsloth/Qwen3-${size}-GGUF/resolve/${revision}/${file}`;

async function verify(filename) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
  if (hash.digest('hex') !== digest) throw new Error('Model checksum mismatch');
}

async function install() {
  if (fs.existsSync(destination)) return verify(destination);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = destination + '.download';
  const response = await fetch(url);
  if (!response.ok) throw new Error('Model download failed: ' + response.status);
  await pipeline(response.body, fs.createWriteStream(temp));
  await verify(temp);
  fs.renameSync(temp, destination);
}

if (require.main === module) install().then(() => console.log('Verified', file)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = { destination };
