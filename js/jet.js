// Aircraft: modelling, materials, 7. wingtip vortices, 8. shock diamonds, 9. vapor cone, 12. quaternion rotation.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, Q = T.Quaternion, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- modelling ---------- */
  class Geo {
    constructor() { this.p = []; this.c = []; this.r = []; this.mr = [.35, .42]; }
    tri(a, b, c, col) { const k = SL.lin(col); for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(k.r, k.g, k.b); this.r.push(this.mr[0], this.mr[1]); } return this; }
    quad(a, b, c, d, col) { return this.tri(a, b, c, col).tri(a, c, d, col); }
    // sections are [z, half width, half height, y, x]; they are smoothed with a Catmull-Rom curve
    loft(secs, n, col, open) {
      const f = typeof col === 'function' ? col : () => col, SUB = 3, K = n < 9 ? 3 : 2, S = [], at = (i, k) => (secs[clamp(i, 0, secs.length - 1)][k] || 0);
      for (let i = 0; i < secs.length - 1; i++) for (let s = 0; s < SUB; s++) { const t = s / SUB, o = []; for (let k = 0; k < 5; k++) { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k); let v = k === 0 ? lerp(b, c, t) : .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); if (k === 1 || k === 2) v = Math.max(v, Math.min(b, c) * .9); o.push(v); } S.push(o); }
      const L = secs[secs.length - 1]; S.push([L[0], L[1], L[2], L[3] || 0, L[4] || 0]); const m = n * K, r = S.map(s => Array.from({ length: m }, (_, j) => { const a = (j / K + .5) / n * 2 * PI; return [s[4] + Math.cos(a) * s[1], s[3] + Math.sin(a) * s[2], s[0]]; }));
      for (let i = 0; i < r.length - 1; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m; this.quad(r[i][j], r[i][k], r[i + 1][k], r[i + 1][j], f(i / SUB | 0, j / K | 0)); }
      if (!open) for (const e of [0, r.length - 1]) for (let j = 1; j < m - 1; j++) this.tri(r[e][0], r[e][j], r[e][j + 1], f(e ? secs.length - 2 : 0, j / K | 0)); return this;
    }
    // airfoil panel from [root front, tip front, tip back, root back]
    wing(q, th, col, edge) {
      const prof = [[0, 0], [.02, .42], [.08, .78], [.22, 1], [.42, .98], [.68, .62], [1, .06]], P = (a, b, k, s, sc) => [0, 1, 2].map(i => lerp(a[i], b[i], k) + th[i] * s * sc);
      for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const [k0, h0] = prof[i], [k1, h1] = prof[i + 1]; this.quad(P(q[0], q[3], k0, s * h0, 1.7), P(q[1], q[2], k0, s * h0, .9), P(q[1], q[2], k1, s * h1, .9), P(q[0], q[3], k1, s * h1, 1.7), i < 2 && edge ? edge : col); this.quad(P(q[1], q[2], k0, h0, .9), P(q[1], q[2], k1, h1, .9), P(q[1], q[2], k1, -h1, .9), P(q[1], q[2], k0, -h0, .9), edge || col); }
      return this; }
    pair(q, th, col, edge) { this.wing(q, th, col, edge); return this.wing(q.map(p => [-p[0], p[1], p[2]]), [-th[0], th[1], th[2]], col, edge); }
    slab(pts, th, col) { const o = (p, s) => [p[0] + th[0] * s, p[1] + th[1] * s, p[2] + th[2] * s], a = pts.map(p => o(p, 1)), b = pts.map(p => o(p, -1)); this.quad(a[0], a[1], a[2], a[3], col).quad(b[0], b[1], b[2], b[3], col); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], col); } return this; }
    box(x, y, z, w, h, d, col) { return this.slab([[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], [0, h / 2, 0], col); }
    done() { // smooth across shallow angles, keep sharp edges sharp
      const p = this.p, n = p.length / 9, fn = [], at = new Map(), nr = new Float32Array(p.length), a = new V(), b = new V(), c = new V(), key = i => Math.round(p[i] * 200) + ',' + Math.round(p[i + 1] * 200) + ',' + Math.round(p[i + 2] * 200);
      for (let i = 0; i < n; i++) { a.fromArray(p, i * 9); b.fromArray(p, i * 9 + 3).sub(a); c.fromArray(p, i * 9 + 6).sub(a); const f = new V().crossVectors(b, c); f.area = f.length(); f.normalize(); fn.push(f); if (f.area > 1e-7) for (let k = 0; k < 3; k++) { const s = key(i * 9 + k * 3); if (!at.has(s)) at.set(s, []); at.get(s).push(f); } }
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { a.set(0, 0, 0); for (const f of at.get(key(i * 9 + k * 3)) || []) { const d = f.dot(fn[i]); if (Math.abs(d) > .8) a.addScaledVector(f, d > 0 ? f.area : -f.area); } if (a.lengthSq() < 1e-12) a.copy(fn[i]); a.normalize().toArray(nr, i * 9 + k * 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nr, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('mr', new T.Float32BufferAttribute(this.r, 2)); g.computeBoundingSphere(); return g; }
  }
  SL.Geo = Geo;
  const paint = [.25, .32], metal = [.95, .28], glass = [1, .03], matte = [.1, .8];

  const petrel = () => { // forward-swept wing, canards, belly intake
    const body = '#e9f0ec', teal = '#12606b', gold = '#f2ae14', dk = '#1a2a31', g = new Geo(); g.mr = paint;
    g.loft([[-10.7, .05, .05, -.12], [-9.7, .22, .2, -.08], [-8.2, .5, .44, -.02], [-6.4, .82, .74, .04], [-4, 1.06, .97, .06], [-1.5, 1.38, 1.05, .02], [1.5, 1.58, 1.06, 0], [5, 1.5, .99, 0], [7.4, 1.2, .92, 0], [8.3, 1.06, .88, 0]], 12, (i, j) => i < 1 ? dk : i < 2 ? gold : j >= 6 ? teal : body);
    g.mr = metal; g.loft([[-12.1, .03, .03, -.13], [-10.6, .05, .05, -.12]], 6, '#8c9499');
    g.mr = glass; g.loft([[-6.9, .04, .04, .62], [-6, .34, .4, .78], [-4.8, .55, .66, .9], [-3.2, .56, .66, .98], [-1.4, .36, .38, 1.02], [.4, .06, .06, 1.02]], 10, '#10262e');
    g.mr = matte; for (const z of [-5.3, -2.9]) g.loft([[z - .05, .58, .7, .9], [z + .05, .58, .7, .9]], 10, dk, true);
    g.mr = paint; g.loft([[-2.7, .82, .46, -1.18], [-1, .9, .54, -1.14], [2, .84, .5, -1.08], [5.4, .45, .24, -.92]], 10, teal, true); g.mr = matte; g.loft([[-2.72, .74, .38, -1.18], [-1.2, .6, .3, -1.12], [-.9, .05, .05, -1.12]], 10, '#05090b');
    g.mr = paint; g.pair([[1.3, .02, .4], [6, .2, -1.8], [6, .2, 1.2], [1.3, .02, 5.9]], [0, .14, 0], body, teal); g.pair([[6, .2, -1.8], [9, .35, -3.3], [9, .35, -1], [6, .2, 1.2]], [0, .08, 0], gold, dk);
    g.pair([[.95, .25, -5.5], [3.7, .42, -4], [3.7, .42, -3.2], [.95, .25, -3.3]], [0, .06, 0], teal, gold);
    g.wing([[0, .8, 2.6], [0, 4.2, 7], [0, 4.2, 8.8], [0, .8, 8.1]], [.11, 0, 0], teal, body); g.wing([[0, 4.2, 7], [0, 5.1, 8.1], [0, 5.1, 9.3], [0, 4.2, 8.8]], [.07, 0, 0], gold);
    g.pair([[1, -.5, 4.6], [2.4, -2.4, 7], [2.4, -2.4, 8.3], [1, -.5, 7.8]], [.06, .04, 0], teal, dk);
    g.mr = matte; for (const s of [-1, 1]) { g.box(s * 9.02, .35, -2, .12, .14, 3.4, dk); g.box(s * 3.6, .22, 4.3, 3.1, .05, .07, dk); }
    g.mr = paint; for (const [x, y, z] of SL.stations) { g.box(x, y + .36, z + .1, .09, .42, 1.7, dk); g.box(x, y + .2, z, .13, .07, 2.6, '#9aa4a6'); } g.mr = metal; g.loft([[8.1, 1.02, .86], [8.7, .97, .84], [9.5, .8, .72]], 12, (i, j) => j % 2 ? '#4a4d50' : '#62666a', true); g.mr = matte; g.loft([[9.45, .76, .68], [8.4, .74, .66], [8.2, .72, .64]], 12, '#1a1310'); return g.done(); };
  const magpie = () => { const k = '#17141f', w = '#e9e6ec', m = '#e0235f', g = new Geo(); g.mr = paint; // cranked delta on twin booms
    g.loft([[-9, .06, .06], [-7.5, .45, .36], [-5, .95, .7], [-1, 1.2, .8], [2.5, 1, .66], [4.4, .7, .5]], 10, k); g.mr = glass; g.loft([[-5.6, .05, .05, .5], [-4.4, .42, .42, .66], [-3, .42, .42, .74], [-1.4, .06, .06, .8]], 8, '#3a0a1c'); g.mr = paint;
    g.pair([[1, 0, -3.6], [4.2, -.1, 1], [4.2, -.1, 5], [1, 0, 4]], [0, .15, 0], k); g.pair([[4.2, -.1, 1], [8.4, -.9, 4.6], [8.4, -.9, 6], [4.2, -.1, 5]], [0, .1, 0], w, m);
    for (const s of [-1, 1]) { g.loft([[-1.4, .08, .08, 0, s * 3.4], [.6, .48, .48, 0, s * 3.4], [4, .52, .52, 0, s * 3.4], [7, .46, .46, 0, s * 3.4]], 8, k); g.mr = metal; g.loft([[7, .46, .46, 0, s * 3.4], [8, .36, .36, 0, s * 3.4]], 8, '#55585c', true); g.mr = paint; }
    g.pair([[3.4, .3, 4.6], [3.9, 2.8, 7.4], [3.9, 2.8, 8.6], [3.4, .3, 7.8]], [.08, 0, 0], w, m); return g.done(); };
  const heron = () => { const k = '#2a2438', w = '#cfc6d6', m = '#e0235f', g = new Geo(); g.mr = paint; // broad bomber
    g.loft([[-15, .3, .3], [-13, 1.4, 1.1], [-9.5, 2.3, 1.9], [0, 2.8, 2.4], [9, 2.1, 1.8], [15, 1.1, 1], [19, .3, .3]], 12, (i, j) => j < 6 ? k : w); g.mr = glass; g.loft([[-13.2, .6, .4, .7], [-11.8, 1.2, .8, 1], [-9.6, .7, .4, 1.5]], 8, '#3a0a1c'); g.mr = paint;
    g.pair([[2.4, .8, -4], [14, 1.6, -1], [14, 1.6, 4], [2.4, .8, 6]], [0, .42, 0], k); g.pair([[14, 1.6, -1], [25, 4, 3], [25, 4, 5.5], [14, 1.6, 4]], [0, .24, 0], w, m); g.pair([[.8, .6, 13], [8, 1, 16], [8, 1, 18.5], [.8, .6, 18]], [0, .2, 0], k); g.wing([[0, 1, 11], [0, 7, 16], [0, 7, 19], [0, 1, 18.5]], [.2, 0, 0], m);
    for (const x of [-14, -8, 8, 14]) { g.mr = paint; g.loft([[-6, .5, .5, .1, x], [-5, 1, 1, .1, x], [1, 1, 1, .1, x], [3, .7, .7, .1, x]], 8, k); } return g.done(); };
  const ragwing = () => { const k = '#a80f32', d = '#1f0c16', p = '#f0a9b8', g = new Geo(); g.mr = [.55, .25]; // the ace: mismatched wings, X tail
    g.loft([[-12, .05, .05], [-10.4, .32, .28], [-8, .72, .6], [-4, 1.15, .86], [0, 1.5, 1.02], [5, 1.6, 1], [8.6, 1.05, .84]], 12, (i, j) => j % 6 > 1 ? k : d); g.mr = glass; g.loft([[-7.6, .05, .05, .55], [-6, .44, .52, .76], [-4.4, .44, .52, .92], [-2.4, .06, .06, 1.02]], 8, '#12060a'); g.mr = [.55, .25];
    g.wing([[1.2, 0, -2.4], [10.5, .6, 4], [10.5, .6, 6], [1.2, 0, 6]], [0, .16, 0], d, k); g.wing([[-1.2, 0, -2.4], [-5.6, .3, 1], [-5.6, .3, 6], [-1.2, 0, 6]], [0, .16, 0], d, k); g.wing([[-5.6, .3, 1], [-8.6, .5, 3], [-8.6, .5, 7.5], [-5.6, .3, 6]], [0, .12, 0], p);
    for (const s of [-1, 1]) { g.wing([[s * .8, .6, 4.6], [s * 3.4, 3.6, 9], [s * 3.4, 3.6, 11], [s * .8, .6, 9]], [.1, 0, 0], k); g.wing([[s * .8, -.5, 4.6], [s * 3, -2.8, 9], [s * 3, -2.8, 10.5], [s * .8, -.5, 9]], [.1, 0, 0], k); } g.mr = metal; g.loft([[8.5, 1, .8], [9.6, .8, .66]], 12, '#55585c', true); return g.done(); };
  const jackdaw = () => { const k = '#23202e', v = '#8f86a8', c = '#39d6c4', g = new Geo(); g.mr = [.5, .28];
    g.loft([[-10, .05, .05], [-8.6, .3, .26], [-6, .72, .6], [-2, 1.05, .82], [3, 1.5, .8], [7.2, 1.7, .66]], 12, (i, j) => j < 6 ? v : k); g.mr = glass; g.loft([[-7.2, .05, .05, .42], [-6, .4, .42, .62], [-4.6, .42, .44, .76], [-2.8, .06, .06, .84]], 8, '#0c2a2c'); g.mr = [.5, .28];
    g.pair([[.9, .1, -4.6], [5, .5, -3], [5, .5, -1.7], [.9, .1, -1.6]], [0, .1, 0], k, c); g.pair([[1.3, 0, 1.6], [6.4, .5, 4.6], [6.4, .5, 6.2], [1.3, 0, 6.6]], [0, .13, 0], k, v); g.pair([[1.3, .4, 4.2], [2.5, 2.9, 7.2], [2.5, 2.9, 8.4], [1.3, .4, 7]], [.08, .04, 0], v, c);
    g.mr = [.2, .3]; g.loft([[-2.4, .1, .1, -1.05], [-1.4, .46, .42, -1.1], [2, .46, .42, -1.1], [3, .1, .1, -1.05]], 10, (i, j) => i === 1 ? c : k); g.mr = metal; for (const s of [-1, 1]) g.loft([[7, .62, .56, .1, s * 1.1], [8.3, .48, .44, .1, s * 1.1]], 10, '#55585c', true); return g.done(); };
  const barge = () => { const g = new Geo(); g.mr = [.05, .55]; g.loft([[-34, 2, 2, 10], [-26, 10, 9, 10], [-6, 14, 13, 10], [16, 12, 11, 10], [32, 3, 3, 10]], 12, (i, j) => (i + (j >> 1)) % 2 ? '#e9e2cd' : '#2f8f86'); g.mr = [.6, .4]; g.box(0, -7, 0, 12, 4, 30, '#1f4650').box(0, -3.5, -8, 7, 4, 8, '#e6eeea').box(0, 2, 6, .8, 16, .8, '#1f4650').box(4, -4, 8, 3, 3, 3, '#f2ae14').box(0, -5, 13, 9, 1, 3, '#f2ae14'); g.mr = paint; g.pair([[4, 10, 22], [14, 13, 30], [14, 13, 36], [4, 10, 32]], [0, .4, 0], '#f2ae14'); return g.done(); };
  const tower = () => { const g = new Geo(); g.mr = [.7, .45]; for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.slab([[s[0] * 13 - 1, -30, s[1] * 13], [s[0] * 13 + 1, -30, s[1] * 13], [s[0] * 3 + 1, 52, s[1] * 3], [s[0] * 3 - 1, 52, s[1] * 3]], [0, 0, 1], '#2f2740'); } for (const y of [2, 14, 25, 35, 44]) { const w = 26 - y * .37; for (const s of [-1, 1]) { g.box(0, y, s * w * .42, w * .9, .7, .7, '#2f2740'); g.box(s * w * .42, y, 0, .7, .7, w * .9, '#2f2740'); } } g.box(0, 14, 0, 15, 1, 15, '#e0235f').box(0, 35, 0, 10, 1, 10, '#cfc6d6'); g.mr = [.9, .2]; g.loft([[-6, 9, 9, 60], [-2, 6, 6, 60], [4, 2, 2, 60]], 12, (i, j) => j % 2 ? '#e0235f' : '#e9e6ec'); g.box(0, 55, 3, 7, 8, 8, '#17141f'); return g.done(); };
  const missile = () => { // seeker dome, canards, clipped tail fins, motor nozzle
    const g = new Geo(); g.mr = glass; g.loft([[-2.4, .02, .02], [-2.36, .08, .08], [-2.27, .13, .13], [-2.12, .165, .165]], 10, '#1b2a3c'); g.mr = metal; g.loft([[-2.12, .175, .175], [-1.94, .19, .19]], 10, '#8f979c', true);
    g.mr = paint; g.loft([[-1.94, .19, .19], [-.9, .19, .19], [.4, .19, .19], [2.12, .19, .19]], 10, '#e8ebe8', true); for (const [z, l, c] of [[-1.05, .09, '#f2ae14'], [-.1, .09, '#7a4a22'], [-1.62, .035, '#3a4348'], [.72, .035, '#3a4348']]) g.loft([[z, .194, .194], [z + l, .194, .194]], 10, c, true);
    const fin = (a, q, t, c) => { const u = [Math.cos(a), Math.sin(a)], v = [-u[1] * t, u[0] * t, 0]; g.wing(q.map(p => [u[0] * p[0], u[1] * p[0], p[1]]), v, c, '#59636a'); };
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.mr = metal; fin(a, [[.17, -1.72], [.52, -1.42], [.52, -1.28], [.17, -1.22]], .014, '#6d767c'); g.mr = paint; fin(a, [[.17, 1.02], [.62, 1.62], [.62, 2.04], [.17, 2.06]], .016, '#d5dad7'); }
    g.mr = metal; g.loft([[2.12, .175, .175], [2.3, .15, .15]], 10, '#3b3f42', true); g.mr = matte; g.loft([[2.3, .14, .14], [2.1, .07, .07]], 10, '#0d0a08'); return g.done(); };
  // launch stations under the wings, inner pair first; the outer pair is fired first
  SL.stations = [[2.7, -.62, 2.2], [-2.7, -.62, 2.2], [4, -.5, 1.2], [-4, -.5, 1.2], [5.3, -.4, .35], [-5.3, -.4, .35]];
  SL.models = () => ({ petrel: petrel(), magpie: magpie(), heron: heron(), ragwing: ragwing(), jackdaw: jackdaw(), barge: barge(), tower: tower(), missile: missile() });

  // Painted metal, lit by the prefiltered sky (5) with panel lines and aerial haze.
  // wounds: [x, y, z, radius] in the model's own space; a negative radius is a piece torn right out
  const HURT = 'uniform vec4 uWound[10];uniform int uWoundN;uniform float uBurnK;float dH(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float dN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(dH(i),dH(i+vec3(1,0,0)),f.x),mix(dH(i+vec3(0,1,0)),dH(i+vec3(1,1,0)),f.x),f.y),mix(mix(dH(i+vec3(0,0,1)),dH(i+vec3(1,0,1)),f.x),mix(dH(i+vec3(0,1,1)),dH(i+vec3(1,1,1)),f.x),f.y),f.z);}\n';
  SL.craftMaterial = () => { const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, metalness: 1, roughness: 1 }), W = m.wounds = Array.from({ length: 10 }, () => new T.Vector4()), N = m.woundN = { value: 0 }, K = m.burn = { value: 0 };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, SL.U, { uWound: { value: W }, uWoundN: N, uBurnK: K });
      s.vertexShader = 'attribute vec2 mr;varying vec2 vMR;varying vec3 vAW,vOP,vON;\n' + s.vertexShader.replace('#include <fog_vertex>', 'vMR=mr;vOP=position;vON=normal;vAW=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = SL.AIR + HURT + 'varying vec2 vMR;varying vec3 vAW,vOP,vON;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMR.y+(vMR.y>.06&&vMR.y<.87?.10*(sin(vOP.z*5.1+vOP.y*3.)*sin(vOP.x*4.3)):0.),.03,1.);roughnessFactor=mix(mix(roughnessFactor,.42,dBare),.95,dChar);if(vMR.y>.87&&vMR.y<.93)roughnessFactor=vMR.y<.8825?.50:vMR.y<.8875?.55:vMR.y<.895?.62:.93;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(vMR.y>.87&&vMR.y<.93){float px=length(fwidth(vOP)),hh=0.;if(vMR.y>.895){hh=(dN(vOP*vec3(30.,11.,30.))*.62+dN(vOP*vec3(13.,46.,13.)+4.)*.38)*.0115*(1.-smoothstep(.004,.02,px));}else if(vMR.y<.8825)hh=dN(vOP*620.)*.00012*(1.-smoothstep(.0006,.002,px));else if(vMR.y<.8875)hh=dN(vOP*vec3(420.,70.,210.))*.0022*(1.-smoothstep(.0015,.006,px));else hh=dN(vOP*60.)*.0012*(1.-smoothstep(.003,.012,px));vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),gA=cross(qy,normal),gB=cross(normal,qx);float fd=dot(qx,gA);normal=normalize(abs(fd)*normal-sign(fd)*(dFdx(hh)*gA+dFdy(hh)*gB));}').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mix(vMR.x,.92,dBare),0.,dChar);')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif(vMR.y>.93){vec2 gp=vAW.xz,gi=floor(gp*1.7),gf=fract(gp*1.7);gf=gf*gf*(3.-2.*gf);vec4 gh=fract(sin(vec4(dot(gi,vec2(12.9,78.2)),dot(gi+vec2(1.,0.),vec2(12.9,78.2)),dot(gi+vec2(0.,1.),vec2(12.9,78.2)),dot(gi+1.,vec2(12.9,78.2))))*43758.5);float gn=mix(mix(gh.x,gh.y,gf.x),mix(gh.z,gh.w,gf.x),gf.y),gx=length(fwidth(vOP))+1e-4;vec2 gj=min(fract(vOP.xz/6.),1.-fract(vOP.xz/6.))*6.;float gs=(1.-smoothstep(.02,.02+gx*1.5,min(gj.x,gj.y)))*(1.-smoothstep(.12,.5,gx))*step(.7,abs(vON.y));diffuseColor.rgb*=mix(.98,.88+.2*gn,1.-smoothstep(.05,.24,gx))*(1.-.45*gs);}else if(vMR.y>.06&&vMR.x<.9&&vMR.y<.87){vec3 an=abs(vON);vec2 sc=vec2(1.7,1.25),w=(an.y>an.x?vOP.zx:vOP.zy)/sc+vec2(0.,.5);w.x+=.41*floor(w.y);vec2 id=floor(w),q=fract(w),e=min(q,1.-q)*sc,m=q*sc;float px=length(fwidth(vOP))+1e-4,h1=fract(sin(dot(id,vec2(12.9,78.2)))*43758.5);float seam=(1.-smoothstep(.009,.009+px*1.3,min(e.x,e.y)))*(1.-smoothstep(.06,.24,px));vec2 hq=abs(q-.5)*sc-vec2(.36,.22);float hatch=step(.7,h1)*(1.-smoothstep(.007,.007+px*1.3,abs(max(hq.x,hq.y))))*(1.-smoothstep(.04,.13,px));vec2 rv=e.x<e.y?vec2(e.x-.055,mod(m.y,.13)-.065):vec2(e.y-.055,mod(m.x,.13)-.065);float rivet=(1.-smoothstep(.009,.018+px,length(rv)))*(1.-smoothstep(.012,.045,px));diffuseColor.rgb*=(.95+.08*h1)*(1.-.45*max(seam,hatch*.8)-.26*rivet);diffuseColor.rgb*=.95+.05*sin(vOP.z*2.3+vOP.x*3.1);float so=fract(sin(dot(floor(vOP.xz*vec2(3.,.7)),vec2(12.9,78.2)))*43758.5);diffuseColor.rgb*=1.-.11*so*smoothstep(-2.,8.,vOP.z);}\nfloat dBare=0.,dChar=0.,dHot=0.;if(uWoundN>0){float n1=dN(vOP*3.1),n2=dN(vOP*11.),nn=n1*.65+n2*.35;for(int i=0;i<10;i++){if(i<uWoundN){vec4 w=uWound[i];float R=abs(w.w);vec3 d=vOP-w.xyz;if(w.w<0.){float e=length(d)+(nn-.5)*R*.95;if(e<R*.86)discard;dChar=max(dChar,1.-smoothstep(R*.9,R*1.55,e));dBare=max(dBare,(1.-smoothstep(R*.86,R*.98,e)));dHot=max(dHot,1.-smoothstep(R*.86,R*1.06,e));}else{vec3 q=d;q.z*=q.z>0.?.42:1.25;float r=length(q)/R+(nn-.5)*.75;if(r<1.5){dChar=max(dChar,(1.-smoothstep(.25,1.3,r))*.86);vec3 c=floor(vOP/.27),j=vec3(dH(c+3.),dH(c+7.),dH(c+11.))*.5+.25;float pd=length(vOP-(c+j)*.27),on=step(.52+.4*r,dH(c+float(i)*1.7));dBare=max(dBare,on*(1.-smoothstep(.05,.075,pd)));dHot=max(dHot,on*.35*(1.-smoothstep(.02,.05,pd)));if(on>.5&&pd<.036){dBare=0.;dChar=1.;diffuseColor.rgb*=.02;}float peel=(1.-smoothstep(.22,.34,r))*step(.46,n2);dBare=max(dBare,peel*.9);}}}}dChar*=1.-.8*dBare;diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.40,.41,.40)*(.75+.5*n2),dBare),vec3(.012,.010,.009)+.03*n2,dChar);}')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif(uLiveOn>.5){vec3 lr=inverseTransformDirection(reflect(-geometry.viewDir,geometry.normal),viewMatrix);radiance=mix(radiance,textureLod(uLive,lr,1.+roughnessFactor*5.5).rgb,.92);}')
        .replace('#include <fog_fragment>', 'gl_FragColor.a=1.+exp(-length(vAW-uEye)/900.);if(vMR.y>.87&&vMR.y<.8825){float nl=dot(normal,normalize((viewMatrix*vec4(uSun,0.)).xyz));gl_FragColor.rgb+=diffuseColor.rgb*vec3(.55,.13,.06)*uSunC*exp(-nl*nl*9.)*.035;}else if(vMR.y>.895&&vMR.y<.93)gl_FragColor.rgb+=diffuseColor.rgb*uAmb*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.)*.35;gl_FragColor.rgb+=vec3(5.,1.3,.22)*dHot*uBurnK*(.6+.4*sin(vOP.x*9.+vOP.z*7.+uTime*13.));gl_FragColor.rgb=aerial(gl_FragColor.rgb+max(diffuseColor.rgb,vec3(.04))*lamps(vAW,inverseTransformDirection(normal,viewMatrix),.12),vAW);'); }; return m; };

  /* ---------- 8. shock diamonds ---------- */
  // The plume is ray-marched. An over-expanded jet squeezes, meets itself at a Mach disk, reheats and spreads again; each
  // repeat is shorter and dimmer than the last.
  const PL = 26, plumeGeo = new T.CylinderGeometry(1, 1, 1, 16, 1); plumeGeo.rotateX(PI / 2); plumeGeo.translate(0, 0, .5);
  const plumeMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uB: { value: 0 }, uT: { value: .5 }, uTime: SL.U ? SL.U.uTime : { value: 0 }, uGain: { value: 1 }, uTintP: { value: new V(1, 1, 1) } },
    vertexShader: 'varying vec3 vO,vC;void main(){vec3 s=vec3(1.75,1.75,26.);vO=position*s;vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz*s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vO,vC;uniform float uB,uT,uTime,uGain;uniform vec3 uTintP;
