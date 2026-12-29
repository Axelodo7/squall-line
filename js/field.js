// Airfields: a runway with its lights and apron, standing on its own bank of rock so it fits any land. Original design.
// Everything lands and takes off toward -z, the same way the airship's hangar faces.
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, C = SL.Craft, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const paved = [.02, .96], paint = [.25, .5], glass = [1, .05], steel = [.85, .4], X0 = -178, X1 = 38, Z0 = -520, Z1 = 520, HALF = 22;
  // the ground around the runway takes the color of the country it is in
  const LOOK = { green: ['#5f7440', '#6d665a', '#55594f'], sand: ['#cfa066', '#a97a4d', '#85684c'], snow: ['#e6eef3', '#8fa9b8', '#7b8f9b'], dusk: ['#56663f', '#5d574f', '#4c4f4b'] };
  const shade = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString();
  const strip = look => { const [turf, rock, low] = LOOK[look] || LOOK.green, g = new SL.build.Kit(), land = look === 'sand' ? 'sand' : look === 'snow' ? 'snow' : 'turf', flat = (x0, x1, z0, z1, y, c) => g.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c), W = '#e9ebe4', Y = '#e0a21a';
    g.of(land).mr = [0, .92]; for (let z = Z0; z < Z1; z += 40) for (let x = X0; x < X1; x += 36) flat(x, Math.min(X1, x + 36), z, z + 40, -.12, turf);
    // the bank it stands on: broken rock running down past the waterline, its edge wandering in and out
    const per = [], w = X1 - X0, d = Z1 - Z0, nw = 26, nd = 116, R = 9, OUT = [0, 3, 8, 15, 23, 33, 46, 62, 80, 104], fall = o => o < 16 ? o * .62 : o < 44 ? 10 + (o - 16) * .86 : 34 + (o - 44), vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
    const side = (n, x0, z0, x1, z1, nx, nz) => { for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, c = (t - .5) * 2, e = Math.pow(Math.abs(c), 14) * Math.sign(c) * .75; per.push([x, z, nx + (nx ? 0 : (x1 > x0 ? e : -e)), nz + (nz ? 0 : (z1 > z0 ? e : -e))]); } }; side(nw, X0, Z0, X1, Z0, 0, -1); side(nd, X1, Z0, X1, Z1, 1, 0); side(nw, X1, Z1, X0, Z1, 0, 1); side(nd, X0, Z1, X0, Z0, -1, 0);
    const at = (i, j) => { const [x, z, nx, nz] = per[(i + per.length) % per.length], o = OUT[j], k = (i + per.length) % per.length, a = vn(k * .23, j * .9 + 3) - .5, b = vn(k * .71 + 9, j * 1.7) - .5, r = o ? Math.min(1, o / 12) : 0, q = o + r * (a * 15 + b * 7); return [x + nx * q, -.12 - fall(o) + r * ((vn(k * .37 + 20, j * 1.3) - .5) * 7 + b * 5), z + nz * q]; };
    for (let j = 0; j < OUT.length - 1; j++) for (let i = 0; i < per.length; i++) { const k = vn(i * .19, j * .8 + 40); g.of(j === 0 ? land : 'rock', j < 2 ? 1 : .9).mr = [0, .95]; g.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), j === 0 ? shade(turf, .9) : shade(j < 4 + k * 2 ? rock : low, .74 + .5 * k)); }
    g.of('tar').mr = [0, .90];
    // the runway: four lanes of tarmac, worn dark where the wheels touch
    for (let z = -500; z < 500; z += 20) for (let i = 0; i < 6; i++) { const x = -33 + i * 11, edge = i === 0 || i === 5, touch = !edge && (i === 2 || i === 3) && Math.abs(Math.abs(z + 10) - 330) < 110; g.sf = SL.build.kinds[edge ? 'slab' : 'tar']; flat(x, x + 11, z, z + 20, 0, shade(edge ? '#8b8f8b' : touch ? '#34373a' : '#4b4f53', .93 + .14 * hash(i, z))); }
    g.of('tar').mr = [0, .75]; const Yk = .035; for (const s of [-1, 1]) { flat(s * 21 - .5, s * 21 + .5, -496, 496, Yk, W); for (let i = 0; i < 5; i++) for (const e of [-1, 1]) flat(s * (3.2 + i * 3.5) - .95, s * (3.2 + i * 3.5) + .95, e * 480 - 14, e * 480 + 14, Yk, W); for (const e of [-1, 1]) { flat(s * 9 - 2.6, s * 9 + 2.6, e * 330 - 17, e * 330 + 17, Yk, W); for (const q of [250, 215]) for (const x of [7.5, 10.5]) flat(s * x - .8, s * x + .8, e * q - 11, e * q + 11, Yk, W); } }
    for (let z = -410; z <= 410; z += 40) flat(-.5, .5, z - 12, z + 12, Yk, W);
    // numerals, laid out from straight strokes: 36 for this end, 18 for the other
    const SEG = { 1: 'cf', 3: 'abcdg', 6: 'acdefg', 8: 'abcdefg' }, digit = (n, x, z, s) => { const w = 2.6, h = 5, t = .55, P = { a: [0, -h, w, t], g: [0, 0, w, t], d: [0, h, w, t], f: [-w, -h / 2, t, h / 2 + t], b: [w, -h / 2, t, h / 2 + t], e: [-w, h / 2, t, h / 2 + t], c: [w, h / 2, t, h / 2 + t] }; for (const k of n === 1 ? 'bc' : SEG[n]) { const [u, v, a, b] = P[k]; flat(x + s * u - a, x + s * u + a, z + s * v - b, z + s * v + b, Yk, W); } }; digit(3, -4.6, 444, 1); digit(6, 4.6, 444, 1); digit(1, 4.6, -444, -1); digit(8, -4.6, -444, -1);
    // apron, and the taxiway that leads out to the threshold
    g.of('slab').mr = [0, .86]; for (let x = -168; x < -33; x += 15) for (let z = 330; z < 480; z += 15) flat(x, x + 15, z, z + 15, -.02, shade('#8f918b', .95 + .08 * hash(x, z + 5))); g.of('tar').mr = [0, .75]; for (let z = 400; z < 476; z += 4) flat(-34 - (z - 400) * .02, -33.4 - (z - 400) * .02, z, z + 2, Yk, Y); flat(-150, -8, 455, 455.7, Yk, Y); flat(-90.4, -89.7, 360, 455, Yk, Y); flat(-62.4, -61.7, 360, 455, Yk, Y);
    return g; };
  const sock = () => { const g = new C(); g.use([.03, .9]); for (let i = 0; i < 5; i++) { const a = 1 - i * .13, b = 1 - (i + 1) * .13; g.hull([[i * 1.3, a * .8, a * .8, a * .8, -i * .22, 2], [(i + 1) * 1.3, b * .8, b * .8, b * .8, -(i + 1) * .22, 2]], 14, i % 2 ? '#eef2ee' : '#e8581c', { sub: 1, open: true }); } return g.done(); };
  const made = {}, a = new V(), b = new V();

  // One runway in the world. `z0` is where a takeoff starts, `td` where wheels should touch, `end` where the deck runs out.
  class Field {
    constructor(scene, mat, x, y, z, look) { this.pos = new V(x, y, z); this.vel = new V(); this.half = HALF; this.start = 455; this.td = 330; this.end = -500; this.net = 480; this.slope = .078; this.name = 'the runway'; const m = this.mesh = new T.Mesh(made[look] || (made[look] = strip(look).done()), SL.build.mat || (SL.build.mat = SL.build.material())); m.position.copy(this.pos); m.receiveShadow = m.castShadow = true; this.sock = new T.Mesh(made.sock || (made.sock = sock()), mat); this.sock.position.set(33, 9.6, 300); m.add(this.sock); const B = SL.build, bm = B.mat || (B.mat = B.material()), yd = this.yard = new T.Mesh(made['yard' + look] || (made['yard' + look] = B.yard(look)), bm); yd.castShadow = yd.receiveShadow = true; m.add(yd); B.floor.value = y; bm.hall.a.value.set(x - 174, y, z + 392, 1); scene.add(m); this.scene = scene; }
    remove() { this.scene.remove(this.mesh); SL.build.mat.hall.a.value.w = 0; }
    // height of whatever is solid here: the deck itself, or the bank around it
    h(x, z) { x -= this.pos.x; z -= this.pos.z; const o = Math.max(X0 - x, x - X1, Z0 - z, z - Z1); return o <= 0 ? this.pos.y : o > 100 ? -1e9 : this.pos.y - (o < 16 ? o * .62 : o < 44 ? 10 + (o - 16) * .86 : 34 + (o - 44)); }
    on(x, z) { return Math.abs(x - this.pos.x) < this.half + 4 && z - this.pos.z < 512 && z - this.pos.z > this.end - 14; }
    flat(x, z) { x -= this.pos.x; z -= this.pos.z; return x > X0 && x < X1 && z > Z0 && z < Z1; }
    at(o, x, y, z) { return o.set(x, y, z).add(this.pos); }
    lights(eye, t, dark, landing) { const FX = SL.fx, far = eye.distanceTo(this.pos); if (far > 7500) return; const g = clamp(.5 + dark, .5, 1.6), s = clamp(far * .0016, .55, 4.4), w = Math.sin(t * .9) * .5; this.sock.rotation.set(.1 * Math.sin(t * 2.3), .5 + w * .3, 0);
      for (let i = 0; i < 17; i++) for (const e of [-1, 1]) { const z = 496 - i * 62; FX.glow(this.at(a, e * 23, .7, z), s * 1.15, 5 * g, i > 13 ? 1.6 * g : 4 * g, i > 13 ? .6 * g : 2.4 * g, .5); }
      for (let i = -5; i <= 5; i++) { FX.glow(this.at(a, i * 4, .7, 503), s, .5 * g, 5 * g, 2 * g, .5); FX.glow(this.at(a, i * 4, .7, -503), s, 5.5 * g, .5 * g, .35 * g, .5); }
      if (landing) { // approach lights run toward the threshold; beside it four lamps say whether you are high (white) or low (red)
        for (let i = 1; i <= 8; i++) { const on = Math.pow(1 - ((t * 1.6 + i / 8) % 1), 6); FX.glow(this.at(a, 0, 1 - i * .4, 503 + i * 45), s * (1.2 + 1.8 * on), 4 + 9 * on, 4 + 9 * on, 4 + 8 * on, .5); }
        const d = eye.z - this.pos.z - this.td, slope = (eye.y - this.pos.y) / Math.max(60, d); for (let i = 0; i < 4; i++) { const white = slope > this.slope * (.62 + .25 * i); FX.glow(this.at(a, -29 - i * 4.4, 1.2, this.td), s * 1.8, white ? 9 : 10, white ? 8.6 : .5, white ? 7.4 : .3, .5); } } }
  }
  // find the flattest, lowest place near where it is wanted, with nothing tall under either end of the flight path
  const site = (land, x, z) => { let best = null; for (let i = 0; i < 90; i++) { const r = 1700 * Math.sqrt(i / 90), q = i * 2.39996, cx = x + Math.cos(q) * r, cz = z + Math.sin(q) * r; let top = -9, bad = r * .02; for (let u = -200; u <= 60; u += 52) for (let w = -540; w <= 540; w += 90) top = Math.max(top, land(cx + u, cz + w)); const y = Math.max(13, top + 4); bad += y * 1.4; for (let d = 620; d < 3600; d += 160) for (const u of [-90, 0, 90]) { bad += Math.max(0, land(cx + u, cz + d) - y - (d - 420) * .05) * .5; if (d < 2400) bad += Math.max(0, land(cx + u, cz - d) - y - (d - 420) * .09) * .4; } if (!best || bad < best.bad) best = { x: cx, y, z: cz, bad }; } return best; };
  SL.airfield = (scene, mat, land, x, z, look) => { const s = site(land, x, z); return new Field(scene, mat, s.x, s.y, s.z, look); };
  SL.Field = Field;
})();
