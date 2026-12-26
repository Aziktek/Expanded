/* Interface building blocks. */
(function (root) {
  'use strict';
  const SVG = 'http://www.w3.org/2000/svg';
  function put(e, props, kids) {
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.setAttribute('class', v); else if (k === 'data') Object.assign(e.dataset, v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e;
  }
  const h = (tag, props, ...kids) => put(document.createElement(tag), props, kids);
  const s = (tag, props, ...kids) => put(document.createElementNS(SVG, tag), props, kids);

  const ICONS = {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4C12.5 12 12 12.5 12 14m0 3v.1"/>',
    usb: '<path d="M12 19V3m-2 2 2-3 2 3M6 10v3l6 3m6-8v2l-6 3"/><circle cx="12" cy="20" r="1.6"/><circle cx="6" cy="9" r="1.3"/><path d="M16.5 5h3v3h-3z"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
    browser: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M3 9h18M6 6.5h.2M9 6.5h.2"/>',
    audio: '<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
    library: '<path d="M4 5v14m5-14v14m5-13 5 13"/>',
    play: '<path d="M8 5.6v12.8a.8.8 0 0 0 1.2.7l10.3-6.4a.8.8 0 0 0 0-1.4L9.2 4.9A.8.8 0 0 0 8 5.6Z" fill="currentColor" stroke="none"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="1.6" fill="currentColor" stroke="none"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.6-4.6"/>', undo: '<path d="M8.5 5 4.500 9l4 4"/><path d="M5 9h9.500a5 5 0 0 1 0 10H9"/>', redo: '<path d="m15.500 5 4 4-4 4"/><path d="M19 9H9.500a5 5 0 0 0 0 10H15"/>',
    folder: '<path d="M4 7.500A1.500 1.500 0 0 1 5.500 6h4l2 2.500h7A1.500 1.500 0 0 1 20 10v7a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17Z"/>', folderPlus: '<path d="M4 7.500A1.500 1.500 0 0 1 5.500 6h4l2 2.500h7A1.500 1.500 0 0 1 20 10v7a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17Z"/><path d="M12 11v5M9.500 13.500h5"/>',
     reverse: '<path d="M19 6v12l-8-6ZM11 6v12l-8-6Z" fill="currentColor" stroke="none"/>', shot: '<path d="M4 6v12M4 12h13M13 8l4 4-4 4"/>', gate: '<path d="M3 17h4V8h10v9h4"/>', loop: '<path d="M17 4l3 3-3 3M20 7H8a4 4 0 0 0-4 4M7 20l-3-3 3-3M4 17h12a4 4 0 0 0 4-4"/>', pong: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M4 12h16"/>', line: '<path d="M4 12h16"/>', poly: '<path d="M4 7h10M7 12h10M10 17h10"/>', left: '<path d="m14 7-5 5 5 5"/>', swap: '<path d="M7 4 4 7l3 3M4 7h13M17 14l3 3-3 3M20 17H7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    theme: '<path d="M12 4a8 8 0 1 0 8 8 6 6 0 0 1-8-8Z"/>',
    trim: '<path d="M7 4v16M17 4v16M10 12h4M7 7h2.500M7 17h2.500M17 7h-2.500M17 17h-2.500"/>', cut: '<circle cx="7" cy="17" r="2.500"/><circle cx="17" cy="17" r="2.500"/><path d="M8.300 14.900 16 4M15.700 14.900 8 4"/>', whole: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>', minus: '<path d="M6 12h12"/>', copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M5.500 15.500h-1v-11h11v1"/>', right: '<path d="m10 7 5 5-5 5"/>', grid: '<rect x="4.500" y="4.500" width="6" height="6" rx="1.300"/><rect x="13.500" y="4.500" width="6" height="6" rx="1.300"/><rect x="4.500" y="13.500" width="6" height="6" rx="1.300"/><rect x="13.500" y="13.500" width="6" height="6" rx="1.300"/>',
    tune: '<path d="M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="18" cy="15" r="2"/>',
    save: '<path d="M12 4v10M8 10.500l4 4 4-4M5 16.500V19h14v-2.500"/>', restore: '<path d="M12 15V5M8 8.500l4-4 4 4M5 16.500V19h14v-2.500"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="18" cy="12" r="1.600"/></g>', listen: '<path d="M4.500 15v-2.500a7.500 7.500 0 0 1 15 0V15"/><rect x="3.700" y="14" width="4" height="6" rx="1.500"/><rect x="16.300" y="14" width="4" height="6" rx="1.500"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.400L17 7M10.300 10.500v5M13.700 10.500v5"/>', pencil: '<path d="m5 19 .8-3.500L15.600 5.700a1.500 1.500 0 0 1 2.100 0l.6.6a1.500 1.500 0 0 1 0 2.100L8.500 18.200Z"/><path d="m14 7.500 2.500 2.500"/>', sort: '<path d="M7 5v14M4 16l3 3 3-3M13 7h7M13 12h5M13 17h3"/>',
    move: '<path d="M4 12h14M13 7l5 5-5 5"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', alert: '<path d="M12 4.500 3.500 19h17Z"/><path d="M12 10.500v4M12 16.800v.1"/>', close: '<path d="m7 7 10 10M17 7 7 17"/>', chevron: '<path d="m7 10 5 5 5-5"/>', up: '<path d="m7 14 5-5 5 5"/>', gauge: '<path d="M4.500 17a8.500 8.500 0 1 1 15 0"/><path d="m12 14 3.500-4.500"/>', plug: '<path d="M9 4v4M15 4v4M7 8h10v3a5 5 0 0 1-10 0ZM12 16v4"/>',
  };
  function icon(name) { const e = s('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }); e.innerHTML = ICONS[name]; return e; }

  const SHAPES = Object.fromEntries('0abcdef 1bc 2abdeg 3abcdg 4bcfg 5acdfg 6acdefg 7abc 8abcdefg 9abcfg -g _d =dg Aabcefg Bcdefg Cadef Dbcdeg Eadefg Faefg Gacdef Hbcefg Ibc Jbcde Kbdefg Ldef Mabcef Nceg Oabcdef Pabefg Qabcfg Reg Sacdfg Taef Ubcdef Vbefg Wbcdefg Xbcefg Ybcdfg Zabdeg ?abeg bcdefg cdeg dbcdeg nceg ocdeg reg tdefg ucde'.split(' ').map((x) => [x[0], x.slice(1)]));
  const bits = (c) => [...(SHAPES[c] || SHAPES[c.toUpperCase()] || '')].reduce((n, x) => n | 1 << 'abcdefg'.indexOf(x), 0);
  const T = 1.05, G = 0.32, flat = (y) => [[1 + G, y], [1 + G + T, y - T], [9 - G - T, y - T], [9 - G, y], [9 - G - T, y + T], [1 + G + T, y + T]], tall = (x, y) => [[x, y + G], [x + T, y + G + T], [x + T, y + 8 - G - T], [x, y + 8 - G], [x - T, y + 8 - G - T], [x - T, y + G + T]];
  const SEGMENTS = [flat(1), tall(9, 1), tall(9, 9), flat(17), tall(1, 9), tall(1, 1), flat(9)], pathOf = (pts, dx) => 'M' + pts.map(([x, y]) => `${(x + dx).toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';
  const cache = new Map();
  function ledPaths(text) {
    const t = text.padEnd(4).slice(0, 4);
    if (!cache.has(t)) { let on = '', off = ''; [...t].forEach((c, k) => { const b = bits(c); SEGMENTS.forEach((p, i) => { if (b >> i & 1) on += pathOf(p, k * 12.5); else off += pathOf(p, k * 12.5); }); }); cache.set(t, [on, off]); }
    return cache.get(t);
  }
  function led(text, props = {}) {
    const [on, off] = ledPaths(text);
    return s('svg', { viewBox: '-1.500 -1 51 20', ...props, class: 'led ' + (props.class || ''), 'aria-hidden': 'true' }, s('g', { transform: 'skewX(-5) translate(1 0)' }, s('path', { d: off, class: 'off' }), s('path', { d: on, class: 'on' })));
  }

  function screen(value, label, change, props = {}) {
    const input = h('input', { value: value.trim(), maxlength: 4, 'aria-label': label, spellcheck: 'false', autocomplete: 'off', class: 'field' }), box = h('label', { ...props, class: 'screen ' + (props.class || '') }, input); let last = value.trim(), done = false;
    const caret = h('i', { class: 'caret' });
    const draw = () => { const t = P6.code4(input.value), old = box.querySelector('.led'); if (old) old.remove(); box.append(led(t), caret); const at = Math.min(3, input.selectionStart === null ? 0 : input.selectionStart); caret.style.left = `calc(var(--pad) + (100% - 2 * var(--pad)) * ${(at * 12.5 + 1.8) / 51})`; };
    input.addEventListener('input', () => { const at = input.selectionStart; input.value = P6.code4(input.value).trimEnd(); input.setSelectionRange(at, at); draw(); });
    for (const e of ['keyup', 'click', 'focus', 'select']) input.addEventListener(e, draw);
    input.addEventListener('focus', () => { done = false; setTimeout(() => input.select(), 0); });
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = last; input.blur(); } });
    input.addEventListener('blur', () => { if (done) return; done = true; const v = input.value.trim(); if (!v) { input.value = last; draw(); } else if (v !== last) { last = v; change(v); } else draw(); });
    draw(); return box;
  }

  function field(value, max, label, change, props = {}) {
    const input = h('input', { value, maxlength: max, 'aria-label': label, spellcheck: 'false', autocomplete: 'off', ...props, class: 'field ' + (props.class || '') }); let last = value, done = false;
    input.addEventListener('focus', () => { done = false; });
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = last; input.blur(); } });
    input.addEventListener('blur', () => { if (done) return; done = true; const v = input.value.trim(); if (v && v !== last) { last = v; change(v); } else { input.value = last; change(null); } });
    return input;
  }

  function segments(label, options, value, pick) {
    const box = h('div', { class: 'segments', role: 'radiogroup', 'aria-label': label });
    box.append(...options.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.value === value), disabled: o.off, title: o.title, onclick: () => { if (o.value !== value) pick(o.value); } }, o.label)));
    box.addEventListener('keydown', (e) => { const l = [...box.children].filter((x) => !x.disabled), i = l.indexOf(document.activeElement), to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (l[to]) { e.preventDefault(); e.stopPropagation(); l[to].focus(); } });
    return box;
  }

  let openMenu = null;
  function closeMenu() { if (openMenu) { const m = openMenu; openMenu = null; m.back.remove(); m.box.remove(); if (m.from && m.from.isConnected && m.from.focus) m.from.focus({ preventScroll: true }); } }
  function menu(at, items) {
    closeMenu();
    const from = at instanceof Element ? at : document.activeElement, r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    const box = h('div', { class: 'menu', role: 'menu' }, items.map((i) => i === null ? h('hr') : typeof i === 'string' ? h('p', {}, i) : h('button', { type: 'button', role: 'menuitem', class: i.danger ? 'danger' : '', disabled: i.off, style: i.depth ? `padding-left:${11 + i.depth * 16}px` : null, onclick: () => { closeMenu(); i.fn(); } }, i.icon ? icon(i.icon) : null, h('span', {}, i.label), i.hint ? h('kbd', {}, i.hint) : null)));
    const back = h('div', { class: 'menu-back', onpointerdown: (e) => { e.preventDefault(); closeMenu(); }, oncontextmenu: (e) => { e.preventDefault(); closeMenu(); } });
    document.body.append(back, box); openMenu = { box, back, from };
    const w = box.offsetWidth, t = box.offsetHeight; box.style.left = Math.max(8, Math.min(at instanceof Element && r.left + w > innerWidth - 8 ? r.right - w : r.left, innerWidth - w - 8)) + 'px'; box.style.top = Math.max(8, r.bottom + 6 + t > innerHeight - 8 ? r.top - t - 6 : r.bottom + 6) + 'px';
    const list = [...box.querySelectorAll('button:not(:disabled)')]; if (list[0]) list[0].focus({ preventScroll: true });
    box.addEventListener('keydown', (e) => {
      e.stopPropagation(); const i = list.indexOf(document.activeElement);
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus(); }
      else if (e.key.length === 1 && e.key !== ' ') { const n = [...list.slice(i + 1), ...list].find((x) => x.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())); if (n) n.focus(); }
    });
  }

  function toast(text, o = {}) {
    const box = document.getElementById('toasts'), home = document.getElementById(document.body.dataset.screen === 'app' ? 'dock' : 'hello'); if (box.parentElement !== home) home.prepend(box);
    const msg = h('span', {}, text), e = h('div', { class: 'toast' + (o.kind === 'bad' ? ' alarm' : ''), role: 'status' }, o.kind === 'bad' ? icon('alert') : null, msg); let timer;
    const close = () => { clearTimeout(timer); if (!e.isConnected) return; e.classList.add('out'); setTimeout(() => e.remove(), 160); }, wait = () => { clearTimeout(timer); if (!o.keep) timer = setTimeout(close, o.kind === 'bad' ? 9000 : o.action ? 7000 : 4500); };
    if (o.action) e.append(h('button', { type: 'button', onclick: () => { close(); o.fn(); } }, o.action));
    if (!o.keep) e.append(h('button', { type: 'button', class: 'x', 'aria-label': 'Close the notice', onclick: close }, icon('close')));
    e.addEventListener('pointerenter', () => clearTimeout(timer)); e.addEventListener('pointerleave', wait);
    while (box.children.length > 2) box.firstChild.remove();
    box.append(e); wait(); return { text: (t) => { msg.textContent = t; }, close };
  }

  function confirm({ title, text, yes, no = 'Cancel', danger }) {
    return new Promise((done) => {
      const d = h('dialog', { class: 'ask', 'aria-labelledby': 'ask-title' }), end = (v) => { d.close(); d.remove(); done(v); };
      d.append(h('h2', { id: 'ask-title' }, title), ...[].concat(text).map((t) => h('p', {}, t)), h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn', onclick: () => end(false) }, no), h('button', { type: 'button', class: 'btn ' + (danger ? 'danger' : 'main'), onclick: () => end(true) }, yes)));
      d.addEventListener('cancel', (e) => { e.preventDefault(); end(false); }); d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal();
    });
  }
  root.UI = { h, s, icon, led, screen, field, segments, menu, closeMenu, toast, confirm, menuOpen: () => !!openMenu };
})(self);
