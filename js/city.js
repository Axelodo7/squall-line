// 10. Wave function collapse lays out the streets. 11. Interior mapping puts a room behind every window.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, G = 26, TILE = 64, BASE = 17, RW = 5, FH = 4; // tiles per side, metres per tile, street level, room width, storey height
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- wave function collapse ---------- */
  // Every cell starts able to be any tile. The least certain cell is fixed at random, then its neighbours drop every
  // option whose edges no longer match, and so on outward. A dead end restarts the board.
  // Edge bits: 1 north (-z), 2 east (+x), 4 south, 8 west. kind: r road, 0 park, 1 low, 2 mid, 3 high, v outside the city.
  const TILES = [];
  for (const [m, w] of [[5, 1.5], [10, 1.5], [3, .32], [6, .32], [12, .32], [9, .32], [7, .5], [14, .5], [13, .5], [11, .5], [15, .55], [1, .015], [2, .015], [4, .015], [8, .015]]) TILES.push({ k: 'r', m, w });
  for (const [k, w] of [[0, .5], [1, 2.4], [2, 2.6], [3, 1.6]]) TILES.push({ k, m: 0, w }); TILES.push({ k: 'v', m: 0, w: 0 });
  const NT = TILES.length, VOID = 1 << NT - 1, ALL = VOID - 1, BIT = [1, 2, 4, 8], DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
  const fits = (a, b, d) => { const A = TILES[a], B = TILES[b], x = !!(A.m & BIT[d]), y = !!(B.m & BIT[(d + 2) % 4]); if (x !== y) return false; if (x) return true; if (A.k === 'v' || B.k === 'v') return true; if (A.k === 'r' && B.k === 'r') return false; if (A.k === 'r' || B.k === 'r') return true; return Math.abs(A.k - B.k) <= 1; };
  const OK = BIT.map((_, d) => TILES.map((_, a) => { let m = 0; TILES.forEach((_, b) => { if (fits(a, b, d)) m |= 1 << b; }); return m; }));
  function collapse(rnd, dense) {
    for (let tries = 1; tries <= 80; tries++) {
      const c = new Int32Array(G * G).fill(ALL), stack = []; let bad = false;
      const wt = (i, t) => { const k = TILES[t].k; if (typeof k !== 'number') return TILES[t].w; const d = dense(i % G, i / G | 0); return TILES[t].w * [.5 + .5 * (1 - d), Math.max(.04, 1.3 - d * 1.5), .5 + d, Math.max(.01, d * d * 2.4)][k]; };
      const spread = () => { while (stack.length) { const i = stack.pop(), x = i % G, z = i / G | 0; for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d]; if (X < 0 || Z < 0 || X >= G || Z >= G) continue; let can = 0; for (let t = 0, m = c[i]; m; t++, m >>>= 1) if (m & 1) can |= OK[d][t]; const j = Z * G + X, n = c[j] & can; if (!n) { bad = true; return; } if (n !== c[j]) { c[j] = n; stack.push(j); } } } };
      for (let i = 0; i < G * G; i++) if (dense(i % G, i / G | 0) < 0) { c[i] = VOID; stack.push(i); } spread();
      while (!bad) {
        let pick = -1, low = 1e9; for (let i = 0; i < G * G; i++) { const m = c[i]; if (!(m & m - 1)) continue; let s = 0, l = 0; for (let t = 0; t < NT; t++) if (m >> t & 1) { const w = wt(i, t); s += w; l += w * Math.log(w); } const e = Math.log(s) - l / s + rnd() * .04; if (e < low) { low = e; pick = i; } }
        if (pick < 0) return { tiles: Array.from(c, m => 31 - Math.clz32(m)), tries };
        let s = 0; for (let t = 0; t < NT; t++) if (c[pick] >> t & 1) s += wt(pick, t); let r = rnd() * s, k = 0; for (let t = 0; t < NT; t++) if (c[pick] >> t & 1) { k = t; if ((r -= wt(pick, t)) <= 0) break; } c[pick] = 1 << k; stack.push(pick); spread();
      }
    }
    return null;
  }

  /* ---------- shaders ---------- */
  const uLamp = { value: 0 }, box = () => { const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; };
  const BVS = `attribute vec3 iDim;attribute vec4 iD;varying vec3 vP,vN,vW,vDim;varying vec4 vD;
void main(){vN=normal;vDim=iDim;vD=iD;vP=(position+vec3(.5,0.,.5))*iDim;vec4 w=instanceMatrix*vec4(position*iDim,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
  const facade = () => new T.ShaderMaterial({ uniforms: Object.assign({ uLamp }, SL.U), vertexShader: BVS, fragmentShader: SL.AIR + `
