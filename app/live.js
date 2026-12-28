/* Live editing: what you move is heard at once. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./params.js'));
  else root.Live = factory(root.Params);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { C, GRAN, MODE } = P, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), same = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

  const blank = (norm) => { const c = new Uint8Array(C.SIZE); c[C.NORM] = norm; c[C.USED] = 1; return c; };

  function merge(o, r) {
    if (r.pad === GRAN) { if (same(r.rec, o.rec)) return null; o.rec = r.rec.slice(); return 'values'; }
    if (!o.img || (o.img[C.MODE] === 1) !== (r.mode === 1) || (o.whole && !same(r.used, o.img.subarray(C.USED, C.USED + C.MAX)))) { o.whole = false; if (r.mode !== 1 && (!o.img || o.img[C.MODE] !== 1)) { o.img = o.img ? o.img.slice() : blank(r.norm); o.rec = r.rec.slice(); } return 'read'; }
    if (r.mode === 1 && r.sel !== o.img[C.SEL]) { const c = o.img.slice(), s = c[C.SEL]; if (s < C.MAX) P.entry(c, s).set(o.rec.subarray(1, C.OWN), 1); c[C.SEL] = r.sel; o.img = c; o.rec = r.rec.slice(); return 'chops'; }
    if (same(r.rec, o.rec)) return null; const count = r.rec[54] !== o.rec[54]; o.rec = r.rec.slice(); if (o.img[C.NORM] !== r.norm) { o.img = o.img.slice(); o.img[C.NORM] = r.norm; } return count ? 'all' : 'values';
  }
  class Live {

    constructor(o) { this.o = o; this.pad = null; this.rec = null; this.img = null; this.frames = 0; this.queue = new Map(); this.sent = 0; this.running = null; this.era = 0; this.cache = new Map(); this.seen = new Map(); this.whole = false; this.stale = false; this.asked = -1e9; this.told = 0; }
    get gran() { return this.pad === GRAN; }
    get table() { return P.table(this.pad); }
    get mode() { return this.gran || !this.img ? 0 : this.img[C.MODE] === 1 ? 2 : this.rec[54] > 1 ? 1 : 0; }
    get count() { return this.mode === 1 ? this.rec[54] : this.mode === 2 ? P.used(this.img).length : 1; }
    get chop() { return this.mode === 2 ? this.img[C.SEL] : null; }
    get idle() { return !this.queue.size && !this.running; }
    value(n) { return P.get(this.table, this.rec, n); }

    image() { const c = this.img.slice(), s = c[C.SEL]; if (this.mode === 2 && s < C.MAX) P.entry(c, s).set(this.rec.subarray(1, C.OWN), 1); return c; }

    parts() {
      if (this.mode === 2) { const c = this.image(); return P.used(c).map((i) => ({ i, cut: P.cut(c, i), ...P.part(P.entry(c, i)) })).sort((a, b) => a.cut - b.cut || a.i - b.i); }
      const { start, size, loop } = P.part(this.rec), n = this.count; return P.equal(start, size, n).map((a, i, l) => ({ i, start: a, size: (l[i + 1] || start + size) - a, loop }));
    }

    async open(pad, frames) { this.stow(); const c = this.cache.get(pad); this.pad = pad; this.frames = frames; this.rec = c ? c.rec : null; this.img = c ? c.img : null; this.whole = !!c && c.whole; this.era += 1; return this.read(false); }
    close() { this.stow(); this.pad = null; this.rec = this.img = null; this.era += 1; }
    stow() { if (this.pad !== null && this.rec) this.cache.set(this.pad, { rec: this.rec, img: this.img, whole: this.whole }); }
    forget(pads = null) { if (pads) pads.forEach((p) => this.cache.delete(p)); else this.cache.clear(); }

    async read(full = true, again = 0) {
      const link = this.o.link(), { era, pad, sent, told } = this; if (!link || pad === null) return false; const all = pad !== GRAN && (full || !this.whole || this.mode === 2); this.asked = performance.now();
      const [rec, img] = await Promise.all([link.record(pad), all ? link.chops(pad) : null]); if (era !== this.era) return false; if (sent !== this.sent) { if (!this.whole && pad !== GRAN) this.settled().then(() => era === this.era && !this.whole && this.read()).catch(() => {}); return false; }
      if (told !== this.told) { if (again < 3) return this.read(full, again + 1); this.stale = true; this.resync(); }
      if (!all && pad !== GRAN && rec[54] === C.MAX) return this.read(); this.asked = performance.now(); const changed = !this.rec || !same(rec, this.rec) || (img && !same(img, this.img)); this.rec = rec.slice(); if (img) this.img = img.slice(); this.whole = pad === GRAN || all || this.whole; if (changed) this.o.change('all'); return true;
    }

    async complete() { if (this.pad !== null && !this.whole) await this.read(); }

    async prime(pads, ready) {
      const link = this.o.link(); if (!link) return; const all = await link.records(); if (link !== this.o.link()) return; const lazy = (q) => all[q * 72 + 54] === C.MAX;
      for (const q of pads) { const c = this.cache.get(q); if (c && q !== this.pad && !same(c.rec, all.subarray(q * 72, q * 72 + 72))) this.cache.delete(q); }
      for (const q of pads) if (!lazy(q) && q !== this.pad && !this.cache.has(q)) this.cache.set(q, { rec: all.slice(q * 72, q * 72 + 72), img: blank(all[q * 72 + 54]), whole: false });
      for (const q of [...pads.filter(lazy), ...pads.filter((x) => !lazy(x))]) { if (!await ready() || link !== this.o.link()) return; const c = this.cache.get(q); if (q === this.pad || (c && c.whole)) continue; const rec = await link.record(q), img = await link.chops(q, 1); if (q !== this.pad) { this.cache.set(q, { rec: rec.slice(), img, whole: true }); this.o.change('mix'); } }
    }

    recOf(pad) { if (pad === this.pad && this.rec) return this.rec; const c = this.cache.get(pad); return (c && c.rec) || this.seen.get(pad) || null; }

    free(pad) {
      const o = pad === this.pad && this.rec ? this : this.cache.get(pad), rec = o ? o.rec : this.recOf(pad); if (!rec) return undefined; if (pad === GRAN || rec[54] !== C.MAX) return null; if (!o || !o.img || !o.whole) return undefined;
      return o.img[C.MODE] !== 1 ? null : P.used(o.img).map((i) => ({ i, rec: i === o.img[C.SEL] ? o.rec : P.entry(o.img, i) }));
    }
    async fetch(pad) { const link = this.o.link(), { sent } = this; if (!link) return; const rec = await link.record(pad), img = await link.chops(pad, 1); if (link === this.o.link() && sent === this.sent && pad !== this.pad) this.cache.set(pad, { rec: rec.slice(), img: img.slice(), whole: true }); }

    async chopsOf(pad) { if (pad === this.pad) await this.complete(); else if (this.free(pad) === undefined) await this.fetch(pad); return this.free(pad); }

    spread(pad, give) {
      if (!this.free(pad)) return false; const o = pad === this.pad ? this : this.cache.get(pad), img = o.img.slice(), s = img[C.SEL], rec = o.rec.slice(); P.entry(img, s).set(rec.subarray(1, C.OWN), 1);
      const moved = new Set(); for (const i of P.used(img)) { const e = P.entry(img, i); for (const [n, v] of give((k) => P.get(P.PAD, e, k), i) || []) { P.put(P.PAD, e, n, v); moved.add(n); } }
      rec.set(P.entry(img, s).subarray(1, C.OWN), 1); o.img = img; o.rec = rec; if (o !== this) this.seen.set(pad, rec); const link = this.o.link();
      if (link && link.each && moved.size < 5 && [...moved].every((n) => n < 0x28 && P.PAD[n][1] === 1)) for (const n of moved) this.push(`${pad}/each/${n}`, { pad, each: n, values: Uint8Array.from({ length: C.MAX }, (_, i) => P.entry(img, i)[P.PAD[n][0]]) });
      else this.push(`${pad}/chops`, { pad, img }); this.o.touched(pad); this.o.change(o === this ? 'values' : 'mix'); return true;
    }
    waits(pad) { return this.busyPad === pad || [...this.queue.values()].some((x) => x.pad === pad); }

    async scan(first, count) {
      const link = this.o.link(), { sent } = this; if (!link || !link.recordsOf) return; const all = await link.recordsOf(first, count); if (link !== this.o.link() || sent !== this.sent) return; let changed = false;
      for (let k = 0; k < count; k += 1) {
        const q = first + k, rec = all.slice(k * 72, k * 72 + 72); if (q === this.pad || this.waits(q)) continue; if (!same(rec, this.recOf(q))) changed = true; this.seen.set(q, rec); const c = this.cache.get(q); if (!c || same(c.rec, rec)) continue;
        if (rec[54] === C.MAX || c.rec[54] === C.MAX || c.rec[54] !== rec[54]) this.cache.delete(q); else c.rec = rec;
      }
      for (let q = first; q < first + count; q += 1) { const c = this.cache.get(q), rec = this.recOf(q); if (q === this.pad || !rec || rec[54] !== C.MAX || (c && c.whole) || this.waits(q)) continue; await this.fetch(q); changed = true; }
      if (changed) this.o.change('mix');
    }

    async look() {
      const link = this.o.link(), { sent } = this; if (!link || this.pad === GRAN || this.waits(GRAN)) return; const rec = (await link.record(GRAN)).slice(); if (link !== this.o.link() || sent !== this.sent || this.pad === GRAN || same(rec, this.recOf(GRAN))) return;
      const c = this.cache.get(GRAN); this.seen.set(GRAN, rec); if (c) c.rec = rec; this.o.change('mix');
    }

    setOn(pad, list) {
      if (pad === this.pad) { this.set(list); return; } const was = this.recOf(pad); if (!was) return; const t = P.table(pad), rec = was.slice(), c = this.cache.get(pad); this.seen.set(pad, rec); if (c) c.rec = rec;
      for (const [n, v] of list) { P.put(t, rec, n, v); this.push(`${pad}/null/${n}`, { pad, chop: null, n, v }); } this.o.touched(pad); this.o.change('mix');
    }

    feed(r) {
      if (r.pad !== this.pad && this.waits(r.pad)) return;
      if (r.pad === this.pad) this.told += 1;
      if (r.pad !== this.pad || !this.rec) { const c = this.cache.get(r.pad); if (c) merge(c, r); else if (r.pad === GRAN || r.rec[54] !== C.MAX) this.cache.set(r.pad, { rec: r.rec.slice(), img: r.pad === GRAN ? null : blank(r.norm), whole: r.pad === GRAN }); if (r.pad === this.pad && !this.rec && this.cache.has(r.pad)) { Object.assign(this, this.cache.get(r.pad)); this.o.change('all'); } return; }
      if (!this.idle) { this.stale = true; return; }
      if (performance.now() - this.asked < 40) { this.stale = true; this.resync(); }
      const what = merge(this, r); if (what === 'read') this.read().catch(() => {}); else if (what) this.o.change(what);
    }
    resync() { clearTimeout(this.later); this.later = setTimeout(() => { if (!this.idle) return; if (this.stale && this.o.resync) { this.stale = false; this.o.resync(); } }, 80); }

    async poll() {
      const link = this.o.link(), { era, pad, sent, told } = this; if (!link || pad === null || !this.idle) return; if (!this.rec) { await this.read(); return; }
      const [rec, look] = await Promise.all([link.record(pad), pad === GRAN ? null : link.glance(pad)]); if (era !== this.era || sent !== this.sent || told !== this.told || !this.idle) return;
      if (look && (look.mode !== this.img[C.MODE] || (look.mode === 1 && look.sel !== this.img[C.SEL]) || !same(look.used, this.img.subarray(C.USED, C.USED + C.MAX)))) { await this.read(); return; }
      if (!same(rec, this.rec)) { const count = !this.gran && rec[54] !== this.rec[54]; this.rec = rec.slice(); this.o.change(count ? 'all' : 'values'); }
    }

    set(list, chop = this.chop) {
      if (!this.rec || this.pad === null) return; const { pad } = this; if (chop !== null && chop !== this.chop) this.pick(chop);
      for (const [n, v] of list) { const loop = n === 5 && !this.gran && this.value(6) === this.value(5); this.write(n, v); if (loop) this.write(6, v); this.push(`${pad}/${chop}/${n}`, { pad, chop, n, v }); }
      this.o.touched(pad); this.o.change('values');
    }
    write(n, v) { P.put(this.table, this.rec, n, v); }
    push(key, x) { this.sent += 1; this.queue.delete(key); this.queue.set(key, x); this.pump(); }

    pick(i) { const c = this.image(); this.rec.set(P.entry(c, i).subarray(1, C.OWN), 1); c[C.SEL] = i; this.img = c; this.o.change('chops'); }
    select(i) { if (this.mode !== 2 || i === this.chop || !this.img[C.USED + i]) return; const { pad } = this; this.pick(i); this.push('select', { pad, chop: i }); }

    async setMode(mode, n = 8) { await this.complete(); const { pad } = this; await this.order((l) => l.set(pad, null, [[MODE, mode | (mode === 1 ? n << 8 : 0)]])); if (pad !== this.pad) return; this.o.touched(pad); await this.read(); }
    async setChops(img) { const { pad } = this; this.img = img.slice(); if (img[C.MODE] === 1) this.rec.set(P.entry(img, img[C.SEL]).subarray(1, C.OWN), 1); this.o.change('chops'); await this.order((l) => l.setChops(pad, img)); this.o.touched(pad); if (pad === this.pad) await this.read(); }

    snapshot() { const img = this.image(); if (this.mode !== 2) img.set(this.rec.subarray(1, C.OWN), C.BASE + 1); return { pad: this.pad, mode: this.mode, count: this.count, rec: this.rec.slice(), img }; }
    async recover(s) {
      if (s.pad !== this.pad) return; if (s.mode === 2) { await this.setChops(s.img); return; } if (s.img[C.USED]) await this.setChops(s.img); await this.setMode(s.mode, s.count); if (s.pad !== this.pad) return;
      const list = Object.keys(this.table).map(Number).filter((n) => this.value(n) !== P.get(this.table, s.rec, n)).map((n) => [n, P.get(this.table, s.rec, n)]); if (list.length) this.set(list); await this.settled();
    }
    async reload() { const { pad } = this; await this.order((l) => l.reload(pad)); if (pad === this.pad) await this.read(); }

    play(on, chop = null, pad = this.pad) { this.queue.delete('play'); this.queue.set('play', { pad, chop, on, play: true }); this.pump(); if (on && chop !== null && pad === this.pad) this.select(chop); }

    async order(fn) { while (this.running) await this.running; this.sent += 1; const link = this.o.link(); if (!link) throw new Error('The P-6 isn’t connected'); let r; this.running = (async () => { r = await this.o.turn(() => fn(link)); })(); try { await this.running; return r; } finally { this.running = null; this.sent += 1; this.pump(); } }
    pump() {
      if (this.running || !this.queue.size) return;
      this.running = (async () => {
        while (this.queue.size) {
          const link = this.o.link(); if (!link) { this.queue.clear(); return; }
          const wait = this.queue.values().next().value.img && !this.queue.has('play') ? 45 - (performance.now() - (this.bulk || 0)) : 0; if (wait > 0) await sleep(wait);
          await this.o.turn(async () => {
            for (let k = 0; this.queue.size && k < 12; k += 1) {
              const [key, x] = this.queue.has('play') ? ['play', this.queue.get('play')] : this.queue.entries().next().value; this.queue.delete(key); this.busyPad = x.pad;
              try {
                if (x.play) await link.play(x.pad, x.chop, x.on);
                else if (x.img) { this.bulk = performance.now(); await link.setChops(x.pad, x.img); }
                else if (x.each !== undefined) { const list = [[x.each, x.values]]; for (const [k2, y] of this.queue) { if (list.length > 3 || (y.pad === x.pad && y.each === undefined)) break; if (y.pad === x.pad) { list.push([y.each, y.values]); this.queue.delete(k2); } } await link.setEach(x.pad, list); }
                else { const list = x.n === undefined ? [] : [[x.n, x.v]]; if (list.length) for (const [k2, y] of this.queue) if (y.pad === x.pad && (y.img || y.each !== undefined)) break;  else if (x.pad !== P.EFFECTS && !y.play && y.n !== undefined && y.pad === x.pad && y.chop === x.chop) { list.push([y.n, y.v]); this.queue.delete(k2); break; } await link.set(x.pad, x.chop, list); }
              } catch (e) { this.sent += 1; if (x.play && !x.on) continue; this.queue.clear(); this.lost = true; if (x.pad !== this.pad) { this.cache.delete(x.pad); this.seen.delete(x.pad); this.o.change('mix'); } this.o.fail(e); return; }
            }
          });
        }
      })().catch((e) => { this.queue.clear(); this.o.fail(e); }).finally(() => { this.running = null; this.busyPad = null; this.sent += 1; if (this.stale && !this.queue.size) this.resync(); if (this.lost) { this.lost = false; this.read().catch(() => {}); } else if (this.queue.size) this.pump(); });
    }
    async settled() { while (!this.idle) { if (this.running) await this.running.catch(() => {}); else await sleep(1); } }
  }
  return Live;
});
