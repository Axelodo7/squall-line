// Volumetric clouds. Every ray from the eye is walked through the cloud layer. A map of the sky says where each cloud stands, how
// tall it is and how far away the next one is, so clear air is crossed in long strides; 3D noise carves the billows. At each step
// inside, the shader looks back towards the sun to see how much cloud is in the way. That is done small, gathered over several
// frames, then drawn into the scene at the cloud's own depth, so ridges and aircraft cut cleanly in front of it.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, U = SL.U, phone = matchMedia('(pointer:coarse)').matches, SPAN = 44000, R = phone ? 512 : 1024, CELL = SPAN / R, FAR = 6000, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const HF = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
  const blank3 = new T.DataTexture3D(new Uint8Array([128, 128, 128, 128]), 1, 1, 1); blank3.format = T.RGBAFormat; blank3.needsUpdate = true;
  const u = Object.assign({ uMapW: { value: null }, uVol: { value: blank3 }, uLay: { value: new T.Vector4(1000, 1, 1, 0) }, uSlab: { value: new T.Vector2(0, 1) }, uInv: { value: new T.Matrix4() }, uVP: { value: new T.Matrix4() }, uPrev: { value: new T.Matrix4() }, uFr: { value: 0 }, uSteps: { value: 48 }, uJit: { value: new T.Vector2() }, uPx: { value: new T.Vector2() }, uKeep: { value: 0 }, tC: { value: null }, tH: { value: null }, uRes: { value: new T.Vector2(1, 1) }, uTint: { value: new T.Vector3(1, 1, 1) }, uThick: { value: .024 }, uFine: { value: 1 }, uMood: { value: new T.Vector2(.9, 1) } }, U);

  // s is roughly how many metres inside the cloud a point is; negative is clear air
  const FIELD = `precision highp sampler3D;uniform sampler2D uMapW;uniform sampler3D uVol;uniform vec4 uLay;uniform vec2 uSlab;uniform float uFr,uSteps,uThick,uFine;uniform mat4 uInv;uniform vec2 uJit;
// tall storm clouds bulge in and out as they rise, so their sides are not straight
vec3 stand(vec3 p){vec2 q=p.xz;if(uLay.w>0.)q+=uLay.w*(vec2(sin(p.y/236.+p.z/710.),cos(p.y/273.+p.x/640.))+.55*vec2(cos(p.y/118.-p.x/330.),sin(p.y/131.+p.z/290.)));vec4 w=textureLod(uMapW,q/${SPAN}.+.5,0.);return vec3(uLay.x+w.g*uLay.y,w.r*uLay.z,max(w.b*${FAR}.-uLay.w*1.6,0.));}
float body(vec3 p,vec3 w){float y=p.y-w.x;return min((w.y-y)/(1.+max(w.y-900.,0.)/420.),y*1.5);} // the taller the cloud, the bigger its billows
float gT=0.; // far off, only the larger shapes can be told apart
float billow(vec3 p,float y){return (textureLod(uVol,(p+vec3(uTime*5.,0.,uTime*2.))*vec3(1.,1.15,1.)/2300.,clamp(log2(max(gT,1.)*.00042),0.,2.6)).r-.60)*mix(110.,430.,clamp(y/260.,0.,1.));}
float rough(vec3 p){vec3 w=stand(p);if(w.y<4.)return 0.;float b=body(p,w);if(b<-180.)return 0.;return clamp((b+billow(p,p.y-w.x))/90.,0.,1.);}
float hg(float m,float g){return (1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
`;
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', pass = f => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: SL.AIR + 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false });
  // out: sunlight scattered to the eye, skylight, cover, and distance times cover
  const march = pass(FIELD + `
void main(){vec4 f=uInv*vec4((vUv+uJit)*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uEye);float a=(uSlab.x-uEye.y)/d.y,b=(uSlab.y-uEye.y)/d.y,t0=max(min(a,b),58.),t1=min(max(a,b),26000.);
  if(abs(d.y)<1e-5){t0=58.;t1=(uEye.y>uSlab.x&&uEye.y<uSlab.y)?26000.:0.;}
  float mu=dot(d,uSun),p1=min(mix(hg(mu,.80),hg(mu,-.22),.5),5.),p2=hg(mu,.32),T=1.,zs=0.;vec2 L=vec2(0.);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFr*.61803399),t=t0+j*(26.+t0*.014);
  for(int i=0;i<72;i++){if(float(i)>=uSteps||t>t1||T<.015)break;vec3 p=uEye+d*t;float mn=16.+t*.0125;vec3 w=stand(p);
    if(w.y<4.){t+=max(w.z*.82-${(CELL * 1.5).toFixed(1)},mn*1.6);continue;}
    if(p.y<1600.&&p.y<textureLod(uC,p.xz/30720.+.5+.5/1024.,0.).r*1600.-28.)break;
    gT=t;float y=p.y-w.x,s=body(p,w);if(s<-210.){t+=max((-s-185.)*.72,mn*1.6);continue;}
    s+=billow(p,y);if(s>-70.&&t<9000.)s-=(1.-textureLod(uVol,p/510.,0.).g)*95.*uFine*smoothstep(4600.,1500.,t);
    if(uFine>.9&&s>-20.&&t<3000.)s-=(1.-textureLod(uVol,p/151.,0.).g)*36.*smoothstep(3000.,1400.,t);
    if(s<=0.){t+=max(-s*.45,mn);continue;}
    float D=clamp(s/mix(34.,64.,smoothstep(600.,5000.,t)),0.,1.)*uThick,h=clamp(y/max(w.y,1.),0.,1.);
    float od=(clamp(s/64.,0.,1.)*30.+rough(p+uSun*75.)*95.+rough(p+uSun*230.)*210.+rough(p+uSun*620.)*430.)*uThick;
    float sun=p1*exp(-od)+p2*.62*exp(-od*.27)+.10*exp(-od*.06),e=1.-exp(-D*mn);
    vec2 S=vec2(sun*(1.-.45*exp(-s/26.)),(.38+.62*h)*(.62+.38*clamp(s/90.,0.,1.)));
    L+=T*e*S;zs+=T*e*t;T*=1.-e;t+=mn;}
  gl_FragColor=vec4(L,1.-T,zs);}`);
  // gather: slide last frame's clouds to where they are now, throw out what no longer fits, add this frame's rays
  const gather = pass(`uniform sampler2D tC,tH;uniform mat4 uInv,uPrev;uniform vec2 uJit,uPx;uniform float uKeep;
void main(){vec2 q=vUv-uJit;vec4 c=texture2D(tC,q),n1=texture2D(tC,q+vec2(uPx.x,0.)),n2=texture2D(tC,q-vec2(uPx.x,0.)),n3=texture2D(tC,q+vec2(0.,uPx.y)),n4=texture2D(tC,q-vec2(0.,uPx.y));
  vec4 lo=min(c,min(min(n1,n2),min(n3,n4))),hi=max(c,max(max(n1,n2),max(n3,n4))),m=c+n1+n2+n3+n4;vec4 o=mix(c,m*.2,.55);
  if(uKeep>0.){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uEye);float t=m.b>.01?m.a/m.b:15000.;vec4 h=uPrev*vec4(uEye+d*t,1.);vec2 k=h.xy/h.w*.5+.5;
    if(h.w>0.&&k.x>0.&&k.y>0.&&k.x<1.&&k.y<1.){vec4 g=(hi-lo)*.35+vec4(.006,.006,.006,30.);o=mix(o,clamp(texture2D(tH,k),lo-g,hi+g),uKeep);}}
  gl_FragColor=o;}`);
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: VS,
    fragmentShader: SL.AIR + `varying vec2 vUv;uniform sampler2D tH;uniform mat4 uInv,uVP;uniform vec2 uRes,uMood;uniform vec3 uTint;
void main(){vec4 s=texture2D(tH,gl_FragCoord.xy/uRes);if(s.b<.006)discard;vec4 f=uInv*vec4(gl_FragCoord.xy/uRes*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uEye),p=uEye+d*(s.a/s.b);vec4 c=uVP*vec4(p,1.);gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,.999999);
  vec3 k=(uSunC*s.r*.62+(uAmb*1.02+uGnd*.22)*s.g*uMood.y)/s.b*uTint+lamps(p,-d,1.)*.5;gl_FragColor=vec4(mix(k,aerial(k,p),uMood.x)*s.b,s.b);}` }));
  sheet.frustumCulled = false; sheet.renderOrder = 5; sheet.visible = false;

  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), march), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
  let small = null, h1 = null, h2 = null, size = '', fresh = true, top, base, vol = null, Z = 64, frame = 0; const last = new T.Vector3(), J = [[-.25, -.25], [.25, .25], [.25, -.25], [-.25, .25]];
  const LEVEL = [[5, 3, 34, 0], [4, 2, 48, 1], [3, 2, 60, 1]];
  const C = SL.clouds = {
    on: true, ready: false, veil: new T.Vector4(0, 0, 0, 0), here: 0,
    init(scene, puffs) { scene.add(sheet); C.puffs = puffs; C.use(C.on); },
    noise(d) { vol = d; const t = new T.DataTexture3D(d, Z, Z, Z); t.format = T.RGFormat; t.internalFormat = 'RG8'; t.type = T.UnsignedByteType; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; u.uVol.value = t; },
    // the flat puffs stay for the small reflections on paint and glass, and take over the sky when this is switched off
    use(v) { C.on = v; if (C.puffs) { C.puffs.layers.set(2); if (!v) C.puffs.layers.enable(0); } fresh = true; },
    // groups of round heads become one map of the sky: height of the cloud, its floor, and the way to the nearest one
    build(m, heads) {
      top = new Float32Array(R * R); base = new Float32Array(R * R); const D = new Float32Array(R * R).fill(1e6);
      for (const [x, y, z, r, b] of heads) { const cx = (x / SPAN + .5) * R - .5, cz = (z / SPAN + .5) * R - .5, k = r / CELL; for (let j = Math.max(0, Math.ceil(cz - k)); j <= Math.min(R - 1, cz + k); j++) for (let i = Math.max(0, Math.ceil(cx - k)); i <= Math.min(R - 1, cx + k); i++) { const e = 1 - ((i - cx) ** 2 + (j - cz) ** 2) / (k * k); if (e <= 0) continue; const s = Math.sqrt(e), H = (y - b) * Math.min(1, s * 1.8) + r * s, q = j * R + i; if (H > top[q]) { top[q] = H; base[q] = b; } } }
      if (m.cloudSea) for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = i / R * 44, z = j / R * 44, q = j * R + i, s = 362 + 44 * Math.sin(x * 1.7 + 2 * Math.sin(z * .9)) + 30 * Math.sin(z * 2.3 + 1.7 * Math.sin(x * 1.3)) + 16 * Math.sin(x * 5.1 + z * 3.7); if (top[q] < 1) { top[q] = s; base[q] = -170; } else { const t = base[q] + top[q]; base[q] = -170; top[q] = Math.max(s, t + 170); } }
      let lo = 1e9, hi = -1e9, H = 1; for (let q = 0; q < R * R; q++) if (top[q] > 0) { D[q] = 0; if (base[q] < lo) lo = base[q]; if (base[q] > hi) hi = base[q]; if (top[q] > H) H = top[q]; } if (lo > hi) lo = hi = 0;
      const step = (q, n, c) => { if (D[n] + c < D[q]) { D[q] = D[n] + c; base[q] = base[n]; } }, V2 = CELL * 1.41421;
      for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const q = j * R + i; if (i) step(q, q - 1, CELL); if (j) { step(q, q - R, CELL); if (i) step(q, q - R - 1, V2); if (i < R - 1) step(q, q - R + 1, V2); } }
      for (let j = R - 1; j >= 0; j--) for (let i = R - 1; i >= 0; i--) { const q = j * R + i; if (i < R - 1) step(q, q + 1, CELL); if (j < R - 1) { step(q, q + R, CELL); if (i < R - 1) step(q, q + R + 1, V2); if (i) step(q, q + R - 1, V2); } }
      // floors slope into each other where clouds of different heights meet, instead of dropping like a curtain
      { const k = Math.max(2, Math.round(260 / CELL)), was = base.slice(), tmp = new Float32Array(R * R), slide = (a, b, sx, sy) => { for (let j = 0; j < R; j++) { let s = 0; for (let i = -k; i <= k; i++) s += a[j * sy + clamp(i, 0, R - 1) * sx]; for (let i = 0; i < R; i++) { b[j * sy + i * sx] = s / (2 * k + 1); s += a[j * sy + Math.min(R - 1, i + k + 1) * sx] - a[j * sy + Math.max(0, i - k) * sx]; } } }; slide(base, tmp, 1, R); slide(tmp, base, R, 1); for (let q = 0; q < R * R; q++) if (top[q] > 0) { top[q] = Math.max(1, was[q] + top[q] - base[q]); if (top[q] > H) H = top[q]; if (base[q] < lo) lo = base[q]; if (base[q] > hi) hi = base[q]; } }
      const o = new Uint8Array(R * R * 4), sh = new Uint8Array(256 * 256 * 4), n = R / 256, br = Math.max(1, hi - lo); let peak = -1e9, ys = 0, yn = 0;
      for (let q = 0; q < R * R; q++) { o[q * 4] = top[q] / H * 255; o[q * 4 + 1] = clamp((base[q] - lo) / br, 0, 1) * 255; o[q * 4 + 2] = clamp(D[q] / FAR, 0, 1) * 255; if (top[q] > 0) { peak = Math.max(peak, base[q] + top[q]); ys += base[q] + top[q] * .4; yn++; } }
      // the shadows these clouds lay on the land
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let s = 0; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const t = clamp((top[(j * n + b) * R + i * n + a] - 40) / 260, 0, 1); s += t * t * (3 - 2 * t); } sh[(j * 256 + i) * 4] = m.cloudSea ? 0 : s / (n * n) * 255; }
      const t = new T.DataTexture(o, R, R, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; if (u.uMapW.value) u.uMapW.value.dispose(); u.uMapW.value = t;
      u.uLay.value.set(lo, br, H, m.storm ? 190 : 0); u.uSlab.value.set(lo - 20, peak + 175 * (1 + Math.max(H - 900, 0) / 420)); u.uTint.value.set(...(m.cloudTint || [1, 1, 1])); u.uThick.value = m.cloudThick || .024; u.uMood.value.set(m.storm ? .42 : .9, m.storm ? .34 : 1); /* a storm stays dark and heavy even far away */ fresh = true; C.ready = yn > 0; return { shadow: sh, y: yn ? ys / yn : 1500 };
    },
    // how deep in cloud a point is, 0 to 1; the same sum as the shader
    at(p) {
      if (!C.on || !C.ready || !vol) return 0; const i = Math.floor((p.x / SPAN + .5) * R), j = Math.floor((p.z / SPAN + .5) * R); if (i < 0 || j < 0 || i >= R || j >= R) return 0; const q = j * R + i, H = top[q]; if (H < 4) return 0; const y = p.y - base[q], s = Math.min((H - y) / (1 + Math.max(H - 900, 0) / 420), y * 1.5); if (s < -180) return 0;
      const n = (v, k) => ((Math.floor(v / k * Z) % Z) + Z) % Z, tm = U.uTime.value, a = vol[(n(p.z + tm * 2, 2300) * Z * Z + n(p.y * 1.15, 2300) * Z + n(p.x + tm * 5, 2300)) * 2] / 255; return clamp((s + (a - .60) * (110 + 320 * clamp(y / 260, 0, 1)) - 34) / 64, 0, 1);
    },
    // for warm.js: ask for both programs even before there is a cloud to draw
    rehearse(r) { r.setRenderTarget(null); for (const m of [march, gather]) { quad.material = m; r.render(qs, qc); } },
    render(renderer, cam, fw, fh, dt) {
      const show = C.on && C.ready && u.uVol.value !== blank3; sheet.visible = show; if (!show) { C.veil.w = C.here = 0; return; }
      const [d, g, steps, fine] = LEVEL[clamp(SL.quality, 0, 2)], key = fw + 'x' + fh + '/' + d;
      if (key !== size) { size = key; for (const t of [small, h1, h2]) if (t) t.dispose(); const mk = k => new T.WebGLRenderTarget(Math.ceil(fw / k), Math.ceil(fh / k), HF); small = mk(d); h1 = mk(g); h2 = mk(g); fresh = true; }
      u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uInv.value.copy(u.uVP.value).invert(); if (last.distanceToSquared(cam.position) > 9e4) fresh = true;
      frame = (frame + 1) % 64; const j = J[frame & 3]; u.uFr.value = frame; u.uSteps.value = steps; u.uFine.value = fine ? 1 : .6; u.uPx.value.set(1 / small.width, 1 / small.height); u.uJit.value.set(j[0] / small.width, j[1] / small.height); u.uKeep.value = fresh ? 0 : .9; u.uRes.value.set(fw, fh);
      quad.material = march; renderer.setRenderTarget(small); renderer.render(qs, qc); u.tC.value = small.texture; u.tH.value = h1.texture; quad.material = gather; renderer.setRenderTarget(h2); renderer.render(qs, qc); [h1, h2] = [h2, h1]; u.tH.value = h1.texture; u.uPrev.value.copy(u.uVP.value); last.copy(cam.position); fresh = false;
      C.here += (C.at(cam.position) - C.here) * Math.min(1, (dt || .016) * 7); const s = U.uSunC.value, a = U.uAmb.value, t = u.uTint.value; C.veil.set((s.x * .16 + a.x * .75) * t.x, (s.y * .16 + a.y * .75) * t.y, (s.z * .16 + a.z * .75) * t.z, C.here * .5);
    }
  };
})();
