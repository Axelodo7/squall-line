// Smoke, sparks, glare and moving lights. Particles are written once at birth and then animated entirely on the GPU.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, U = SL.U, phone = matchMedia('(pointer:coarse)').matches, rnd = (a, b) => a + Math.random() * (b - a);
  const uHot = { value: 9 }, uDust = { value: new T.Vector3(.9, .84, .74) }, QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  // Blackbody ramp: cooling gas goes white, yellow, orange, deep red, then only the soot is left.
  const FIRE = `uniform float uHot;vec3 fire(float h){vec3 c=mix(vec3(1.,.13,.015),vec3(1.,.46,.10),smoothstep(.08,.42,h));c=mix(c,vec3(1.,.86,.62),smoothstep(.45,.95,h));return c*h*h*uHot;}`;

  class Pool {
    constructor(n, names, mat, order, solid) { this.n = n; this.i = 0; this.lo = n; this.hi = -1; const g = new T.InstancedBufferGeometry(); if (solid) { for (const k of ['position', 'normal']) g.setAttribute(k, solid.attributes[k]); } else { g.setAttribute('position', new T.Float32BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); } g.instanceCount = n;
      this.a = names.map(k => { const b = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); return b; }); this.clear(); this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; }
    put(...v) { const i = this.i; this.i = (i + 1) % this.n; for (let k = 0; k < v.length; k++) this.a[k].array.set(v[k], i * 4); if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
    flush() { if (this.hi < 0) return; for (const b of this.a) { b.updateRange.offset = this.lo * 4; b.updateRange.count = (this.hi - this.lo + 1) * 4; b.needsUpdate = true; } this.lo = this.n; this.hi = -1; }
    clear() { const d = this.a[0].array; for (let i = 0; i < this.n; i++) d[i * 4 + 3] = -1e6; this.lo = 0; this.hi = this.n - 1; }
  }

  /* ---------- smoke and fireballs ---------- */
  // iA position, birth. iB velocity, life. iC start size, end size, drag, seed. iD brightness, opacity, heat, cooling rate.
  const smokeMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: Object.assign({ uPuff: SL.world.puff, uNoise: SL.world.noise, uHot, uDust }, U),
    vertexShader: SL.AIR + `attribute vec4 iA,iB,iC,iD;varying vec2 vU;varying vec3 vW,vR,vUp;varying vec4 vS,vD;varying float vSh;
void main(){float t=uTime-iA.w,a=t/iB.w;if(t<0.||a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 p=iA.xyz+iB.xyz*(1.-exp(-iC.z*t))/iC.z;float w=min(t,3.),s=iC.w*6.283;
  p+=vec3(sin(p.y*.071+s*.3+t*.8)+1.1,sin(p.x*.063+p.z*.05+t*.6)+.25,cos(p.y*.067+s*.2+t*.7))*w*.55; // wind and slow curling
  p.y+=min(iD.w,0.)*.5*t*t;
  float z=iC.x+(iC.y-iC.x)*pow(a,.48),g=s+t*(iC.w-.5)*.9;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),V=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vR=R*cos(g)+V*sin(g);vUp=-R*sin(g)+V*cos(g);vW=p+(vR*position.x+vUp*position.y)*z;vU=position.xy*.5+.5;vS=vec4(a,iC.w,t,z);vD=iD;vSh=hillSun(p)*cloudSun(p);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + FIRE + `varying vec2 vU;varying vec3 vW,vR,vUp;varying vec4 vS,vD;varying float vSh;uniform sampler2D uPuff,uNoise;uniform vec3 uDust;
