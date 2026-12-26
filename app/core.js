/* The sample pool: list format, checksums and audio conversion. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.P6 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PAGE = 0x1000, PAGES = 6096, FLAG = 0x4000, PADS = 48, RATE = 44100, UNIT = 0x10000;
  const MAGIC = 'P6POOL01', VERSION = 2, LIST_SIZE = 0xe000, OFF_FOLDERS = 0x1000, OFF_TREE = 0x1400, OFF_SAMPLES = 0x2000, ENTRY = 48;
  const MAX_FOLDERS = 128, MAX_SAMPLES = 1024, MAX_BYTES = 0x300000;

  const padName = (i) => 'ABCDEFGH'[Math.floor(i / 6)] + '-' + (i % 6 + 1);
  const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const CRC = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k += 1) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i += 1) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  }
  const ascii = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_');
  const code4 = (s) => (ascii(s).toUpperCase().replace(/[^A-Z0-9_-]/g, '') + '    ').slice(0, 4);
  function putStr(buf, off, s, n) { for (let i = 0; i < n; i += 1) buf[off + i] = i < s.length ? s.charCodeAt(i) : 0; }
  function getStr(buf, off, n) {
    let s = '';
    for (let i = 0; i < n && buf[off + i]; i += 1) s += String.fromCharCode(buf[off + i]);
    return s;
  }
  const pagesOf = (len) => Math.floor(len / PAGE) + 1;
  const pages = (s) => s.chs * pagesOf(s.len);
  const start = (s) => s.top - FLAG;

  function folderIndex(st, name) {
    const c = code4(name);
    let i = st.folders.indexOf(c);
    if (i < 0) {
      if (st.folders.length >= MAX_FOLDERS) throw new Error(`${MAX_FOLDERS} folders at most`);
      st.folders.push(c); i = st.folders.length - 1;
    }
    return i;
  }
  function uniqueCode(st, folder, name, except) {
    const used = new Set(st.samples.filter((s) => s.folder === folder && s !== except).map((s) => s.code));
    const c = code4(name.replace(/\s/g, '')).trim() || 'SMP';
    if (!used.has(c.padEnd(4))) return c.padEnd(4);
    for (let n = 1; n < 1000; n += 1) {
      const t = String(n), x = (c.slice(0, 4 - t.length) + t).padEnd(4);
      if (!used.has(x)) return x;
    }
    return c.padEnd(4);
  }

  function encode(channels, rate) {
    const frames = channels[0].length, len = frames * 2;
    if (!frames) throw new Error('the audio is empty');
    if (len > MAX_BYTES) throw new Error(`too long: at that quality the P-6 takes up to ${Math.floor(MAX_BYTES / 2 / rate)} s`);
    const size = pagesOf(len) * PAGE, raw = new Uint8Array(size * channels.length).fill(0xff), v = view(raw), pure = new Uint8Array(len * channels.length);
    channels.forEach((ch, c) => {
      for (let i = 0; i < frames; i += 1) v.setInt16(c * size + i * 2, Math.max(-32768, Math.min(32767, Math.round(ch[i] * 32768))), true);
      pure.set(raw.subarray(c * size, c * size + len), c * len);
    });
    return { chs: channels.length, rate, len, used: Math.ceil(len / UNIT), raw, crc: crc32(pure) };
  }

  function fromPcm({ chs, rate, len, pcm }) {
    const size = pagesOf(len) * PAGE, raw = new Uint8Array(size * chs).fill(0xff); for (let c = 0; c < chs; c += 1) raw.set(pcm.subarray(c * len, (c + 1) * len), c * size);
    return { chs, rate, len, used: Math.ceil(len / UNIT), raw, crc: crc32(pcm) };
  }

  const TREE = 'P6TREE01';
  function packCatalog(folders, samples, parents = []) {
    const b = new Uint8Array(LIST_SIZE).fill(0xff), v = view(b);
    let n = 0;
    if (!folders.length || folders.length > MAX_FOLDERS) throw new Error(`There must be between 1 and ${MAX_FOLDERS} folders`);
    if (samples.length > MAX_SAMPLES) throw new Error(`${MAX_SAMPLES} samples at most`);
    folders.forEach((name, f) => {
      const list = samples.filter((s) => s.folder === f), o = OFF_FOLDERS + f * 8;
      putStr(b, o, name, 4); v.setUint16(o + 4, n, true); v.setUint16(o + 6, list.length, true);
      for (const s of list) {
        const e = OFF_SAMPLES + n * ENTRY;
        putStr(b, e, s.name, 16); putStr(b, e + 16, s.code, 4);
        b[e + 20] = f; b[e + 21] = 0; b[e + 22] = s.chs; b[e + 23] = s.used;
        v.setUint16(e + 24, s.top, true);
        v.setUint32(e + 28, s.rate, true); v.setUint32(e + 32, s.len, true); v.setUint32(e + 36, s.crc, true);
        n += 1;
      }
    });
    if (n !== samples.length) throw new Error('Some samples have no folder');
    if (parents.some((p) => p >= 0)) {
      if (parents.some((p, f) => p >= f)) throw new Error('The subfolders are out of order');
      putStr(b, OFF_TREE, TREE, 8); folders.forEach((_, f) => { b[OFF_TREE + 8 + f] = parents[f] >= 0 ? parents[f] : 255; });
    }
    putStr(b, 0, MAGIC, 8);
    v.setUint16(8, VERSION, true); v.setUint16(10, ENTRY, true); v.setUint16(12, folders.length, true); v.setUint16(14, n, true);
    v.setUint32(16, OFF_FOLDERS, true); v.setUint32(20, OFF_SAMPLES, true); v.setUint32(24, PAGES, true);
    v.setUint32(28, crc32(b.subarray(OFF_FOLDERS)), true);
    return b;
  }
  function readCatalog(b) {
    if (b.length < LIST_SIZE || getStr(b, 0, 8) !== MAGIC) return null;
    const v = view(b);
    if (v.getUint16(8, true) !== VERSION || v.getUint16(10, true) !== ENTRY || v.getUint32(28, true) !== crc32(b.subarray(OFF_FOLDERS, LIST_SIZE))) return null;
    const folders = [], samples = [], nf = v.getUint16(12, true), ns = v.getUint16(14, true);
    if (nf > MAX_FOLDERS || ns > MAX_SAMPLES) return null;
    for (let f = 0; f < nf; f += 1) folders.push(getStr(b, OFF_FOLDERS + f * 8, 4).padEnd(4));
    for (let i = 0; i < ns; i += 1) {
      const e = OFF_SAMPLES + i * ENTRY;
      const s = { name: getStr(b, e, 16), code: getStr(b, e + 16, 4).padEnd(4), folder: b[e + 20], chs: b[e + 22], used: b[e + 23],
        top: v.getUint16(e + 24, true), rate: v.getUint32(e + 28, true), len: v.getUint32(e + 32, true), crc: v.getUint32(e + 36, true) };
      if (s.folder >= nf || s.chs < 1 || s.chs > 2 || !s.len || s.len > MAX_BYTES || s.used !== Math.ceil(s.len / UNIT) || start(s) < 0 || start(s) + pages(s) > PAGES) return null;
      samples.push(s);
    }
    const tree = getStr(b, OFF_TREE, 8) === TREE, parents = folders.map((_, f) => (tree && b[OFF_TREE + 8 + f] < f ? b[OFF_TREE + 8 + f] : -1));
    return { folders, samples, parents };
  }
  return { PAGE, PAGES, FLAG, PADS, RATE, UNIT, LIST_SIZE, MAX_FOLDERS, MAX_SAMPLES, MAX_BYTES, crc32, code4, ascii, padName, pagesOf, pages, start,
    folderIndex, uniqueCode, encode, fromPcm, packCatalog, readCatalog };
});
