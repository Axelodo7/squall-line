// Battle damage. Every hit leaves a mark on the skin where it landed; the worse the airframe gets, the more is missing,
// leaking and burning. The marks are drawn by the paint shader (jet.js) from a short list of wounds kept with each aircraft.
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, MAX = 10, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a), a = new V(), b = new V(), v = new V();
  SL.WOUNDS = MAX;
  // the point on a model's skin nearest to somewhere around it
  const nearest = (geo, p, out) => { const P = geo.attributes.position.array; let best = 1e9, at = 0; for (let i = 0; i < P.length; i += 9) { const x = P[i] - p.x, y = P[i + 1] - p.y, z = P[i + 2] - p.z, d = x * x + y * y + z * z; if (d < best) { best = d; at = i; } } return out.set(P[at], P[at + 1], P[at + 2]); };
  // an aircraft gets paint of its own the first time it is hit; all of them share one compiled shader
  function own(c) { if (c.skin) return c.skin; const m = c.skin = SL.craftMaterial(), was = c.mesh.material; c.mesh.traverse(o => { if (o.isMesh && o.material === was) o.material = m; }); c.wounds = []; return m; }
  function write(c) { const m = c.skin; c.wounds.forEach((w, i) => m.wounds[i].set(w.x, w.y, w.z, w.tear ? -w.r : w.r)); m.woundN.value = c.wounds.length; }
  function mark(c, p, r, tear) { const W = c.wounds, near = !tear && W.find(w => !w.tear && Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z) < w.r * .8); if (near) near.r = Math.min(1.7, near.r + r * .35); else { if (W.length >= MAX) { const small = W.filter(w => !w.tear).sort((x, y) => x.r - y.r)[0]; if (!small) return; W.splice(W.indexOf(small), 1); } W.push({ x: p.x, y: p.y, z: p.z, r, tear: !!tear }); } write(c); }
  // pieces that come away, in order, as the airframe of a Petrel gets worse: [damage level, side, x, y, z, radius]
  const TEARS = [[.42, 1, 7.3, .27, .55, 1.15], [.58, 0, 0, 4.95, 8.9, .95], [.70, -1, 5.3, .17, 1.75, .85], [.82, 1, 9.5, .35, -2.1, 1.55]];
  function hit(c, world, amount, chunk) { const geo = c.mesh.geometry; if (!geo || !geo.attributes.mr) return; own(c); a.copy(world).sub(c.pos).applyQuaternion(b4.copy(c.q).invert()); nearest(geo, a, b); const size = clamp(.32 + amount * .045, .4, 1.5) * (c.def.r > 20 ? 1.6 : 1); mark(c, b, size); c.lean_ = (c.lean_ || 0) + Math.sign(b.x || 1) * amount; const lvl = 1 - c.hp / c.max;
    if (c.type === 'petrel') { const side = c.lean_ < 0 ? -1 : 1; for (const q of TEARS) { const k = q[0]; if (lvl >= k && !(c.torn || (c.torn = {}))[k]) { c.torn[k] = true; if (!c.side_) c.side_ = side; a.set((q[1] ? q[1] * c.side_ : 0) * q[2], q[3], q[4]); mark(c, a, q[5], true); if (chunk) chunk(a.applyQuaternion(c.q).add(c.pos).clone(), q[5]); } } }
    else if (lvl > .55 && !c.torn && c.def.jets) { c.torn = true; mark(c, b, .9 * (c.def.r > 20 ? 1.8 : 1), true); if (chunk) chunk(a.copy(world).clone(), .9); } }
  const b4 = new T.Quaternion(), at = (c, w, o) => o.set(w.x, w.y, w.z).applyQuaternion(c.q).add(c.pos);
  // what streams out of the wounds: vapor first, then oil smoke, then fire
  function step(c, dt, dark) { if (!c.wounds || !c.wounds.length || c.dead) return; const FX = SL.fx, hp = c.hp / c.max, W = c.wounds, big = W.filter(w => w.tear), src = (big.length ? big : W), n = src.length, w = src[Math.floor(Math.random() * n)]; c.skin.burn.value += ((hp < .34 ? 1 : hp < .55 ? .35 : .08) - c.skin.burn.value) * Math.min(1, dt * 2);
    v.copy(c.vel).multiplyScalar(.55); if (hp < .82 && Math.random() < dt * 34) FX.smoke(at(c, w, a), v, { s0: .16, s1: rnd(1.2, 2.4), life: rnd(.5, 1.1), drag: 2.6, lum: .95, op: .34 * clamp((.9 - hp) * 3, .3, 1) });
    if (hp < .58) { v.copy(c.vel).multiplyScalar(.35); for (let i = 0; i < 2; i++) if (Math.random() < dt * 34) FX.smoke(at(c, src[Math.floor(Math.random() * n)], a), v, { s0: .35, s1: rnd(3.5, 7.5), life: rnd(1.2, 2.6), drag: 2, lum: hp < .34 ? .10 : .22, op: .55, heat: hp < .34 ? .9 : .15, cool: 6 }); }
    if (hp < .34) { const f = src[0]; at(c, f, a); const k = .7 + .3 * Math.sin(c.seed + performance.now() * .031); FX.glow(a, 1.1 * k, 4.2, 1.5, .3, .6); FX.lamp(a, .8 * k, 1, .5, .2, 40); for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) FX.smoke(a, v.copy(c.vel).multiplyScalar(rnd(.6, .85)), { s0: rnd(.3, .55), s1: rnd(1, 2), life: rnd(.12, .3), drag: 1.5, lum: .12, op: .55, heat: .62, cool: 2.4 }); if (Math.random() < dt * 5) for (let i = 0; i < 9; i++) FX.spark(a, b.copy(c.vel).multiplyScalar(.8).add(v.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14))), rnd(.15, .5), 1.5, .035, .9); } }
  SL.damage = { hit, step, drop(c) { if (c.skin) { c.skin.dispose(); c.skin = null; } } };
})();
