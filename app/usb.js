/* Talks to the P-6 over USB MIDI (SysEx). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.P6USB = factory(root.P6);
})(typeof self !== 'undefined' ? self : this, function (P6) {
  'use strict';
  const HEAD = [0xf0, 0x7d, 0x50], READ = 1, SPEED = 2, DATA = 3, BLOCK = 4, LIST = 5, CLEAR = 6, END = 7, ROOM = 8, PUT = 9, SOUND = 10, SET = 11, CHOPS = 12, PLAY = 13, KEEP = 14, RELOAD = 15, WATCH = 16, EFFORT = 18, LEVELS = 20, EACH = 22,  NEWS = 0x51, LOUD = 0x55, PART = 1024, WINDOW = 3;
  const INFO = 0, CATALOG = 1, PHRASES = 2, PADS = 3, BUFFER = 4, RECORDS = 6, LIVE = 7, GRAN = 8, SIZE = { [CATALOG]: P6.LIST_SIZE, [PHRASES]: 1152, [PADS]: 11136, [RECORDS]: 3456, [LIVE]: 4096 };
  const NONE = 0xffffffff, NEW_POOL = 0x4c4f4f50, PROTOCOL = 20, SETTINGS = 232;

  const LIMITS = { 1: { message: 500, data: 420, group: 1, portion: 8192 }, [PROTOCOL]: { message: 2000, data: 1700, group: 8, portion: 262144 } };
  const DAMAGED = 6, CHANGED = 10;
  const WHY = { 1: 'The P-6 has no pool set up', 2: 'Leave the PooL menu on the P-6 and try again', 3: 'Stop the P-6 sequencer and try again',
    4: 'The P-6 is saving a recording; wait a moment', 5: 'Wrong size', 6: 'Data reaches the P-6 damaged', 7: 'That part of the memory is already in use',
    8: 'The P-6’s memory failed while writing', 9: 'The P-6 couldn’t prepare its memory', 10: 'The list changed on the P-6 in the meantime', 11: 'The P-6 rejects the new list',
    12: 'It doesn’t fit on the P-6', 13: 'The P-6 is compacting storage; wait until it’s done', 14: 'The pads have to be cleared first' };
  const failure = (code) => Object.assign(new Error(WHY[code] || `The P-6 answered with error ${code}`), { code });

  function pack(d) {
    const o = [];
    for (let i = 0; i < d.length; i += 7) {
      let hi = 0; const g = [];
      for (let k = 0; k < 7 && i + k < d.length; k += 1) { hi |= (d[i + k] >> 7) << k; g.push(d[i + k] & 127); }
      o.push(hi, ...g);
    }
    return o;
  }
  function unpack(d) {
    const o = new Uint8Array(d.length - Math.ceil(d.length / 8)); let n = 0;
    for (let i = 0; i < d.length; i += 8) for (let k = 1; k < 8 && i + k < d.length; k += 1) { o[n] = d[i + k] | (d[i] >> (k - 1) & 1) << 7; n += 1; }
    return o;
  }

  function news(d) {
    const v = dv(d), n = d[3], voices = []; if (d.length < 8 + n * 8) return null;
    for (let i = 0; i < n; i += 1) { const a = 8 + i * 8, on = d[a + 3] > 127; voices.push({ pad: d[a], chop: d[a + 1] ? d[a + 1] - 1 : null, count: d[a + 2], channel: d[a + 3] & 127, pos: on ? Math.max(0, v.getInt32(a + 4, true)) : null }); }
    const r = d.subarray(8 + n * 8), ok = d[2] & 1 && r.length === (r[0] === 48 ? 120 : 84); return { pad: d[0] === 255 ? null : d[0], presses: d[1], ms: d[4] | d[5] << 8, voices, rec: ok ? { pad: r[0], mode: r[1], sel: r[2], norm: r[3], used: Uint8Array.from({ length: 64 }, (_, i) => r[4 + (i >> 3)] >> (i & 7) & 1), rec: r.slice(12) } : null };
  }

  function loud(d, tails = {}, at = 0) {
    const older = d.length === 111, gran = d.length === 159 ? 1 : 0, hears = gran || d.length === 153, base = 40 + 2 * gran; if (!older && !hears && d.length !== 115) return null; const end = d.length - 19, v = new DataView(new ArrayBuffer(4)), amp = (i) => { v.setUint16(0, d[17 + i * 2] << 8 | d[16 + i * 2]); return Math.sqrt(Math.max(0, v.getFloat32(0))); }, two = (k, n = k) => (hears && n < 19 + gran ? [amp(k * 2), amp(k * 2 + 1), n < 16 ? own(n) : amp(base + n)] : [amp(k * 2), amp(k * 2 + 1)]), pads = new Map();
    const m = tails.meters = tails.meters || Array.from({ length: 16 }, () => ({ pad: 255, last: 0, left: 0 })), gone = Math.exp(-Math.max(0, at - (tails.at ?? at)) / 125); tails.at = at;
    const own = (k) => { const t = m[k], e = amp(base + k) ** 2; if (t.pad !== d[k]) { t.left = t.last; t.pad = d[k]; } else t.left *= gone; t.last = e; return Math.sqrt(Math.max(0, e - t.left)); };
    for (let k = 0; k < 16; k += 1) { const p = d[k], x = two(k); if (p > 47 || !(x[0] || x[1])) continue; const was = pads.get(p); pads.set(p, was ? x.map((v, i) => Math.max(v, was[i])) : x); }
    if (gran) { const x = two(16); if (x[0] || x[1]) pads.set(48, x); }
    return { on: d[end + 17] === 1, pads, delay: two(16 + gran), reverb: two(17 + gran), mix: older ? null : two(18 + gran), out: two(older ? 18 : 19 + gran), fx: d.slice(end, end + 17) };
  }
  function message(cmd, seq, data, max = LIMITS[1].message) {
    const m = [...HEAD, cmd, seq, ...pack(data), 0xf7];
    if (m.length > max) throw new Error('Message too long for the P-6');
    return m;
  }
  const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

  class Link {

    constructor(send, opt = {}) {
      this.careful = !!opt.careful;
      this.send = send; this.wait = opt.wait || 1500; this.tries = opt.tries || 3;
      this.limits = LIMITS[1]; this.seq = 0; this.pending = new Map(); this.retries = 0; this.closed = false; this.asked = 0;
    }

    get working() { for (const p of this.pending.values()) if (p.cmd !== WATCH && p.cmd !== EFFORT && p.cmd !== LEVELS) return true; return false; }

    receive(m, at = 0) {
      if (m.length < 6 || HEAD.some((x, i) => m[i] !== x) || m[m.length - 1] !== 0xf7) return;
      if (m[3] === NEWS) { const e = this.news && !this.closed && news(unpack(m.slice(5, -1))); if (e) this.news(e, at); return; }
      if (m[3] === LOUD) { const e = this.loud && !this.closed && loud(unpack(m.slice(5, -1)), this.tails = this.tails || {}, at); if (e) this.loud(e, at); return; }
      const p = this.pending.get(m[4]);
      if (!p || m[3] !== p.cmd + 0x40) return;
      const d = unpack(m.slice(5, -1));
      if (p.ok(d)) { this.pending.delete(m[4]); clearTimeout(p.timer); p.done(d); }
    }
    close() {
      this.closed = true;
      for (const p of this.pending.values()) { clearTimeout(p.timer); p.fail(new Error('The P-6 was disconnected')); }
      this.pending.clear();
    }
    once(cmd, data, ok, wait) {
      if (this.closed) return Promise.reject(new Error('The P-6 was disconnected'));
      do this.seq = (this.seq + 1) & 127; while (this.pending.has(this.seq));
      const seq = this.seq; if (cmd !== WATCH && cmd !== EFFORT && cmd !== LEVELS) this.asked += 1;
      return new Promise((done, fail) => {
        const timer = setTimeout(() => { this.pending.delete(seq); fail(new Error('The P-6 isn’t responding')); }, wait);
        this.pending.set(seq, { cmd, ok, done, fail, timer });
        try { this.send(message(cmd, seq, data)); } catch (e) { clearTimeout(timer); this.pending.delete(seq); fail(e); }
      });
    }
    async ask(cmd, data, ok = () => true, wait = this.wait) {
      for (let k = 1; ; k += 1) {
        try { return await this.once(cmd, data, ok, wait); } catch (e) { if (this.closed || k >= this.tries) throw e; this.retries += 1; }
      }
    }
    async part(zone, start, count, pad = 0) {
      const d = await this.ask(READ, [zone, pad, start & 255, start >> 8, count & 255, count >> 8],
        (r) => r.length === count + 4 && r[0] === zone && r[1] === pad && (r[2] | r[3] << 8) === start);
      return d.subarray(4);
    }
    async info() {
      const v = dv((await this.part(INFO, 0, 48)).slice()), w = (i) => v.getUint32(i * 4, true);
      if (w(0) !== 0x53553650) throw new Error('The device that answers isn’t the P-6');
      if (v.getUint8(4) !== PROTOCOL) throw Object.assign(new Error('This app works with Expanded 1.0 and 1.1. Use the app supplied with your firmware.'), { version: true });
      this.limits = LIMITS[this.careful ? 1 : PROTOCOL]; this.window = w(3) ? WINDOW : 1;
      this.protocol = PROTOCOL; return { protocol: PROTOCOL, full: true, hear: true, edit: true, push: true, effort: true, tone: true, levels: true, volume: true, lfo: true, tidy: v.getUint8(5), percent: v.getUint8(6), pool: w(2), stopped: w(3) !== 0, pad: w(4) === NONE ? null : w(4), catalog: w(5), phrases: w(6), pads: w(7), lost: w(8), saving: w(10) !== NONE, waits: w(11) };
    }
    async zone(zone, progress = () => {}, pad = 0, lanes = this.window || 1) {
      const size = SIZE[zone], out = new Uint8Array(size); let next = 0, got = 0, error = null;
      const worker = async () => {
        while (next < size && !error) {
          const a = next, n = Math.min(PART, size - a); next += n;
          try { out.set(await this.part(zone, a, n, pad), a); } catch (e) { error = error || e; return; }
          got += n; progress(got, size);
        }
      };
      await Promise.all(Array.from({ length: lanes }, worker));
      if (error) throw error;
      return out;
    }

    async state(old = null, progress = () => {}) {
      for (let k = 0; k < 4; k += 1) {
        const a = await this.info(), raw = {};
        if (a.pool !== 1) return { info: a, folders: [], parents: [], samples: [], pads: [], raw };
        if (old && old.raw.catalog && old.from === old.raw.catalog && old.info.pool === 1 && ['catalog', 'phrases', 'pads'].every((f) => old.info[f] === a[f])) return { ...old, info: a };
        const same = (f) => old && old.raw.catalog && old.info[f] === a[f];
        raw.catalog = same('catalog') ? old.raw.catalog : await this.zone(CATALOG, progress);
        raw.phrases = same('phrases') ? old.raw.phrases : await this.zone(PHRASES);
        raw.pads = same('pads') ? old.raw.pads : await this.zone(PADS);
        const b = await this.info(), c = P6.readCatalog(raw.catalog);
        if (c && dv(raw.catalog).getUint32(28, true) === b.catalog && P6.crc32(raw.phrases) === b.phrases && P6.crc32(padIndexes(raw.pads)) === b.pads) {
          return { info: b, folders: c.folders, parents: c.parents, samples: c.samples, pads: readPads(raw, c.samples), raw, from: raw.catalog };
        }
        old = null;
      }
      throw new Error('The P-6 keeps changing while it’s being read; try again with the sequencer stopped');
    }

    async upload(total, size, progress = () => {}) {
      await this.info(); const { data: most, message: max, group, portion } = this.limits;
      if (size > most) throw new Error('Message too long for the P-6');
      const data = new Uint8Array(total); let x = 12345;
      for (let i = 0; i < total; i += 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; data[i] = x >>> 16; }
      const msg = (d) => message(SPEED, 0, d, max), now = () => performance.now();
      const result = async () => { const v = dv((await this.ask(SPEED, [2], (r) => r.length === 8, 8000)).slice()); return [v.getUint32(0, true), v.getUint32(4, true)]; };
      this.send(msg([0])); const t = now(); let sent = 0;
      while (sent < total) {
        const stop = Math.min(total, sent + portion);
        while (sent < stop) {
          const out = [];
          for (let k = 0; k < group && sent < stop; k += 1) { const n = Math.min(size, stop - sent); out.push(...msg([1, 0, 0, 0, ...data.subarray(sent, sent + n)])); sent += n; }
          this.send(out);
        }
        const [n, crc] = await result();
        if (n !== sent || crc !== P6.crc32(data.subarray(0, sent))) return { ok: false, sent, got: n };
        progress(sent, total);
      }
      return { ok: true, sent, got: sent, speed: total / (now() - t) * 1000 };
    }

    slow() { this.careful = true; this.limits = LIMITS[1]; }

    async prove() {
      for (;;) {
        await this.info(); if ((await this.upload(8192, this.limits.data)).ok) return;
        if (this.careful) throw failure(DAMAGED); this.slow();
      }
    }

    async job(cmd, buffer, a = 0, n = 0, crc = 0, wait = 15000) {
      const d = new Uint8Array(16), v = dv(d); v.setUint32(0, buffer, true); v.setUint32(4, a, true); v.setUint32(8, n, true); v.setUint32(12, crc, true);
      const r = await this.once(cmd, d, (x) => x.length === 4 && x[1] === buffer, wait);
      if (r[0]) throw failure(r[0]);
    }

    async deliver(cmd, buffer, a, bytes) {
      const crc = P6.crc32(bytes);
      for (let k = 1; ; k += 1) {
        const { data, group, message: max } = this.limits;
        if (this.closed) throw new Error('The P-6 was disconnected');
        for (let i = 0; i < bytes.length;) {
          const out = [];
          for (let g = 0; g < group && i < bytes.length; g += 1, i += data) for (const x of message(DATA, 0, [buffer, 0, i & 255, i >> 8, ...bytes.subarray(i, i + data)], max)) out.push(x);
          this.send(out);
        }
        try { return await this.job(cmd, buffer, a, bytes.length, crc); } catch (e) {
          if (this.closed || k >= 3 || (e.code && e.code !== DAMAGED)) throw e;
          this.retries += 1; if (k === 2 && e.code === DAMAGED) this.slow();
        }
      }
    }

    async audio(first, raw, progress = () => {}, stop = () => false) {
      const parts = []; let next = 0, error = null;
      for (let a = 0; a < raw.length;) { const b = Math.min(raw.length, a + P6.UNIT - (first * P6.PAGE + a) % P6.UNIT); parts.push([a, b]); a = b; }
      const worker = async (buffer) => {
        while (next < parts.length && !error) {
          if (stop()) { error = Object.assign(new Error('Cancelled'), { cancelled: true }); return; }
          const [a, b] = parts[next]; next += 1; const d = trim(raw.subarray(a, b), b - a - P6.PAGE + 4);
          try { await this.deliver(BLOCK, buffer, first + a / P6.PAGE, d); } catch (e) { error = error || e; return; }
          progress(d.length);
        }
      };
      await Promise.all([worker(0), worker(1)]);
      if (error) throw error;
    }

    async makeRoom(n, progress = () => {}) {
      await this.job(ROOM, 0, n);
      return this.settled(progress);
    }
    async settled(progress = () => {}) {
      const wait = this.wait; this.wait = Math.max(wait, 6000);
      try {
        for (let moved = false; ; moved = true) {
          const i = await this.info();
          if (i.tidy === 3) throw new Error('The P-6’s memory failed while joining its free space. Turn it off and on: it will carry on where it was');
          if (!i.tidy) return moved;
          progress(i.percent); await new Promise((r) => setTimeout(r, 250));
        }
      } finally { this.wait = wait; }
    }

    async format() {
      await this.prove();
      await this.clear(Array.from({ length: P6.PADS }, (_, i) => i));
      try { await this.list(NEW_POOL, ['KITS'], []); } catch (e) { if (e.code !== CHANGED || (await this.info()).pool !== 1) throw e; }
      await this.end();
    }

    async list(old, folders, samples, parents) {
      const b = P6.packCatalog(folders, samples, parents);
      if (!P6.readCatalog(b)) throw new Error('The new list isn’t valid');
      await this.deliver(LIST, 0, old, trim(b, 0x2000));
    }
    async clear(pads) {
      for (let k = 0; k < pads.length; k += 8) {
        let a = 0, b = 0; for (const i of pads.slice(k, k + 8)) if (i < 32) a |= 1 << i; else b |= 1 << (i - 32);
        await this.job(CLEAR, 0, a >>> 0, b >>> 0);
      }
    }

    async put(old, list) {
      for (let k = 0; k < list.length; k += 8) {
        const some = list.slice(k, k + 8), b = new Uint8Array(some.length * 240), v = dv(b);
        some.forEach((x, i) => { v.setUint8(i * 240, x.pad); v.setUint8(i * 240 + 1, x.settings ? 1 : 0); v.setUint16(i * 240 + 2, x.sample, true); if (x.settings) b.set(x.settings, i * 240 + 8); if (x.settings && x.own) b.set([1, ...x.own], i * 240 + 4); });
        await this.deliver(PUT, 0, old, b);
      }
    }

    async sound(dev, progress = () => {}, stop = () => false, keep = false) {
      const size = P6.pagesOf(dev.len) * P6.PAGE, base = P6.start(dev) * P6.PAGE, span = (dev.chs - 1) * size + dev.len, raw = new Uint8Array(span + 3), pcm = new Uint8Array(dev.len * dev.chs); let next = 0, got = 0, error = null;
      const copy = async (buffer, at, n) => {
        for (let k = 1; ; k += 1) try { await this.job(SOUND, buffer, base + at, n, 0, Math.max(this.wait, 8000)); return; } catch (e) { if (this.closed || e.code || k >= this.tries) throw e; this.retries += 1; }
      };
      const worker = async (buffer) => {
        while (next < span && !error) {
          const at = next, n = Math.min(P6.UNIT, span - at); next += n; let o = 0;
          const fetch = async () => { while (o < n && !error) { if (stop()) throw Object.assign(new Error('Cancelled'), { cancelled: true }); const a = o, m = Math.min(PART, n - a); o += m; raw.set(await this.part(BUFFER + buffer, a, m), at + a); got += m; progress(Math.min(pcm.length, got), pcm.length); } };
          try { if (stop()) throw Object.assign(new Error('Cancelled'), { cancelled: true }); await copy(buffer, at, (n + 3) & ~3); await Promise.all([fetch(), fetch()]); } catch (e) { error = error || e; return; }
        }
      };
      try { await Promise.all([worker(0), worker(1)]); } finally { if (!keep || error) try { await this.end(true); } catch (e) {  } }
      if (error) throw error; for (let c = 0; c < dev.chs; c += 1) pcm.set(raw.subarray(c * size, c * size + dev.len), c * dev.len);
      if (P6.crc32(pcm) !== dev.crc) throw Object.assign(new Error('The audio didn’t arrive intact; try again'), { code: DAMAGED });
      return { chs: dev.chs, rate: dev.rate, len: dev.len, crc: dev.crc, pcm };
    }

    async settings() { const b = await this.zone(PADS), v = dv(b); return Array.from({ length: P6.PADS }, (_, i) => (v.getInt32(i * SETTINGS, true) < 0 ? null : b.slice(i * SETTINGS, (i + 1) * SETTINGS))); }

    records() { return this.zone(RECORDS); }
    recordsOf(first, count) { return this.part(RECORDS, first * 72, count * 72); }
    record(pad) { return pad === 48 ? this.part(GRAN, 0, 108) : this.part(RECORDS, pad * 72, 72); }
    chops(pad, lanes) { return this.zone(LIVE, undefined, pad, lanes); }

    watch(pad = null, on = true, all = false) { return this.ask(WATCH, [pad === null ? 255 : pad, on ? 1 : 0, all ? 1 : 0], (r) => r.length === 1); }

    levels(on = true) { return this.ask(LEVELS, [on ? 1 : 0], (r) => r.length === 1); }
    effort(fresh = true) { return this.ask(EFFORT, [fresh ? 1 : 0], (r) => r.length === 96); }

    hush() { try { this.send(message(WATCH, 127, [255, 0, 0])); } catch (e) {  } }

    async glance(pad) { const [a, used] = await Promise.all([this.part(LIVE, 16, 4, pad), this.part(LIVE, 3680, 64, pad)]); return { mode: a[0], sel: a[1], used }; }

    set(pad, chop, list) {
      const [p, v] = list[0] || [255, 0], [q, w] = list[1] || [255, 0]; return this.job(SET, 0, (pad | (chop === null ? 255 : chop) << 8 | p << 16 | q << 24) >>> 0, v >>> 0, w >>> 0, this.wait);
    }
    setChops(pad, image) { return this.deliver(CHOPS, 0, pad, image); }

    get each() { return this.protocol === PROTOCOL; }
    setEach(pad, list) { const b = new Uint8Array(68 * list.length); list.forEach(([n, values], k) => { b[k * 68] = n; b.set(values, k * 68 + 4); }); return this.deliver(EACH, 0, pad, b); }
    play(pad, chop, on) { return this.job(PLAY, 0, pad | (chop === null ? 255 : chop) << 8 | (on ? 1 : 0) << 16, 0, 0, this.wait); }

    async keep(pads, effects = false) { for (let k = 0; k < pads.length || (effects && !k); k += 4) { let a = 0, b = 0; for (const i of pads.slice(k, k + 4)) if (i < 32) a |= 1 << i; else b |= 1 << (i - 32); await this.job(KEEP, 0, a >>> 0, b >>> 0, effects && !k ? 1 : 0); } }
    reload(pad) { return this.job(RELOAD, 0, pad); }
    async end(quiet = false) { await this.job(END, 0, quiet ? 1 : 0, 0, 0, 3000); }
    async download() {
      const t = performance.now(); for (let k = 0; k < 4; k += 1) await this.zone(CATALOG);
      return { ok: true, speed: 4 * SIZE[CATALOG] / (performance.now() - t) * 1000 };
    }
  }

  function used(state, samples = state.samples) {
    const map = new Uint8Array(P6.PAGES), F = dv(state.raw.phrases);
    const mark = (s) => map.fill(1, P6.start(s), P6.start(s) + P6.pages(s));
    samples.forEach(mark);
    for (let i = 0; i < P6.PADS; i += 1) {
      const w = (k) => F.getUint32(i * 24 + k * 4, true), chs = w(0);
      if (chs !== 1 && chs !== 2) continue;
      if (w(2) >= P6.FLAG) mark({ chs, top: w(2), len: w(4) }); else map.fill(1, w(2) * 16, (w(2) + chs * w(3)) * 16);
    }
    return map;
  }
  const free = (map) => map.reduce((n, x) => n + (x ? 0 : 1), 0);
  function largest(map) {
    let best = 0, run = 0; for (const x of map) { run = x ? 0 : run + 1; if (run > best) best = run; }
    return best;
  }

  function findRoom(map, n) {
    let best = -1, size = Infinity;
    for (let a = 0; a < map.length; a += 1) {
      if (map[a]) continue;
      let b = a; while (b < map.length && !map[b]) b += 1;
      if (b - a >= n && b - a < size) { best = a; size = b - a; }
      a = b;
    }
    return best;
  }

  function padsUsing(state, tops) {
    const A = dv(state.raw.pads), F = dv(state.raw.phrases), out = [];
    const uses = (f) => f >= 0 && f < P6.PADS && F.getUint32(f * 24, true) > 0 && tops.includes(F.getUint32(f * 24 + 8, true));
    for (let i = 0; i < P6.PADS; i += 1) if (uses(i) || uses(A.getInt32(i * 232, true))) out.push(i);
    return out;
  }
  function trim(d, least = 4) {
    let n = d.length; while (n > least && d[n - 1] === 0xff) n -= 1;
    return d.subarray(0, Math.min(d.length, Math.ceil(n / 4) * 4));
  }
  function padIndexes(b) {
    const o = new Uint8Array(P6.PADS * 4);
    for (let i = 0; i < P6.PADS; i += 1) o.set(b.subarray(i * 232, i * 232 + 4), i * 4);
    return o;
  }

  function readPads(raw, samples) {
    const A = dv(raw.pads), F = dv(raw.phrases);
    return Array.from({ length: P6.PADS }, (_, i) => {
      const f = A.getInt32(i * 232, true);
      if (f < 0 || f >= P6.PADS || !F.getUint32(f * 24, true)) return null;
      return samples.findIndex((s) => s.top === F.getUint32(f * 24 + 8, true));
    });
  }
  return { Link, pack, unpack, news, loud, message, used, free, largest, findRoom, padsUsing, trim, CHANGED, INFO, CATALOG, PHRASES, PADS, LIMITS };
});
