/* Load meter panel. */
(function (root) {
  'use strict';
  const { h, icon } = root.UI, E = root.Effort;
  const WHY = { cut: ['Cutting voices', 'It’s silencing samples that were still playing to play others.'], memory: ['Sample reading at the limit', 'If it reaches 100%, the P-6 silences voices.'], voices: ['All voices in use', 'A new pad will cut one.'],
    granular: ['GRANULAR full', 'The next granular note will cut another.'], cpu: ['Processor near its limit', 'The P-6 may lag.'] };
  const pct = (x) => Math.round(x * 100), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function Meter({ button, name, onreset }) {
    const lamps = Array.from({ length: E.VOICES }, () => h('i')), nv = h('b'), np = h('b'), text = h('span', {}, nv, ' voices, CPU ', np); button.replaceChildren(h('span', { class: 'cells', 'aria-hidden': 'true' }, lamps), text);
    const colour = (e, v) => { const b = !v ? '' : v.pad === null || v.pad === undefined || v.pad > 47 ? 'x' : String(Math.floor(v.pad / 6)); if (e.dataset.bank !== b) e.dataset.bank = b; e.classList.toggle('on', !!v); };

    const bar = (title, note = '') => { const now = h('strong'), top = h('small'), fill = h('i'), mark = h('u'), e = h('div', { class: 'effort-row' }, h('span', {}, title), now, h('b', { 'aria-hidden': 'true' }, fill, mark), top);
      return { e, set(v, max) { const a = pct(v), b = pct(max); set(now, a + ' %'); set(top, `Highest ${b}%${note}`); fill.style.width = a + '%'; mark.style.left = b + '%'; e.classList.toggle('hot', v >= 0.85); } }; };
    const cells = (n, cls) => Array.from({ length: n }, () => h('i', { class: cls }));
    const state = h('div', { class: 'effort-state', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('strong'), h('small')), [, stateText, stateMore] = state.children;
    const vNow = h('strong'), vTop = h('small'), vCells = cells(E.VOICES, 'cell'), gNow = h('strong'), gTop = h('small'), gCells = cells(E.GRANULAR, 'cell'), cuts = h('strong'), victims = h('small'), cpu = bar('Processor', ', about 4 from the app'), memory = bar('Sample reading'), chart = h('canvas', { role: 'img', 'aria-label': 'Voices in use over the last minute' }), since = h('small');
    const grip = h('div', { class: 'effort-grip' }, h('h2', {}, 'P-6 load'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Close', onclick: () => close() }, icon('close')));
    const cutRow = h('div', { class: 'effort-row' }, h('span', {}, 'Voices cut'), cuts, victims);
    const box = h('section', { id: 'effort-panel', class: 'effort-panel', 'aria-label': 'P-6 load', tabindex: '-1' }, grip, state,
      h('div', { class: 'effort-row' }, h('span', {}, 'Sample voices'), vNow, h('div', { class: 'cells', 'aria-hidden': 'true' }, vCells), vTop),
      h('div', { class: 'effort-row' }, h('span', {}, 'GRANULAR voices'), gNow, h('div', { class: 'cells four', 'aria-hidden': 'true' }, gCells), gTop), cutRow, cpu.e, memory.e,
      h('div', { class: 'effort-row' }, h('span', {}, 'Last minute'), h('small', { class: 'key' }, h('i'), 'voices', h('i', { class: 'bad' }), 'cuts'), chart), h('div', { class: 'effort-foot' }, since, h('button', { type: 'button', class: 'btn', onclick: () => onreset() }, 'Reset')));
    let open = false, place = null, drawn = -1, slow = 0, shown = { cpu: 0, memory: 0 };
    function fit() { if (!open) return; const r = button.getBoundingClientRect(), w = box.offsetWidth, t = box.offsetHeight, x = place ? place.x : r.right - w, y = place ? place.y : r.bottom + 8; box.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; box.style.top = Math.max(8, Math.min(y, innerHeight - t - 8)) + 'px'; }
    function close(back = true) { if (!open) return; open = false; box.remove(); button.setAttribute('aria-expanded', 'false'); if (back && !button.hidden) button.focus({ preventScroll: true }); }
    function show() { open = true; drawn = -1; document.body.append(box); button.setAttribute('aria-expanded', 'true'); fit(); box.focus({ preventScroll: true }); }
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.target !== box) e.stopPropagation(); });
    grip.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || e.button) return; e.preventDefault(); const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, move = (m) => { place = { x: m.clientX - dx, y: m.clientY - dy }; fit(); }, up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
      grip.setPointerCapture(e.pointerId); grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); });
    addEventListener('resize', () => { drawn = -1; fit(); });
    function draw(history) {
      const r = devicePixelRatio || 1, W = Math.round(chart.clientWidth * r), H = Math.round(chart.clientHeight * r); if (!W) return; if (chart.width !== W || chart.height !== H) { chart.width = W; chart.height = H; }
      const g = chart.getContext('2d'), css = getComputedStyle(box), w = W / history.length, y = (n) => H - 1 - n / E.VOICES * (H - 8 * r); g.clearRect(0, 0, W, H); g.fillStyle = css.getPropertyValue('--ln'); g.fillRect(0, Math.round(y(E.VOICES)), W, 1); g.fillRect(0, H - 1, W, 1);
      const x = (i) => Math.round(i * w); g.fillStyle = css.getPropertyValue('--ink'); history.forEach((k, i) => { if (k && k.voices) g.fillRect(x(i), y(k.voices), x(i + 1) - x(i), H - 1 - y(k.voices)); }); g.fillStyle = css.getPropertyValue('--bad'); history.forEach((k, i) => { if (k && k.cuts) g.fillRect(x(i), 0, Math.max(2 * r, x(i + 1) - x(i)), H); });
    }

    function update(s, stale, history, now) {
      button.hidden = !s; if (!s) { close(false); return; }
      if (now - slow >= 150) { slow = now; shown = { cpu: s.cpu, memory: s.memory }; }
      const load = Math.max(shown.cpu, shown.memory), a = pct(load), level = stale ? 'stale' : s.level; button.dataset.level = level; lamps.forEach((e, i) => colour(e, s.cells[i])); set(nv, s.empty ? '–' : `${s.voices}/${s.voicesOf}`); set(np, s.empty ? '–' : pct(shown.cpu) + ' %');
      const say = `Load ${a}%, ${s.voices} of ${s.voicesOf} voices${s.cuts ? `, ${s.cuts} cut` : ''}`; button.title = say; button.setAttribute('aria-label', 'P-6 load'); if (!open) return;
      box.dataset.level = level; const why = stale ? [stale, s.empty ? 'Data will show up when it’s done.' : 'This is the latest data.'] : WHY[s.why] || ['Running fine', `${s.voicesOf - s.voices} voices free.`]; set(stateText, why[0]); set(stateMore, !stale && s.why === null && s.voicesOf - s.voices === 1 ? '1 voice free.' : why[1]);
      set(vNow, `${s.voices} of ${s.voicesOf}`); set(vTop, `Highest ${s.top.voices}`); vCells.forEach((c, i) => { const v = s.cells[i]; colour(c, v); set(c, v && v.pad !== null ? name(v.pad) : ''); });
      set(gNow, `${s.granular} of ${s.granularOf}`); set(gTop, `Highest ${s.top.granular}`); gCells.forEach((c, i) => { const n = s.grains[i]; c.classList.toggle('on', n > 0); set(c, n ? `${n} grain${n > 1 ? 's' : ''}` : ''); });
      set(cuts, String(s.cuts)); cutRow.classList.toggle('hot', s.cutting); const last = []; for (let i = s.victims.length - 1; i >= 0 && last.length < 3; i -= 1) { const v = s.victims[i], who = (p) => (p === 48 ? 'GRANULAR' : name(p)), n = v.pad === v.by ? `${who(v.pad)} by itself` : `${who(v.pad)} by ${who(v.by)}`; if (!last.includes(n)) last.push(n); }
      set(victims, !s.cuts ? 'None since measuring started' : 'Latest: ' + last.join(', ')); cpu.set(shown.cpu, Math.max(shown.cpu, s.top.cpu)); memory.set(shown.memory, Math.max(shown.memory, s.top.memory)); set(since, 'Measuring ' + clock(s.seconds));
      const n = Math.floor(now / 250); if (n !== drawn) { drawn = n; draw(history()); }
    }
    button.onclick = () => (open ? close() : show());
    return { update, close, isOpen: () => open, redraw: () => { drawn = -1; slow = 0; } };
  }
  root.Meter = Meter;
})(self);
