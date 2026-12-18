const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createHash } = require('node:crypto');
const file = 'Qwen3-1.7B-Q4_K_M.gguf';
const destination = path.resolve(__dirname, '../.cache', file);
const digest = 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897';
const url = 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/' + file;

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
