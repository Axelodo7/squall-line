// The Narrows: a desert canyon 370 m deep. The height map elsewhere has 30 m cells, far too coarse for cliffs, so the canyon has
// its own rock. A worker lays down eleven beds of hard and soft stone and wears them back; the result is a distance from the
// river's line to the rock for every height, which can stand upright, step out into ledges and crack into slabs.
window.SL = window.SL || {};
(() => {
  'use strict';
  const { NS, NY, DY, NX, XW, S0, SLEN, TOP, SHAPE, BEDS, ARCHES, ctr, dip, phone } = SL.STRATA;

  /* ---------- the worker ---------- */
  function canyonMain(scope) {
    scope.onmessage = e => {
      const { id, P } = e.data, { NS, NY, DY, NX, XW, S0, SLEN, TOP, BEDS, ARCHES, SHAPE, sun, seed } = P, { ctr, dip } = new Function(SHAPE + 'return{ctr,dip};')(), ds = SLEN / NS, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
      const R = new Float32Array(65536); { let a = seed >>> 0; for (let i = 0; i < 65536; i++) { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; R[i] = ((t ^ t >>> 14) >>> 0) / 4294967296; } }
      const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = (j & 255) << 8, b = (j + 1 & 255) << 8, p = i & 255, q = i + 1 & 255; return (R[a + p] * (1 - u) + R[a + q] * u) * (1 - v) + (R[b + p] * (1 - u) + R[b + q] * u) * v; };
      const fb = (x, y) => vn(x, y) * .533 + vn(x * 2.03 + 17, y * 2.03 + 5) * .267 + vn(x * 4.1 + 31, y * 4.1 + 11) * .133 + vn(x * 8.3 + 47, y * 8.3 + 23) * .067, hash = (a, b) => R[(a & 255) << 8 | b & 255], NB = BEDS.length;
      const nearArch = s => { let k = 0; for (const a of ARCHES) k = Math.max(k, Math.exp(-(((s - a.s) / 120) ** 2))); return k; };

      /* cliffs: D[row * NS + column] is the distance to the rock, one block per side */
      const D = new Float32Array(NS * NY * 2), HARD = new Uint8Array(NS * NY * 2);
      for (let side = 0; side < 2; side++) for (let i = 0; i < NS; i++) {
        const s = S0 + (i + .5) * ds, q = side * 37.7, near = nearArch(s), big = fb(s / 340 + q, 1.3) - .47, runs = [], foot = lerp(92 + 105 * big, 86, near * .9), tn = fb(s / 88 + q * 5, 9.4), cone = sm(.36, .74, tn) * (1 - near), dp = dip(s) + 2.4 * (vn(s / 92, 8 + q) - .5);
        for (let b = 0; b < NB; b++) runs.push(BEDS[b][1] * (BEDS[b][2] ? 1 : .4 + 1.15 * vn(s / 74 + b * 9, side * 5 + b)));
        const base = side * NS * NY; let bed = 0, sum = 0, floor = 0;
        for (let k = 0; k < NY; k++) {
          const y = k * DY, yy = y + dp; while (bed < NB - 1 && yy > floor + BEDS[bed][0]) { floor += BEDS[bed][0]; sum += runs[bed]; bed++; }
          const fr = clamp((yy - floor) / BEDS[bed][0], 0, 1), hard = BEDS[bed][2]; let d = foot + sum + runs[bed] * fr;
          d += (vn(s / 128 + q * 2, y / 420 + 4) * .66 + vn(s / 57 + q, y / 300 + 9) * .34 - .5) * (58 + .16 * y) * (1 - .8 * near);              // noses and bays
          let g = 1 - Math.abs(2 * vn(s / 66 + q * 3, y / 900) - 1); g = g * g * g; g = g * g; d += g * (13 + .085 * y) * (1 - near);        // gullies cut every bed alike
          if (hard) { const w = 8 + 9 * hash(bed, side + 3), u = s / w + 1.3 * vn(s / 41, bed * 3 + q), c = Math.floor(u), f = u - c, edge = Math.min(f, 1 - f) * w, off = hash(c, bed * 7 + side * 31); d += (off - .5) * 7 * sm(0, 1.6, edge) + 3.6 * Math.exp(-edge * edge * .55) + 1.7 * (vn(yy * .5, bed * 4 + q + off * 3) - .5); if (off > .82 && fr > .55) d += 5 * (fr - .55) * (off - .5) * 4; } // slabs, joints, broken tops
          else d += 2.2 * (vn(s / 6, y / 6 + q) - .5);
          const rubble = foot + big * 6 - 10 - 40 * cone + y * 1.5 + 2.4 * vn(s / 9, y / 9 + q) + (tn - .5) * 14; if (rubble < d) d = rubble;                 // loose stone lies at its own angle in front of the cliff
          d = Math.max(d, 73 + y * .06); if (d > 316) d = 316 + 32 * (1 - Math.exp((316 - d) / 32)); D[base + k * NS + i] = d; HARD[base + k * NS + i] = rubble <= d ? 0 : hard ? 255 : 90;
        }
      }
      scope.postMessage({ id, p: .35 });

      /* normals and hollows. rg slope along and up, b how open the spot is, a hard rock */
      const M = new Uint8Array(NS * NY * 2 * 4), mean = new Float32Array(NS * NY), tmp = new Float32Array(NS * NY);
      for (let side = 0; side < 2; side++) { const B = side * NS * NY, RX = 6, RY = 6;
        for (let k = 0; k < NY; k++) { let t = 0; for (let i = -RX; i <= RX; i++) t += D[B + k * NS + clamp(i, 0, NS - 1)]; for (let i = 0; i < NS; i++) { tmp[k * NS + i] = t / (2 * RX + 1); t += D[B + k * NS + Math.min(NS - 1, i + RX + 1)] - D[B + k * NS + Math.max(0, i - RX)]; } }
        for (let i = 0; i < NS; i++) { let t = 0; for (let k = -RY; k <= RY; k++) t += tmp[clamp(k, 0, NY - 1) * NS + i]; for (let k = 0; k < NY; k++) { mean[k * NS + i] = t / (2 * RY + 1); t += tmp[Math.min(NY - 1, k + RY + 1) * NS + i] - tmp[Math.max(0, k - RY) * NS + i]; } }
        for (let k = 0; k < NY; k++) { const k0 = Math.max(0, k - 1), k1 = Math.min(NY - 1, k + 1); for (let i = 0; i < NS; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(NS - 1, i + 1), n = B + k * NS + i, a = (D[B + k * NS + i1] - D[B + k * NS + i0]) / ((i1 - i0) * ds), b = (D[B + k1 * NS + i] - D[B + k0 * NS + i]) / ((k1 - k0) * DY), l = 1 / Math.sqrt(a * a + b * b + 1), o = n * 4; M[o] = (a * l * .5 + .5) * 255; M[o + 1] = (b * l * .5 + .5) * 255; M[o + 2] = clamp(Math.exp(-Math.max(0, D[n] - mean[k * NS + i]) * .17), .18, 1) * 255; M[o + 3] = HARD[n]; } } }
      scope.postMessage({ id, p: .55 });

      /* ground: sand banks, then whatever rock stands above each spot */
      const G = new Float32Array(NS * NX), dx = 2 * XW / NX, low = new Float32Array(NY), needles = [];
      for (let n = 0; n < 34; n++) { const s = S0 + 500 + (n + R[n * 7]) / 34 * (SLEN - 1000), side = R[n * 11 + 3] < .5 ? 0 : 1; if (nearArch(s) > .02) continue; const c = Math.floor((s - S0) / ds), wall = D[side * NS * NY + 4 * NS + c], r = 6 + 6 * R[n * 13 + 5], x = Math.min(wall - r - 7, 70 + 26 * R[n * 17 + 1]); if (x < 64) continue; needles.push([s, (side ? 1 : -1) * x, r, 62 + 96 * R[n * 19 + 2], R[n * 23]]); }
      for (let i = 0; i < NS; i++) {
        const s = S0 + (i + .5) * ds, rc = 14 * Math.sin(s * .0057 + 2) + 8 * Math.sin(s * .0131), rw = 46 + 7 * Math.sin(s * .0043 + 1) + 4 * Math.sin(s * .017);
        for (let side = 0; side < 2; side++) { const B = side * NS * NY; let m = 1e9; for (let k = NY - 1; k >= 0; k--) { m = Math.min(m, D[B + k * NS + i]); low[k] = m; } let k = 0;
          for (let j = 0; j < NX / 2; j++) { const x = (j + .5) * dx, e = Math.abs((side ? x : -x) - rc) - rw; let y = e < 0 ? -Math.min(3.4, -e * .17) - .1 : Math.min(e * .08, 2.1) + Math.max(0, e - 20) * .11 + (vn(s / 15, x / 15 + side * 9) - .5) * 1.5 * sm(3, 20, e) + (vn(s / 4.2, x / 4.2) - .5) * .5 * sm(2, 9, e);
            if (x >= low[0]) { while (k < NY - 1 && low[k + 1] <= x) k++; const w = k >= NY - 1 ? TOP : k * DY + clamp((x - low[k]) / Math.max(low[k + 1] - low[k], .01), 0, 1) * DY; if (w > y) y = w; }
            G[i * NX + (side ? NX / 2 + j : NX / 2 - 1 - j)] = Math.min(y, TOP); } }
      }
      for (const [s, x, r, h] of needles) { const c = Math.round((s - S0) / ds), w = Math.ceil(r * 2 / ds) + 1; for (let i = Math.max(0, c - w); i <= Math.min(NS - 1, c + w); i++) for (let j = Math.floor((x - r * 2 + XW) / dx); j <= (x + r * 2 + XW) / dx; j++) { const d = Math.hypot(S0 + (i + .5) * ds - s, (j + .5) * dx - XW - x) / r; if (d < 1.5) { const y = h * clamp(1.32 - d * .95, 0, 1); if (d < 1.02 && y > G[i * NX + j]) G[i * NX + j] = y; } } }
      scope.postMessage({ id, p: .75 });

      /* the height at which the sun clears the rim, seen from every spot on the ground */
      const HS = NS / 2, HX = NX / 2, L = new Float32Array(HS * HX), hl = Math.hypot(sun[0], sun[2]), ux = sun[0] / hl, uz = sun[2] / hl, tan = sun[1] / hl, mid = new Float32Array(NS + 1); for (let i = 0; i <= NS; i++) mid[i] = ctr(S0 + i * ds);
      for (let i = 0; i < HS; i++) { const s = S0 + (i * 2 + 1) * ds, cx = mid[i * 2 + 1]; for (let j = 0; j < HX; j++) { const x = cx + (j * 2 + 1) * dx - XW; let dark = -20; for (let t = 5; t < 900; t += 3 + t * .012) { if (TOP - t * tan < dark) break; const sq = (s - uz * t - S0) / ds; if (sq < 0 || sq >= NS) break; const a = sq | 0, lx = x + ux * t - mid[a]; if (lx <= -XW || lx >= XW) { dark = Math.max(dark, TOP - t * tan); break; } const y = G[a * NX + ((lx + XW) / dx | 0)] - t * tan; if (y > dark) dark = y; } L[i * HX + j] = dark; } }
      const f = new Float32Array(1), u = new Int32Array(f.buffer), half = v => { f[0] = v; const x = u[0], b = x >> 16 & 0x8000, m = x >> 12 & 0x7ff, e = x >> 23 & 255; return e < 103 ? b : e > 142 ? b | 0x7bff : e < 113 ? b | ((m | 0x800) >> 114 - e) + ((m | 0x800) >> 113 - e & 1) : (b | e - 112 << 10 | m >> 1) + (m & 1); };
      const map = new Uint16Array(NS * NX * 2); for (let j = 0; j < NX; j++) for (let i = 0; i < NS; i++) { const o = (j * NS + i) * 2, a = clamp((i - .5) / 2, 0, HS - 1.001), b = clamp((j - .5) / 2, 0, HX - 1.001), p = a | 0, q = b | 0, v = a - p, w = b - q; map[o] = half(G[i * NX + j]); map[o + 1] = half((L[p * HX + q] * (1 - w) + L[p * HX + q + 1] * w) * (1 - v) + (L[(p + 1) * HX + q] * (1 - w) + L[(p + 1) * HX + q + 1] * w) * v); }
      scope.postMessage({ id, r: { D, M, G, L, map, needles } }, [D.buffer, M.buffer, G.buffer, L.buffer, map.buffer]);
    };
  }

  /* ---------- on the page ---------- */
  const T = THREE, U = SL.U, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lin = c => { const k = SL.lin(c); return new T.Vector3(k.r, k.g, k.b); }, dx = 2 * XW / NX, ds = SLEN / NS;
  let G = null, L = null, group = null, scene = null, land = null, spires = [], walls = [], floors = []; const own = { uD: { value: null }, uM: { value: null }, uRock: null, uSand: null, uSandC: { value: lin('#c89a6c') }, uLeaf: { value: lin('#59633a') } };
  const GLSL = SL.STRATA.ROCK + `
uniform sampler2D uM,uRock,uSand;uniform vec3 uSandC,uLeaf;
// the beds and the fine bands inside them, the same wherever rock is cut open
vec3 bedColor(float s,float y,out float inBed){float yy=y+nDip(s);int k=bedAt(s,y);inBed=float(k);vec3 c=uBed[k];
  float a=textureLod(uRock,vec2(yy/61.,.37+float(k)*.113),1.).r,f=textureLod(uRock,vec2(yy/11.3,.71),1.).r;c=mix(c,uBed[(k+3)%${BEDS.length}],smoothstep(.56,.72,a)*.45);c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.80);return c*(.62+.62*a)*(.80+.40*f);}
float rough(vec3 n,vec3 V){float nl=max(dot(n,uSun),0.),nv=max(dot(n,V),0.),s=dot(uSun,V)-nl*nv;return nl*(.80+.34*(s>0.?s/max(max(nl,nv),.05):s));}
float sheen(vec3 n,vec3 V,float r){vec3 H=normalize(V+uSun);float a=r*r,a2=a*a,h=max(dot(n,H),0.),d=h*h*(a2-1.)+1.,f=.04+.96*pow(1.-max(dot(V,H),0.),5.);return min(a2/(3.1416*d*d)*f*.25/(.12+max(dot(n,V),0.)),2.5);}
vec3 skyLight(vec3 n,float y,float open){float up=smoothstep(-60.,360.,y);return uAmb*vec3(.92,1.02,1.22)*open*(.80+.50*up)*(.72+.28*n.y)+uSunC*vec3(.46,.25,.15)*.13*open*(1.-.45*abs(n.y))*(.35+.65*smoothstep(10.,230.,y));}
`;
  const uWay = { value: 1 }; // rocks and bushes are only placed ahead of the camera and a little behind
  const VARY = 'varying vec3 vW,vN;varying vec3 vP;';
  const wallMat = () => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({ uStep: { value: 1 }, uAt: { value: 0 } }, own, U), vertexShader: `
attribute vec3 aC;uniform highp sampler2D uD;uniform float uStep,uAt;${VARY}
${SL.STRATA.MAP}float at(int i,int k,int side){return texelFetch(uD,ivec2(clamp(i,0,${NS - 1}),clamp(k,0,${NY - 1})+side*${NY}),0).r;}
void main(){float s=uAt+position.x*uStep,side=position.z,y=position.y;if(s<uNK.y+4.||s>uNK.y+uNK.z-4.){gl_Position=vec4(2.,2.,2.,1.);return;}
  int h=side>0.?1:0;float c=(s-uNK.y)/${ds.toFixed(6)}-.5,r=min(y/${DY.toFixed(1)},${(NY - 1).toFixed(1)});int i=int(floor(c)),k=int(floor(r));float u=c-float(i),v=r-float(k);
  float d=mix(mix(at(i,k,h),at(i+1,k,h),u),mix(at(i,k+1,h),at(i+1,k+1,h),u),v);vN=vec3(0.);
  if(aC.x>.5){y=aC.x>1.5?${TOP - 2}.:${TOP}.2;d=aC.x>1.5?440.:d+10.;}                      // over the rim and onto the plateau
  vP=vec3(s,y,side);vW=vec3(nCtr(s)+side*d,y,-s);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + SL.CRAFTSUN + GLSL + `${VARY}
void main(){float s=vP.x,y=vP.y,side=sign(vP.z),dist=length(vW-uEye);float c1=.2205*cos(s*.00105)+.247*cos(s*.0026+1.3)+.1386*cos(s*.0063+.4);vec3 Ta=normalize(vec3(c1,0.,-1.)),Ou=normalize(vec3(side,0.,side*c1));
  vec4 m=texture2D(uM,vec2((s-uNK.y)/uNK.z,(clamp(y/${DY.toFixed(1)}+.5,.6,${(NY - .6).toFixed(1)})+(side>0.?${NY}.:0.))/${NY * 2}.));vec2 q=m.rg*2.-1.;float o=sqrt(max(1.-dot(q,q),.0));if(y>${TOP - 2}.){q=vec2(0.,1.);o=0.;m=vec4(.5,1.,1.,.4);}
  vec3 n=normalize(Ta*q.x+vec3(0.,q.y,0.)-Ou*o);vec2 p=vec2(s,y>${TOP - 2}.?abs(vW.x):y);float near=1.-smoothstep(120.,520.,dist),close=1.-smoothstep(30.,170.,dist);
  vec4 k=texture2D(uRock,p/61.),k2=texture2D(uRock,p.yx/19.+.3)*near+vec4(.5)*(1.-near),k3=texture2D(uRock,p/5.3)*close+vec4(.5)*(1.-close);
  float up=smoothstep(.42,.78,n.y);vec2 bump=(k.gb-.5)*1.1+(k2.gb-.5)*.95+(k3.gb-.5)*.7;n=normalize(n+Ta*bump.x*.95+vec3(0.,bump.y*.95,0.));
  float f;vec3 alb=bedColor(s,y+(k.r-.5)*4.,f)*(.62+.42*k.r+.30*k2.r+.18*k3.r);
  // rubble and dust lie on the soft ledges; dark streaks run down the hard faces from each lip
  vec4 g=texture2D(uSand,vec2(s,abs(vW.x))/14.);vec3 stone=mix(uSandC,bedColor(s,y+9.,f),.55)*(.42+.55*g.r+.45*k2.r);alb=mix(alb,stone,up*.82);
  float st=texture2D(uRock,vec2(s/33.,y/760.+.2)).r*.65+texture2D(uRock,vec2(s/9.7,y/410.)).r*.35;st=smoothstep(.50,.70,st)*m.a*(1.-up);alb=mix(alb,vec3(.040,.026,.024),st*.62);
  float open=m.b*(.75+.25*k.r),sun=hillSun(vW)*cloudSun(vW)*craftSun(vW);vec3 V=normalize(uEye-vW);float nl=rough(n,V)*sun,vr=mix(.84,.52,clamp(st*1.1,0.,1.))+(k2.r-.5)*.2;vec3 col=alb*(uSunC*nl*mix(.72,1.,m.b)+skyLight(n,y,open))+uSunC*sun*step(.001,nl)*sheen(n,V,clamp(vr,.25,.95))*mix(.5,1.,m.a)*(1.-up)+alb*lamps(vW,n,.15);
  gl_FragColor=vec4(aerial(col,vW),1.);}` });
  const floorMat = () => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({ uStep: { value: 1 }, uAt: { value: 0 } }, own, U), vertexShader: 'uniform vec3 uEye;uniform float uTime;' + SL.STRATA.MAP + `uniform float uStep,uAt;${VARY}
void main(){float s=uAt+position.x*uStep,x=position.z;vec3 w=vec3(nCtr(s)+x,0.,-s);if(!inNar(w)){gl_Position=vec4(2.,2.,2.,1.);return;}float e=1.7,h=narrows(w).r;vP=vec3(s,x,h);
  vN=normalize(vec3(narrows(w-vec3(e,0.,0.)).r-narrows(w+vec3(e,0.,0.)).r,2.*e,narrows(w-vec3(0.,0.,e)).r-narrows(w+vec3(0.,0.,e)).r));vW=vec3(w.x,h,w.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + SL.CRAFTSUN + GLSL + `${VARY}
void main(){float h=vW.y,dist=length(vW-uEye);if(h<-.5)discard;vec3 n=normalize(vN);vec2 p=vW.xz;float near=1.-smoothstep(60.,420.,dist);vec4 a=texture2D(uSand,p/9.),b=texture2D(uSand,p.yx/47.+.2),k=texture2D(uRock,p/23.),c=texture2D(uRock,p/7.1);
  float peb=smoothstep(.46,.66,b.r*.5+k.r*.5+smoothstep(2.,9.,h)*.22),wet=1.-smoothstep(.05,1.1,h+(b.r-.5)*.7),f;vec3 sand=uSandC*(.50+.62*a.r*near+.31*(1.-near)),stone=mix(bedColor(vP.x,h+12.,f),uSandC,.35)*(.40+.55*k.r+.5*c.r*near+.25*(1.-near));
  vec3 alb=mix(sand,stone,peb);float gr=smoothstep(.50,.68,texture2D(uRock,p/83.+.4).r+.10-abs(h-2.6)*.055)*(1.-wet);alb=mix(alb,uLeaf*(.35+.9*k.r),gr*.62);alb*=mix(1.,.38,wet);
  n=normalize(n+vec3((a.g-.5)*.5+(k.g-.5)*1.2*peb,0.,(a.b-.5)*.5+(k.b-.5)*1.2*peb)*(.3+.7*near));float sun=hillSun(vW+vec3(0.,1.,0.))*cloudSun(vW)*craftSun(vW),nl=max(dot(n,uSun),0.)*sun;vec3 V=normalize(uEye-vW),H=normalize(V+uSun);
  vec3 col=alb*(uSunC*nl+skyLight(n,h+40.,.85))+alb*lamps(vW,n,.15)+uSunC*sun*step(.001,nl)*sheen(n,V,mix(.85,.22,wet))*mix(.35,1.,wet);gl_FragColor=vec4(aerial(col,vW),1.);}` });
  // The river: three scales of small waves, a mirror of the canyon found by walking the reflected ray through the height map,
  // muddy depth, sun glints and broken foam along the banks. The loop only looks for rock; it is shaded once, after it.
  const riverMat = () => new T.ShaderMaterial({ uniforms: Object.assign({ uStep: { value: 1 }, uAt: { value: 0 }, uWave: land.uWave, cDeep: land.cDeep, cShal: land.cShal }, own, U), vertexShader: `uniform vec3 uEye;${SL.STRATA.MAP}uniform float uStep,uAt;${VARY}
void main(){float s=uAt+position.x*uStep;vP=vec3(s,position.z,0.);vN=vec3(0.,1.,0.);vW=vec3(nCtr(s)+position.z,0.,-s);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);if(s<uNK.y+10.||s>uNK.y+uNK.z-10.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: SL.AIR + SL.STRATA.ROCK + SL.RIPPLE + SL.CRAFTSUN + `${VARY}uniform sampler2D uWave,uRock;uniform vec3 cDeep,cShal;
void main(){vec2 h;narAt(vW,h);if(h.x>.6)discard;vec2 p=vW.xz;vec3 V=uEye-vW;float dist=length(V);V/=dist;float depth=max(-h.x,.01),f=1./(1.+dist*.0016);
  vec2 w=(texture2D(uWave,p/230.+uTime*vec2(.006,.004)).gb-.5)*.20+(texture2D(uWave,p.yx/71.-uTime*vec2(.016,.010)).gb-.5)*.24*f+(texture2D(uWave,p/19.+uTime*vec2(.05,.03)).gb-.5)*.24*f*f;vec3 rp=ripple(vW),n=normalize(vec3(w.x+rp.x*.42,1.,w.y+rp.y*.42));
  float fw=texture2D(uWave,p/41.+uTime*.012).r,fine=texture2D(uWave,p/11.-uTime*.02).r,stone=textureLod(uRock,p/61.,1.).r;
  float F=(.02+.98*pow(1.-max(dot(n,V),0.),5.))*mix(.6,1.,f);vec3 r=reflect(-V,n);r.y=abs(r.y)+.015;r=normalize(r);vec3 rf=skyTex(r);
  float t=7.,hit=0.;for(int i=0;i<18;i++){vec3 q=vW+r*t;vec2 k;if(q.y>375.||!narAt(q,k))break;if(k.x>q.y){hit=1.;break;}t*=1.27;}
  if(hit>.5){vec2 k;narAt(vW+r*t*.89,k);if(k.x>vW.y+r.y*t*.89)t*=.89;vec3 q=vW+r*t,e=vec3(4.,0.,0.),g=normalize(vec3(narrows(q-e).r-narrows(q+e).r,5.,narrows(q-e.zyx).r-narrows(q+e.zyx).r));narAt(q+g*4.,k);
    vec3 al=uBed[bedAt(-q.z,q.y)]*(.62+.5*stone);rf=mix(al*(uSunC*max(dot(g,uSun),0.)*smoothstep(-3.,5.,q.y+g.y*4.-k.y)+uAmb*(.25+.6*q.y/372.)+uSunC*vec3(.52,.20,.095)*.09),rf,1.-exp(-t*.00016));}
  float lit=hillSun(vW+vec3(0.,1.,0.))*cloudSun(vW)*craftSun(vW);vec3 sun=uSunC*max(uSun.y,.05),body=mix(cDeep,cShal,exp(-depth/1.8))*(uAmb+sun*lit);float sp=max(dot(r,uSun),0.);
  float tilt=dot(rp.xy,normalize(uSun.xz));body*=1.+clamp(tilt*3.4,-.42,.9);rf*=1.+clamp(tilt*1.5,-.28,.45);
  vec3 col=mix(body,rf,F)+uSunC*lit*(pow(sp,mix(120.,1400.,f))*mix(1.6,14.,f)+pow(sp,24.)*.05)+cShal*.3*lamps(vW,n,.3)+lampGlint(vW,r,mix(14.,48.,f))*(.12+F)*.4;
  float foam=(1.-smoothstep(.02,.75,depth+(fw-.5)*.9))*smoothstep(.34,.72,fw*.55+fine*.6)*.75+smoothstep(.84,.96,fw*.6+fine*.45)*.22*f;foam=max(foam,rp.z*.85*smoothstep(.34,.80,fine*.62+fw*.28+rp.z*.22));col=mix(col,(uAmb+sun*lit)*.72,clamp(foam,0.,1.)*mix(.4,1.,f));
  gl_FragColor=vec4(aerial(col,vW),1.);}` });
  // arches and needles are solid models; fallen rocks and bushes are scattered by the vertex shader, so they never run out
  const solidMat = () => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({}, own, U), vertexShader: `${VARY}void main(){vW=position;vN=normal;vP=vec3(-position.z,position.y,0.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: SL.AIR + SL.CRAFTSUN + GLSL + `${VARY}
void main(){float dist=length(vW-uEye),near=1.-smoothstep(120.,520.,dist),f;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec2 p=abs(n.x)>abs(n.z)?vW.zy:vW.xy;if(abs(n.y)>.75)p=vW.xz;vec4 k=texture2D(uRock,p/47.),k2=texture2D(uRock,p.yx/14.+.3)*near+vec4(.5)*(1.-near),k3=texture2D(uRock,p/4.7)*near+vec4(.5)*(1.-near);
  vec3 t=normalize(cross(n,vec3(.01,1.,.02))),b=cross(t,n);vec2 w=(k.gb-.5)*1.1+(k2.gb-.5)*1.+(k3.gb-.5)*.6;float up=smoothstep(.5,.85,n.y);n=normalize(n+t*w.x+b*w.y);vec3 alb=bedColor(vP.x,vW.y+(k.r-.5)*4.,f)*(.62+.42*k.r+.30*k2.r+.18*k3.r);alb=mix(alb,uSandC*(.45+.6*k2.r),up*.6);
  float st=smoothstep(.50,.70,texture2D(uRock,vec2(p.x/33.,vW.y/700.+.2)).r*.65+texture2D(uRock,vec2(p.x/9.7,vW.y/390.)).r*.35)*(1.-up)*smoothstep(.3,.7,texture2D(uRock,p/140.).r+.15);alb=mix(alb,vec3(.050,.034,.030),st*.55);float sun=hillSun(vW+n*3.)*cloudSun(vW),nl=max(dot(n,uSun),0.)*sun;
  gl_FragColor=vec4(aerial(alb*(uSunC*nl+skyLight(n,vW.y,.8+.2*n.y))+alb*lamps(vW,n,.15),vW),1.);}` });
  const scatterMat = bush => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({ uGap: { value: bush ? 3.1 : 2.5 }, uWay }, own, U), vertexShader: 'uniform vec3 uEye;uniform float uTime;' + SL.STRATA.MAP + `attribute vec2 iC;uniform float uGap,uWay;${VARY}
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void main(){vec2 c=vec2(floor(-uEye.z/uGap)+iC.x*uWay,iC.y);float a=h1(c),b=h1(c+17.3),e=h1(c+51.7),r=h1(c+91.1);gl_Position=vec4(2.,2.,2.,1.);float s=(c.x+a)*uGap,sd=iC.y>0.?1.:-1.,x=sd*(${bush ? '52.+46.*b' : '46.+72.*b*b'});vec3 w=vec3(nCtr(s)+x,0.,-s);if(!inNar(w))return;float h=narrows(w).r;
  float sz=${bush ? '1.1+2.3*e*r;if(h<.35||h>9.||h1(floor(c/vec2(11.,1.)))>.62)return' : '.45+1.5*e*e+7.*pow(r,26.);if(h>46.||h<-1.1)return'};vec3 p=position;float g=a*6.283;mat2 m=mat2(cos(g),sin(g),-sin(g),cos(g));${bush ? '' : 'p*=vec3(.8+.6*b,.55+.5*r,.8+.5*e);'}
  p.xz=m*p.xz;vN=normal;vN.xz=m*vN.xz;sz*=1.-smoothstep(${bush ? '520.,700.' : '480.,640.'},abs(s+uEye.z));${bush ? 'p.x+=sin(uTime*2.1+s*.3)*.05*p.y;' : ''}vP=vec3(a,position.y,r);vW=vec3(w.x,h-${bush ? '.1' : '.22*sz'},w.z)+p*sz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + SL.CRAFTSUN + GLSL + `${VARY}
void main(){vec3 n=normalize(vN);${bush ? 'if(!gl_FrontFacing)n=-n;vec3 alb=mix(uLeaf*.45,uLeaf*1.05+vec3(.03,.02,0.),vP.x)*(.45+.75*smoothstep(0.,1.2,vP.y));float nw=.45;' : 'vec4 k=texture2D(uRock,(vW.xz+vW.y*vec2(.7,.4))/3.1),k2=texture2D(uRock,(vW.zx+vW.y*vec2(.3,.8))/11.);float f;vec3 alb=mix(bedColor(vP.x*900.,60.+vP.z*230.,f),uSandC*.8,.42)*(.42+.55*k.r+.4*k2.r);n=normalize(n+vec3(k.g+k2.g-1.,(k.r-.5)*.6,k.b+k2.b-1.)*1.25);alb*=mix(.62,1.,smoothstep(-.5,.5,vP.y));float nw=0.;'}
  float sun=hillSun(vW+vec3(0.,1.,0.))*cloudSun(vW),nl=mix(max(dot(n,uSun),0.),1.,nw)*sun;gl_FragColor=vec4(aerial(alb*(uSunC*nl+skyLight(n,vW.y+40.,.55+.35*n.y))+alb*lamps(vW,n,.3),vW),1.);}` });

  function wallGeo(half, rows, from) { const p = [], c = [], ix = [], ys = []; for (let k = 0; k <= rows; k++) ys.push([k / rows * (NY - 1) * DY, 0]); ys.push([TOP, 1], [TOP, 2]);
    for (const side of [-1, 1]) { const b = p.length / 3, w = half - from + 1; for (let i = from; i <= half; i++) for (const [y, e] of ys) { p.push(i, y, side); c.push(e, 0, 0); } for (let i = 0; i < w - 1; i++) for (let k = 0; k < ys.length - 1; k++) { const a = b + i * ys.length + k, d = a + ys.length; ix.push(a, d, a + 1, a + 1, d, d + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; }
  function floorGeo(half, from, gap) { const p = [], ix = [], W = 168, n = Math.round(W * 2 / gap); for (let i = from; i <= half; i++) for (let j = 0; j <= n; j++) p.push(i, 0, -W + j * gap); for (let i = 0; i < half - from; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, d = a + n + 1; ix.push(a, a + 1, d, d, a + 1, d + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
  // solid rock: a grid wrapped round a shape, roughened along the beds, with smooth normals
  const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hsh(i, j) * (1 - u) + hsh(i + 1, j) * u) * (1 - v) + (hsh(i, j + 1) * (1 - u) + hsh(i + 1, j + 1) * u) * v; };
  const notch = (s, y) => { const yy = y + dip(s); return (nz(yy * .16, 3.3) - .5) * 5 + (nz(yy * .55, 8.1) - .5) * 2.6; };
  const archLow = (a, x) => { const k = 1 - (x / a.w) ** 2; return k <= 0 ? 0 : a.h * Math.pow(k, .42); }, archTop = (a, x) => a.h + a.t + (x / a.w) ** 2 * 22;
  function solids(needles) { const P = [], I = [], grid = (nu, nv, f, wrap) => { const b = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(...f(i / nu, j / nv)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j, d = a + nv + 1; I.push(a, d, a + 1, a + 1, d, d + 1); } };
    for (const a of ARCHES) { const cx = ctr(a.s); grid(130, 56, (u, v) => { const x = (u - .5) * 2 * 158, lo = archLow(a, x) - (Math.abs(x) > a.w ? 6 : 0), hi = archTop(a, x), t = v * 4, z0 = a.hz * (1 + .45 * (x / a.w) ** 2) * (.8 + .5 * nz(x / 34, a.s)); let y, z; if (t < 1) { y = lo; z = lerpN(-1, 1, t); } else if (t < 2) { y = lerpN(lo, hi, t - 1); z = 1; } else if (t < 3) { y = hi; z = lerpN(1, -1, t - 2); } else { y = lerpN(hi, lo, t - 3); z = -1; }
        const s0 = a.s + z * z0, edge = Math.min(1, Math.min(y - lo, hi - y) / 12); z = Math.sign(z) * Math.min(Math.abs(z), 1) * z0 * (.82 + .18 * Math.sqrt(Math.max(0, edge))); if (Math.abs(z) > z0 * .5) z += Math.sign(z) * (notch(s0, y) * 1.1 + (nz(x / 9, y / 23) - .5) * 6 + (nz(x / 3.1, y / 9) - .5) * 1.8); y += (nz(x / 13, z / 13 + a.s) - .5) * 7 + (nz(x / 4, z / 4) - .5) * 2.2; return [cx + x, y, -(a.s + z)]; }); }
    for (const [s, x, r, h, q] of needles) { const cx = ctr(s) + x; grid(34, 22, (u, v) => { const y = -3 + u * (h + 3), a = v * 6.28318, k = u, w = r * (1.22 - .62 * k + .22 * Math.exp(-(((k - .93) / .05) ** 2))) * (k > .985 ? .35 : 1) + notch(s, y) * .42, j = 1 + (nz(Math.cos(a) * 1.7 + q * 30 + 9, Math.sin(a) * 1.7 + y / 26) - .5) * .5; return [cx + Math.cos(a) * w * j + Math.sin(y * .03 + q * 9) * 1.6, y, -(s + Math.sin(a) * w * j)]; }); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
  const lerpN = (a, b, t) => a + (b - a) * t;
  function rockGeo() { const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .5 * nz(x * 1.7 + 5, y * 1.7 + z * 2.3 + 9); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, n.getX(i) * .45 + p.getX(i) / l * .55, n.getY(i) * .45 + p.getY(i) / l * .55, n.getZ(i) * .45 + p.getZ(i) / l * .55); } return g; } // softened edges: weathered, not cut
  function bushGeo() { const p = [], n = []; const N = phone ? 40 : 84; for (let i = 0; i < N; i++) { const a = i * 2.4, r = Math.sqrt((i + .5) / N) * .85, y = .25 + (1 - r * r) * .85 * (.6 + .5 * hsh(i, 1)), x = Math.cos(a) * r, z = Math.sin(a) * r, s = (.20 + .13 * hsh(i, 2)) * (phone ? .9 : .62), t = hsh(i, 3) * 6.28, u = [Math.cos(t) * s, s * .5, Math.sin(t) * s], v = [-Math.sin(t) * s * .7, s * .8, Math.cos(t) * s * .7]; const q = [[-1, -1], [1, -1], [0, 1.3]].map(([a, b]) => [x + u[0] * a + v[0] * b, y + u[1] * a + v[1] * b, z + u[2] * a + v[2] * b]); for (const w of q) { p.push(...w); n.push(x * .8, .75, z * .8); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return g; }
  function scatter(geo, len, both, mat) { const g = new T.InstancedBufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index); const c = []; for (let i = -Math.round(len * .22); i < len; i++) for (const s of both) c.push(i, s); g.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(c), 2)); g.instanceCount = c.length / 2; const m = new T.Mesh(g, mat); m.frustumCulled = false; return m; }

  function build() {
    group = new T.Group(); own.uRock = land.uRock; own.uSand = land.uSand; const add = (g, m, step, half, dir, list) => { const u = m.uniforms; u.uStep.value = step * dir; const w = new T.Mesh(g, m); w.frustumCulled = false; w.dir = dir; w.unit = step; w.span = half * step; group.add(w); list.push(w); };
    const lods = phone ? [[3.4, 120, 90, 0], [9, 130, 60, 44], [24, 150, 40, 47]] : [[3, 140, 140, 0], [7, 162, 84, 59], [18, 212, 48, 62]]; // step, columns, rows, first column
    for (const [st, half, rows, from] of lods) { const g = wallGeo(half, rows, from), f = floorGeo(half, from, st < 4 ? 2.8 : st < 10 ? 5.6 : 12); for (const dir of [1, -1]) { add(g, wallMat(), st, half, dir, walls); add(f, floorMat(), st, half, dir, floors); } }
    { const step = 24, half = phone ? 146 : 156, p = [], ix = [], xs = [-125, -40, 40, 125]; for (let i = 0; i <= half; i++) for (const x of xs) p.push(i, 0, x); for (let i = 0; i < half; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, d = a + 4; ix.push(a, a + 1, d, d, a + 1, d + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); for (const dir of [1, -1]) { add(g, riverMat(), step, half, dir, floors); floors[floors.length - 1].material.side = T.DoubleSide; } }
    group.add(scatter(rockGeo(), phone ? 130 : 250, phone ? [1, -1, 2, -2] : [1, -1, 2, -2, 3, -3, 4, -4], scatterMat(false)), scatter(bushGeo(), phone ? 90 : 220, phone ? [1, -1] : [1, -1, 2, -2, 3, -3], scatterMat(true)));
    group.solid = new T.Mesh(new T.BufferGeometry(), solidMat()); group.solid.frustumCulled = false; group.add(group.solid); for (const o of group.children) o.layers.enable(2); group.visible = false; scene.add(group);
  }
  const tex = (d, w, h, f, t, o) => { const x = new T.DataTexture(d, w, h, f, t); x.wrapS = x.wrapT = T.ClampToEdgeWrapping; Object.assign(x, o); x.needsUpdate = true; return x; }, cell = (s, x) => { const a = clamp((s - S0) / ds - .5, 0, NS - 1.001), b = clamp((x + XW) / dx - .5, 0, NX - 1.001); return [a | 0, b | 0, a % 1, b % 1]; };
  let W = null, jobs = 0; const wait = new Map();
  const C = SL.canyon = {
    on: false, ARCHES, ctr, TOP, from: S0, to: S0 + SLEN,
    init(sc, l) { scene = sc; land = l; },
    // the shaping takes a couple of seconds, off the main thread where the browser allows it
    bake(sun, seed, note) { return new Promise(ok => { const done = e => { const j = wait.get(e.data.id); if (!j) return; if (e.data.r) { wait.delete(e.data.id); j.ok(e.data.r); } else if (j.note) j.note(e.data.p); };
      if (!W) try { W = new Worker(URL.createObjectURL(new Blob(['(' + canyonMain.toString() + ')(self)'], { type: 'text/javascript' }))); W.onmessage = done; } catch (e) { const s = { postMessage: d => setTimeout(() => done({ data: d }), 0) }; canyonMain(s); W = { postMessage: d => setTimeout(() => s.onmessage({ data: d }), 30) }; }
      const id = ++jobs; wait.set(id, { ok, note }); W.postMessage({ id, P: { NS, NY, DY, NX, XW, S0, SLEN, TOP, BEDS, ARCHES, SHAPE, sun, seed } }); }); },
    show(r) { if (!r) { C.on = false; U.uNK.value.x = 0; if (group) group.visible = false; return; } if (!group) build(); G = r.G; L = r.L; spires = r.needles; for (const k of ['uD', 'uM']) if (own[k].value) own[k].value.dispose(); if (U.uNar.value) U.uNar.value.dispose();
      own.uD.value = tex(r.D, NS, NY * 2, T.RedFormat, T.FloatType, {}); own.uM.value = tex(r.M, NS, NY * 2, T.RGBAFormat, T.UnsignedByteType, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 4 }); U.uNar.value = tex(r.map, NS, NX, T.RGFormat, T.HalfFloatType, { internalFormat: 'RG16F', minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      group.solid.geometry.dispose(); group.solid.geometry = solids(spires); U.uNK.value.set(phone ? 3500 : 3700, S0, SLEN, XW); ARCHES.forEach((a, i) => { U.uAr.value[i].set(-a.s, ctr(a.s), a.w, a.h); U.uAr2.value[i].set(a.t, a.hz); }); C.on = true; group.visible = true; },
    inside(x, z) { return C.on && z < -S0 - 4 && z > -S0 - SLEN + 4 && Math.abs(x - ctr(-z)) < XW - 4; },
    // height of the ground here, or null outside the canyon
    ground(x, z) { if (!C.inside(x, z)) return null; const [i, j, u, v] = cell(-z, x - ctr(-z)), a = i * NX + j, b = a + NX; return (G[a] * (1 - v) + G[a + 1] * v) * (1 - u) + (G[b] * (1 - v) + G[b + 1] * v) * u; },
    sun(p) { const s = clamp((-p.z - S0) / ds / 2, 0, NS / 2 - 1) | 0, x = clamp((p.x - ctr(-p.z) + XW) / dx / 2, 0, NX / 2 - 1) | 0; let v = clamp((p.y - L[s * NX / 2 + x] + 3) / 8, 0, 1); const d = U.uSun.value; for (const a of ARCHES) { const z0 = -a.s - p.z; if (Math.abs(z0) > 500) continue; const t = Math.abs(d.z) < .02 ? 0 : z0 / d.z; if (t > 0 && C.rock(p.x + d.x * t, p.y + d.y * t, -a.s)) v *= .1; } return v; },
    // solid stone overhead: the arches
    rock(x, y, z) { if (!C.on) return false; for (const a of ARCHES) { const s = -z - a.s; if (Math.abs(s) > a.hz * 1.15) continue; const q = x - ctr(a.s); if (Math.abs(q) < 150 && y > archLow(a, q) - 3 && y < archTop(a, q) + 3) return true; } return false; },
    near(z) { let b = ARCHES[0].s; for (const a of ARCHES) if (Math.abs(-z - a.s) < Math.abs(-z - b)) b = a.s; return b; },
    colorAt(s, y) { let k = 0, b = 0; for (let i = 0; i < BEDS.length - 1; i++) { b += BEDS[i][0]; if (y + dip(s) > b) k = i + 1; } return y < 9 ? '#c89a6c' : BEDS[k][3]; },
    update(eye, cam) { if (!C.on) return; const e = cam.quaternion, s = -eye.z, look = 1 - 2 * (e.x * e.x + e.y * e.y); uWay.value = look < 0 ? -1 : 1; for (const w of [...walls, ...floors]) { w.visible = w.dir > 0 ? look > -.62 : look < .62; if (w.visible) w.material.uniforms.uAt.value = Math.round(s / w.unit / 2) * w.unit * 2; } }
  };
})();