vec3 glow(vec3 p){
  float r=length(p.xy*vec2(1.,1.12)),z=p.z;float R=mix(.62,.80,uB)*(1.-z*.012);vec3 c=vec3(0.);
  float dry=exp(-r*r/(R*R*.55))*exp(-z*mix(.9,.30,uT));c+=vec3(.10,.30,.95)*dry*(.35+uT*.6);
  float cell=2.75*(1.-.018*z),k=z/cell,n=floor(k),f=fract(k),fade=exp(-n*.34)*exp(-z*.022)*uB;
  float shape=1.-abs(2.*f-1.);                                   // shock cones run rim to axis and back
  float dia=smoothstep(0.,.35,shape-r/(R*.92))*fade;             // the bright rhombus
  float disk=exp(-pow((f-.5)*9.,2.))*exp(-r*r/(R*R*.10))*fade;   // Mach disk on the axis
  float cone=exp(-pow((r/(R*.95)-shape)*7.,2.))*fade*step(r,R);  // the oblique shocks themselves
  c+=vec3(1.9,.98,.42)*dia*1.7+vec3(2.6,2.2,1.9)*disk*3.2+vec3(.55,.55,1.35)*cone*.9;
  float w=R*(.95+.03*z)*(1.+.05*sin(z*5.-uTime*55.));float sheath=exp(-r*r/(w*w*.8));c+=mix(vec3(.45,.25,1.1),vec3(1.3,.42,.12),clamp(z/11.,0.,1.))*sheath*uB*.42*exp(-z*.13);
  return c*smoothstep(0.,.15,z);}
