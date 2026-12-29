// The Bellwether: an old guard ship, taken by raiders with her crew locked below. Original design, 350 meters long.
// She steams toward -z. Her flight deck is the after half of the ship, so a landing is made over the stern.
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, C = SL.Craft, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const paint = [.3, .45], matte = [.08, .85], paved = [.02, .96], glass = [1, .06], steel = [.9, .4], DECK = 17.2;
  class Yard extends C {
    hull(...o) { super.hull(...o); return this; }
    up(S, n, col, o) { const a = this.p.length; this.hull(S, n, col, o); for (let i = a; i < this.p.length; i += 3) { const y = this.p[i + 1], z = this.p[i + 2]; this.p[i + 1] = z; this.p[i + 2] = -y; } return this; } }
  const H = '#8d9ba3', H2 = '#73828b', D = '#2b363c', Y = '#e0a21a', W = '#e6e8e0', R = '#6b2a20';
  const torp = () => { const g = new Yard(); g.use([.6, .3]).hull([[-2.9, .06, .06, .06, 0, 2], [-2.6, .24, .24, .24, 0, 2], [-2, .3, .3, .3, 0, 2], [1.6, .3, .3, .3, 0, 2], [2.8, .1, .1, .1, 0, 2]], 14, z => z < -1.7 ? '#d9822b' : '#2f3d44'); for (const [x, y] of [[.3, 0], [-.3, 0], [0, .3], [0, -.3]]) g.box(x, y, 2.4, x ? .4 : .04, y ? .4 : .04, .6, Y); return g.done(); };
  // weather balloon, its instrument pod, and the pod's parachute
  const balloon = () => { const g = new Yard(); g.use([.1, .5]).up([[-19, .8, .8, .8, 0, 2], [-14, 6, 6, 6, 0, 2], [-4, 13.4, 13.4, 13.4, 0, 2], [6, 14.6, 14.6, 14.6, 0, 2], [13, 9.6, 9.6, 9.6, 0, 2], [16.5, .6, .6, .6, 0, 2]], 28, (y, a) => y > 2 && y < 5 ? Y : (a / 30 | 0) % 2 ? '#f3efe2' : '#e2ddcc').use([.4, .5]); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.slab([[x * .8 - .06, -19, z * .8], [x * .8 + .06, -19, z * .8], [x * 1.6 + .06, -33, z * 1.6], [x * 1.6 - .06, -33, z * 1.6]], [0, 0, .06], D); return g.done(); };
  const pod = () => { const g = new Yard(); g.use(paint).box(0, 0, 0, 4.4, 4.4, 4.4, '#17616c').box(0, 0, 0, 4.7, 1.1, 4.7, Y).box(0, 2.6, 0, 3.4, .8, 3.4, W); for (const s of [-1, 1]) g.use(steel).box(s * 2.7, 1.2, 0, .3, 6, .3, '#c9d2d3').box(s * 3.4, 4.2, 0, 1.6, .2, .2, '#c9d2d3'); g.lamp(0, -2.8, 0, .8, '#ffd08a'); return g.done(); };
  const chute = () => { const g = new Yard(); g.use([.03, .9]).up([[14, 11, 11, 11, 0, 2], [18, 10, 10, 10, 0, 2], [21.4, 6.4, 6.4, 6.4, 0, 2], [22.8, .8, .8, .8, 0, 2]], 24, (y, a) => (a / 30 | 0) % 2 ? '#e8581c' : '#f3efe2', { open: 'front' }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, x = Math.cos(a), z = Math.sin(a); g.slab([[x * 10.8 - .05, 14, z * 10.8], [x * 10.8 + .05, 14, z * 10.8], [x + .05, 3, z], [x - .05, 3, z]], [0, 0, .05], D); } return g.done(); };
  SL.WARSHIP = { turrets: [[0, 15.2, -112], [0, 21.2, -82], [0, 22.2, 12]], guns: [[17, 23.5, -62], [-17, 23.5, -62], [18.4, 18.5, -12], [-18.4, 18.5, -12], [18, 18, 22], [-18, 18, 22]] };
  const older = SL.models; SL.models = () => Object.assign(older(), { torp: torp(), balloon: balloon(), pod: pod(), chute: chute() });

  // The ship as a place to land: same shape of object as an airfield, but it moves.
  const a = new V();
  SL.ShipDeck = class { constructor(craft) { this.c = craft; this.pos = new V(craft.pos.x, DECK, craft.pos.z); this.vel = craft.vel; this.half = 17; this.start = 160; this.td = 136; this.end = 34; this.net = 72; this.slope = .078; this.wire = true; this.name = 'the Bellwether'; }
    step() { this.pos.set(this.c.pos.x, DECK + this.c.pos.y, this.c.pos.z); } remove() { }
    h(x, z) { x = Math.abs(x - this.pos.x); z -= this.pos.z; if (z < -176 || z > 172 || x > 23) return -1e9; if (z > 28) return x < 21 ? this.pos.y : -1e9; if (x > 2 + (z + 177) * .24) return -1e9; if (z > -64 && z < 0) return x < 5 && z < -34 ? 68 : x < 13 ? 40 : x < 17 ? 23 : 13; return z > -124 && x < 9 ? 24 : 13; }
    on(x, z) { return Math.abs(x - this.pos.x) < this.half + 4 && z - this.pos.z < 178 && z - this.pos.z > this.end - 6; }
    at(o, x, y, z) { return o.set(x, y, z).add(this.pos); }
    lights(eye, t, dark, landing) { const FX = SL.fx, far = eye.distanceTo(this.pos); if (far > 7000) return; const s = clamp(far * .0015, .5, 3.6); for (let i = 0; i < 9; i++) for (const e of [-1, 1]) FX.glow(this.at(a, e * 18.4, .6, 168 - i * 16.5), s, 5, 4, 2.4, .5); for (let i = -3; i <= 3; i++) FX.glow(this.at(a, i * 5, .5, 171), s, .5, 5, 2, .5);
      if (landing) { const d = eye.z - this.pos.z - this.td, q = (eye.y - this.pos.y) / Math.max(60, d); for (let i = 0; i < 4; i++) { const w = q > this.slope * (.62 + .25 * i); FX.glow(this.at(a, -21.5 - i * 2.6, 2.4, this.td - 8), s * 1.7, w ? 9 : 10, w ? 8.6 : .5, w ? 7.4 : .3, .5); } } } };
})();