varying vec3 vP,vN,vW,vDim;varying vec4 vD;uniform float uLamp;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
vec3 pal(float h){return h<.2?vec3(.62,.55,.45):h<.4?vec3(.40,.50,.55):h<.6?vec3(.66,.62,.55):h<.8?vec3(.50,.34,.27):vec3(.36,.44,.36);}
void main(){
  vec3 n=vN,rd=vW-uEye;float dist=length(rd);rd/=dist;float seed=vD.x,style=vD.y,sky=mix(.35,1.,smoothstep(0.,70.,vP.y));
  vec3 skin=style<.5?vec3(.10,.12,.14):style<1.5?mix(vec3(.52,.44,.36),vec3(.60,.57,.52),h1(vec3(seed,2.,3.))):style<2.5?vec3(.55,.56,.55):vec3(.12);
  float shd=townSun(vW+n*6.)*hillSun(vW)*cloudSun(vW),nl=max(dot(n,uSun),0.)*shd;vec3 light=uSunC*nl+uAmb*sky*(.55+.45*n.y)+uGnd*.4;vec3 col;
  if(style>2.5){col=skin*light;float top=step(vDim.y-1.6,vP.y);col+=vec3(9.,.5,.3)*top*step(.55,fract(uTime*.7+seed))*(.15+uLamp);}
  else if(n.y>.5){vec2 q=fract(vP.xz/9.+seed);float u=step(.32,q.x)*step(q.x,.68)*step(.3,q.y)*step(q.y,.62)*step(.45,h1(vec3(floor(vP.xz/9.+seed),seed)));vec2 e=min(vP.xz,vDim.xz-vP.xz);float rim=1.-step(.8,min(e.x,e.y));col=mix(vec3(.20,.20,.20),vec3(.42),u+rim*.7)*light;}
  else{
    bool ax=abs(n.x)>.5;float along=ax?vP.z:vP.x;vec2 w=vec2(along/${RW}.,vP.y/${FH}.),f=fract(w);float ground=step(vP.y,${FH}.);
    // --- the room: follow the view ray from the window to the first wall, floor or ceiling of a ${RW} x ${FH} x ${RW} m box
    vec3 room=vec3(${RW}.,${FH}.,${RW}.),P=vP-n*.02,cell=floor(P/room),inv=1./(rd+vec3(1e-5));
    vec3 t=((cell+step(0.,rd))*room-P)*inv;float tm=min(t.x,min(t.y,t.z));vec3 hit=P+rd*tm,l=hit/room-cell;
    float id=h1(cell+seed*17.),id2=h1(cell.zxy+seed*5.+9.);float on=step(id,mix(.10,.44,min(uLamp,1.)));
    vec3 wall=pal(id2),ic;float deep=ax?(n.x>0.?1.-l.x:l.x):(n.z>0.?1.-l.z:l.z);float side=ax?l.z:l.x;
    if(tm==t.y){ic=rd.y>0.?vec3(.78):mix(vec3(.25,.17,.11),vec3(.22,.24,.28),step(.5,id));if(rd.y>0.){vec2 c=abs(l.xz-.5);ic+=on*vec3(1.,.86,.62)*9.*step(max(c.x*1.2,c.y*2.6),.2);}}
    else{bool back=ax?tm==t.x:tm==t.z;ic=wall;if(back){vec2 b=vec2(side,l.y);ic*=.9;if(id2>.45){vec2 pc=abs(b-vec2(.5,.58));ic=mix(ic,pal(fract(id*7.3))*1.25,step(max(pc.x*1.2,pc.y),.17));ic=mix(ic,vec3(.08),step(max(pc.x*1.2,pc.y),.19)*(1.-step(max(pc.x*1.2,pc.y),.17)));}else{ic=mix(ic,vec3(.20,.13,.09),step(abs(b.x-.7),.12)*step(b.y,.72));}}ic*=.55+.45*smoothstep(0.,.12,l.y);}
    // furniture and people stand on a second plane part-way into the room
    float df=(.45+.2*id)*${RW}.,tf=abs(ax?inv.x:inv.z)*df;if(tf<tm){vec3 q=(P+rd*tf)/room-cell;vec2 b=vec2(ax?q.z:q.x,q.y);float s=0.;vec3 fc=vec3(.30,.20,.13);
      if(id<.55){s=step(abs(b.x-.42),.27)*step(b.y,.24)*step(.17,b.y)+step(abs(abs(b.x-.42)-.24),.02)*step(b.y,.2);float sc=step(abs(b.x-.42),.10)*step(abs(b.y-.34),.075);fc=mix(fc,vec3(.35,.6,.9)*(.3+on*2.2),sc);s+=sc;}
      else if(id<.8){float sofa=step(abs(b.x-.5),.32)*step(b.y,.2)+step(abs(abs(b.x-.5)-.3),.05)*step(b.y,.27);s=sofa;fc=pal(fract(id*3.7))*.8;}
      if(id2>.62){vec2 o=vec2(.76+.05*sin(uTime*.3+id*40.),0.);float per=step(length((b-o-vec2(0.,.405))*vec2(1.25,1.)),.045)+step(abs(b.x-o.x),.052)*step(b.y,.36);if(per>0.){s=1.;fc=b.y>.37?vec3(.55,.38,.28):pal(fract(id2*9.1))*.7;}}
      if(s>0.){ic=fc;deep=.5;}}
    vec3 lampC=mix(vec3(1.,.80,.52),vec3(.85,.93,1.),step(.6,id2));
    ic*=(uAmb*.55*sky+uSunC*nl*.12)*(1.-deep*.75)+lampC*on*(.35+1.1*uLamp)*(1.25-.5*deep);
    if(id>.80&&id<.90&&on<.5){float tv=.45+.55*h1(vec3(floor(uTime*7.+id*90.),id,2.));ic+=vec3(.16,.30,.62)*tv*uLamp*(1.15-deep)*.55;} // someone left the television on
    float bl=step(.72,h1(cell+seed*3.))*(.25+.6*id2);if(1.-f.y<bl)ic=vec3(.62,.60,.54)*(.75+.25*step(.5,fract(f.y*14.)))*(uAmb*.6+lampC*on*.5*uLamp+uSunC*nl*.25);
    // glass: the sky reflects more at a glancing angle
    vec2 tl=(vec2(h1(cell+seed),h1(cell.yzx+seed+4.))-.5)*.045;vec3 r=reflect(rd,normalize(n+(ax?vec3(0.,tl.x,tl.y):vec3(tl.x,tl.y,0.))));float F=.06+.94*pow(1.-max(-dot(rd,n),0.),5.);if(style<.5)F=.16+.84*F;vec3 rf=r.y>0.?skyTex(r):uGnd*1.4+uAmb*.12;if(uLiveOn>.5)rf=mix(rf,textureLod(uLive,r,1.).rgb,.85*(1.-smoothstep(900.,1800.,dist)));rf+=uSunC*shd*pow(max(dot(r,uSun),0.),500.)*10.;
    vec3 glass=ic*(1.-F)*vec3(.88,.95,.94)+rf*F;
    // frame around the glass, by facade style
    vec2 aa=fwidth(w)*.7+1e-4;vec2 lo=style<.5?vec2(.025,.05):style<1.5?vec2(.20,.24):vec2(.012,.30),hi=1.-(style<.5?vec2(.025,.05):style<1.5?vec2(.20,.16):vec2(.012,.10));if(ground>.5){lo=vec2(.04,.02);hi=vec2(.96,.80);}
    vec2 m=smoothstep(lo-aa,lo+aa,f)*(1.-smoothstep(hi-aa,hi+aa,f));float win=m.x*m.y*step(.5,vDim.y-vP.y-.6);
    vec3 fr=skin*(.92+.16*h1(vec3(cell.y,seed,1.)))*light;if(ground>.5){fr*=.8;float sg=step(.83,f.y)*step(.42,h1(vec3(cell.x+cell.z,seed,8.)));fr=mix(fr,mix(vec3(1.,.32,.16),mix(vec3(.15,.75,.85),vec3(1.,.78,.35),h1(vec3(seed,cell.x,5.))),h1(vec3(cell.z,seed,6.)))*(.12+1.5*uLamp)*(.75+.25*step(.12,fract(along*.8))),sg);}
    // far away one window is under a pixel, so settle on its average
    float far=smoothstep(.35,.95,max(fwidth(w.x),fwidth(w.y)));vec3 av=(wall*.35*uAmb*sky+lampC*(.03+.17*uLamp*uLamp))*(1.-F)+rf*F;float cover=(hi.x-lo.x)*(hi.y-lo.y);
    col=mix(mix(fr,glass,win),mix(fr,av,cover),far)+max(skin,vec3(.16))*lamps(vW,n,.12);
  }
  gl_FragColor=vec4(aerial(col,vW),1.);}` });
  const street = () => new T.ShaderMaterial({ uniforms: Object.assign({ uLamp }, SL.U), vertexShader: BVS, fragmentShader: SL.AIR + `
