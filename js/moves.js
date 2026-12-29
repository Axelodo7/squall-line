// Air combat. How the other pilots fight: they read where you are, pick a move that answers it, and fly it through.
// skill 1 knows the breaks, 2 adds the vertical and the barrel roll, 3 strings them together and rarely repeats itself.
SL.moves = G => {
  'use strict';
  const V = THREE.Vector3, UP = new V(0, 1, 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = G.rnd, w = new V(), d = new V(), r = new V(), u = new V(), t = new V();
  let six = null, sixT = 0;
  // each move says how long it lasts and which way to pull while it does; k runs from 0 to 1
  const MOVES = {
    break: { len: [1.5, 2.5], turn: 1.75, spd: .98, dir(c, k, o) { o.copy(c.mvR).multiplyScalar(c.mvS).addScaledVector(c.fwd, .25); o.y = .10; } },
    scissors: { len: [3.4, 5], turn: 1.95, spd: .74, dir(c, k, o) { const s = Math.sin(c.mvT * 2.9) > 0 ? 1 : -1; o.crossVectors(c.fwd, UP).normalize().multiplyScalar(s * c.mvS).addScaledVector(c.fwd, .7); o.y = .04; } },
    barrel: { len: [2.2, 2.8], turn: 2.3, spd: .68, dir(c, k, o) { const a = k * 7.4 * c.mvS; o.copy(c.mvF).addScaledVector(c.mvR, Math.cos(a) * .95).addScaledVector(UP, Math.sin(a) * .95); } },
    split: { len: [2.8, 3.4], turn: 2.0, spd: 1.12, low: 760, dir(c, k, o) { const a = k * 3.3; o.copy(c.mvF).multiplyScalar(Math.cos(a)).addScaledVector(UP, -Math.sin(a)).addScaledVector(c.mvR, .10 * c.mvS); } },
    loop: { len: [3.2, 4], turn: 2.0, spd: .92, high: 2500, dir(c, k, o) { const a = k * 3.4; o.copy(c.mvF).multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a) * 1.05).addScaledVector(c.mvR, .16 * c.mvS); } },
    brake: { len: [1.3, 1.8], turn: .9, spd: .42, dir(c, k, o) { o.copy(c.mvF); o.y += .22; } },
    extend: { len: [2.4, 4], turn: .9, spd: 1.22, dir(c, k, o) { o.copy(c.mvF).addScaledVector(c.mvR, .2 * c.mvS); o.y = -.05; } },
    yoyo: { len: [1.8, 2.6], turn: 1.6, spd: .9, dir(c, k, o) { t.subVectors(G.P.pos, c.pos).normalize(); o.copy(t); o.y += k < .55 ? .75 : -.45; } } };
  const KNOWS = { 1: ['break', 'break', 'extend', 'scissors'], 2: ['break', 'scissors', 'barrel', 'split', 'loop', 'brake', 'extend'], 3: ['scissors', 'barrel', 'split', 'loop', 'brake', 'barrel', 'break'] };
  function start(c, name) { const m = MOVES[name]; c.mv = name; c.mvT = 0; c.mvL = rnd(m.len[0], m.len[1]); c.mvF = (c.mvF || new V()).copy(c.fwd); c.mvR = (c.mvR || new V()).crossVectors(c.fwd, UP).normalize(); d.subVectors(G.P.pos, c.pos); c.mvS = d.dot(c.mvR) >= 0 ? 1 : -1; if (name === 'extend') c.mvS *= -1; c.last = name; G.call(c, name); }
  function choose(c, set) { const g = Math.max(0, G.land(c.pos.x, c.pos.z)), ok = set.filter(n => n !== c.last && !(MOVES[n].low && c.pos.y - g < MOVES[n].low) && !(MOVES[n].high && c.pos.y > MOVES[n].high)); return ok[Math.floor(Math.random() * ok.length)] || 'break'; }
  function fly(c, dt) {
    if (c.tgt === undefined || !c.tgt || c.tgt.dead || (c.tt = (c.tt || 0) - dt) < 0) { c.tt = 4; const al = c.prey; c.tgt = al && !al.dead ? al : null; if (!c.tgt) { if (c.team === 1 && !G.P.dead) c.tgt = G.P; else return false; } } const tg = c.tgt, me = tg === G.P; if (tg.dead) return false;
    const skill = c.skill, D = c.def, hard = { Breeze: .82, Gale: 1, Hurricane: 1.14 }[G.diff]; let turn = D.turn * (skill > 1 ? 1.12 : 1) * hard, spd = D.spd;
    d.subVectors(tg.pos, c.pos); const dist = d.length(); d.divideScalar(dist); const nose = c.fwd.dot(d), theirs = -tg.fwd.dot(d), closing = d.dot(t.subVectors(c.vel, tg.vel)); // theirs: how squarely the other one points at me
    c.react = (c.react || 0) - dt; const hunted = me && dist < 1250 && theirs > .955, shotAt = me && G.missiles.some(m => m.own && m.tgt === c);
    c.fear = hunted ? (c.fear || 0) + dt : Math.max(0, (c.fear || 0) - dt * 1.5);
    if (c.mv) { const m = MOVES[c.mv]; c.mvT += dt; const k = c.mvT / c.mvL; if (k >= 1) { c.mv = null; c.react = [0, 1.5, .8, .35][skill]; } else { m.dir(c, k, w); w.normalize(); turn = Math.max(turn, .72 * hard) * m.turn; spd *= m.spd; } }
    if (!c.mv) { // answer what is happening, or press the attack
      if ((c.fear > [0, 1.0, .65, .38][skill] || shotAt) && c.react < 0) { const close = dist < 430 && closing < -10; start(c, skill > 1 && close && Math.random() < .6 ? (Math.random() < .5 ? 'brake' : 'barrel') : choose(c, KNOWS[skill])); w.copy(c.fwd); c.fear = 0; }
      else if (dist < 200) { start(c, skill > 1 && Math.random() < .5 ? 'loop' : 'extend'); w.copy(c.fwd); }
      else if (skill > 1 && nose > .5 && nose < .94 && dist < 900 && closing > 60 && Math.random() < dt * .8) { start(c, 'yoyo'); w.copy(c.fwd); }
      else { G.lead(c, tg, w).sub(c.pos).normalize(); spd *= dist > 1500 ? 1.2 : nose > .8 && dist < 600 ? clamp(tg.spd / D.spd, .62, 1.15) : 1; }
      // the player stamped on the brakes with somebody right behind: they go sailing past
      if (me && nose > .9 && dist < 520 && G.P.fwd.dot(d) > .72 && c.spd - tg.spd > 26 && !c.over) { c.over = 2.6; G.pop('OVERSHOOT +75', c.pos); G.score(75); G.ping(700, 2); }
      if (c.over > 0) { c.over -= dt; w.copy(c.fwd); w.y += .04; turn = .25; spd = D.spd * 1.12; if (c.over <= 0) c.over = 0; }
      // guns, and now and then a missile
      c.fire -= dt; if (!c.over && nose > .987 && dist < 930 && c.fire < 0 && c.burst <= 0) { c.burst = [0, 7, 9, 12][skill]; c.fire = [0, 2.4, 1.9, 1.5][skill]; } c.msl -= dt; if (!G.mock && G.rockets && me && nose > .93 && dist > 700 && dist < 2300 && c.msl < 0 && !G.missiles.some(m => m.team === 1)) { c.msl = rnd(11, 18) * (skill > 2 ? .65 : 1); G.missile(c, tg); } }
    if (c.burst > 0 && (c.bt = (c.bt || 0) - dt) <= 0) { c.bt = .1; c.burst--; const a = G.aim * (skill > 2 ? .85 : 1); G.lead(c, tg, r).sub(c.pos).normalize(); if (c.fwd.dot(r) < .97) r.copy(c.fwd); r.x += rnd(-a, a); r.y += rnd(-a, a); r.z += rnd(-a, a); G.shoot(c, r.normalize(), c.team ? 4 : 3, G.mock ? '#ffd23f' : c.team ? '#ff5c8a' : '#b8fff0'); if (dist < 700) G.gun(c.pos); }
    // never into the ground, never off the map
    const gx = c.pos.x + c.fwd.x * 420, gz = c.pos.z + c.fwd.z * 420, floor = (c.floor || 0), gh = Math.max(floor, G.land(gx, gz), G.land(c.pos.x, c.pos.z), G.land(c.pos.x + c.fwd.x * 950, c.pos.z + c.fwd.z * 950) - 60); if (c.pos.y < gh + 170) { if (c.mv === 'split') c.mv = null; w.y += clamp((gh + 190 - c.pos.y) / 110, .2, 2.4); turn = Math.max(turn, 1.4); } if (c.pos.y > 3000) w.y -= 1; const R = c.arena || 9000; if (Math.hypot(c.pos.x, c.pos.z) > R) { w.x -= c.pos.x / 6000; w.z -= c.pos.z / 6000; }
    c.mode = c.mv ? 'evade' : 'attack'; c.spd += (spd - c.spd) * Math.min(1, dt * (c.mv === 'brake' ? 2.6 : 1.3)); G.steer(c, w.normalize(), turn, dt);
    if (c.hp < c.max * .45 && Math.random() < dt * 14) SL.fx.smoke(c.pos, t.copy(c.vel).multiplyScalar(.25), { s0: 1.2, s1: rnd(9, 15), life: rnd(2.4, 4.2), drag: 2, lum: .14, op: .55, heat: c.hp < c.max * .25 ? .8 : .25, cool: 7 });
    if (me && dist < 950 && nose > .93 && G.P.fwd.dot(d) > .55) { six = c; sixT = .35; } return true; }
  return { fly, start, get six() { return six && !six.dead && sixT > 0 ? six : null; }, tick(dt) { sixT -= dt; }, clear() { six = null; sixT = 0; }, MOVES };
};
