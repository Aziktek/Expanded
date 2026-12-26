/* Mixer screen. */
(function (root) {
  'use strict';
  const { h, s, icon } = UI, P = Params, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), BANK = 0.118, STEP = 0.126, NEAREST = 6.4;
  const pan = (v) => (v === 64 ? 'C' : v < 64 ? `L ${64 - v}` : `R ${v - 64}`), centre = (p) => { const b = Math.floor(p / 6); return b * STEP + (p - b * 6 + 0.5) / 6 * BANK; };
  const VOLUME = { n: 0x22, label: 'Volume', tip: 'Volume: 100 is the original; 127 is 12 dB more' }, ROWS = [{ n: 0x24, label: 'Pan', text: pan, mid: 64, on: (v) => !v(0x23) }, { n: 0x26, label: 'Delay', tip: 'Send to the delay' }, { n: 0x27, label: 'Reverb', tip: 'Send to the reverb' }];

  const GRAN = P.GRAN, MOVE = 0x1e, MOVES = ['', 'Alternate', 'Ping-pong', 'Random'], SELF = [{ ...VOLUME, n: 0x1d }, [{ n: 0x1f, label: 'Pan', text: pan, mid: 64, say: (v) => MOVES[v(MOVE)], tip: 'Pan. Moving this control switches Alternate, Ping-pong or Random to fixed pan' }, { ...ROWS[1], n: 0x21 }, { ...ROWS[2], n: 0x22 }]];
  const { Strip, scale, MARKS, LOOK } = Effects;

  function Mixer(o) {
    const { live } = o; let on = false, z = clamp(o.zoom || 3.43, 1, NEAREST), x = 0, owed = false, moved = false;

    function channel(pad) {
      const can = () => o.state(pad) === 'ok' && !!live.recOf(pad) && live.free(pad) !== undefined, ok = () => !o.locked() && can(), gran = pad === GRAN, n = gran ? 'Granular' : P6.padName(pad), T = P.table(pad), [loud, lines] = gran ? SELF : [VOLUME, ROWS];

      function group(k) {
        const l = live.free(pad); if (!l) return null; const ids = l.map((x) => x.i), sent = l.map((x) => P.get(P.PAD, x.rec, k)), was = o.balance[`${pad}/${k}`]; if (was && was.ids.join() === ids.join() && was.sent.join() === sent.join()) return was;
        const ref = Level.common(k, sent); return { ids, base: sent, ref, at: ref, sent };
      }
      const V = (k) => { const g = k === 0x23 ? null : group(k); return g ? g.at : P.get(T, live.recOf(pad), k); };
      const place = (k, g) => { o.balance[`${pad}/${k}`] = g; o.kept(); live.spread(pad, (_, i) => { const at = g.ids.indexOf(i); return at < 0 ? [] : [[k, g.sent[at]]]; }); };
      function change(list, label) {
        if (!ok()) return; const [[k, v]] = list, g = group(k), was = g ? g.at : V(k), loose = gran && k === 0x1f && V(MOVE); if (was === v && !loose) return; let undo = () => live.setOn(pad, loose ? [[k, was], [MOVE, loose]] : [[k, was]]), redo = () => live.setOn(pad, gran && k === 0x1f ? [[MOVE, 0], [k, v]] : [[k, v]]);
        if (g) { const now = { ...g, at: v, sent: Level.shift(k, g.base, g.ref, v) }, back = (x) => async () => { await live.chopsOf(pad); place(k, x); }; place(k, now); undo = back(g); redo = back(now); } else redo();
        o.note(`${label} of ${n}`, { key: `${pad}/${g ? 'all' : null}/${k}`, undo, redo });
      }
      const c = { table: T, V, ok, change, locked: () => o.locked(), rate: () => 44100, frames: () => 1 }, strip = Strip(n);
      const name = h('span'), chop = h('em'), marks = s('path'), up = h('span', { class: 'vn', 'aria-hidden': 'true' });
      const head = h('button', { type: 'button', class: 'nm', onclick: () => o.open(pad, true) }, h('small', { 'data-s': gran ? 'Grn' : null }, n, chop), name), fader = PadDial(loud, c, { cls: 'fa', name: `Volume of ${n}`, up: true, kids: (out) => [h('i', { class: 'f' }), s('svg', { class: 'cps', viewBox: '0 0 10 127', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, marks), up, strip.meter, scale(MARKS, Level.place), h('span', { class: 'hn' }, out)] });
      const rows = lines.map((r) => PadDial(r, c, { cls: 'hv', name: `${r.label} of ${n}` })), dials = [fader, ...rows], e = h('div', { class: gran ? 'cn gn' : 'cn', role: 'group', 'aria-label': gran ? n : `Pad ${n}` }, head, strip.peak, dials.map((d) => d.e)); let was = '', sound = '';

      const settings = (l) => { const r = live.recOf(pad); if (gran) return r.join(); return (l ? [...l.map((x) => x.i + ':' + x.rec.subarray(0, P.C.OWN).join()), r.subarray(P.C.OWN, 66).join()] : [r.subarray(0, 66).join()]).join('|'); };
      return { pad, e, show: strip.show, update() {
        const t = o.name(pad), yes = can(), l = yes ? live.free(pad) : null, many = l && l.length > 1 ? l.length : 0, at = many ? l.map((x) => P.get(P.PAD, x.rec, 0x22)) : [], now = [t, yes, at, o.active() === pad, o.title(pad)].join('|');
        if (now !== was) { was = now; name.textContent = up.textContent = t; chop.textContent = many ? ` · ${many} chops` : ''; marks.setAttribute('d', [...new Set(at)].map((v) => `M0 ${127 - v}H10`).join('')); head.title = o.title(pad) + (many ? `\nThis moves its ${many} chops together and keeps the balance between them` : ''); e.classList.toggle('cur', o.active() === pad); e.classList.toggle('void', !yes); }
        if (gran) { const b = yes ? String(Math.floor(V(0) / 6)) : 'x'; if (e.dataset.bank !== b) e.dataset.bank = b; }
        if (!yes) { sound = ''; return; } for (const d of dials) d.update(); const s = settings(l); if (sound && s !== sound) strip.restart(); sound = s;
      }, level: strip.feed, still: strip.still };
    }
    const all = Array.from({ length: 49 }, (_, i) => channel(i)), desk = h('div', { class: 'dk' }, Array.from({ length: 8 }, (_, b) => h('section', { class: 'bn', 'data-bank': b, 'aria-label': `Bank ${'ABCDEFGH'[b]}` }, h('h2', {}, 'ABCDEFGH'[b]), all.slice(b * 6, b * 6 + 6).map((c) => c.e))));
    const port = h('div', { class: 'vp' }, desk), ends = Effects(o.effects); ends.box.firstChild.after(all[GRAN].e); o.box.append(port, ends.box); let moving = new Set();
    const paint = () => { if (on) { look(); for (const c of all) c.update(); ends.refresh(); } };

    const edge = (cls, label, right) => h('button', { type: 'button', class: 'eg ' + cls, 'aria-label': label, title: 'Drag to change the zoom', onpointerdown: (e) => stretch(e, right), onkeydown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); zoom(d === (right ? 1 : -1) ? 1 / 1.15 : 1.15); } } });
    const left = h('i', { class: 'dim' }), rest = h('i', { class: 'dim r' }), thumb = h('button', { type: 'button', class: 'th', 'aria-label': 'Visible part of the mixer', title: 'Drag to move along the mixer', onkeydown: (e) => { const k = { ArrowLeft: () => move(x - 1 / z / 6), ArrowRight: () => move(x + 1 / z / 6), '+': () => zoom(1.3), '-': () => zoom(1 / 1.3) }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); k(); } } });
    const frame = h('div', { class: 'box' }, edge('', 'Left edge of the view', false), edge('r', 'Right edge of the view', true), thumb), seen = h('b'), tool = (i, label, fn) => h('button', { type: 'button', class: 'rb', 'aria-label': label, title: label, onclick: fn }, icon(i));
    const less = tool('minus', 'Zoom out: more pads', () => zoom(1 / 1.35)), more = tool('plus', 'Zoom in: fewer, larger pads', () => zoom(1.35)), whole = tool('whole', 'Show all 48', () => move(0, 1));
    const kind = (id, label, title) => h('button', { type: 'button', title, onclick: () => { LOOK.volume = id === 'volume'; look(); o.looked(id); } }, label), heard = kind('volume', 'Loudness', ''), tall = kind('peak', 'Peak', 'Meters show the peak: good for spotting clipping, not for comparing loudness'); LOOK.volume = o.look !== 'peak'; let looks = '';
    function look() { LOOK.able = o.hears(); const now = `${LOOK.volume}/${LOOK.able}`; if (now === looks) return; looks = now; const v = LOOK.volume && LOOK.able; heard.disabled = !LOOK.able; heard.title = LOOK.able ? 'Meters show loudness: two pads with the same number sound equally loud' : 'Requires Expanded 1.0'; heard.setAttribute('aria-pressed', String(v)); tall.setAttribute('aria-pressed', String(!v)); for (const c of all) c.show(); ends.show(); }
    o.tools.append(h('div', { class: 'tx', role: 'group', 'aria-label': 'What the meters show' }, heard, tall), less, h('span', {}, seen, ' of 48'), more, whole);
    function move(nx, nz = z) { z = clamp(nz, 1, NEAREST); x = clamp(nx, 0, 1 - 1 / z); place(); }
    function place() {
      const one = 1 / z, pct = (v) => (v * 100).toFixed(3) + '%'; frame.style.left = left.style.width = pct(x); frame.style.width = pct(one); rest.style.width = pct(Math.max(0, 1 - x - one)); desk.style.width = pct(z); o.box.style.setProperty('--z', z.toFixed(4)); desk.style.transform = `translateX(-${pct(x)})`;
      seen.textContent = Math.min(48, Math.round(48 / z)); less.disabled = whole.disabled = z <= 1.001; more.disabled = z >= NEAREST - 0.001; clearTimeout(place.later); place.later = setTimeout(() => o.zoomed(z), 400);
    }

    function zoom(k, at = null) { const one = 1 / z, nz = clamp(z * k, 1, NEAREST), p = o.active(), f = at !== null ? at : p === null || p === GRAN ? -1 : centre(p), fix = f > x && f < x + one ? f : x + one / 2; move(fix - (fix - x) * z / nz, nz); }
    const center = (p) => { if (p !== GRAN) move(centre(p) - 0.5 / z); };
    function follow(e, fn) {
      if (e.button) return; e.preventDefault(); e.stopPropagation(); moved = false; const x0 = e.clientX, width = o.rib.getBoundingClientRect().width; const go = (m) => { if (!moved && Math.abs(m.clientX - x0) < 4) return; if (!moved) { moved = true; o.rib.classList.add('grab'); desk.classList.add('grab'); } fn((m.clientX - x0) / width); };
      const end = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); o.rib.classList.remove('grab'); desk.classList.remove('grab'); setTimeout(() => { moved = false; }, 0); }; addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    }
    function stretch(e, right) { const a = x, b = x + 1 / z; e.currentTarget.focus({ preventScroll: true }); follow(e, (d) => { if (right) { const w = clamp(b - a + d, 1 / NEAREST, 1 - a); move(a, 1 / w); } else { const s = clamp(a + d, 0, b - 1 / NEAREST); move(s, 1 / (b - s)); } }); }
    o.rib.addEventListener('pointerdown', (e) => { if (!on || e.target.closest('.eg')) return; const r = o.rib.getBoundingClientRect(), at = (e.clientX - r.left) / r.width, one = 1 / z, from = at >= x && at <= x + one ? x : at - one / 2; if (e.target === thumb) thumb.focus({ preventScroll: true }); follow(e, (d) => move(from + d)); });
    o.rib.addEventListener('click', (e) => { if (on && moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    const wheel = (e) => { if (!on) return; e.preventDefault(); const r = port.getBoundingClientRect(), edge0 = parseFloat(getComputedStyle(port).paddingLeft), wide = r.width - edge0, one = 1 / z; if (e.ctrlKey || e.metaKey) { const at = x + clamp((e.clientX - r.left - edge0) / wide, 0, 1) * one; zoom(Math.exp(-clamp(e.deltaY, -120, 120) / 300), at); return; } const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; move(x + d / wide * one); };
    o.box.addEventListener('wheel', wheel, { passive: false }); o.rib.addEventListener('wheel', wheel, { passive: false });

    return {
      show(yes) { if (yes === on) { paint(); return; } on = yes; o.box.hidden = o.tools.hidden = !on; o.rib.classList.toggle('map', on); if (on) { o.rib.append(left, rest, frame); const p = o.active(); if (p !== null && p !== GRAN) center(p); else move(x); paint(); } else { ends.close(); ends.still(); for (const p of moving) all[p].still(); moving.clear(); for (const e of [left, rest, frame]) e.remove(); } },
      refresh() { if (owed || !on) return; owed = true; requestAnimationFrame(() => { owed = false; paint(); }); }, center, zoom,

      get banks() { const a = x, b = x + 1 / z; return Array.from({ length: 8 }, (_, i) => i).filter((i) => i * STEP < b && i * STEP + BANK > a); },

      meter(pads, level, now) { if (!on) return false; const out = ends.meter(level, now); for (const p of pads) if (p <= GRAN) moving.add(p); for (const p of moving) if (!all[p].level(level(p), now)) moving.delete(p); return moving.size > 0 || out; },
    };
  }
  root.Mixer = Mixer;
})(self);
