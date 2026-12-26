/* Tables of pad, chop, GRANULAR and effect settings. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Params = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FULL = 0x300000, PAD = {
    1: [1, 1, 0, 1, 0], 2: [2, 1, 0, 2, 0], 3: [3, 1, 0, 1, 0], 4: [4, 4, 0, FULL - 1, 0], 5: [8, 4, 0, FULL, 0], 6: [12, 4, 0, FULL, 0], 7: [16, 1, -24, 24, 0], 8: [17, 1, -100, 100, 0], 9: [18, 1, 0, 100, 0],
    0x0a: [19, 1, 0, 1, 0], 0x0b: [20, 1, 0, 255, 70], 0x0d: [22, 1, 1, 3, 1], 0x0e: [23, 1, 0, 255, 0], 0x0f: [24, 1, 0, 255, 20], 0x10: [25, 1, 0, 255, 255], 0x11: [26, 1, 0, 255, 25], 0x12: [27, 1, 0, 255, 255], 0x13: [28, 1, 0, 255, 0],
    0x14: [29, 1, -100, 100, 0], 0x15: [30, 1, 1, 3, 1], 0x16: [31, 1, 0, 255, 3], 0x17: [32, 1, 0, 255, 0], 0x18: [33, 1, 0, 255, 255], 0x19: [34, 1, 0, 255, 3], 0x1a: [35, 1, 0, 255, 255], 0x1b: [36, 1, 0, 4, 0], 0x1c: [37, 1, 0, 255, 255],
    0x1d: [38, 1, 0, 255, 0], 0x1e: [39, 1, 0, 255, 255], 0x1f: [40, 1, 0, 255, 0], 0x20: [41, 1, 0, 255, 0], 0x21: [42, 1, 0, 1, 1], 0x22: [43, 1, 0, 127, 100], 0x23: [44, 1, 0, 1, 0], 0x24: [45, 1, 0, 127, 64], 0x25: [46, 1, 0, 2, 2],
    0x26: [47, 1, 0, 255, 0], 0x27: [48, 1, 0, 255, 0], 0x2b: [53, 1, 0, 1, 0], 0x2d: [55, 1, 0, 128, 0],
    0x2e: [56, 1, 0, 255, 0], 0x2f: [57, 1, -127, 127, 0], 0x30: [58, 1, -127, 127, 0], 0x31: [59, 1, -127, 127, 0],
    0x32: [60, 1, 0, 4, 0], 0x33: [61, 1, 0, 1, 0], 0x34: [62, 1, 0, 127, 0], 0x35: [63, 1, 0, 7, 0], 0x36: [64, 1, 0, 4, 0], 0x37: [65, 1, 0, 127, 0], 0x38: [66, 1, 0, 1, 0] };
  const GRANULAR = {
    0: [0, 1, 0, 47, 0], 1: [1, 4, 0, FULL - 1, 0], 2: [5, 2, -400, 400, 50], 3: [7, 4, 0, FULL, 1764], 4: [11, 1, 0, 255, 255], 5: [12, 1, 0, 100, 0], 6: [13, 1, 0, 1, 0], 7: [14, 1, 0, 100, 0], 8: [15, 1, 0, 255, 255], 9: [16, 1, -24, 24, 0],
    0x0a: [17, 1, -100, 100, 0], 0x0b: [18, 1, 0, 100, 0], 0x0c: [19, 1, 0, 1, 0], 0x0d: [20, 1, 0, 255, 70], 0x0f: [22, 1, 0, 100, 0], 0x10: [23, 1, 1, 3, 1], 0x11: [24, 1, 0, 255, 0], 0x12: [25, 1, 0, 255, 0], 0x13: [26, 1, 0, 255, 255],
    0x14: [27, 1, 0, 255, 100], 0x15: [28, 1, 0, 255, 255], 0x16: [29, 1, 0, 4, 0], 0x17: [30, 1, 0, 255, 255], 0x18: [31, 1, 0, 255, 0], 0x19: [32, 1, 0, 255, 255], 0x1a: [33, 1, 0, 255, 0], 0x1b: [34, 1, 0, 255, 0], 0x1c: [35, 1, 0, 1, 1],
    0x1d: [36, 1, 0, 127, 100], 0x1e: [37, 1, 0, 3, 3], 0x1f: [38, 1, 0, 127, 64], 0x20: [39, 1, 0, 2, 2], 0x21: [40, 1, 0, 255, 0], 0x22: [41, 1, 0, 255, 0], 0x23: [42, 1, 0, 100, 0], 0x24: [43, 1, 0, 100, 0] };

  const GRAN_DEST = ["Filter","Pan","Vol","Pitch","Position","Size","Density","Speed","Spread","Shape","Reverse","Rate","Volume variation","Grain key tracking","Start","Semitones","Random pitch","Lo-Fi","Resonance","Filter envelope","Filter velocity","Filter key tracking","Attack","Decay","Sustain","Rel.","Amp key tracking","Delay","Reverb","Pan mode","Filter type","Amp shape","Enable Amp","Enable Lo-Fi"];
  for (let id = 0x2e; id <= 0x38; id++) {
    const [offset, bytes, min, max, initial] = PAD[id];
    GRANULAR[id] = [offset + 34, bytes, min, id === 0x36 ? GRAN_DEST.length : max, initial];
  }

  const FX = Object.fromEntries([[1, 1], [255, 174], [255, 255], [255, 136], [2, 0], [17, 12], [14, 14], [1, 0], [255, 0], [6, 4], [255, 200], [255, 255], [100, 20], [17, 12], [14, 13], [10, 10], [1, 1]].map(([max, def], n) => [n, [n, 1, 0, max, def]])), EFFECTS = 49;
  const GRAN = 48, RECORD = 72, GRAN_SIZE = 108, SHORT = 128, MODE = 0xf0;
  const table = (pad) => (pad === GRAN ? GRANULAR : pad === EFFECTS ? FX : PAD), dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const initialized = rec => rec[102] === 0x4e && rec[103] === 0x47;
  function get(t, rec, n) {
    if (t === GRANULAR && n >= 0x2e && !initialized(rec)) return 0;
    const [at, size, min] = t[n]; let v = 0; for (let k = 0; k < size; k += 1) v += rec[at + k] * 2 ** (8 * k); return min < 0 && v >= 2 ** (8 * size - 1) ? v - 2 ** (8 * size) : v; }
  function put(t, rec, n, v) {
    if (t === GRANULAR && n >= 0x2e && !initialized(rec)) {
      rec.fill(0, 90, 101);
      rec.set([0x4e, 0x47], 102);
    }
    const [at, size] = t[n]; for (let k = 0; k < size; k += 1) rec[at + k] = Math.floor(v / 2 ** (8 * k)) & 255; }

  const CROSS = [250, 3000], gain = (n) => (n >= 0 ? 1 + n / 127 : (1 + n / 127) ** 2);
  function eq(low, mid, high) {
    const l = gain(low), m = gain(mid), t = gain(high), mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, mix = (a, x, b, y) => [a * x[0] + b * y[0], a * x[1] + b * y[1]];
    const warp = (f) => Math.tan(Math.PI * f / 44100), halves = (f, c) => { const w = warp(f) / warp(c); return [div([1 - w * w, -w], [1 - w * w, w]), div([1, -w], [1, w])]; };
    return (f) => { const [u, v] = halves(f, CROSS[0]), [p, q] = halves(f, CROSS[1]), y = mix(1, mul(p, mix(l / 2 + (m + t) / 4, u, l / 2 - (m + t) / 4, v)), 1, mul(q, mix((m - t) / 4, u, (t - m) / 4, v))); return 20 * Math.log10(Math.max(1e-6, Math.hypot(...y))); };
  }

  const LFO = { HZ: Array.from({ length: 128 }, (_, i) => (i <= 25 ? 5 + i : Math.round(30 * (1000 / 30) ** ((i - 25) / 102))) / 100), BEATS: [4, 2, 1, 0.5, 0.25, 1.5, 0.75, 1 / 3] };
  const clamp = (t, n, v) => Math.max(t[n][2], Math.min(t[n][3], Math.round(v)));

  const C = { SIZE: 4096, MODE: 16, SEL: 17, NORM: 18, LEN: 28, BASE: 40, CH: 96, ONE: 56, OWN: 53, USED: 3680, CUT: 3744, VER: 4000, MAX: 64 };
  const entry = (img, i) => img.subarray(C.CH + i * C.ONE, C.CH + (i + 1) * C.ONE), used = (img) => Array.from({ length: C.MAX }, (_, i) => i).filter((i) => img[C.USED + i]);
  const cut = (img, i) => dv(img).getUint32(C.CUT + i * 4, true), setCut = (img, i, v) => dv(img).setUint32(C.CUT + i * 4, v, true);
  const part = (rec) => { const v = dv(rec); return { start: v.getUint32(4, true), size: v.getUint32(8, true), loop: v.getUint32(12, true) }; };

  const setPart = (rec, start, size, grow = false) => { const v = dv(rec), old = part(rec); v.setUint32(4, start, true); v.setUint32(8, size, true); if (old.loop > size || (grow && old.loop >= old.size)) v.setUint32(12, size, true); };
  const freeSlot = (img) => { for (let i = 1; i < C.MAX; i += 1) if (!img[C.USED + i]) return i; return -1; };

  function edges(img, i, frames) { const a = cut(img, i); let b = frames; for (const k of used(img)) { const c = cut(img, k); if (c > a && c < b) b = c; } return [a, b]; }

  const owner = (img, at) => used(img).reduce((o, i) => (cut(img, i) <= at && (o < 0 || cut(img, i) >= cut(img, o)) ? i : o), -1);

  function split(old, at, frames) {
    at = Math.round(at); const c = owner(old, at), n = freeSlot(old); if (c < 0 || n < 0) return null; const img = old.slice(), was = entry(img, c), now = entry(img, n), { start, size } = part(was), end = Math.min(frames, start + size), back = was[3] === 1, [a, b] = edges(img, c, frames);
    if (at - a < SHORT || b - at < SHORT) return null; now.set(was);
    if (at > start && at < end) { if (at - start < SHORT || end - at < SHORT) return null; if (back) { setPart(now, start, at - start); setPart(was, at, end - at); setCut(img, n, a); setCut(img, c, at); } else { setPart(now, at, end - at); setPart(was, start, at - start); setCut(img, n, at); } }
    else { if (at >= end) setPart(now, at, b - at, true); else setPart(was, a, at - a); setCut(img, n, at); }
    img[C.USED + n] = 1; img[C.SEL] = n; return { img, chop: n };
  }

  function remove(old, i, frames) {
    const img = old.slice(); if (i === 0) return clear(img); if (!img[C.USED + i]) return null; img[C.USED + i] = 0; const at = cut(img, i), back = entry(img, i)[3] === 1; let prev = -1, next = -1, p = 0, end = frames;
    for (const k of used(img)) { const c = cut(img, k); if (c > at) { if (c < end) { end = c; next = k; } } else if (c >= p) { p = c; prev = k; } }
    const grow = (k, by) => { const r = entry(img, k), v = dv(r), { size, loop } = part(r); v.setUint32(8, size + by, true); if (loop >= size) v.setUint32(12, size + by, true); };
    let to = back && next >= 0 ? next : prev; if (to === next && next >= 0) { setCut(img, to, at); const r = entry(img, to), { start } = part(r); if (start <= end + 2205 && start > at) { dv(r).setUint32(4, at, true); grow(to, start - at); } } else { const r = entry(img, to), { start, size } = part(r); if (start + size + 2205 >= at && end > start + size) grow(to, end - start - size); }
    img[C.SEL] = to; return { img, chop: to };
  }
  function clear(img) { img = img.slice(); img.fill(0, C.USED, C.USED + C.MAX); img[C.USED] = 1; setCut(img, 0, 0); entry(img, 0).set(img.subarray(C.BASE, C.BASE + C.ONE)); img[C.SEL] = 0; return { img, chop: 0 }; }

  function slice(old, points, end) {
    const { img } = clear(old), list = [...new Set(points.map(Math.round))].sort((a, b) => a - b).filter((x, i, l) => (i ? x - l[i - 1] >= SHORT : true) && end - x >= SHORT).slice(0, C.MAX); if (!list.length) return null;
    list.forEach((a, i) => { const r = entry(img, i); r.set(img.subarray(C.BASE, C.BASE + C.ONE)); setPart(r, a, (list[i + 1] || end) - a, true); setCut(img, i, i ? a : 0); img[C.USED + i] = 1; }); return { img, chop: 0 };
  }
  const equal = (start, size, n) => Array.from({ length: n }, (_, i) => start + Math.floor(size * i / n));

  function hits(ch, rate, keen = 1) {
    const n = ch[0].length, hop = Math.max(8, Math.round(rate * 0.003)), m = Math.floor(n / hop), e = new Float32Array(m), out = []; if (m < 4) return [0]; let top = 0;
    for (let k = 0; k < m; k += 1) { let s = 0; for (const c of ch) for (let i = k * hop + 1, q = (k + 1) * hop; i < q; i += 1) { const d = c[i] - c[i - 1] * 0.7; s += d * d; } e[k] = Math.sqrt(s / hop / ch.length); if (e[k] > top) top = e[k]; } if (!top) return [0];
    const jump = [2.8, 1.9, 1.45][keen], least = top * [0.12, 0.05, 0.025][keen], gap = Math.round([0.12, 0.07, 0.045][keen] * rate / hop); let last = -gap;
    for (let k = 0; k < m; k += 1) {
      let was = 0, c = 0; for (let j = Math.max(0, k - 8); j < k; j += 1) { was += e[j]; c += 1; } was = c ? was / c : 0; const peak = Math.max(e[k], e[k + 1] || 0); if (peak < least || peak < was * jump || k - last < gap) continue;
      let f = k * hop; const near = Math.max(0, f - 2 * hop), amp = (i) => ch.reduce((s, x) => s + Math.abs(x[i]), 0), big = Math.max(...Array.from({ length: 2 * hop }, (_, i) => amp(Math.min(n - 1, f + i))));
      let i = Math.min(n - 1, f + hop); while (i > near && amp(i) > big * 0.08) i -= 1; f = i; out.push(f); last = k;
    }
    return out.length ? out : [0];
  }
  return { PAD, GRANULAR, GRAN_DEST, FX, GRAN, EFFECTS, RECORD, GRAN_SIZE, SHORT, MODE, C, table, get, put, clamp, entry, used, cut, setCut, part, setPart, edges, owner, split, remove, clear, slice, equal, hits, eq, CROSS, LFO };
});
