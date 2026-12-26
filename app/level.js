/* Mixer levels. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(require('./params.js')); else root.Level = factory(root.Params); })(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  const GAIN = (() => {
    const X = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 127], Y = [0, 0.0511, 0.0985, 0.15, 0.216, 0.3, 0.398, 0.5, 0.607, 0.747, 1, 1.53, 2.64, 4], n = X.length - 1, s = [], m = [];
    for (let i = 0; i < n; i += 1) s.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
    for (let i = 0; i <= n; i += 1) m.push(i === 0 ? s[0] : i === n ? 0.24 : (s[i - 1] * (X[i + 1] - X[i]) + s[i] * (X[i] - X[i - 1])) / (X[i + 1] - X[i - 1]));
    return Array.from({ length: 128 }, (_, v) => { let i = 0; while (i < n - 1 && v > X[i + 1]) i += 1; const w = X[i + 1] - X[i], t = (v - X[i]) / w, u = 1 - t; return Y[i] * u * u * (1 + 2 * t) + m[i] * w * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * w * t * t * u; });
  })();
  const STEP = 64, FALL = 46, HOLD = 900, FLOOR = -99;
  const db = (x) => (x > 1.1e-5 ? 20 * Math.log10(x) : FLOOR), gain = (v) => GAIN[Math.max(0, Math.min(127, Math.round(v)))];

  function place(level) {
    const g = 10 ** (level / 20); if (g >= GAIN[127]) return 1; let a = 0, b = 127; while (b - a > 1) { const m = a + b >> 1; if (GAIN[m] <= g) a = m; else b = m; }
    return (a + (g - GAIN[a]) / (GAIN[b] - GAIN[a])) / 127;
  }

  const side = (x) => Math.min(1, Math.SQRT2 * x), pan = (v) => { const a = (v <= 64 ? v / 128 : 0.5 + (v - 64) / 126) * Math.PI / 2; return v === 64 ? [1, 1] : [side(Math.cos(a)), side(Math.sin(a))]; };

  const time = (v) => (v / 255) ** 2 * 10000;
  function envelope(rec, ms, gran = false) {
    const at = gran ? 0x10 : 0x15, v = (n) => P.get(gran ? P.GRANULAR : P.PAD, rec, n); if (!v(gran ? 0x1c : 0x21)) return 1; const mode = v(at), a = time(v(at + 1)), d = time(v(at + 2)), s = v(at + 3) / 255, r = time(v(at + 4));
    if (mode === 3) ms %= Math.max(20, a + d); if (ms < a) return ms / a; if (ms < a + d) return 1 - (1 - s) * (ms - a) / d; if (mode !== 2) return s;
    return r ? s * Math.max(0, 1 - (ms - a - d) / r) : 0;
  }

  function scan(ch) {
    const n = ch[0].length, m = Math.ceil(n / STEP), sides = ch.slice(0, 2).map((c) => { const o = new Float32Array(m); for (let k = 0; k < m; k += 1) { let t = 0; for (let i = k * STEP, e = Math.min(n, i + STEP); i < e; i += 1) { const v = c[i] < 0 ? -c[i] : c[i]; if (v > t) t = v; } o[k] = t; } return o; });
    return { step: STEP, l: sides[0], r: sides[1] || sides[0] };
  }

  const rough = (peaks, frames) => { const n = peaks.length / 2, o = Float32Array.from({ length: n }, (_, k) => Math.max(-peaks[k * 2], peaks[k * 2 + 1]) / 127); return { step: Math.max(1, frames / n), l: o, r: o }; };

  function between(s, a, b) { let l = 0, r = 0; const n = s.l.length, to = Math.min(n - 1, Math.floor(Math.max(a, b) / s.step)); for (let k = Math.max(0, Math.min(n - 1, Math.floor(Math.min(a, b) / s.step))); k <= to; k += 1) { if (s.l[k] > l) l = s.l[k]; if (s.r[k] > r) r = s.r[k]; } return [l, r]; }

  class Bar {
    constructor() { this.l = this.r = FLOOR; this.when = 0; this.at = null; this.loose = -1e9; this.clear(); }

    clear() { this.hold = this.top = this.topL = this.topR = FLOOR; }

    restart(now) { this.clear(); this.loose = now + 400; }

    still() { this.l = this.r = this.hold = FLOOR; this.at = null; }

    feed(x, now) {
      const dt = this.at === null ? 0 : Math.min(0.1, (now - this.at) / 1000), l = x ? db(x[0]) : FLOOR, r = x ? db(x[1]) : FLOOR, peak = Math.max(l, r); this.at = now;
      this.l = Math.max(l, this.l - FALL * dt, FLOOR); this.r = Math.max(r, this.r - FALL * dt, FLOOR); if (peak > FLOOR && peak >= this.hold) { this.hold = peak; this.when = now; } else if (now - this.when > HOLD) this.hold = Math.max(FLOOR, this.hold - FALL * 0.7 * dt); if (now < this.loose) { this.top = peak; this.topL = l; this.topR = r; } else { if (peak > this.top) this.top = peak; if (l > this.topL) this.topL = l; if (r > this.topR) this.topR = r; }
      const moves = !!x || this.l > -60 || this.r > -60 || this.hold > -60; if (!moves) { this.l = this.r = this.hold = FLOOR; this.at = null; } return moves;
    }
  }

  const most = (a, b) => (!a ? b : !b ? a : Array.from({ length: Math.max(a.length, b.length) }, (_, i) => Math.max(a[i] || 0, b[i] || 0)));

  const heard = (x) => { if (!x || x.length < 3) return null; const top = Math.max(x[0], x[1]); return top ? [x[2] * x[0] / top, x[2] * x[1] / top] : [0, 0]; };
  function join(a, b) { const pads = new Map(a.pads); for (const [p, x] of b.pads) pads.set(p, most(pads.get(p), x)); return { ...b, pads, delay: most(a.delay, b.delay), reverb: most(a.reverb, b.reverb), mix: most(a.mix, b.mix), out: most(a.out, b.out) }; }

  const common = (n, l) => (n === 0x24 ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : Math.max(...l));
  const near = (g) => { let k = 0; for (let v = 1; v < 128; v += 1) if (Math.abs(GAIN[v] - g) < Math.abs(GAIN[k] - g)) k = v; return k; };
  function shift(n, base, ref, to) { if (to === ref) return base.slice(); if (n === 0x22 && ref) return base.map((v) => (v === ref ? to : near(GAIN[v] * GAIN[to] / GAIN[ref]))); const max = P.PAD[n][3]; return base.map((v) => Math.max(0, Math.min(max, v + to - ref))); }
  return { join, heard, common, shift, GAIN, FLOOR, db, gain, place, pan, envelope, scan, rough, between, Bar };
});
