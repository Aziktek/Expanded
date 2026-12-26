/* Audio cache, playback and waveforms. */
(function (root) {
  'use strict';
  const PEAKS = 480, DAY = 864e5; let ctx = null, now = null, opening = null;
  const known = new Map(), old = new Set();

  const base = () => opening = opening || new Promise((ok) => {
    try {
      const r = indexedDB.open('pool-p6', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('sound', { keyPath: 'key' }); r.result.createObjectStore('peaks', { keyPath: 'key' }); };
      r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null);
    } catch (e) { ok(null); }
  });
  const memory = new Map();
  async function using(mode, fn) {
    const db = await base(); if (!db) return null;
    return new Promise((ok) => { try { const t = db.transaction(['sound', 'peaks'], mode), out = fn(t); t.oncomplete = () => ok(out && out.result !== undefined ? out.result : null); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } });
  }
  async function loadKnown() { for (const p of (await using('readonly', (t) => t.objectStore('peaks').getAll())) || []) { const fine = p.peaks.length === PEAKS * 2; known.set(p.key, fine ? p.peaks : both(p.peaks)); if (!fine) old.add(p.key); } }

  const both = (l) => { const o = new Int8Array(l.length * 2); l.forEach((x, i) => { o[i * 2 + 1] = x >> 1; o[i * 2] = -(x >> 1); }); return o; };
  async function renew(told) {
    for (const key of [...old]) {
      const x = await recall(key); if (x) { const peaks = peaksOf(channels(x)); known.set(key, peaks); await using('readwrite', (t) => t.objectStore('peaks').put({ key, peaks, at: x.at })); } old.delete(key); if (x) told(key); await new Promise((r) => setTimeout(r, 4));
    }
  }
  const pure = (enc) => { if (enc.pcm) return enc.pcm; const size = enc.raw.length / enc.chs, out = new Uint8Array(enc.len * enc.chs); for (let c = 0; c < enc.chs; c += 1) out.set(enc.raw.subarray(c * size, c * size + enc.len), c * enc.len); return out; };
  async function remember(key, enc) {
    if (known.has(key)) return; const peaks = peaksOf(channels(enc)), sound = { key, chs: enc.chs, rate: enc.rate, len: enc.len, pcm: pure(enc), at: Date.now() }; known.set(key, peaks); memory.set(key, sound);
    if (await using('readwrite', (t) => { t.objectStore('sound').put(sound); return t.objectStore('peaks').put({ key, peaks, at: sound.at }); })) memory.delete(key);
  }
  const recall = async (key) => memory.get(key) || using('readonly', (t) => t.objectStore('sound').get(key));

  const tidy = (keep) => using('readwrite', (t) => { const c = t.objectStore('peaks').openCursor(); c.onsuccess = () => { const p = c.result; if (!p) return; if (!keep.has(p.key) && Date.now() - p.value.at > 30 * DAY) { t.objectStore('sound').delete(p.key); p.delete(); } p.continue(); }; });

  function channels(x) {
    if (x.float) return x.float;
    const b = x.pcm || x.raw, size = x.pcm ? x.len : x.raw.length / x.chs;
    return Array.from({ length: x.chs }, (_, c) => new Int16Array(b.slice(c * size, c * size + x.len).buffer));
  }

  function peaksOf(chs) {
    const n = chs[0].length, out = new Int8Array(PEAKS * 2), full = chs[0] instanceof Int16Array ? 32768 : 1, fit = (v) => Math.max(-127, Math.min(127, Math.round(v / full * 127)));
    for (let k = 0; k < PEAKS; k += 1) { const a = Math.floor(k * n / PEAKS), b = Math.max(a + 1, Math.floor((k + 1) * n / PEAKS)), step = Math.max(1, Math.floor((b - a) / 400)); let lo = Infinity, hi = -Infinity; for (const c of chs) for (let i = a; i < b; i += step) { const v = c[i] || 0; if (v < lo) lo = v; if (v > hi) hi = v; } out[k * 2] = fit(lo); out[k * 2 + 1] = fit(hi); }
    return out;
  }

  function piece(p, a, long) { const m = p.length / 2, o = new Int8Array(p.length); for (let k = 0; k < m; k += 1) { const q = Math.max(0, Math.min(m - 1, Math.floor((a + k / m * long) * m))); o[k * 2] = p[q * 2]; o[k * 2 + 1] = p[q * 2 + 1]; } return o; }

  function stop() { if (!now) return; const n = now; now = null; n.node.onended = null; try { n.node.stop(); } catch (e) {  } n.end(); }

  function toFile(x, name) {
    const chs = channels(x), n = chs[0].length, b = new Uint8Array(44 + n * 2 * x.chs), v = new DataView(b.buffer), text = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
    text(0, 'RIFF'); v.setUint32(4, 36 + n * 2 * x.chs, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, x.chs, true); v.setUint32(24, x.rate, true); v.setUint32(28, x.rate * 2 * x.chs, true); v.setUint16(32, 2 * x.chs, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2 * x.chs, true);
    for (let i = 0; i < n; i += 1) for (let c = 0; c < x.chs; c += 1) v.setInt16(44 + (i * x.chs + c) * 2, chs[c][i], true);
    return new File([b], name + '.wav', { type: 'audio/wav' });
  }

  async function play(x, from, tick, end) {
    stop(); ctx = ctx || new AudioContext(); if (ctx.state === 'suspended') await ctx.resume(); stop();
    const chs = channels(x), n = chs[0].length, b = ctx.createBuffer(x.chs, n, x.rate); chs.forEach((c, i) => { const o = b.getChannelData(i); if (x.float) o.set(c); else for (let k = 0; k < n; k += 1) o[k] = c[k] / 32768; });
    const node = ctx.createBufferSource(), long = n / x.rate, t0 = ctx.currentTime, me = now = { node, end }; node.buffer = b; node.connect(ctx.destination); node.start(0, from * long);
    node.onended = () => { if (now === me) { now = null; end(); } };
    const step = () => { if (now !== me) return; tick(Math.min(1, from + (ctx.currentTime - t0) / long)); requestAnimationFrame(step); }; step();
  }

  function shape(peaks, w, h, n = PEAKS) {
    const m = peaks.length / 2; n = Math.min(n, m); let top = 35; for (const p of peaks) { const v = p < 0 ? -p : p; if (v > top) top = v; } const k = (h / 2 - 1) / top, mid = h / 2, up = [], down = [];
    for (let i = 0; i < n; i += 1) {
      let lo = 0, hi = 0; for (let q = Math.floor(i * m / n), e = Math.max(q + 1, Math.floor((i + 1) * m / n)); q < e; q += 1) { if (peaks[q * 2] < lo) lo = peaks[q * 2]; if (peaks[q * 2 + 1] > hi) hi = peaks[q * 2 + 1]; }
      const x = (n > 1 ? i / (n - 1) * w : 0).toFixed(1); up.push(`${x} ${(mid - Math.max(0.4, hi * k)).toFixed(1)}`); down.push(`${x} ${(mid + Math.max(0.4, -lo * k)).toFixed(1)}`);
    }
    return `M${up.join('L')}L${down.reverse().join('L')}Z`;
  }
  root.Sounds = { known, old, toFile, loadKnown, renew, piece, remember, recall, tidy, channels, peaksOf, shape, play, stop };
})(self);
