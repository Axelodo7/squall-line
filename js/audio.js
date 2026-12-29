// Squall Line: sound.
// The effects are recordings made for this game with ElevenLabs, kept in sfx/. Each is trimmed and levelled as it loads (see
// CUTS), then placed in the world when it plays: later and duller with distance, left or right of the camera, with a valley
// echo. Engines and passing jets are loops whose pitch follows the Doppler effect. A background worker also builds a plain
// version of every sound from the physics of the real thing, which plays if a recording cannot be loaded.
(() => {
  'use strict';
  const SL = window.SL = window.SL || {};

  /* ---------- the workshop: runs in a worker, sends back raw samples ---------- */
  function bakeMain(send) {
    const SR = 44100, TAU = Math.PI * 2;
    let seed = 7; const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const rnd = (a, b) => a + (b - a) * R(), N = s => Math.floor(s * SR), buf = s => new Float32Array(N(s));
    const fill = (s, f) => { const b = buf(s); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); return b; };
    const white = s => fill(s, () => R() * 2 - 1);
    const pink = s => { let a = 0, b = 0, c = 0; return fill(s, () => { const w = R() * 2 - 1; a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; return (a + b + c + w * .1848) * .22; }); };
    const brown = s => { let v = 0; return fill(s, () => { v = v * .9975 + (R() * 2 - 1) * .07; return v; }); };
    // state-variable filter; the cutoff may be a number or a function of time
    const filt = (x, mode, f, q) => {
      let a = 0, b = 0, g = 0; const k = 1 / (q || .707), fn = typeof f === 'function';
      for (let i = 0; i < x.length; i++) {
        if (i === 0 || (fn && (i & 31) === 0)) g = Math.tan(Math.PI * Math.min(.45, Math.max(8, fn ? f(i / SR) : f) / SR));
        const h = (x[i] - a * (k + g) - b) / (1 + g * (g + k)), bp = g * h + a, lp = g * bp + b; a = g * h + bp; b = g * bp + lp; x[i] = mode === 'lp' ? lp : mode === 'hp' ? h : bp * k;
      } return x; };
    const shape = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i / SR); return x; };
    const drive = (x, k) => { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; };
    const mix = (d, s, g, at) => { const o = N(at || 0); for (let i = 0; i < s.length && i + o < d.length; i++) if (i + o >= 0) d[i + o] += s[i] * g; return d; };
    const norm = (x, p) => { let m = 1e-9, e = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= p / m; const n = Math.min(x.length, 500); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; };
    const ad = (a, d) => t => t < a ? t / a : Math.exp(-(t - a) / d);
    // Friedlander wave: the pressure trace of a real blast, a sharp rise that falls through zero into a softer pull
    const blast = (T, b) => fill(T * 6, t => (1 - t / T) * Math.exp(-b * t / T));
    // the N-shaped wave left by a body moving faster than sound
    const nwave = T => fill(T * 1.3, t => t < T ? (1 - 2 * t / T) * Math.min(1, t / .0012) : -Math.exp(-(t - T) / .002) * .9);
    const sweep = (s, f, env) => { let p = 0; return fill(s, t => { p += TAU * f(t) / SR; return Math.sin(p) * env(t); }); };
    const ring = (s, fs, decay) => { const ph = fs.map(() => rnd(0, TAU)); return fill(s, t => { let v = 0; for (let i = 0; i < fs.length; i++) v += Math.sin(TAU * fs[i] * t + ph[i]) * Math.exp(-t / (decay / (1 + i * .55))) / (1 + i * .45); return v; }); };
    const bits = (s, rate, lo, hi) => { const d = buf(s); let t = 0; while (t < s) { t += -Math.log(1 - R() * .999) / Math.max(.5, rate(t)); const f = rnd(lo, hi), g = rnd(.2, 1) ** 2; mix(d, fill(rnd(.004, .02), u => Math.sin(TAU * f * u) * Math.exp(-u * 330) * (.5 + R())), g, t); } return d; };
    const loop = (x, fade) => { const n = N(fade), out = x.slice(0, x.length - n); for (let i = 0; i < n; i++) { const k = i / n; out[i] = out[i] * Math.sqrt(k) + x[x.length - n + i] * Math.sqrt(1 - k); } let m = 1e-9; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= .9 / m; return out; };
    const give = (name, ...ch) => send({ name, ch });

    const boom = () => { const d = buf(4.4), k = rnd(.85, 1.2);
      mix(d, blast(.006 * k, 1.3), 1.1); mix(d, blast(.028 * k, 1.1), .9, .002);
      mix(d, drive(shape(filt(white(2.2), 'lp', t => 260 + 7200 * Math.exp(-t * 7 / k)), ad(.002, .3 * k)), 2.4), .85);
      mix(d, sweep(2, t => 27 + 58 * Math.exp(-t * 6), ad(.004, .55 * k)), .95);
      mix(d, shape(filt(brown(4.2), 'lp', t => 90 + 330 * Math.exp(-t * 1.4)), t => ad(.06, 1.05)(t) * (.75 + .25 * Math.sin(t * 9 + k * 5))), 1.5);
      for (let i = 0; i < 4; i++) mix(d, shape(filt(white(.4), 'lp', rnd(500, 1500)), ad(.002, .06)), rnd(.12, .34), rnd(.12, .75));
      mix(d, bits(3, t => 130 * Math.exp(-t * 1.5), 700, 3800), .22, .1); return norm(drive(norm(d, 1), 1.9), .97); };
    const gun = () => { const d = buf(.34); mix(d, blast(rnd(.0011, .0015), 1.2), 1); mix(d, blast(.005, 1.2), .5, .001);
      mix(d, shape(filt(white(.2), 'lp', t => 900 + 6400 * Math.exp(-t * 60)), ad(.0006, .024)), 1.1); mix(d, sweep(.2, t => 66 + 95 * Math.exp(-t * 32), ad(.001, .05)), 1);
      mix(d, ring(.08, [rnd(1750, 1950), 2870, 4130], .014), .12, .012); mix(d, shape(filt(pink(.33), 'bp', 700, .8), ad(.02, .08)), .45); return norm(drive(d, 1.6), .95); };
    const launch = () => { const d = buf(3.6), at = .02; mix(d, blast(.008, 1.2), .9); mix(d, shape(filt(white(.5), 'lp', t => 700 + 5200 * Math.exp(-t * 14)), ad(.002, .09)), .7);
      const gone = t => Math.min(1, t / .025) * (t < .35 ? 1 : Math.exp(-(t - .35) / .72));
      mix(d, shape(filt(pink(3.5), 'bp', t => 420 + 2700 * Math.exp(-t * 1.5), .5), gone), 1.5, at);
      const c = filt(white(3.5), 'lp', t => 700 + 2600 * Math.exp(-t * 1.3)); for (let i = 0; i < c.length; i++) c[i] = c[i] * .6 + c[i] * c[i] * 1.6 * (c[i] > 0 ? 1 : .25); mix(d, shape(filt(c, 'hp', 90), gone), .85, at);
      mix(d, shape(filt(brown(3.5), 'lp', 170), t => ad(.02, .9)(t)), 1.5, at); return norm(drive(norm(d, 1), 1.7), .95); };
    const flare = () => { const d = buf(1.7); mix(d, blast(.0035, 1.3), .8); mix(d, sweep(.25, t => 70 + 110 * Math.exp(-t * 26), ad(.001, .05)), .7); mix(d, shape(filt(white(.4), 'lp', t => 800 + 4200 * Math.exp(-t * 26)), ad(.001, .045)), .6);
      const s = filt(filt(white(1.65), 'hp', 2300), 'lp', 8200); let g = 0; for (let i = 0; i < s.length; i++) { if (R() < .0016) g = rnd(.5, 1.6); g *= .9986; s[i] *= .28 + g; } mix(d, shape(s, t => Math.min(1, t / .05) * Math.exp(-t / .5)), .3, .03); return norm(d, .9); };
    const roll = () => norm(shape(filt(pink(1.05), 'bp', t => 260 + 1500 * Math.exp(-(((t - .42) / .2) ** 2)), .9), t => Math.exp(-(((t - .43) / .22) ** 2)) * (1 + .3 * Math.sin(t * 74))), .9);
    const sonic = () => { const d = buf(3.4); mix(d, filt(nwave(.055), 'lp', 2600), 1.2); mix(d, filt(nwave(.075), 'lp', 1500), 1, .13); mix(d, shape(filt(brown(3.2), 'lp', t => 70 + 260 * Math.exp(-t * 2)), ad(.03, .75)), 1.4, .02); for (const [at, g] of [[0, 1.5], [.13, 1.2]]) mix(d, shape(filt(white(.6), 'bp', t => 420 + 1500 * Math.exp(-t * 16), .5), ad(.0015, .075)), g, at); return norm(drive(norm(d, 1), 1.8), .97); };
    const hit = () => { const b = rnd(.88, 1.15), d = buf(.95); mix(d, blast(.004, 1.1), .8); mix(d, shape(filt(white(.3), 'lp', t => 500 + 3800 * Math.exp(-t * 30)), ad(.001, .035)), .9); mix(d, ring(.9, [318, 547, 871, 1290, 1777, 2530, 3390].map(f => f * b), .26), .3); mix(d, sweep(.4, t => 58 + 70 * Math.exp(-t * 18), ad(.002, .09)), .8); mix(d, bits(.6, t => 70 * Math.exp(-t * 5), 1500, 5200), .3, .05); return norm(drive(d, 1.3), .92); };
    const thunder = () => { const d = buf(7), n = 17; for (let i = 0; i < n; i++) { const at = (i / n) ** 1.7 * 3.4 + rnd(0, .12), g = Math.exp(-at * .55) * rnd(.35, 1); mix(d, shape(filt(white(1.3), 'lp', t => 170 + 2600 * Math.exp(-t * 6 - at * .8)), ad(rnd(.004, .04), rnd(.12, .35))), g * 1.7, at); }
      mix(d, shape(filt(brown(6.9), 'lp', t => 75 + 170 * Math.exp(-t * .5)), t => ad(.12, 2)(t) * (.6 + .4 * Math.sin(t * 5.3 + Math.sin(t * 2.1) * 2))), 1.9); return norm(drive(norm(d, 1), 1.6), .95); };
    const clunk = () => { const d = buf(.45); for (const [at, g] of [[0, 1], [.075, .6]]) { mix(d, shape(filt(white(.1), 'bp', rnd(600, 1100), 1.2), ad(.0008, .014)), g, at); mix(d, ring(.35, [168, 407, 933, 1610], .055), .45 * g, at); } return norm(d, .85); };
    const light = () => { const d = buf(1.3); mix(d, sweep(1.1, t => 40 + 45 * Math.exp(-t * 9), t => Math.min(1, t / .03) * Math.exp(-t / .22)), 1); mix(d, shape(filt(pink(1.2), 'lp', t => 300 + 1500 * Math.exp(-(((t - .1) / .12) ** 2))), t => Math.min(1, t / .05) * Math.exp(-t / .26)), 1.4); return norm(drive(d, 1.4), .9); };
    const dock = () => { const d = buf(3.4); mix(d, sweep(.9, t => 44 + 40 * Math.exp(-t * 14), ad(.003, .2)), 1.2); mix(d, shape(filt(white(.5), 'lp', 900), ad(.002, .07)), .7); for (const [at, g] of [[.02, .7], [.34, .5], [.95, .8]]) { mix(d, ring(1.1, [142, 311, 486, 905, 1490, 2210], .2), .32 * g, at); mix(d, shape(filt(white(.12), 'bp', 1300, .9), ad(.001, .018)), .6 * g, at); }
      mix(d, shape(filt(filt(white(1.9), 'hp', 2600), 'lp', 9000), t => Math.min(1, t / .06) * Math.exp(-t / .55)), .22, 1); mix(d, sweep(1.6, t => 90 + 330 * Math.exp(-t * 1.6), t => Math.min(1, t / .2) * Math.exp(-t / .6)), .14, .15); return norm(d, .92); };
    const radio = () => { const d = buf(.2); mix(d, shape(filt(white(.19), 'bp', 2100, .8), t => Math.min(1, t / .004) * (t < .1 ? 1 : Math.exp(-(t - .1) / .02))), .8); mix(d, ring(.03, [1200, 2600], .004), .5, .11); return norm(d, .7); };

    // the loops
    give('rumble', loop(drive(filt(mix(brown(5.5), pink(5.5), .8), 'lp', 240), 1.6), .8));
    give('roar', loop(filt(filt(pink(5.2), 'lp', 2400), 'hp', 130), .8));
    { const c = filt(white(4.2), 'lp', 1500), s = filt(white(4.2), 'lp', 9); for (let i = 0; i < c.length; i++) { const v = c[i] * (1 + s[i] * 5); c[i] = v + v * v * (v > 0 ? 2.6 : -.2); } give('burner', loop(drive(mix(filt(c, 'hp', 45), filt(brown(4.2), 'lp', 95), 1.6), 1.2), .7)); }
    { const s = 4, x = buf(s), P = [[610, .8], [1220, .5], [1829.5, .34], [2440, .26], [3112.25, .3], [4270, .1]]; for (let i = 0; i < x.length; i++) { const t = i / SR; for (const [f, g] of P) x[i] += Math.sin(TAU * f * t + .7 * Math.sin(TAU * .75 * t + f)) * g * (1 + .2 * Math.sin(TAU * 1.25 * t + f)); } const h = loop(filt(white(s + .5), 'bp', 3300, 3), .5); mix(x, h.subarray(0, x.length), .5); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= .85 / m; give('whine', x); }
    { const w = filt(filt(pink(6.5), 'hp', 260), 'lp', 3000), g = filt(white(6.5), 'lp', .9); for (let i = 0; i < w.length; i++) w[i] *= 1 + Math.max(-.6, g[i] * 28); give('wind', loop(w, .9)); }
    { const a = filt(filt(pink(4.8), 'lp', 1900), 'hp', 90), b = filt(brown(4.8), 'lp', 150); mix(a, b, .55); const t0 = fill(4.8, t => Math.sin(TAU * 780 * t) + .6 * Math.sin(TAU * 1563 * t) + .4 * Math.sin(TAU * 2351 * t)); mix(a, t0, .05); give('pass', loop(drive(a, 1.4), .7)); }
    { const m = filt(filt(white(3.4), 'bp', 1500, .5), 'hp', 300); mix(m, filt(brown(3.4), 'lp', 220), .8); give('motor', loop(m, .5)); }
    // the takes
    const T = { boom: [boom, 4], gun: [gun, 5], launch: [launch, 2], flare: [flare, 4], roll: [roll, 2], sonic: [sonic, 1], hit: [hit, 3], thunder: [thunder, 2], clunk: [clunk, 2], light: [light, 1], dock: [dock, 1], radio: [radio, 2] };
    for (const k in T) for (let i = 0; i < T[k][1]; i++) give(k, T[k][0]());
    // valley echo: scattered slaps from the slopes over a tail that darkens as it fades
    const tail = () => { const x = filt(white(3.4), 'lp', t => 300 + 5200 * Math.exp(-t * 1.9)); shape(x, t => Math.min(1, t / .02) * Math.exp(-t / .62) * .5); for (let i = 0; i < 9; i++) mix(x, shape(filt(white(.12), 'lp', rnd(700, 2600)), ad(.002, .025)), rnd(.3, .9), rnd(.09, 1.1)); return norm(x, .7); };
    give('valley', tail(), tail()); send({ done: true });
  }

  /* ---------- the recordings ---------- */
  // name -> takes; a take is one or more layers: [file, start s, length s, level, { at: delay s, hp/lp: filter Hz }]
  const LOOPS = { rumble: ['engine', 1, { lp: 230 }], roar: ['engine', 1, { wide: 1 }], burner: ['burner', 1, { wide: 1 }], whine: ['whine', 1, { hp: 420 }], wind: ['wind', 1, { wide: 1 }], pass: ['pass', 1, {}], motor: ['motor', 1, {}] };
  const CUTS = {
    boom: [[['boom-1', .095, 4, 1]], [['boom-2', 0, 4, 1]], [['boom-3', 0, 4, 1]]],
    gun: [[['gun-1', 0, .42, 1]], [['gun-2', 0, .42, 1]], [['gun-3', 0, .42, 1]], [['gun-4', 0, .42, 1]]],
    launch: [[['launch-1', 0, 3.3, 1]], [['launch-2', 0, 3.3, 1]], [['launch-3', 0, 3.3, 1]]],
    flare: [[['flare-1', 0, 1.6, 1], ['flare-burn', .34, 1.6, .45, { hp: 1500, at: .03 }]], [['flare-2', 0, 1.6, 1], ['flare-burn', .34, 1.6, .45, { hp: 1500, at: .03 }]]],
    roll: [[['roll-1', .03, 1.3, 1]], [['roll-2', .16, 1.2, 1]]], sonic: [[['sonic', .355, 3.5, 1]]],
    hit: [[['hit-1', 0, 1, 1]], [['hit-2', 0, 1, 1]], [['hit-3', .368, 1, 1]]],
    thunder: [[['thunder-1', .52, 7.3, 1]], [['thunder-2', .28, 7.3, 1]]], clunk: [[['clunk-1', .19, .5, 1]], [['clunk-2', .335, .5, 1]]],
    light: [[['light-1', .3, 1.5, 1]], [['light-2', .4, 1.5, 1]]], dock: [[['dock', 0, 3, 1], ['dock-latch', .975, 2.4, .6, { at: .55 }]]],
    splash: [[['splash-1', .165, 3.2, 1]], [['splash-2', .225, 3.2, 1]]],
    radio: [[['radio-1', .14, .28, 1]], [['radio-2', .145, .24, 1]]] };
  const LEVEL = { splash: 1.5, burner: .7, gun: 1.4, boom: 1.55, hit: 1.5, sonic: 1.8, flare: 1.6, thunder: 1.5, radio: 1.25, roll: 1.15 }; // final trim per sound, set by measurement
  function record(put) {
    const SR = 44100, box = {}; let dec; try { dec = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, SR); } catch (e) { return Promise.resolve(); }
    const get = f => box[f] || (box[f] = SL.files.bytes('sfx/' + f + '.mp3').then(b => dec.decodeAudioData(b)));
    const chans = (b, wide) => { const c = []; for (let i = 0; i < b.numberOfChannels; i++) c.push(b.getChannelData(i)); if (wide || c.length < 2) return c.map(x => x.slice()); const m = new Float32Array(b.length); for (const x of c) for (let i = 0; i < m.length; i++) m[i] += x[i] / c.length; return [m]; };
    // one-pole pairs are enough to clear rumble under a hiss, or hiss over a rumble
    const cut = (x, f, high) => { const k = 1 - Math.exp(-2 * Math.PI * f / SR); for (let n = 0; n < 2; n++) { let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] = high ? x[i] - y : y; } } return x; };
    const top = (cs, v) => { let m = 1e-9; for (const c of cs) for (const s of c) m = Math.max(m, Math.abs(s)); for (const c of cs) for (let i = 0; i < c.length; i++) c[i] *= v / m; return cs; };
    const seam = c => { const e = Math.floor(.04 * SR), n = Math.floor(.5 * SR), x = c.subarray(e, c.length - e), o = x.slice(0, x.length - n); for (let i = 0; i < n; i++) { const k = i / n; o[i] = o[i] * Math.sqrt(k) + x[x.length - n + i] * Math.sqrt(1 - k); } return o; };
    const jobs = [];
    for (const name in LOOPS) { const [f, v, o] = LOOPS[name]; jobs.push(get(f).then(b => { const cs = chans(b, o.wide).map(c => { if (o.hp) cut(c, o.hp, true); if (o.lp) cut(c, o.lp); return seam(c); }); put(name, [top(cs, .9 * v * (LEVEL[name] || 1))]); })); }
    for (const name in CUTS) jobs.push(Promise.all(CUTS[name].map(layers => Promise.all(layers.map(l => get(l[0]))).then(bs => {
      const parts = layers.map((l, i) => { const o = l[4] || {}, a = Math.floor(l[1] * SR), x = chans(bs[i])[0].slice(a, a + Math.floor(l[2] * SR)); if (o.hp) cut(x, o.hp, true); const n = Math.min(x.length, Math.floor(l[2] * .3 * SR)), s = Math.floor(.002 * SR); for (let k = 0; k < n; k++) x[x.length - 1 - k] *= Math.min(1, k / n); if (a) for (let k = 0; k < s; k++) x[k] *= k / s; top([x], l[3]); return { x, at: Math.floor((o.at || 0) * SR) }; });
      const out = new Float32Array(Math.max(...parts.map(p => p.at + p.x.length))); for (const p of parts) for (let i = 0; i < p.x.length; i++) out[i + p.at] += p.x[i]; return top([out], .95 * (LEVEL[name] || 1)); }))).then(takes => put(name, takes)));
    return Promise.all(jobs.map(j => j.catch(e => console.warn('Sound not loaded, using the built one:', e.message))));
  }

  /* ---------- the mixing desk ---------- */
  SL.makeSound = (on, speak, vol) => {
    const C = 340, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, bank = {}, raw = [], tape = {}; let ac, ready = false;
    const got = m => { if (m.done) { ready = true; if (ac) install(); } else raw.push(m); };
    record((name, takes) => { tape[name] = takes; }).then(() => { if (L) { load(); for (const v of loops()) spin(v); } });
    const local = () => setTimeout(() => bakeMain(got), 30);
    try { const w = new Worker(URL.createObjectURL(new Blob(['(' + bakeMain.toString() + ')(m=>postMessage(m,m.ch?m.ch.map(c=>c.buffer):[]))'], { type: 'text/javascript' }))); w.onmessage = e => { got(e.data); if (e.data.done) w.terminate(); }; w.onerror = e => { e.preventDefault(); w.terminate(); if (!ready) { raw.length = 0; local(); } }; } catch (e) { local(); }

    let out, veil, echo, mus, cab, tone, toneG, L = null, pass = [], motor = null, step = 0, next = 0, mood = 0, live = 0, slow = 0, burnt = false;
    const ear = { p: null, v: null, r: null, f: null }, t1 = [0, 0, 0];
    const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, to, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (to) b.connect(to); return b; };
    const set = (param, v, s) => param.setTargetAtTime(v, ac.currentTime, s);
    const env = (node, t, a, v, d) => { node.gain.setValueAtTime(.0001, t); node.gain.linearRampToValueAtTime(v, t + a); node.gain.exponentialRampToValueAtTime(.0001, t + a + d); };

    /* ---------- voices: ElevenLabs recordings in vo/ ---------- */
    // In flight they come through a small radio speaker; the opening and the briefings are heard in the room. Everything else
    // dips while someone is talking.
    let bed = null, score = null, vox = null, set1 = null, room = null, hush1 = null, now = null, turn = 0, until = 0, waiting = false; const tapes = {}, words = {};
    function radioIn(to) {
      vox = G(on() && speak() ? vol().voice : 0, to); room = G(.95, vox);
      const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
      const shape = ac.createWaveShaper(), hi = F('highpass', 340), lo = F('lowpass', 3500, G(.78, vox)), mid = F('peaking', 1900, shape, .9); shape.curve = curve; mid.gain.value = 5; hi.connect(mid); shape.connect(lo); set1 = hi;
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; s.loop = true; hush1 = G(0, F('bandpass', 2200, vox, .6)); s.connect(hush1); s.start();
    }
    const fetchVoice = n => tapes[n] || (tapes[n] = SL.files.bytes('vo/' + n + '.mp3').catch(e => { delete tapes[n]; throw e; }));
    // decoded once, trimmed to the words and brought to one loudness
    const word = n => words[n] || (words[n] = fetchVoice(n).then(b => ac.decodeAudioData(b.slice(0))).then(b => {
      const x = b.getChannelData(0), W = Math.floor(b.sampleRate / 100), env = []; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let k = 0; k < W; k++) s += x[i + k] * x[i + k]; env.push(Math.sqrt(s / W)); }
      const top = Math.max(...env); let a = env.findIndex(v => v > top * .05), z = env.length - 1, e = 0, c = 0; while (z > a && env[z] < top * .04) z--; for (let i = a; i <= z; i++) if (env[i] > top * .12) { e += env[i] * env[i]; c++; }
      const from = Math.max(0, a - 4) / 100; return { b, from, dur: Math.min(b.duration - from, (z - a + 14) / 100), gain: Math.min(3, .14 / Math.sqrt(e / Math.max(1, c))) }; }).catch(e => { delete words[n]; throw e; }));
    function quiet() { turn++; until = 0; waiting = false; if (now) { const n = now; now = null; set(n.g.gain, 0, .03); try { n.s.stop(ac.currentTime + .15); } catch (e) {} } if (ac) { set(bed.gain, 1, .25); set(hush1.gain, 0, .04); } }
    // done gets the length in seconds, or 0 if the line cannot be spoken
    function talk(n, radio, done) {
      quiet(); if (!ac || !on() || !speak()) { if (done) done(0); return; } const id = turn; waiting = true;
      word(n).then(w => { if (id !== turn) return; waiting = false; const s = ac.createBufferSource(), g = G(w.gain, radio ? set1 : room), t = ac.currentTime + .04; s.buffer = w.b; s.connect(g); s.start(t, w.from, w.dur); now = { s, g }; until = t + w.dur; set(bed.gain, radio ? .5 : .38, .08); if (radio) set(hush1.gain, .011, .03);
        s.onended = () => { if (id === turn) quiet(); g.disconnect(); }; if (done) done(w.dur); }).catch(() => { if (id === turn) { waiting = false; if (done) done(0); } });
    }
    function init() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = .003; lim.release.value = .22; lim.connect(ac.destination);
      veil = F('lowpass', 20000, lim); bed = G(1, veil); out = G(on() ? .8 * vol().fx : 0, bed); radioIn(lim); score = G(on() ? .8 * vol().music : 0, bed); mus = G(.3, score); cab = F('lowpass', 20000, out);
      tone = ac.createOscillator(); tone.type = 'square'; toneG = G(0, F('lowpass', 2600, F('highpass', 320, out))); tone.connect(toneG); tone.start();
      if (ready) install(); next = ac.currentTime + .1; setInterval(music, 60);
    }
    // recordings win over built sounds of the same name; the echo has to match the sound card's own rate
    function load() {
      for (const m of raw) { let rate = 44100; if (m.name === 'valley' && ac.sampleRate !== rate) { const k = rate / ac.sampleRate; rate = ac.sampleRate; m.ch = m.ch.map(c => Float32Array.from({ length: Math.floor((c.length - 1) / k) }, (_, i) => { const x = i * k, j = Math.floor(x); return lerp(c[j], c[j + 1], x - j); })); } if (!tape[m.name]) (bank[m.name] = bank[m.name] || []).push(buffer(m.ch, rate)); } raw.length = 0;
      for (const name in tape) { bank[name] = tape[name].map(ch => buffer(ch, 44100)); bank[name].taped = true; delete tape[name]; }
    }
    function buffer(ch, rate) { const b = ac.createBuffer(ch.length, ch[0].length, rate); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; }
    const loops = () => [...Object.values(L), ...pass, motor];
    function spin(v) { if (v.s) { try { v.s.stop(); } catch (e) {} v.s.disconnect(); } v.s = ac.createBufferSource(); v.s.buffer = bank[v.name][0]; v.s.loop = true; v.s.connect(v.g); v.s.start(0, Math.random() * v.s.buffer.duration); return v; }
    function install() {
      load(); echo = ac.createConvolver(); echo.buffer = bank.valley[0]; echo.connect(G(.55, out));
      L = {}; for (const n of ['rumble', 'roar', 'burner', 'whine', 'wind']) L[n] = spin({ name: n, g: G(0, cab) });
      const voice = name => { const pan = ac.createStereoPanner(); pan.connect(out); const lp = F('lowpass', 8000, pan); return Object.assign(spin({ name, g: G(0, lp) }), { lp, pan, c: null, t: 0 }); };
      pass = [voice('pass'), voice('pass'), voice('pass')]; motor = voice('motor');
    }
    // where a point in the world sits for the listener
    function place(p) {
      if (!p || !ear.p) return { d: 0, x: 0, back: 0 };
      const x = p.x - ear.p.x, y = p.y - ear.p.y, z = p.z - ear.p.z, d = Math.hypot(x, y, z) || 1; t1[0] = x / d; t1[1] = y / d; t1[2] = z / d;
      return { d, x: (x * ear.r.x + y * ear.r.y + z * ear.r.z) / d, back: Math.max(0, -(x * ear.f.x + y * ear.f.y + z * ear.f.z) / d) };
    }
    const dull = w => clamp(18500 / (1 + Math.pow(w.d / 430, 1.15)) * (1 - .35 * w.back), 320, 18500);
    const doppler = vel => clamp(C / Math.max(60, C + (vel.x - ear.v.x) * t1[0] + (vel.y - ear.v.y) * t1[1] + (vel.z - ear.v.z) * t1[2]), .5, 2.1);
    // o: v level, p world position, near distance of half loudness, send echo amount, rate pitch, dry skip travel time
    function play(name, o) {
      const set_ = bank[name]; if (!ac || !set_ || live > 34 || ac.state !== 'running') return; const w = place(o.p), v = (o.v || 1) / (1 + w.d / (o.near || 450)); if (v < .012) return;
      const s = ac.createBufferSource(), g = G(v), lp = F('lowpass', dull(w), g), pan = ac.createStereoPanner(), t = ac.currentTime + (o.dry ? 0 : Math.min(1.1, w.d / 900)); s.buffer = set_[Math.floor(Math.random() * set_.length)];
      s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - .5) * (o.vary === undefined ? .1 : o.vary)) * (slow > .4 ? .72 : 1); pan.pan.value = clamp(w.x * .8, -.8, .8); s.connect(lp); g.connect(pan); pan.connect(out); if (echo && o.send) { const e = G(o.send * (.6 + Math.min(1, w.d / 1500))); g.connect(e); e.connect(echo); }
      live++; s.onended = () => { live--; pan.disconnect(); g.disconnect(); }; s.start(t);
    }
    function duck(k) { if (!mus) return; const t = ac.currentTime; mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(.3 * (1 - k), t, .02); mus.gain.setTargetAtTime(.3, t + .35, .5); }

    /* the score: theme in seven, two bars of 7/8 per chord, wooden plucks over a walking bass */
    function note(t, f, d, v, type, cut, to) { const o = ac.createOscillator(), g = ac.createGain(), l = F('lowpass', cut, g); o.type = type; o.frequency.value = f; env(g, t, .006, v, d); o.connect(l); g.connect(to || mus); o.start(t); o.stop(t + d + .1); }
    let hiss = null;
    function drum(t, kind) { const g = G(0, mus); if (kind === 0) { const o = ac.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); env(g, t, .002, .9, .2); o.connect(g); o.start(t); o.stop(t + .3); return; }
      if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = ac.createBufferSource(), f = F('highpass', kind === 1 ? 1500 : 7000, g); s.buffer = hiss; env(g, t, .002, kind === 1 ? .35 : .12, kind === 1 ? .13 : .04); s.connect(f); s.start(t, Math.random() * .6); s.stop(t + .3); }
    const SC = [0, 2, 3, 5, 7, 9, 10], hz = (deg, o) => { const k = ((deg % 7) + 7) % 7; return 73.42 * Math.pow(2, o + Math.floor(deg / 7) + SC[k] / 12); };
    const ROOT = [0, 0, 3, 3, 5, 5, 1, 4], A = [0, null, 4, 2, null, 7, null, 4, 6, null, 2, null, 4, null], B = [7, 4, null, 8, null, 4, 9, null, 6, null, 4, 2, null, 1], BASS = [0, null, null, 0, null, 2, null, 0, null, 4, null, 3, null, null];
    function music() {
      if (!ac || ac.state !== 'running') return; if (next < ac.currentTime) next = ac.currentTime + .05;
      while (next < ac.currentTime + .18) { const s = step % 14, bar = Math.floor(step / 14), r = ROOT[bar % 8], pat = bar % 4 < 2 ? A : B;
        if (pat[s] !== null && (mood > 0 || s % 2 === 0)) note(next, hz(r + pat[s], 2), .32, .24, 'triangle', 2400);
        if (BASS[s] !== null && mood > 0) note(next, hz(r + BASS[s], 0), .22, .42, 'sawtooth', 420);
        if (s === 0) for (const k of [0, 2, 4]) note(next, hz(r + k, 1), 2, .09, 'sawtooth', 700);
        if (mood > 1) { if (s === 0 || s === 5 || s === 8) drum(next, 0); if (s === 3 || s === 10) drum(next, 1); drum(next, 2); }
        step++; next += 60 / 128 / 4 * (mood > 1 ? 1 : 1.12); }
    }

    return {
      init, bank, get ready() { return !!L; }, get taped() { return Object.keys(bank).filter(k => bank[k].taped); }, get ctx() { return ac; }, get out() { return out; }, set mood(v) { mood = v; },
      mute() { if (!ac) return; const v = vol(), y = on() ? 1 : 0; set(out.gain, .8 * v.fx * y, .03); set(score.gain, .8 * v.music * y, .03); set(vox.gain, speak() ? v.voice * y : 0, .03); },
      say: talk, hush: quiet, get speaking() { return waiting ? 1.5 : ac ? Math.max(0, until - ac.currentTime) : 0; },
      // fetch lines ahead of time, a few at a time, so they start on cue
      ready_(list) { const q = list.slice(), next = () => { const n = q.shift(); if (n) fetchVoice(n).catch(() => {}).then(next); }; for (let i = 0; i < 3; i++) next(); },
      hold(p) { if (ac) p ? ac.suspend() : ac.resume(); },
      tone(f, v) { if (!ac) return; if (f) set(tone.frequency, f, .005); set(toneG.gain, v * .75, .008); },
      // once a frame: move the listener, then the engine, the wind and whatever is flying past
      world(dt, cam, p, crafts, missiles, view, slowNow, flying) {
        if (!ac || !L || !p) return; const e = cam.matrixWorld.elements, q = cam.position;
        if (!ear.p) { ear.p = q.clone(); ear.v = q.clone().set(0, 0, 0); ear.r = q.clone(); ear.f = q.clone(); }
        const k = Math.max(dt, .004), vx = (q.x - ear.p.x) / k, vy = (q.y - ear.p.y) / k, vz = (q.z - ear.p.z) / k; if (Math.hypot(vx, vy, vz) < 700) { const s = Math.min(1, dt * 12); ear.v.x += (vx - ear.v.x) * s; ear.v.y += (vy - ear.v.y) * s; ear.v.z += (vz - ear.v.z) * s; } else ear.v.copy(p.vel || ear.v);
        ear.p.copy(q); ear.r.set(e[0], e[1], e[2]); ear.f.set(-e[8], -e[9], -e[10]);
        slow += ((slowNow ? 1 : 0) - slow) * Math.min(1, dt * 9); const drag = 1 - .42 * slow; set(veil.frequency, lerp(20000, 1500, Math.sqrt(slow)), .04);
        const w = place(p.pos), dp = w.d > 60 && p.vel ? doppler(p.vel) : 1, near = 1 / (1 + Math.max(0, w.d - 45) / 170), s = clamp((p.spd - 80) / 300, 0, 1), thr = clamp((p.spd - 90) / 140, 0, 1), go = flying ? near : 0, cock = view === 1;
        set(cab.frequency, cock ? 1500 : dull(w), .08);
        const lay = (n, v, r) => { set(L[n].g.gain, v * go, .09); set(L[n].s.playbackRate, r * dp * drag, .07); };
        lay('rumble', .34 + .2 * thr + (p.boost ? .2 : 0), .8 + .45 * thr); lay('roar', .1 + .2 * thr + (p.boost ? .1 : 0), .75 + .5 * thr); lay('burner', p.boost ? .62 : 0, .92 + .14 * s); lay('whine', (cock ? .085 : .032) * (.45 + .55 * thr), .72 + .55 * thr); lay('wind', (cock ? .3 : .16) * (.15 + s * s * 1.5) + Math.min(.16, (p.load || 0) * .11), .75 + .7 * s);
        if (p.boost && !burnt && flying) play('light', { v: .75, dry: true }); burnt = p.boost;
        // the three nearest jets each get a voice
        const list = flying ? crafts.filter(c => c !== p && !c.dead && c.vel && c.spd > 70).map(c => ({ c, d: c.pos.distanceTo(q) })).filter(o => o.d < 1500).sort((a, b) => a.d - b.d).slice(0, 3) : [];
        const fly = (v, c, lvl, r) => { if (!c) { set(v.g.gain, 0, .06); return; } const o = place(c.pos); set(v.g.gain, lvl / (1 + Math.pow(o.d / r, 1.6)), .05); set(v.lp.frequency, dull(o), .05); set(v.pan.pan, clamp(o.x * .85, -.85, .85), .04); set(v.s.playbackRate, doppler(c.vel) * drag, .04); };
        for (const v of pass) { if (v.c && !list.some(o => o.c === v.c)) { v.c = null; v.t = .2; } if (!v.c && (v.t -= dt) <= 0) { const o = list.find(o => !pass.some(u => u.c === o.c)); if (o) v.c = o.c; } fly(v, v.c, 1.15, 130); }
        let m = null, md = 900; if (flying) for (const x of missiles) if (x.hot && x.vel) { const d = x.pos.distanceTo(q); if (d < md) { md = d; m = x; } } fly(motor, m, .8, 120);
      },
      engine(on_) { if (ac && L && !on_) { for (const n in L) set(L[n].g.gain, 0, .1); for (const v of pass) set(v.g.gain, 0, .1); set(motor.g.gain, 0, .1); burnt = false; } },
      gun(p) { play('gun', p ? { v: .75, p, near: 260, send: .25, dry: true } : { v: .5, send: .16, dry: true, vary: .06 }); },
      launch(p, own) { play('launch', { v: own ? 1 : 1.2, p, near: 380, send: .4, dry: own }); if (own) duck(.45); }, clunk() { play('clunk', { v: .55, dry: true }); }, flare(p) { play('flare', { v: .5, p, near: 260, send: .12, dry: true }); },
      hit() { play('hit', { v: .85, dry: true }); duck(.35); }, roll() { play('roll', { v: .6, dry: true }); }, sonic() { play('sonic', { v: 1, send: .6, dry: true, vary: 0 }); duck(.7); },
      splash(p, s) { if (bank.splash) play('splash', { v: 1.3 * s, p, near: 420, send: .45 }); else { play('boom', { v: .8 * s, p, near: 420, send: .4, rate: 1.7 }); play('flare', { v: 1.1 * s, p, near: 420, rate: .5 }); } },
      boom(s, p) { play('boom', { v: 1.5 * Math.min(1.25, .55 + s * .45), p, near: 620, send: .6, rate: s < .8 ? 1.3 : s > 1.3 ? .8 : 1 }); if (ear.p && p.distanceTo(ear.p) < 900) duck(.6); },
      thunder(p) { const w = place(p); play('thunder', { v: .9, p, near: 2600, send: .35, dry: true, rate: w.d > 2800 ? .85 : 1.05 }); },
      dock() { play('dock', { v: 1, send: .3, dry: true, vary: 0 }); duck(.4); }, radio() { play('radio', { v: .16, dry: true }); },
      ping(f, n) { if (!ac) return; for (let i = 0; i < (n || 1); i++) note(ac.currentTime + i * .09, f * (1 + i * .25), .25, .15, 'triangle', 5000, out); }
    };
  };
})();