varying vec3 vP,vN,vW,vDim;varying vec4 vD;uniform float uLamp;
float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
void main(){
  vec2 p=vP.xz-32.;float m=vD.x,kind=vD.y;vec3 a=vec3(.33,.32,.30);float g=h1(floor(vW.xz*1.5));vec3 em=vec3(0.);
  if(vN.y<.5)a=vec3(.30,.29,.27)*(.8+.3*step(.1,fract(vP.y*.5)));
  else if(kind>4.5){
    float N=mod(m,2.),E=mod(floor(m/2.),2.),Z=mod(floor(m/4.),2.),W=floor(m/8.);float arms=N+E+Z+W;
    float q=step(abs(p.x),9.)*step(abs(p.y),9.);bool ns=abs(p.y)>abs(p.x);float has=ns?(p.y<0.?N:Z):(p.x<0.?W:E);
    float ac=ns?p.x:p.y,al=ns?p.y:p.x,road=max(q,has*step(abs(ac),9.)),walk=max(step(max(abs(p.x),abs(p.y)),13.),has*step(abs(ac),13.));
    a=mix(vec3(.20,.24,.15),vec3(.44,.43,.41)*(.88+.12*step(.06,fract(vW.x/2.))*step(.06,fract(vW.z/2.))),walk);
    if(road>.5){a=vec3(.055,.057,.062)*(.85+.3*g);if(q<.5||arms<2.5){float w=fwidth(ac)+.02;float line=1.-smoothstep(.14,.14+w,abs(abs(ac)-.35));a=mix(a,vec3(.72,.52,.10),line*.9);a=mix(a,vec3(.75),(1.-smoothstep(.1,.1+w,abs(abs(ac)-8.3)))*.8);
        if(arms>2.5&&abs(al)>10.&&abs(al)<13.5)a=mix(a,vec3(.8),step(.5,fract(ac*.55))*step(abs(ac),8.));
        }}
    vec2 lp=vec2(abs(ac)-11.,mod(al+16.,32.)-16.);em+=vec3(1.,.72,.38)*exp(-dot(lp,lp)*.012)*uLamp*.55*max(walk,road);
  }else if(kind<.5){float path=step(abs(length(p)-15.),1.4)+step(abs(p.x-p.y),1.6);a=mix(vec3(.10,.17,.055)*(.8+.4*g),vec3(.48,.42,.32),min(path,1.));float pond=step(length(p-vec2(17.,-16.)),8.);a=mix(a,vec3(.03,.09,.11),pond);}
  else{vec2 e=32.-abs(p);a=min(e.x,e.y)<4.?vec3(.44,.43,.41):vec3(.27,.27,.26)*(.9+.2*g);em+=vec3(1.,.72,.38)*uLamp*.05;}
  vec3 col=a*(uSunC*max(dot(vN,uSun),0.)*townSun(vW+vec3(0.,1.5,0.))*hillSun(vW)*cloudSun(vW)+uAmb*(vN.y>.5?.75:.5)+lamps(vW,vN,.12))+em;gl_FragColor=vec4(aerial(col,vW),1.);}` });
  const leaf = () => new T.ShaderMaterial({ uniforms: Object.assign({}, SL.U), vertexShader: 'attribute vec4 iD;varying vec3 vN,vW;varying vec4 vD;void main(){vN=normal;vD=iD;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: SL.AIR + 'varying vec3 vN,vW;varying vec4 vD;void main(){vec3 n=normalize(vN);vec3 a=mix(vec3(.05,.11,.03),vec3(.14,.17,.04),vD.x)*(.75+.5*vD.y);gl_FragColor=vec4(aerial(a*(uSunC*townSun(vW+vec3(0.,2.,0.))*hillSun(vW)*cloudSun(vW)*(max(dot(n,uSun),0.)*.8+.12)+uAmb*(.6+.4*n.y)),vW),1.);}' });

  /* ---------- traffic and street lamps ---------- */
  const part = (list) => { const p = [], n = [], q = []; for (const [x, y, z, w, h, d, k] of list) { const g = new T.BoxGeometry(w, h, d).toNonIndexed(), a = g.attributes.position.array, b = g.attributes.normal.array; for (let i = 0; i < a.length; i += 3) { p.push(a[i] + x, a[i + 1] + y, a[i + 2] + z); n.push(b[i], b[i + 1], b[i + 2]); q.push(k); } } const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('part', new T.Float32BufferAttribute(q, 1)); return g; };
  const LIT = SL.CRAFTSUN + 'vec3 lightAt(vec3 a,vec3 n,vec3 p){return a*(uSunC*max(dot(n,uSun),0.)*townSun(p+vec3(0.,1.5,0.))*hillSun(p)*cloudSun(p)*craftSun(p)+uAmb*(.55+.45*n.y)+lamps(p,n,.15));}';
  // each car loops along one straight run of joined road tiles, keeping to the right
  const carMat = () => new T.ShaderMaterial({ uniforms: Object.assign({ uLamp }, SL.U), vertexShader: `attribute vec4 iA,iB;attribute float part;uniform float uTime;varying vec3 vN,vW,vL;varying vec2 vK;
