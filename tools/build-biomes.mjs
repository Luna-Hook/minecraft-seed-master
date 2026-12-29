// Rebuild the optional precompiled WebAssembly artifact from a verified checkout.
// Run with Zig 0.13.0. No network requests, game client or local credentials.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('..', import.meta.url));
const pin = JSON.parse(fs.readFileSync(new URL('./cubiomes-lock.json', import.meta.url), 'utf8'));
if (!process.argv[2])
  throw Error('Pass the path to a checkout of ' + pin.url + ' at ' + pin.revision + '.');
const engine = path.resolve(process.argv[2]);
const zig = process.env.ZIG || 'zig';
const version = execFileSync(zig, ['version'], { encoding: 'utf8' }).trim();
if (version !== '0.13.0') throw Error('Reproducible builds require Zig 0.13.0.');
const lib =
  process.env.ZIG_LIB_DIR || JSON.parse(execFileSync(zig, ['env'], { encoding: 'utf8' })).lib_dir;
const includes = path.resolve(lib, 'libc/include');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'blockview-wasm-'));
const sha = (data) => createHash('sha256').update(data).digest('hex');
const run = (args) =>
  execFileSync(zig, args, {
    stdio: 'inherit',
    env: {
      ...process.env,
      ZIG_GLOBAL_CACHE_DIR: path.join(temp, 'cache'),
      ZIG_LOCAL_CACHE_DIR: path.join(temp, 'local'),
    },
  });
try {
  for (const [name, expected] of Object.entries(pin.files)) {
    const bytes = fs.readFileSync(path.join(engine, name));
    if (sha(bytes) !== expected)
      throw Error('Unexpected contents in ' + name + '. Check the pinned revision and LF endings.');
    const dest = path.join(temp, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes);
  }
  // End island weights are calculated as positive floats. A 32-bit cast
  // overflows near the world edge. Preserve the whole number before modulo.
  const pathC = path.join(temp, 'biomenoise.c');
  const code = fs.readFileSync(pathC, 'utf8');
  const weight = 'v = (unsigned int)(\n                        fabsf((float)rx)';
  if (code.split(weight).length !== 3) throw Error('Unexpected End island calculation.');
  fs.writeFileSync(pathC, code.replaceAll(weight, weight.replace('unsigned int', 'uint64_t')));
  fs.copyFileSync(path.join(root, 'tools/seed.c'), path.join(temp, 'seed.c'));
  const objects = [];
  for (const name of ['seed', 'noise', 'biomes', 'layers', 'biomenoise']) {
    const object = path.join(temp, name + '.o');
    run([
      'cc',
      '-target',
      'wasm32-wasi',
      '-O3',
      '-ffp-contract=off',
      '-fwrapv',
      '-fno-sanitize=all',
      '-mbulk-memory',
      '-nostdlib',
      '-isystem',
      path.join(includes, 'wasm-wasi-musl'),
      '-isystem',
      path.join(includes, 'generic-musl'),
      '-I',
      temp,
      '-c',
      path.join(temp, name + '.c'),
      '-o',
      object,
    ]);
    objects.push(object);
  }
  const target = path.join(temp, 'biomes.wasm');
  run([
    'wasm-ld',
    '--no-entry',
    '--strip-all',
    '--export=configure',
    '--export=tile',
    '--export=quart',
    '--initial-memory=4194304',
    '--max-memory=4194304',
    '-z',
    'stack-size=524288',
    ...objects,
    '-o',
    target,
  ]);
  const bytes = fs.readFileSync(target);
  const module = new WebAssembly.Module(bytes);
  if (WebAssembly.Module.imports(module).length) throw Error('Unexpected host dependency.');
  const output = path.join(root, 'dist/biomes.wasm');
  if (process.argv.includes('--check')) {
    if (!fs.readFileSync(output).equals(bytes))
      throw Error('The bundled module does not match this build.');
  } else fs.writeFileSync(output, bytes);
  console.log(sha(bytes) + '  dist/biomes.wasm');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