void main(){vec4 t=texture2D(uPuff,vU),n2=texture2D(uNoise,vU*.42+vS.y*vec2(7.3,3.1)+vS.z*.012);float a=vS.x;
  float body=t.r*(.78+.5*n2.a),e=a*.42,d=smoothstep(e,e+.46,body);               // thin parts tear open first as it ages
  float dist=length(vW-uEye),al=d*vD.y*smoothstep(0.,.045,vS.z)*pow(1.-a,1.15)*smoothstep(1.5,9.,dist);
  al*=smoothstep(-.3,4.,vW.y); // no hard line where a puff meets the water
  float h=vD.z*exp(-vS.z*max(vD.w,0.))*(.45+.85*body);vec3 glow=fire(h)*d*step(.03,h);if(al<.003&&h<.03)discard;
  vec3 V=(vW-uEye)/dist,n=normalize((vR*(t.g-.5)+vUp*(t.b-.5))*1.15+vR*(vU.x-.5)+vUp*(vU.y-.5)-V*.5);float nl=dot(n,uSun)*.5+.5,mu=max(dot(V,uSun),0.);
  vec3 c=(uSunC*vSh*(.07+.40*nl*nl+pow(mu,7.)*(1.-d*.8)*.45)+uAmb*(.55+.35*n.y)+uGnd*.3+lamps(vW,n,.5)*.3)*(vD.x>1.5?uDust*(vD.x-2.):vec3(vD.x));
  gl_FragColor=vec4(aerial(c,vW)*al+glow*smoothstep(1.5,9.,dist),al*(1.-.75*smoothstep(.25,.8,h)));}` });
  const smoke = new Pool(phone ? 2600 : 7000, ['iA', 'iB', 'iC', 'iD'], smokeMat, 6);

  /* ---------- sparks: burning metal, drawn as streaks along their own path ---------- */
  const add = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
  const sparkMat = new T.ShaderMaterial({ ...add, uniforms: Object.assign({ uHot }, U),
    vertexShader: `attribute vec4 iA,iB,iC;uniform float uTime;uniform vec3 uEye;varying vec2 vQ;varying float vH;
