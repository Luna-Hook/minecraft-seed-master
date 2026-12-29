import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const check = process.argv.includes('--check');
for (const name of fs.readdirSync(dist)) {
  const from = path.join(dist, name), to = path.join(root, name);
  if (!fs.statSync(from).isFile()) throw Error('Unexpected non-file web asset: ' + name);
  if (check) {
    if (!fs.existsSync(to) || !fs.readFileSync(from).equals(fs.readFileSync(to))) throw Error('Pages asset differs: ' + name);
  } else fs.copyFileSync(from, to);
}
console.log(check ? 'Pages assets match dist.' : 'Pages root assets synchronized.');
