/* Sends the draft to the P-6. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./usb.js'), require('./draft.js'));
  else root.Sync = factory(root.P6, root.P6USB, root.Draft);
})(typeof self !== 'undefined' ? self : this, function (P6, U, Draft) {
  'use strict';
  const BATCH = { count: 64, bytes: 1.5e6 }, RECORDING = 130;
  const LAZY = 64, USED = 3680;

  const NO_TONE = Array(11).fill(0), TOP = [4, 1, 127, 7, 4, 127, 1];
  const legal = (t) => NO_TONE.map((_, k) => { const x = t[k] || 0; return k > 3 ? Math.min(x, TOP[k - 4]) : k && x === 128 ? 0 : x; });
  const bundle = ({ block, own, chops, tone }) => { const n = 232 + (own ? 2 : 0) + (own && chops ? 4096 : 0), t = !own || !tone ? 0 : tone[10] || tone[8] > 2 ? 11 : tone.slice(4).some((x) => x) ? 10 : tone.some((x) => x) ? 4 : 0, o = new Uint8Array(n + t); o.set(block); if (own) o.set(own, 232); if (own && chops) o.set(chops, 234); if (t) o.set(tone.slice(0, t), n); return o; };
  const unbundle = (o) => ({ block: o.slice(0, 232), own: o.length > 232 ? [o[232], o[233]] : null, chops: o.length >= 4330 ? o.slice(234, 4330) : null, tone: legal(o.length % 4096 === 245 ? o.slice(-11) : o.length % 4096 === 238 ? o.slice(-4) : o.length % 4096 === 244 ? o.slice(-10) : NO_TONE) });

  async function chopsOf(link, pad, rec) { const c = await link.chops(pad); if (c[16] !== 1 || !c[USED]) return null; const s = c[17]; if (s < 64) c.set(rec.subarray(1, 53), 96 + s * 56 + 1); return c; }

  async function settingsOf(link, info) {
    const out = (await link.settings()).map((block) => block && { block, own: null, chops: null, tone: null }); if (!info.edit) return out; const rec = await link.records();
    for (let i = 0; i < P6.PADS; i += 1) if (out[i]) { const r = rec.subarray(i * 72, i * 72 + 72); out[i].own = [r[53], r[55]]; out[i].tone = legal(r.subarray(56, 67)); if (r[54] === LAZY) out[i].chops = await chopsOf(link, i, r); }
    return out;
  }
  const LATER = { 2: 'menu', 3: 'playing', 4: 'recording', 13: 'tidying' };

  function room(draft, state) {
    const now = new Set(draft.now.samples.map((s) => s.id)); let n = U.free(U.used(state));
    for (const s of draft.base.samples) if (!now.has(s.id)) n += draft.shape(s).pages;
    for (const s of draft.now.samples) if (draft.isNew(s.id)) n -= draft.shape(s).pages;
    return n;
  }

  function problem(draft, state) {
    const left = room(draft, state), n = draft.now.samples.length;
    if (left < 0) return { kind: 'full', pages: -left };
    const long = draft.now.samples.find((s) => draft.isNew(s.id) && !draft.fits(s)); if (long) return { kind: 'long', id: long.id, name: long.name };
    if (n > P6.MAX_SAMPLES) return { kind: 'many', count: n - P6.MAX_SAMPLES };
    return null;
  }

  async function save(o) {
    const { link, draft, audio, stopped = () => false, batch = BATCH } = o, on = { phase() {}, bytes() {}, saved() {}, state() {}, ...o.on };
    const gone = new Set();
    let state = o.state, ready = [], settings = null;
    const cancelled = () => Object.assign(new Error('You stopped the save'), { cancelled: true });
    const read = async () => {
      const n = await link.state(state); if (n.info.pool !== 1) throw new Error('The P-6’s pool isn’t ready');
      state = n; draft.load(state); on.state(state);
    };
    const release = async () => { try { await link.end(); } catch (e) {  } };

    async function idle() {
      for (;;) {
        if (stopped()) throw cancelled();
        try { await link.makeRoom(1); return; } catch (e) {
          if (e.code === 12) return;
          if (!LATER[e.code]) throw e;
          on.phase('wait', LATER[e.code]); await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    const padWork = () => draft.now.pads.flatMap((p, i) => { const b = draft.base.pads[i]; if (Draft.same(p, b) || (b && b.id !== Draft.OUT && !p && !draft.sample(b.id))) return []; return [{ i, to: p, from: b }]; });

    function settingsFor({ i, to }) {
      const n = to.set === null ? (settings && settings.emptied.has(i) ? i : null) : to.set; if (n === null || (typeof n === 'number' && !settings)) return null;
      const from = typeof n === 'string' ? unbundle(Uint8Array.from(atob(n), (c) => c.charCodeAt(0))) : settings.pads[n] && { ...settings.pads[n], block: settings.pads[n].block.slice() }; if (!from) return null; const b = from.block;
      if (typeof n === 'number' && settings.ids[n] !== to.id) { const v = new DataView(b.buffer), f = draft.items.get(to.id).dev.len / 2; v.setUint32(0x14, 0, true); v.setUint32(0x28, f, true); v.setUint32(0x2c, f, true); if (from.chops) { from.chops = null; v.setUint32(0x10, 1, true); } }
      return from;
    }
    async function remember() {
      if (settings || !state.info.full || !padWork().length) return;
      settings = { pads: await settingsOf(link, state.info), ids: draft.base.pads.map((p) => p && p.id), emptied: new Set(), touched: new Set() };
      const was = draft.kept; draft.kept = settings;
      if (was) for (const i of was.touched) { settings.pads[i] = was.pads[i]; settings.ids[i] = was.ids[i]; settings.touched.add(i); if (was.emptied.has(i) && !draft.base.pads[i]) settings.emptied.add(i); }
    }

    async function tones(full) {
      const list = state.info.tone ? full.filter((x) => x.set) : []; if (!list.length) return []; const rec = await link.records(), out = [];
      for (const { i, set } of list) {
        const now = rec.subarray(i * 72 + 56, i * 72 + 67), want = legal(set.tone || NO_TONE), diff = want.map((_, k) => k).filter((k) => now[k] !== want[k]).map((k) => [0x2e + k, k && k < 4 && want[k] > 127 ? want[k] - 256 : want[k]]);
        for (let k = 0; k < diff.length; k += 2) await link.set(i, null, diff.slice(k, k + 2)); if (diff.length) out.push(i);
      }
      return out;
    }
    async function pads() {
      if (!state.info.full) return; await remember();
      for (let k = 0; ; k += 1) {
        const work = padWork(), at = new Map(draft.order.map((id, n) => [id, n])), clear = work.filter((x) => !x.to), put = work.filter((x) => x.to && at.has(x.to.id)); if (!clear.length && !put.length) return;
        on.phase('pads');
        try {
          if (clear.length) await link.clear(clear.map((x) => x.i));
          const full = put.map((x) => ({ i: x.i, sample: at.get(x.to.id), set: settingsFor(x) })), cut = full.filter((x) => x.set && x.set.chops && state.info.edit);
          if (put.length) await link.put(state.info.catalog, full.map((x) => ({ pad: x.i, sample: x.sample, settings: x.set && x.set.block, own: state.info.edit && x.set ? x.set.own : null })));
          for (const x of cut) try { await link.setChops(x.i, x.set.chops); } catch (e) { if (e.code !== 5) throw e; }
          const heard = await tones(full); if (cut.length || heard.length) await link.keep([...new Set([...cut.map((x) => x.i), ...heard])]);
        } catch (e) { if (e.code !== U.CHANGED || k > 3) throw e; await read(); continue; }
        for (const x of [...clear, ...put]) { settings.touched.add(x.i); settings.emptied.delete(x.i); }
        draft.settlePads([...clear, ...put].map((x) => x.i)); await read(); return;
      }
    }

    async function commit() {
      const target = draft.ready(draft.now, gone), { folders, samples, parents } = draft.catalog(target), keep = new Set(target.samples.map((s) => s.id));
      if (Draft.same(target, draft.ready(draft.base))) return true;
      const packed = P6.packCatalog(folders, samples, parents), check = P6.readCatalog(packed);
      if (!check) throw new Error('That change isn’t possible');
      const tops = draft.base.samples.filter((s) => !keep.has(s.id)).map((s) => draft.items.get(s.id).dev.top), used = tops.length ? U.padsUsing(state, tops) : [];
      if (used.length) await link.clear(used); if (settings) for (const i of used) { settings.emptied.add(i); settings.touched.add(i); }
      try { await link.list(state.info.catalog, folders, samples, parents); } catch (e) {
        if (e.code !== U.CHANGED) throw e;
        await read(); return Draft.same(draft.ready(draft.now, gone), draft.ready(draft.base));
      }
      draft.settle(target);
      const crc = new DataView(packed.buffer).getUint32(28, true);
      state = { ...state, info: { ...state.info, catalog: crc }, raw: { ...state.raw, catalog: packed } }; await read(); return true;
    }
    async function store() {
      const some = ready; ready = []; if (!some.length) return;
      if ((await link.info()).catalog !== state.info.catalog) { await read(); return; }
      for (const x of some) Object.assign(draft.items.get(x.id), { dev: x.dev, sent: x.dev });
      let done = false;
      try { done = await commit(); } finally { if (!done) for (const x of some) if (!draft.base.samples.some((s) => s.id === x.id)) draft.items.get(x.id).dev = null; }
      if (done) { on.saved(some); await pads(); }
    }
    const occupied = () => { const m = U.used(state); for (const { dev } of ready) m.fill(1, P6.start(dev), P6.start(dev) + P6.pages(dev)); return m; };
    const gather = async (n) => { if (await link.makeRoom(n, (p) => on.phase('tidy', p))) await read(); };

    try {
      await read(); await idle(); await read();
      on.phase('list');
      await remember();
      const settle = async () => { for (let k = 0; ; k += 1) { await pads(); if (await commit()) break; if (k > 3) throw new Error('The P-6 keeps changing; try again'); } await pads(); };
      await settle();
      const total = () => draft.listed().filter((s) => draft.isNew(s.id)).length, all = total(); let next = null, bytes = 0, tries = 0;
      const waiting = () => { const has = new Set(ready.map((x) => x.id)); return draft.listed().filter((s) => draft.isNew(s.id) && !has.has(s.id)); };
      for (;;) {
        const list = waiting();
        if (!list.length || stopped()) { await store(); if (stopped() || !waiting().length) break; if ((tries += 1) > 3) throw new Error('The P-6 keeps changing; try again'); continue; }
        const s = list[0]; on.phase('audio', { sample: s, index: all - list.length + 1, total: all });
        const enc = await (next && next.id === s.id ? next.enc : audio(s)); next = null;
        if (list[1]) { const enc2 = audio(list[1]); enc2.catch(() => {}); next = { id: list[1].id, enc: enc2 }; }
        const need = P6.pages(enc), left = U.free(occupied()); let first = U.findRoom(occupied(), need);
        if (left < need) {
          if (ready.length) { await store(); continue; }
          const held = waiting().filter((x) => draft.original(x) && !gone.has(x.id)); if (!held.length) throw new Error(`“${s.name}” doesn’t fit on the P-6`);
          for (const x of held.includes(s) ? [s] : held) gone.add(x.id); on.phase('list'); await settle(); continue;
        }
        if (first < 0) {
          await store(); await gather(need); on.phase('audio', { sample: s, index: all - list.length + 1, total: all });
          first = U.findRoom(occupied(), need); if (first < 0) throw new Error('The P-6 couldn’t make room');
        }
        const start = bytes, real = enc.len * enc.chs;
        try { await link.audio(first, enc.raw, (n) => { bytes += n; on.bytes(Math.min(bytes, start + real)); }, stopped); } catch (e) { if (e.cancelled) continue; throw e; }
        bytes = start + real; on.bytes(bytes);
        ready.push({ id: s.id, enc, dev: { chs: enc.chs, used: enc.used, top: P6.FLAG + first, rate: enc.rate, len: enc.len, crc: enc.crc } });
        if (ready.length >= batch.count || ready.reduce((n, x) => n + x.dev.len * x.dev.chs, 0) >= batch.bytes) await store();
      }
      if (stopped() && waiting().length) throw cancelled();
      const map = U.used(state); if (U.free(map) >= RECORDING && U.largest(map) < RECORDING) await gather(RECORDING);
      const tuned = (o.tuned || []).filter((i) => draft.base.pads[i]); if ((tuned.length || o.effects) && state.info.edit) { on.phase('pads'); await link.keep(tuned, !!o.effects); }
      await release(); await read(); draft.kept = null;
      return state;
    } catch (e) {
      try { await store(); } catch (x) {  }
      await release();
      try { await read(); e.state = state; } catch (x) { e.state = null; }
      throw e;
    }
  }
  return { save, room, problem, settingsOf, bundle, unbundle, RECORDING, BATCH };
});