vec3 at(float t){return iA.xyz+iB.xyz*(1.-exp(-iC.x*t))/iC.x-vec3(0.,4.9*t*t/(1.+iC.x*t*.5),0.);}
void main(){float t=uTime-iA.w,a=t/iB.w;if(t<0.||a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 p=at(t),q=at(max(t-.03,0.)),s=cross(p-q+vec3(1e-4),uEye-p);s/=max(length(s),1e-4);
  float w=max(iC.y,length(uEye-p)*.0008);vQ=position.xy;vH=iC.z*(1.-a)*(.7+.3*sin(t*70.+iC.w*40.));gl_Position=projectionMatrix*viewMatrix*vec4(mix(q,p,position.y*.5+.5)+s*w*position.x,1.);}`,
    fragmentShader: FIRE + 'varying vec2 vQ;varying float vH;void main(){gl_FragColor=vec4(fire(vH)*max(1.-vQ.x*vQ.x,0.)*(.35+.65*smoothstep(-1.,.8,vQ.y))*4.,1.);}' });
  const sparks = new Pool(phone ? 700 : 2200, ['iA', 'iB', 'iC'], sparkMat, 7);

  /* ---------- broken rock: tumbling chunks with real gravity, lit like the ground they came from ---------- */
  const chunkMat = new T.ShaderMaterial({ uniforms: Object.assign({}, U),
    vertexShader: `attribute vec4 iA,iB,iC,iD;uniform float uTime;uniform vec3 uEye;varying vec3 vW,vN,vC;
void main(){float t=uTime-iA.w,a=t/iB.w;if(t<0.||a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 p=iA.xyz+iB.xyz*(1.-exp(-iC.z*t))/iC.z-vec3(0.,4.9*t*t,0.);float down=step(p.y,iC.w);p.y=max(p.y,iC.w);
  float s=iC.x*(1.-smoothstep(.75,1.,a))*smoothstep(14.,46.,length(uEye-p)),g=(iC.y-.5)*mix(t,1.,down)*26.+iC.y*40.;vec3 k=normalize(vec3(sin(iC.y*91.),cos(iC.y*57.),sin(iC.y*33.)+.2)),q=position*vec3(1.,.55+iC.y*.5,.75);float c=cos(g),n=sin(g);
  vec3 r=q*c+cross(k,q)*n+k*dot(k,q)*(1.-c),m=normal*c+cross(k,normal)*n+k*dot(k,normal)*(1.-c);vN=m;vC=iD.rgb;vW=p+r*s;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + 'varying vec3 vW,vN,vC;void main(){vec3 n=normalize(vN);gl_FragColor=vec4(aerial(vC*(uSunC*(.12+.88*max(dot(n,uSun),0.))*hillSun(vW)+uAmb*(1.05+.45*n.y))+vC*lamps(vW,n,.2),vW),1.);}' });
  const chunks = new Pool(phone ? 260 : 900, ['iA', 'iB', 'iC', 'iD'], chunkMat, 0, (() => { const g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position, h = (x, y, z) => { const v = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; return .62 + .62 * (v - Math.floor(v)); }; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = h(Math.round(x * 9), Math.round(y * 9), Math.round(z * 9)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; })());

  /* ---------- water drops: pale streaks that arc and fall ---------- */
  const dropMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({}, U),
    vertexShader: `attribute vec4 iA,iB,iC;uniform float uTime;uniform vec3 uEye;varying vec2 vQ;varying float vA;varying vec3 vW;
vec3 at(float t){return iA.xyz+iB.xyz*(1.-exp(-iC.x*t))/iC.x-vec3(0.,4.9*t*t,0.);}
void main(){float t=uTime-iA.w,a=t/iB.w;vec3 p=at(t);if(t<0.||a>=1.||p.y<-.5){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 q=at(max(t-.045,0.)),s=cross(p-q+vec3(1e-4),uEye-p);s/=max(length(s),1e-4);
  vQ=position.xy;vA=iC.z*(1.-a*a)*smoothstep(18.,70.,length(uEye-p));vW=mix(q,p,position.y*.5+.5)+s*max(iC.y*(1.+a),length(uEye-p)*.0009)*position.x;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + 'varying vec2 vQ;varying float vA;varying vec3 vW;void main(){float a=vA*max(1.-vQ.x*vQ.x,0.)*(1.-abs(vQ.y));gl_FragColor=vec4(aerial(uSunC*.42*hillSun(vW)+uAmb*.8+lamps(vW,vec3(0.,1.,0.),.8)*.5,vW),a);}' });
  const drops = new Pool(phone ? 300 : 1100, ['iA', 'iB', 'iC'], dropMat, 7);

  /* ---------- fireballs: a ray-marched ball of burning fuel ---------- */
  // Each step asks a rolling 3D noise how thick and how hot the gas is there. The hot core shows through tears in the soot,
  // the sun lights the outside, and the whole ball climbs and cools.
  const FB = phone ? 0 : 7, balls = []; const ballGeo = new T.SphereGeometry(1, 20, 14);
  const ballMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: Object.assign({ uNoise: SL.world.noise, uHot, uAge: { value: 9 }, uSeed: { value: 0 }, uC0: { value: new T.Vector3() }, uR: { value: 1 } }, U),
    vertexShader: 'varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
    fragmentShader: SL.AIR + FIRE + `varying vec3 vW;uniform sampler2D uNoise;uniform float uAge,uSeed,uR;uniform vec3 uC0;
float n3(vec3 p){float z=p.z*3.1,k=floor(z),f=z-k;f=f*f*(3.-2.*f);return mix(textureLod(uNoise,p.xy*.17+k*vec2(.371,.713)+uSeed,1.).a,textureLod(uNoise,p.xy*.17+(k+1.)*vec2(.371,.713)+uSeed,1.).a,f);}
float gas(vec3 p,out float hot){float r=length(p);float w0=min(uAge,1.8),tw=(r-.6)*w0*1.1,c0=cos(tw),s0=sin(tw);vec3 q=p*(1.5-.26*w0);q.xz=mat2(c0,s0,-s0,c0)*q.xz;q-=vec3(uAge*.11,uAge*.34,0.);float a=n3(q*1.25),b=n3(q*3.1+3.),n=clamp((a*.62+b*.38-.5)*2.7+.5,0.,1.),e=n-.5;float g=min(uAge,2.2);float d=clamp((.60-.20*g-r*(1.-.18*g)+e*(1.+.75*g))*(7.-1.8*g),0.,1.);float tear=smoothstep(.36,.80,n);hot=clamp((1.02-r*.8)*exp(-uAge*1.25)*(.10+.92*tear),0.,.9);return d*(1.-smoothstep(1.5,4.7,uAge+(1.-n)*1.5))*smoothstep(1.,.84,r);}
void main(){vec3 d=normalize(vW-uEye),o=(uEye-uC0)/uR;float b=dot(o,d),h=b*b-dot(o,o)+1.;if(h<=0.)discard;h=sqrt(h);float t0=max(-b-h,0.),t1=-b+h;const int N=22;float s=(t1-t0)/float(N),t=t0+s*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2))+uTime)*43758.5),tr=1.,hot,w;vec3 L=vec3(0.),amb=uAmb*.5+uGnd*.2;float sun=hillSun(uC0+vec3(0.,uR*.4,0.));
  for(int i=0;i<N;i++){vec3 p=o+d*t;float g=gas(p,hot);if(g>.01){float a=1.-exp(-g*s*11.);float sh=exp(-gas(p+uSun*.22,w)*1.7);L+=tr*a*(vec3(.115,.10,.092)*(uSunC*.75*sh*sun+amb*1.3)+fire(hot)*vec3(1.,.80,.62)*1.05);tr*=1.-a;if(tr<.02)break;}t+=s;}
  float near=smoothstep(uR*.9,uR*2.,length(uEye-uC0));gl_FragColor=vec4(aerial(L/max(1.-tr,1e-3),uC0)*(1.-tr)*near,(1.-tr)*near);}` });
  const burn = { i: 0 };

  /* ---------- glare: a hot point seen through a lens ---------- */
  const glowMat = new T.ShaderMaterial({ ...add, uniforms: Object.assign({}, U),
    vertexShader: `attribute vec4 iA,iB;uniform vec3 uEye;varying vec2 vQ;varying vec4 vC;void main(){vec4 m=viewMatrix*vec4(iA.xyz,1.);float d=length(uEye-iA.xyz),s=max(iA.w,d*.0075*step(.01,iA.w));m.xyz+=vec3(position.xy*s,0.)-normalize(m.xyz)*min(1.5,d*.2);vQ=position.xy;vC=iB;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `varying vec2 vQ;varying vec4 vC;void main(){float r=length(vQ);if(r>1.)discard;float f=1.-r;vec2 q=abs(vQ),k=abs(mat2(.7071,.7071,-.7071,.7071)*vQ);float c=exp(-r*r*140.)*3.2+exp(-r*9.)*.34*f+(exp(-q.y*70.)*exp(-q.x*5.5)+exp(-q.x*70.)*exp(-q.y*5.5))*.42*f*vC.w+(exp(-k.y*90.)*exp(-k.x*9.)+exp(-k.x*90.)*exp(-k.y*9.))*.18*f*vC.w;gl_FragColor=vec4(vC.rgb*c*f,1.);}` });
  const MAXG = 72, glows = new Pool(MAXG, ['iA', 'iB'], glowMat, 10); let gn = 0;

  /* ---------- lights that reach the jet, sea, ground, city, cloud and smoke ---------- */
  let cand = [];
  SL.fx = {
    init(scene) { scene.add(smoke.mesh, sparks.mesh, glows.mesh, chunks.mesh, drops.mesh); for (let i = 0; i < FB; i++) { const m = new T.Mesh(ballGeo, ballMat()); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.t = 9; m.v = new T.Vector3(); scene.add(m); balls.push(m); } },
    dust(c) { uDust.value.set(...c); },
    chunk(p, v, size, col, life, floor) { chunks.put([p.x, p.y, p.z, U.uTime.value], [v.x, v.y, v.z, life], [size, Math.random(), .35, floor], [col.r, col.g, col.b, 1]); },
    drop(p, v, life, width, op) { drops.put([p.x, p.y, p.z, U.uTime.value], [v.x, v.y, v.z, life], [.9, width, op, 0]); },
    fireball(p, s, v) { if (!FB || !(SL.quality >= 1)) return false; const m = balls[burn.i = (burn.i + 1) % FB]; m.t = 0; m.s = s; m.position.copy(p); m.v.set(0, 0, 0); if (v) m.v.copy(v).multiplyScalar(.3); m.material.uniforms.uSeed.value = Math.random() * 7; return true; },
    step(dt) { for (const m of balls) { if (m.t > 4.9) { m.visible = false; continue; } m.t += dt; m.v.multiplyScalar(Math.exp(-dt * 2.2)); m.position.addScaledVector(m.v, dt); m.position.y += dt * 5 * m.s; const u = m.material.uniforms, r = m.s * (7 + 25 * (1 - Math.exp(-m.t * 3.6)) + 3.5 * m.t); m.scale.setScalar(r); u.uR.value = r; u.uAge.value = m.t; u.uC0.value.copy(m.position); m.visible = true; } },
    // back: seconds ago this puff was really born, so fast emitters leave an even trail between frames
    smoke(p, v, o, back) { smoke.put([p.x, p.y, p.z, U.uTime.value - (back || 0)], [v.x, v.y, v.z, o.life], [o.s0, o.s1, o.drag || 3, Math.random()], [o.lum, o.op, o.heat || 0, o.cool || 5]); },
    spark(p, v, life, drag, width, heat) { sparks.put([p.x, p.y, p.z, U.uTime.value], [v.x, v.y, v.z, life], [drag, width, heat, Math.random()]); },
    glow(p, size, r, g, b, star) { if (gn >= MAXG) return; const x = 1 / SL.world.exposure; glows.i = gn++; glows.put([p.x, p.y, p.z, size], [r * x, g * x, b * x, star || 0]); },
    lamp(p, power, r, g, b, reach) { if (SL.canyon && SL.canyon.on) { power *= .3; reach *= .7; } cand.push([p.x, p.y, p.z, power, r, g, b, reach]); }, // rock walls close by need far less light
    flush(near) {
      uHot.value = 3.4 / SL.world.exposure; for (let i = gn; i < MAXG; i++) glows.a[0].array[i * 4 + 3] = 0; glows.lo = 0; glows.hi = MAXG - 1; glows.mesh.visible = gn > 0; gn = 0;
      cand.sort((a, b) => b[3] / (1 + ((b[0] - near.x) ** 2 + (b[1] - near.y) ** 2 + (b[2] - near.z) ** 2) / 9e4) - a[3] / (1 + ((a[0] - near.x) ** 2 + (a[1] - near.y) ** 2 + (a[2] - near.z) ** 2) / 9e4));
      for (let i = 0; i < 4; i++) { const c = cand[i], x = c ? c[3] / SL.world.exposure : 0; U.uPL.value[i].set(c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, c ? c[7] : 0); U.uPC.value[i].set(c ? c[4] * x : 0, c ? c[5] * x : 0, c ? c[6] * x : 0); } cand = [];
    },
    // called once per drawn frame, so several simulation steps can share one upload
    upload() { smoke.flush(); sparks.flush(); glows.flush(); chunks.flush(); drops.flush(); },
    clear() { smoke.clear(); sparks.clear(); chunks.clear(); drops.clear(); for (const m of balls) { m.t = 9; m.visible = false; } gn = 0; cand = []; for (const p of U.uPL.value) p.set(0, 0, 0, 0); }
  };
})();