void main(){
  vec3 d=normalize(vO-vC);vec2 o=vC.xy;float a=dot(d.xy,d.xy),b=dot(o,d.xy),R=1.75,c=dot(o,o)-R*R,L=mix(7.,${PL}.,uB),h=b*b-a*c;float t0=-1e5,t1=1e5;if(a>1e-6){if(h<0.)discard;h=sqrt(h);t0=(-b-h)/a;t1=(-b+h)/a;}
  float za=-vC.z/d.z,zb=(L-vC.z)/d.z;t0=max(max(t0,min(za,zb)),0.);t1=min(t1,max(za,zb));if(t1<=t0)discard;
  const int N=36;float s=(t1-t0)/float(N),t=t0+s*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2))+uTime)*43758.5);vec3 e=vec3(0.);for(int i=0;i<N;i++){e+=glow(vC+d*t);t+=s;}
  e*=s*uGain*uTintP*(.93+.07*sin(uTime*71.));gl_FragColor=vec4(e,clamp(max(e.r,e.b)*.04,0.,.6));}` });
  SL.plume = (x, y, z, size) => { const u = {}; for (const k in plumeMat.uniforms) u[k] = k === 'uTime' ? SL.U.uTime : { value: k === 'uTintP' ? new V(1, 1, 1) : plumeMat.uniforms[k].value }; const mt = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: plumeMat.blending, blendSrc: plumeMat.blendSrc, blendDst: plumeMat.blendDst, uniforms: u, vertexShader: plumeMat.vertexShader, fragmentShader: plumeMat.fragmentShader });
    const m = new T.Mesh(plumeGeo, mt), h = new T.Group(); h.position.set(x, y, z); h.scale.setScalar(size); m.scale.set(1.75, 1.75, PL); m.renderOrder = 8; h.add(m); h.set = (b, t, g) => { u.uB.value = b; u.uT.value = t; u.uGain.value = g; }; return h; };

  /* ---------- 7. wingtip vortices ---------- */
  // Low pressure in the vortex core wrings water out of the air when the wing is pulling hard. Each tip leaves a ribbon of two
  // counter-wound strands that widens, wobbles and evaporates.
  const RN = 150, LIFE = 3.4;
  const vortMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: Object.assign({}, SL.U),
    vertexShader: `attribute vec3 iT;attribute vec4 iR;uniform vec3 uEye;uniform float uTime;varying vec4 vR;varying vec3 vW;
