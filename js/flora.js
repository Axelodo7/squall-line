// Forests, and the carpet that forests, boulders and bushes are all laid on. The land is cut into tiles. The first time a tile comes
// into range the rule for each plant decides what stands there; after that the answer is kept, and only tiles in front of the camera
// are drawn. Beyond the trees the terrain shader paints canopy.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, phone = matchMedia('(pointer:coarse)').matches, TILE = 8, dir = new T.Vector3();
  // o: name, shape {p,n,i}, gap between spots, reach, most instances, frag, uniforms, vertex (extra motion), rule(x, z, a, b, e) -> [height, size, steepness] or null
  SL.Carpet = class {
    constructor(o) { this.o = o; this.on = true; this.C = o.gap * TILE; this.tiles = new Map(); const geo = this.geo = new T.InstancedBufferGeometry(), g = o.shape; geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3)); geo.setIndex(g.i);
      this.a = new T.InstancedBufferAttribute(new Float32Array(o.most * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(o.most * 4), 4); this.a.usage = this.b.usage = T.DynamicDrawUsage; geo.setAttribute('iA', this.a); geo.setAttribute('iB', this.b); geo.instanceCount = 0;
      const u = this.u = Object.assign({ uReach: { value: o.reach }, uHole: { value: o.hole || 0 }, uSway: { value: 0 } }, o.uniforms, SL.U);
      const m = this.mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, vertexShader: `attribute vec4 iA,iB;uniform vec3 uEye;uniform float uReach,uHole,uRise,uTime,uSway,uSnowL;varying vec3 vW,vN,vL;varying vec4 vT;
void main(){vL=position;vec2 o=abs(iA.xz-uEye.xz);float far=max(o.x,o.y),s=iA.w*(1.-smoothstep(uReach*.82,uReach,far))*(uHole>0.?smoothstep(uHole,uHole*1.12,far):1.);gl_Position=vec4(2.,2.,2.,1.);vW=vN=vec3(0.);vT=vec4(0.);if(uRise<.98||s<.2)return;
  float r=iB.x*6.283;mat2 m=mat2(cos(r),sin(r),-sin(r),cos(r));vec3 p=position;p.xz=m*p.xz*(.82+.45*iB.y);vN=normal;vN.xz=m*vN.xz;vec3 w=vec3(iA.x,iA.y,iA.z);${o.vertex}vW=w+p*s;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`, fragmentShader: SL.AIR + o.frag })); m.frustumCulled = false; m.visible = false; }
    clear() { this.tiles.clear(); this.geo.instanceCount = 0; }
    tile(cx, cz) { const o = this.o, out = []; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const x = cx * TILE + i, z = cz * TILE + j; let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.round(o.gap) * 97; h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; const a = (h & 1023) / 1023, b = (h >>> 10 & 1023) / 1023, e = (h >>> 20 & 4095) / 4095, X = (x + a) * o.gap, Zz = (z + b) * o.gap, r = o.rule(X, Zz, a, b, e); if (r) out.push(X, r[0], Zz, r[1], b, a * 7.3 % 1, e * 13.7 % 1, r[2]); } return new Float32Array(out); }
    update(eye, cam, share) { const { C, tiles, o } = this, R = o.reach, E = cam ? cam.getWorldDirection(dir) : null, lim = cam ? Math.cos(Math.min(1.45, Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect)) + .06)) : -1, a = this.a.array, b = this.b.array, cap = Math.floor(o.most * share); let n = 0, fresh = 0;
      if (tiles.size > 3000) tiles.clear();
      for (let cz = Math.floor((eye.z - R) / C); cz <= (eye.z + R) / C; cz++) for (let cx = Math.floor((eye.x - R) / C); cx <= (eye.x + R) / C; cx++) {
        const dx = (cx + .5) * C - eye.x, dz = (cz + .5) * C - eye.z; if (o.hole && Math.max(Math.abs(dx), Math.abs(dz)) + C / 2 < o.hole) continue; if (E) { const dy = -Math.min(eye.y, 400) * .5, d = Math.hypot(dx, dy, dz); if (d > C * 1.6 && (dx * E.x + dy * E.y + dz * E.z) / d < lim - C * .95 / d) continue; }
        const key = (cx + 4096) * 8192 + cz + 4096; let t = tiles.get(key); if (!t) { if (++fresh > 40 && n) continue; tiles.set(key, t = this.tile(cx, cz)); }
        for (let i = 0; i < t.length && n < cap; i += 8, n++) { const k = n * 4; a[k] = t[i]; a[k + 1] = t[i + 1]; a[k + 2] = t[i + 2]; a[k + 3] = t[i + 3]; b[k] = t[i + 4]; b[k + 1] = t[i + 5]; b[k + 2] = t[i + 6]; b[k + 3] = t[i + 7]; } }
      this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.a.updateRange.count = this.b.updateRange.count = n * 4; this.a.needsUpdate = this.b.needsUpdate = true; } }
    hide() { this.mesh.visible = false; }
  };
  function conifer(tiers, sides, trunk) { // unit height, drooping tiers
    const p = [], n = [], ix = []; const cone = (y0, y1, r) => { const b = p.length / 3; for (let i = 0; i < sides; i++) { const a = i / sides * 6.2832, x = Math.cos(a), z = Math.sin(a), rr = r * (i % 2 ? .82 : 1.08); p.push(x * rr, y0 - (i % 2 ? 0 : .02), z * rr); n.push(x * .86, .5, z * .86); } p.push(0, y1, 0); n.push(0, 1, 0); for (let i = 0; i < sides; i++) ix.push(b + i, b + sides, b + (i + 1) % sides); };
    for (let t = 0; t < tiers; t++) { const k = t / tiers; cone(.1 + k * .72, .1 + k * .72 + .9 / tiers * (tiers > 1 ? 1.12 : 1), .20 * (1 - k * .74)); }
    if (trunk) { const b = p.length / 3; for (let i = 0; i < 3; i++) { const a = i * 2.0944; for (const y of [0, .16]) { p.push(Math.cos(a) * .018, y, Math.sin(a) * .018); n.push(Math.cos(a), 0, Math.sin(a)); } } for (let i = 0; i < 3; i++) { const q = b + i * 2, w = b + (i + 1) % 3 * 2; ix.push(q, q + 1, w, w, q + 1, w + 1); } }
    return { p, n, i: ix };
  }
  const NEEDLES = `varying vec3 vW,vN;varying vec4 vT;varying vec3 vL;void main(){float rim=2.*(1.-vN.y),nd=1.-smoothstep(160.,430.,distance(vW,uEye)),br=1.;if(nd>0.&&rim<1.02){float a=atan(vL.z,vL.x),q=a*(5.5-vT.x*2.5)+floor(vT.x*9.)*1.7,z=abs(fract(q)-.5)*2.,f=abs(fract(q*4.+rim*5.)-.5)*2.;br=mix(1.,.55+.75*(1.-z)+.25*f,nd);if(rim>1.-(.52*z+.16*f)*nd)discard;}vec3 n=normalize(vN);float in_=.42+.58*smoothstep(0.,.75,vT.x);vec3 a=mix(vec3(.026,.056,.022),vec3(.095,.115,.030),vT.y*vT.y)*(.8+.6*fract(vT.x*7.+vT.y*3.))*br*mix(1.,.62+.6*clamp(rim,0.,1.),nd);a=mix(vec3(.05,.035,.025),a,vT.w);a=mix(a,vec3(.75,.8,.86),vT.z*smoothstep(.25,.75,n.y)*.85);
  float s=hillSun(vW)*cloudSun(vW),nl=dot(n,uSun)*.5+.5;vec3 V=normalize(vW-uEye);vec3 col=a*(uSunC*s*(nl*nl*.95+pow(max(dot(V,uSun),0.),5.)*.9)+ambient(n)*1.15)*in_+a*lamps(vW,n,.4);gl_FragColor=vec4(aerial(col,vW),1.);}`;
  const MOVE = 'p.x+=sin(uTime*1.3+w.x*.05+w.z*.03)*.012*p.y*p.y;w.y-=1.2;vT=vec4(position.y,iB.y,smoothstep(uSnowL-190.,uSnowL-30.,iA.y+40.*iB.z),max(step(.03,length(position.xz)),step(.17,position.y)));';
  const woods = [], rule = k => (x, z, a, b, e) => { const W = SL.world, c = W.cover(x, z, 3); if (e > c * 1.15 - .12 || W.cover(x, z, 2) > .12) return null; const h = W.land(x, z); return h < 4 ? null : [h, (15 + 17 * a * b + 7 * e) * k, 1]; };
  SL.flora = {
    init(scene, land) { const own = { uRise: land.uRise, uSnowL: land.uSnowL }; woods.push(new SL.Carpet({ gap: 13, reach: phone ? 286 : 520, most: phone ? 700 : 2600, shape: conifer(phone ? 3 : 5, phone ? 6 : 9, true), frag: NEEDLES, uniforms: own, vertex: MOVE, rule: rule(1) }), new SL.Carpet({ gap: phone ? 30 : 27, hole: phone ? 270 : 495, reach: phone ? 750 : 1750, most: phone ? 1000 : 6500, shape: conifer(1, 5, false), frag: NEEDLES, uniforms: own, vertex: MOVE, rule: rule(phone ? 1.35 : 1.25) })); for (const w of woods) scene.add(w.mesh); },
    dress() { for (const w of woods) w.clear(); },
    update(eye, on, cam) { const g = eye.y - Math.max(0, SL.world.land(eye.x, eye.z)), q = SL.quality; woods.forEach((w, i) => { if (on && g < (i ? 1700 : 640)) w.update(eye, cam, q >= 1 ? 1 : .6); else w.hide(); }); }
  };
})();