void main(){float len=iB.x,s=mod(iB.y*len+uTime*iB.z,len),k=smoothstep(0.,9.,s)*(1.-smoothstep(len-9.,len,s)),g=iA.w>0.?s:len-s;vec2 f=iA.z<.5?vec2(iA.w,0.):vec2(0.,iA.w),r=vec2(-f.y,f.x);vec2 c=iA.xy+(iA.z<.5?vec2(g,0.):vec2(0.,g))+r*4.4;
  vec3 p=position*k*(iB.w>.86?vec3(1.7,2.1,1.25):vec3(1.));vL=position;vK=vec2(part,iB.w);vN=vec3(f.x*normal.x+r.x*normal.z,normal.y,f.y*normal.x+r.y*normal.z);vW=vec3(c.x+f.x*p.x+r.x*p.z,${BASE}.05+p.y,c.y+f.y*p.x+r.y*p.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SL.AIR + LIT + `varying vec3 vN,vW,vL;varying vec2 vK;uniform float uLamp;void main(){float h=vK.y;vec3 a=h<.25?vec3(.55,.56,.57):h<.45?vec3(.04,.045,.05):h<.6?vec3(.45,.05,.04):h<.72?vec3(.05,.12,.30):h<.86?vec3(.30,.31,.30):vec3(.62,.40,.06);if(vK.x>.5)a=vec3(.02,.03,.035);vec3 n=normalize(vN),V=normalize(vW-uEye),r=reflect(V,n);
  vec3 c=lightAt(a,n,vW)+skyTex(vec3(r.x,abs(r.y),r.z))*(.05+.6*pow(1.-max(-dot(V,n),0.),5.)+vK.x*.12);float lp=step(.55,abs(vL.z))*step(vL.y,.95)*step(vK.x,.5);if(vL.x>2.15)c+=vec3(1.,.93,.78)*lp*(.15+7.*uLamp);if(vL.x<-2.15)c+=vec3(1.,.05,.02)*lp*(.05+2.6*uLamp);gl_FragColor=vec4(aerial(c,vW),1.);}` });
  const postMat = () => new T.ShaderMaterial({ uniforms: Object.assign({ uLamp }, SL.U), vertexShader: 'attribute vec4 iA;attribute float part;varying vec3 vN,vW;varying float vK;void main(){float c=cos(iA.w),s=sin(iA.w);mat2 m=mat2(c,s,-s,c);vec3 p=position;p.xz=m*p.xz;vN=normal;vN.xz=m*vN.xz;vK=part;vW=iA.xyz+p;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}', fragmentShader: SL.AIR + LIT + 'varying vec3 vN,vW;varying float vK;uniform float uLamp;void main(){vec3 c=lightAt(vec3(.06,.065,.07),normalize(vN),vW)+step(.5,vK)*vec3(1.,.72,.38)*uLamp*9.;gl_FragColor=vec4(aerial(c,vW),1.);}' });
  const swarm = (g, m, sets) => { const n = sets[0].length / 4; if (!n) return; ['iA', 'iB'].forEach((k, i) => sets[i] && g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(sets[i]), 4))); g.instanceCount = n; const o = new T.Mesh(g, m); o.frustumCulled = false; grp.add(o); };

  let shade = null, mats = null, grp = null, tops = null, ox = 0, oz = 0, holder = null;
  const inst = (geo, mat, list) => { const n = list.length, dim = new Float32Array(n * 3), dat = new Float32Array(n * 4), me = new T.InstancedMesh(geo, mat, n), m = new T.Matrix4(); list.forEach((b, i) => { m.makeTranslation(b.x, b.y, b.z); if (b.s) m.scale(new T.Vector3(b.s[0], b.s[1], b.s[2])); me.setMatrixAt(i, m); dim.set(b.d || [1, 1, 1], i * 3); dat.set(b.v, i * 4); }); geo.setAttribute('iDim', new T.InstancedBufferAttribute(dim, 3)); geo.setAttribute('iD', new T.InstancedBufferAttribute(dat, 4)); me.frustumCulled = false; grp.add(me); return me; };
  SL.city = {
    info: null, roofs: [], base: BASE,
    sun(p) { if (!shade) return 1; const i = Math.floor((p.x - ox) / (G * TILE) * 512), j = Math.floor((p.z - oz) / (G * TILE) * 512); return i < 0 || j < 0 || i > 511 || j > 511 ? 1 : Math.max(0, Math.min(1, (p.y - shade[(j * 512 + i) * 4 + 1] / 255 * 400 + 2.5) / 6)); },
    clear() { shade = null; if (grp) { holder.remove(grp); grp.traverse(o => o.geometry && o.geometry.dispose()); } grp = tops = null; },
    build(scene, m, at) {
      SL.city.clear(); holder = scene; if (!mats) mats = [facade(), street(), leaf(), carMat(), postMat()]; grp = new T.Group(); uLamp.value = m.night || 0; ox = at[0] - G * TILE / 2; oz = at[1] - G * TILE / 2;
      const rnd = rng(m.seed * 31 + 7), ph = rnd() * 6, half = G / 2 - .5, dense = (x, z) => { const dx = (x - half) / half, dz = (z - half) / half, a = Math.atan2(dz, dx), r = Math.pow(Math.abs(dx) ** 2.6 + Math.abs(dz) ** 2.6, 1 / 2.6), rim = .92 + .10 * Math.sin(a * 3 + ph) + .06 * Math.sin(a * 5 - ph * 2); return r > rim ? -1 : Math.max(0, Math.min(1, 1.12 + (m.cityDense || 0) - r * 1.35 + .18 * Math.sin(x * .9 + ph) * Math.cos(z * .8 - ph))); };
      const wf = collapse(rnd, dense); if (!wf) return; const blds = [], roads = [], trees = [], roofs = []; tops = Array.from({ length: G * G }, () => null); let tall = 0;
      const put = (i, cx, cz, w, d, fl, st, y0) => { const y = BASE + (y0 || 0), hh = fl * FH; blds.push({ x: cx, y, z: cz, d: [w * RW, hh, d * RW], v: [rnd() * 60, st, 0, 0] }); tops[i].push([cx - w * RW / 2 - 3, cz - d * RW / 2 - 3, cx + w * RW / 2 + 3, cz + d * RW / 2 + 3, y + hh]); tall = Math.max(tall, y + hh); return y + hh - BASE; };
      wf.tiles.forEach((t, i) => {
        const q = TILES[t], x = ox + (i % G + .5) * TILE, z = oz + ((i / G | 0) + .5) * TILE; if (q.k === 'v') return; tops[i] = [];
        roads.push({ x, y: BASE - 20, z, d: [TILE, 20, TILE], v: [q.m, q.k === 'r' ? 5 : q.k, 0, 0] });
        const tree = (a, b) => { const s = 2.4 + rnd() * 2.2; trees.push({ x: x + a, y: BASE + s * .9, z: z + b, s: [s, s * 1.25, s], v: [rnd(), rnd(), 0, 0] }); };
        if (q.k === 0) for (let k = 0; k < 13; k++) { const a = rnd() * 6.3, r = 19 + rnd() * 10; tree(Math.cos(a) * r, Math.sin(a) * r); }
        else if (q.k === 'r') { for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) if (rnd() < .75) tree(a + rnd() * 8 - 4, b + rnd() * 8 - 4); }
        else if (q.k === 1) for (const a of [-14, 14]) for (const b of [-14, 14]) { if (rnd() < .12) tree(a, b); else put(i, x + a, z + b, 3 + (rnd() * 3 | 0), 3 + (rnd() * 3 | 0), 2 + (rnd() * 5 | 0), rnd() < .8 ? 1 : 2); }
        else if (q.k === 2) { const sp = rnd() < .5; for (const a of [-14, 14]) put(i, x + (sp ? a : 0), z + (sp ? 0 : a), sp ? 5 : 11, sp ? 11 : 5, 6 + (rnd() * 13 | 0), rnd() * 3 | 0); }
        else { const st = rnd() < .62 ? 0 : 2, w = 7 + (rnd() * 3 | 0), d = 7 + (rnd() * 3 | 0), f = 17 + (rnd() ** 1.5 * 40 | 0); put(i, x, z, 11, 11, 3, 1); let y = put(i, x, z, w, d, f, st, 3 * FH); if (rnd() < .6) y = put(i, x, z, w - 3, d - 3, 4 + (rnd() * 9 | 0), st, y); roofs.push({ x, z, y: BASE + y }); if (f > 34) blds.push({ x, y: BASE + y, z, d: [.9, 26, .9], v: [rnd(), 3, 0, 0] }); }
      });
      inst(box(), mats[1], roads); inst(box(), mats[0], blds); if (trees.length) inst(new T.IcosahedronGeometry(1, 1), mats[2], trees);
      { // cars and lamps follow the streets the solver drew
        const A = [], B = [], L = [], road = (x, z, b) => x >= 0 && z >= 0 && x < G && z < G && TILES[wf.tiles[z * G + x]].k === 'r' && TILES[wf.tiles[z * G + x]].m & b;
        for (const ax of [0, 1]) for (let r = 0; r < G; r++) for (let i = 0; i < G;) { const at = k => ax ? [r, k] : [k, r], go = k => road(...at(k), ax ? 4 : 2) && road(...at(k + 1), ax ? 1 : 8); let e = i; while (go(e)) e++; if (e > i) { const len = (e - i) * TILE, c = [ox + (ax ? r : i) * TILE + TILE / 2, oz + (ax ? i : r) * TILE + TILE / 2]; for (const d of [1, -1]) { const n = Math.max(1, Math.round((e - i) * (.7 + rnd()))), v = 10 + rnd() * 5; for (let q = 0; q < n; q++) { A.push(c[0], c[1], ax, d); B.push(len, (q + rnd() * .5) / n, v, rnd()); } } } i = e + 1; }
        wf.tiles.forEach((t, i) => { const m = TILES[t]; if (m.k !== 'r') return; const x = ox + (i % G + .5) * TILE, z = oz + ((i / G | 0) + .5) * TILE; [[1, 11.8, -20, Math.PI], [2, 20, 11.8, Math.PI / 2], [4, -11.8, 20, 0], [8, -20, -11.8, -Math.PI / 2]].forEach(([b, a, c, y]) => { if (m.m & b) L.push(x + a, BASE, z + c, y); }); });
        swarm(part([[0, .72, 0, 4.4, .72, 1.86, 0], [-.25, 1.32, 0, 2.3, .56, 1.62, 1], [1.35, .33, 0, .7, .66, 1.9, 1], [-1.35, .33, 0, .7, .66, 1.9, 1]]), mats[3], [A, B]); swarm(part([[0, 4, 0, .17, 8, .17, 0], [1.1, 8, 0, 2.3, .12, .12, 0], [2, 7.9, 0, .9, .14, .36, 1]]), mats[4], [L]);
        // how high the shadow of the skyline reaches over every few metres of the city
        const R = 512, hm = new Float32Array(R * R), px = shade = new Uint8Array(R * R * 4), un = G * TILE / R, s = SL.U.uSun.value, sl = Math.hypot(s.x, s.z), sx = s.x / sl, sz = s.z / sl, ty = s.y / sl * un; let top = 0; for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const v = SL.city.top(ox + (i + .5) * un, oz + (j + .5) * un); hm[j * R + i] = v; if (v > top) top = v; }
        for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { let d = 0; for (let t = 1.4; t < 720; t *= 1.075) { if (top - ty * t < d) break; const a = i + sx * t | 0, b = j + sz * t | 0; if (a < 0 || b < 0 || a >= R || b >= R) break; const q = hm[b * R + a] - ty * t; if (q > d) d = q; } const k = (j * R + i) * 4; px[k] = Math.max(0, Math.min(255, hm[k >> 2] / 400 * 255)); px[k + 1] = Math.min(255, d / 400 * 255); }
        const t = new T.DataTexture(px, R, R, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; if (SL.U.uCT.value) SL.U.uCT.value.dispose(); SL.U.uCT.value = t; SL.U.uCB.value.set(ox, oz, G * TILE, 1); grp.traverse(o => o.layers.enable(2)); }
      SL.city.roofs = roofs.sort((a, b) => b.y - a.y); SL.city.info = { restarts: wf.tries - 1, buildings: blds.length, tiles: roads.length, tall: Math.round(tall), center: at }; scene.add(grp);
    },
    top(x, z) { if (!tops) return -99; const i = Math.floor((x - ox) / TILE), j = Math.floor((z - oz) / TILE); if (i < 0 || j < 0 || i >= G || j >= G) return -99; const l = tops[j * G + i]; if (!l) return -99; let y = BASE; for (const b of l) if (b[4] > y && x > b[0] && x < b[2] && z > b[1] && z < b[3]) y = b[4]; return y; }
  };
})();
