/* P-6 load, from its own measurements. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Effort = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SIZE = 96, VOICES = 16, GRANULAR = 4, GRAINS = 8;
  const FRAME = 2040, CUTS_AT = 0.939;
  const AVERAGE = 450, HOLD = 250, SLOT = 250, SLOTS = 240;
  const bits = (x) => { let n = 0; for (let v = x >>> 0; v; v &= v - 1) n += 1; return n; }, part = (x) => Math.max(0, Math.min(1, x));

  function read(d) {
    if (d.length !== SIZE) return null; const v = new DataView(d.buffer, d.byteOffset, SIZE), w = (i) => v.getUint32(i * 4, true), h = (i) => v.getUint16(i * 2, true);
    return { ms: w(0), cycles: w(1), slept: w(2), naps: w(3), period: w(4) + 1, windows: w(6), peakMs: w(7), used: w(8), total: w(9), usedMax: w(10), grainMask: w(11), voiceMask: w(12), voices: h(26), grains: h(27), voicesMax: h(28), grainsMax: h(29), cut: w(15), peak: w(17), recent: [0, 1, 2, 3].map((i) => ({ pad: d[72 + 2 * i], by: d[73 + 2 * i] })), pads: Array.from(d.subarray(80, 96)) };
  }

  const NOTHING = { cpu: 0, memory: 0, load: 0, cells: Array(VOICES).fill(null), voices: 0, voicesOf: VOICES, grains: Array(GRANULAR).fill(0), granular: 0, granularOf: GRANULAR, cuts: 0, cutting: false, victims: [], top: { cpu: 0, memory: 0, voices: 0, granular: 0 }, seconds: 0, level: 'ok', why: null, empty: true };
  class Effort {
    constructor() { this.forget(); }

    forget() { this.ring = []; this.rough = []; this.clean = -1e9; this.reads = []; this.slots = []; this.last = null; this.state = null; this.clear(0); }

    clear(at = this.last ? this.last.at : 0) { this.since = at; this.cuts = 0; this.victims = []; this.cutAt = -1e9; this.slots = []; this.top = { cpu: 0, memory: 0, voices: 0, granular: 0 }; if (this.state) this.state = this.look(at); }

    pause() { this.last = null; this.ring = []; this.rough = []; this.clean = -1e9; this.reads = []; }

    feed(m, at, noisy = false) {
      const a = this.last; if (a && (at - a.at > 4000 || (m.ms - a.m.ms) >>> 0 > 5000)) this.pause();
      if (a && m.cut < a.m.cut) { this.forget(); this.since = at; }
      if (!this.last && !this.state) this.since = at;
      const before = this.last; if (!before) m = { ...m, voicesMax: m.voices, grainsMax: m.grains, usedMax: m.used };
      this.last = { m, at };
      if (before) { const c = (m.cycles - before.m.cycles) >>> 0, k = { ms: (m.ms - before.m.ms) >>> 0, all: c, slept: Math.min(c, (m.slept - before.m.slept) >>> 0) }, r = noisy ? this.rough : this.ring; if (c) { r.push(k); if (!noisy) { this.clean = at; this.rough = []; } } let n = r.reduce((x, k) => x + k.ms, 0); while (r.length > 1 && n - r[0].ms >= AVERAGE) n -= r.shift().ms; }
      this.reads.push([at, m.usedMax]); while (at - this.reads[0][0] > HOLD) this.reads.shift();
      const cut = before ? m.cut - before.m.cut : 0;
      if (cut > 0) { this.cuts += cut; this.cutAt = at; this.victims.push(...m.recent.slice(0, cut).reverse()); while (this.victims.length > 40) this.victims.shift(); }
      const s = this.look(at); if (!s) return null;
      const n = Math.floor(at / SLOT); let k = this.slots[this.slots.length - 1]; if (!k || k.n !== n) { this.slots.push(k = { n, voices: 0, granular: 0, cuts: 0, cpu: 0 }); while (this.slots[0].n <= n - SLOTS) this.slots.shift(); }
      k.voices = Math.max(k.voices, m.voicesMax, s.voices); k.granular = Math.max(k.granular, Math.ceil(m.grainsMax / GRAINS), s.granular); k.cuts += cut; k.cpu = Math.max(k.cpu, s.cpu);
      return s;
    }
    look(at) {
      const { m } = this.last || {}, busy = at - this.clean > 2000 && this.rough.length > 0, r = busy ? this.rough : this.ring; if (!m || !this.reads.length || (!r.length && !this.state)) return null; const all = r.reduce((x, k) => x + k.all, 0);
      const cpu = r.length ? part(1 - r.reduce((x, k) => x + k.slept, 0) / all) : this.state.cpu, memory = part(Math.max(...this.reads.map((x) => x[1])) / Math.max(FRAME, m.total) / CUTS_AT);
      const cells = Array.from({ length: VOICES }, (_, i) => (m.voiceMask >>> i * 2 & 1 ? { pad: m.pads[i] < 48 ? m.pads[i] : null } : null)), grains = Array.from({ length: GRANULAR }, (_, i) => bits(m.grainMask >>> i * GRAINS & 255));
      const voices = cells.filter(Boolean).length, granular = grains.filter(Boolean).length, t = this.top;
      if (!busy) t.cpu = Math.max(t.cpu, cpu); t.memory = Math.max(t.memory, memory); t.voices = Math.max(t.voices, voices, m.voicesMax); t.granular = Math.max(t.granular, granular, Math.ceil(m.grainsMax / GRAINS));
      const s = { cpu, memory, load: Math.max(cpu, memory), cells, voices, voicesOf: VOICES, grains, granular, granularOf: GRANULAR, cuts: this.cuts, cutting: at - this.cutAt < 2500, victims: this.victims, top: { ...t }, seconds: Math.max(0, at - this.since) / 1000 };
      s.level = s.cutting || memory >= 1 ? 'over' : voices === VOICES || granular === GRANULAR || cpu >= 0.9 || memory >= 0.85 ? 'near' : 'ok';
      s.why = s.cutting ? 'cut' : memory >= 0.85 ? 'memory' : voices === VOICES ? 'voices' : granular === GRANULAR ? 'granular' : cpu >= 0.9 ? 'cpu' : null; return this.state = s;
    }

    history(at) { const n = Math.floor(at / SLOT), o = Array(SLOTS).fill(null); for (const k of this.slots) if (n - k.n < SLOTS && k.n <= n) o[SLOTS - 1 - (n - k.n)] = k; return o; }
  }
  return { Effort, read, NOTHING, SIZE, VOICES, GRANULAR, GRAINS, CUTS_AT };
});
