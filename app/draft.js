/* Unsaved changes, with undo and redo. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.Draft = factory(root.P6);
})(typeof self !== 'undefined' ? self : this, function (P6) {
  'use strict';
  const RATES = [44100, 22050, 14700, 11025], HISTORY = 200, SHORTEST = 220, REC = 'REC ', OUT = '?', EMPTY = () => Array(P6.PADS).fill(null);
  const contentKey = (d) => `${d.crc}-${d.len}-${d.chs}-${d.rate}`;
  const copy = (s) => ({ folders: s.folders.map((f) => ({ ...f })), samples: s.samples.map((x) => ({ ...x })), pads: s.pads.map((p) => p && { ...p }) });

  function prune(m) { const has = new Set(m.samples.map((s) => s.id)); m.pads = m.pads.map((p) => (p && (p.id === OUT || has.has(p.id)) ? p : null)); }

  function arrange(m) {
    const ids = new Set(m.folders.map((f) => f.id)), out = []; for (const f of m.folders) if (!ids.has(f.parent)) f.parent = null;
    const visit = (p) => { for (const f of m.folders) if (f.parent === p) { out.push(f); visit(f.id); } }; visit(null); m.folders = out;
  }
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

  const list = Array.isArray, alike = (a, b) => a === b || (list(a) && list(b) && a.length === b.length && a.every((x, i) => x === b[i]));
  function equal(a, b) { if (a === b) return true; if (!a || !b) return false; for (const k in a) if (!alike(a[k], b[k])) return false; for (const k in b) if (!(k in a) && b[k] !== undefined) return false; return true; }

  function share(next, prev) {
    let still = true; for (const k of ['folders', 'samples', 'pads']) {
      const was = k === 'pads' ? null : new Map(prev[k].map((x) => [x.id, x])); let all = next[k].length === prev[k].length;
      next[k].forEach((x, i) => { const o = was ? was.get(x.id) : prev.pads[i]; if (o !== undefined && equal(x, o)) next[k][i] = o; if (next[k][i] !== prev[k][i]) all = false; }); if (all) next[k] = prev[k]; else still = false;
    }
    return still;
  }

  function suggest(name) {
    const t = P6.ascii(name).toUpperCase().trim(), all = t.replace(/[^A-Z0-9-]/g, '').replace(/^-+/, ''), num = /(?:^|\D)0*(\d{1,2})$/.exec(t);
    const word = all.replace(/\d+$/, '');
    if (!num || !word) return all.slice(0, 4) || 'SMP';
    return word.slice(0, 4 - num[1].length) + num[1];
  }

  function follows(code, name) {
    const c = code.trim(), stem = c.replace(/\d+$/, '');
    return [suggest(name), P6.code4(name.replace(/\s/g, '')).trim()].some((x) => x === c || (stem && stem !== c && x.startsWith(stem)));
  }

  class Draft {
    constructor() { this.items = new Map(); this.indexes = new WeakMap(); this.base = this.now = { folders: [], samples: [], pads: EMPTY() }; this.kept = null;  this.past = []; this.future = []; this.ids = 0; this.order = []; }
    id(kind) { this.ids += 1; return kind + this.ids; }

    index(snap) {
      if (snap !== this.now && snap !== this.base) return null; let x = this.indexes.get(snap); if (x) return x;
      const group = (l, key) => { const m = new Map(); for (const y of l) { const g = m.get(y[key]); if (g) g.push(y); else m.set(y[key], [y]); } return m; }, ids = (l) => { const m = new Map(); for (const y of l) if (!m.has(y.id)) m.set(y.id, y); return m; };
      x = { folder: ids(snap.folders), sample: ids(snap.samples), inside: group(snap.samples, 'folder'), kids: group(snap.folders, 'parent') }; this.indexes.set(snap, x); return x;
    }
    folder(id, snap = this.now) { const x = this.index(snap); return x ? x.folder.get(id) : snap.folders.find((f) => f.id === id); }
    sample(id, snap = this.now) { const x = this.index(snap); return x ? x.sample.get(id) : snap.samples.find((s) => s.id === id); }
    inFolder(id, snap = this.now) { const x = this.index(snap); return x ? (x.inside.get(id) || []).slice() : snap.samples.filter((s) => s.folder === id); }
    children(id, snap = this.now) { const x = this.index(snap); return x ? (x.kids.get(id) || []).slice() : snap.folders.filter((f) => f.parent === id); }

    subtree(id, snap = this.now) { const s = new Set([id]); for (const f of snap.folders) if (s.has(f.parent)) s.add(f.id); return s; }

    path(id, snap = this.now) { const out = []; for (let f = this.folder(id, snap); f; f = this.folder(f.parent, snap)) out.unshift(f); return out; }

    listed(snap = this.now) { return snap.folders.flatMap((f) => this.inFolder(f.id, snap)); }
    isNew(id) { return !this.items.get(id).dev; }

    shape(s) {
      const { dev, src } = this.items.get(s.id);
      if (dev) return { chs: dev.chs, rate: dev.rate, len: dev.len, pages: P6.pages(dev) };
      const chs = s.mono ? 1 : src.chs, len = this.length(s, s.rate);
      return { chs, rate: s.rate, len, pages: P6.pages({ chs, len }) };
    }
    frames(s) { return s.cut ? s.cut[1] - s.cut[0] : this.items.get(s.id).src.frames; }
    length(s, rate) { const { dev, src } = this.items.get(s.id); if (dev) return rate === dev.rate ? dev.len : 2 * Math.max(1, Math.round(dev.len / 2 * rate / dev.rate)); const { exact } = src; return exact && !s.cut && exact.rate === rate ? exact.len : 2 * Math.max(1, Math.round(this.frames(s) * rate / P6.RATE)); }

    offers(s, rate) { const { dev, src } = this.items.get(s.id), top = dev || src.exact; return !(top && rate > top.rate) && this.fits(s, rate); }
    chs(id) { const { dev, src } = this.items.get(id); return (dev || src).chs; }
    fits(s, rate = s.rate) { return this.length(s, rate) <= P6.MAX_BYTES; }

    edit(label, fn) {
      const next = copy(this.now), r = fn(next); arrange(next); prune(next);
      if (share(next, this.now)) return r;
      this.past.push({ snap: this.now, label }); if (this.past.length > HISTORY) this.past.shift();
      this.future = []; this.now = next; return r;
    }

    note(label, live) { this.past.push({ snap: this.now, label, live }); if (this.past.length > HISTORY) this.past.shift(); this.future = []; return live; }
    undo() { const p = this.past.pop(); if (!p) return null; this.future.push({ snap: this.now, label: p.label, live: p.live }); this.now = p.snap; return p.label; }
    redo() { const p = this.future.pop(); if (!p) return null; this.past.push({ snap: this.now, label: p.label, live: p.live }); this.now = p.snap; return p.label; }
    discard() { this.kept = null; this.edit('discard the changes', (m) => { Object.assign(m, copy(this.base)); }); }
    forget() { this.past = []; this.future = []; }

    release() {
      const has = new Set(), seen = new Set(), out = []; for (const { samples } of [this.base, this.now, ...this.past.map((p) => p.snap), ...this.future.map((p) => p.snap)]) if (!seen.has(samples)) { seen.add(samples); for (const s of samples) { has.add(s.id); if (s.of) has.add(s.of); } }
      for (const [id, x] of this.items) if (x.src && !has.has(id)) { x.src = null; out.push(id); } return out;
    }

    folderNamed(m, name, parent = null) {
      const c = P6.code4(name); let f = m.folders.find((x) => x.name === c && (x.parent === parent || c === REC));
      if (!f) {
        if (m.folders.length >= P6.MAX_FOLDERS) throw new Error(`The P-6 takes ${P6.MAX_FOLDERS} folders`);
        f = { id: this.id('f'), name: c, parent }; m.folders.push(f);
      }
      return f;
    }

    free(name, parent, except) {
      const c = P6.code4(name); if (!c.trim()) throw new Error('Type a name with letters or digits');
      if (this.now.folders.some((f) => f.id !== except && f.name === c && (f.parent === parent || c === REC))) throw new Error(`There is already a folder called ${c.trim()}${c === REC || parent === null ? '' : ' there'}`);
      return c;
    }
    addFolder(name, parent = null) {
      this.free(name, parent); return this.edit('create the folder', (m) => this.folderNamed(m, name, parent).id);
    }
    renameFolder(id, name) {
      const c = this.free(name, this.folder(id).parent, id);
      this.edit('rename the folder', (m) => { this.folder(id, m).name = c; });
    }
    removeFolder(id) {
      const gone = this.subtree(id); if (this.now.folders.length === gone.size) throw new Error('At least one folder has to stay');
      this.edit('delete the folder', (m) => { m.folders = m.folders.filter((f) => !gone.has(f.id)); m.samples = m.samples.filter((s) => !gone.has(s.folder)); });
    }

    moveFolder(id, before = null, parent = before ? this.folder(before).parent : null) {
      if (id === before) return; if (this.subtree(id).has(parent)) throw new Error('A folder can’t go inside itself');
      this.free(this.folder(id).name, parent, id);
      this.edit('move the folder', (m) => {
        const f = this.folder(id, m); f.parent = parent; m.folders = m.folders.filter((x) => x !== f);
        const at = before === null ? m.folders.length : m.folders.findIndex((x) => x.id === before); m.folders.splice(at < 0 ? m.folders.length : at, 0, f);
      });
    }
    rename(id, name) {
      const n = P6.ascii(name).trim().slice(0, 16); if (!n) return;
      this.edit('rename', (m) => {
        const s = this.sample(id, m); if (s.name === n) return;
        if (follows(s.code, s.name)) s.code = P6.uniqueCode(m, s.folder, suggest(n), s);
        s.name = n;
      });
    }
    setCode(id, code) {
      if (!P6.code4(code).trim()) return;
      this.edit('rename', (m) => { const s = this.sample(id, m); if (P6.code4(code) !== s.code) s.code = P6.uniqueCode(m, s.folder, code, s); });
    }
    remove(ids) { const gone = new Set(ids); this.edit(gone.size === 1 ? 'delete 1 sample' : `delete ${gone.size} samples`, (m) => { m.samples = m.samples.filter((s) => !gone.has(s.id)); }); }

    restore(id) {
      const old = this.sample(id, this.base); if (!old || this.sample(id) || this.now.samples.some((s) => s.of === id)) return;
      this.edit('restore', (m) => {
        const back = (id) => {
          const was = this.folder(id, this.base), here = this.folder(id, m); if (here) return here; const parent = was.parent && back(was.parent).id, twin = m.folders.find((x) => x.name === was.name && (x.parent === parent || was.name === REC));
          if (twin) return twin; const f = { ...was, parent }; m.folders.push(f); return f;
        };
        const f = back(old.folder);
        const s = { ...old, folder: f.id }; s.code = P6.uniqueCode(m, f.id, s.code, null);
        const order = this.inFolder(old.folder, this.base).map((x) => x.id), after = new Set(order.slice(order.indexOf(id) + 1));
        const at = m.samples.findIndex((x) => x.folder === f.id && after.has(x.id)); m.samples.splice(at < 0 ? m.samples.length : at, 0, s);
        this.base.pads.forEach((p, i) => { if (p && p.id === id && !m.pads[i]) m.pads[i] = { ...p }; });
      });
    }
    move(ids, folder, before = null) {
      const some = new Set(ids); if (some.has(before)) return;
      this.edit(some.size === 1 ? 'move 1 sample' : `move ${some.size} samples`, (m) => {
        const list = this.listed(m).filter((s) => some.has(s.id)); m.samples = m.samples.filter((s) => !some.has(s.id));
        for (const s of list) if (s.folder !== folder) { s.code = P6.uniqueCode({ samples: [...m.samples, ...list.filter((x) => x !== s)] }, folder, s.code, s); s.folder = folder; }
        const at = before === null ? m.samples.length : m.samples.findIndex((s) => s.id === before); m.samples.splice(at < 0 ? m.samples.length : at, 0, ...list);
      });
    }
    sortFolder(id) {
      this.edit('sort the folder', (m) => {
        const list = this.inFolder(id, m).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }));
        m.samples = [...m.samples.filter((s) => s.folder !== id), ...list];
      });
    }

    add(list) {
      return this.edit(list.length === 1 ? 'add 1 sample' : `add ${list.length} samples`, (m) => {
        const made = new Map(), out = [];
        for (const x of list) {
          let f = (x.folder && this.folder(x.folder, m)) || null, key = f ? f.id : '';
          for (const from of x.path && x.path.length ? x.path : f ? [] : ['NEW']) {
            key += '/' + from; const c = P6.code4(suggest(from)), parent = f && f.id;
            if (!made.has(key)) made.set(key, [...made.values()].some((y) => y.name === c && y.parent === parent) ? this.folderNamed(m, this.freeName(m, c, parent), parent) : this.folderNamed(m, c, parent));
            f = made.get(key);
          }
          const id = this.id('s'), name = P6.ascii(x.name).trim().slice(0, 16) || 'SAMPLE'; this.items.set(id, { id, dev: null, src: x.src });
          m.samples.push({ id, folder: f.id, name, code: P6.uniqueCode(m, f.id, suggest(x.name), null), rate: x.rate, mono: x.mono || x.src.chs === 1, cut: null }); out.push(id);
        }
        return out;
      });
    }
    freeName(m, c, parent = null) { const t = c.trim(); for (let n = 2; ; n += 1) { const x = (t.slice(0, 4 - String(n).length) + n).padEnd(4); if (!m.folders.some((f) => f.name === x && f.parent === parent)) return x; } }

    setQuality(ids, { rate, mono }, opened) {
      return this.edit('change the quality', (m) => {
        const to = this.swap(m, opened), some = new Set(ids.map((id) => to.get(id) || id));
        for (const s of m.samples) {
          if (!some.has(s.id) || !this.isNew(s.id)) continue;
          if (rate !== undefined) s.rate = RATES.find((r) => r <= rate && this.offers(s, r)) || s.rate;
          if (mono !== undefined) s.mono = mono || this.items.get(s.id).src.chs === 1;
        }
        return this.unswap(m, to);
      });
    }

    swap(m, opened = []) {
      const to = new Map();
      for (const [id, src] of opened) {
        const s = this.sample(id, m); if (!s || this.isNew(id)) continue; const n = this.id('s'); this.items.set(n, { id: n, dev: null, src, of: id });
        s.id = n; s.of = id; to.set(id, n); m.pads = m.pads.map((p) => (p && p.id === id ? { ...p, id: n } : p));
      }
      return to;
    }

    original(s, snap = this.now) { return (s.of && !this.sample(s.of, snap) && this.sample(s.of, this.base)) || null; }
    back(m, s, to) {
      const id = s.id, o = this.sample(s.of, this.base); m.pads = m.pads.map((p) => (p && p.id === id ? { ...p, id: o.id } : p)); Object.assign(s, { id: o.id, rate: o.rate, mono: o.mono, cut: null }); delete s.of;
      for (const [a, b] of to) if (b === id) to.set(a, o.id); to.set(id, o.id);
    }
    unswap(m, to) { for (const s of m.samples) { const o = this.original(s, m); if (o && !s.cut && s.rate === o.rate && s.mono === o.mono) this.back(m, s, to); } return to; }

    revert(id) { return this.edit('back to the original', (m) => { const to = new Map(), s = this.sample(id, m); if (this.original(s, m)) this.back(m, s, to); return to; }); }

    twin(s) { const { of } = this.items.get(s.id), o = of && this.isNew(s.id) && !s.of && this.sample(of); return (o && this.sample(of, this.base) && o) || null; }
    attach(id) {
      this.edit('replace the original', (m) => {
        const s = this.sample(id, m), t = this.twin(this.sample(id)); if (!t) return; const o = this.sample(t.id, m); m.samples = m.samples.filter((x) => x !== s); m.samples.splice(m.samples.indexOf(o), 1, s);
        Object.assign(s, { of: o.id, folder: o.folder, name: o.name, code: o.code }); m.pads = m.pads.map((p) => (p && p.id === o.id ? { ...p, id } : p));
      });
    }

    heir(id) { if (this.sample(id)) return id; const { of = id } = this.items.get(id) || {}, s = this.sample(of) || this.now.samples.find((x) => x.of === of); return s ? s.id : null; }

    detach(id) {
      this.edit('keep it as a copy', (m) => {
        const s = this.sample(id, m), o = s && this.original(s, m); if (!o) return; delete s.of; const f = this.folder(o.folder, m) ? o.folder : s.folder, was = { ...o, folder: f };
        m.samples.splice(m.samples.indexOf(s), 0, was); was.code = P6.uniqueCode({ samples: m.samples.filter((x) => x !== s) }, f, o.code, was); s.code = P6.uniqueCode(m, s.folder, s.code, s);
        m.pads = m.pads.map((p, i) => (p && p.id === id && this.base.pads[i] && this.base.pads[i].id === o.id ? { ...this.base.pads[i] } : p));
      });
    }

    setCut(cuts, opened) {
      return this.edit(cuts.length === 1 ? 'trim' : `trim ${cuts.length} samples`, (m) => {
        const now = this.swap(m, opened), to = new Map(cuts.map(([id, c]) => [now.get(id) || id, c]));
        for (const s of m.samples) {
          if (!to.has(s.id) || !this.isNew(s.id)) continue; const n = this.items.get(s.id).src.frames, c = to.get(s.id); if (!c) { s.cut = null; continue; }
          const a = Math.max(0, Math.min(n - SHORTEST, Math.round(c[0]))), b = Math.min(n, Math.max(a + SHORTEST, Math.round(c[1]))); s.cut = a <= 0 && b >= n ? null : [Math.max(0, a), b];
        }
        return this.unswap(m, now);
      });
    }

    assign(ids, pad) {
      const list = ids.slice(0, P6.PADS - pad); this.edit(list.length === 1 ? `change pad ${P6.padName(pad)}` : `change ${list.length} pads`, (m) => { list.forEach((id, k) => { const was = m.pads[pad + k]; if (!was || was.id !== id) m.pads[pad + k] = { id, set: null }; }); });
      return list.length;
    }

    movePad(from, to, both = false) {
      const p = this.now.pads[from], q = this.now.pads[to]; if (from === to || !p || p.id === OUT || (q && q.id === OUT && !both)) return;
      const at = (x, i, j) => { const set = x.set === null ? i : x.set; return { id: x.id, set: set === j ? null : set }; };
      this.edit(both ? 'copy the pad' : q ? 'swap the pads' : 'move the pad', (m) => { m.pads[to] = at(p, from, to); if (!both) m.pads[from] = q ? at(q, to, from) : null; });
    }
    clearPads(pads) { this.edit(pads.length === 1 ? `clear pad ${P6.padName(pads[0])}` : `clear ${pads.length} pads`, (m) => { for (const i of pads) m.pads[i] = null; }); }
    padsOf(id, snap = this.now) { return snap.pads.flatMap((p, i) => (p && p.id === id ? [i] : [])); }

    replace(b) {
      this.edit('restore the backup', (m) => {
        const left = new Map(); for (const s of this.base.samples) { const k = contentKey(this.items.get(s.id).dev); left.set(k, [...(left.get(k) || []), s]); }
        const old = this.base.folders.slice(), folders = [], ids = []; b.folders.forEach((f) => { const parent = f.parent >= 0 ? folders[f.parent].id : null, name = P6.code4(f.name), k = old.findIndex((x) => x.name === name && x.parent === parent); folders.push({ id: k < 0 ? this.id('f') : old.splice(k, 1)[0].id, name, parent }); });
        m.samples = b.samples.map((x) => {
          const same = left.get(contentKey(x)) || [], n = Math.max(0, same.findIndex((s) => s.name === x.name)), was = same.splice(n, 1)[0], id = was ? was.id : this.id('s');
          if (!was) this.items.set(id, { id, dev: null, src: { file: x.file, frames: Math.max(1, Math.round(x.len / 2 * P6.RATE / x.rate)), chs: x.chs, peaks: x.peaks, exact: { chs: x.chs, rate: x.rate, len: x.len, crc: x.crc, pcm: x.pcm } } });
          ids.push(id); return { id, folder: folders[x.folder].id, name: x.name, code: x.code, rate: x.rate, mono: x.chs === 1, cut: null };
        });
        m.folders = folders; m.pads = b.pads.map((p) => p && { id: ids[p.sample], set: p.settings });
      });
    }

    diff() {
      const was = new Map(this.base.samples.map((s) => [s.id, s])), is = new Map(this.now.samples.map((s) => [s.id, s]));
      const wasF = new Map(this.base.folders.map((f) => [f.id, f])), isF = new Map(this.now.folders.map((f) => [f.id, f]));
      const swapped = new Set(this.now.samples.filter((s) => this.original(s)).map((s) => s.of)), d = { added: [], edited: [], removed: [], renamed: [], moved: [], sorted: [], pads: [], folders: { added: [], removed: [], renamed: [], moved: [], sorted: [] } };
      for (const s of this.listed()) {
        const o = was.get(s.id); if (!o) { if (swapped.has(s.of)) d.edited.push({ s, from: was.get(s.of) }); else d.added.push(s); continue; }
        if (o.folder !== s.folder) d.moved.push({ s, from: wasF.get(o.folder) });
        if (o.name !== s.name || (o.code !== s.code && o.folder === s.folder)) d.renamed.push({ s, from: o });
      }
      for (const s of this.listed(this.base)) if (!is.has(s.id) && !swapped.has(s.id)) d.removed.push(s);
      for (const f of this.now.folders) {
        const o = wasF.get(f.id); if (!o) { d.folders.added.push(f); continue; }
        if (o.name !== f.name) d.folders.renamed.push({ f, from: o }); if (o.parent !== f.parent) d.folders.moved.push({ f, from: o.parent });
        const a = this.inFolder(f.id, this.base).map((s) => s.id).filter((i) => is.has(i) && is.get(i).folder === f.id), b = this.inFolder(f.id).map((s) => s.id).filter((i) => was.has(i) && was.get(i).folder === f.id);
        if (a.join() !== b.join()) d.sorted.push(f);
      }
      for (const f of this.base.folders) if (!isF.has(f.id)) d.folders.removed.push(f);
      for (const p of [null, ...this.now.folders.map((f) => f.id)]) {
        const both = (snap, other) => this.children(p, snap).map((f) => f.id).filter((i) => other.has(i) && other.get(i).parent === p).join(); if (both(this.base, isF) !== both(this.now, wasF)) d.folders.sorted.push(p);
      }
      this.now.pads.forEach((p, i) => { const o = this.base.pads[i]; if (same(p, o) || (!p && !is.has(o.id) && !swapped.has(o.id) && o.id !== OUT) || (p && o && p.set === null && swapped.has(o.id) && is.get(p.id) && is.get(p.id).of === o.id)) return; d.pads.push({ i, from: o, to: p }); });
      d.count = d.pads.length + d.added.length + d.edited.length + d.removed.length + d.renamed.length + d.moved.length + d.sorted.length + d.folders.added.length + d.folders.removed.length + d.folders.renamed.length + d.folders.moved.length + d.folders.sorted.length;
      return d;
    }

    load(state) {
      const old = this.base, name = (s) => (this.folder(s.folder, old) || this.folder(s.folder)).name, found = new Map(), inBase = new Set(old.samples.map((s) => s.id));
      const devOf = (s) => this.items.get(s.id).dev || this.items.get(s.id).sent;
      const sent = this.now.samples.filter((s) => !inBase.has(s.id) && devOf(s)), free = new Set([...old.samples, ...sent]);
      const where = (s) => state.folders[s.folder];
      const passes = [
        (d, s) => devOf(s).top === d.top, (d, s) => s.name === d.name && s.code === d.code && name(s) === where(d), (d, s) => inBase.has(s.id)];
      const byContent = new Map(); for (const s of free) { const k = contentKey(devOf(s)); byContent.set(k, [...(byContent.get(k) || []), s]); }
      for (const test of passes) for (const d of state.samples) {
        if (found.has(d)) continue;
        const s = (byContent.get(contentKey(d)) || []).find((x) => free.has(x) && test(d, x));
        if (s) { found.set(d, s); free.delete(s); }
      }
      const left = old.folders.slice(), folders = [], parents = state.parents || [];
      state.folders.forEach((n, i) => { const parent = parents[i] >= 0 ? folders[parents[i]].id : null, k = left.findIndex((f) => f.name === n && f.parent === parent); folders.push(k < 0 ? { id: this.id('f'), name: n, parent } : left.splice(k, 1)[0]); });
      const added = [], next = { folders, samples: [], pads: EMPTY() };
      for (const d of state.samples) {
        const { name: n, code, folder, ...dev } = d, s = found.get(d), id = s ? s.id : this.id('s');
        if (s) Object.assign(this.items.get(id), { dev, sent: null }); else this.items.set(id, { id, dev, src: null });
        const x = { id, folder: folders[folder].id, name: n, code, rate: dev.rate, mono: dev.chs === 1, cut: null }; next.samples.push(x); if (!s) added.push(x);
      }
      this.order = next.samples.map((s) => s.id);
      (state.pads || []).forEach((p, i) => { next.pads[i] = p === null ? null : { id: p < 0 ? OUT : next.samples[p].id, set: null }; });
      if (same(old, next)) return { added: [], removed: [] };
      const lost = [...free].filter((s) => inBase.has(s.id)), gone = new Set(lost.map((s) => s.id)), clean = same(this.now, old), had = new Set(old.folders.map((f) => f.id)), has = new Set(folders.map((f) => f.id));
      const adapt = (snap) => {
        const m = copy(snap); m.samples = m.samples.filter((s) => !gone.has(s.id));
        m.folders = m.folders.filter((f) => !had.has(f.id) || has.has(f.id) || [...this.subtree(f.id, m)].some((i) => !had.has(i) || m.samples.some((s) => s.folder === i)));
        for (const f of folders) if (!had.has(f.id) && !m.folders.some((x) => x.id === f.id)) { const twin = m.folders.find((x) => x.name === f.name && x.parent === f.parent); if (twin) { m.samples.forEach((s) => { if (s.folder === twin.id) s.folder = f.id; }); m.folders.forEach((x) => { if (x.parent === twin.id) x.parent = f.id; }); twin.id = f.id; } else m.folders.push({ ...f }); }
        for (const x of added) {
          if (!m.folders.some((f) => f.id === x.folder)) m.folders.push({ ...folders.find((f) => f.id === x.folder) });
          const clash = m.samples.find((s) => s.folder === x.folder && s.code === x.code); m.samples.push({ ...x });
          if (clash) clash.code = P6.uniqueCode(m, clash.folder, clash.code, clash);
        }
        for (const s of m.samples) this.plain(s); arrange(m); m.pads = m.pads.map((p, i) => (same(p, old.pads[i]) ? next.pads[i] && { ...next.pads[i] } : p)); prune(m); return m;
      };
      this.base = next;
      for (const p of [...this.past, ...this.future]) p.snap = adapt(p.snap);
      this.now = clean ? next : adapt(this.now);
      return { added, removed: lost };
    }

    ready(snap = this.now, gone = new Set()) {
      return { folders: snap.folders, samples: this.listed(snap).flatMap((s) => { if (this.items.get(s.id).dev) return [this.plain({ ...s })]; const o = !gone.has(s.id) && this.original(s, snap); return o ? [{ ...o, folder: s.folder, name: s.name, code: s.code }] : []; }) };
    }

    plain(s) { const { dev } = this.items.get(s.id); if (dev) { s.rate = dev.rate; s.mono = dev.chs === 1; s.cut = null; delete s.of; } return s; }
    catalog(ready) {
      const at = new Map(ready.folders.map((f, i) => [f.id, i]));
      return { folders: ready.folders.map((f) => f.name), parents: ready.folders.map((f) => (f.parent === null ? -1 : at.get(f.parent))), samples: ready.samples.map((s) => ({ ...this.items.get(s.id).dev, name: s.name, code: s.code, folder: at.get(s.folder) })) };
    }

    settle(ready) { const { pads } = this.base; this.forget(); this.now = copy(this.now); this.now.samples.forEach((s) => this.plain(s)); this.base = { folders: ready.folders.map((f) => ({ ...f })), samples: ready.samples.map((s) => ({ ...s })), pads: pads.map((p) => p && { ...p }) }; prune(this.base); this.order = ready.samples.map((s) => s.id); }

    settlePads(pads) { this.forget(); this.now = copy(this.now); this.base = copy(this.base); for (const i of pads) { const p = this.now.pads[i]; if (p && p.id !== OUT) p.set = null; this.base.pads[i] = p && { ...p }; } }
  }
  return Object.assign(Draft, { RATES, SHORTEST, OUT, suggest, follows, contentKey, same });
});