void main(){float age=iR.y;vec3 t=normalize(iT+vec3(1e-5)),v=normalize(uEye-position),s=cross(t,v);s/=max(length(s),.05);vec3 u=cross(s,t);float w=.15+1.9*pow(age,.6),ph=iR.w*.085;vec3 p=position+(s*sin(ph)+u*cos(ph))*age*age*1.5;p+=s*w*iR.x;vW=p;vR=iR;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: SL.AIR + `varying vec4 vR;varying vec3 vW;void main(){float x=vR.x,a=vR.y,s=vR.w;float core=exp(-x*x*9.)*(1.-a*.6),st=exp(-pow((x-.55*sin(s*.42))*4.2,2.))+exp(-pow((x+.55*sin(s*.42))*4.2,2.));
  float al=(core*.9+st*.5*smoothstep(.02,.25,a))*vR.z*pow(1.-a,1.5)*smoothstep(0.,.012,a+.006)*(1.-x*x);float mu=pow(max(dot(normalize(vW-uEye),uSun),0.),6.);
  gl_FragColor=vec4(aerial(uSunC*(.34+mu*.9)+uAmb*.85,vW),clamp(al,0.,.92));}` });
  let sharedV = null;
  class Vortex {
    constructor(scene) { const g = this.g = new T.BufferGeometry(); this.pos = new Float32Array(RN * 6); this.tan = new Float32Array(RN * 6); this.d = new Float32Array(RN * 8); for (const [k, a, n] of [['position', this.pos, 3], ['iT', this.tan, 3], ['iR', this.d, 4]]) { const b = new T.BufferAttribute(a, n); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); }
      const ix = []; for (let i = 0; i < RN - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); this.pts = []; this.dist = 0; this.m = new T.Mesh(g, sharedV || (sharedV = vortMat())); this.m.frustumCulled = false; this.m.renderOrder = 7; this.scene = scene; scene.add(this.m); }
    update(p, k, dt) { const a = this.pts; for (const q of a) q.a += dt / LIFE; while (a.length && a[a.length - 1].a >= 1) a.pop(); const last = a[1]; const L = last ? last.p.distanceTo(p) : 1e9;
      if (!a.length || L > 3.4) { if (last && L < 400) this.dist += L; a.unshift({ p: p.clone(), a: 0, k, s: this.dist }); if (a.length > RN) a.pop(); } else { a[0].p.copy(p); a[0].k = k; a[0].a = 0; a[0].s = this.dist + L; }
      let any = false; const n = a.length; for (let i = 0; i < RN; i++) { const q = a[Math.min(i, n - 1)], b = a[Math.min(i + 1, n - 1)], c = a[Math.max(0, Math.min(i, n - 1) - 1)]; const o = i * 6; if (q.k > .01) any = true; for (let s = 0; s < 2; s++) { this.pos[o + s * 3] = q.p.x; this.pos[o + s * 3 + 1] = q.p.y; this.pos[o + s * 3 + 2] = q.p.z; this.tan[o + s * 3] = c.p.x - b.p.x; this.tan[o + s * 3 + 1] = c.p.y - b.p.y; this.tan[o + s * 3 + 2] = c.p.z - b.p.z; const e = i * 8 + s * 4; this.d[e] = s ? 1 : -1; this.d[e + 1] = i < n ? q.a : 1; this.d[e + 2] = i < n ? q.k : 0; this.d[e + 3] = q.s; } }
      this.m.visible = any; if (any) for (const k of ['position', 'iT', 'iR']) this.g.attributes[k].needsUpdate = true; }
    drop() { this.scene.remove(this.m); this.g.dispose(); }
  }
  SL.Vortex = Vortex;

  /* ---------- 9. vapor cone ---------- */
  // Near Mach 1 the air expanding over the airframe chills below its dew point and a cloud snaps on, ending at the shock.
  let coneGeo = null; const makeCone = () => { const A = 72, B = 26, p = [], uv = [], ix = []; for (let j = 0; j <= B; j++) { const v = j / B; for (let i = 0; i <= A; i++) { const a = i / A * 2 * PI, r = v < .86 ? .8 + 6.9 * Math.pow(v / .86, 1.55) : lerp(7.7, 5.2, (v - .86) / .14), z = v < .86 ? -5.4 + 9.6 * v / .86 : 4.2 + .9 * (v - .86) / .14; p.push(Math.cos(a) * r, Math.sin(a) * r * .94, z); uv.push(i / A, v); } }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; ix.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  SL.vaporCone = () => { const g = coneGeo || (coneGeo = makeCone());
    const u = Object.assign({ uI: { value: 0 } }, SL.U), m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: u, vertexShader: 'varying vec2 vU;varying vec3 vN,vW;uniform float uI;void main(){vU=uv;vec3 q=position;q.xy*=.72+.28*uI;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(q,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: SL.AIR + `varying vec2 vU;varying vec3 vN,vW;uniform float uI;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float ns(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float x1=mod(i.x+1.,w);return mix(mix(h(vec2(i.x,i.y)),h(vec2(x1,i.y)),f.x),mix(h(vec2(i.x,i.y+1.)),h(vec2(x1,i.y+1.)),f.x),f.y);}
void main(){float v=vU.y;vec3 V=normalize(vW-uEye);float n=ns(vec2(vU.x*24.,v*5.-uTime*9.),24.)*.55+ns(vec2(vU.x*64.,v*12.-uTime*17.),64.)*.45;float edge=1.-abs(dot(vN,V));
  float q=v+(n-.5)*.20;float body=smoothstep(.12,.82,q)*(1.-smoothstep(.80,.93,q)),wisp=smoothstep(.25,.75,n);float a=body*(.20+.70*edge*edge)*(.25+1.05*wisp)*uI;float mu=pow(max(dot(V,uSun),0.),5.);
  gl_FragColor=vec4(uSunC*(.30+.22*max(dot(vN,uSun),0.)+mu*.8)+uAmb*.95,clamp(a,0.,.72));}` })); m.frustumCulled = false; m.renderOrder = 9; m.visible = false;
    let i = 0; m.set = (k, dt) => { i += (k - i) * Math.min(1, dt * (k > i ? 16 : 9)); u.uI.value = i * (.92 + .08 * Math.random()); m.visible = i > .015; return i; }; return m; };

  /* ---------- 9 and 7, in the round: vapor as a volume ---------- */
  // One ray-marched body of mist: a cone that ends at the shock near Mach 1, and sheets that boil off the wing tops in a hard pull.
  SL.vapor = () => { const R = 10.5, L = 15, g = new T.CylinderGeometry(1, 1, 1, 20, 1); g.rotateX(PI / 2); g.translate(0, 0, .5); const u = Object.assign({ uK: { value: 0 }, uG: { value: 0 } }, SL.U);
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: u,
      vertexShader: 'varying vec3 vO,vC,vW;void main(){vec3 s=vec3(' + R.toFixed(1) + ',' + R.toFixed(1) + ',' + L.toFixed(1) + ');vO=position*s;vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz*s;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: SL.AIR + `varying vec3 vO,vC,vW;uniform float uK,uG;float h(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1.,0.,0.)),f.x),mix(h(i+vec3(0.,1.,0.)),h(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h(i+vec3(0.,0.,1.)),h(i+vec3(1.,0.,1.)),f.x),mix(h(i+vec3(0.,1.,1.)),h(i+1.),f.x),f.y),f.z);}
