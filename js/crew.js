// What the jets need on the ground: wheels, a boarding ladder and chocks. The people are in people.js.
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, Q = T.Quaternion, C = SL.Craft, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, bump = (x, w) => Math.exp(-(x * x) / (w * w));
  // the paint shader treats these roughness values as materials: .90 cloth, .88 skin, .885 hair, .89 rubber
  const cloth = [.03, .90], skin = [0, .88], hair = [0, .885], hard = [.2, .32], glass = [1, .05], wet = [0, .05], rubber = [.04, .89], brass = [.95, .35];
  class Body extends C {
    hull(...o) { super.hull(...o); return this; }
    // a limb or a torso, stood upright: rows are [height, half width, front, back, forward shift, squareness]
    up(S, n, col, o) { const a = this.p.length; this.hull(S, n, col, o); for (let i = a; i < this.p.length; i += 3) { const y = this.p[i + 1], z = this.p[i + 2]; this.p[i + 1] = z; this.p[i + 2] = -y; } return this; }
    // everything f draws is moved by (x, y, z) and mirrored for the left side
    shift(x, y, z, mir, f) { const a = this.p.length; f(this); for (let i = a; i < this.p.length; i += 3) { this.p[i] = this.p[i] * (mir ? -1 : 1) + x; this.p[i + 1] += y; this.p[i + 2] += z; } return this; }
    // a closed skin over directions: f(theta round, phi up) gives a point
    skinOver(nu, nv, f, col) { const P = []; for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i < nu; i++) r.push(f(i / nu * 2 * PI, (j / nv - .5) * PI)); P.push(r); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (i + 1) % nu, a = P[j][i], c = P[j + 1][k]; if (!a || !P[j][k] || !c || !P[j + 1][i]) continue; if (typeof col !== 'function') { this.quad(a, P[j][k], c, P[j + 1][i], col); continue; } for (const q of [a, P[j][k], c, a, c, P[j + 1][i]]) { const t = col(q[0], q[1], q[2]), l = SL.lin(typeof t === 'string' ? t : '#' + t.getHexString()); this.p.push(q[0], q[1], q[2]); this.c.push(l.r, l.g, l.b); this.r.push(this.mr[0], this.mr[1]); } } return this; }
  }

  /* ---------- what the jet needs on the ground: wheels, a boarding ladder, chocks ---------- */
  SL.RIDE = 3.12; // height of the jet's centre above the ground on its wheels
  const wheel = (g, x, y, z, r, w) => { const N = 22, P = (a, q, s) => [x + s * w, y + Math.sin(a) * q, z + Math.cos(a) * q]; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI; g.use(rubber).quad(P(a, r * .93, -1), P(b, r * .93, -1), P(b, r, -.6), P(a, r, -.6), '#17191a').quad(P(a, r, -.6), P(b, r, -.6), P(b, r, .6), P(a, r, .6), '#1f2223').quad(P(a, r, .6), P(b, r, .6), P(b, r * .93, 1), P(a, r * .93, 1), '#17191a'); for (const s of [-1, 1]) { g.quad(P(a, r * .93, s), P(b, r * .93, s), P(b, r * .56, s * .9), P(a, r * .56, s * .9), '#1b1e1f'); g.use([.9, .4]).quad(P(a, r * .56, s * .9), P(b, r * .56, s * .9), P(b, r * .12, s * .7), P(a, r * .12, s * .7), i % 4 ? '#c3cac8' : '#7d8789').use(rubber); } } };
  const strut = (g, x, y0, y1, z, r) => { g.use([.3, .36]).up([[y0, r * 1.35, r * 1.35, r * 1.35, -z, 2], [(y0 + y1) / 2, r * 1.25, r * 1.25, r * 1.25, -z, 2]], 14, '#e4e9e5', { x, sub: 1 }).use([.95, .18]).up([[(y0 + y1) / 2, r * .85, r * .85, r * .85, -z, 2], [y1, r * .85, r * .85, r * .85, -z, 2]], 14, '#c9d2d3', { x, sub: 1 }); };
  const legs = { // each leg is built around its own hinge
    nose: () => { const g = new Body(); strut(g, 0, 0, -1.98, 0, .085); wheel(g, -.17, -2.02, 0, .34, .085); wheel(g, .17, -2.02, 0, .34, .085); g.use([.9, .4]).box(0, -2.02, 0, .34, .09, .09, '#8b9598').box(0, -1.2, -.12, .07, .07, .5, '#8b9598').box(0, -.95, .28, .06, .06, .7, '#8b9598').use([.22, .36]).box(.24, -.28, .1, .022, .5, .95, '#e8eeea').box(-.24, -.28, .1, .022, .5, .95, '#e8eeea'); g.use([0, .2]).ball(0, -1.02, -.16, .11, '#fff6dc', .7); return g.done(); },
    main: s => { const g = new Body(); strut(g, 0, 0, -2.5, 0, .11); wheel(g, s * .24, -2.62, 0, .5, .13); g.use([.9, .4]).box(s * .1, -2.6, 0, .3, .13, .13, '#8b9598').slab([[-s * .05, -.1, -.05], [-s * .05, -.1, .05], [-s * .05, -1.5, .05], [-s * .05, -1.5, -.05]], [.03, 0, 0], '#8b9598').box(-s * .28, -.75, 0, .62, .07, .07, '#8b9598').use([.22, .36]).box(s * .16, -.85, 0, .035, 1.35, .75, '#e8eeea'); return g.done(); } };
  const ladder = () => { const g = new Body(); g.use([.3, .4]); for (const s of [-1, 1]) g.box(s * .21, 1.98, 0, .05, 3.98, .06, '#f0ab12'); for (let i = 1; i < 13; i++) g.use([.9, .4]).box(0, i * .32, 0, .4, .035, .05, '#c9d2d3'); g.use(rubber).box(-.21, .02, 0, .1, .05, .14, '#1f2223').box(.21, .02, 0, .1, .05, .14, '#1f2223').use([.3, .4]).box(0, 3.99, -.16, .47, .05, .36, '#f0ab12'); return g.done(); };
  const chock = () => { const g = new Body(); g.use([.1, .7]).slab([[-.2, 0, -.16], [.2, 0, -.16], [.2, .2, 0], [-.2, .2, 0]], [0, .02, .02], '#f0ab12').slab([[-.2, 0, .16], [.2, 0, .16], [.2, .2, 0], [-.2, .2, 0]], [0, .02, -.02], '#f0ab12'); return g.done(); };
  const older = SL.models; SL.models = () => Object.assign(older(), { gearNose: legs.nose(), gearL: legs.main(-1), gearR: legs.main(1), ladder: ladder(), chock: chock() });
  // three legs that fold: 0 is up and hidden, 1 is down and locked
  SL.gear = (G, mat) => { const o = new T.Group(), L = [['gearNose', 0, -.72, -5.75, -1.5], ['gearL', -1.72, .0, 2.35, 1.5], ['gearR', 1.72, .0, 2.35, 1.5]].map(([k, x, y, z, fold]) => { const m = new T.Mesh(G[k], mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.fold = fold; o.add(m); return m; }); o.k = 1; o.set = v => { o.k = v; o.visible = v > .02; for (const m of L) { const s = v * v * (3 - 2 * v); m.rotation.x = (1 - s) * m.fold; } }; return o; };
})();
