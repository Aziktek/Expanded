/* Builds the modified firmware from the official P6_UPD.BIN that each person brings. Works in browsers and in Node.
 * patch.js only holds the differences (XOR) between the two files: they are useless without the official one, and no keys are needed. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Installer = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const sha = async (b) => hex(await crypto.subtle.digest('SHA-256', b));
  const bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

  /* If it is Roland's ZIP, take P6_UPD.BIN out of it. */
  async function unzip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.length); let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e -= 1;
    if (e < 0) throw new Error('The ZIP is damaged. Download it again.');
    let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n; n -= 1) {
      const len = v.getUint16(p + 28, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + len));
      if (/(^|\/)P6_UPD\.BIN$/i.test(name) && !name.startsWith('__MACOSX')) {
        const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), h = v.getUint32(p + 42, true), at = h + 30 + v.getUint16(h + 26, true) + v.getUint16(h + 28, true), data = b.subarray(at, at + size);
        if (v.getUint32(p + 24, true) !== 1966080 || ![0, 8].includes(how)) throw new Error('Unsupported P-6 ZIP. Choose the original 1.02 file.');
        return how === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }
      p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    throw new Error('That ZIP doesn’t contain P6_UPD.BIN.');
  }

  /* Returns the new file, or fails with an explanation. Checks the hash of what goes in and what comes out. */
  async function create(input, patch) {
    if (typeof crypto === 'undefined' || !crypto.subtle) throw new Error('This browser can’t check the file. Open the page over https, in Chrome, Edge or Firefox.');
    let b = input; if (b[0] === 0x50 && b[1] === 0x4b) b = await unzip(b);
    const was = await sha(b);
    if (was === patch.after) throw new Error(`That file already is version ${patch.version}. Roland’s original is needed here.`);
    if (was !== patch.before) throw new Error('That file isn’t Roland’s original 1.02 update for the P-6. Nothing was created.');
    const out = new Uint8Array(b), d = bytes(patch.data); let i = 0, at = 0;
    const number = () => { let n = 0, k = 0, x; do { x = d[i++]; n += (x & 127) * 2 ** k; k += 7; } while (x & 128); return n; };
    while (i < d.length) { at += number(); for (let n = number(); n; n -= 1) out[at++] ^= d[i++]; }
    if (await sha(out) !== patch.after) throw new Error('The new file isn’t right. Don’t install it; reload the page and try again.');
    return out;
  }
  return { create };
});
