/* Reads dropped files and folders. */
(function (root) {
  'use strict';
  let ctx = null;
  const audio = () => (ctx = ctx || new AudioContext({ sampleRate: P6.RATE }));
  const isAudio = (n) => /\.(wav|aiff?|flac|mp3|ogg|m4a)$/i.test(n) && !n.startsWith('.');

  async function open(file) {
    const b = await audio().decodeAudioData(await file.arrayBuffer()), ch = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
    return ch.length === 2 && ch[0].every((v, i) => v === ch[1][i]) ? [ch[0]] : ch;
  }

  async function convert(ch, rate, mono, from = P6.RATE) {
    if (ch.length === 2 && mono) ch = [ch[0].map((v, i) => (v + ch[1][i]) / 2)];
    if (rate === from) return ch;
    const src = new AudioBuffer({ numberOfChannels: ch.length, length: ch[0].length, sampleRate: from });
    ch.forEach((x, i) => src.copyToChannel(x, i));
    const off = new OfflineAudioContext(ch.length, Math.max(1, Math.round(ch[0].length * rate / from)), rate), n = off.createBufferSource();
    n.buffer = src; n.connect(off.destination); n.start(); const b = await off.startRendering();
    return Array.from({ length: ch.length }, (_, i) => b.getChannelData(i));
  }
  const load = async (file, rate, mono) => convert(await open(file), rate, mono);

  async function walkHandle(h, path, out) {
    if (h.kind === 'file') { if (isAudio(h.name)) out.push({ file: await h.getFile(), path }); } else for await (const x of h.values()) await walkHandle(x, [...path, h.name], out);
  }
  async function walkEntry(e, path, out) {
    if (e.isFile) { out.push({ file: await new Promise((r, j) => e.file(r, j)), path }); return; }
    const rd = e.createReader();
    for (;;) { const part = await new Promise((r, j) => rd.readEntries(r, j)); if (!part.length) break; for (const x of part) await walkEntry(x, [...path, e.name], out); }
  }
  async function dropped(items) {
    const roots = [...items].filter((i) => i.kind === 'file').map((i) => ({
      file: i.getAsFile(), entry: i.webkitGetAsEntry ? i.webkitGetAsEntry() : null,
      handle: i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null }));
    const out = [];
    for (const r of roots) {
      const h = await r.handle;
      if (h) await walkHandle(h, [], out);
      else if (r.entry && r.entry.isDirectory) {
        try { await walkEntry(r.entry, [], out); } catch (e) { throw new Error('The browser doesn’t allow dropping folders here. Use the “Import folder” button.'); }
      } else if (r.file) out.push({ file: r.file, path: [] });
    }
    return out;
  }

  function unwrap(items) {
    const deep = items.filter((x) => x.path.length), first = deep.length ? deep[0].path : []; let skip = 0;
    while (deep.length === items.length && skip + 1 < first.length && deep.every((x) => x.path.length > skip + 1 && x.path[skip] === first[skip] && x.path[skip + 1] === first[skip + 1])) skip += 1;
    return items.map((x) => ({ ...x, path: x.path.slice(skip) }));
  }
  root.Files = { open, convert, load, dropped, unwrap, isAudio };
})(self);