float mist(vec3 q){vec3 p=q-vec3(0.,0.,7.);float r=length(p.xy*vec2(1.,1.06)),d=0.;
  if(uK>.01){float s=clamp((p.z+4.6)/8.8,0.,1.),rc=1.25+6.3*pow(s,1.45)*(.75+.25*uK);d+=uK*(exp(-pow((r-rc)/(.20+.085*rc),2.))*smoothstep(-4.4,2.2,p.z)*1.25+step(r,rc)*.10*smoothstep(0.,3.6,p.z))*(1.-smoothstep(3.7,4.3,p.z));}
  if(uG>.01){float x=abs(p.x),c=p.z-mix(.4,-3.3,(x-1.3)/7.7);d+=uG*1.5*smoothstep(1.3,2.6,x)*(1.-smoothstep(7.4,9.,x))*smoothstep(-.35,.5,c)*exp(-max(c,0.)*.36)*exp(-pow((p.y-.45-.22*min(max(c,0.),3.))/(.34+.10*max(c,0.)),2.));}
  if(d<.01)return 0.;vec3 f=vec3(p.xy,p.z-uTime*34.);float n=ns(f*vec3(1.1,1.1,.55))*.62+ns(f*vec3(2.9,2.9,1.3))*.38;return d*smoothstep(.22,.78,n+d*.16);}
