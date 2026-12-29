import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const src = path.resolve(process.argv[2]);
const list = [
  'finders',
  'generator',
  'layers',
  'biomenoise',
  'biomes',
  'noise',
  'terrainnoise',
  'util',
  'sin',
  'carver',
  'features/end_city',
  'features/fortress',
  'features/mineshaft',
  'features/ocean_ruin',
  'features/stronghold',
  'features/abandoned_camp',
  'features/village',
];
const inputs = list.map((x) => x + '.c');
const hash = {};
for (const f of fs
  .readdirSync(src, { recursive: true })
  .filter((f) => !f.startsWith('.') && (/\.h$/.test(f) || inputs.includes(f)))
  .sort())
  hash[f] = createHash('sha256')
    .update(fs.readFileSync(path.join(src, f)))
    .digest('hex');
const lock = 'tools/features-lock.json';
if (process.argv.includes('--pin')) fs.writeFileSync(lock, JSON.stringify(hash, null, 2) + '\n');
if (JSON.stringify(hash) !== JSON.stringify(JSON.parse(fs.readFileSync(lock))))
  throw Error('Check Cubiomes source version');
const zig = process.env.ZIG || 'zig';
if (execFileSync(zig, ['version'], { encoding: 'utf8' }).trim() !== '0.13.0')
  throw Error('Use Zig 0.13.0');
const output = 'dist/features.wasm';
execFileSync(
  zig,
  [
    'cc',
    '-target',
    'wasm32-wasi',
    '-mexec-model=reactor',
    '-O3',
    '-g0',
    '-Wl,--strip-all',
    '-DNDEBUG',
    '-ffp-contract=off',
    '-fwrapv',
    '-fno-sanitize=all',
    '-mbulk-memory',
    '-ffunction-sections',
    '-I',
    src,
    'tools/features.c',
    ...inputs.map((f) => path.join(src, f)),
    '-Wl,--max-memory=0x1000000',
    '-Wl,-z,stack-size=2097152',
    ...['init_world', 'point', 'slime', 'sample_layer', 'spacing', 'room'].map(
      (x) => '-Wl,--export=' + x,
    ),
    '-o',
    output,
  ],
  { stdio: 'inherit' },
);
const module = new WebAssembly.Module(fs.readFileSync(output));
if (WebAssembly.Module.customSections(module, '.debug_info').length)
  throw Error('Debug symbols remain in the output.');
console.log(WebAssembly.Module.imports(module));
