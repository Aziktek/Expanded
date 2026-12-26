/* Demo mode, without a P-6. */
function kitState() {
  const names = [['Deep Kick','KICK'], ['Snare Snap','SNAR'], ['Closed Hat','CHH1'], ['Clap','CLAP'], ['Floor Tom','TOM1'], ['Open Hat','OHH1']];
  const sounds = [];
  let top = P6.FLAG;
  const samples = demoKit.map((data, i) => {
    const pcm = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const { chs, rate, len, used, crc } = P6.fromPcm({ pcm, len: pcm.length, chs: 1, rate: P6.RATE });
    const [name, code] = names[i], sample = { top, name, code, folder: 0, chs, rate, len, used, crc };
    top += P6.pages(sample);
    sounds.push({ ...sample, pcm });
    return sample;
  });
  return { sounds, data: { folders: ['DEMO'], samples, pads: samples.map((_, i) => i),
    info: { full: true, edit: true, pad: 0 }, raw: { phrases: new Uint8Array(P6.PADS * 24) } } };
}

function PreviewPads({ origin, sample, shape, channels }) {
  const P = Params, C = P.C, records = new Map();
  function get(i) {
    const x = sample(i);
    const frames = x ? shape(x).len / 2 : 1;
    const key = i + '/' + origin(i) + '/' + (x ? x.id : '-') + '/' + frames;
    if (!records.has(key)) {
      const rec = new Uint8Array(i === 48 ? P.GRAN_SIZE : P.RECORD);
      const img = new Uint8Array(C.SIZE), table = P.table(i);
      for (const [n, spec] of Object.entries(table)) P.put(table, rec, n, spec[4]);
      if (i !== 48) {

        if (i < 6 && x) {
          const values = { 14:2, 15:65, 16:28, 17:70, 20:i ? 5 : 14, 22:1,
            23:126, 24:160, 25:92, 27:1, 28:212, 29:48, 32:32, 38:12, 39:32 };
          for (const [n,v] of Object.entries(values)) P.put(table,rec,n,v);
        }
        P.setPart(rec, 0, frames, true);
        img[C.USED] = 1;
        img.set(rec.subarray(0, C.OWN), C.BASE);
        P.entry(img, 0).set(rec.subarray(0, C.OWN));
      }
      records.set(key, { rec, img });
    }
    return records.get(key);
  }
  function select(rec, img, k) {
    P.entry(img, img[C.SEL]).set(rec.subarray(1, C.OWN), 1);
    img[C.SEL] = k;
    rec.set(P.entry(img, k).subarray(1, C.OWN), 1);
  }
  let ctx, src, serial = 0, now = null;
  function stop() {
    serial++;
    if (src) { src.stop(); src = null; } now = null;
  }
  const api = {
    snapshot(i) {
      const { rec, img } = get(i);
      return { rec:rec.slice(), img:img.slice() };
    },
    place(i, value) { Object.assign(get(i), value); },
    record: async (i) => get(i).rec.slice(),
    recordsOf: async (first, count) => { const o = new Uint8Array(count * 72); for (let k = 0; k < count; k += 1) if (sample(first + k)) o.set(get(first + k).rec, k * 72); return o; },
    chops: async (i) => get(i).img.slice(),
    async setChops(i, img) {
      const r = get(i);
      r.img = img.slice();
      r.rec.set(P.entry(img, img[C.SEL]).subarray(1, C.OWN), 1);
    },
    async set(i, chop, changes) {
      if (i === Params.EFFECTS) return;
      const { rec, img } = get(i);
      if (chop !== null && img[C.MODE]) select(rec, img, chop);
      for (const [n, value] of changes) {
        if (n !== P.MODE) { P.put(P.table(i), rec, n, value); continue; }
        if (img[C.MODE]) {
          P.entry(img, img[C.SEL]).set(rec.subarray(1, C.OWN), 1);
          rec.set(img.subarray(C.BASE+1, C.BASE+C.OWN), 1);
        } else img.set(rec.subarray(0, C.OWN), C.BASE);
        const mode = value & 255;
        img[C.MODE] = +(mode === 2);
        rec[54] = mode === 1 ? value >> 8 : 1;
        if (mode === 1) img[C.NORM] = rec[54];
        if (mode === 2) {
          if (P.used(img).length === 1) P.entry(img,0).set(rec.subarray(0, C.OWN));
          rec.set(P.entry(img,img[C.SEL]).subarray(1, C.OWN), 1);
        }
      }
    },

    async play(i, chop, on) {
      const { rec, img } = get(i), gran = i === 48;
      const v = (n) => P.get(P.table(i), rec, n);
      if (!on) { if (gran || v(1) || v(2)) stop(); return; }
      stop();
      const ticket = serial, x = sample(gran ? v(0) : i);
      if (!x) return;
      ctx ||= new AudioContext();
      await ctx.resume();
      const ch = await channels(x);
      if (ticket !== serial || !ch) return;
      let start = gran ? v(1) : v(4), end = start + (gran ? v(3) : v(5));
      if (!gran && !img[C.MODE] && rec[54] > 1 && chop !== null) {
        const points = P.equal(start, end - start, rec[54]);
        start = points[chop]; end = points[chop+1] || end;
      }
      end = Math.min(end, ch[0].length);
      if (!(end > start)) return;
      const buffer = ctx.createBuffer(ch.length, end-start, x.rate);
      ch.forEach((a,k) => {
        const part = a.slice(start,end);
        if (!gran && v(3)) part.reverse();
        buffer.copyToChannel(part,k);
      });
      const node = src = ctx.createBufferSource();
      node.buffer = buffer;
      node.detune.value = v(gran ? 9 : 7)*100 + v(gran ? 10 : 8);
      node.loop = !gran && !!v(2);
      if (node.loop) node.loopStart = Math.max(0, buffer.duration - v(6)/x.rate);
      const gain = ctx.createGain(), pan = ctx.createStereoPanner();
      const level = v(gran ? 29 : 34)/100;
      pan.pan.value = (v(gran ? 31 : 36)-64)/64;
      const env = gran ? 16 : 21;
      if (v(gran ? 28 : 33)) {
        const now = ctx.currentTime, attack = v(env+1)/1000, decay = v(env+2)/1000;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(level, now + attack);
        gain.gain.linearRampToValueAtTime(level * v(env+3)/255, now + attack + decay);
      } else gain.gain.value = level;
      const filter = ctx.createBiquadFilter(), index = gran ? 22 : 27;
      filter.type = ['allpass','lowpass','bandpass','highpass','peaking'][v(index)];
      filter.frequency.value = 25 * Math.pow(800, v(index+1)/255);
      filter.Q.value = 0.6 + v(index+2)/32;
      filter.gain.value = 6;
      node.connect(filter).connect(gain).connect(pan).connect(ctx.destination);
      node.onended = () => { if (src === node) { src = null; now = null; } };
      node.start();
      now = { pad: i, t0: ctx.currentTime, from: start, to: end, speed: x.rate * Math.pow(2, node.detune.value / 1200), back: !gran && !!v(3), size: node.loop ? Math.min(end - start, v(6) || end - start) : 0 };
      api.started();
      if (node.loop) node.stop(ctx.currentTime + 12);
    },
    started() {},

    where() {
      if (!now) return null;
      const long = now.to - now.from; let d = Math.max(0, ctx.currentTime - now.t0 - (ctx.outputLatency || 0)) * now.speed;
      if (d > long) d = now.size ? long - now.size + (d - long) % now.size : long;
      return { pad: now.pad, pos: now.back ? now.to - d : now.from + d, speed: (now.back ? -1 : 1) * now.speed / 1000, run: now };
    },
    stop, reset() { stop(); records.clear(); }
  };
  return api;
}
