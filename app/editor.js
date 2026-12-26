/* Waveform editor. */
(function (root) {
  'use strict';
  const { h, icon } = UI, BLOCK = 256, SHORT = 220;
  function Editor({ cut, play, moved }) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), knob = (kind, label) => h('div', { class: `trim ${kind}`, role: 'slider', tabindex: 0, 'aria-label': label, title: `${label}: drag, or use the arrow keys` }, h('i'));
    const from = knob('from', 'Start'), to = knob('to', 'End'), bar = h('i'), rail = h('div', { class: 'rail', 'aria-hidden': 'true' }, bar), box = h('div', { class: 'wave-edit' }, canvas, from, to, rail);
    let ch = null, scan = null, n = 0, a = 0, b = 0, v0 = 0, v1 = 0, open = false, head = null, W = 0, H = 0, id = null;
    const x = (f) => (f - v0) / (v1 - v0) * W, frame = (px) => v0 + px / W * (v1 - v0), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    function draw() {
      const r = box.getBoundingClientRect(), dpr = devicePixelRatio || 1; W = r.width; H = r.height - 6; if (!W || !ch) return;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.height = H + 'px'; }
      const g = canvas.getContext('2d'), mid = (H - 20) / 2, xa = x(a), xb = x(b); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (open) { g.fillStyle = '#ffffff40'; g.fillRect(Math.max(0, xa), 0, Math.min(W, xb) - Math.max(0, xa), H - 20); }
      for (let px = 0; px < W; px += 1) { const [l, u] = scan.range(frame(px), frame(px + 1)), y0 = mid - u / scan.top * (mid - 6), y1 = mid - l / scan.top * (mid - 6); g.fillStyle = px >= xa && px < xb ? '#15161b' : '#15161b54'; const up = Math.min(y0, mid - 0.5); g.fillRect(px, up, 1, Math.max(y1, mid + 0.5) - up); }
      const span = (v1 - v0) / P6.RATE, step = Editor.steps.find((s) => s / span * W > 64) || 300, dec = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
      g.font = '500 12px "Instrument Sans", "Segoe UI", sans-serif'; g.textBaseline = 'alphabetic';
      for (let t = Math.ceil(v0 / P6.RATE / step) * step; t <= v1 / P6.RATE; t += step) { const px = x(t * P6.RATE), s = t >= 60 ? `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}` : t.toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: dec }), w = g.measureText(s).width; g.fillStyle = '#15161b66'; g.fillRect(px, H - 20, 1, 5); g.fillStyle = '#15161ba6'; if (px + 4 + w < W) g.fillText(s, px + 4, H - 5); }
      if (head !== null) { const px = x(head); if (px >= 0 && px <= W) { g.fillStyle = '#fff'; g.fillRect(px - 1.5, 0, 3, H - 20); } }
      for (const [e, f] of [[from, a], [to, b]]) { const px = x(f); e.hidden = !open || px < -1 || px > W + 1; e.style.left = px + 'px'; e.style.height = H - 20 + 'px'; e.setAttribute('aria-valuemin', 0); e.setAttribute('aria-valuemax', Math.round(n / 44.1)); e.setAttribute('aria-valuenow', Math.round(f / 44.1)); e.setAttribute('aria-valuetext', `${(f / P6.RATE).toLocaleString('en', { maximumFractionDigits: 3 })} seconds`); }
      rail.classList.toggle('whole', v0 <= 0 && v1 >= n); bar.style.left = v0 / n * 100 + '%'; bar.style.width = (v1 - v0) / n * 100 + '%';
    }
    function zoom(k, at = null) {
      if (!ch) return; const span = clamp((v1 - v0) * k, Math.min(n, 200), n), c = at === null ? (a >= v0 && a <= v1 && b >= v0 && b <= v1 ? (a + b) / 2 : (v0 + v1) / 2) : at, p = (c - v0) / (v1 - v0); v0 = clamp(c - p * span, 0, n - span); v1 = v0 + span; draw(); moved();
    }
    const pan = (d) => { const s = v1 - v0; v0 = clamp(v0 + d, 0, n - s); v1 = v0 + s; draw(); };
    const quiet = (f) => Editor.quiet(ch, f);
    function grab(e, end) {
      if (e.button !== 0 || !open) return; e.preventDefault(); e.stopPropagation(); const el = end ? to : from, off = e.clientX - box.getBoundingClientRect().left - x(end ? b : a), was = end ? b : a; el.setPointerCapture(e.pointerId); el.classList.add('held'); el.focus({ preventScroll: true });
      const move = (ev) => { const f = clamp(frame(ev.clientX - box.getBoundingClientRect().left - off), 0, n); if (end) b = Math.max(a + SHORT, f); else a = Math.min(b - SHORT, f); draw(); moved(); };
      const up = () => { el.removeEventListener('pointermove', move); el.classList.remove('held'); if ((end ? b : a) === was) return; if (end) b = Math.max(a + SHORT, quiet(b)); else a = Math.min(b - SHORT, quiet(a)); draw(); cut([a, b]); const long = b - a; play(end ? Math.max(0, 1 - 0.6 * P6.RATE / long) : 0); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up, { once: true }); el.addEventListener('pointercancel', up, { once: true });
    }
    for (const [el, end] of [[from, false], [to, true]]) {
      el.addEventListener('pointerdown', (e) => grab(e, end));
      el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const s = d * (e.shiftKey ? 441 : 44); if (end) b = clamp(b + s, a + SHORT, n); else a = clamp(a + s, 0, b - SHORT); draw(); cut([a, b]); });
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !ch) return; const x0 = e.clientX, s0 = v0; let far = false; canvas.setPointerCapture(e.pointerId);
      const move = (ev) => { if (!far && Math.abs(ev.clientX - x0) < 4) return; far = true; const s = v1 - v0; v0 = clamp(s0 - (ev.clientX - x0) / W * s, 0, n - s); v1 = v0 + s; draw(); };
      const up = (ev) => { canvas.removeEventListener('pointermove', move); if (!far) play(clamp((frame(ev.clientX - box.getBoundingClientRect().left) - a) / (b - a), 0, 0.98)); };
      canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up, { once: true });
    });
    box.addEventListener('wheel', (e) => { if (!ch) return; e.preventDefault(); if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) pan((e.deltaX || e.deltaY) / W * (v1 - v0)); else zoom(Math.exp(clamp(e.deltaY, -120, 120) / 400), frame(e.clientX - box.getBoundingClientRect().left)); }, { passive: false });
    new ResizeObserver(draw).observe(box);
    return {
      box, zoom, get cut() { return [a, b]; }, get whole() { return v0 <= 0 && v1 >= n; }, all() { v0 = 0; v1 = n; draw(); moved(); }, clear() { ch = null; id = null; },

      show(d) { const same = d.id === id && ch; if (!same) { ch = d.ch; n = ch[0].length; scan = Editor.scan(ch); v0 = 0; v1 = n; head = null; id = d.id; } open = d.open; [a, b] = d.cut || [0, n]; draw(); },
      head(p) { head = p === null ? null : a + p * (b - a); draw(); },
    };
  }

  Editor.scan = (ch) => {
    const n = ch[0].length, m = Math.ceil(n / BLOCK), lo = new Float32Array(m), hi = new Float32Array(m); let top = 0.02;
    for (let k = 0; k < m; k += 1) { let l = 1, u = -1; for (const c of ch) for (let i = k * BLOCK, e = Math.min(n, i + BLOCK); i < e; i += 1) { if (c[i] < l) l = c[i]; if (c[i] > u) u = c[i]; } lo[k] = l; hi[k] = u; top = Math.max(top, u, -l); }
    const range = (f0, f1) => {
      let l = 1, u = -1; if (f1 - f0 >= BLOCK * 2) { for (let k = Math.floor(f0 / BLOCK), e = Math.min(m, Math.ceil(f1 / BLOCK)); k < e; k += 1) { if (lo[k] < l) l = lo[k]; if (hi[k] > u) u = hi[k]; } } else for (const c of ch) for (let i = Math.max(0, Math.floor(f0)), e = Math.min(n, Math.max(Math.floor(f0) + 1, Math.ceil(f1))); i < e; i += 1) { if (c[i] < l) l = c[i]; if (c[i] > u) u = c[i]; }
      return l > u ? [0, 0] : [l, u];
    };
    return { n, top, range };
  };

  Editor.quiet = (ch, f, reach = 132) => {
    const n = ch[0].length; if (f <= 0 || f >= n) return Math.max(0, Math.min(n, Math.round(f))); const v = (i) => ch.reduce((s, c) => s + c[i], 0); f = Math.round(f);
    for (let d = 0; d < reach; d += 1) for (const i of [f - d, f + d]) if (i > 0 && i < n && (v(i) === 0 || v(i - 1) < 0 !== v(i) < 0)) return i; return f;
  };
  Editor.steps = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120];

  Editor.sound = (ch) => {
    const n = ch[0].length; let top = 0; for (const c of ch) for (let i = 0; i < n; i += 1) { const v = Math.abs(c[i]); if (v > top) top = v; }
    const least = Math.max(0.0006, top * 0.006), loud = (i) => ch.some((c) => Math.abs(c[i]) > least); let a = 0, b = n; if (top <= 0.0006) return [0, n]; while (a < n && !loud(a)) a += 1; while (b > a && !loud(b - 1)) b -= 1;
    return [Math.max(0, a - 66), Math.min(n, b + 660)];
  };
  root.Editor = Editor;
})(self);