void main(){vec3 d=normalize(vO-vC);float a=dot(d.xy,d.xy),b=dot(vC.xy,d.xy),q=b*b-a*(dot(vC.xy,vC.xy)-${(R * R).toFixed(2)});float t0=-1e5,t1=1e5;if(a>1e-6){if(q<0.)discard;q=sqrt(q);t0=(-b-q)/a;t1=(-b+q)/a;}float za=-vC.z/d.z,zb=(${L.toFixed(1)}-vC.z)/d.z;t0=max(max(t0,min(za,zb)),0.);t1=min(t1,max(za,zb));if(t1<=t0)discard;
  const int N=30;float s=(t1-t0)/float(N),t=t0+s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),o=0.;for(int i=0;i<N;i++){o+=mist(vC+d*t)*s;t+=s;}float al=1.-exp(-o*.62);if(al<.004)discard;
  float mu=max(dot(normalize(vW-uEye),uSun),0.);vec3 c=uSunC*(.30+.55*pow(mu,5.))*mix(1.,.75,al)+uAmb*.95;gl_FragColor=vec4(aerial(c,vW)*al,al*.96);}` })); m.scale.set(R, R, L); m.position.z = -7; m.frustumCulled = false; m.renderOrder = 9; m.visible = false;
    let k = 0, w = 0; m.set = (cone, wing, dt) => { k += (cone - k) * Math.min(1, dt * (cone > k ? 16 : 9)); w += (wing - w) * Math.min(1, dt * (wing > w ? 9 : 4)); u.uK.value = k * (.94 + .06 * Math.random()); u.uG.value = w; m.visible = k > .015 || w > .015; return k; }; return m; };

  /* ---------- 12. quaternion rotation ---------- */
  // Attitude is one unit quaternion, never three angles, so a jet can loop, roll inverted or point straight up without gimbal lock.
  const dq = new Q(), a1 = new V(), a2 = new V(), a3 = new V();
  SL.rot = {
    // advance q by body rates w = (pitch up, yaw left, roll left) in radians per second: q <- q * exp(w dt / 2)
    spin(q, wx, wy, wz, dt) { const l = Math.sqrt(wx * wx + wy * wy + wz * wz), h = l * dt / 2; if (h < 1e-9) return q; const s = Math.sin(h) / l; dq.set(wx * s, wy * s, wz * s, Math.cos(h)); return q.multiply(dq).normalize(); },
    // same, about an axis fixed in the world
    turn(q, axis, ang) { dq.setFromAxisAngle(axis, ang); return q.premultiply(dq).normalize(); },
    axes(q, f, u, r) { f.set(0, 0, -1).applyQuaternion(q); u.set(0, 1, 0).applyQuaternion(q); r.set(1, 0, 0).applyQuaternion(q); },
    bank(q) { a1.set(1, 0, 0).applyQuaternion(q); a2.set(0, 1, 0).applyQuaternion(q); return Math.atan2(-a1.y, a2.y); },
    look(q, f) { a3.set(0, 0, 0); const m = new T.Matrix4(); m.lookAt(a3, f, Math.abs(f.y) > .98 ? a1.set(0, 0, 1) : a1.set(0, 1, 0)); return q.setFromRotationMatrix(m); },
    // Fly the nose toward world direction d the way a pilot does: roll the lift vector onto it, then pull. Returns turn rate used.
    chase(q, d, rate, dt, level) {
      a1.copy(d).applyQuaternion(dq.copy(q).conjugate()); const lx = a1.x, ly = a1.y, ang = Math.acos(clamp(-a1.z, -1, 1)), bank = SL.rot.bank(q), side = clamp(lx * 3, -1.25, 1.25);
      let roll = level || ang < .22 ? side - bank : Math.atan2(lx, ly); while (roll > PI) roll -= 2 * PI; while (roll < -PI) roll += 2 * PI; if (!level && ang >= .22 && ang < .5) { const k = (ang - .22) / .28; let e = side - bank; while (e > PI) e -= 2 * PI; while (e < -PI) e += 2 * PI; roll = lerp(e, roll, k); }
      const step = Math.min(ang, rate * dt * (level ? 1 : lerp(1, .42, clamp((Math.abs(roll) - .5) / 1.6, 0, 1) * clamp((ang - .3) / .4, 0, 1))));
      if (ang > 1e-4) { a2.set(0, 0, -1).applyQuaternion(q); a3.crossVectors(a2, d); if (a3.lengthSq() < 1e-8) a3.set(1, 0, 0).applyQuaternion(q); dq.setFromAxisAngle(a3.normalize(), step); q.premultiply(dq); }
      const rr = clamp(roll * 4, -3.8, 3.8) * (level ? .35 : 1); return SL.rot.spin(q, 0, 0, -rr, dt), step / Math.max(dt, 1e-4);
    }
  };
})();
