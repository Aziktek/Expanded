/* Delay, Reverb and Master channels. */
(function (root) {
  'use strict';
  const { h, icon } = UI, P = Params, ON = P.EFFECTS, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const NOTES = ['1/128', '1/64T', '1/128.', '1/64', '1/32T', '1/64.', '1/32', '1/16T', '1/32.', '1/16', '1/8T', '1/16.', '1/8', '1/4T', '1/8.', '1/4'], LOW = [0, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800], HIGH = [630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 0];
  const hz = (f) => (!f ? 'No' : f < 1000 ? `${f} Hz` : `${f / 1000} kHz`), millis = (v) => (v < 10 ? v + 1 : v < 55 ? 2 * v - 8 : Math.min(740, Math.round(100 + (v - 54) * 10 / 3))), synced = (V) => V(0) === 1;
  const KIND = ['Ambience', 'Room', 'Hall 1', 'Hall 2', 'Plate', '', 'Modulated'];
  const TIME = { n: 1, label: 'Time', tip: 'Delay time (d.tiM)', top: (V) => (synced(V) ? 15 : 255), def: (V) => (synced(V) ? 14 : 174) }, BACK = { n: 3, label: 'Feedback', tip: 'How much it repeats (d.Fbk)' }, SEND = { n: 8, label: 'To reverb', tip: 'How much the delay sends to the reverb (d.to.r)' };
  const DELAY = [BACK, TIME, SEND, { n: 5, label: 'Low cut', text: (v) => hz(LOW[v]), tip: 'Removes lows from the repeats (d.L.Ct)' }, { n: 6, label: 'High cut', text: (v) => hz(HIGH[v]), tip: 'Removes highs from the repeats (d.H.Ct)' }];
  const LONG = { n: 10, label: 'Time', tip: 'How long it takes to die away (r.tiM)' }, PRE = { n: 12, label: 'Pre-delay', text: (v) => v + ' ms', tip: 'How long before it starts (r.P.dL)' };
  const REVERB = [LONG, PRE, { n: 15, label: 'Density', tip: 'Reverb density (r.dnS)' }, { n: 13, label: 'Low cut', text: (v) => hz(LOW[v]), tip: 'Removes lows from the reverb (r.L.Ct)' }, { n: 14, label: 'High cut', text: (v) => hz(HIGH[v]), tip: 'Removes highs from the reverb (r.H.Ct)' }];
  const TYPE = { n: 9, label: 'Type', text: (v) => KIND[v], tip: 'Reverb type (r.tyP)' }, options = (l) => l.map(([value, label, title]) => ({ value, label, title }));
  const CLOCK = { pick: 0, label: 'Delay time', options: options([[0, 'Free', 'Time in milliseconds (d.Syn)'], [1, 'Tempo sync', 'Time in note values, following the tempo (d.Syn)']]) }, CROSS = { pick: 4, label: 'Repeats', options: options([[0, 'Normal', 'Each side repeats its own signal (d.F.Md)'], [1, 'L → R', 'Repeats cross from left to right (Cr.Lr)'], [2, 'R → L', 'Repeats cross from right to left (Cr.rL)']]) };
  const WHERE = { pick: 7, label: 'Delay level', options: options([[0, 'Before', 'Level acts before the delay (PrE)'], [1, 'After', 'Level acts after the delay (PoSt)']]) }, KINDS = { pick: 9, label: 'Reverb type', options: options(KIND.flatMap((t, i) => (t ? [[i, t]] : []))) }, SCOPE = { pick: 16, label: 'These settings apply to', options: options([[1, 'The whole P-6', 'The same in every pattern (GL.d.r)'], [0, 'This pattern', 'Each pattern has its own (GL.d.r)']]) };

  const LOOK = { volume: true, able: false };

  function Strip(name, place = Level.place, hot = 0.05) {
    const tall = new Level.Bar(), full = new Level.Bar(), now = () => (LOOK.volume && LOOK.able ? full : tall), number = (db) => (db <= -60 ? '−∞' : `${db > 0.05 ? '+' : db < -0.05 ? '−' : ''}${Math.abs(db).toFixed(1)}`), meter = h('span', { class: 'mt', 'aria-hidden': 'true' }, h('i'), h('i', { class: 'r' }), h('u')); let drawn = '';
    const peak = h('button', { type: 'button', class: 'pk', 'data-v': '−∞', 'aria-label': `Highest level of ${name}: reset`, onclick: () => { tall.clear(); full.clear(); show(); } });
    function show() {
      const bar = now(), pos = [bar.l, bar.r, bar.hold].map((d) => (d <= -60 ? 0 : place(d) * 100).toFixed(1)), all = pos.join(); if (all !== drawn) { drawn = all; meter.style.setProperty('--l', pos[0] + '%'); meter.style.setProperty('--r', pos[1] + '%'); meter.style.setProperty('--h', pos[2] + '%'); }
      const t = number(bar.top), over = tall.top > hot; if (peak.dataset.v !== t) peak.dataset.v = t; if (peak.hasAttribute('data-hot') !== over) peak.toggleAttribute('data-hot', over);
      const tip = `${LOOK.able ? `Loudness: ${number(full.top)} dB at most\n` : ''}Peak: ${number(tall.top)} dB${over ? ', over the limit' : ''}\nClick to reset`; if (peak.title !== tip) peak.title = tip;
    }
    show(); return { meter, peak, number, show, feed(value, time) { const a = tall.feed(value, time), b = full.feed(Level.heard(value), time); show(); return a || b; }, still() { tall.still(); full.still(); show(); }, restart() { const t = performance.now(); tall.restart(t); full.restart(t); show(); } };
  }
  const scale = (marks, place) => h('span', { class: 'db', 'aria-hidden': 'true' }, marks.map(([d, t]) => h('s', { style: `bottom:${(place(d) * 100).toFixed(2)}%` }, t)));

  function Effects(o) {
    const { live } = o, rec = () => live.recOf(ON), V = (n) => P.get(P.FX, rec(), n), ok = () => !!rec() && !o.locked(); let open = false;

    const times = [174, 14], send = (n, v) => { if (!rec()) return; o.changed(n); if (!n) times[V(0)] = V(1); live.setOn(ON, [[n, v]]); if (!n) { const r = rec().slice(); r[1] = times[v]; live.seen.set(ON, r); } };

    const maker = (who) => ({ table: P.FX, V, ok, locked: () => !ok(), rate: () => 44100, frames: () => 1, change([[n, v]], label) { if (!ok()) return; const was = V(n); if (n === 9 && v === 5) v = was > 5 ? 4 : 6; if (v === was) return; send(n, v); o.note(`${label}${who}`, { key: `efx/${n}`, undo: () => send(n, was), redo: () => send(n, v) }); } });
    const cd = maker(' of the delay'), cr = maker(' of the reverb'), cs = maker(''), time = (unit) => ({ ...TIME, text: (v) => (synced(V) ? NOTES[Math.min(15, v)] : millis(v) + unit), tip: `${TIME.tip}; free, in milliseconds` });

    function channel(id, name, c, level, rows) {
      const strip = Strip(name === 'Reverb' ? 'the reverb' : 'the delay'), up = h('span', { class: 'vn', 'aria-hidden': 'true' }, name), who = name === 'Reverb' ? 'of the reverb' : 'of the delay';
      const head = h('button', { type: 'button', class: 'nm', title: `All settings ${who}`, 'aria-haspopup': 'dialog', onclick: () => toggle(id) }, h('small', { 'data-s': name === 'Reverb' ? 'Rev' : 'Dly' }, 'Effect'), h('span', {}, name));
      const fader = PadDial({ n: level, label: 'Level', tip: `Level ${who}` }, c, { cls: 'fa', name: `Level ${who}`, up: true, kids: (out) => [h('i', { class: 'f' }), up, strip.meter, scale(MARKS, Level.place), h('span', { class: 'hn' }, out)] }), dials = [fader, ...rows.map((r) => PadDial(r, c, { cls: 'hv', name: `${r.label} ${who}` }))];
      const e = h('div', { class: 'cn fx', role: 'group', 'aria-label': name }, head, strip.peak, dials.map((d) => d.e)); let was = '';
      return { id, e, level: strip.feed, still: strip.still, show: strip.show, update() { const yes = !!rec(); e.classList.toggle('void', !yes); if (!yes) return; for (const d of dials) d.update(); const now = (id === 'delay' ? rec().slice(0, 9) : rec().slice(9, 16)).join(); if (was && now !== was) strip.restart(); was = now; } };
    }

    function master() {
      const strip = Strip('the mix'), box = h('div', { class: 'fa ms' }, h('span', { class: 'vn', 'aria-hidden': 'true' }, 'Master'), strip.meter, scale(MARKS, Level.place)), row = (label, title) => { const out = h('b'); return { out, e: h('div', { class: 'hv', title }, h('span', {}, label), out) }; };
      const out = row('Output', 'The highest level that came out of the P-6, after its volume knob, in dB. 0 is the limit'), knob = row('Knob', 'How much the P-6’s volume knob lowers the mix, in dB. Turn it on the P-6'), clip = row('Clip', 'Whether the output reached the P-6’s limit and clipped'), set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
      let top = Level.FLOOR, turn = null; const paint = () => { set(out.out, strip.number(top)); set(knob.out, turn === null ? '–' : strip.number(turn)); set(clip.out, top > -0.1 ? 'Yes' : 'No'); clip.e.classList.toggle('hot', top > -0.1); };

      const leaves = (mix, post) => { if (!post) return; const a = Math.max(mix[0], mix[1]), b = Math.max(...post); top = Math.max(top, Level.db(b)); const now = Level.db(b) - Level.db(a); if (b > 0.0002 && b < 0.98 && (turn === null || Math.abs(now - turn) > 0.15)) turn = now; };
      strip.peak.addEventListener('click', () => { top = Level.FLOOR; paint(); }); paint();
      const e = h('div', { class: 'cn fx', role: 'group', 'aria-label': 'Master' }, h('div', { class: 'nm', title: 'The mix of everything, before the P-6’s volume knob' }, h('small', { 'data-s': 'Mst' }, 'Mix'), h('span', {}, 'Master')), strip.peak, box, out.e, knob.e, clip.e);
      return { id: 'mix', e, level(v, t, post) { if (v) leaves(v, post); const moves = strip.feed(v, t); paint(); return moves; }, still: strip.still, show: strip.show, update() { e.classList.toggle('void', !rec()); } };
    }
    const list = [channel('delay', 'Delay', cd, 2, [time(''), BACK, { ...SEND, label: 'Reverb' }]), channel('reverb', 'Reverb', cr, 11, [LONG, { ...PRE, text: String }, TYPE]), master()], moving = new Set();
    const need = h('p', { class: 'need' }), box = h('section', { class: 'bn ends', 'data-bank': 'x', 'aria-label': 'Granular, effects and output' }, h('h2', {}, 'Output'), list.map((c) => c.e));

    const make = (c, l) => l.map((r) => PadDial(r, c)), pick = (x, c) => PadChoice(x, c, 'tx'), field = (title, p) => h('div', { class: 'fd' }, h('span', {}, title), p.e);
    const scope = pick(SCOPE, cs), clock = pick(CLOCK, cd), cross = pick(CROSS, cd), where = pick(WHERE, cd), kind = pick(KINDS, cr), dd = make(cd, [{ n: 2, label: 'Level', tip: 'Delay level (d.LEv)' }, ...DELAY.map((x) => (x === TIME ? time(' ms') : x))]), rd = make(cr, [{ n: 11, label: 'Level', tip: 'Reverb level (r.LEv)' }, ...REVERB]), parts = [scope, clock, cross, where, kind, ...dd, ...rd], hint = h('p', { class: 'hint' });
    const panel = h('section', { class: 'efx', role: 'dialog', 'aria-label': 'Reverb and delay', tabindex: -1, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); toggle(null); } }, onwheel: (e) => e.stopPropagation() },
      h('div', { class: 'top' }, h('h2', {}, 'Delay and reverb'), h('span', { class: 'gap' }), scope.e, h('button', { type: 'button', class: 'rb', 'aria-label': 'Close', title: 'Close', onclick: () => toggle(null) }, icon('close'))), hint,
      h('div', { class: 'two' }, h('div', { 'data-of': 'delay' }, h('h3', {}, 'Delay'), field('Time', clock), field('Repeats', cross), field('Level acts', where), h('div', { class: 'vs' }, dd.map((d) => d.e))), h('div', { 'data-of': 'reverb' }, h('h3', {}, 'Reverb'), kind.e, h('div', { class: 'vs' }, rd.map((d) => d.e)))));
    function toggle(id) { const was = open; open = id !== null && open !== id && !!rec() ? id : false; if (open) { panel.dataset.show = open; if (!was) box.after(panel); refresh(); panel.focus({ preventScroll: true }); } else panel.remove(); }
    function refresh() { for (const c of list) c.update(); const t = rec() ? '' : o.need(); need.textContent = t; if (t) { if (!need.isConnected) box.append(need); } else need.remove(); if (!rec()) { if (open) toggle(null); return; } if (!open) return; for (const p of parts) p.update(); const all = V(16) === 1; hint.textContent = all ? 'They are the same in every pattern.' : 'They belong to the current pattern only. To keep them, save the pattern on the P-6 (WRITE).'; }
    return { box, refresh, show() { for (const c of list) c.show(); }, close: () => { if (open) toggle(null); }, still() { for (const c of list) c.still(); moving.clear(); }, meter(level, now) { for (const c of list) { const v = level(c.id); if (v || moving.has(c)) { if (c.level(v, now, c.id === 'mix' ? level('out') : null)) moving.add(c); else moving.delete(c); } } return moving.size > 0; } };
  }
  const MARKS = [[12, '+12'], [6, '+6'], [0, '0'], [-6, '−6'], [-12, '−12'], [-20, '−20'], [-30, '−30']];
  Object.assign(root, { Effects: Object.assign(Effects, { Strip, scale, MARKS, LOOK, millis }) });
})(self);
