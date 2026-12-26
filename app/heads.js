/* Where each voice is playing. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Heads = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LOST = 400;
  class Heads {

    constructor(o) { this.o = o; this.clear(); }
    clear() { this.on = new Map(); this.grains = []; this.moment = null; this.clock = 0; this.gap = null; this.seen = 0; this.counts = new Map(); this.fresh = true; }

    feed(e, at) {
      const recent = at - this.seen <= 75;
      if (this.moment !== null && at - this.seen < 30000) this.clock += (e.ms - this.moment) & 0xffff; else { this.clock = e.ms; this.gap = null; }
      this.moment = e.ms; this.seen = at; const gap = at - this.clock;
      if (this.gap === null || gap < this.gap || gap - this.gap > 250) this.gap = gap; else this.gap += Math.min(0.05, (gap - this.gap) * 0.02);
      const here = new Set(), hits = [], old = this.grains; this.grains = [];
      for (const v of e.voices) {
        if (v.pad === 48) {
          if (!Number.isInteger(v.channel) || v.channel < 0 || v.channel >= 32 || !Number.isFinite(v.pos) || v.pos < 0) continue;
          const g = old.find(x => x.channel === v.channel), dt = g ? this.clock - g.clock : 0;

          const follow = recent && dt > 0 && dt <= 50 && Math.abs(v.pos - g.pos) <= dt * 192;
          this.grains.push({ clock: this.clock, channel: v.channel, pos: v.pos, from: follow ? g.pos : v.pos, duration: follow ? Math.min(20, dt) : 0 });
          continue;
        }
        const shot = this.counts.get(v.pad) !== v.count; this.counts.set(v.pad, v.count); if (shot && !this.fresh) hits.push(v.pad); if (v.pos === null) continue;
        here.add(v.pad); let h = this.on.get(v.pad);
        if (!h || shot || h.chop !== v.chop || h.channel !== v.channel) { const g = this.o.guess(v.pad, v.chop); h = { pad: v.pad, chop: v.chop, channel: v.channel, speed: g.speed, zone: g, trail: [], odd: 0, known: false }; this.on.set(v.pad, h); } else {
          const want = this.run(h, this.clock - h.clock); if (want.speed !== h.speed) { h.speed = want.speed; h.trail = []; } else if (Math.abs(h.pos + h.speed * (this.clock - h.clock) - v.pos) > Math.abs(h.speed) * 8 + 64) {
            h.odd += 1; const real = (v.pos - h.pos) / Math.max(1, this.clock - h.clock); h.trail = (!h.known || h.odd > 1) && real * h.speed > 0 ? [[h.clock, h.pos]] : [];
          } else h.odd = 0;
        }
        h.trail.push([this.clock, v.pos]); if (h.trail.length > 8) h.trail.shift(); h.clock = this.clock; h.pos = v.pos;
        const [t0, p0] = h.trail[0]; if (this.clock - t0 >= 15 && v.pos !== p0) { h.speed = (v.pos - p0) / (this.clock - t0); h.known = true; }
      }
      for (const p of this.on.keys()) if (!here.has(p)) this.on.delete(p); this.fresh = false; return hits;
    }

    run(h, dt) {
      const { from, to, loop, size } = h.zone; let { speed } = h, pos = h.pos + speed * dt; if (from === undefined || !(to > from) || h.pos < from - 64 || h.pos > to + 64) return { pos: Math.max(0, pos), speed };
      const back = h.zone.speed < 0, long = Math.max(1, Math.min(size || to - from, to - from)), a = back ? from : to - long, b = a + long; if (!loop) return { pos: Math.max(from, Math.min(to, pos)), speed };
      if (loop === 1) { if (!back && pos > b) pos = a + (pos - b) % long; else if (back && pos < a) pos = b - (a - pos) % long; return { pos, speed }; }
      for (let k = 0; k < 50; k += 1) { if (speed > 0 && pos > b) { pos = 2 * b - pos; speed = -speed; } else if (speed < 0 && pos < a) { pos = 2 * a - pos; speed = -speed; } else break; } return { pos: Math.max(from, Math.min(to, pos)), speed };
    }

    at(pad, now) { const h = this.on.get(pad); if (!h || now - this.seen > LOST) return null; return this.run(h, Math.max(0, now - this.gap - h.clock)).pos; }
    grainsAt(now) {
      const elapsed = Math.max(0, now - this.seen);
      if (elapsed > LOST) return [];
      return this.grains.map(g => {
        const t = g.duration ? Math.min(1, elapsed / g.duration) : 1;
        return { channel: g.channel, pos: g.from + (g.pos - g.from) * t };
      });
    }
    active(now) { return now - this.seen <= LOST && (this.on.size > 0 || this.grains.length > 0); }
  }
  return Heads;
});
