/* Pad and Granular screens. */
(function (root) {
  'use strict';
  const { h, s, icon, led, menu } = UI, P = Params, { C } = P;
  const INK = '#15161b', FONT = '"Instrument Sans", "Segoe UI", sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), signed = (v) => (v > 0 ? `+${v}` : String(v).replace('-', '−')), secs = (x) => x.toLocaleString('en', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' s', dec = (x, d) => x.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
  const pan = (v) => (v === 64 ? 'C' : v < 64 ? `L ${64 - v}` : `R ${v - 64}`), grains = (v) => dec(8 / (((255 - v) * 1500 / 255 + 100) / 100), 1);

  const SHAPE = [{ value: 1, label: 'ADSR: holds while you press', path: 'M3 18 7 6l3 5h6l5 7' }, { value: 2, label: 'ADR: runs to the end even if you let go', path: 'M3 18 8 6l5 6 8 6' }, { value: 3, label: 'Cyclic: repeats while you press', path: 'M2 17 6 7l4 10 4-10 4 10 3-7' }];
  const NONE = { value: 0, label: 'No envelope', path: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M7 17 17 7' }, BUS = [['Bus A', 'Goes to bus A, no effects'], ['Bus B', 'Goes to bus B, no effects'], ['Effects', 'Goes through the effects (EFCt)']].map(([label, title], value) => ({ value, label, title }));
  const FILTER = [['Off', 'No filter'], ['LPF', 'Removes highs'], ['BPF', 'Keeps only one band'], ['HPF', 'Removes lows'], ['Peak', 'Boosts one band']].map(([label, title], value) => ({ value, label, title }));
  const MOVES = [['Off', 'LFO off'], ['Filter', 'Modulate filter cutoff (CUt)'], ['Pan', 'Pan the sound from side to side (PAn)'], ['Vol', 'Tremolo up to the pad’s volume level'], ['Pitch', 'Vibrato up to one semitone']].map(([label, title], value) => ({ value, label, title }));
  const WAVES = [['Sine', 'M2 12C5 3 9 3 12 12S19 21 22 12'], ['Triangle', 'M2 12 7 5l10 14 5-7'], ['Sawtooth', 'M2 19 12 5v14L22 5v14'], ['Square', 'M2 12V5h10v14h10v-7'], ['Random value on each cycle', 'M2 14h4V6h4v12h4V9h4v6h4']].map(([label, path], value) => ({ value, label, path }));

  const NOTES = [[0, '1', 'Whole note (one bar)'], [1, '1/2', 'Half note'], [5, '1/4.', 'Dotted quarter note'], [2, '1/4', 'Quarter note'], [6, '1/8.', 'Dotted eighth note'], [3, '1/8', 'Eighth note'], [7, '1/8 t', 'Eighth-note triplet'], [4, '1/16', 'Sixteenth note']].map(([value, label, title]) => ({ value, label, title }));
  const envelope = (m, on) => [{ n: m + 1, label: 'Attack', on }, { n: m + 2, label: 'Decay', on }, { n: m + 3, label: 'Sustain', on }, { n: m + 4, label: 'Rel.', tip: 'How long it takes to die away when you let go (rEL)', on }, { n: m + 5, label: 'Key', tip: 'High notes make the envelope faster (t.Ky.F)', on }];
  const filterSet = (t) => { const on = (v) => v(t) > 0; return [{ n: t + 1, label: 'Cutoff', on }, { n: t + 2, label: 'Reson.', tip: 'Resonance', on }, { n: t + 5, label: 'Env.', tip: 'How much the volume envelope moves the cutoff (Ev.dP)', on }, { n: t + 4, label: 'Vel.', tip: 'How much playing harder opens the filter (vEL.S)', on }, { n: t + 3, label: 'Key', tip: 'The cutoff rises with high notes (C.Ky.F)', on }]; };
  const FINE = { label: 'Fine', text: signed, mid: 0, tip: 'Fine tuning' }, SEMI = { label: 'Pitch', text: signed, mid: 0, tip: 'Pitch in semitones' }, RANDOM = { label: 'Random', tip: 'Random detune: every hit comes out slightly different (dEtU)' };
  const VOLUME = { label: 'Volume', tip: 'Volume: 100 is the original; 127 is 12 dB more' }, PAN = { label: 'Pan', text: pan, mid: 64 }, DELAY = { label: 'Delay', tip: 'Send to the delay' }, REVERB = { label: 'Reverb', tip: 'Send to the reverb' };
  const pitched = (v) => v(0x14) !== 0;
  const PAD = {
    semi: { n: 7, ...SEMI }, fine: { n: 8, ...FINE }, random: { n: 9, ...RANDOM },
    gate: { pick: 1, label: 'When pressed', options: [{ value: 0, label: 'One shot', icon: 'shot', title: 'Plays to the end even if you let go' }, { value: 1, label: 'Gate', icon: 'gate', title: 'Stops when you let go (GATE)' }] },
    loop: { label: 'Loop', at: 2, options: [{ value: 0, label: 'No loop', icon: 'line' }, { value: 1, label: 'Loop', icon: 'loop' }, { value: 2, label: 'Ping-pong', icon: 'pong', title: 'Back-and-forth loop' }], read: (v) => v(2), write: (x) => (x === 2 ? [[2, 2], [3, 0]] : [[2, x]]) },
    long: { n: 6, label: 'Length', time: true, on: (v) => v(2) > 0, tip: 'Loop length: the end part that repeats (LP.SZ)' },
    back: { flag: 3, label: 'Reverse', icon: 'reverse', write: (x, v) => (x && v(2) === 2 ? [[3, 1], [2, 1]] : [[3, x]]) }, poly: { flag: 0x2b, label: 'Poly', icon: 'poly', title: 'On, hits overlap; off, each hit cuts the previous one (PoLy)' },
    mute: { step: 0x2d, label: 'Mute group', text: (v) => v || 'Off', tip: 'Pads in the same group cut each other' }, bus: { pick: 0x25, label: 'Output', options: BUS },
    volume: { n: 0x22, ...VOLUME }, pan: { n: 0x24, ...PAN, on: (v) => !v(0x23) }, delay: { n: 0x26, ...DELAY }, reverb: { n: 0x27, ...REVERB }, wander: { flag: 0x23, label: 'Random pan', title: 'Each hit comes out at a different position' },
    lofi: { flag: 0x0a, label: 'Lo-Fi' }, crush: { n: 0x0b, label: 'Lo-Fi', tip: 'Lo-Fi amount', on: (v) => v(0x0a) > 0 },
    drive: { n: 0x2e, label: 'Overdrive', tip: 'Saturates the pad’s sound (Ov.dr)' }, eq: ['Lows', 'Mids', 'Highs'].map((label, k) => ({ n: 0x2f + k, label, text: signed, mid: 0, tip: `EQ: ${['lows, up to 250 Hz', 'mids, 250 Hz to 3 kHz', 'highs, from 3 kHz'][k]}. At −127 they are gone (${['LOWS', 'MIdS', 'HIGH'][k]})` })),
    lfo: { to: 0x36, wave: 0x32, sync: 0x33, note: 0x35, rate: { n: 0x34, label: 'Speed', text: (v) => dec(P.LFO.HZ[v], 2) + ' Hz', tip: 'Cycles per second, from 0.05 to 10 (rAtE)', on: (v) => v(0x36) > 0, def: () => 60, near: (x) => P.LFO.HZ.reduce((b, f, i) => (Math.abs(f - x) < Math.abs(P.LFO.HZ[b] - x) ? i : b), 0), from: (v) => P.LFO.HZ[v] },
      depth: { n: 0x37, label: 'Depth', tip: 'How far the value moves above and below the knob setting (dEPt)', on: (v) => v(0x36) > 0, def: () => 64 } },
    amp: { at: 0x15, use: 0x21, on: (v) => v(0x21) > 0 || (v(0x1b) > 0 && v(0x20) > 0) }, filter: 0x1b,
    pitch: { at: 0x0d, depth: { n: 0x14, label: 'Amount', text: signed, mid: 0, tip: 'How far the pitch goes up or down (Ev.dP)' }, speed: { n: 0x13, label: 'Vel.', tip: 'Playing harder makes the envelope stronger (vEL.S)', on: pitched }, on: pitched },
  };
  const GRANULAR = {
    grains: [{ n: 4, label: 'Density', text: grains }, { n: 3, label: 'Size', time: true, tip: 'Size of each grain' }, { n: 2, label: 'Speed', text: (v) => dec(v / 100, 2), mid: 0, tip: 'How fast it moves through the sample; negative goes backwards' }, { n: 5, label: 'Spread' }, { n: 1, label: 'Position', time: true, whole: true, tip: 'Where in the sample it starts' }, { n: 0x0f, label: 'Shape', text: (v) => v || 'Off', tip: 'Below 50 fades out, above 50 fades in' }, { n: 7, label: 'Reverse', text: (v) => v + ' %', tip: 'How many grains play backwards' }, { n: 0x23, label: 'Rate', tip: 'Irregular rate' }, { n: 8, label: 'Key', tip: 'Grain size follows the note' }],
    start: { pick: 6, label: 'Onset', options: [{ value: 0, label: 'Gradual' }, { value: 1, label: 'All at once' }] },
    mix: [{ n: 9, ...SEMI }, { n: 0x0a, ...FINE }, { n: 0x0b, ...RANDOM }, { n: 0x1d, ...VOLUME }, { n: 0x24, label: 'Variation', tip: 'Irregular volume' }, { n: 0x1f, ...PAN, on: (v) => !v(0x1e) }, { n: 0x21, ...DELAY }, { n: 0x22, ...REVERB }, { n: 0x0d, label: 'Lo-Fi', tip: 'Lo-Fi amount', on: (v) => v(0x0c) > 0 }],
    move: { pick: 0x1e, label: 'Pan', options: ['Fixed', 'Alternate', 'Ping-pong', 'Random'].map((label, value) => ({ value, label })) }, lofi: { flag: 0x0c, label: 'Lo-Fi' }, bus: { pick: 0x20, label: 'Output', options: BUS },
    amp: { at: 0x10, use: 0x1c, on: (v) => v(0x1c) > 0 || (v(0x16) > 0 && v(0x1b) > 0) }, filter: 0x16,
  };

  function drag(ev, el, move, still) {
    ev.preventDefault(); ev.stopPropagation(); el.focus({ preventScroll: true }); el.setPointerCapture(ev.pointerId); const x0 = ev.clientX, y0 = ev.clientY; let far = false; el.classList.add('held');
    const go = (m) => { if (!far && Math.hypot(m.clientX - x0, m.clientY - y0) < 3) return; far = true; move(m.clientX - x0, m.clientY - y0, m); };

    let last = 0; const RAW = 'onpointerrawupdate' in root ? 'pointerrawupdate' : null, raw = (m) => { if (m.timeStamp - last < 8) return; last = m.timeStamp; go(m); };
    const end = (m) => { if (RAW) el.removeEventListener(RAW, raw); el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); el.classList.remove('held'); if (!far && still && m.type === 'pointerup') still(m); };
    if (RAW) el.addEventListener(RAW, raw); el.addEventListener('pointermove', go); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  const differ = (e, yes) => { if (e.classList.contains('apart') === yes) return; e.classList.toggle('apart', yes); const tip = '\nEach chop has its own: changing it makes them all the same'; e.title = yes ? e.title + tip : e.title.replace(tip, ''); };

  function Dial(o, c, look = {}) {
    const [, , lo, hi, def] = c.table[o.n], top = () => (o.time ? Math.max(lo + 1, o.n === 6 ? c.V(5) : o.whole ? c.frames() - 1 : Math.min(hi, Math.round(c.rate() / 2))) : o.top ? o.top(c.V) : hi), text = (v) => (o.time ? secs(v / c.rate()) : String((o.text || String)(v)));
    const out = h('b', { title: 'Type the value' }), bar = h('u'), field = h('input', { type: 'number', step: 1, min: lo, class: 'exact', hidden: true, 'aria-label': o.label + (o.time ? ' in samples' : ' exact') });
    const e = h('div', { class: look.cls || 'vl', role: 'slider', tabindex: 0, 'aria-label': look.name || o.label, 'aria-valuemin': lo, title: `${o.tip || o.label}\nDrag. Shift for fine steps. Double-click to reset` }, ...(look.kids ? look.kids(out) : [h('span', {}, o.label), out, h('i'), bar]), field);
    const live = () => c.ok() && (!o.on || o.on(c.V)), write = (v) => { if (live()) c.change([[o.n, clamp(Math.round(v), lo, top())]], o.label); }, reset = () => write(o.n === 6 ? c.V(5) : o.def ? o.def(c.V) : def); let wait = 0, twice = false;
    const type = () => { if (!live()) return; field.max = o.from ? o.from(top()) : top(); if (o.from) { field.min = o.from(lo); field.step = 'any'; } field.value = o.from ? o.from(c.V(o.n)) : c.V(o.n); field.hidden = false; e.classList.add('typing'); field.focus(); field.select(); };
    e.addEventListener('pointerdown', (ev) => { if (ev.button || ev.target === field || !live()) return; const v0 = c.V(o.n), long = look.up ? e.clientHeight : 260, all = top() - lo, onOut = ev.target === out; drag(ev, e, (dx, dy, m) => write(v0 + (look.up ? -dy : dx) / long * all * (m.shiftKey ? 0.15 : 1)), () => { if (!onOut) return; clearTimeout(wait); twice = false; wait = setTimeout(() => { if (!twice) type(); }, 260); }); });
    e.addEventListener('dblclick', (ev) => { if (ev.target === field) return; twice = true; clearTimeout(wait); reset(); });
    e.addEventListener('keydown', (ev) => {
      if (ev.target === field) { ev.stopPropagation(); if (ev.key === 'Escape') field.value = ''; if (['Escape', 'Enter'].includes(ev.key)) { ev.preventDefault(); field.blur(); e.focus(); } return; }
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[ev.key]; if (!d && !['Home', 'End', 'Enter', 'Backspace'].includes(ev.key)) return;
      ev.stopPropagation(); ev.preventDefault(); if (ev.key === 'Enter') type(); else if (ev.key === 'Backspace') reset(); else write(d ? c.V(o.n) + d * (ev.shiftKey ? 10 : 1) : ev.key === 'Home' ? lo : top());
    });
    field.addEventListener('blur', () => { const v = field.valueAsNumber; field.hidden = true; e.classList.remove('typing'); if (Number.isFinite(v) && e.isConnected) write(o.near ? o.near(v) : v); });
    let was = '';
    return { e, update() {
      const v = c.V(o.n), max = top(), idle = !!(o.on && !o.on(c.V)), shut = c.locked() || idle, apart = !!c.apart && c.apart(o.n), said = (o.say && o.say(c.V)) || text(v), now = `${v}/${max}/${shut}/${o.time ? c.rate() : ''}/${apart}/${said}`; if (now === was) return; was = now; differ(e, apart);
      const part = (x) => clamp((x - lo) / (max - lo || 1), 0, 1) * 100, at = part(v), from = part(o.mid ?? lo); out.textContent = said; if (look.up) { e.style.setProperty('--at', at.toFixed(2) + '%'); e.classList.toggle('hi', at > 90); } else { bar.style.left = Math.min(at, from) + '%'; bar.style.width = Math.abs(at - from) + '%'; }
      e.classList.toggle('off', idle); e.setAttribute('aria-valuenow', v); e.setAttribute('aria-valuemax', max); e.setAttribute('aria-valuetext', said); e.setAttribute('aria-disabled', String(shut)); e.tabIndex = shut ? -1 : 0;
    } };
  }

  function choice(o, c, kind, change) {
    const read = o.read || ((v) => v(o.pick)), write = o.write || ((x) => [[o.pick, x]]), set = change || ((x) => c.change(write(x, c.V), o.label));
    const items = o.options.map((x) => h('button', { type: 'button', role: 'radio', class: kind === 'tg' ? 'tg' : '', title: x.title || x.label, 'aria-label': kind === 'ics' ? x.label : null, onclick: () => { if (c.ok() && read(c.V) !== x.value) set(x.value); } }, x.path ? s('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, s('path', { d: x.path })) : x.icon ? icon(x.icon) : null, kind === 'ics' ? null : x.label));
    const e = h('div', { class: kind === 'tg' ? 'tgs' : kind, role: 'radiogroup', 'aria-label': o.label, onkeydown: (ev) => { const i = items.indexOf(document.activeElement) + ({ ArrowRight: 1, ArrowLeft: -1 }[ev.key] || NaN); if (items[i]) { ev.preventDefault(); ev.stopPropagation(); items[i].focus(); } } }, items); let was = '';
    return { e, update() { const v = read(c.V), off = c.locked(), apart = !!c.apart && c.apart(o.pick ?? o.at), now = `${v}/${off}/${apart}`; if (now === was) return; was = now; differ(e, apart); items.forEach((b, i) => { b.setAttribute('aria-checked', String(o.options[i].value === v)); b.disabled = off; }); } };
  }

  function flag(o, c, cls = 'tg') {
    const e = h('button', { type: 'button', class: cls, title: o.title || o.label, onclick: () => { const x = c.V(o.flag) ? 0 : 1; c.change(o.write ? o.write(x, c.V) : [[o.flag, x]], o.label, o.write ? (v) => o.write(x, v) : null); } }, o.icon ? icon(o.icon) : null, o.label);
    return { e, update() { e.setAttribute('aria-pressed', String(c.V(o.flag) > 0)); e.disabled = c.locked(); differ(e, !!c.apart && c.apart(o.flag)); } };
  }
  function stepper(o, c) {
    const [, , lo, hi] = c.table[o.step], out = h('output'), go = (d) => c.change([[o.step, clamp(c.V(o.step) + d, lo, hi)]], o.label), less = h('button', { type: 'button', 'aria-label': `${o.label}: less`, onclick: () => go(-1) }, icon('minus')), more = h('button', { type: 'button', 'aria-label': `${o.label}: more`, onclick: () => go(1) }, icon('plus'));
    return { e: h('div', { class: 'stp', title: o.tip }, h('span', {}, o.label), less, out, more), update() { const v = c.V(o.step); out.textContent = o.text ? o.text(v) : v; less.disabled = v <= lo || c.locked(); more.disabled = v >= hi || c.locked(); } };
  }

  const W = 240, H = 100, line = (l) => 'M' + l.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L'), wide = (t) => Math.sqrt(t / 255) * 62, long = (w) => Math.round((clamp(w, 0, 62) / 62) ** 2 * 255);

  function Graph(o, c) {
    const detail = s('path', { class: 'echoes' }), area = s('path', { class: 'a' }), top = s('path', { class: 'l' }), e = h('div', { class: 'gr' }, s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, area, o.back ? s('path', { class: 'x', d: o.back }) : '', detail, top), ...(o.kids || [])), nodes = []; let now = null, was = '';
    const node = (i) => {
      const b = h('button', { type: 'button', class: 'nd', onpointerdown: (ev) => { if (ev.button || !c.ok()) return; const r = e.getBoundingClientRect(), go = now.nodes[i].grab(); drag(ev, b, (dx, dy, m) => { const k = m.shiftKey ? 0.2 : 1; c.change(go(dx / r.width * W * k, dy / r.height * H * k), now.nodes[i].name); }); },
        onkeydown: (ev) => { const { keys = {} } = now.nodes[i], n = { ArrowLeft: keys.x, ArrowRight: keys.x, ArrowUp: keys.y, ArrowDown: keys.y }[ev.key]; if (n === undefined || !c.ok()) return; ev.preventDefault(); ev.stopPropagation(); const d = (ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 10 : 1), [, , lo, hi] = c.table[n]; c.change([[n, clamp(c.V(n) + d, lo, hi)]], now.nodes[i].name); } }); e.append(b); return b;
    };
    return { e, update() {
      now = o.make(c.V); const idle = !!(o.on && !o.on(c.V)), sig = [now.line, now.detail, idle, ...now.nodes.map((n) => `${n.x.toFixed(1)}/${n.y.toFixed(1)}`)].join(); if (sig === was) return; was = sig; if (now.detail) detail.setAttribute('d', now.detail); else detail.removeAttribute('d'); area.setAttribute('d', now.area); top.setAttribute('d', now.line); e.classList.toggle('off', idle);
      now.nodes.forEach((n, i) => { const b = nodes[i] || (nodes[i] = node(i)); b.hidden = false; b.style.left = n.x / W * 100 + '%'; b.style.top = n.y / H * 100 + '%'; if (b.title !== n.name) { b.title = n.name; b.setAttribute('aria-label', n.name); } }); for (let i = now.nodes.length; i < nodes.length; i += 1) nodes[i].hidden = true;
    } };
  }

  function path(V, m, y) {
    const mode = V(m), sus = V(m + 3) / 255, A = wide(V(m + 1)), D = A + wide(V(m + 2)), l = [[0, y(0)]]; let R = 0, E = 0;
    if (mode === 3) { const lap = Math.max(12, D); for (let q = 0; q < W; q += lap) l.push([q + A, y(1)], [q + lap, y(sus)]); } else { R = mode === 2 ? Math.max(D, 1) : Math.max(D + 24, W - 74); E = Math.min(W, R + wide(V(m + 4))); l.push([A, y(1)], [D, y(sus)], [R, y(sus)], [E, y(0)], [W, y(0)]); }
    return { l, A, D, R, E, sus, mode };
  }

  const lfoGraph = (L, why) => ({ back: 'M0 50H240M60 0V100M120 0V100M180 0V100', kids: [why], make(V) {
    const sync = V(L.sync), shape = V(L.wave), depth = V(L.depth.n);
    const rate = sync ? NOTES.findIndex(n => n.value === V(L.note)) / 7 : V(L.rate.n) / 127;
    const period = 220 - 172 * rate, amp = 42 * depth / 127;
    const holds = [.7, -.42, .94, .08, -.9, .4];
    const samples = [];
    for (let x = 0; x <= W; x++) {
      const t = x / period, f = t % 1;
      const y = [Math.sin(2 * Math.PI * f), 1 - 4 * Math.abs((f + .25) % 1 - .5), 2 * f - 1, f < .5 ? 1 : -1, holds[Math.floor(t)]][shape];
      samples.push([x, 50 - amp * y]);
    }
    const curve = line(samples);
    return { line: curve, area: curve + 'L240 50L0 50Z', nodes: [{ x: period * [.25,.25,.98,.25,.75][shape], y: 50 - amp * [1,1,.96,1,.7][shape],
      name: 'Rate and depth', keys: { x: sync ? undefined : L.rate.n, y: L.depth.n },
      grab: () => (dx, dy) => {
        const speed = clamp(rate - dx / 150, 0, 1);
        return [[L.depth.n, clamp(Math.round(depth - dy * 127 / 42), 0, 127)], sync ? [L.note, NOTES[Math.round(speed * 7)].value] : [L.rate.n, Math.round(speed * 127)]];
      } }] };
  } });

  function grainGraph(c) {
    return { back: 'M0 91H240M60 0V100M120 0V100M180 0V100', make(V) {
      const max = Math.max(1, Math.min(c.frames(), Math.round(c.rate() / 2)));
      const size = Math.sqrt(clamp(V(3) / max, 0, 1)), density = V(4) / 255, shape = V(15);
      const width = 30 + size * 182, step = 124 - 100 * density, peak = .07 + .86 * shape / 100;
      const window = (start, high) => {
        const a = start + width * peak, b = start + width;
        return shape ? `M${start} 91 C${(start+a)/2} 91 ${(start+a)/2} ${high} ${a} ${high} C${(a+b)/2} ${high} ${(a+b)/2} 91 ${b} 91` : `M${start} 91V${high}H${b}V91`;
      };
      const outline = window(12, 12), echoes = [];
      for (let x = 12 + step; x < W; x += step) echoes.push(window(x, 12 + (x-12)*.15));
      return { line: outline, area: outline + 'Z' + echoes.map(d => d + 'Z').join(''), detail: echoes.join(''), nodes: [
        { name: 'Grain shape', x: 12 + width * peak, y: 12, keys: { x: 15 },
          grab: () => dx => [[15, clamp(Math.round(shape + dx * 100 / (.86 * width)), 0, 100)]] },
        { name: 'Grain size', x: 12 + width, y: 91, keys: { x: 3 },
          grab: () => dx => [[3, Math.round(max * clamp(size + dx / 182, 0, 1) ** 2)]] }
      ] };
    } };
  }

  const scatterGraph = { back: 'M0 50H240M120 0V100', make(V) {
    const spread = V(5), rhythm = V(0x23), variation = V(0x24), dots = [];
    for (let i = 0; i < 32; i++) {
      const x = 10 + i * 220 / 31 + Math.sin(i*17) * rhythm * .09;
      const y = 50 + Math.sin(i*7.7) * (5 + spread * .36);
      const radius = 3.5 + Math.cos(i*13) * variation * .024, ry = radius * .55;
      dots.push(`M${x-radius} ${y}a${radius} ${ry} 0 1 0 ${2*radius} 0a${radius} ${ry} 0 1 0 ${-2*radius} 0`);
    }
    const a = 41 - spread * .34, b = 100 - a;
    return { line: dots.join(''), area: `M0 ${a}H240V${b}H0Z`, nodes: [
      { name: 'Rhythm and spread', x: 12 + rhythm * 2.16, y: a, keys: { x: 0x23, y: 5 },
        grab: () => (dx, dy) => [[0x23, clamp(Math.round(rhythm + dx / 2.16), 0, 100)], [5, clamp(Math.round(spread - dy / .34), 0, 100)]] }
    ] };
  } };
  const ampGraph = (e) => ({ on: e.on, make(V) {
    const m = e.at, y = (v) => 8 + (1 - v) * (H - 14), { l, A, D, R, E, sus, mode } = path(V, m, y), nodes = [
      { name: 'Attack', x: A, y: y(1), keys: { x: m + 1 }, grab: () => (dx) => [[m + 1, long(A + dx)]] },
      { name: 'Decay and sustain', x: D, y: y(sus), keys: { x: m + 2, y: m + 3 }, grab: () => (dx, dy) => [[m + 2, long(D - A + dx)], [m + 3, Math.round(clamp(sus - dy / (H - 14), 0, 1) * 255)]] }];
    if (mode !== 3) nodes.push({ name: 'Rel.', x: E, y: y(0), keys: { x: m + 4 }, grab: () => (dx) => [[m + 4, long(E - R + dx)]] }); return { line: line(l), area: line([...l, [W, H], [0, H]]) + 'Z', nodes };
  } });

  const pitchGraph = (e, kids) => ({ back: 'M0 50H240', kids, make(V) {
    const m = e.at, depth = V(e.depth.n), amp = Math.sign(depth) * Math.sqrt(Math.abs(depth) / 100), y = (v) => 50 - v * amp * 42, { l, A, D, R, E, sus, mode } = path(V, m, y), top = y(1), nodes = [
      { name: 'Amount and attack', x: A, y: top, keys: { x: m + 1, y: e.depth.n }, grab: () => (dx, dy) => { const f = clamp((50 - top - dy) / 42, -1, 1); return [[e.depth.n, Math.round(Math.sign(f) * f * f * 100)], [m + 1, long(A + dx)]]; } },
      { name: 'Decay and sustain', x: D, y: y(sus), keys: { x: m + 2, y: m + 3 }, grab: () => (dx, dy) => [[m + 2, long(D - A + dx)], ...(Math.abs(amp) > 0.08 ? [[m + 3, Math.round(clamp(sus - dy / 42 / amp, 0, 1) * 255)]] : [])] }];
    if (mode !== 3) nodes.push({ name: 'Rel.', x: E, y: 50, keys: { x: m + 4 }, grab: () => (dx) => [[m + 4, long(E - R + dx)]] }); return { line: line(l), area: line([...l, [W, 50]]) + 'Z', nodes };
  } });
  const filterGraph = (t) => ({ on: (v) => v(t) > 0, make(V) {
    const type = V(t), cut = V(t + 1), res = V(t + 2), c = 12 + cut / 255 * (W - 24), q = res / 255, l = [];
    const at = (px) => { const d = (px - c) / 22, bump = Math.exp(-d * d * 3) * q * 0.5, low = 1 / (1 + Math.exp(d * 3.2)); return type === 1 ? low * 0.55 + bump : type === 3 ? (1 - low) * 0.55 + bump : type === 2 ? Math.exp(-d * d * (0.6 + q * 2)) * (0.55 + q * 0.4) : type === 4 ? 0.4 + Math.exp(-d * d * (0.6 + q * 2)) * (0.2 + q * 0.35) : 0.55; }, y = (px) => H - 4 - at(px) * (H - 12);
    for (let px = 0; px <= W; px += 2) l.push([px, y(px)]);
    return { line: line(l), area: line([...l, [W, H], [0, H]]) + 'Z', nodes: type ? [{ name: 'Cutoff and resonance', x: c, y: y(c), keys: { x: t + 1, y: t + 2 }, grab: () => (dx, dy) => [[t + 1, Math.round(clamp(cut + dx / (W - 24) * 255, 0, 255))], [t + 2, Math.round(clamp(res - dy * 4.2, 0, 255))]] }] : [] };
  } });

  const hz = (f) => Math.log(f / 20) / Math.log(1000) * W, knobOf = (db) => { const g = 10 ** (db / 20); return clamp(g >= 1 ? (g - 1) * 127 : (Math.sqrt(g) - 1) * 127, -127, 127); };
  const eqGraph = (bands, more) => ({ back: `M0 50H240M${hz(P.CROSS[0]).toFixed(1)} 0V100M${hz(P.CROSS[1]).toFixed(1)} 0V100`, kids: [h('span', { class: 'bd', style: `left:${hz(P.CROSS[0]) / 2.4}%` }, '250 Hz'), h('span', { class: 'bd', style: `left:${hz(P.CROSS[1]) / 2.4}%` }, '3 kHz'), more], make(V) {
    const f = P.eq(...bands.map((b) => V(b.n))), y = (px) => 50 - knobOf(f(20 * 1000 ** (px / W))) / 127 * 42, l = []; for (let px = 0; px <= W; px += 2) l.push([px, y(px)]);
    return { line: line(l), area: line([...l, [W, 50], [0, 50]]) + 'Z', nodes: bands.map((b, i) => { const x = [hz(70), hz(870), hz(9500)][i], v = V(b.n); return { name: b.label, x, y: y(x), keys: { y: b.n }, grab: () => (dx, dy) => [[b.n, Math.round(clamp(v - dy / 42 * 127, -127, 127))]] }; }) };
  } });

  const crushGraph = (o) => ({ on: o.on, back: 'M0 50H240', make(V) {
    const v = V(o.n), n = Math.round(48 - v / 255 * 40), levels = 2 + Math.round((1 - v / 255) * 12), l = []; for (let k = 0; k < n; k += 1) { const y = 50 - Math.round(Math.sin((k + 0.5) / n * Math.PI * 4) * levels) / levels * 38; l.push([k / n * W, y], [(k + 1) / n * W, y]); }
    const x = 12 + v / 255 * (W - 24); return { line: line(l), area: line([...l, [W, 50], [0, 50]]) + 'Z', nodes: [{ name: 'Lo-Fi amount', x, y: 50, keys: { x: o.n, y: o.n }, grab: () => (dx) => [[o.n, Math.round(clamp(v + dx / (W - 24) * 255, 0, 255))]] }] };
  } });

  function ball(ix, iy, c, name, hint, corners, mid) {
    const fill = h('i', { class: 'fl2' }), vx = h('i', { class: 'vx' }), hx = h('i', { class: 'hx' }), nd = h('button', { type: 'button', class: 'nd', title: hint }), e = h('div', { class: 'gr xy' }, fill, mid ? h('i', { class: 'mid' }) : '', vx, hx, ...Object.entries(corners).map(([k, t]) => h('span', { class: 'cr ' + k }, t)), nd), mx = c.table[ix.n][3], my = c.table[iy.n][3];
    nd.addEventListener('pointerdown', (ev) => { if (ev.button || !c.ok()) return; const r = e.getBoundingClientRect(), X = c.V(ix.n), Y = c.V(iy.n), side = !ix.on || ix.on(c.V); drag(ev, nd, (dx, dy, m) => { const q = m.shiftKey ? 0.2 : 1; c.change([...(side ? [[ix.n, Math.round(clamp(X + dx / r.width / 0.88 * mx * q, 0, mx))]] : []), [iy.n, Math.round(clamp(Y - dy / r.height / 0.82 * my * q, 0, my))]], name); }); });
    nd.addEventListener('dblclick', () => c.ok() && c.change([ix, iy].filter(o => !o.on || o.on(c.V)).map(o => [o.n, c.table[o.n][4]]), name));
    nd.addEventListener('keydown', (ev) => { const d = { ArrowLeft: [ix, mx, -1], ArrowRight: [ix, mx, 1], ArrowUp: [iy, my, 1], ArrowDown: [iy, my, -1] }[ev.key]; if (!d) return; ev.preventDefault(); ev.stopPropagation(); if (!c.ok() || (d[0].on && !d[0].on(c.V))) return; c.change([[d[0].n, clamp(c.V(d[0].n) + d[2] * (ev.shiftKey ? 10 : 1), 0, d[1])]], name); }); let was = '';
    return { e, update() { const X = c.V(ix.n), Y = c.V(iy.n), now = `${X}/${Y}`; if (now === was) return; was = now; const x = 6 + X / mx * 88, b = 9 + Y / my * 82; vx.style.left = nd.style.left = x + '%'; hx.style.bottom = fill.style.height = b + '%'; nd.style.top = 100 - b + '%'; fill.style.width = mid ? '100%' : x + '%'; nd.setAttribute('aria-label', `${ix.label} ${(ix.text || String)(X)}, ${iy.label} ${(iy.text || String)(Y)}`); } };
  }

  function PadView(box, app) {
    const { live } = app; let controls = [], shape = '', headSig = '', toolSig = '', wave = null, info = null, ch = null, soundKey = null, dead = false, owed = false;
    const head = h('div', { class: 'ti' }), area = h('div', { class: 'ar' }), bar = h('div', { class: 'bt' }), times = h('p', { class: 'times' }), note = h('p', { class: 'note', 'aria-live': 'polite' }), body = h('div', { class: 'sheet' }); box.replaceChildren(h('section', { class: 'sg', 'aria-label': 'Pad waveform' }, head, area, bar), body);
    const V = (n) => live.value(n), ok = () => !app.locked() && !!live.rec && !dead;

    function change(list, label, by = null) {
      if (!ok()) return; if (wide() && list.some(([n]) => shared(n))) { toAll(list, label, by); return; } const { pad, chop } = live, before = list.map(([n]) => [n, V(n)]); if (list.every(([n, v], i) => before[i][1] === v)) return; const loop = !live.gran && list.some(([n]) => n === 5) && !list.some(([n]) => n === 6) ? [[6, V(6)]] : [];
      live.set(list); app.note(label, { key: `${pad}/${chop}/${list.map(([n]) => n)}`, undo: () => back(pad, chop, [...before, ...loop]), redo: () => back(pad, chop, list) });
    }

    const EACH = new Set([4, 5, 0x22, 0x23, 0x24, 0x26, 0x27]), shared = (n) => !EACH.has(n) && P.PAD[n][0] < C.OWN, several = () => live.mode === 2 && !live.gran && live.count > 1, wide = () => several() && app.wide();

    function toAll(list, label, by) {
      const { pad } = live, l = live.free(pad), full = V(5); if (!l) return; const before = new Map(), after = new Map();
      for (const { i, rec } of l) { const v = (n) => P.get(P.PAD, rec, n), now = (by ? by(v) : list).map(([n, x]) => [n, n !== 6 ? x : x >= full ? v(5) : Math.min(x, v(5))]); after.set(i, now); before.set(i, now.map(([n]) => [n, v(n)])); }
      if (l.every(({ i }) => after.get(i).every(([, x], k) => before.get(i)[k][1] === x))) return; const put = (m) => live.spread(pad, (_, i) => m.get(i)), go = (m) => async () => { if (live.pad !== pad) await app.open(pad); await live.chopsOf(pad); put(m); };
      put(after); app.note(`${label} of all chops`, { key: `${pad}/all/${list.map(([n]) => n)}`, undo: go(before), redo: go(after) });
    }
    const apart = (n) => n !== undefined && n !== 6 && wide() && shared(n) && (live.free(live.pad) || []).some((x) => P.get(P.PAD, x.rec, n) !== V(n));
    async function back(pad, chop, list) { if (live.pad !== pad) await app.open(pad); if (live.rec && live.pad === pad) live.set(list, live.mode === 2 ? chop : null); }

    async function redo(fn, label) {
      if (!ok()) return; await live.settled(); await live.complete(); if (!ok()) return; const a = live.snapshot(), { pad } = live; dead = true; box.classList.add('wait');
      try { await fn(); const b = live.snapshot(), go = (x) => async () => { if (live.pad !== pad) await app.open(pad); await live.recover(x); }; app.note(label, { key: null, undo: go(a), redo: go(b) }); } catch (e) { app.fail(e); await live.read().catch(() => {}); } finally { dead = false; box.classList.remove('wait'); draw(true); }
    }

    const c = { get table() { return live.table; }, V, ok, apart, change: (l, t, by) => { change(l, t, by); refresh(); }, locked: () => app.locked(), rate: () => info.rate, frames: () => info.frames };

    const shown = {};
    let source = null;
    function refresh() { if (live.gran && live.rec && info && V(0) !== source) { draw(); return; } if (owed) return; owed = true; requestAnimationFrame(() => { owed = false; paint(); }); }
    function paint() { if (!live.rec || !info || !controls.length || !box.offsetParent) return; for (const x of controls) x.update(); if (live.mode === 2) { tools(); header(live.gran, app.locked(), true); } if (wave) wave.draw(); }
    function sheet(gran) {
      const add = (x) => { controls.push(x); return x.e; }, vl = (o) => add(Dial(o, c)), vs = (cls, ...l) => h('div', { class: 'vs ' + cls }, l.map(vl)), pick = (o, kind = 'tx', fn = null) => add(choice(o, c, kind, fn)), put = (o, cls) => add(flag(o, c, cls)), graph = (o) => add(Graph(o, c)), block = (title, tool, ...rest) => h('div', { class: 'bl' }, h('h2', {}, title, tool), ...rest);

      const shapes = (e) => pick({ label: 'Shape', at: e.at, options: [NONE, ...SHAPE], read: (v) => (v(e.use) ? v(e.at) : 0) }, 'ics', (x) => c.change(x ? [[e.at, x], [e.use, 1]] : [[e.use, 0]], 'Volume envelope'));
      const amp = (e) => block(e === GRANULAR.amp ? 'Amp' : 'Volume envelope', shapes(e), graph(ampGraph(e)), vs('', ...envelope(e.at, e.on))), filter = (t) => block('Filter', pick({ pick: t, label: 'Filter type', options: FILTER }), graph(filterGraph(t)), vs('', ...filterSet(t)));
      const lfo = () => {
        const L = PAD.lfo;
        const assign = x => c.change([[L.to, x], ...(x && !V(L.depth.n) ? [[L.depth.n, 64], ...(V(L.rate.n) ? [] : [[L.rate.n, 60]])] : [])], 'LFO');
        const groups = [['Pad', 1, 4], ['Grains', 5, 15], ['Pitch and Lo-Fi', 16, 18], ['Filter', 19, 22], ['Amp', 23, 27], ['Mixer', 28, 30], ['Modes', 31, 34]];
        const to = gran ? h('select', { class: 'gr-dest', 'aria-label': 'LFO destination', onchange: () => assign(Number(to.value)) },
          h('option', { value: 0 }, 'Unassigned'), groups.map(([label, first, last]) => h('optgroup', { label },
            P.GRAN_DEST.slice(first - 1, last).map((text, i) => h('option', { value: first + i }, text)))))
          : pick({ pick: L.to, label: 'LFO destination', options: MOVES }, 'tx', assign);
        const notes = h('select', { 'aria-label': 'Note value', onchange: () => c.change([[L.note, Number(notes.value)]], 'Note value') }, NOTES.map(n => h('option', { value: n.value }, n.label)));
        const rate = vl(L.rate), why = h('span', { class: 'lf-msg', 'aria-live': 'polite' });
        const sync = put({ flag: L.sync, label: 'Sync', title: 'Sync to tempo' }, '');
        const retrig = put({ flag: 0x38, label: 'Retrig', title: 'Restart on each note' }, '');
        controls.push({ update() {
          const x = V(L.to), synced = !!V(L.sync);
          notes.hidden = !synced; rate.hidden = synced; notes.disabled = c.locked(); notes.value = V(L.note);
          if (gran) { to.value = x; to.disabled = c.locked(); }
          const needsFilter = x === 1 || (gran && x >= 19 && x <= 22);
          const t = needsFilter && !V(gran ? GRANULAR.filter : PAD.filter) ? 'Turn on the filter' : x === 2 && V(gran ? 0x1e : PAD.wander.flag) ? (gran ? 'Choose fixed pan' : 'Turn off Random pan') : gran && x === 18 && !V(0x0c) ? 'Turn on Lo-Fi' : x && !V(L.depth.n) ? 'Depth a cero' : several() ? 'Whole pad' : '';
          if (why.textContent !== t) why.textContent = t;
        } });
        const controlsRow = h('div', { class: 'lf-values' }, rate, notes, vl(L.depth), h('div', { class: 'tx' }, sync, retrig));
        const panel = block('LFO', pick({ pick: L.wave, label: 'Waveform', options: WAVES }, 'ics'), graph(lfoGraph(L, why)), h('div', { class: 'lf-controls' }, to, controlsRow));
        panel.classList.add('lf-panel');
        return panel;
      };
      function stack(panels, names, label) {
        const tabs = panels.map((panel, i) => {
          panel.firstChild.firstChild.replaceWith(h('span'));
          return h('button', { type: 'button', onclick: () => select(i) }, names[i]);
        });
        function select(i) {
          shown[label] = i; panels.forEach((panel, j) => { panel.hidden = i !== j; tabs[j].setAttribute('aria-pressed', String(i === j)); });
          panels[i].firstChild.firstChild.replaceChildren(toggle);
        }
        const toggle = h('div', { class: 'tx env-tabs', 'aria-label': label }, tabs);
        const holder = h('div', { class: 'env-stack', 'aria-label': label }, panels);
        select(shown[label] || 0);
        return holder;
      }
      if (gran) {
        const G = GRANULAR, [density, size, speed, spread, position, shape, reverse, rhythm, key] = G.grains;
        const [pitch, fine, random, volume, variation, pan, delay, reverb, crush] = G.mix;
        const play = h('section', { class: 'play grain-play', 'aria-label': 'Pitch and granular playback' },
          h('div', { class: 'pv' }, vl(pitch), vl(fine), vl(random)),
          h('div', { class: 'pv travel' }, vl(position), vl(speed), vl(reverse), vl(key)),
          pick(G.start, 'tg'), h('div', { class: 'tgs' }, put(G.lofi), h('div', { class: 'pv one' }, vl({ ...crush, label: 'Amount' }))), pick(G.bus, 'tg'));
        const mix = block('Mixer', null,
          h('div', { class: 'xy2' }, add(ball(pan, volume, c, 'Volume and pan', 'Horizontal pan and vertical volume', { tl2: 'Volume', bl2: 'L', br2: 'R' }, true)),
            add(ball(delay, reverb, c, 'Delay and reverb', 'Horizontal delay and vertical reverb', { tl2: 'Reverb', br2: 'Delay' }))), h('div', { class: 'mx-controls' }, pick(G.move), vs('n4', volume, pan, delay, reverb)));
        return [play, h('section', { class: 'gs granular-grid', 'aria-label': 'Granular settings' },
          block('Grains', null, graph(grainGraph(c)), vs('n3', density, size, shape)),
          block('Spread', null, graph(scatterGraph), vs('n3', spread, rhythm, variation)),
          filter(G.filter), stack([amp(G.amp), lfo()], ['Amp', 'LFO'], 'Amp and LFO'),
          stack([mix, block('EQ', null, graph(eqGraph(PAD.eq, h('span'))), vs('n4', ...PAD.eq, { ...PAD.drive, tip: 'Apply saturation to the grain mix' }))],
            ['Mixer', 'EQ and drive'], 'Mixer and EQ'))];
      }
      const K = PAD, tone = app.tone(), E = K.pitch, [a, d, su, r, k] = envelope(E.at, E.on), depth = add(Dial(E.depth, c, { cls: 'qt', kids: (out) => ['Amount ', out] }));
      const play = h('section', { class: 'play', 'aria-label': 'Pitch and playback' }, h('div', { class: 'pv' }, vl(K.semi), vl(K.fine), vl(K.random)), pick(K.gate, 'tg'), h('div', { class: 'tgs' }, pick(K.loop, 'tg'), h('div', { class: 'pv one' }, vl(K.long))), h('div', { class: 'tgs' }, put(K.back), put(K.poly)), tone ? h('div', { class: 'tgs' }, put(K.lofi), h('div', { class: 'pv one' }, vl({ ...K.crush, label: 'Amount' }))) : '', add(stepper(K.mute, c)), pick(K.bus, 'tg'));
      const only = h('span'), whole = h('span', { class: 'cr tl2' }, 'Whole pad'); controls.push({ update() { only.textContent = several() ? `Mixer of chop ${live.chop + 1}` : 'Mixer'; whole.hidden = !several() || wide(); } });
      const env = () => {
        const ampPanel = amp(K.amp), pitchPanel = block('Pitch', pick({ pick: E.at, label: 'Shape', options: SHAPE }, 'ics'), graph(pitchGraph(E, [h('span', { class: 'ax2 up' }, 'Up'), h('span', { class: 'ax2' }, 'Down'), depth])), vs('n6', a, d, su, r, k, E.speed));
        return stack([ampPanel, pitchPanel], ['Amp', 'Pitch'], 'Envelopes');
      };
      return [play, h('section', { class: 'gs', 'aria-label': 'Pad settings' }, env(), lfo(), filter(K.filter),
        tone ? block('EQ and drive', null, graph(eqGraph(K.eq, whole)), vs('n4', ...K.eq, K.drive)) : block('Lo-Fi', h('div', { class: 'tx' }, put(K.lofi, '')), graph(crushGraph(K.crush)), h('div', { class: 'vs lone' }, vl({ ...K.crush, label: 'Amount' }), h('p', {}, 'EQ and drive need the Expanded firmware'))),
        block(only, h('div', { class: 'tx' }, put(K.wander, '')), h('div', { class: 'xy2' }, add(ball(K.pan, K.volume, c, 'Volume and pan', 'Sideways, pan. Up and down, volume', { tl2: 'Volume', bl2: 'L', br2: 'R' }, true)), add(ball(K.delay, K.reverb, c, 'Delay and reverb', 'Right, more delay. Up, more reverb', { tl2: 'Reverb', br2: 'Delay' }))), vs('n4', K.volume, K.pan, K.delay, K.reverb)))];
    }

    function draw(force) {
      if (!box.offsetParent) return; info = app.sample(live.pad); source = live.gran && live.rec ? V(0) : null; const { gran } = live, off = app.locked(), ready = info.state === 'ok' && !!live.rec; if (force) headSig = toolSig = ''; box.dataset.bank = info.bank;
      header(gran, off, ready); box.classList.toggle('unready', !ready);
      if (!ready) {
        controls = []; wave = null; soundKey = null; shape = toolSig = ''; body.replaceChildren(); bar.replaceChildren(); const [t, p, b] = info.state === 'empty' ? ['This pad is empty', 'Put a sample on it to edit it.', ['Choose a sample', app.assign]] : info.state === 'pending' ? ['This pad has an unsaved change', 'Save it to the P-6 and you can edit it.', ['Save to the P-6', app.save]] : info.state === 'none' ? [gran ? 'GRANULAR has no sample' : 'It plays something that isn’t in the list', gran ? (live.rec ? `Granular uses a pad’s sample. The selected pad, ${P6.padName(V(0))}, is empty.` : '') : 'Put a sample from the list on it to edit it.', gran ? (live.rec ? ['Choose a sample', choose] : null) : ['Choose a sample', app.assign]] : ['Reading the pad…', '', null];
        area.replaceChildren(h('div', { class: 'blank' }, h('strong', {}, t), p ? h('p', {}, p) : '', b ? h('button', { type: 'button', class: 'bb k1', disabled: off, onclick: b[1] }, b[0]) : '')); return;
      }
      const kind = `${gran}/${off}/${app.tone()}`; if (shape !== kind || !wave) { shape = kind; toolSig = ''; controls = []; wave = Wave(gran); body.replaceChildren(...sheet(gran)); area.replaceChildren(wave.box, note); }
      tools(); wave.reset(`${live.pad}/${info.key}`); hear(); paint();
    }

    function choose(e) {
      const l = app.pads(); if (!l.length) { app.say('No pads on the P-6 have samples yet. Assign a sample to a pad in Samples and save it. You can then select it here.'); return; }
      menu(e.currentTarget, ['Source pad for GRANULAR', ...l.map((x) => ({ label: `${P6.padName(x.pad)}   ${x.name}`, icon: x.pad === V(0) ? 'check' : null, fn: () => { change([[0, x.pad]], 'Sample'); draw(true); } }))]);
    }
    function header(gran, off, ready) {
      const index = live.pad, sig = JSON.stringify([index, info.state, info.code, info.name, info.key, ready, gran && live.rec ? V(0) : 0, off, live.chop, several(), wide()]); if (sig === headSig) return; headSig = sig; const hold = (on) => live.play(on, null, index);
      const play = h('button', { type: 'button', class: 'bb k1 r', disabled: !ready, 'aria-label': 'Play pad', title: 'Play the pad · Space', onclick: (e) => { if (!e.detail) { hold(true); setTimeout(() => hold(false), 300); } }, onpointerdown: (e) => { if (e.button) return; hold(true); const up = () => { hold(false); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); } }, icon('play')), round = (i, label, fn) => h('button', { type: 'button', class: 'bb r nb', 'aria-label': label, title: label, onclick: fn }, icon(i));
      head.replaceChildren(play, h('span', { class: 'no' }, gran ? 'Granular' : P6.padName(index)), h('h1', { title: gran && info.name ? `Uses “${info.name}”, from pad ${P6.padName(live.rec ? V(0) : 0)}` : info.name || '' }, info.name || (info.state === 'empty' ? 'Empty' : '')), gran || info.code ? h('span', { class: 'screen7', title: 'This is how the P-6 shows it' }, led(gran ? 'GrAn' : info.code)) : '', ready && several() ? h('div', { class: 'sc' }, h('span', {}, 'Edit'), UI.segments('Which chops the settings go to', [{ value: true, label: 'All chops', title: 'What you change below applies to all chops. The Mixer block and the part that plays still belong to each one' }, { value: false, label: `Chop ${live.chop + 1}`, title: 'What you change below is for this chop only' }], wide(), (v) => { app.wide(v); paint(); header(gran, app.locked(), true); })) : '', h('span', { class: 'gap' }),
        ...(gran ? [h('span', { class: 'aside' }, 'Saved with the pattern: WRITE, Ptn')] : [round('left', 'Previous pad', () => app.step(-1)), round('right', 'Next pad', () => app.step(1))]),
        !gran || live.rec ? h('button', { type: 'button', class: 'bb', disabled: off, 'aria-haspopup': gran ? 'menu' : null, onclick: gran ? choose : app.assign }, icon('swap'), gran || info.state !== 'empty' ? 'Change sample' : 'Choose sample') : '', !gran && info.state !== 'empty' ? h('button', { type: 'button', class: 'bb r', 'aria-label': 'Pad options', title: 'Copy, clear, revert to saved…', 'aria-haspopup': 'menu', onclick: (e) => app.actions(e.currentTarget, live.pad) }, icon('more')) : '');
    }

    function tools() {
      const m = live.gran ? 9 : live.mode, off = app.locked(), sig = JSON.stringify([m, m === 1 ? live.count : m === 2 ? live.chop : 0, off]); if (sig === toolSig) return; toolSig = sig; if (wave) wave.dirty(); const kids = [], small = (glyph, label, fn, o = {}) => h('button', { type: 'button', class: 'bb nb', disabled: off, onclick: fn, ...o }, glyph ? icon(glyph) : null, label);
      if (m !== 9) kids.push(h('b', {}, 'Chops'), UI.segments('Chops', [{ value: 0, label: 'Off', off }, { value: 1, label: 'Equal', title: 'Equal parts (norM)', off }, { value: 2, label: 'LazyChop', title: 'LazyChop: cut wherever you like (LAzY)', off }], m, (v) => redo(() => live.setMode(v, clamp(live.image()[C.NORM] || 8, 2, 64)), 'change the chops')));
      if (m === 1) { const n = live.count, to = (v) => redo(() => live.setMode(1, clamp(v, 2, 64)), 'change the chops'); kids.push(h('div', { class: 'stp' }, h('button', { type: 'button', 'aria-label': 'One chop less', disabled: off || n <= 2, onclick: () => to(n - 1) }, icon('minus')), h('output', {}, n), h('button', { type: 'button', 'aria-label': 'One chop more', disabled: off || n >= 64, onclick: () => to(n + 1) }, icon('plus'))), h('div', { class: 'tx' }, [4, 8, 16, 32].map((v) => h('button', { type: 'button', disabled: off, 'aria-pressed': String(v === n), onclick: () => to(v) }, v))),
        small('cut', 'Edit by hand', () => redo(async () => { const { start, size } = P.part(live.rec), k = live.count; await live.setMode(2); const x = P.slice(live.image(), P.equal(start, size, k), Math.min(info.frames, start + size)); if (x) await live.setChops(x.img); }, 'switch to LazyChop'), { title: 'Turns these cuts into a LazyChop, where each chop has its own settings' })); }
      if (m === 2) kids.push(small('cut', 'Slice by hits', (e) => auto(e.currentTarget), { 'aria-haspopup': 'menu', title: 'By hits or in equal parts' }), small('trash', `Delete ${live.chop + 1}`, () => erase(), { 'data-del': '1', title: 'Delete the chop · Del' }),
        small('copy', 'Copy to all', () => redo(async () => { const c = live.image(), from = P.entry(c, live.chop); for (const k of P.used(c)) { if (k === live.chop) continue; const to = P.entry(c, k); to.set(from.subarray(1, 4), 1); to.set(from.subarray(16, C.OWN), 16); } await live.setChops(c); }, 'copy the settings to all chops'), { title: 'The other chops take this one’s settings; each keeps its own part' }));
      const tool = (i, label, fn, data) => h('button', { type: 'button', 'aria-label': label, title: label, onclick: fn, data }, icon(i)); bar.replaceChildren(...kids, h('span', { class: 'gap' }), times, h('span', { class: 'zm' }, tool('minus', 'Zoom out', () => wave.zoom(2)), tool('plus', 'Zoom in', () => wave.zoom(0.5)), tool('whole', 'Show the whole waveform', () => wave.all(), { all: '1' })));
    }
    const replaceAll = (points, end) => redo(async () => { const x = P.slice(live.image(), points, end); if (!x) throw new Error('Nowhere to cut'); await live.setChops(x.img); }, 'slice automatically');
    function auto(at) {
      const { start, size } = P.part(P.entry(live.image(), 0)), all = P.used(live.img).length < 2 ? [start, Math.min(info.frames, start + size)] : [0, info.frames], hits = (keen) => { const [a, b] = all, p = P.hits(ch.map((c) => c.subarray(a, b)), info.rate, keen).map((x) => a + x).slice(0, C.MAX); return p; };
      const found = ch ? [0, 1, 2].map(hits) : null; menu(at, ['By hits', ...['Loud ones only', 'Normal', 'Soft ones too'].map((t, k) => ({ label: t, hint: found ? String(found[k].length) : '', off: !found || found[k].length < 2, fn: () => replaceAll(found[k], all[1]) })), null, 'In equal parts', ...[4, 8, 16, 32, 64].map((n) => ({ label: `${n} parts`, off: (all[1] - all[0]) / n < P.SHORT, fn: () => replaceAll(P.equal(all[0], all[1] - all[0], n), all[1]) })), null, { label: 'Remove all cuts', icon: 'trash', danger: true, fn: () => redo(() => live.setChops(P.clear(live.image()).img), 'remove the cuts') }]);
    }
    function erase() { const i = live.chop; if (i === null) return; if (i === 0) { app.say('Chop 1 can’t be deleted on its own: it’s the start of the sample. “Slice by hits” can remove all cuts.'); return; } redo(async () => { const x = P.remove(live.image(), i, info.frames); if (x) await live.setChops(x.img); }, 'delete the chop'); }
    function cutAt(f) { const x = P.split(live.image(), ch ? Editor.quiet(ch, f, Math.round(info.rate * 0.003)) : f, info.frames); if (!x) { app.say(P.used(live.img).length >= C.MAX ? 'There are already 64 chops, the maximum.' : 'Too close to another cut.'); return; } redo(() => live.setChops(x.img), 'cut').then(() => { live.play(true, x.chop); setTimeout(() => live.play(false, x.chop), 250); }); }

    let track = null;
    async function hear() {
      const { key } = info, say = (t) => { note.textContent = t; }, show = (t) => { track = t; ch = t ? t.ch : null; wave.show(t ? t.scan : null); hint(); };
      if (soundKey === key) { if (track) show(track); return; } soundKey = key; const had = app.ready(live.pad); show(had); if (had) return;
      try { const got = await app.sound(live.pad, (p) => { if (soundKey === key) say(`Fetching its waveform from the P-6: ${Math.floor(p * 100)}%`); }); if (soundKey === key && info.key === key && wave) show(got); } catch (e) { if (soundKey === key) { soundKey = null; say(e.cancelled ? '' : e.message); } }
    }
    function hint() { note.textContent = ''; const t = live.gran ? 'Click to hear it' : live.mode === 2 ? 'Click a part to hear it. To cut, click the strip at the top' : live.mode === 1 ? 'Click a part to hear it' : 'Click to hear it'; if (wave) wave.box.title = t; }
    function Wave(gran) {
      const canvas = h('canvas', { 'aria-hidden': 'true' }), knob = (kind, label) => h('div', { class: `trim ${kind}`, role: 'slider', tabindex: 0, 'aria-label': label, title: `${label}: drag, or use the arrow keys (Shift for faster)` }, h('i')), from = knob('from', gran ? 'Position' : 'Start'), to = knob('to', gran ? 'Grain size' : 'End'), marks = [], runs = h('div', { class: gran ? 'heads grs' : 'heads', 'aria-hidden': 'true' }), mark = h('div', { class: 'cutter', hidden: true }), bar = h('i'), rail = h('div', { class: 'rail' }, bar), area = h('div', { class: 'wave-edit' }, canvas, runs, mark, from, to, rail);
      const LOW = 20; let n = 1, TOP = 0, scan = null, v0 = 0, v1 = 1, W = 0, H = 0, moving = null, what = '', drawn = '', ratio = 0; const x = (f) => (f - v0) / (v1 - v0) * W, frame = (px) => v0 + px / W * (v1 - v0), at = (e) => e.clientX - area.getBoundingClientRect().left;
      const span = () => { if (live.gran) { const a = clamp(V(1), 0, n - 1); return [a, Math.min(n, a + V(3))]; } const { start, size } = P.part(live.rec); return [start, Math.min(n, start + size)]; }, idOf = (f) => { if (live.mode === 2) return P.owner(live.img, f); const l = live.parts(), k = l.findIndex((p) => f >= p.start && f < p.start + p.size); return live.mode === 1 ? (k < 0 ? 0 : k) : null; };
      const measure = () => { const r = area.getBoundingClientRect(); W = r.width; H = r.height - 6; };
      function paint() {
        const dpr = devicePixelRatio || 1; if (!W) measure(); if (!W || !live.rec || live.pad === null || live.gran !== gran) return; TOP = live.mode === 2 ? 22 : 0;
        const sig = [what, scan ? 1 : 0, v0, v1, W, H, dpr, live.mode, live.chop, app.locked(), ...span(), ...(gran ? [] : live.parts().flatMap((p) => [p.i, p.start, p.size, p.cut || 0]))].join(); if (sig === drawn) return; drawn = sig;
        if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.height = H + 'px'; }
        const g = canvas.getContext('2d'), [a, b] = span(), parts = live.gran ? [] : live.parts(), sel = live.chop, bot = H - LOW, mid = TOP + (bot - TOP) / 2, tall = (bot - TOP) / 2 - 4; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        const cuts = live.mode === 2 ? parts.map((p, i) => ({ ...p, a: p.cut, b: parts[i + 1] ? parts[i + 1].cut : n })) : []; if (TOP) { g.fillStyle = '#ffffff40'; g.fillRect(0, 0, W, TOP); }
        for (const p of cuts) if (p.i === sel) { g.fillStyle = '#ffffff5c'; g.fillRect(x(p.a), 0, x(p.b) - x(p.a), bot); }
        const inside = live.mode === 2 ? (f) => parts.some((p) => f >= p.start && f < p.start + p.size) : (f) => f >= a && f < b;
        if (scan) for (let px = 0; px < W; px += 1) { const f = frame(px), [l, u] = scan.range(f, frame(px + 1)), y0 = mid - u / scan.top * tall, y1 = mid - l / scan.top * tall; g.fillStyle = f >= a && f < b ? INK : inside(f) ? '#15161b9e' : '#15161b47'; const up = Math.min(y0, mid - 0.5); g.fillRect(px, up, 1, Math.max(y1, mid + 0.5) - up); } else { g.fillStyle = '#15161b73'; g.fillRect(0, mid, W, 1); }
        g.font = `600 13px ${FONT}`; g.textBaseline = 'middle'; let edge = -99; const tag = (t, px, on) => { if (px < -20 || px > W || (px < edge && !on)) return; const w = Math.max(22, g.measureText(t).width + 12); edge = px + w; if (on) { g.fillStyle = INK; g.fillRect(px, 0, w, 22); } g.fillStyle = on ? '#fff' : INK; g.fillText(t, px + 6, 11.5); };
        const cuts2 = live.mode === 2 ? cuts.map((p) => [p.a, p.i]) : live.mode === 1 ? parts.map((p) => [p.start, p.i]) : []; for (const [f, i] of cuts2) { if (f > 0) { g.fillStyle = '#15161b80'; g.fillRect(x(f) - 0.75, 0, 1.5, bot); } tag(String(i + 1), x(f), i === sel); }
        const long = (v1 - v0) / info.rate, step = Editor.steps.find((q) => q / long * W > 64) || 300, dec = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0; g.font = `500 12px ${FONT}`; g.textBaseline = 'alphabetic'; for (let t = Math.ceil(v0 / info.rate / step) * step; t <= v1 / info.rate; t += step) { const px = x(t * info.rate), q = t.toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: dec }); g.fillStyle = '#15161b66'; g.fillRect(px, bot, 1, 5); g.fillStyle = '#15161ba6'; if (px + 4 + g.measureText(q).width < W) g.fillText(q, px + 4, H - 5); }
        for (const [e, f] of [[from, a], [to, b]]) { const px = x(f); e.hidden = px < -1 || px > W + 1; e.style.left = px + 'px'; e.style.top = TOP + 'px'; e.style.height = bot - TOP + 'px'; e.setAttribute('aria-valuemin', 0); e.setAttribute('aria-valuemax', Math.round(n / info.rate * 1000)); e.setAttribute('aria-valuenow', Math.round(f / info.rate * 1000)); e.setAttribute('aria-valuetext', secs(f / info.rate)); }
        times.replaceChildren(...[[live.gran ? 'Position' : 'Start', a], [live.gran ? 'To' : 'End', b], ['Length', b - a]].map(([t, f]) => h('span', {}, t + ' ', h('b', {}, secs(f / info.rate))))); rail.classList.toggle('whole', v0 <= 0 && v1 >= n); bar.style.left = v0 / n * 100 + '%'; bar.style.width = (v1 - v0) / n * 100 + '%'; const z = box.querySelector('[data-all]'); if (z) z.disabled = v0 <= 0 && v1 >= n; const d = box.querySelector('[data-del]'); if (d) d.disabled = app.locked() || !live.chop;
      }

      function put(end, f) { const [a, b] = span(); f = Math.round(f); if (live.gran) { if (end) change([[3, clamp(f - a, 1, n)]], 'Grain size'); else change([[1, clamp(f, 0, n - 1)]], 'Position'); } else if (end) change([[5, clamp(f, a + P.SHORT, n) - a]], 'End'); else { const s0 = clamp(f, 0, b - P.SHORT); change([[4, s0], [5, b - s0]], 'Start'); } }
      const stops = () => (live.mode === 2 ? [0, n, ...P.used(live.img).map((i) => P.cut(live.img, i))] : [0, n]), snap = (f) => { const near = stops().find((q) => Math.abs(x(q) - x(f)) < 5); return near !== undefined ? near : ch ? Editor.quiet(ch, f, Math.round(Math.min(info.rate * 0.003, (v1 - v0) / W * 3))) : f; };
      for (const [e, end] of [[from, false], [to, true]]) {
        e.addEventListener('pointerdown', (ev) => { if (ev.button || !ok()) return; ev.preventDefault(); ev.stopPropagation(); const off = at(ev) - x(span()[end ? 1 : 0]); e.setPointerCapture(ev.pointerId); e.classList.add('held'); e.focus({ preventScroll: true }); const move = (m) => put(end, snap(clamp(frame(at(m) - off), 0, n))), up = () => { e.removeEventListener('pointermove', move); e.classList.remove('held'); }; e.addEventListener('pointermove', move); e.addEventListener('pointerup', up, { once: true }); e.addEventListener('pointercancel', up, { once: true }); });
        e.addEventListener('keydown', (ev) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!d) return; ev.preventDefault(); ev.stopPropagation(); put(end, span()[end ? 1 : 0] + d * Math.round(info.rate / 1000) * (ev.shiftKey ? 10 : 1)); });
      }
      const inTop = (e) => TOP && e.clientY - area.getBoundingClientRect().top < TOP;
      area.addEventListener('pointermove', (e) => { const on = inTop(e) && ok() && !moving; mark.hidden = !on; canvas.classList.toggle('cutting', !!on); if (on) { mark.style.left = at(e) + 'px'; mark.style.height = H - LOW + 'px'; } }); area.addEventListener('pointerleave', () => { mark.hidden = true; });
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button || !live.rec) return; const x0 = e.clientX, s0 = v0; if (inTop(e)) { if (ok()) { const f = frame(at(e)); mark.hidden = true; cutAt(f); } return; } const i = live.gran ? null : idOf(frame(at(e))); if (i !== null && i < 0) return; let far = false; moving = true; canvas.setPointerCapture(e.pointerId); live.play(true, i);
        const move = (m) => { if (!far && Math.abs(m.clientX - x0) < 6) return; if (v1 - v0 >= n) return; far = true; const w = v1 - v0; v0 = clamp(s0 - (m.clientX - x0) / W * w, 0, n - w); v1 = v0 + w; paint(); }, up = () => { moving = null; canvas.removeEventListener('pointermove', move); live.play(false, i); }; canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up, { once: true }); canvas.addEventListener('pointercancel', up, { once: true });
      });

      function heads(list) {

        const active = new Set();
        for (const [index, item] of list.entries()) {
          const channel = item.channel ?? index, pos = item.pos ?? item;
          if (!W || !Number.isFinite(pos) || pos < v0 || pos > v1 || (gran && pos >= n)) continue;
          let m = marks[channel];
          if (!m) {
            m = marks[channel] = h('i');
            if (gran) m.style.top = (7 + ((channel * 13) % 32) * 86 / 31) + '%';
            runs.append(m);
          }
          active.add(channel);
          const px = x(pos);
          m.style.transform = gran ? `translate(${px.toFixed(1)}px,-50%)` : `translateX(${px.toFixed(1)}px)`;
          if (gran) m.style.width = Math.min(36, Math.max(8, V(3) / (v1 - v0) * W)) + 'px';
          if (!m.on) { m.on = true; m.style.opacity = 1; }
        }
        marks.forEach((m, i) => { if (m.on && !active.has(i)) { m.on = false; m.style.opacity = 0; } });
        if (list.length && ratio !== H + TOP * 1e4) { ratio = H + TOP * 1e4; runs.style.top = TOP + 'px'; runs.style.height = H - LOW - TOP + 'px'; }
      }

      function reset(key) { if (key === what) return; what = key; n = Math.max(1, info.frames); v0 = 0; v1 = n; scan = null; heads([]); }
      function zoom(k, f = null) { const w = clamp((v1 - v0) * k, Math.min(n, 200), n), c = f === null ? (([a, b]) => clamp((a + b) / 2, v0, v1))(span()) : f, p = (c - v0) / (v1 - v0); v0 = clamp(c - p * w, 0, n - w); v1 = v0 + w; paint(); }
      area.addEventListener('wheel', (e) => { e.preventDefault(); const w = v1 - v0; if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { v0 = clamp(v0 + (e.deltaX || e.deltaY) / W * w, 0, n - w); v1 = v0 + w; paint(); } else zoom(Math.exp(clamp(e.deltaY, -120, 120) / 400), frame(at(e))); }, { passive: false });
      new ResizeObserver(() => { measure(); paint(); }).observe(area); return { box: area, draw: paint, zoom, reset, heads, all() { v0 = 0; v1 = n; paint(); }, dirty() { drawn = ''; }, show(s) { if (s === scan) return; scan = s; drawn = ''; paint(); } };
    }
    return { draw, refresh, erase, back, heads(list) { if (wave) wave.heads(list); }, get ready() { return ok(); }, closed() { if (wave) wave.heads([]); } };
  }
  Object.assign(root, { PadDial: Dial, PadChoice: choice, PadView });
})(self);
