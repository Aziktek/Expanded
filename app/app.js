/* Main screen: samples, folders, pads, saving, backups and connection. */
(function () {
  'use strict';
  const U = P6USB, { h, s, icon, led, screen, field, segments, menu, toast } = UI, $ = (i) => document.getElementById(i), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const draft = new Draft();
  let midi = null, link = null, input = null, port = null, state = null, timer = null, misses = 0, busy = false, looking = false;
  let view = null, query = '', cursor = null, anchor = null, renaming = null, making = null, review = false;
  let saving = null, waitingFor = null, failure = null, done = null, stopping = false, playing = null, drag = null, queued = [];
  const sel = new Set(), closed = new Set();

  const prefs = { rate: 44100, mono: false, listen: true, speed: 90000, dark: true };
  function readPrefs() {
    try { return JSON.parse(localStorage.getItem('pool-p6') || '{}') || {}; } catch (e) { return {}; }
  }
  Object.assign(prefs, readPrefs());
  const remember = (o) => {
    Object.assign(prefs, o);
    if (demo && o.dark === undefined) return;

    const saved = demo ? { ...readPrefs(), dark: prefs.dark } : prefs;
    try { localStorage.setItem('pool-p6', JSON.stringify(saved)); } catch (e) {  }
  };

  const num = (x, d = 0) => x.toLocaleString('en', { maximumFractionDigits: d }), plural = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;
  const size = (pages) => pages < 256 ? `${num(pages * 4)} KB` : `${num(pages / 256, 1)} MB`;
  const secs = (x) => x < 10 ? `${x.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s` : x < 60 ? `${Math.round(x)} s` : `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, '0')}`;
  const span = (x) => x < 60 ? `${Math.max(1, Math.round(x))} s` : `${Math.floor(x / 60)} min${Math.round(x % 60) ? ` ${Math.round(x % 60)} s` : ''}`;
  const lasts = (x) => { const f = draft.shape(x); return f.len / 2 / f.rate; }, khz = (r) => `${{ 44100: '44.1', 22050: '22', 14700: '14.7', 11025: '11' }[r] || num(r / 1000, 1)} kHz`;
  const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`, fname = (f) => f.name.trim();

  const encoded = new Map(), decoded = new Map(), waves = new Map(); let held = 0; const LIMIT = 160e6;
  const encKey = (x) => `${x.id}/${x.rate}/${x.mono}/${x.cut || ''}`, isLong = (x) => draft.isNew(x.id) && !draft.fits(x);
  function keep(k, enc) { if (encoded.has(k)) return; encoded.set(k, enc); held += enc.raw.length; for (const [o, e] of encoded) { if (held <= LIMIT || o === k) break; encoded.delete(o); held -= e.raw.length; } }

  let freed = null, sweep = null;
  function release() {
    if (freed === draft.now) return; freed = draft.now; clearTimeout(sweep); sweep = setTimeout(() => {
      if (saving || reading) { freed = null; return; }
      for (const id of draft.release()) { const mine = (k) => k.startsWith(id + '/'); decoded.delete(id); for (const [k, e] of encoded) if (mine(k)) { encoded.delete(k); held -= e.raw.length; } for (const k of waves.keys()) if (mine(k)) waves.delete(k); }
    }, 5000);
  }

  const audioKey = (id) => { const { dev, src } = draft.items.get(id), e = dev || src.exact; return e ? Draft.contentKey(e) : id; };
  const lent = new Map();
  function lend(x, snd) {
    const key = devKey(x); let src = lent.get(key); if (!src) lent.set(key, src = { file: { name: x.name }, frames: Math.max(1, Math.round(snd.len / 2 * P6.RATE / snd.rate)), chs: snd.chs, peaks: peaksFor(x) || Sounds.peaksOf(Sounds.channels(snd)), exact: { chs: snd.chs, rate: snd.rate, len: snd.len, crc: draft.items.get(x.id).dev.crc, pcm: snd.pcm } });
    if (lent.size > 6) lent.delete(lent.keys().next().value); return src;
  }
  const lendable = async (x) => { const had = lent.get(devKey(x)), snd = !had && await Sounds.recall(devKey(x)); return had || (snd && lend(x, snd)) || null; };
  const editable = (x) => draft.isNew(x.id) || (audible(x) && !!(state && state.info.full));
  const floats = (e) => Sounds.channels(e).map((c) => { const o = new Float32Array(c.length); for (let i = 0; i < o.length; i += 1) o[i] = c[i] / 32768; return o; });

  const tracks = new Map(); function track(key, snd) { let t = tracks.get(key); if (!t) { const ch = floats(snd); tracks.set(key, t = { ch, scan: Editor.scan(ch) }); } return t; }
  async function original(id) {
    if (!draft.sample(id)) throw new Error('That sample is no longer in the list'); const at = audioKey(id); let ch = decoded.get(at), { src } = draft.items.get(id); if (!ch && !src) { src = await lendable(draft.sample(id)); if (!src) throw new Error('That sample is no longer in this browser. Play it again to fetch it'); }
    if (!ch && src.exact) ch = floats(src.exact).map((c) => { if (src.exact.rate === P6.RATE) return c; const o = new Float32Array(src.frames), k = src.exact.rate / P6.RATE; for (let i = 0; i < o.length; i += 1) o[i] = c[Math.min(c.length - 1, Math.floor(i * k))]; return o; });
    if (!ch) try { ch = await Files.open(src.file); } catch (e) { throw new Error(`Can’t read the file “${src.file.name}”. If you moved or deleted it, remove it from the list and add it again`); }
    decoded.delete(at); decoded.set(at, ch); let total = 0; for (const [k, c] of [...decoded].reverse()) { total += c.length * c[0].length; if (total > 40e6 && k !== at) decoded.delete(k); } return ch;
  }

  async function shaped(x) {
    const { src } = draft.items.get(x.id), e = src.exact; if (e) {
      let ch = floats(e); if (x.cut) { const a = Math.round(x.cut[0] * e.rate / P6.RATE), n = Math.max(1, Math.round((x.cut[1] - x.cut[0]) * e.rate / P6.RATE)), from = Math.max(0, Math.min(a, ch[0].length - n)); ch = ch.map((c) => c.slice(from, from + n)); } return Files.convert(ch, x.rate, x.mono, e.rate);
    }
    const ch = await original(x.id); return Files.convert(x.cut ? ch.map((c) => c.slice(...x.cut)) : ch, x.rate, x.mono);
  }

  const intact = (x) => { const { src } = draft.items.get(x.id), e = src && src.exact; return e && !x.cut && x.rate === e.rate && x.mono === (e.chs === 1) ? e : null; };
  async function encode(x) { if (intact(x)) return P6.fromPcm(intact(x)); const k = encKey(x); if (encoded.has(k)) return encoded.get(k); const enc = P6.encode(await shaped(x), x.rate); keep(k, enc); return enc; }
  const devKey = (x) => { const d = draft.items.get(x.id).dev; return d ? Draft.contentKey(d) : null; };
  const peaksFor = (x) => { const i = draft.items.get(x.id);
    if (i.dev) return Sounds.known.get(Draft.contentKey(i.dev)) || null; if (!x.cut) return i.src.peaks; const w = waves.get(`${x.id}/${x.cut}`); if (w) return w;
    return Sounds.piece(i.src.peaks, x.cut[0] / i.src.frames, (x.cut[1] - x.cut[0]) / i.src.frames); };
  const audible = (x) => !!peaksFor(x), full = () => !!(link && state && state.info.full), hear = () => !!(link && state && state.info.hear), canPlay = (x) => audible(x) || (hear() && !draft.isNew(x.id));

  const booted = Sounds.loadKnown();
  let fetching = null, copying = null, turn = 0;

  const calmly = (fn) => { let due = false; return () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; fn(); }); }; }, loadSoon = calmly(() => showLoad());
  function showLoad() { document.querySelectorAll('.loading').forEach((e) => e.classList.remove('loading')); if (fetching) document.querySelectorAll(`[data-sound="${fetching.id}"]`).forEach((e) => { e.classList.add('loading'); e.style.setProperty('--load', fetching.part); });
    if (gather) renderTop(); const t = $('stage').querySelector('[data-load]'); if (t) t.textContent = fetching && fetching.id === t.dataset.load ? `Fetching its audio from the P-6: ${Math.floor(fetching.part * 100)}%` : t.dataset.text; }

  async function sound(x, auto = false) {
    if (demo) return lent.get(devKey(x))?.exact || null;
    const key = devKey(x), { dev } = draft.items.get(x.id), had = await Sounds.recall(key); if (had) return had; if (!hear()) return null;
    if (saving || copying) throw new Error(saving ? 'Wait for the save to finish before playing it.' : 'Wait for the backup to finish before playing it.');
    if (fetching && fetching.key === key) { if (!auto) fetching.auto = false; return fetching.done; } if (fetching) fetching.stop = true;
    const me = fetching = { id: x.id, key, part: 0, stop: false, auto }, l = link;
    me.done = (async () => {
      const halt = () => me.stop || l !== link; let mine = false;
      try {
        while ((busy || looking) && !halt()) await sleep(20); if (halt()) throw Object.assign(new Error('Cancelled'), { cancelled: true }); busy = mine = true; const t = performance.now();
        const got = await l.sound(dev, (n, all) => { me.part = n / all; if (auto) began(); if (fetching === me) loadSoon(); }, halt, auto); if (got.pcm.length > 60000) remember({ down: Math.round(got.pcm.length / (performance.now() - t) * 1000) });
        await Sounds.remember(key, got); return got;
      } finally { if (mine) busy = false; if (fetching === me) fetching = null; showLoad(); }
    })(); me.done.catch(() => {}); showLoad(); return me.done;
  }
  const hush = () => { turn += 1; Sounds.stop(); if (fetching && !fetching.auto) fetching.stop = true; };

  let gather = null;
  let lack = null; const missing = () => { if (lack && lack.base === draft.base && lack.known === Sounds.known.size) return lack.list; const seen = new Set(), list = draft.base.samples.map((x) => ({ x, key: devKey(x), dev: draft.items.get(x.id).dev })).filter(({ key }) => !Sounds.known.has(key) && !seen.has(key) && seen.add(key)).sort((a, b) => a.dev.len * a.dev.chs - b.dev.len * b.dev.chs); lack = { base: draft.base, known: Sounds.known.size, list }; return list; };
  const weigh = (l) => l.reduce((n, { dev }) => n + dev.len * dev.chs, 0);
  function startGather() {
    const l = hear() ? missing() : []; if (gather) gather.stop = true; gather = l.length ? { all: weigh(l), count: l.length, wait: null, on: false, stop: false, told: false } : null; if (gather) runGather();
  }
  function began() {
    if (!gather) return; gather.wait = null; if (gather.told) return; gather.told = true; const t = gather.all / (prefs.down || 120000);
    if (t > 4) gather.note = toast(`Fetching the audio of ${plural(gather.count, 'sample')}: about ${span(t)}, this time only. The P-6 is silent meanwhile.`, { action: 'Not now', fn: stopGather });
  }
  function stopGather() { if (!gather) return; gather.stop = true; if (fetching && fetching.auto) fetching.stop = true; gather = null; render(); }
  async function runGather() {
    const me = gather, l = link; if (!me || me.on || saving || copying || tidying || mode === 'pads') return; me.on = true; let drawn = performance.now(), held = false, bad = 0; const mine = () => gather === me && !me.stop && l === link && !saving && !copying && !tidying && mode !== 'pads';
    try {
      while (mine()) {
        if (fetching) { await fetching.done.catch(() => {}); await sleep(0); continue; } const next = missing().filter(({ key }) => !(me.skip && me.skip.has(key)))[0]; if (!next) { if (gather === me) gather = null; break; }
        try { held = true; await sound(draft.sample(next.x.id, draft.base), true); me.wait = null; } catch (e) {
          if (e.cancelled || !mine()) continue; if (e.code === 2 || e.code === 3) { if (!me.wait) toast(e.code === 2 ? 'I’ll fetch the missing audio when you leave the PooL menu on the P-6.' : 'I’ll fetch the missing audio when you stop the P-6 sequencer.'); me.wait = e.code === 2 ? 'menu' : 'playing'; break; }
          console.error(e); (me.skip = me.skip || new Set()).add(next.key); if ((bad += 1) > 2) { if (gather === me) gather = null; break; }
        }
        if (performance.now() - drawn > 500) { drawn = performance.now(); render(); }
      }
    } finally {
      me.on = false; if (held && !me.wait && l === link && !saving && !copying && !fetching) { while (busy || looking) await sleep(20); if (l === link && !saving && !copying && !fetching) { busy = true; try { await l.end(true); } catch (e) {  } finally { busy = false; } } }
      render();
    }
  }
  const gathered = () => { if (!gather || mode === 'pads') return ''; if (gather.wait) return ''; const part = fetching && fetching.auto ? fetching.part * draft.items.get(fetching.id).dev.len * draft.items.get(fetching.id).dev.chs : 0; return `Fetching audio · ${Math.max(0, Math.min(99, Math.floor((1 - (weigh(missing()) - part) / gather.all) * 100)))}%`; };
  async function play(id, from = 0) {
    const x = draft.sample(id); if (!x || !canPlay(x)) return; const me = turn += 1, first = !audible(x); if (fetching && fetching.id !== id && (first || !fetching.auto)) fetching.stop = true; if (first) Sounds.stop();
    let snd = null; try { if (draft.isNew(id) && intact(x)) snd = intact(x); else if (draft.isNew(id)) { const float = await shaped(x); snd = { float, chs: float.length, rate: x.rate }; } else snd = await sound(x); } catch (e) { if (!e.cancelled) toast(e.message, { kind: 'bad' }); return; }
    if (first && snd) render(); if (!snd || me !== turn) return; Sounds.stop(); playing = id; mark();
    const show = (p) => { document.querySelectorAll(`[data-wave="${id}"]`).forEach((w) => w.style.setProperty('--p', p)); if (onStage === id) stage.head(p || null); };
    await Sounds.play(snd, from, show, () => { show(0); if (playing === id) { playing = null; mark(); } });
  }
  const toggle = (id) => { if (playing === id || (fetching && !fetching.auto && fetching.id === id)) hush(); else play(id); };
  function mark() {
    document.querySelectorAll('.playing').forEach((e) => { e.classList.remove('playing'); const b = e.querySelector('.play'); if (b) b.replaceChildren(icon('play')); });
    if (playing) document.querySelectorAll(`[data-sound="${playing}"]`).forEach((e) => { e.classList.add('playing'); const b = e.querySelector('.play'); if (b) b.replaceChildren(icon('stop')); });
  }

  const coarse = (x) => { const { dev } = draft.items.get(x.id); return !!dev && Sounds.old.has(Draft.contentKey(dev)); };
  function waveOf(x, listed = false) {
    const p = peaksFor(x), long = listed && p ? Math.max(0.12, Math.min(1, lasts(x) / 0.5)) : 1, e = s('svg', { viewBox: '0 0 320 40', preserveAspectRatio: 'none', class: 'wave' + (p ? '' : ' none'), style: long < 1 ? `width:${(long * 100).toFixed(1)}%` : null, 'aria-hidden': 'true', data: { wave: x.id } });
    if (!p) e.append(s('path', { d: 'M0 19.5H320V20.5H0Z' })); else { const d = Sounds.shape(p, 320, 40, listed ? Math.ceil(480 * long) : 64); e.append(s('path', { d }), s('path', { d, class: 'done' })); }
    return e;
  }

  let filter = 'all';
  const matches = (x) => (filter === 'all' || (filter === 'free' ? !usage.has(x.id) : usage.has(x.id))) && (!query || `${x.name} ${x.code}`.toLowerCase().includes(query)), locked = () => !!saving;
  const groups = () => draft.now.folders.filter(((inside) => (f) => !inside || inside.has(f.id))(view !== null && !query ? draft.subtree(view) : null)).map((f) => ({ f, items: draft.inFolder(f.id).filter(matches) }));
  const shown = () => groups().flatMap((g) => g.items);
  const usage = new Map();
  function readPads() { usage.clear(); draft.now.pads.forEach((p, i) => { if (p) usage.set(p.id, [...(usage.get(p.id) || []), i]); }); }
  const padsOf = (id) => (usage.get(id) || []).map(P6.padName), padsLeft = (id) => draft.padsOf(id, draft.base).filter((i) => !draft.now.pads[i]).map(P6.padName),
    within = (id) => [...draft.subtree(id)].flatMap((f) => draft.inFolder(f)), route = (id) => draft.path(id).map(fname).join(' / ');

  let effectsWas = null; const tuned = new Set(); function pending() { const d = draft.diff(); d.tuned = [...tuned].filter((i) => draft.base.pads[i]).sort((a, b) => a - b); d.effects = !!effectsWas; d.count += d.tuned.length + (d.effects ? 1 : 0); return d; }
  let changes = pending(), pressed = false, owed = false;

  let presses = 0; addEventListener('pointerdown', () => { pressed = true; presses += 1; }, true);
  for (const e of ['pointerup', 'pointercancel', 'dragend', 'blur']) addEventListener(e, (ev) => { if (e === 'blur' && ev.target !== window) return; pressed = false; if (owed) { owed = false; setTimeout(render, 0); } }, true);
  function render() {
    if (pressed) { owed = true; return; }
    if (view !== null && !draft.folder(view)) view = null;
    for (const id of [...sel]) if (!draft.sample(id)) { sel.delete(id); const to = draft.heir(id); if (to) sel.add(to); }
    if (cursor) cursor = draft.heir(cursor); if (anchor) anchor = draft.heir(anchor); if (onStage) onStage = draft.heir(onStage); if (playing && !draft.sample(playing)) Sounds.stop();
    if (offer && offer.at !== draft.now) { offer.note.close(); offer = null; }
    changes = pending(); if (!changes.count && !saving) review = false; readPads();
    renderTop(); renderFolders(); renderTitle(); renderList(); renderEditor(); renderPads(); renderIsland(); renderPadView(); mark(); showLoad(); release();
    document.title = changes.count ? `(${changes.count}) Expanded` : 'Expanded'; document.body.classList.toggle('saving', locked());
  }
  function renderTop() {
    const b = $('status'), [text, c] = demo ? ['Demo mode', 'demo'] : saving ? [waitingFor ? 'Waiting' : 'Saving', 'busy'] : tidying ? ['Tidying up', 'busy'] : link && gathered() ? [gathered(), 'busy'] : link ? ['P-6 connected', ''] : ['Disconnected', 'off'];
    b.className = 'status ' + c; b.title = demo ? 'Demo mode options' : text + ' · Connection options'; b.lastElementChild.textContent = text; b.setAttribute('aria-label', demo ? 'Demo mode · Exit' : text + ' · Connection options');
    $('undo').disabled = locked() || !draft.past.length; $('redo').disabled = locked() || !draft.future.length; $('add').disabled = $('add-dir').disabled = $('new-folder').disabled = locked(); $('listen').setAttribute('aria-pressed', String(prefs.listen)); $('q-clear').hidden = !query;
    $('listen').title = prefs.listen ? 'Play on select: on' : 'Play on select: off';
  }

  let folderSig = '', spaceSig = '';
  function renderFolders() {
    renderSpace(); const box = $('folders'); if (making && box.querySelector('.make input:focus')) return;
    const fresh = new Set([...changes.folders.added, ...changes.folders.renamed.map((x) => x.f), ...changes.folders.moved.map((x) => x.f)].map((f) => f.id)), y = box.scrollTop, out = [];
    const sig = JSON.stringify([view, !!query, making, draft.now.samples.length, draft.now.folders.map((f) => [f.id, f.name, f.parent, draft.inFolder(f.id).length, fresh.has(f.id), closed.has(f.id)])]); if (sig === folderSig && box.firstChild) return; folderSig = sig;
    const item = (f, label, n, depth) => {
      const kids = f && draft.children(f.id).length, shut = f && closed.has(f.id);
      return h('div', { class: 'folder' + (f ? '' : ' all') + (f && fresh.has(f.id) ? ' new' : '') + (!query && view === (f ? f.id : null) ? ' here' : ''), style: `--depth:${depth}`, data: f ? { folder: f.id } : {}, oncontextmenu: (e) => { e.preventDefault(); if (f && !locked()) folderMenu({ x: e.clientX, y: e.clientY }, f.id); } },
        kids ? h('button', { type: 'button', class: 'twist' + (shut ? ' shut' : ''), 'aria-label': shut ? `Expand ${label}` : `Collapse ${label}`, 'aria-expanded': String(!shut), onclick: () => { if (shut) closed.delete(f.id); else closed.add(f.id); renderFolders(); } }, icon('chevron')) : null,
        h('button', { type: 'button', class: 'go', 'aria-label': label + ', ' + plural(n, 'sample'), 'aria-current': String(!query && view === (f ? f.id : null)), onclick: () => open(f ? f.id : null) }, f ? h('b', { title: label }, led(f.name)) : h('b', {}, label), h('small', {}, num(n))));
    };
    const add = (parent, depth) => { for (const f of draft.children(parent)) { out.push(item(f, fname(f), within(f.id).length, depth)); if (!closed.has(f.id)) add(f.id, depth + 1); if (making && making.parent === f.id) out.push(maker(f.id)); } };
    out.push(item(null, 'All samples', draft.now.samples.length, 0)); add(null, 0);
    if (making && making.parent === null) out.push(maker(null)); box.replaceChildren(...out); box.scrollTop = y;
  }
  function renderSpace() {
    const free = state ? Sync.room(draft, state) : P6.PAGES, fresh2 = [...changes.added, ...changes.edited.map((c) => c.s)].reduce((n, x) => n + draft.shape(x).pages, 0), used = P6.PAGES - free - fresh2, over = free < 0, total = over ? P6.PAGES - free : P6.PAGES;
    const sig = [free, fresh2, demo].join(); if (sig === spaceSig) return; spaceSig = sig;
    const tip = over ? 'Not everything fits on the P-6' : `Room for ${span(free * P6.PAGE / 2 / P6.RATE)} more in mono at 44.1 kHz`; $('space').className = 'inf' + (over ? ' bad' : ''); $('space').title = tip; $('space').replaceChildren(h('b', {}, over ? size(-free) : size(free)), over ? 'too much' : 'free');
    $('memory').replaceChildren(h('p', { title: tip }, h('b', {}, size(Math.max(0, used + fresh2))), ` of ${size(P6.PAGES)}${demo ? ', simulated memory' : ''}`), h('div', { class: 'gauge' + (over ? ' over' : ''), role: 'img', 'aria-label': `${size(used)} used, ${size(fresh2)} to be saved` }, h('i', { style: `width:${used / total * 100}%` }), fresh2 ? h('i', { class: 'new', style: `width:${Math.max(1.5, fresh2 / total * 100)}%` }) : null));
  }
  function makeFolder(parent) { if (locked()) return; making = { parent }; if (parent) closed.delete(parent); renderFolders(); const i = $('folders').querySelector('.make input'); i.focus(); i.scrollIntoView({ block: 'nearest' }); }
  function maker(parent) {
    const box = h('div', { class: 'make' }), end = () => { making = null; renderFolders(); }, i = screen('', 'Name of the new folder, 4 characters', (v) => { making = null; attempt(() => { view = draft.addFolder(v, parent); query = $('q').value = ''; }); render(); });
    i.querySelector('input').addEventListener('blur', () => setTimeout(() => { if (making && !box.querySelector('input:focus')) end(); }, 0));
    box.append(i, h('p', {}, `${parent ? `Inside ${fname(draft.folder(parent))}. ` : ''}4 letters or digits, as shown on the P-6. Enter to create it.`)); return box;
  }
  const attempt = (fn) => { try { fn(); return true; } catch (e) { toast(e.message, { kind: 'bad' }); return false; } };
  function open(id) { filter = 'all'; view = id; query = $('q').value = ''; sel.clear(); cursor = anchor = null; render(); $('list').scrollTop = 0; }
  function folderMenu(at, id) {
    const n = within(id).length, some = draft.inFolder(id).length, parts = draft.subtree(id).size - 1;
    menu(at, [{ label: 'New subfolder', icon: 'folderPlus', fn: () => makeFolder(id) }, { label: 'Rename', icon: 'pencil', fn: () => { open(id); $('title').querySelector('input').focus(); } }, { label: 'Sort by name', icon: 'sort', off: some < 2, fn: () => { draft.sortFolder(id); render(); } },
      draft.folder(id).parent ? { label: 'Move out of ' + fname(draft.folder(draft.folder(id).parent)), icon: 'up', fn: () => { const p = draft.folder(draft.folder(id).parent), next = draft.children(p.parent).find((f, i, l) => l[i - 1] === p); attempt(() => draft.moveFolder(id, next ? next.id : null, p.parent)); render(); } } : null, null,
      { label: 'Delete folder', icon: 'trash', danger: true, off: draft.subtree(id).size === draft.now.folders.length, fn: () => { const f = draft.folder(id); if (attempt(() => draft.removeFolder(id))) { render(); const what = [parts ? plural(parts, 'subfolder') : '', n ? plural(n, 'sample') : ''].filter(Boolean); undoable(`Folder ${fname(f)} deleted${what.length ? ` with ${list(what)}` : ''}.`); } } }].filter((x, i, l) => x !== null || l[i - 1]));
  }
  let offer = null;
  const undoable = (text) => { if (offer) offer.note.close(); offer = { at: draft.now, note: toast(text, { action: 'Undo', fn: () => { offer = null; undo(); } }) }; };

  function renderTitle() {
    const box = $('title'); if (box.querySelector('.screen input:focus')) return;
    const l = shown(), pages = l.reduce((n, x) => n + draft.shape(x).pages, 0), text = h('p', {}, l.length ? `${plural(l.length, 'sample')}, ${size(pages)}` : '');
    if (query) { box.replaceChildren(h('h1', {}, l.length ? 'Results' : 'No results'), text); return; }
    if (view === null) { box.replaceChildren(h('h1', {}, 'All samples'), text); return; }
    const f = draft.folder(view), more = h('button', { type: 'button', class: 'ib', 'aria-label': 'Folder options', 'aria-haspopup': 'menu', onclick: (e) => folderMenu(e.currentTarget, f.id) }, icon('more'));
    const up = draft.path(f.id).slice(0, -1).map((p) => h('button', { type: 'button', class: 'crumb', onclick: () => open(p.id) }, fname(p), icon('right')));
    box.replaceChildren(...up, screen(f.name, 'Folder name on the P-6', (v) => { attempt(() => draft.renameFolder(f.id, v)); setTimeout(render, 0); }, { title: 'Rename' }), text, more);
  }

  const rows = new Map();
  function rowOf(x, tag) {
    const pads = padsOf(x.id).join(' '), t = secs(lasts(x)), can = canPlay(x), sig = [x.name, x.code, tag, pads, t, can, padsOpen(), renaming === x.id, audible(x), coarse(x), x.cut].join('|'), old = rows.get(x.id);
    if (old && old.sig === sig) return old.e;
    const name = renaming === x.id ? field(x.name, 16, 'Sample name', (v) => { renaming = null; if (v) draft.rename(x.id, v); setTimeout(() => { render(); if (document.activeElement === document.body) $('list').focus({ preventScroll: true }); }, 0); }) : h('span', { title: x.name }, x.name);
    const first = usage.has(x.id) ? usage.get(x.id)[0] : null, tell = tag === 'Long' ? 'Too long for the P-6' : tag === 'New' ? 'New: not saved to the P-6 yet' : tag === 'Edited' ? 'Edited: not saved to the P-6 yet' : '';
    const e = h('div', { class: 'row', role: 'row', id: 'r-' + x.id, data: { id: x.id, folder: x.folder, sound: x.id, bank: first === null ? 'x' : Math.floor(first / 6) } },
      h('button', { type: 'button', class: 'play', tabindex: -1, 'aria-label': `Play ${x.name}`, disabled: !can, onclick: (ev) => { ev.stopPropagation(); toggle(x.id); } }, icon('play')),
      h('div', { class: 'name', role: 'gridcell' }, name, tell ? h('i', { class: 'mk' + (tag === 'Long' ? ' long' : ''), title: tell }) : null), waveOf(x, true), h('span', { class: 'chip', role: 'gridcell', 'aria-label': `On the P-6: ${x.code.trim()}`, title: 'This is how the P-6 shows it. Double-click to change it' }, led(x.code)),
      h('span', { class: 'dur' + (tag === 'Long' ? ' bad' : ''), title: tell || null }, t), h('span', { class: 'tag' + (pads ? '' : ' no'), title: pads ? 'Used on ' + pads : 'Not on any pad' }, pads ? pads.split(' ')[0] + (pads.includes(' ') ? '+' : '') : ''),
      btn('', () => { const i = picking ? activePad : nextFree(); if (i === undefined) return padMenu(null, [x.id]); putOn([x.id], i); }, 'ib quick', 'plus', { disabled: !padsOpen(), 'aria-label': 'Assign ' + x.name + ' to the next free pad', title: 'Assign to the next free pad' }),
      h('button', { type: 'button', class: 'ib row-more', 'aria-haspopup': 'menu', 'aria-label': 'Options for ' + x.name, onclick: (event) => { if (!locked()) sampleMenu(x.id, event.currentTarget); } }, icon('more')));
    rows.set(x.id, { e, sig }); if (renaming === x.id) setTimeout(() => { const i = e.querySelector('input'); if (i) { i.focus(); i.select(); } }, 0);
    return e;
  }
  function renderList() {
    const news = new Set(changes.added.map((x) => x.id)), edited = new Set([...changes.renamed, ...changes.moved, ...changes.edited].map((x) => x.s.id));
    const box = $('list'), g = groups(), out = [], every = g.flatMap((group) => group.items), split = g.length > 1 || !!query;
    $('filters').replaceChildren(...[['all','All'], ['free','No pad'], ['used','On a pad']].map(([key,title]) =>
      btn(title, () => { filter = key; search($('q').value); }, '', null, { 'aria-pressed': String(filter === key) })));
    for (const { f, items } of g) {
      if ((query || filter !== 'all') && !items.length) continue;
      if (split && !items.length && (f.id === view || draft.children(f.id).length)) continue;
      if (split) out.push(h('div', { class: 'group', data: { folder: f.id, head: '1' } }, ...draft.path(f.id).slice(0, -1).map((p) => h('span', {}, fname(p) + ' /')), h('button', { type: 'button', title: 'Open ' + fname(f), onclick: () => open(f.id) }, icon('folder'), fname(f)), h('small', {}, num(items.length))));
      for (const x of items) { const e = rowOf(x, isLong(x) ? 'Long' : news.has(x.id) ? 'New' : edited.has(x.id) ? 'Edited' : ''); e.dataset.folder = x.folder; out.push(e); }
      if (!items.length && split && draft.now.samples.length) out.push(h('div', { class: 'empty small', data: { folder: f.id, head: '1' } }, 'Empty folder'));
    }
    if (filter !== 'all' && !every.length) out.push(h('div', { class: 'empty' }, 'No matches', btn('Clear filters', () => { filter = 'all'; clearSearch(); })));
    else if (query && !every.length) out.push(h('div', { class: 'empty' }, h('strong', {}, `Nothing is called “${$('q').value.trim()}”`), h('p', {}, 'Searches both the long name and the 4-character name.')));
    else if (!query && !every.length && (view === null ? !draft.now.samples.length : g.length === 1)) out.splice(0, out.length, h('div', { class: 'empty', data: view ? { folder: view, head: '1' } : {} }, h('strong', {}, 'Drop your samples here'), h('p', {}, demo ? 'Try it with files or folders from your computer. Changes are lost when you leave the demo.' : 'You can drop folders with their subfolders. Review the changes before saving them to the P-6.'), h('button', { type: 'button', class: 'btn', onclick: () => chooseFiles($('add')) }, 'Choose files')));
    for (const [id] of rows) if (!draft.sample(id)) rows.delete(id);
    out.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); while (box.children.length > out.length) box.lastChild.remove();
    paintSelection();
  }
  function paintSelection() {
    for (const e of $('list').querySelectorAll('.row')) { e.setAttribute('aria-selected', String(sel.has(e.dataset.id))); e.classList.toggle('cursor', e.dataset.id === cursor); }
    if (cursor && $('r-' + cursor)) $('list').setAttribute('aria-activedescendant', 'r-' + cursor); else $('list').removeAttribute('aria-activedescendant');
  }
  function select(id, how = 'one', sound = false) {
    if (how === 'toggle') { if (sel.has(id)) sel.delete(id); else sel.add(id); anchor = id; }
    else if (how === 'range') { const l = shown().map((x) => x.id), a = Math.max(0, l.indexOf(anchor)), b = l.indexOf(id); sel.clear(); for (const x of l.slice(Math.min(a, b), Math.max(a, b) + 1)) sel.add(x); } else { sel.clear(); sel.add(id); anchor = id; }
    cursor = id; setMode('samples'); paintSelection(); renderEditor(); highlightPads(); mark(); reveal(id); if (sound && prefs.listen && how === 'one') { if (canPlay(draft.sample(id))) play(id); else hush(); }
  }
  const reveal = (id) => { const e = document.getElementById('r-' + id); if (e) e.scrollIntoView({ block: 'nearest' }); };
  function go(id) { filter = 'all'; const x = draft.sample(id); if (!x) return; if (query || (view !== null && !draft.subtree(view).has(x.folder))) { query = $('q').value = ''; view = x.folder; } sel.clear(); sel.add(id); draft.path(x.folder).slice(0, -1).forEach((f) => closed.delete(f.id)); cursor = anchor = id; render(); const e = document.getElementById('r-' + id); if (e) e.scrollIntoView({ block: 'center' }); }

  let infoSig = '', stageSig = '', onStage = null;
  const stage = Editor({ cut: (c) => { if (onStage) trim(onStage, c); }, play: (p) => { if (onStage) play(onStage, p); }, moved: () => readTimes() });
  const chosen = () => [...sel].map((id) => draft.sample(id)).filter(Boolean);
  function renderEditor() {
    const l = chosen(), one = l.length === 1 ? l[0] : null;
    $('editor').classList.toggle('idle', !l.length); const at = one && usage.get(one.id); $('editor').dataset.bank = at ? Math.floor(at[0] / 6) : 'x';
    renderInfo(l, one); renderStage(l, one);
  }
  function renderInfo(l, one) {
    const box = $('info'), was = one && draft.original(one), twin = one && draft.twin(one), sig = JSON.stringify([l, !!was, !!twin, l.map((x) => [padsOf(x.id), draft.isNew(x.id), editable(x)]), locked(), full(), prefs.rate, prefs.mono, l.map((x) => route(x.folder))]); if (sig === infoSig || box.querySelector('input:focus')) return; infoSig = sig;
    if (!l.length) { box.replaceChildren(); $('facts').replaceChildren(); $('quality').replaceChildren(); return; }
    const ids = l.map((x) => x.id), news = l.filter(editable), pages = l.reduce((n, x) => n + draft.shape(x).pages, 0), pads = one ? padsOf(one.id) : [];
    const facts = one ? (({ chs, rate }) => news.length ? `${secs(lasts(one))}, ${size(pages)}` : `${secs(lasts(one))}, ${chs === 2 ? 'stereo' : 'mono'} at ${khz(rate)}, ${size(pages)}`)(draft.shape(one)) : `${secs(l.reduce((n, x) => n + lasts(x), 0))} in total, ${size(pages)}`;
    box.replaceChildren(...(one ? [field(one.name, 16, 'Sample name', (v) => { if (v) draft.rename(one.id, v); setTimeout(render, 0); }, { title: 'Rename' }), screen(one.code, '4-character name on the P-6', (v) => { draft.setCode(one.id, v); setTimeout(render, 0); }, { title: 'This is how the P-6 shows it. Click to change it' })] : [h('h2', { class: 'count' }, plural(l.length, 'sample'))]));
    $('facts').replaceChildren(h('p', { class: 'note' }, facts + (pads.length ? `. Used on ${list(pads)}` : one ? '. Not on any pad' : '')),
      h('button', { type: 'button', class: 'bb nb', 'aria-haspopup': 'menu', title: one ? `In ${route(one.folder)}. Click to move it` : null, onclick: (e) => moveMenu(e.currentTarget, ids) }, icon('folder'), h('span', {}, one ? fname(draft.folder(one.folder)) : 'Move to…')), full() ? h('button', { type: 'button', class: 'bb nb r', 'aria-label': 'Put on a pad', title: 'Put on a pad', 'aria-haspopup': 'menu', onclick: (e) => padMenu(e.currentTarget, ids) }, icon('grid')) : '', h('button', { type: 'button', class: 'bb nb r', 'aria-label': 'Delete', title: 'Delete · Del', onclick: () => remove(ids) }, icon('trash')));
    if (news.length !== l.length) { $('quality').replaceChildren(); return; }
    const { rate, mono, wide } = common(news), set = async (q) => { const to = await change(l, (o) => draft.setQuality(ids, q, o)); if (to && one && prefs.listen) play(to.get(one.id) || one.id); }, fits = (r) => news.some((x) => draft.offers(x, r));
    $('quality').replaceChildren(h('div', { class: 'pair' }, segments('Quality in kHz', Draft.RATES.map((r) => ({ value: r, label: khz(r).replace(' kHz', ''), off: !fits(r), title: fits(r) ? `Quality: ${khz(r)}` : news.some((x) => draft.fits(x, r)) ? 'Its quality is already lower' : `At ${khz(r)} the P-6 takes up to ${secs(P6.MAX_BYTES / 2 / r)}: trim it or lower the quality` })), rate, (v) => set({ rate: v })), h('span', { class: 'unit' }, 'kHz')),
      wide.length ? segments('Channels', [{ value: false, label: 'Stereo' }, { value: true, label: 'Mono' }], mono, (v) => set({ mono: v })) : '',
      was || twin ? h('div', { class: 'pair wide' }, h('span', { class: 'unit' }, 'When saving'), segments('When saving', [{ value: true, label: 'Replace', title: 'Saving replaces the original, on its pads too' }, { value: false, label: 'New copy', title: 'Saving adds another sample and leaves the original untouched' }], !!was, (v) => { if (locked()) return; if (v) draft.attach(one.id); else draft.detach(one.id); render(); reveal(one.id); })) : '');
  }

  function common(news) {
    const wide = news.filter((x) => draft.chs(x.id) === 2); return { wide, rate: news.every((x) => x.rate === news[0].rate) ? news[0].rate : null, mono: wide.length && wide.every((x) => x.mono === wide[0].mono) ? wide[0].mono : null };
  }
  function always(news) {
    if (!news.length || news.some((x) => !draft.isNew(x.id) || draft.items.get(x.id).src.exact)) return null; const { rate, mono } = common(news); if (!((rate && rate !== prefs.rate) || (mono !== null && mono !== prefs.mono))) return null;
    return h('button', { type: 'button', class: 'link', onclick: () => { remember({ rate: rate || prefs.rate, mono: mono === null ? prefs.mono : mono }); renderEditor(); toast(`New samples will come in at ${khz(prefs.rate)}${prefs.mono ? ' in mono' : ''}.`); } }, 'Always use this quality');
  }
  const exact = (f) => (f / P6.RATE).toLocaleString('en', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' s';
  function readTimes() { const box = $('stage').querySelector('.times'); if (!box) return; const [a, b] = stage.cut; box.replaceChildren(...[['Start', a], ['End', b], ['Length', b - a]].map(([t, f]) => h('span', {}, t + ' ', h('b', {}, exact(f))))); const z = $('stage').querySelector('[data-all]'); if (z) z.disabled = stage.whole; }
  function renderStage(l, one) {
    const box = $('stage'), ok = one && audible(one), fresh = one && editable(one), was = one && draft.original(one), sig = JSON.stringify([l.map((x) => [x.id, x.cut, draft.isNew(x.id), editable(x), x.rate, x.mono]), !!was, prefs.rate, prefs.mono, ok, full(), locked(), !l.length && draft.now.samples.length > 0]); if (sig === stageSig) return; stageSig = sig;
    const lone = (...kids) => { onStage = null; stage.clear(); box.className = 'slim'; box.replaceChildren(...kids.filter(Boolean)); }, news = l.filter(editable);
    if (!l.length) {
      lone(h('div', { class: 'empty' }, h('strong', {}, 'Pick a sample'), h('p', {}, 'Its waveform shows up here so you can trim it. + sends it to the next free pad.')));
      return;
    }
    if (!one) { lone(news.length ? h('button', { type: 'button', class: 'bb nb', disabled: locked(), onclick: () => silence(news) }, icon('trim'), `Remove silence from ${plural(news.length, 'sample')}`) : null, news.length === l.length ? always(news) : null); return; }
    if (!ok && canPlay(one)) { const f = draft.shape(one), wait = f.len * f.chs / (prefs.down || 150000); const text = `To see its waveform it has to be fetched from the P-6${wait > 2 ? `: about ${span(wait)}` : ''}. First time only.`; lone(h('button', { type: 'button', class: 'bb nb', onclick: () => play(one.id) }, icon('play'), 'Play'), h('p', { data: { load: one.id, text } }, text)); showLoad(); return; }
    if (!ok) { lone(h('p', {}, state && !state.info.hear && link ? 'With the Expanded firmware you can play it from here. Meanwhile you can drop the original file, without uploading it again.' : link ? 'The P-6 doesn’t send its audio to the computer. Drop the original file here to see it and play it without uploading it again.' : 'Connect the P-6 to play it.')); return; }
    box.className = '';
    const tool = (i, label, fn, off, data) => h('button', { type: 'button', class: 'bb nb r', 'aria-label': label, title: label, disabled: off, onclick: fn, data }, icon(i));
    const head = h('div', { class: 'stage-bar', data: { sound: one.id } }, h('button', { type: 'button', class: 'bb k1 r play', 'aria-label': 'Play', title: 'Play · Space', onclick: () => toggle(one.id) }, icon('play')), h('p', { class: 'times' }), h('span', { class: 'gap' }), tool('minus', 'Zoom out', () => stage.zoom(2)), tool('plus', 'Zoom in', () => stage.zoom(0.5)), tool('whole', 'Show the whole waveform', () => stage.all(), true, { all: '1' }), h('i', { class: 'br' }),
      fresh ? h('button', { type: 'button', class: 'bb nb', disabled: locked(), onclick: () => silence([one]) }, icon('trim'), 'Remove silence') : h('button', { type: 'button', class: 'bb nb', disabled: locked(), onclick: () => again(one) }, icon('copy'), 'Trim a copy'), fresh && one.cut && !was ? h('button', { type: 'button', class: 'bb nb', disabled: locked(), onclick: () => trim(one.id, null) }, 'Whole') : null, was ? h('button', { type: 'button', class: 'bb nb', disabled: locked(), title: 'Undo the trim and quality changes', onclick: () => { follow(draft.revert(one.id)); render(); } }, 'Back to the original') : null,
      fresh ? always([one]) : null);
    if (onStage === one.id && box.contains(stage.box)) box.querySelector('.stage-bar').replaceWith(head); else { stage.clear(); onStage = one.id; box.replaceChildren(stage.box, head); }
    mark(); const id = one.id;
    (async () => {
      const ch = await original(id); if (fresh && draft.sample(id) && !draft.isNew(id)) await lendable(draft.sample(id));
      const x = draft.sample(id); if (onStage !== id || !x) return; stage.show({ id: audioKey(id), ch, cut: x.cut, open: fresh && !locked() }); readTimes();
    })().catch((e) => { if (onStage === id) lone(h('p', {}, e.message + '.')); });
  }

  const sketch = (id, c, ch) => { if (c) waves.set(`${id}/${c}`, Sounds.peaksOf(ch.map((k) => k.subarray(...c)))); };

  function follow(to) { for (const [a, b] of to) { if (sel.delete(a)) sel.add(b); if (cursor === a) cursor = b; if (anchor === a) anchor = b; if (onStage === a) onStage = b; if (playing === a) Sounds.stop(); } return to; }

  function change(l, fn) {
    const old = l.filter((x) => !draft.isNew(x.id)), go = (some) => { if (locked()) return null; const to = follow(fn(old.map((x, i) => [x.id, some[i]]).filter(([id, src]) => src && draft.sample(id)))); render(); return to; }, now = old.map((x) => lent.get(devKey(x)));
    return now.every(Boolean) ? go(now) : Promise.all(old.map(lendable)).then(go);
  }
  function trim(id, c) { const x = draft.sample(id); if (locked() || !x || !editable(x)) return; const ch = decoded.get(audioKey(id)); change([x], (o) => { const to = draft.setCut([[id, c]], o), y = draft.sample(to.get(id) || id); if (ch && y.cut) sketch(y.id, y.cut, ch); return to; }); }
  async function silence(l) {
    const note = l.length > 5 ? toast('Looking for silence…', { keep: true }) : null, cuts = []; let less = 0;
    try { for (const x of l) { if (!draft.sample(x.id)) continue; const ch = await original(x.id), was = x.cut || [0, ch[0].length], [a, b] = Editor.sound(ch.map((c) => c.subarray(...was))), c = [was[0] + a, was[0] + b]; if (c[1] - c[0] >= was[1] - was[0]) continue; less += was[1] - was[0] - (c[1] - c[0]); cuts.push([x.id, c, ch]); } } catch (e) { toast(e.message + '.', { kind: 'bad' }); } finally { if (note) note.close(); }
    if (!cuts.length || locked()) { toast(l.length === 1 ? 'No silence to remove.' : 'None of them has silence to remove.'); return; }
    await change(cuts.map(([id]) => draft.sample(id)).filter(Boolean), (o) => { const to = draft.setCut(cuts, o); for (const [id, c, ch] of cuts) { const y = draft.sample(to.get(id) || id); if (y && y.cut) sketch(y.id, y.cut, ch); } return to; }); undoable(l.length === 1 ? `Removed ${exact(less)} of silence.` : `Removed silence from ${plural(cuts.length, 'sample')}: ${exact(less)} less.`);
  }

  async function again(x) {
    const snd = await Sounds.recall(devKey(x)); if (!snd) return; await addFiles([{ file: Sounds.toFile(snd, x.name), path: [] }], { folder: x.folder, again: true });
    toast('Here is a new copy. Once it’s saved you can delete the original.');
  }
  function moveMenu(at, ids) {
    const from = new Set(ids.map((id) => draft.sample(id).folder)), only = from.size === 1 ? [...from][0] : null;
    menu(at, ['Move to folder', ...draft.now.folders.map((f) => ({ label: fname(f), depth: draft.path(f.id).length - 1, icon: f.id === only ? 'check' : 'folder', off: f.id === only, fn: () => { draft.move(ids, f.id); render(); undoable(`${ids.length === 1 ? 'Moved' : `${num(ids.length)} moved`} to ${fname(f)}.`); } }))]);
  }
  function remove(ids) {
    if (!ids.length || locked()) return; const l = shown().map((x) => x.id), at = l.indexOf(ids.find((id) => l.includes(id))), name = draft.sample(ids[0]).name; if (ids.includes(playing)) Sounds.stop();
    draft.remove(ids); sel.clear(); const next = shown()[Math.min(at, shown().length - 1)]; if (next && at >= 0) { cursor = anchor = next.id; sel.add(next.id); } render(); if (cursor) reveal(cursor);
    undoable(ids.length === 1 ? `“${name}” deleted.` : `${num(ids.length)} samples deleted.`);
  }
  function rename(id) { if (locked()) return; renaming = id; render(); reveal(id); }

  const step = (list, how) => { if (locked()) return; const e = list().at(-1); if (!e) return; draft[how](); if (e.live) Promise.resolve(e.live[how]()).catch(padFail); render(); }, undo = () => step(() => draft.past, 'undo'), redo = () => step(() => draft.future, 'redo');

  const padText = (p, snap) => (!p ? 'empty' : p.id === Draft.OUT ? 'audio that isn’t in the list' : draft.sample(p.id, snap).name), padsOpen = () => !!(state && state.info.full) && !locked();

  let activePad = 0, picking = false, placing = false;
  const bankName = (n) => 'ABCDEFGH'[n];
  const btn = (label, fn, cls = 'btn', glyph, props = {}) => h('button', { type: 'button', class: cls, onclick: fn, ...props }, glyph ? icon(glyph) : null, label);
  const selectedIds = () => draft.listed().filter((x) => sel.has(x.id)).map((x) => x.id);
  const available = (start) => draft.now.pads.flatMap((p, i) => !p && i >= start ? [i] : []);
  const nextFree = () => available(activePad)[0] ?? available(0)[0];
  const padName = (i) => P6.padName(i);

  function pickSample() { if (!padsOpen()) return; const back = page; setPage('samples'); clearSelection(); picking = back; renderAssignment(); $('q').focus(); $('q').select(); }
  function stopPicking() { const back = picking; picking = placing = false; if (back && back !== 'samples') setPage(back); else renderAssignment(); }
  function focusPad(i) { picking = false; activePad = i; }
  function chooseBank(n) { const i = n * 6; if (page === 'mixer') { openPad(i); mixer.center(i + 2.5); } else if (mode === 'pads') setPage('pad', i); else { focusPad(i); renderPads(); } }

  function inspect(i, playNow = false) {
    picking = placing = false; const x = padOf(i);
    if (page === 'samples' || !editsPads()) { if (i !== 48) focusPad(i); if (x) { go(x.id); if (playNow && prefs.listen && canPlay(x)) play(x.id); } renderPads(); return; }
    setPage(page === 'mixer' ? 'mixer' : i === 48 ? 'gran' : 'pad', i); if (page === 'mixer') mixer.center(i);
    if (playNow && prefs.listen && !locked() && (demo || (link && (i === 48 ? padApp.source(48).state === 'ok' : Draft.same(draft.now.pads[i], draft.base.pads[i]))))) { live.play(true, null, i); setTimeout(() => live.play(false, null, i), 300); }
  }
  function highlightPads() { for (const { e } of tiles.values()) e.classList.toggle('linked', !!e.dataset.sound && sel.has(e.dataset.sound)); renderAssignment(); }

  const tiles = new Map();
  function buildPads() {
    const acts = (i) => ({ data: { pad: i, n: i % 6 + 1 }, onclick: (ev) => { if (!ev.detail || page === 'mixer') tapPad(i); }, onpointerdown: (ev) => { if (ev.button !== 0 || page === 'mixer') return;
      const q = draft.now.pads[i], hold = q && mode === 'pads' && !locked() && (demo || (link && Draft.same(q, draft.base.pads[i])));
      if (hold && prefs.listen) { live.play(true, null, i); const release = () => { live.play(false, null, i); for (const type of ['pointerup', 'pointercancel', 'blur']) removeEventListener(type, release); }; for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, release); }
      if (hold) inspect(i); press(ev, 'pad', i, () => tapPad(i, !(hold && prefs.listen))); } });
    $('rib').replaceChildren(...Array.from({ length: 8 }, (_, b) => h('div', { class: 'bk', 'data-bank': b }, h('button', { type: 'button', class: 'h', 'aria-label': 'Bank ' + bankName(b), onclick: () => chooseBank(b) }, bankName(b)), Array.from({ length: 6 }, (_, k) => { const i = b * 6 + k, run = h('i', { class: 'run' }, h('i')), e = h('button', { type: 'button', class: 'p', ...acts(i) }, run); tiles.set(i, { e, run, on: false, sig: '' }); return e; }))));
  }
  function renderPads() {
    if (!state) return; if (!tiles.size) buildPads(); const here = mode === 'pads' && live.pad === 48 ? null : activePad;
    draft.now.pads.forEach((p, i) => {
      const t = tiles.get(i), x = padOf(i), changed = !Draft.same(p, draft.base.pads[i]) || tuned.has(i), mark = (k, v) => t.e.classList.toggle(k, v), sig = JSON.stringify([p && p.id, x && x.name, x && devKey(x), x && x.cut, !!x && audible(x), !!x && coarse(x)]);
      if (t.sig !== sig) { t.sig = sig; t.e.dataset.sound = x ? x.id : ''; t.e.replaceChildren(...(x ? [waveOf(x)] : []), t.run); mark('void', !p); }
      const text = `${padName(i)}: ${p ? padText(p) : 'empty'}${changed ? '. Not saved yet' : ''}`; if (t.e.title !== text) { t.e.title = text; t.e.setAttribute('aria-label', text); }
      mark('new', changed); mark('linked', !!(x && sel.has(x.id))); if (t.cur !== (i === here)) { t.cur = i === here; mark('cur', t.cur); t.e.setAttribute('aria-pressed', String(t.cur)); }
    });
    [...$('rib').querySelectorAll('.bk')].forEach((e, b) => e.classList.toggle('on', here !== null && Math.floor(here / 6) === b)); renderAssignment(); renderMixer();
  }
  function tapPad(i, playNow = true) {
    if (padsOpen() && page === 'samples' && sel.size && (placing || !draft.now.pads[i])) { placing = false; return putOn(selectedIds(), i); }
    if (!draft.now.pads[i] && padsOpen() && page !== 'mixer') { focusPad(i); renderPads(); return pickSample(); }
    inspect(i, playNow);
  }
  function clearSelection() {
    picking = placing = false;
    cursor = anchor = null; sel.clear(); paintSelection(); renderEditor(); highlightPads();
  }
  let quicks = false;
  function renderAssignment() {
    const x = padOf(activePad), ids = selectedIds(), n = ids.length, target = padName(activePad);
    const free = nextFree(), can = padsOpen(), here = draft.now.pads[activePad];
    const label = n === 1 ? draft.sample(ids[0]).name : plural(n, 'sample'), matching = n === 1 && x && x.id === ids[0], actions = [], pill = (t, fn, o) => btn(t, fn, 'pill', null, o);
    if (placing) actions.push(pill('Cancel', stopPicking));
    else if (can && n && !matching) { actions.push(pill((n > 1 ? 'Assign from ' : here ? 'Replace ' : 'Assign to ') + target, () => putOn(ids, activePad))); if (free !== undefined && (n > 1 || here)) actions.push(pill(n > 1 ? 'Free pads only' : 'Assign to ' + padName(free), () => putOn(ids, free, true), { title: 'Skip pads already in use' })); }
    else if (can) actions.push(pill(here ? 'Change ' + target : 'Pick for ' + target, pickSample));
    if (here && can && !placing) actions.push(btn('', (e) => padOptions(activePad, e.currentTarget), 'rb', 'more', { 'aria-label': 'Options for ' + target, title: 'Options for ' + target }));
    $('assignment').replaceChildren(h('p', {}, placing ? `Click the pad above for ${n === 1 ? `“${label}”` : label}` : !can ? 'All 48 pads' : n && !matching ? 'Drag it onto a pad above' : 'Drag a sample onto a pad above'), h('div', { class: 'assign-buttons' }, actions));
    $('rib').classList.toggle('placing', placing); $('samples').classList.toggle('picking', !!picking); $('pick-target').hidden = !picking;
    if (picking) $('pick-target').replaceChildren(h('b', {}, 'Pick a sample for ' + target), btn('Cancel', stopPicking, 'pill'));
    if (picking || quicks) for (const q of $('list').querySelectorAll('.quick')) {
      q.title = picking ? 'Assign to ' + target : 'Assign to the next free pad';
      q.setAttribute('aria-label', q.title + ' · ' + q.closest('.row').querySelector('.name').textContent);
    }
    quicks = picking;
    $('selection').replaceChildren(n ? btn(plural(n, 'selected', 'selected'), clearSelection, 'pill', 'close') : h('span'),
      n && can ? btn('Put on pads…', () => padMenu(null, ids), 'pill', 'grid') : btn('Select all', selectAll, 'pill', null, { disabled: !shown().length }));
    renderMode();
  }
  function selectAll() {
    picking = placing = false;
    const list = shown();
    sel.clear(); list.forEach((x) => sel.add(x.id));
    cursor = anchor = list[0]?.id || null;
    setMode('samples'); paintSelection(); renderEditor(); highlightPads();
  }
  function padMenu(at, ids) {
    if (!padsOpen() || !ids.length) return;
    sel.clear(); ids.forEach((id) => sel.add(id));
    cursor = anchor = ids[0]; setPage('samples'); placing = true; paintSelection(); renderEditor(); renderPads();
    toast('Click the target pad above. If it’s in use, I’ll ask first.');
  }
  async function putOn(ids, i, skip = false) {
    if (!padsOpen() || !ids.length || i === undefined) return;
    const slots = skip ? available(i).concat(available(0).filter((k) => k < i)) : Array.from({ length: 48 - i }, (_, j) => i + j);
    const dest = slots.slice(0, ids.length), count = dest.length, back = picking;
    if (!count) return toast('No free pads left.');
    const busyPads = dest.filter((k,j) => draft.now.pads[k] && draft.now.pads[k].id !== ids[j]);
    const before = draft.now;
    if (busyPads.length || count < ids.length) {
      const lines = [];
      if (busyPads.length) lines.push('This replaces what’s on ' + busyPads.map(padName).join(', ') + '. The samples stay in the library.');
      if (count < ids.length) lines.push('Only ' + count + ' of ' + ids.length + ' samples fit. The rest stay unassigned.');
      if (!await UI.confirm({ title: 'Assign ' + plural(count,'sample') + '?', text: lines, yes: 'Assign' })) return;
      if (before !== draft.now || !padsOpen()) return toast('The library has changed. Check the pads.');
    }
    if (skip) draft.edit('fill free pads', (m) => { dest.forEach((k,j) => { m.pads[k] = { id: ids[j], set: null }; }); });
    else draft.assign(ids, i);
    focusPad(i); placing = false; sel.clear(); cursor = anchor = null;
    if (back && back !== 'samples') setPage(back === 'mixer' ? 'mixer' : 'pad', i); else { setPage('samples'); go(ids[0]); }
    render();
    if (before !== draft.now) undoable(count === 1 ? draft.sample(ids[0]).name + ' → ' + padName(i) : plural(count, 'sample') + ' assigned.');
  }
  function padOptions(i, at) {
    const p = draft.now.pads[i], o = draft.base.pads[i], x = p && p.id !== Draft.OUT && draft.sample(p.id), l = chosen().filter((q) => l1(q, i)), back = !Draft.same(p, o) && (!o || o.id === Draft.OUT || draft.sample(o.id));
    menu(at, [`Pad ${P6.padName(i)}`, mode !== 'pads' && editsPads() ? { label: 'Pad settings', icon: 'tune', fn: () => setPage('pad', i) } : null, mode !== 'pads' && x ? { label: 'Play', icon: 'play', off: !canPlay(x), fn: () => play(x.id) } : null, mode !== 'pads' && l.length ? { label: l.length === 1 ? `Put “${l[0].name}” here` : `Put ${plural(l.length, 'sample')} from here on`, icon: 'grid', fn: () => putOn(l.map((q) => q.id), i) } : null,
      mode === 'pads' && x && !changes.pads.some((c) => c.i === i) ? { label: 'Copy to another pad…', icon: 'copy', fn: () => copyMenu(at, i) } : null, mode === 'pads' && !demo && tuned.has(i) ? { label: 'Revert to saved', icon: 'restore', fn: () => padBack(i) } : null, mode === 'pads' && x ? { label: 'Show the sample', icon: 'listen', fn: () => { setPage('samples'); go(x.id); } } : null,
      back ? { label: 'Leave it as it is on the P-6', icon: 'undo', fn: () => { draft.edit(`change pad ${P6.padName(i)}`, (m) => { m.pads[i] = o && { ...o }; }); render(); } } : null, p ? { label: 'Clear pad', icon: 'trash', hint: 'Del', danger: true, fn: () => emptyPad(i) } : null].filter(Boolean));
  }
  const l1 = (q, i) => chosen().length > 1 || !draft.now.pads[i] || draft.now.pads[i].id !== q.id;
  function emptyPad(i) { if (!padsOpen() || !draft.now.pads[i]) return; draft.clearPads([i]); render(); undoable(`Pad ${P6.padName(i)} cleared.`); }
  function movePad(from, to, copy) {
    const before = draft.now;
    const moved = demo && localPads.snapshot(from);
    const swapped = demo && !copy && padOf(to) && localPads.snapshot(to);
    draft.movePad(from, to, copy);
    if (demo && draft.now !== before) {
      localPads.place(to, moved);
      if (swapped) localPads.place(from, swapped);
      if (live.pad === from || live.pad === to) previewKey = '';
    }
    render();
  }
  function copyMenu(at, i) { menu(at, [`Copy ${P6.padName(i)} with its settings to`, ...draft.now.pads.map((p, k) => k === i ? null : { label: `${P6.padName(k)}   ${p ? padText(p) : ''}`, fn: () => { movePad(i, k, true); undoable(`Pad ${P6.padName(i)} copied to ${P6.padName(k)}.` + (demo ? '' : ' Save it to be able to edit it.')); } }).filter(Boolean)]); }

  let page = 'samples', mode = 'samples', padWatch = null;  const editsPads = () => !!(state && state.info.edit), padFail = (e) => { if (!e.cancelled) toast(e.message.replace(/\.$/, '') + '.', { kind: 'bad' }); };
  let previewKey = '';
  const demoChannels = async (x) => draft.isNew(x.id) ? shaped(x) : floats(lent.get(devKey(x)).exact);
  const localPads = PreviewPads({ origin: (i) => draft.now.pads[i]?.set ?? i, sample: (i) => padOf(i), shape: (x) => draft.shape(x), channels: demoChannels });
  localPads.started = () => animate();
  const live = new Live({
    link: () => demo ? localPads : (saving || copying ? null : link), change: (what) => { if (what === 'values') padView.refresh(); else if (what !== 'mix') renderPadView(); mixer.refresh(); }, fail: padFail, resync: () => live.poll().catch(() => {}), touched: (i) => { if (i >= 48 || tuned.has(i)) return; tuned.add(i); done = failure = null; render(); },
    turn: async (fn) => { if (demo) return fn(); while (busy) await sleep(2); if (!link) throw new Error('The P-6 isn’t connected'); busy = true; try { return await fn(); } finally { busy = false; } },
  });
  const padOf = (i) => { const p = draft.now.pads[i]; return p && p.id !== Draft.OUT ? draft.sample(p.id) : null; };
  const padApp = {
    live, open: (i) => mode === 'pads' ? openPad(i) : setPage(i === 48 ? 'gran' : 'pad', i), step: (d) => inspect((activePad + d + 48) % 48), locked, wide: (v) => { if (v !== undefined) remember({ each: !v }); return !prefs.each; }, tone: () => demo || !!(state && state.info && state.info.tone), save: () => save(), assign: pickSample, fail: padFail, say: (t) => toast(t),
    actions: (at, i) => padOptions(i, at), pads: () => (demo ? draft.now : draft.base).pads.flatMap((p, i) => { const x = p && draft.sample(p.id, demo ? draft.now : draft.base); return x ? [{ pad: i, name: x.name }] : []; }),
    sample(i) { const at = i === 48 ? (live.rec && live.pad === 48 ? live.value(0) : 0) : i; return { ...this.source(i), bank: Math.floor(at / 6) }; },
    source(i) {
      const own = i === 48 ? live.recOf(48) : null, at = i === 48 ? (own ? Params.get(Params.GRANULAR, own, 0) : -1) : i; if (at < 0 || at > 47) return { state: 'none', rate: 44100, frames: 1, key: '' }; const p = draft.now.pads[at], b = draft.base.pads[at], x = padOf(at), changed = i !== 48 && !Draft.same(p, b), was = i === 48 && b && draft.sample(b.id, draft.base), y = i === 48 ? was : x;
      if (demo && !x) return { state: i === 48 ? 'none' : 'empty', rate:44100, frames:1, key:'' };
      if (demo && x) {
        const f = draft.shape(x);
        return { state: 'ok', name: x.name, code:x.code, rate: f.rate, frames: f.len / 2, key: encKey(x) };
      }
      if (changed) return { state: p ? 'pending' : 'empty', name: x ? x.name : '', rate: 44100, frames: 1, key: '' }; if (!y) return { state: b ? 'none' : i === 48 ? 'none' : 'empty', rate: 44100, frames: 1, key: '' }; const { dev } = draft.items.get(y.id); return { state: 'ok', name: y.name, code:y.code, rate: dev.rate, frames: dev.len / 2, key: Draft.contentKey(dev) };
    },
    ready(i) { return tracks.get(trackKey(i === 48 ? live.value(0) : i)) || null; },
    async sound(i, progress) {
      const at = i === 48 ? live.value(0) : i, key = trackKey(at); if (!key) return null; if (tracks.has(key)) return tracks.get(key);
      if (demo) { const ch = await demoChannels(padOf(at)), t = { ch, scan: Editor.scan(ch) }; tracks.set(key, t); if (tracks.size > 60) tracks.delete(tracks.keys().next().value); return t; }
      const x = draft.sample(draft.base.pads[at].id, draft.base), t = setInterval(() => { if (fetching && fetching.id === x.id) progress(fetching.part); }, 100);
      try { const snd = await sound(x); return snd ? track(key, snd) : null; } finally { clearInterval(t); }
    },
    note(text, o) {
      const last = draft.past.at(-1), now = performance.now(); if (o.key && last && last.live && last.live.key === o.key && (now - last.live.at < 900 || (pressed && last.live.press === presses)) && !draft.future.length) { last.live.redo = o.redo; last.live.at = now; return; } draft.note(text, { ...o, at: now, press: presses }); renderTop();
    },
  };
  const padView = PadView($('pad-view'), padApp);
  let keepBalance = 0; const mixer = Mixer({ box: $('mixer'), rib: $('rib'), tools: $('zoom'), live, view: padView, open: (i, sound) => inspect(i, sound), locked, active: () => (live.pad === 48 ? 48 : activePad), name: (i) => { if (i === 48) { const s = padApp.source(48); return s.name || (live.recOf(48) ? 'Empty' : ''); } const x = padOf(i); return x ? x.name : draft.now.pads[i] ? 'External' : 'Empty'; }, state: (i) => padApp.source(i).state,
    title: (i) => i === 48 ? granTitle() : `${padName(i)}: ${padText(draft.now.pads[i])}${padApp.source(i).state === 'pending' ? '. Save it to the P-6 to be able to edit it' : ''}`, note: (text, o) => padApp.note(text, o), balance: prefs.balance = prefs.balance || {}, kept: () => { clearTimeout(keepBalance); keepBalance = setTimeout(() => remember({}), 400); }, effects: { live, locked, changed: effectsChanged, note: (text, o) => padApp.note(text, o), need: () => (!demo && state && !state.info.levels ? 'Requires Expanded 1.0' : '') }, hears: () => !!(!demo && state && state.info.volume), look: prefs.look, looked: (look) => remember({ look }), zoom: prefs.zoom, zoomed: (z) => { if (prefs.zoom !== z) remember({ zoom: z }); } });
  function granTitle() { const r = live.recOf(48), at = r ? Params.get(Params.GRANULAR, r, 0) : -1, s = padApp.source(48); return at < 0 || at > 47 ? 'Granular' : `Granular: ${s.name ? `using “${s.name}” from` : 'no sample saved on'} pad ${padName(at)}\nSave with the pattern using WRITE, Ptn`; }
  function effectsChanged(n) {
    if (demo) return; const r = live.recOf(Params.EFFECTS), all = r[16] === 1; effectsAt = performance.now(); if (n !== 7 && n !== 16 && !all) return;
    const first = !effectsWas; effectsWas = effectsWas || { scope: r[16], where: r[7], all: null }; if (all && n !== 7 && n !== 16 && !effectsWas.all) effectsWas.all = r.slice(); if (first) { done = failure = null; render(); }
  }

  async function effectsBack() {
    const w = effectsWas, on = Params.EFFECTS; if (!w) return; const put = (l) => live.order(async (k) => { for (const x of l) await k.set(on, null, [x]); }); if (w.all) await put([[16, 1], ...Array.from({ length: 16 }, (_, n) => [n, w.all[n]])]); await put([[7, w.where], [16, w.scope]]);
    effectsWas = null; draft.past = draft.past.filter((x) => !(x.live && /^efx/.test(x.live.key || ''))); effectsAt = performance.now();
  }
  function renderMixer() { mixer.show(page === 'mixer'); }

  let mixLook = false, turnOf = 0; async function lookMixer() { if (mixLook || page !== 'mixer' || document.hidden || !state || (!demo && (busy || !link || saving || copying || drag))) return; mixLook = true; try { const l = mixer.banks, blank = l.find((b) => [0, 1, 2, 3, 4, 5].some((k) => draft.now.pads[b * 6 + k] && !live.recOf(b * 6 + k))); turnOf += 1; if (live.recOf(48) ? turnOf % 2 : true) await live.look(); await live.scan((blank ?? l[turnOf % l.length]) * 6, 6); } catch (e) {  } finally { mixLook = false; } }
  setInterval(lookMixer, 500);
  const trackKey = (i) => { if (demo) return padOf(i) ? encKey(padOf(i)) : null; const b = draft.base.pads[i], x = b && draft.sample(b.id, draft.base); return x ? devKey(x) : null; };
  const padKey = i => padOf(i) ? encKey(padOf(i)) + '/' + (draft.now.pads[i]?.set ?? i) : '-';
  function renderPadView() { if (mode !== 'pads' || live.pad === null || !state) return;
    const key = padKey(live.pad);
    if (demo && live.pad !== 48 && live.rec && previewKey !== key) { openPad(live.pad); return; }
    padView.draw(); }
  async function openPad(i) { if (i < 48) focusPad(i); if (page !== 'mixer') showPage(i === 48 ? 'gran' : 'pad'); if (live.pad === i && live.rec && (!demo || previewKey === padKey(i))) { renderPads(); renderPadView(); return; } previewKey = padKey(i); if (demo) live.forget(); const job = live.open(i, 0).catch(padFail); if (i !== shownThere) tellView(); padView.draw(); renderPads(); await job; if (live.pad === i) renderPadView(); }
  async function padBack(i) {
    if (!await UI.confirm({ title: `Revert pad ${P6.padName(i)} to what was saved?`, text: 'You lose the settings and chops you changed since you last saved it.', yes: 'Revert to saved' })) return;
    try { await reloadPads([i]); } catch (e) { padFail(e); } render();
  }

  async function reloadPads(list) { await live.settled(); try { for (const i of list) { await live.order((l) => l.reload(i)); tuned.delete(i); } } finally { draft.past = draft.past.filter((x) => !x.live); draft.future = draft.future.filter((x) => !x.live); await live.order((l) => l.end(true)).catch(() => {}); await live.read().catch(() => {}); } }
  function showPage(to) {
    if ((to === 'mixer') !== (page === 'mixer')) askLevels(to === 'mixer'); page = to; mode = to === 'samples' ? 'samples' : 'pads'; document.body.dataset.page = page; document.body.dataset.mode = mode; for (const [id, on] of [['samples', mode === 'samples'], ['pad-view', page === 'pad' || page === 'gran'], ['mixer', page === 'mixer']]) $(id).hidden = !on; if (state) renderMixer(); renderMode();
  }
  function setPage(to, pad = null) {
    if (to !== 'samples' && !editsPads()) return toast('Pad settings need the Expanded firmware.');
    if (to === page && pad === null) return; UI.closeMenu(); const was = mode, i = to === 'gran' || pad === 48 || (to === 'mixer' && pad === null && live.pad === 48) ? 48 : pad !== null ? pad : activePad; picking = placing = false; showPage(to);
    if (to === 'samples') { if (was !== 'samples') { clearInterval(padWatch); padView.closed(); live.close(); } renderList(); renderEditor(); renderPads(); mark(); if (!demo) runGather(); return; }
    if (sel.size) { sel.clear(); cursor = anchor = null; paintSelection(); }
    if (was === 'samples') { if (gather?.note) gather.note.close(); hush(); if (fetching?.auto) fetching.stop = true; clearInterval(padWatch); if (!demo) padWatch = setInterval(watchPad, pushes() ? 2000 : 170); }
    return openPad(i);
  }
  const setMode = (to) => { if (to !== mode) setPage(to); };

  function sampleMode() { setPage('samples'); const x = padOf(activePad); if (!sel.size && x) go(x.id); }
  const PAGES = [['samples', 'Samples', sampleMode], ['pad', 'Pad', () => setPage('pad')], ['gran', 'Granular', () => setPage('gran')], ['mixer', 'Mixer', () => setPage('mixer')]];
  function renderMode() {
    if (!$('mode').firstChild) $('mode').append(...PAGES.map(([id, name, fn]) => btn(name, fn, 'tb', null, { data: { to: id } }))); const can = editsPads();
    for (const b of $('mode').children) { const on = b.dataset.to === page; b.setAttribute('aria-current', on ? 'page' : 'false'); b.disabled = b.dataset.to !== 'samples' && !can; b.title = b.disabled ? 'Needs the Expanded firmware' : ''; }
  }
  let watching = false; async function watchPad() { if (watching || busy || document.hidden || !link || saving || copying || drag) return; watching = true; try { if (!pushes()) { const l = link, { pad } = await l.info(); if (l === link && pad !== null && follows !== pad && live.idle) follow(pad); } await live.poll(); } catch (e) {  } finally { watching = false; } }

  const pushes = () => !!(link && !demo && state && state.info.push);
  let heard = null, shownThere = null, renewed = -1e9, asking = false;
  const heads = new Heads({ guess(i, chop) {
    const x = padOf(i), c = i === live.pad && live.rec ? live : live.cache.get(i); if (!x || !c || !c.rec) return { speed: 44.1 }; const f = draft.shape(x), P = Params;
    const rec = chop !== null && c.img && c.img[P.C.MODE] === 1 && chop !== c.img[P.C.SEL] ? P.entry(c.img, chop) : c.rec, v = (n) => P.get(P.table(i), rec, n), { start, size, loop } = P.part(rec);
    let from = start, to = start + size; const n = c.img && c.img[P.C.MODE] === 1 ? 1 : rec[54]; if (n > 1 && chop !== null) { const l = P.equal(start, size, n); from = l[chop] ?? from; to = l[chop + 1] || to; }
    return { speed: f.rate / 1000 * 2 ** ((v(7) + v(8) / 100) / 12) * (v(3) ? -1 : 1), from, to, loop: v(2), size: loop };
  } });
  async function subscribe(on = true) {
    if (!pushes() || (on && (asking || busy || saving || copying || tidying || document.hidden))) return; const l = link, late = performance.now() - renewed > 2500; asking = true;
    if (late) { heard = null; heads.fresh = true; }
    try { await l.watch(mode === 'pads' ? live.pad : null, on, late); if (page === 'mixer' && l === link && state.info.levels) await l.levels(on); if (l === link) { renewed = on ? performance.now() : -1e9; if (mode === 'pads') shownThere = live.pad; } } catch (e) {  } finally { asking = false; }
  }

  function tellView() { if (pushes() && live.pad !== null) { shownThere = live.pad; link.watch(live.pad).catch(() => {}); } }
  function news(e, at) {
    if (!state || !pushes() || document.body.dataset.screen !== 'app') return; const was = heard, hits = heads.feed(e, at); heard = e; if (e.rec) { live.feed(e.rec); shownThere = e.rec.pad; }
    if (was ? was.presses !== e.presses || was.pad !== e.pad : false) follow(e.pad ?? 48); else if (!was) follows = e.pad;
    for (const i of hits) { flash(i); if (!heads.on.has(i)) blips.set(i, at); } animate();
  }

  let levels = null, effectsAt = -1e9; const heardNow = (now) => (levels && (now - levels.when < 250 || !levels.drawn) ? levels : null), measuresLevels = () => !!(link && !demo && state && state.info.levels);
  function loudNews(e) {
    if (!measuresLevels() || document.body.dataset.screen !== 'app') return; const now = performance.now(), had = live.recOf(Params.EFFECTS); levels = Object.assign(levels && !levels.drawn && page === 'mixer' ? Level.join(levels, e) : e, { when: now, drawn: page !== 'mixer' });
    if (!live.waits(Params.EFFECTS) && now - effectsAt > 200 && !(had && had.every((x, i) => x === e.fx[i]))) { live.seen.set(Params.EFFECTS, e.fx); mixer.refresh(); } if (page === 'mixer') animate();
  }
  function askLevels(on = true) { if (measuresLevels()) link.levels(on).catch(() => {}); }

  function follow(i) {
    follows = i === 48 ? null : i; const t = document.activeElement, typing = t && t.id !== 'q' && (t.isContentEditable || (t.tagName === 'INPUT' && t.type !== 'range'));
    if (picking || placing || drag || pressed || saving || UI.menuOpen() || document.querySelector('dialog[open]') || (typing && mode === 'pads')) return;
    if (mode === 'samples') { if (i < 48) { focusPad(i); renderPads(); } } else openPad(i);
  }

  let frame = 0; const running = new Set();
  function animate() { if (!frame) frame = requestAnimationFrame(tick); }
  function flash(i) { const t = tiles.get(i); if (t && !t.cur) t.e.animate([{ filter: 'brightness(1.35)' }, { filter: 'none' }], 160); }

  const loud = new Map(), voices = new Map(), blips = new Map();
  function loudOf(i) {
    const key = trackKey(i); if (!key) return null; const had = loud.get(key), t = tracks.get(key); if (had && (had.whole || !t)) return had; const b = demo ? padOf(i) : draft.sample(draft.base.pads[i].id, draft.base), p = !t && b && peaksFor(b); if (demo && !t) padApp.sound(i).catch(() => {});
    if (!t && !p) return null; const l = t ? Object.assign(Level.scan(t.ch), { whole: true }) : Level.rough(p, draft.shape(b).len / 2); loud.set(key, l); if (loud.size > 120) loud.delete(loud.keys().next().value); return l;
  }
  function levelOf(i, now) {
    const real = heardNow(now), some = (x) => (x[0] || x[1] ? x : null); if (typeof i === 'string') { if (real) return i === 'mix' ? some(real.mix || real.out) : i === 'out' ? (real.mix ? real.out : null) : some(real[i]); const w = demo && i === 'mix' && localPads.where(); return w ? played : null; }
    if (real && real.on) return real.pads.get(i) || null; const l = reckon(i, now); played = l; return l;
  }

  let played = null; function reckon(i, now) {
    const w = demo ? localPads.where() : null, v = demo ? (w && w.pad === i ? w.run : null) : heads.on.get(i), pos = demo ? (v ? w.pos : null) : heads.at(i, now), brief = blips.get(i); if (brief !== undefined) blips.delete(i); if ((!v || pos === null) && brief === undefined) { voices.delete(i); return null; }
    const gran = i === 48, own = gran ? live.recOf(48) : null, s = loudOf(gran ? (own ? Params.get(Params.GRANULAR, own, 0) : -1) : i), rec = recordOf(i, v ? v.chop ?? null : null); if (!s || !rec) return null; const g = (n) => Params.get(Params.table(i), rec, n), { start, size } = Params.part(rec); let peak, ms = 0;
    if (!v || pos === null) peak = Level.between(s, start, start + size);
    else { const speed = demo ? w.speed : v.speed, was = voices.get(i), fresh = !was || was.v !== v, from = fresh ? (demo ? (speed < 0 ? v.to : v.from) : (speed < 0 ? v.zone.to : v.zone.from) ?? pos) : pos - speed * Math.min(100, now - was.at), t0 = fresh ? now - Math.abs(pos - from) / Math.max(0.01, Math.abs(speed)) : was.t0; voices.set(i, { v, at: now, t0 }); ms = now - t0; peak = Level.between(s, from, pos); }
    const all = Level.gain(g(gran ? 0x1d : 0x22)) * Level.envelope(rec, ms, gran), [l, r] = Level.pan(gran ? g(0x1f) : g(0x23) ? 64 : g(0x24)); return [peak[0] * all * l, peak[1] * all * r];
  }

  function recordOf(i, chop) { const c = i === live.pad && live.rec ? live : live.cache.get(i), P = Params; if (c && c.rec && c.img && chop !== null && c.img[P.C.MODE] === 1 && chop !== c.img[P.C.SEL]) return P.entry(c.img, chop); return live.recOf(i); }
  function tick() {
    frame = 0; const now = performance.now(), where = demo ? localPads.where() : null, at = (i) => demo ? (where && where.pad === i ? where.pos : null) : heads.at(i, now), on = demo ? (where ? [where.pad] : []) : [...heads.on.keys()];
    if ((page === 'pad' || page === 'gran') && live.pad !== null) { const p = at(live.pad); padView.heads(live.pad === 48 && !demo ? heads.grainsAt(now) : p === null ? [] : [p]); }
    for (const i of on) { const t = tiles.get(i), x = padOf(i), p = at(i); if (!t || !x || p === null) continue; t.run.firstChild.style.transform = `translateX(${(Math.min(1, p / Math.max(1, draft.shape(x).len / 2)) * 100).toFixed(2)}%)`; if (!t.on) { t.on = true; t.run.classList.add('on'); } running.add(i); }
    for (const i of running) if (!on.includes(i) || at(i) === null) { const t = tiles.get(i); if (t) { t.on = false; t.run.classList.remove('on'); } running.delete(i); }
    const more = mixer.meter([...on, ...blips.keys(), ...(heardNow(now) ? levels.pads.keys() : [])], (i) => levelOf(i, now), now); if (levels) levels.drawn = true; if (page !== 'mixer') blips.clear(); if (more || (demo ? where : heads.active(now))) animate();
  }
  setInterval(() => { if (pushes()) subscribe(); }, 1000);

  const effort = new Effort.Effort(), measures = () => !!(link && !demo && state && state.info.effort), meter = new Meter({ button: $('effort'), name: padName, onreset: () => { effort.clear(performance.now()); meter.redraw(); showEffort(); } }); let measured = null, answered = -1e9, workAt = -1;
  const paused = () => (saving ? 'Paused while saving' : copying ? 'Paused during the backup' : tidying ? 'Paused while tidying up' : fetching || gathered() ? 'Paused while fetching audio' : null);
  function showEffort() { const now = performance.now(); meter.update(measures() ? effort.state || Effort.NOTHING : null, paused() || (now - answered > 700 ? 'No data from the P-6' : effort.state ? null : 'Measuring…'), () => effort.history(now), now); }
  async function measureEffort() {
    const from = performance.now(), l = link, asked = l ? l.asked : 0, working = l && l.working;
    if (measures() && !paused()) { if (measured !== l) { measured = l; effort.forget(); }
      try { const m = Effort.read(await l.effort()); if (l === link && m) { answered = performance.now(); effort.feed(m, answered, working || l.working || workAt !== asked || l.asked !== asked); workAt = l.asked; } } catch (e) {  } if (paused()) effort.pause(); } else if (measures()) effort.pause(); else measured = null;
    showEffort(); setTimeout(measureEffort, Math.max(5, (document.hidden ? 1000 : !measures() ? 500 : meter.isOpen() ? 50 : 100) - (performance.now() - from)));
  }
  setTimeout(measureEffort, 0);
  document.addEventListener('visibilitychange', () => { if (!pushes()) return; if (document.hidden) subscribe(false); else { renewed = -1e9; subscribe(); } });
  addEventListener('pagehide', () => { if (pushes()) link.hush(); });

  let learning = null;
  async function learn() {
    const l = link; if (!l || demo || !editsPads()) return; const me = learning = {}, mine = () => learning === me && l === link && !saving && !copying;
    const ready = async () => { while (mine() && (busy || looking || !live.idle || document.hidden)) await sleep(40); return mine(); }, idle = () => new Promise((r) => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 5));
    const pads = draft.base.pads.flatMap((p, i) => p ? [i] : []), keep = new Set(draft.base.samples.map(devKey)); for (const k of tracks.keys()) if (!keep.has(k)) tracks.delete(k);
    const near = [...pads].sort((a, b) => (Math.floor(a / 6) === Math.floor(activePad / 6) ? 0 : 1) - (Math.floor(b / 6) === Math.floor(activePad / 6) ? 0 : 1));
    if (await ready()) await live.prime(near, ready).catch(() => {});
    for (const i of near) { const k = trackKey(i); if (!mine()) return; if (!k || tracks.has(k) || !Sounds.known.has(k)) continue; const snd = await Sounds.recall(k); await idle(); if (snd && mine()) track(k, snd); }
  }
  $('rib').addEventListener('contextmenu', (e) => { const p = e.target.closest('[data-pad]'); if (!p) return; e.preventDefault(); const i = +p.dataset.pad; if (padsOpen() && (draft.now.pads[i] || draft.base.pads[i] || chosen().length)) padOptions(i, { x: e.clientX, y: e.clientY }); });

  const WAIT = { menu: 'Leave the PooL menu on the P-6 and I’ll start', playing: 'Stop the P-6 sequencer and I’ll start', recording: 'The P-6 is saving a recording', tidying: 'The P-6 is compacting storage' };
  const pendingBytes = () => [...changes.added, ...changes.edited.map((c) => c.s)].reduce((n, x) => { const f = draft.shape(x); return n + f.len * f.chs; }, 0);
  let islandSig = '';
  function renderIsland() {
    if (pressed) { owed = true; return; }
    const box = $('island'), n = changes.count, sig = JSON.stringify([n, !!saving, saving && saving.phase, waitingFor, failure, done, review, !!link, connecting, tidying, state && Sync.room(draft, state), n && !saving ? changes : 0]);
    if (saving) saving.show(); if (sig === islandSig) return; islandSig = sig; const y = box.querySelector('.changes') ? box.querySelector('.changes').scrollTop : 0, was = !box.hidden;
    const keep = $('keep'), n1 = (t, fn, o = {}) => h('button', { type: 'button', class: 'sv', onclick: fn, ...o }, t), fold = (o = {}) => h('button', { type: 'button', class: 'sv more', 'aria-expanded': String(review), 'aria-label': 'Show changes', title: 'Show changes', onclick: () => { review = !review; renderIsland(); }, ...o }, icon('chevron'));
    if (saving) {
      const bar = h('i'), title = h('b'), small = h('p'), wrap = h('div', { class: 'progress' }, bar), pill = h('span', { class: 'ok', role: 'status' });
      saving.show = () => { const { sample, index, total, bytes, all, t0, b0 } = saving, sp = t0 && bytes - b0 > 150000 ? (bytes - b0) / (performance.now() - t0) * 1000 : prefs.speed;
        wrap.classList.toggle('any', saving.phase !== 'audio'); if (saving.phase === 'audio') bar.style.width = Math.min(100, bytes / all * 100) + '%'; else bar.style.width = ''; pill.textContent = waitingFor ? 'Waiting…' : saving.phase === 'audio' ? `Saving, ${Math.floor(Math.min(100, bytes / all * 100))}%` : 'Saving…';
        title.textContent = waitingFor ? WAIT[waitingFor] : saving.phase === 'audio' ? `Uploading “${sample.name}”` : saving.phase === 'tidy' ? 'Joining free space' : saving.phase === 'pads' ? 'Changing the pads' : 'Saving the changes';
        small.textContent = waitingFor ? 'Your changes are still here, safe.' : saving.phase === 'audio' ? `${index} of ${total}. ${all - bytes > 0 ? `About ${span((all - bytes) / sp)} left` : 'Finishing'}. Don’t turn off the P-6.` : saving.phase === 'tidy' ? `${saving.percent || 0}%. Don’t turn off the P-6.` : 'Don’t turn off the P-6.'; };
      keep.replaceChildren(pill); box.replaceChildren(h('div', { class: 'say' }, title, small), wrap, h('div', { class: 'foot' }, h('span', { class: 'gap' }), h('button', { type: 'button', class: 'pill', onclick: (e) => { stopping = true; e.currentTarget.disabled = true; e.currentTarget.textContent = 'Stopping…'; } }, waitingFor ? 'Cancel' : 'Stop'))); saving.show();
    } else if (n) {
      const p = state && Sync.problem(draft, state), eta = pendingBytes() / prefs.speed + 1.5;
      const small = failure ? [failure, true] : p && p.kind === 'full' ? [`Doesn’t fit: ${size(p.pages)} too much. Lower the quality or remove samples`, true] : p && p.kind === 'long' ? [`“${p.name}” is too long. Trim it${Draft.RATES.some((r) => draft.fits(draft.sample(p.id), r)) ? ' or lower the quality' : ''}`, true] : p ? [`The P-6 takes ${num(P6.MAX_SAMPLES)} samples: ${num(p.count)} too many`, true] : demo ? ['This is a demo: changes are lost when you leave', false] : !link ? ['Connect the P-6 to save them', false] : tidying ? ['The P-6 is compacting storage', false] : [changes.added.length + changes.edited.length ? `Takes about ${span(eta)} to save` : n === changes.tuned.length ? 'You already hear it, but it’s lost when the P-6 is turned off' : n === 1 ? 'Not on the P-6 yet' : 'Not on the P-6 yet', false];
      const words = plural(n, 'change'), main = p && p.kind === 'long' ? n1('Go and trim it', () => { setPage('samples'); go(p.id); }) : demo ? n1(words + ' in the demo', () => { review = !review; renderIsland(); }) : link ? n1(failure ? 'Try again' : `Save ${words}`, save, { id: 'save', disabled: tidying || !!p, title: 'Save to the P-6 · Ctrl S' }) : n1('Connect to save', () => connect(), { disabled: connecting });
      keep.replaceChildren(small[1] ? h('button', { type: 'button', class: 'why', title: small[0], onclick: () => { review = !review; renderIsland(); } }, icon('alert'), h('span', {}, failure ? 'Not saved' : p.kind === 'full' ? 'Doesn’t fit' : p.kind === 'long' ? 'Too long' : 'Too many')) : '', h('div', { class: 'split' }, main, fold()));
      box.replaceChildren(h('div', { class: 'say' }, h('b', {}, words + (demo ? ' in the demo' : ' not saved')), h('p', { class: small[1] ? 'bad' : '' }, small[0] + '.')), reviewList(), h('div', { class: 'foot' }, h('button', { type: 'button', class: 'pill', onclick: discard }, demo ? 'Reset' : 'Discard'), h('span', { class: 'gap' }), h('button', { type: 'button', class: 'pill', onclick: () => { review = false; renderIsland(); } }, 'Close')));
    } else keep.replaceChildren(done ? h('span', { class: 'ok', role: 'status', title: done }, icon('check'), 'Saved to the P-6') : demo ? '' : h('span', { class: 'ok' }, icon('check'), 'All saved'));
    box.hidden = !(saving || (n && review)); box.style.animation = was ? 'none' : ''; if (review && box.querySelector('.changes')) box.querySelector('.changes').scrollTop = y;
  }
  async function discard() {
    const l = changes.tuned; failure = null; Sounds.stop(); if (demo) {
      if (!await UI.confirm({ title: 'Reset the demo kit?', text: 'You lose this session’s imports and settings. Your original files are kept.', yes:'Reset', danger:true })) return;
      await live.settled();
      localPads.reset(); tuned.clear(); draft.discard(); draft.forget(); previewKey = '';
      review = false; setPage('pad', 0); render(); return;
    }
    if (!l.length && !effectsWas) { draft.discard(); render(); undoable('Changes discarded.'); return; }
    if (!await UI.confirm({ title: 'Discard the changes?', text: `${[l.length ? `${l.length === 1 ? `Pad ${P6.padName(l[0])} goes` : `Pads ${list(l.map(P6.padName))} go`} back to the saved settings and chops.` : '', effectsWas ? 'Reverb and delay go back to how they were.' : ''].filter(Boolean).join(' ')} This can’t be undone.`, yes: 'Discard', danger: true })) return;
    try { if (l.length) await reloadPads(l); await effectsBack(); draft.discard(); draft.forget(); toast('Changes discarded.'); } catch (e) { padFail(e); } render();
  }
  function reviewList() {
    const c = changes, sec = (t, l) => l.length ? [h('h3', {}, t), h('ul', {}, l)] : [], li = (text, small, act) => h('li', {}, h('span', {}, text), small ? h('small', {}, small) : null, act), LOTS = 60, cut = (l, f) => [...l.slice(0, LOTS).map(f), l.length > LOTS ? li(`and ${num(l.length - LOTS)} more`) : null].filter(Boolean), where = (x) => route(x.folder), home = (id, snap) => (id ? draft.path(id, snap).map(fname).join(' / ') : 'top level');
    return h('div', { class: 'changes' },
      sec('Deleted from the P-6', [...cut(c.removed, (x) => li(x.name, padsLeft(x.id).length ? `clears ${list(padsLeft(x.id))}` : '', h('button', { type: 'button', onclick: () => { draft.restore(x.id); render(); } }, 'Restore'))), ...c.folders.removed.map((f) => li(`Folder ${fname(f)}`))]),
      sec('Replaced', cut(c.edited, ({ s: x, from }) => { const a = draft.shape(from), b = draft.shape(x), ta = secs(a.len / 2 / a.rate), tb = secs(b.len / 2 / b.rate), l = [ta !== tb ? `${ta} → ${tb}` : x.cut ? 'trimmed' : '', a.rate !== b.rate ? khz(b.rate) : '', a.chs !== b.chs ? 'mono' : ''].filter(Boolean); return li(x.name, l.join(' · '), h('button', { type: 'button', onclick: () => { follow(draft.revert(x.id)); render(); } }, 'Back to the original')); })),
      sec('New', [...c.folders.added.map((f) => li(`Folder ${route(f.id)}`)), ...cut(c.added, (x) => li(x.name, `${where(x)} · ${size(draft.shape(x).pages)}`))]),
      sec('Pads', cut(c.pads, ({ i, from, to }) => li(`${P6.padName(i)}   ${padText(to)}`, from && to && from.id === to.id ? 'with the settings from the backup' : from ? `was ${padText(from, draft.base)}` : ''))),
      sec('Pad settings', c.tuned.map((i) => li(`${P6.padName(i)}   ${padText(draft.base.pads[i], draft.base)}`, 'already sounding; not saved yet'))), sec('Reverb and delay', c.effects ? [li('Global settings', 'already sounding; not saved yet')] : []),
      sec('Renamed', [...c.folders.renamed.map(({ f, from }) => li(`Folder ${fname(from)} → ${fname(f)}`)), ...cut(c.renamed, ({ s: x, from }) => li(from.name === x.name ? x.name : `${from.name} → ${x.name}`, from.code === x.code ? '' : `${from.code.trim()} → ${x.code.trim()}`))]),
      sec('Moved to another folder', [...c.folders.moved.map(({ f, from }) => li(`Folder ${fname(f)}`, `${home(from, draft.base)} → ${home(f.parent)}`)), ...cut(c.moved, ({ s: x, from }) => li(x.name, `${home(from.id, draft.base)} → ${where(x)}`))]), sec('Reordered', [...c.folders.sorted.map((p) => li(p ? `Subfolders of ${fname(draft.folder(p))}` : 'Folders')), ...c.sorted.map((f) => li(`Samples in ${fname(f)}`))]));
  }
  async function save() {
    if (demo) return toast('Demo mode doesn’t save anything to the P-6.');
    if (saving || !link || tidying || !pending().count || Sync.problem(draft, state)) return; const c = pending(); if (copying) { toast('Wait for the backup to finish.'); return; }
    if (c.edited.length && !c.removed.length) {
      const n = c.edited.length; if (!await UI.confirm({ title: n === 1 ? `Replace “${c.edited[0].s.name}” on the P-6?` : `Replace ${num(n)} samples on the P-6?`, text: [n === 1 ? 'The edited version takes its place, also on the pads that use it.' : 'The edited versions take their place, also on the pads that use them.', `Once saved, the ${n === 1 ? 'original' : 'originals'} can’t be recovered.`], yes: c.count === n ? 'Replace' : 'Save all and replace' })) return;
      if (saving || !link) return;
    }
    if (c.removed.length) {
      const pads = c.removed.flatMap((x) => padsLeft(x.id)), n = c.removed.length;
      if (!await UI.confirm({ title: n === 1 ? `Delete “${c.removed[0].name}” from the P-6?` : `Delete ${num(n)} samples from the P-6?`, text: [pads.length ? `${pads.length === 1 ? 'This pad becomes empty:' : 'These pads become empty:'} ${list(pads.length > 12 ? [...pads.slice(0, 12), `${pads.length - 12} more`] : pads)}.` : n === 1 ? 'No pad is using it.' : 'No pad is using them.', c.edited.length ? `Also, ${c.edited.length === 1 ? `“${c.edited[0].s.name}” is` : `${num(c.edited.length)} samples are`} replaced by the edited version.` : '', `Once saved, ${n === 1 ? 'it' : 'they'} can’t be recovered.`].filter(Boolean), yes: c.count === n ? 'Delete' : 'Save all and delete', danger: true })) return;
      if (saving || !link) return;
    }
    const all = pendingBytes(), total = c.count, l = link, before = padKeys(); let stale = null; failure = done = waitingFor = null; stopping = false; review = false; await live.settled(); if (saving || !link) return; const kept = c.tuned; if (fetching) fetching.stop = true; saving = { phase: 'list', bytes: 0, all, show() {} }; render(); while (busy || looking) await sleep(20); busy = true;
    const step = () => { if (saving) renderIsland(); }, stepSoon = calmly(step);
    try {
      setState(await Sync.save({ link: l, draft, state, audio: encode, tuned: kept, effects: c.effects, stopped: () => stopping, on: {
        state: setState, bytes: (b) => { saving.bytes = b; stepSoon(); }, saved: (some) => { for (const { id, enc, dev } of some) { Sounds.remember(Draft.contentKey(dev), enc); decoded.delete(audioKey(id)); draft.items.get(id).src = null; } render(); },
        phase: (p, x) => { waitingFor = p === 'wait' ? x : null; if (p === 'audio') { Object.assign(saving, x); if (!saving.t0) { saving.t0 = performance.now(); saving.b0 = saving.bytes; } } if (p === 'tidy') saving.percent = x; saving.phase = p; renderTop(); step(); } } }));
      stale = [...new Set([...padsChanged(before), ...c.pads.map((x) => x.i)])]; kept.forEach((i) => tuned.delete(i)); if (c.effects) effectsWas = null; draft.forget(); if (all > 200000 && saving.t0) remember({ speed: Math.max(5000, Math.min(400000, all / (performance.now() - saving.t0) * 1000)) });
      done = `${plural(total, 'change')}, ${size(Math.max(0, Sync.room(draft, state)))} left`; setTimeout(() => { done = null; renderIsland(); }, 4500);
    } catch (e) {
      if (!e.cancelled) { console.error(e); failure = `${e.message.replace(/\.$/, '')}. What’s left is still here`; review = true; } else if (pending().count && pending().count < total) toast(`Stopped. ${plural(total - pending().count, 'change is', 'changes are')} already on the P-6; the rest is still here.`);
    } finally { saving = waitingFor = null; busy = false; misses = 0; live.forget(stale); if (mode === 'pads') live.read().catch(() => {}); render(); learn(); subscribe(); }
  }

  function best(src, rate) { return Draft.RATES.find((r) => r <= rate && 2 * Math.max(1, Math.round(src.frames * r / P6.RATE)) <= P6.MAX_BYTES); }
  let reading = false;

  async function addFiles(items, o = {}) {
    let { folder } = o; items = Files.unwrap(items.filter((x) => Files.isAudio(x.file.name))); if (!items.length) { toast('No audio files there. WAV, AIFF, FLAC, MP3, OGG and M4A work.', { kind: 'bad' }); return; }
    if (!state) { queued = items; toast(`${plural(items.length, 'file')} waiting: added when the P-6 connects.`); return; }
    if (locked() || reading) { toast(locked() ? 'Wait for the save to finish.' : 'Wait until the previous ones are read.'); return; }
    if (items.some((x) => !x.path.length) && !folder) { folder = view || (draft.now.folders.length === 1 ? draft.now.folders[0].id : null); if (!folder) { chooseFolder({ x: innerWidth / 2 - 110, y: 150 }, (f) => addFiles(items, { ...o, folder: f })); return; } }
    reading = true; const note = items.length > 3 ? toast('Reading files…', { keep: true }) : null, fresh = [], bad = [], twins = [], low = [], huge = []; let heavy = 0, spare = 0;
    try {
      const inP6 = new Map(); for (const x of draft.base.samples) { const d = draft.items.get(x.id).dev; const k = `${d.len}/${d.chs}/${d.rate}`; inP6.set(k, [...(inP6.get(k) || []), x.id]); }
      for (const [i, { file, path }] of items.entries()) {
        if (note) note.text(`Reading ${num(i + 1)} of ${num(items.length)}…`);
        let ch; try { ch = await Files.open(file); } catch (e) { bad.push(`${file.name}: can’t be read`); continue; }
        const src = { file, frames: ch[0].length, chs: ch.length, peaks: Sounds.peaksOf(ch) }, mono = prefs.mono || ch.length === 1; let rate = best(src, prefs.rate); if (src.frames > 600 * P6.RATE) { bad.push(`${file.name}: longer than 10 minutes`); continue; }
        const long = !rate; if (long) { rate = prefs.rate; huge.push(file.name); }

        let twin = null; for (const r of Draft.RATES) for (const m of ch.length === 2 ? [false, true] : [true]) {
          const ids = inP6.get(`${2 * Math.max(1, Math.round(src.frames * r / P6.RATE))}/${m ? 1 : 2}/${r}`); if (twin || !ids) continue; const enc = P6.encode(await Files.convert(ch, r, m), r), id = ids.find((x) => draft.items.get(x).dev.crc === enc.crc); if (id) { twin = id; await Sounds.remember(Draft.contentKey(draft.items.get(id).dev), enc); }
        }
        if (twin && draft.sample(twin) && !o.again) { twins.push({ item: { file, path }, id: twin }); continue; }
        if (rate !== prefs.rate) low.push(file.name); fresh.push({ ch: fresh.length < 3 ? ch : null, src, name: file.name.replace(/\.[^.]+$/, ''), folder: path.length ? o.parent || null : folder, path, rate, mono, enc: long ? null : P6.encode(await Files.convert(ch, rate, mono), rate) });
        heavy += fresh.at(-1).enc ? fresh.at(-1).enc.raw.length : 0; while (heavy > LIMIT && spare < fresh.length - 1) { const f = fresh[spare]; spare += 1; if (f.enc) { heavy -= f.enc.raw.length; f.enc = null; } }
      }
      if (fresh.length) {
        const back = picking; filter = 'all'; setMode('samples'); picking = back;
        const ids = draft.add(fresh);  ids.forEach((id, i) => { if (fresh[i].enc) keep(encKey(draft.sample(id)), fresh[i].enc); if (fresh[i].ch) decoded.set(audioKey(id), fresh[i].ch); }); const into = new Set(ids.map((id) => draft.sample(id).folder)); query = $('q').value = '';
        if (view !== null) { const inside = draft.subtree(view); if (![...into].every((f) => inside.has(f))) view = into.size === 1 ? [...into][0] : null; } into.forEach((f) => draft.path(f).slice(0, -1).forEach((p) => closed.delete(p.id))); sel.clear(); ids.forEach((id) => sel.add(id)); cursor = anchor = ids[0]; render(); reveal(ids.at(-1)); reveal(ids[0]); $('list').focus({ preventScroll: true }); if (o.pad !== undefined) await putOn(ids, o.pad);
      } else { if (o.pad !== undefined && twins.length) await putOn(twins.map((t) => t.id), o.pad); render(); }
    } catch (e) { console.error(e); toast(e.message, { kind: 'bad' }); } finally { reading = false; if (note) note.close(); }
    if (low.length) toast(low.length === 1 ? `“${low[0]}” is long: I lowered its quality so it fits. If you trim it, you can raise it again.` : `${num(low.length)} files are long: I lowered their quality so they fit. If you trim them, you can raise it again.`);
    if (huge.length) toast(`${huge.length === 1 ? `“${huge[0]}” is too long` : `${num(huge.length)} files are too long`} for the P-6. On the right, choose the part you want before saving.`);
    if (twins.length) toast(twins.length === 1 ? `“${draft.sample(twins[0].id) ? draft.sample(twins[0].id).name : twins[0].item.file.name}” is already on the P-6, in ${fname(draft.folder(draft.sample(twins[0].id).folder))}. I won’t add it twice, but you can play it now.` : `${num(twins.length)} are already on the P-6. I won’t add them twice, but you can play them now.`, { action: 'Add anyway', fn: () => addFiles(twins.map((t) => t.item), { ...o, folder, again: true }) });
    if (bad.length) toast(bad.length === 1 ? bad[0] : `${num(bad.length)} files couldn’t be added. ${bad[0]}${bad[1] ? `; ${bad[1]}` : ''}${bad.length > 2 ? '…' : ''}`, { kind: 'bad' });
  }
  function chooseFolder(at, fn) { menu(at, ['Which folder?', ...draft.now.folders.map((f) => ({ label: fname(f), depth: draft.path(f.id).length - 1, icon: 'folder', fn: () => fn(f.id) }))]); }
  let target = null;
  function chooseFiles(at) {
    const ask = (f) => { target = f; $('files').value = ''; $('files').click(); };
    if (view !== null) ask(view); else if (draft.now.folders.length === 1) ask(draft.now.folders[0].id); else chooseFolder(at, ask);
  }

  function press(e, kind, id, click) {
    if (e.button !== 0 || locked()) { if (e.button === 0) click(); return; } const x0 = e.clientX, y0 = e.clientY; let ghost = null, to = null, scroll = 0, tick = 0, due = 0, some = null;
    const ids = () => some || (kind !== 'sample' ? [id] : draft.listed().filter((x) => sel.has(x.id)).map((x) => x.id));
    const clear = () => { document.querySelectorAll('.into,.before,.after').forEach((n) => n.classList.remove('into', 'before', 'after')); $('line').hidden = true; };
    const aim = (x, y) => {
      clear(); to = null; ghost.lastChild.textContent = ''; const n = document.elementFromPoint(x, y); if (!n) return; const pad = n.closest('[data-pad]');
      if (kind !== 'folder' && pad && padsOpen()) { const i = +pad.dataset.pad, many = kind === 'pad' ? 1 : ids().length; if (kind === 'pad' && i === id) return; for (let k = i; k < Math.min(P6.PADS, i + many); k += 1) document.querySelectorAll(`[data-pad="${k}"]`).forEach((q) => q.classList.add('into')); to = { pad: i }; const there = draft.now.pads[i]; ghost.lastChild.textContent = `→ ${padName(i)}${there && many === 1 ? `, instead of ${padText(there)}` : ''}`; return; }
      if (kind === 'pad') return; const f = n.closest('#folders [data-folder]');
      if (kind === 'folder') { if (!f || f.dataset.folder === id) return; if (draft.subtree(id).has(f.dataset.folder)) return; const r = f.getBoundingClientRect(), p = (y - r.top) / r.height, t = f.dataset.folder, on = draft.folder(t);
        if (p > 0.28 && p < 0.72) { f.classList.add('into'); to = { parent: t, before: null }; return; } const all = draft.children(on.parent).map((q) => q.id).filter((q) => q !== id), i = all.indexOf(t); f.classList.add(p > 0.5 ? 'after' : 'before'); to = { parent: on.parent, before: all[p > 0.5 ? i + 1 : i] || null }; return; }
      if (f) { f.classList.add('into'); to = { folder: f.dataset.folder, before: null }; return; }
      const row = n.closest('#list .row'), head = n.closest('#list [data-head]');
      if (row && !query) {
        const r = row.getBoundingClientRect(), low = y > r.top + r.height / 2, all = draft.inFolder(row.dataset.folder).map((q) => q.id), mine = new Set(ids()); let k = all.indexOf(row.dataset.id) + (low ? 1 : 0); while (mine.has(all[k])) k += 1;
        to = { folder: row.dataset.folder, before: all[k] || null }; const line = $('line'), top = $('list-area').getBoundingClientRect().top; line.hidden = false; line.style.top = (low ? r.bottom : r.top) - top + 'px';
      } else if (head) { head.classList.add('into'); to = { folder: head.dataset.folder, before: (draft.inFolder(head.dataset.folder).find((q) => !sel.has(q.id)) || { id: null }).id }; }
    };
    let last = [x0, y0], both = false;
    const move = (ev) => {
      last = [ev.clientX, ev.clientY]; both = ev.ctrlKey || ev.metaKey;
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return; if (kind === 'pad' && (!padsOpen() || !draft.now.pads[id] || draft.now.pads[id].id === Draft.OUT)) return; UI.closeMenu(); if (kind === 'sample' && !sel.has(id)) select(id); drag = true; document.body.classList.add('dragging'); const n = some = ids();
        ghost = h('div', { class: 'ghost' }, icon(kind === 'folder' ? 'folder' : kind === 'pad' ? 'grid' : 'move'), h('span', {}, kind === 'folder' ? fname(draft.folder(id)) : kind === 'pad' ? padText(draft.now.pads[id]) : n.length === 1 ? draft.sample(n[0]).name : plural(n.length, 'sample')), h('b')); document.body.append(ghost); if (kind === 'sample') for (const q of n) { const r = document.getElementById('r-' + q); if (r) r.classList.add('dragged'); } if (kind === 'pad') document.querySelectorAll(`[data-pad="${id}"]`).forEach((q) => q.classList.add('dragged'));
        const box = kind === 'folder' ? $('folders') : $('list'); tick = setInterval(() => { if (scroll) { box.scrollTop += scroll; aim(...last); } }, 16);
      }
      ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 10}px)`; const r = (kind === 'folder' ? $('folders') : $('list')).getBoundingClientRect(); scroll = ev.clientX > r.left && ev.clientX < r.right ? (ev.clientY < r.top + 36 ? -9 : ev.clientY > r.bottom - 36 ? 9 : 0) : 0; if (!due) due = requestAnimationFrame(look);
    };
    const look = () => { due = 0; aim(...last); };
    const end = (drop) => {
      if (due) { cancelAnimationFrame(due); look(); }
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); clearInterval(tick); if (!ghost) { if (drop) click(); return; }
      ghost.remove(); drag = null; document.body.classList.remove('dragging'); document.querySelectorAll('.dragged').forEach((n) => n.classList.remove('dragged')); clear(); if (!drop || !to) return;
      if (kind === 'folder') { attempt(() => draft.moveFolder(id, to.before, to.parent)); if (to.parent) closed.delete(to.parent); render(); return; }
      if (to.pad !== undefined) { if (kind === 'pad') { movePad(id, to.pad, both); } else putOn(ids(), to.pad); return; }
      const n = ids(), away = n.some((q) => draft.sample(q).folder !== to.folder); draft.move(n, to.folder, to.before); render(); if (away && view !== null) undoable(`${n.length === 1 ? 'Moved' : `${num(n.length)} moved`} to ${fname(draft.folder(to.folder))}.`);
    };
    const up = () => end(true), cancel = () => end(false), key = (ev) => { if (ev.key === 'Escape' && ghost) { ev.preventDefault(); ev.stopPropagation(); end(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true);
  }
  $('list').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,input')) return; const row = e.target.closest('.row'); if (!row) { if (e.button === 0 && !e.target.closest('.empty') && e.offsetX < $('list').clientWidth) { sel.clear(); cursor = null; paintSelection(); renderEditor(); highlightPads(); } return; }
    const id = row.dataset.id, many = e.ctrlKey || e.metaKey ? 'toggle' : e.shiftKey ? 'range' : null; if (e.button === 2) { if (!sel.has(id)) select(id); return; } if (e.button !== 0) return; $('list').focus({ preventScroll: true });
    if (picking && !many) { press(e, 'sample', id, () => putOn([id], activePad)); return; }
    if (many) { picking = false; select(id, many); return; } const was = sel.has(id); if (!was) select(id, 'one', true); press(e, 'sample', id, () => { if (was) select(id, 'one', true); });
  });
  $('list').addEventListener('dblclick', (e) => { const row = e.target.closest('.row'); if (!row || e.target.closest('button,input') || locked()) return; if (e.target.closest('.chip')) { $('info').querySelector('.screen input').focus(); return; } rename(row.dataset.id); });
  $('list').addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.row'); if (!row || e.target.closest('input')) return; e.preventDefault(); if (!locked()) sampleMenu(row.dataset.id, { x: e.clientX, y: e.clientY });
  });
  function sampleMenu(id, at) {
    if (!sel.has(id)) select(id);
    const ids = [...sel], one = ids.length === 1;
    menu(at, [{ label: 'Play', icon: 'play', hint: 'Space', off: !one || !canPlay(draft.sample(ids[0])), fn: () => play(ids[0]) }, { label: 'Rename', icon: 'pencil', hint: 'F2', off: !one, fn: () => rename(ids[0]) }, { label: 'Move to…', icon: 'move', fn: () => moveMenu(at, ids) }, { label: 'Put on a pad…', icon: 'grid', off: !padsOpen(), fn: () => padMenu(at, ids) }, null, { label: one ? 'Delete' : `Delete ${num(ids.length)} samples`, icon: 'trash', hint: 'Del', danger: true, fn: () => remove(ids) }]);
  }
  $('folders').addEventListener('pointerdown', (e) => { const f = e.target.closest('[data-folder]'); if (f && !e.target.closest('.twist')) press(e, 'folder', f.dataset.folder, () => {}); });

  let over = 0, into = null, nest = null, onto = null;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  function aimFiles(e) {
    document.querySelectorAll('.into').forEach((n) => n.classList.remove('into')); into = onto = null; if (document.body.dataset.screen !== 'app') return; const n = document.elementFromPoint(e.clientX, e.clientY), p = n && padsOpen() && n.closest('[data-pad]'), f = n && n.closest('#folders [data-folder], #list [data-folder]'); into = f ? f.dataset.folder : view; nest = f && f.closest('#folders') ? into : view;
    if (f && f.closest('#folders')) f.classList.add('into'); const c = into && draft.folder(into); if (p) { onto = +p.dataset.pad; document.querySelectorAll(`[data-pad="${onto}"]`).forEach((q) => q.classList.add('into')); } $('drop-hint').textContent = p ? `Drop to put it on pad ${P6.padName(onto)}` : c ? `Drop to add to ${fname(c)}` : 'Drop to add';
  }
  addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); over += 1; document.body.classList.add('filing'); $('drop-hint').hidden = false; aimFiles(e); });
  const outFiles = () => { over = 0; document.body.classList.remove('filing'); $('drop-hint').hidden = true; document.querySelectorAll('.into').forEach((n) => n.classList.remove('into')); };
  addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; over -= 1; if (over <= 0) outFiles(); });
  let spot = null; addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const was = spot; spot = { clientX: e.clientX, clientY: e.clientY }; if (!was) requestAnimationFrame(() => { const p = spot; spot = null; if (over > 0) aimFiles(p); }); });
  addEventListener('drop', async (e) => { if (!hasFiles(e)) return; e.preventDefault(); aimFiles(e); const o = { folder: into, parent: nest, ...(onto === null ? {} : { pad: onto }) }, only = e.dataTransfer.files; outFiles(); if (only.length === 1 && /\.zip$/i.test(only[0].name)) { restore(only[0]); return; } try { await addFiles(await Files.dropped(e.dataTransfer.items), o); } catch (x) { toast(x.message, { kind: 'bad' }); } });

  addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'app' || UI.menuOpen() || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, t = document.activeElement, typing = t && t.tagName === 'INPUT' && t.type !== 'range';
    if (ctrl && k === 's') { e.preventDefault(); if (typing) t.blur(); save(); return; } if (ctrl && k === 'f') { e.preventDefault(); if (page !== 'samples') setPage('samples'); $('q').focus(); $('q').select(); return; }
    if (picking && k === 'enter' && t === $('q') && shown()[0]) { e.preventDefault(); putOn([shown()[0].id],activePad); return; }
    if (k === 'escape' && (picking || placing)) { stopPicking(); renderPads(); return; }
    if (typing) { if (t === $('q')) { if (k === 'escape') { if (query) clearSearch(); else t.blur(); } if ((k === 'arrowdown' || k === 'enter') && shown()[0]) { e.preventDefault(); $('list').focus(); select(shown()[0].id, 'one', true); } } return; }
    if (ctrl && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; } if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
    if (t && t.tagName === 'BUTTON' && (k === ' ' || k === 'enter') && !(mode === 'pads' && k === ' ' && t.dataset.pad !== undefined)) return;
    if (t.closest('button') && [' ', 'enter'].includes(k)) return;
    if (mode === 'pads') { if ((k === 'delete' || k === 'backspace') && t.dataset.pad !== undefined) { emptyPad(+t.dataset.pad); return; } if (k === ' ' && !e.repeat && padView.ready) { e.preventDefault(); live.play(true, live.chop); addEventListener('keyup', () => live.play(false, live.chop), { once: true }); } else if (k === ' ') e.preventDefault(); else if ((k === 'delete' || k === 'backspace') && page === 'pad' && live.mode === 2 && !(t && t.dataset.pad !== undefined)) { e.preventDefault(); padView.erase(); } else if (k === 'escape' && review) { review = false; renderIsland(); } return; }
    const l = shown(); if (ctrl && k === 'a') { e.preventDefault(); selectAll(); return; } if (ctrl || e.altKey) return;
    const step = { arrowdown: 1, arrowup: -1, pagedown: 10, pageup: -10, home: -1e6, end: 1e6 }[k];
    if (step && l.length) { e.preventDefault(); const i = l.findIndex((x) => x.id === cursor), n = l[i < 0 ? (step > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, i + step))].id; select(n, e.shiftKey ? 'range' : 'one', true); reveal(n); } else if (k === ' ') { e.preventDefault(); if (playing || fetching) hush(); else if (cursor) play(cursor); }
    else if ((k === 'f2' || k === 'enter') && cursor && sel.size) { e.preventDefault(); rename(cursor); } else if (k === 'delete' || k === 'backspace') { e.preventDefault(); if (t && t.dataset.pad !== undefined) emptyPad(+t.dataset.pad); else remove([...sel]); } else if (k === 'escape') { if (query) clearSearch(); else if (review) { review = false; renderIsland(); } else { sel.clear(); paintSelection(); renderEditor(); highlightPads(); } }
  });
  function search(value) {
    query = value.trim().toLowerCase();
    const visible = new Set(shown().map((x) => x.id));
    if ([...sel].some((id) => !visible.has(id))) {
      for (const id of sel) if (!visible.has(id)) sel.delete(id);
      if (!visible.has(cursor)) cursor = anchor = sel.values().next().value || null;
      renderEditor();
      highlightPads();
    }
    renderTitle();
    renderFolders();
    $('q-clear').hidden = !query;
    renderList();
    renderAssignment();
    mark();
    showLoad();
    $('list').scrollTop = 0;
  }
  const clearSearch = () => { $('q').value = ''; search(''); };
  addEventListener('pointerdown', (e) => { const t = document.activeElement; if (t && t.classList.contains('field') && !t.parentElement.contains(e.target)) t.blur(); }, true);

  let tidying = false, retry = null, hello = null, connecting = false, chances = 0;
  let follows = null;

  const padKeys = () => draft.base.pads.map((p) => (!p ? '' : p.id === Draft.OUT ? null : Draft.contentKey(draft.items.get(p.id).dev))), padsChanged = (was) => padKeys().flatMap((k, i) => (k === null || k !== was[i] ? [i] : []));
  function setState(n) {
    const first = !state, old = state, was = padKeys(), r = old && n.raw === old.raw ? { added: [], removed: [] } : draft.load(n), changed = first || r.added.length || r.removed.length || ['catalog', 'phrases', 'pads'].some((k) => n.info[k] !== old.info[k]); state = n; if (first) return true;
    if (!n.info.push || demo) { if (follows !== n.info.pad && n.info.pad !== null && live.idle && mode === 'pads') openPad(n.info.pad); follows = n.info.pad; }
    if (changed && !saving) { live.forget(padsChanged(was)); if (mode === 'pads') live.read().catch(() => {}); setTimeout(learn, 0); }
    if (r.added.length) toast(r.added.length === 1 ? `New on the P-6: “${r.added[0].name}”.` : `${num(r.added.length)} new samples on the P-6.`); if (r.removed.length && !saving) toast(r.removed.length === 1 ? `“${r.removed[0].name}” was deleted on the P-6.` : `${num(r.removed.length)} samples were deleted on the P-6.`);
    return changed;
  }
  const HELLO = {
    idle: { title: 'Connect your P-6', text: 'Connect your Roland P-6 over USB and turn it on to organize samples, trim audio and set up pads.', button: 'Connect over USB' },
    search: { title: 'Looking for the P-6', text: 'Allow MIDI access if the browser asks.' },
    read: { title: 'Reading the P-6', text: '0 %' },
    choose: { title: 'Choose your P-6', text: 'Select the groovebox’s MIDI port.' },
    bad: { title: 'Not connected', button: 'Try again' },
    fresh: { title: 'Set up the pool', text: 'This P-6 doesn’t have the pool yet. Setting it up deletes all its samples and clears the 48 pads. Patterns stay, but they make no sound until you put samples on the pads.', button: 'Set up the pool' },
  };
  function greet(kind, text, extra) {
    const o = HELLO[kind];
    hello = kind;
    document.body.dataset.screen = kind === 'fresh' ? 'fresh' : 'hello';
    $('hello').dataset.step = kind;
    $('connection-text').textContent = ({ search: 'Searching', read: 'Connected', fresh: 'Connected', choose: 'Choose port' })[kind] || 'Not connected';
    $('hello').dataset.bank = { bad: 0, fresh: 1, search: 2, choose: 2, read: 4 }[kind] ?? 3;
    $('hello-title').textContent = o.title;
    $('hello-text').textContent = text || o.text;
    const actions = [];
    if (o.button) actions.push(h('button', { type: 'button', class: 'bb k1 big', onclick: kind === 'fresh' ? format : () => connect() }, icon(kind === 'fresh' ? 'alert' : 'usb'), o.button));
    if (extra) actions.push(extra);
    if (['idle', 'bad', 'choose'].includes(kind)) {
      actions.push(h('button', { type: 'button', id: 'preview', class: 'bb big', onclick: preview }, 'Try without a P-6'));
    }
    $('hello-act').replaceChildren(...actions);
  }

  let demo = false;
  let opening = false; const script = (src) => new Promise((ok, no) => { const e = h('script', { src }); e.onload = ok; e.onerror = () => no(new Error('Couldn’t load the demo sounds')); document.head.append(e); });
  async function preview() {
    if (state || link || connecting || opening) return;
    if (typeof demoKit === 'undefined') { opening = true; try { await script('kit.js'); } catch (e) { toast(e.message + '.', { kind: 'bad' }); return; } finally { opening = false; } if (state || link || connecting) return; }
    demo = true; live.seen.set(Params.EFFECTS, Uint8Array.from({ length: 17 }, (_, n) => (n === 1 ? 14 : Params.FX[n][4])));
    clearTimeout(retry);
    if (midi) midi.onstatechange = null;
    const kit = kitState();
    setState(kit.data);
    draft.now.samples.forEach((x, i) => {
      const src = lend(x, kit.sounds[i]);
      Sounds.known.set(devKey(x), src.peaks);
    });
    document.body.dataset.screen = 'app';
    document.body.classList.add('demo');
    hello = null;
    render(); setPage('pad', 0);
    if (queued.length) { const files = queued; queued = []; addFiles(files); }
  }
  async function leavePreview() {
    if (reading) return toast('Wait for the import to finish.');
    if (pending().count && !await UI.confirm({ title: 'Leave the demo?', text: 'This session’s changes are discarded. Your original files stay as they are.', yes: 'Leave the demo', danger: true })) return;
    removeEventListener('beforeunload', warnBeforeLeaving);
    if (location.hash === '#demo') location.hash = '';
    location.reload();
  }
  function help() {
    const dialog = h('dialog', { class: 'ask guide', 'aria-labelledby': 'guide-title' });
    const close = h('button', { type: 'button', class: 'ib', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
    const topics = demo ? [
      ['Demo mode', 'Import your files, trim them and assign pads. Changes are lost when you leave. The demo approximates pitch, volume, pan, envelope and filter. The full effects and granular synthesis need the P-6.'],
    ] : [
      ['USB connection', 'Open the app in Chrome or Edge. Use a USB data cable and turn on the P-6. Close other programs that use its MIDI port and allow MIDI access in the browser.'],
      ['Library and backups', 'Create or restore a backup from the connection menu. Review your changes before saving them to the P-6. Pad settings are heard live.'],
    ];
    topics.push(['Samples and pads', 'All 48 pads are always at the top. In Samples, drag files or folders to the list, and a sample to its pad. Dropping a pad on another swaps them; with Ctrl it copies. Double-click a name, or its four-character name, to change it. Press + to send a sample to the next free pad. Select several with Ctrl or Shift.']);
    topics.push(['Pad and Granular', 'Drag the points on the graphs and the two mixer dots. Drag numbers sideways; with Shift, finer. Click a number to type it and double-click to reset it. On the waveform, the mouse wheel zooms.']);
    topics.push(['Granular', 'Granular uses a sample from a pad. Click Change sample to choose from pads already saved on the P-6. Click the waveform or the play button to listen. On the P-6, use WRITE, Ptn to save the settings and sample selection with the pattern.']);
    topics.push(['LFO', 'Choose Filter or Pan, Vol for tremolo, or Pitch for vibrato. Retrig restarts the waveform with each note. Turn on Sync to choose a note value at the pattern tempo. With Sync off, the rate is in hertz. Depth sets how far the value moves from the knob setting. Cutoff modulation requires the filter to be on. Pan modulation requires Random pan to be off. All hits and chops on the pad share the same LFO.']);
    topics.push(['LazyChop', 'Next to the pad name you choose whether settings go to all chops or only to the selected one. A hollow dot next to a setting means it isn’t the same on every chop. The part that plays and the Mixer block always belong to each chop; EQ and overdrive, to the whole pad. The Mixer screen moves all chops together and keeps their balance.']);
    topics.push(['Mixer', 'The box on the strip marks the pads you see: drag it to move and stretch its edges to zoom. The mouse wheel works too, and Ctrl with the wheel zooms. Delay, Reverb and Master are always visible on the right; click an effect’s name to see all its settings. Peak shows the highest point of the waveform and tells you if something clips: a pad with overdrive has a lower peak than another one that sounds just as loud. Loudness shows how loud each pad sounds: to match two pads, move their faders until the number at the top is the same. The number resets when you change a setting of the pad. Master shows the mix before the P-6’s volume knob, so it doesn’t change when you turn your headphones up or down; below it is what really comes out, after the knob.']);
    dialog.append(close, h('h2', { id: 'guide-title' }, 'Expanded help'),
      ...topics.flatMap(([t, p]) => [h('h3', {}, t), h('p', {}, p)]),
      h('h3', {}, 'Keyboard shortcuts'),
      ...[['Ctrl F','Search'], ['↑ ↓','Browse samples'], ['Space','Play or stop'], ['F2','Rename'], ['Ctrl Z / Ctrl Y','Undo or redo'], ['Esc','Cancel or clear the selection'], ...(!demo ? [['Ctrl S','Save to the P-6']] : [])].map(([key, t]) => h('div', {}, t, h('kbd', {}, key))));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  function offline(text) {
    clearInterval(timer); clearTimeout(retry); if (link) link.close(); if (input) input.onmidimessage = null; link = input = port = null; tidying = false;
    if (chances > 0) { chances -= 1; retry = setTimeout(() => connect(), 2000); if (state) render(); return; }
    if (state) { render(); if (text) toast(text, { kind: 'bad' }); } else greet('bad', text); $('status').blur();
  }
  async function refresh(first) {
    if (busy || looking || !link || saving || drag) return; if (first) busy = true; else looking = true; const l = link; let next = null;
    try {
      const n = await l.state(first ? null : state, first ? (a, b) => { const t = $('hello-text'); if (hello === 'read') t.textContent = `${Math.round(a / b * 100)} %`; } : undefined); if (l !== link) return; misses = 0;
      if (n.info.tidy === 3) { offline('The P-6’s memory failed while joining its free space. Turn it off and on: it will carry on where it was.'); return; }
      if (n.info.tidy) { if (state) { tidying = true; render(); } else $('hello-text').textContent = `The P-6 is compacting storage… ${n.info.percent}%. Don’t turn it off.`; next = first; return; }
      if (n.info.pool === 2) { state = null; greet('fresh'); return; }
      if (n.info.pool !== 1) { if (first) { $('hello-text').textContent = 'The P-6 is starting up…'; next = true; } return; }
      const was = tidying; tidying = false; chances = 0; if (first) failure = null; const changed = setState(n); if (first || document.body.dataset.screen !== 'app') { document.body.dataset.screen = 'app';  hello = null; Sounds.tidy(new Set(n.samples.map(Draft.contentKey))); }
      if (first && !draft.past.length && n.info.pad >= 0 && n.info.pad < 48) focusPad(n.info.pad);
      if (changed || was || first) render(); if (first) { follows = n.info.pad; if (mode === 'pads') { if (!editsPads()) setMode('samples'); else setTimeout(() => live.read().catch(() => {}), 0); } await booted; startGather(); live.forget(); renewed = -1e9; heads.clear(); setTimeout(() => { subscribe(); learn(); }, 0); if (mode === 'samples' && !sel.size) {
        const firstPad = draft.now.pads[n.info.pad] ? n.info.pad : draft.now.pads.findIndex(Boolean);
        if (firstPad >= 0) focusPad(firstPad);
        if (firstPad >= 0 && editsPads() && !gather) setPage('pad', firstPad);
        else if (draft.now.samples.length) go(padOf(activePad)?.id || draft.now.samples[0].id);
      } } else runGather(); if (queued.length) { const q = queued; queued = []; setTimeout(() => addFiles(q), 0); }
    } catch (e) {
      if (l !== link) return; misses += 1; if (first) offline(e.message === 'The P-6 isn’t responding' ? 'The P-6 isn’t responding. Check that no other program is using it and that it has the Expanded firmware installed.' : e.message + '.'); else if (misses >= 3) offline('The connection to the P-6 was lost. Your changes are still here.');
    } finally { if (first) busy = false; else looking = false; }
    if (next && link) retry = setTimeout(() => refresh(true), 700);
  }
  const isP6 = (p) => /\bP-?6\b/i.test(p.name);
  async function connect(chosen) {
    if (demo || link || connecting) return; connecting = true; if (state) renderIsland(); const tell = (t) => { if (state) toast(t, { kind: 'bad' }); else greet('bad', t); };
    try {
      if (!navigator.requestMIDIAccess) { tell('This browser can’t talk to MIDI devices. Open this page in Chrome or Edge.'); return; }
      if (!state) greet('search'); try { midi = midi || await navigator.requestMIDIAccess({ sysex: true }); } catch (e) { tell('MIDI access is needed. Allow it next to the address bar and try again.'); return; }
      midi.onstatechange = (e) => { const p = e.port; if (link && p.state === 'disconnected' && (p.id === port.id || p.id === input.id)) { chances = 0; offline('The P-6 was disconnected. Your changes are still here.'); } else if (!link && p.state === 'connected' && isP6(p)) { clearTimeout(retry); chances = 5; retry = setTimeout(() => connect(), 900); } };
      const outs = [...midi.outputs.values()], ins = [...midi.inputs.values()], mine = outs.filter(isP6), out = chosen || (mine.length === 1 ? mine[0] : null);
      if (!outs.length) { tell('No MIDI device found. Check the cable and turn on the P-6 normally: it will connect by itself.'); return; }
      if (!out) { if (state) { toast('Can’t find the P-6. Check the cable and that it’s turned on.', { kind: 'bad' }); return; } greet('choose', null, h('div', { class: 'ports' }, outs.map((o) => h('button', { type: 'button', class: 'bb', onclick: () => connect(o) }, icon('plug'), o.name)))); return; }
      const inn = ins.find((i) => i.name === out.name) || ins.find(isP6); if (!inn) { tell('The P-6 only shows up halfway. Unplug the USB cable, plug it back in and try again.'); return; }
      try { await out.open(); await inn.open(); } catch (e) { tell('Another program is using the P-6. Close it and try again.'); return; }
      port = out; input = inn; const l = link = new U.Link((m) => out.send(m), { careful: /Mac/.test(navigator.platform) }); l.news = news; l.loud = loudNews; levels = null; live.seen.delete(Params.EFFECTS); inn.onmidimessage = (e) => l.receive(e.data, e.timeStamp || performance.now()); misses = 0; if (!state) greet('read');
    } finally { connecting = false; if (state && !link) renderIsland(); }
    while (busy || looking) await sleep(20); await refresh(true); clearInterval(timer); if (link) timer = setInterval(() => { if (!document.hidden && document.body.dataset.screen === 'app') refresh(false); }, 1500);
  }
  async function format() {
    if (!await UI.confirm({ title: 'Set up the pool?', text: ['All samples on the P-6 are deleted and the 48 pads are cleared.', 'This can’t be undone.'], yes: 'Delete all and set up', danger: true })) return;
    while (busy || looking) await sleep(20); if (!link) return; busy = true; greet('read', 'Setting up the pool. Don’t turn off the P-6.'); let ok = false; try { await link.format(); ok = true; } catch (e) { console.error(e); greet('fresh'); toast(e.message + '.', { kind: 'bad' }); try { await link.end(); } catch (x) {  } } finally { busy = false; } if (ok) await refresh(true);
  }
  async function measure() {
    if (saving || !link) return; while (busy || looking) await sleep(20); if (!link) return; busy = true; const l = link, t = toast('Measuring the connection…', { keep: true });
    try { const d = await l.download(), u = await l.upload(l.limits.portion * 4, l.limits.data, (a, b) => t.text(`Measuring the connection… ${Math.round(a / b * 100)}%`)); if (!u.ok) throw new Error('Some data was lost on the way. Try another cable or USB port'); toast(`Upload: ${num(u.speed / 1024)} KB/s, download: ${num(d.speed / 1024)} KB/s. A 10 s mono sample takes about ${span(882000 / u.speed)}.`); } catch (e) { if (l === link) toast(e.message + '.', { kind: 'bad' }); } finally { busy = false; t.close(); }
  }

  const settledPads = () => { if (tuned.size || effectsWas) toast('First save or discard the pad settings you changed.'); return !tuned.size && !effectsWas; };
  async function backup() {
    if (saving || copying || !hear() || !settledPads()) return; const n = draft.diff().count, me = copying = { stop: false }; if (fetching) fetching.stop = true; let note = null;
    const l = link, halt = () => me.stop || l !== link; while (busy || looking) await sleep(20); if (halt()) { copying = null; return; } busy = true;
    try {
      note = toast('Making the backup…', { keep: true, action: 'Cancel', fn: () => { me.stop = true; } }); setState(await l.state(state)); const at = state, date = new Date(), zip = Backup.start({ folders: at.folders.map((name, i) => ({ name, parent: at.parents[i] })), date, pack: (b) => new Blob([b]) }), total = at.samples.reduce((a, s) => a + s.len * s.chs, 0); let bytes = 0;
      for (const s of at.samples) {
        const key = Draft.contentKey(s); let snd = await Sounds.recall(key); if (!snd || P6.crc32(snd.pcm) !== s.crc) { snd = await l.sound(s, (k) => note.text(`Backup: ${Math.floor((bytes + k) / total * 100)}%`), halt, true); await Sounds.remember(key, snd); }
        if (halt()) throw Object.assign(new Error('Cancelled'), { cancelled: true }); bytes += s.len * s.chs; note.text(`Backup: ${Math.floor(bytes / total * 100)}%`); zip.add({ ...s, pcm: snd.pcm });
      }
      await l.end(true);
      const set = await Sync.settingsOf(l, at.info), now = await l.info(); if (now.catalog !== at.info.catalog || now.phrases !== at.info.phrases || now.pads !== at.info.pads) throw new Error('The P-6 changed during the backup. Make it again');
      const parts = zip.end(at.pads.map((p, i) => (p === null || p < 0 ? null : { sample: p, settings: Sync.bundle(set[i]) })));
      const url = URL.createObjectURL(new Blob(parts, { type: 'application/zip' })), a = h('a', { href: url, download: `Expanded backup ${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}.zip` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      note.close(); toast(`Backup saved to Downloads: ${plural(at.samples.length, 'sample')} and ${plural(at.pads.filter((p) => p !== null && p >= 0).length, 'pad')}.${n ? ` It doesn’t include ${n === 1 ? 'the unsaved change' : `the ${num(n)} unsaved changes`}.` : ''}`);
    } catch (e) { if (note) note.close(); if (!e.cancelled) { console.error(e); toast(e.message.replace(/\.$/, '') + '.', { kind: 'bad' }); } } finally { copying = null; busy = false; render(); }
  }
  async function restore(file) {
    if (demo) return toast('Leave the demo and connect the P-6 to restore a backup.');
    if (locked() || !state || !settledPads()) return; if (!state.info.full) { toast('Restoring a backup needs the Expanded firmware.', { kind: 'bad' }); return; } const note = toast('Opening the backup…', { keep: true }); let b;
    try { b = await Backup.read(new Uint8Array(await file.arrayBuffer()), (k, n) => note.text(`Checking the backup: ${num(k)} of ${num(n)}`)); } catch (e) { toast(e.message.replace(/\.$/, '') + '.', { kind: 'bad' }); return; } finally { note.close(); }
    const pads = b.pads.filter(Boolean).length, day = b.date.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }), extra = draft.diff().count; if (!await UI.confirm({ title: `Restore the backup from ${day}?`, text: [`It has ${plural(b.samples.length, 'sample')} in ${plural(b.folders.length, 'folder')} and ${plural(pads, 'pad')}. Anything not in it is removed from the P-6${extra ? ', including your unsaved changes' : ''}.`, 'Nothing changes yet: you can review it before saving.'], yes: 'Restore' }) || locked() || !state) return;
    b.samples.forEach((x) => { x.file = new File([x.wav], x.name + '.wav', { type: 'audio/wav' }); x.peaks = Sounds.peaksOf(Sounds.channels(x)); delete x.wav; });
    draft.replace(b); view = null; query = $('q').value = ''; sel.clear(); cursor = anchor = null; render(); if (draft.diff().count) undoable('Backup restored. Save it to the P-6 whenever you like.'); else toast('The P-6 already matches that backup.');
  }

  for (const b of document.querySelectorAll('.help')) { b.prepend(icon('help')); b.onclick = help; }
  for (const [id, i] of [['undo', 'undo'], ['redo', 'redo'], ['listen', 'listen'], ['add-dir', 'folderPlus'], ['q-clear', 'close']]) $(id).append(icon(i)); $('add').append(icon('plus'), 'Import'); $('search').prepend(icon('search'));
  $('undo').onclick = undo; $('redo').onclick = redo; $('listen').onclick = () => { remember({ listen: !prefs.listen }); if (!prefs.listen) Sounds.stop(); renderTop(); };
  $('new-folder').prepend(icon('plus'));
  $('new-folder').onclick = () => makeFolder(null);
  const switches = document.querySelectorAll('.theme-switch');
  function applyTheme() {
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light';
    for (const button of switches) {
      button.setAttribute('aria-checked', String(prefs.dark));
      button.title = prefs.dark ? 'Light theme' : 'Dark theme';
    }
  }
  function toggleTheme() {
    remember({ dark: !prefs.dark });
    applyTheme();
  }
  for (const button of switches) {
    button.append(icon('sun'), icon('theme'));
    button.onclick = toggleTheme;
  }
  applyTheme();
  const shade = () => ({ label: prefs.dark ? 'Light theme' : 'Dark theme', icon: 'theme', fn: toggleTheme });
  $('q').oninput = () => search($('q').value); $('q-clear').onclick = () => { clearSearch(); $('q').focus(); };
  $('add').onclick = () => chooseFiles($('add')); $('files').onchange = (e) => addFiles([...e.target.files].map((file) => ({ file, path: [] })), { folder: target });
  $('add-dir').onclick = () => { $('dir').value = ''; $('dir').click(); }; $('dir').onchange = (e) => addFiles([...e.target.files].map((file) => ({ file, path: file.webkitRelativePath.split('/').slice(0, -1) })), { parent: view });
  $('status').onclick = () => demo ? menu($('status'), ['Temporary session', shade(), { label: 'Leave the demo', icon: 'close', fn: leavePreview }]) : menu($('status'), link ? [{ label: 'Make a backup', icon: 'save', off: locked() || !hear() || !!copying || !draft.base.samples.length, fn: backup }, { label: 'Restore a backup…', icon: 'restore', off: locked() || !full(), fn: () => { $('zip').value = ''; $('zip').click(); } }, null, gather ? { label: 'Stop fetching audio', icon: 'close', fn: stopGather } : { label: 'Fetch all audio', icon: 'listen', off: locked() || !hear() || !missing().length, fn: startGather }, { label: 'Measure the speed', icon: 'gauge', off: locked(), fn: measure }, null, shade()] : [{ label: 'Reconnect', icon: 'plug', fn: () => connect() }, null, shade()]);
  $('zip').onchange = (e) => { if (e.target.files[0]) restore(e.target.files[0]); };
  function warnBeforeLeaving(e) { if (saving || copying || pending().count) e.preventDefault(); }
  addEventListener('beforeunload', warnBeforeLeaving);
  showPage('samples'); greet('idle'); booted.then(() => { if (state) render(); let due = 0; return Sounds.renew(() => { if (!due) due = setTimeout(() => { due = 0; if (state) { renderList(); renderPads(); } }, 300); }); });
  if (location.hash === '#demo') preview();
  else if (navigator.permissions) navigator.permissions.query({ name: 'midi', sysex: true }).then((p) => { if (p.state === 'granted') connect(); }).catch(() => {});
})();