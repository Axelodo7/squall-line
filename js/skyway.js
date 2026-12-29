// Weather that matters. Lightning close by knocks out missile seekers, yours and theirs. High over the ice your wings freeze,
// until you come down or light the burner. Warm ground sends up columns of rising air that carry you up and refill the burner.
window.SL = window.SL || {};
SL.skyway = G => {
  'use strict';
  const V = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, a1 = new V(), a2 = new V(); let cols = [], ice = 0, jam = 0, up = 0, told = {}; const ICE = new THREE.Color(.75, .85, .95), frost = document.getElementById('frost');
  const once = (k, f) => { if (!told[k]) { told[k] = true; f(); } };
  SL.skywayCols = () => cols; SL.skywayJam = () => jam;
  return {
    get ice() { return ice; }, get jam() { return jam; }, get up() { return up; }, get columns() { return cols; },
    reset(m) { cols = []; ice = jam = up = 0; told = {}; frost.style.opacity = 0; if (!m || !m.lift) return; const S = m.seed * 7.3; for (let i = 0; i < 900 && cols.length < m.lift; i++) { const x = Math.sin(i * 12.9898 + S) * 5600, z = Math.sin(i * 78.233 + S) * 5200 - 600, h = G.land(x, z); if (h < 6 || h > 620 || cols.some(c => Math.hypot(c.x - x, c.z - z) < 1500)) continue; cols.push({ x, z, h, top: h + 1500 }); } },
    // a bolt has just struck this far from the player
    bolt(d) { if (d > 2900 || G.phase !== 'fight') return; jam = Math.max(jam, 2.2 + (1 - d / 2900) * 1.2); G.ping(130, 2); for (const m of G.missiles) if (m.t > .5 && Math.random() < .6) { m.tgt = null; m.blind = 2; } once('jam', () => G.say('Tallow', 'That strike blinded your seeker. It will clear in a moment. Theirs is blind too.')); },
    step(p, dt, m) { jam = Math.max(0, jam - dt); up = 0;
      if (m.ice) { const high = p.pos.y > m.ice; ice = clamp(ice + (high && !p.boost ? .062 : -(p.boost ? .24 : .12)) * dt, 0, 1); if (ice > .4) once('ice', () => G.say('Tallow', 'You are icing up, Petrel. Get down where it is warmer, or use the afterburner to melt it.')); if (ice > .5 && Math.random() < dt * 5) SL.fx.chunk(a1.set(rnd(-7, 7), .4, rnd(-2, 3)).applyQuaternion(p.q).add(p.pos), a2.copy(p.vel).multiplyScalar(.7).add(new V(rnd(-5, 5), rnd(-3, 6), rnd(-5, 5))), rnd(.05, .14), ICE, 1.6, 0); } else ice = 0;
      frost.style.opacity = (Math.pow(ice, 1.3) * .9).toFixed(3);
      for (const c of cols) { const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz); if (d < 3600) for (let k = 0; k < 2; k++) if (Math.random() < dt * 9) { const a = rnd(0, 6.283), r = rnd(30, 125), y = c.h + rnd(4, 1150); a1.set(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r); a2.set(-Math.sin(a) * 13, rnd(18, 30), Math.cos(a) * 13); SL.fx.smoke(a1, a2, { s0: rnd(3, 7), s1: rnd(20, 36), life: rnd(3, 5.5), drag: .06, lum: .98, op: .27 }); }
        if (d < 165 && p.pos.y < c.top) { up = 1 - d / 165; p.pos.y += (16 + 22 * up) * dt; p.spd += 9 * up * dt; p.ab = Math.min(1, p.ab + .22 * dt); once('up', () => { G.ping(520, 3); G.pop('RISING AIR', p.pos.clone().addScaledVector(p.vel, .7)); G.say('Bracken', 'You have found a thermal! Circle in it, and it will carry you up for nothing.'); }); } } },
    // what the pilot is told, if anything
    get word() { return jam > 0 ? 'STATIC, NO LOCK' : ice > .45 ? 'ICE ON THE WINGS' : ''; } };

};
