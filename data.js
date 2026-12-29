'use strict';
async function readLevel(file) {
  if (file.size > 8 * 1024 * 1024) throw Error('Choose a level.dat under 8 MB.');
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 31 && bytes[1] === 139) {
    const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader(),
      out = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > 16 * 1024 * 1024) {
        reader.cancel();
        throw Error('Decompressed save is too large.');
      }
      out.push(value);
    }
    bytes = new Uint8Array(await new Blob(out).arrayBuffer());
  }
  const view = new DataView(bytes.buffer),
    dec = new TextDecoder();
  let pos = 0,
    seed = null,
    version = '',
    budget = 300000;
  function take(n) {
    if (n < 0 || pos + n > bytes.length) throw Error('Invalid Java save length.');
    const at = pos;
    pos += n;
    return at;
  }
  const u8 = () => view.getUint8(take(1)),
    length = () => {
      const n = view.getInt32(take(4));
      if (n < 0 || n > 16777216) throw Error('Invalid NBT list.');
      return n;
    };
  const str = () => {
    const n = view.getUint16(take(2));
    return dec.decode(bytes.subarray(take(n), pos));
  };
  function visit(k, path, depth) {
    if (depth > 60 || --budget < 0) throw Error('Save metadata is too complex.');
    if (k === 4) {
      const n = view.getBigInt64(take(8));
      if (path === '/Data/WorldGenSettings/seed' || path === '/Data/RandomSeed') seed = String(n);
      return;
    }
    if (k === 8) {
      const s = str();
      if (path === '/Data/Version/Name') version = s;
      return;
    }
    if (k === 10) {
      for (let j = u8(); j; j = u8()) visit(j, path + '/' + str(), depth + 1);
      return;
    }
    if (k === 9) {
      const type = u8(),
        n = length();
      for (let i = 0; i < n; i++) visit(type, path + '[]', depth + 1);
      return;
    }
    if ([7, 11, 12].includes(k)) {
      take(length() * (k === 7 ? 1 : k === 11 ? 4 : 8));
      return;
    }
    if (k < 1 || k > 6) throw Error('Unsupported NBT type.');
    take([0, 1, 2, 4, 8, 4, 8][k]);
  }
  if (u8() !== 10) throw Error('Choose a Minecraft Java level.dat file.');
  str();
  visit(10, '', 0);
  if (seed === null) throw Error('No Java seed in this file.');
  return { seed, version };
}
function saveAs(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function validateNotes(data) {
  if (!Array.isArray(data) || data.length > 300)
    throw Error('Expected a Seed Master library of up to 300 worlds.');
  const valid = (p) =>
    Number.isInteger(p.x) && Number.isInteger(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= E.LIMIT;
  const name = (s) => typeof s === 'string' && s.length <= 80;
  for (const r of data) {
    E.validateWorld(r.w);
    if (
      !name(r.name) ||
      !Array.isArray(r.notes) ||
      r.notes.length > 500 ||
      !Array.isArray(r.done) ||
      r.done.length > 5000 ||
      r.done.some((x) => typeof x !== 'string' || !/^\d+@-?\d+,-?\d+$/.test(x))
    )
      throw Error('Invalid saved world.');
    for (const n of r.notes)
      if (
        !name(n.name) ||
        !/^#[a-f0-9]{6}$/i.test(n.color) ||
        !Array.isArray(n.pts) ||
        n.pts.length > 200 ||
        !n.pts.length ||
        !n.pts.every(valid)
      )
        throw Error('Invalid marker or area.');
  }
  return data;
}
if (typeof module !== 'undefined') module.exports = { readLevel, validateNotes };
