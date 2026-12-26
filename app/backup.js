/* Backup files: a ZIP with WAV files and pool.json. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.Backup = factory(root.P6);
})(typeof self !== 'undefined' ? self : this, function (P6) {
  'use strict';
  const KIND = 'pool-p6', VERSION = 1, INDEX = 'pool.json', text = new TextEncoder(), dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const bad = (t) => new Error(`That backup can’t be used: ${t}`);

  function wav({ chs, rate, pcm }) {
    const len = pcm.length / chs, b = new Uint8Array(44 + pcm.length), v = dv(b), put = (o, t) => b.set(text.encode(t), o);
    put(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, chs, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2 * chs, true); v.setUint16(32, 2 * chs, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, pcm.length, true);
    if (chs === 1) b.set(pcm, 44); else for (let i = 0, o = 44; i < len; i += 2) for (let c = 0; c < chs; c += 1, o += 2) { b[o] = pcm[c * len + i]; b[o + 1] = pcm[c * len + i + 1]; }
    return b;
  }
  function unwav(b, chs) {
    const n = b.length - 44, len = n / chs, pcm = new Uint8Array(Math.max(0, n)); if (n <= 0 || len % 2) return pcm;
    if (chs === 1) pcm.set(b.subarray(44)); else for (let i = 0, o = 44; i < len; i += 2) for (let c = 0; c < chs; c += 1, o += 2) { pcm[c * len + i] = b[o]; pcm[c * len + i + 1] = b[o + 1]; }
    return pcm;
  }

  const entry = (name, data) => ({ n: text.encode(name), crc: P6.crc32(data), size: data.length, data });

  function zip(files, date = new Date()) {
    const out = [], index = []; let at = 0; const day = (date.getFullYear() - 1980) << 9 | (date.getMonth() + 1) << 5 | date.getDate(), time = date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1;
    const add = (b, size = b.length) => { out.push(b); at += size; };
    for (const { n, crc, size, data } of files) {
      const h = new Uint8Array(30 + n.length), v = dv(h), c = new Uint8Array(46 + n.length), w = dv(c), from = at;
      v.setUint32(0, 0x04034b50, true); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true);
      for (const [x, o] of [[v, 4], [w, 6]]) { x.setUint16(o, 20, true); x.setUint16(o + 2, 0x800, true); x.setUint16(o + 6, time, true); x.setUint16(o + 8, day, true); x.setUint32(o + 10, crc, true); x.setUint32(o + 14, size, true); x.setUint32(o + 18, size, true); x.setUint16(o + 22, n.length, true); }
      w.setUint32(42, from, true); h.set(n, 30); c.set(n, 46); add(h); add(data, size); index.push(c);
    }
    const from = at; for (const c of index) add(c); const e = new Uint8Array(22), v = dv(e); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, at - from, true); v.setUint32(16, from, true); add(e); return out;
  }
  async function inflate(b, size) {
    const r = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = new Uint8Array(size); let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; if (n + value.length > size) throw bad('it’s damaged'); out.set(value, n); n += value.length; } return n === size ? out : null;
  }

  function unzip(b) {
    const v = dv(b), out = new Map(); let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e -= 1;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw bad('it’s not a ZIP file or it’s incomplete');
    try {
      for (let n = v.getUint16(e + 10, true), o = v.getUint32(e + 16, true); n > 0; n -= 1) {
        if (v.getUint32(o, true) !== 0x02014b50) throw bad('it’s damaged');
        const how = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true), small = v.getUint32(o + 20, true), size = v.getUint32(o + 24, true), nl = v.getUint16(o + 28, true), at = v.getUint32(o + 42, true), name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/');
        const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); o += 46 + nl + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
        out.set(name, async () => { const raw = b.subarray(from, from + small), d = how === 0 ? raw : how === 8 ? await inflate(raw, size) : null; if (!d || d.length !== size || P6.crc32(d) !== crc) throw bad(`“${name}” is damaged`); return d; });
      }
    } catch (x) { if (x instanceof RangeError) throw bad('it’s damaged'); throw x; }
    return out;
  }

  const clean = (s) => s.replace(/[<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '').trim() || '_';

  function start({ folders, date = new Date(), pack = (b) => b }) {
    const files = [], used = new Set(), samples = []; const path = (f) => (f < 0 ? '' : path(folders[f].parent) + clean(folders[f].name) + '/');
    function add(s) {
      const base = 'samples/' + path(s.folder) + clean(s.name); let file = base + '.wav'; for (let k = 2; used.has(file.toLowerCase()); k += 1) file = `${base} (${k}).wav`; used.add(file.toLowerCase()); const e = entry(file, wav(s)); e.data = pack(e.data); files.push(e);
      const { name, code, folder, chs, rate, len, crc } = s; samples.push({ name, code, folder, chs, rate, len, crc, file });
    }
    const b64 = (b) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
    const end = (all) => { const pads = all.map((p) => p && { sample: p.sample, settings: p.settings ? b64(p.settings) : null }); return zip([entry(INDEX, text.encode(JSON.stringify({ kind: KIND, version: VERSION, date: date.toISOString(), folders: folders.map(({ name, parent }) => ({ name, parent })), samples, pads }, null, 1))), ...files], date); };
    return { add, end };
  }

  function make(o) { const b = start(o); o.samples.forEach(b.add); return b.end(o.pads); }

  async function read(bytes, progress = () => {}) {
    const files = unzip(bytes), index = files.get(INDEX); if (!index) throw bad('pool.json is missing'); let o; try { o = JSON.parse(new TextDecoder().decode(await index())); } catch (e) { throw e instanceof SyntaxError ? bad('it’s damaged') : e; }
    if (!o || o.kind !== KIND) throw bad('it’s from another application'); if (o.version !== VERSION) throw bad('it was made by a newer version of this app');
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, F = o.folders, S = o.samples, P = o.pads;
    if (![F, S, P].every(Array.isArray) || !int(F.length, 1, P6.MAX_FOLDERS) || S.length > P6.MAX_SAMPLES || P.length !== P6.PADS || !F.every((f, i) => f && typeof f.name === 'string' && P6.code4(f.name).trim() && int(f.parent, -1, i - 1))) throw bad('data is missing');
    if (!P.every((p) => p === null || (p && int(p.sample, 0, S.length - 1) && (p.settings === null || (typeof p.settings === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(p.settings) && [232, 234, 238, 244, 245, 4330, 4334, 4340, 4341].includes(atob(p.settings).length)))))) throw bad('the pads are damaged');
    const samples = []; let n = 0;
    for (const s of S) {
      if (!s || typeof s.name !== 'string' || typeof s.code !== 'string' || !int(s.folder, 0, F.length - 1) || !int(s.chs, 1, 2) || !int(s.rate, 1, 192000) || !int(s.len, 2, P6.MAX_BYTES) || s.len % 2 || !int(s.crc, 0, 0xffffffff)) throw bad('data is missing');
      const file = files.get(s.file); if (!file) throw bad(`“${s.file}” is missing`); const w = await file(), pcm = unwav(w, s.chs); if (pcm.length !== s.len * s.chs || P6.crc32(pcm) !== s.crc) throw bad(`“${s.file}” isn’t the sample that was saved`);
      const code = P6.code4(s.code); samples.push({ name: P6.ascii(s.name).trim() ? P6.ascii(s.name).slice(0, 16) : 'SAMPLE', code: code.trim() ? code : 'SMP ', folder: s.folder, chs: s.chs, rate: s.rate, len: s.len, crc: s.crc, pcm, wav: w }); progress(n += 1, S.length);
    }
    return { date: new Date(o.date), folders: F.map(({ name, parent }) => ({ name, parent })), samples, pads: P };
  }
  return { start, make, read, wav, unwav, zip, unzip };
});
