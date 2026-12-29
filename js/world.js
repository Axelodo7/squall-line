// Sky, terrain, clouds and the HDR frame. Exposes SL.world and SL.frame.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, N = 1024, S = 30720, CELL = S / N, MASK = N - 1, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const phone = matchMedia('(pointer:coarse)').matches;
  const lin = hex => new T.Color(hex).convertSRGBToLinear(), linV = hex => { const c = lin(hex); return new T.Vector3(c.r, c.g, c.b); };
  SL.lin = lin;

  /* ---------- light shared by every shader ---------- */
  const tex1 = (r, g, b, a) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, T.RGBAFormat); t.needsUpdate = true; return t; };
  const U = SL.U = { uSky: { value: tex1(90, 130, 170, 255) }, uSun: { value: new T.Vector3(0, .3, -1).normalize() }, uSunC: { value: new T.Vector3(3, 3, 3) }, uAmb: { value: new T.Vector3(.5, .6, .8) }, uGnd: { value: new T.Vector3(.1, .2, .2) }, uEye: { value: new T.Vector3() }, uHaze: { value: 2 }, uTime: { value: 0 }, uNight: { value: 0 }, uC: { value: tex1(0, 0, 0, 0) }, uCS: { value: tex1(0, 0, 0, 0) }, uCT: { value: tex1(0, 0, 0, 0) }, uCB: { value: new T.Vector4() }, uCY: { value: 1500 }, uLive: { value: null }, uLiveOn: { value: 0 }, uPL: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, uPC: { value: [0, 1, 2, 3].map(() => new T.Vector3()) }, uNar: { value: tex1(0, 0, 0, 0) }, uRip: { value: tex1(0, 0, 0, 0) }, uRipK: { value: new T.Vector4() }, uCP: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, uCU: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 1, 0, 0)) }, uCF: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, -1, 0)) }, uNK: { value: new T.Vector4() }, uAr: { value: SL.STRATA.ARCHES.map(() => new T.Vector4()) }, uAr2: { value: SL.STRATA.ARCHES.map(() => new T.Vector2()) }, uBed: { value: SL.STRATA.BEDS.map(b => linV(b[3])) } };

  // Aerial perspective: blue light is scattered out of the view first, so far peaks turn blue, then fade to the horizon sky.
  const AIR = SL.AIR = `
uniform sampler2D uSky; uniform vec3 uSun,uSunC,uAmb,uGnd,uEye; uniform float uHaze,uTime,uNight;
vec3 skyTex(vec3 d){
  float l=length(d.xz),s=length(uSun.xz);
  float u=acos(clamp(dot(uSun.xz,d.xz)/max(l*s,1e-5),-1.,1.))/3.14159265;
  float e=asin(clamp(d.y,-1.,1.))/1.5707963;
  float v=e>0.?.5+.5*sqrt(max(e,0.)):.5-.5*sqrt(max(-e,0.));
  return texture2D(uSky,vec2((u*95.+.5)/96.,v)).rgb;}
// flares, rocket motors and explosions. wrap softens the terminator for smoke and cloud.
uniform vec4 uPL[4];uniform vec3 uPC[4];
vec3 lamps(vec3 p,vec3 n,float wrap){vec3 s=vec3(0.);for(int i=0;i<4;i++){float R=uPL[i].w;vec3 l=uPL[i].xyz-p;float d=dot(l,l);if(R>0.&&d<R*R){float k=1.-d/(R*R);s+=uPC[i]*k*k*(7000./(7000.+d))*max(mix(dot(n,l)*inversesqrt(d+1e-3),1.,wrap),0.);}}return s;}
vec3 lampGlint(vec3 p,vec3 r,float e){vec3 s=vec3(0.);for(int i=0;i<4;i++){float R=uPL[i].w;vec3 l=uPL[i].xyz-p;float d=dot(l,l);if(R>0.&&d<R*R)s+=uPC[i]*(1.-d/(R*R))*pow(max(dot(r,l)*inversesqrt(d+1e-3),0.),e);}return s;}
// What stands between a point and the sun. uC.g is the height at which the sun clears the ridges, so shadow has real depth.
uniform sampler2D uC,uCS,uCT;uniform vec4 uCB;uniform float uCY,uLiveOn;uniform samplerCube uLive;
${SL.STRATA.MAP}${SL.STRATA.SHADE}float narSun(vec3 p,float g){float v=smoothstep(-3.,5.,p.y-g);return v>0.?v*archSun(p):0.;}
float ridgeSun(vec3 p){return smoothstep(-16.,22.,p.y-textureLod(uC,p.xz/30720.+.5+.5/1024.,0.).g*1600.);}
float hillSun(vec3 p){vec2 h;return narAt(p,h)?narSun(p,h.y):ridgeSun(p);}
float cloudSun(vec3 p){vec2 q=(p.xz+uSun.xz*max(uCY-p.y,0.)/max(uSun.y,.06))/44000.+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;return 1.-.78*textureLod(uCS,q,0.).r;}
float townSun(vec3 p){if(uCB.w<.5)return 1.;vec2 q=(p.xz-uCB.xy)/uCB.z;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;return smoothstep(-2.5,3.5,p.y-textureLod(uCT,q,0.).g*400.);}
vec3 ambient(vec3 n){vec2 s=uSun.xz/max(length(uSun.xz),1e-3);float k=dot(n,vec3(s.x*.97,.24,s.y*.97))*.5+.5;return uAmb*(.5+.5*n.y)*mix(.60,1.34,k)+uSunC*.034*k*k*(1.-uNight*.8)+uGnd*.35;}
float airMass(float h0,float h1,float H){float d=(h1-h0)/H,a=exp(-h0/H);return abs(d)>1e-3?a*(1.-exp(-d))/d:a;}
vec3 aerial(vec3 c,vec3 p){
  vec3 v=p-uEye;float d=length(v);v/=max(d,1e-3);
  float h0=max(uEye.y,0.),h1=max(p.y,0.);
  vec3 t=exp(-uHaze*d*(vec3(5.802e-6,13.558e-6,33.1e-6)*airMass(h0,h1,8000.)+4.4e-6*airMass(h0,h1,1200.)));
  return c*t+skyTex(normalize(vec3(v.x,max(v.y,0.)+.012,v.z)))*(1.-t);}
`;

  // slopes and foam from the simulated patch of water, see ripple.js
  SL.RIPPLE = `
uniform sampler2D uRip;uniform vec4 uRipK;
vec3 ripple(vec3 p){vec2 q=(p.xz-uRipK.xy)/max(uRipK.z,1.)+.5;if(uRipK.w<.5||q.x<.004||q.y<.004||q.x>.996||q.y>.996)return vec3(0.);const float e=1./256.;return vec3(textureLod(uRip,q-vec2(e,0.),0.).r-textureLod(uRip,q+vec2(e,0.),0.).r,textureLod(uRip,q-vec2(0.,e),0.).r-textureLod(uRip,q+vec2(0.,e),0.).r,textureLod(uRip,q,0.).b);}
`;
  // Aircraft shadows. Each is a body, a wing and a tail laid flat in its own plane; follow the sunbeam back to that plane and see
  // what it passes through. The edge softens with distance, as the sun is not a point. uCP position, half length; uCU up, span; uCF forward, width.
  SL.CRAFTSUN = `
uniform vec4 uCP[4],uCU[4],uCF[4];
float craftSun(vec3 p){float v=1.;for(int i=0;i<4;i++){float s=uCP[i].w;if(s>0.){vec3 d=uCP[i].xyz-p;float n=dot(uSun,uCU[i].xyz);n=abs(n)<.15?(n<0.?-.15:.15):n;float t=dot(d,uCU[i].xyz)/n;if(t>0.&&t<1400.){vec3 q=(uSun*t-d)/s;float z=dot(q,uCF[i].xyz),x=abs(dot(q,cross(uCF[i].xyz,uCU[i].xyz))),W=uCU[i].w,e=.035+t*.0050/s;
  float k=x/max(W,.01),b=max(x-uCF[i].w*(1.05-z*z*.75),abs(z)-1.),w=W>0.?max(x-W,max(z-mix(.34,-.16,k),mix(-.56,-.50,k)-z)):9.,l=W>0.?max(x-W*.42,max(z+.66,-1.-z)):9.;v*=1.-.86*smoothstep(e,-e,min(b,min(w,l)));}}}return v;}
`;

  /* ---------- 4. sky dome ---------- */
  const skyMat = disc => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: Object.assign({ uDisc: { value: disc }, uHalo: { value: 0 }, uStars: { value: 0 } }, U),
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
    fragmentShader: AIR + `varying vec3 vD;uniform float uDisc,uHalo,uStars;
float hash(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}
void main(){vec3 d=normalize(vD);vec3 c=skyTex(d);float a=acos(clamp(dot(d,uSun),-1.,1.));
  c+=uSunC*uDisc*(8.*(1.-smoothstep(.0125,.0145,a))+.09*exp(-a*30.));
  c+=uSunC*uDisc*uHalo*.03*exp(-pow((a-.384)/.011,2.));
  if(uStars>0.&&d.y>0.){vec3 q=d*190.,f=floor(q);float h=hash(f);c+=uStars*step(.9955,h)*(1.-smoothstep(.05,.32,length(fract(q)-.5)))*smoothstep(.05,.4,d.y)*vec3(.8,.9,1.)*(.4+.6*hash(f+3.));}
  gl_FragColor=vec4(c,0.);
  #include <encodings_fragment>
}` });
  const dome = new T.Mesh(new T.SphereGeometry(100, 48, 32), skyMat(1)); dome.frustumCulled = false; dome.renderOrder = 4;
  const envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(50, 48, 32), skyMat(0)));

  /* ---------- 2. geometry clipmap ---------- */
  // Nested square grids centred on the camera. Each ring doubles its spacing; heights are read from one texture in the
  // vertex shader, and each ring's rim morphs into the next one so there are no cracks or pops.
  const M = 64, LEVELS = 8, STEP0 = 7.5;
  function gridGeo(hole) {
    const id = new Map(), pos = [], idx = [], at = (x, z) => { const k = (x + M) * 1000 + z + M; let v = id.get(k); if (v === undefined) { v = pos.length / 3; id.set(k, v); pos.push(x, 0, z); } return v; };
    for (let z = -M; z < M; z++) for (let x = -M; x < M; x++) { if (x >= -hole && x < hole && z >= -hole && z < hole) continue; const a = at(x, z), b = at(x, z + 1), c = at(x + 1, z + 1), d = at(x + 1, z); idx.push(a, b, c, a, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  const land = { uH: { value: null }, uA: { value: tex1(128, 128, 0, 0) }, uB: { value: tex1(255, 255, 128, 0) }, uGrass: { value: tex1(128, 128, 128, 128) }, uRock: { value: tex1(128, 128, 128, 128) }, uSnowT: { value: tex1(200, 128, 128, 128) }, uSand: { value: tex1(140, 128, 128, 128) }, uWave: { value: tex1(100, 128, 128, 100) }, uRise: { value: 0 }, uQ: { value: 2 }, uSnowL: { value: 600 }, uSea: { value: 1 }, uKind: { value: new T.Vector4() }, uIn_: { value: 1 }, cG1: { value: linV('#4d6b34') }, cG2: { value: linV('#8a9455') }, cR1: { value: linV('#4c443f') }, cR2: { value: linV('#9a8b7c') }, cS: { value: linV('#f3f7fb') }, cD: { value: linV('#d8c49a') }, cDeep: { value: linV('#0a3a4e') }, cShal: { value: linV('#3fa49a') } };
  { const t = new T.DataTexture(new Float32Array(N * N).fill(-70), N, N, T.RedFormat, T.FloatType); t.needsUpdate = true; land.uH.value = t; }
  const terrVS = `
uniform highp sampler2D uH;uniform vec2 uOff;uniform float uStep,uRise;uniform vec3 uEye;varying vec3 vW;
float tx(ivec2 p){return texelFetch(uH,p&${MASK},0).r;}
float hgt(vec2 w){vec2 g=w/${CELL.toFixed(1)}+${N / 2}.,f=floor(g),t=g-f;ivec2 i=ivec2(f);
  float h=mix(mix(tx(i),tx(i+ivec2(1,0)),t.x),mix(tx(i+ivec2(0,1)),tx(i+ivec2(1,1)),t.x),t.y);return max(h-(1.-uRise)*140.,0.);}
void main(){
  vec2 w=position.xz*uStep+uOff;float h=hgt(w);
  vec2 a=abs(w-uEye.xz)/uStep;float k=clamp((max(a.x,a.y)-${(M * .68).toFixed(1)})/${(M * .32 - 2.6).toFixed(1)},0.,1.);
  if(k>0.){vec2 od=mod(position.xz+${M}.,2.)*uStep;if(od.x+od.y>0.)h=mix(h,.5*(hgt(w-od)+hgt(w+od)),k);}
  vW=vec3(w.x,h,w.y);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;

  /* ---------- 3. texture splatting, and the sea in the same pass ---------- */
  const terrFS = AIR + SL.RIPPLE + SL.CRAFTSUN + `
varying vec3 vW;uniform sampler2D uA,uB,uGrass,uRock,uSnowT,uSand,uWave;uniform vec3 cG1,cG2,cR1,cR2,cS,cD,cDeep,cShal,uIn;uniform float uIn_,uQ;uniform float uSnowL,uRise,uSea;uniform vec4 uKind; // x: lava instead of fresh water, y: a sea of cloud instead of salt water, z: sand everywhere, w: plants on the cliffs
// the sharpness is worked out once, so the shader can skip every layer a pixel does not use
float gFar;
vec4 tg(sampler2D t,vec2 p,vec2 x,vec2 y){float u=dot(x,x),v=dot(y,y);return textureLod(t,p,.5*log2(262144.*(.42*max(u,v)+.58*min(u,v))+1e-6));}
vec4 two(sampler2D t,vec2 p,vec2 x,vec2 y,float a,float b){vec4 m=tg(t,p.yx/b+.37,x.yx/b,y.yx/b),n=vec4(0.),f=vec4(0.);if(gFar<1.)n=tg(t,p/a,x/a,y/a)*.58+m*.42;if(gFar>0.){float c=b*4.7;f=m*.4+tg(t,p/c+.13,x/c,y/c)*.6;}return mix(n,f,gFar);}
void main(){
  vec2 q=abs(vW.xz-uIn.xy);if(max(q.x,q.y)<uIn.z)discard;
  if(uNK.x>.5&&-vW.z>uNK.y+8.&&-vW.z<uNK.y+uNK.z-8.&&abs(vW.z-uEye.z)<uNK.x&&abs(vW.x-nCtr(-vW.z))<430.)discard; // the canyon draws its own rock and river
  vec3 gx=dFdx(vW),gy=dFdy(vW);vec2 p=vW.xz,uv=p/${S}.+.5+.5/${N}.;vec4 A=texture2D(uA,uv),B=texture2D(uB,uv);
  float sink=(1.-uRise)*140.;float hs=A.b>.97?vW.y+1.:A.b*127.5-32.-sink;
  vec2 wob=(texture2D(uWave,p/370.).gb-.5)*26./30720.;vec4 C=texture2D(uC,uv+wob);bool fresh=hs>0.&&C.b>.5&&uRise>.99;
  vec3 V=uEye-vW;float dist=length(V);V/=dist;gFar=smoothstep(500.,3200.,dist);vec3 col;float lit=B.r*cloudSun(vW)*craftSun(vW);
  if(hs<=0.||fresh){
    float calmW=fresh?.35:1.,depth=fresh?(C.b-.5)*9.:-hs,f=1./(1.+dist*.0012);
    vec2 w=(texture2D(uWave,p/530.+uTime*vec2(.005,.003)).gb-.5)*.42*mix(.30,1.,f)+(texture2D(uWave,p.yx/113.-uTime*vec2(.013,.007)).gb-.5)*.5*f+(texture2D(uWave,p/27.+uTime*vec2(.04,.025)).gb-.5)*.45*f*f;
    w*=calmW;vec3 rp=ripple(vW),n=normalize(vec3(w.x*uSea+rp.x*.42,1.,w.y*uSea+rp.y*.42));float nv=max(dot(n,V),.0),F=.02+.98*pow(1.-nv,5.);F*=mix(.55,1.,f);
    vec3 r=reflect(-V,n);r.y=abs(r.y)+.015;r=normalize(r);
    vec3 sunlight=uSunC*max(uSun.y,.05);
    // the water mirrors the land: follow the reflected ray until it runs into a mountainside
    vec3 rf=skyTex(r);if(F>.045&&dist<9000.){float t=60.;for(int i=0;i<7;i++){if(float(i)>3.+uQ*2.)break;vec3 q=vW+r*t;if(q.y>1500.)break;vec2 e=q.xz/${S}.+.5+.5/${N}.;float lo=clamp(log2(t*.012),0.,5.5);vec4 c2=textureLod(uC,e,lo);float gh=c2.r*1600.*(1.+lo*.05),hit=smoothstep(-.03*t,.10*t+2.,gh-q.y);if(hit>.02){vec4 a2=textureLod(uA,e,lo);vec3 m;m.xz=a2.rg*2.-1.;m.y=sqrt(max(1.-dot(m.xz,m.xz),.04));
      vec3 al=mix(mix(cR1,cR2,.5),mix(cG1,cG2,.4),smoothstep(.72,.9,m.y));al=mix(al*.6,vec3(.022,.042,.016),c2.a);al=mix(al,cS*.8,smoothstep(uSnowL-40.,uSnowL+110.,gh));rf=mix(rf,aerial(al*(uSunC*max(dot(m,uSun),0.)*textureLod(uB,e,lo).r+ambient(m)*.8),q),hit);if(hit>.9)break;}t*=2.02;}}
    vec3 body=mix(cDeep,cShal,exp(-depth/4.5));if(!fresh&&uQ>.5&&depth<13.&&dist<2600.&&uKind.y<.5){vec2 bd=p-V.xz/max(V.y,.12)*depth*.6;float a1=texture2D(uWave,bd/31.+uTime*vec2(.013,.009)).r,a2=texture2D(uWave,bd.yx/23.-uTime*vec2(.011,.015)).r,net=pow(1.-abs(a1-a2),9.);float bed=exp(-depth/3.4)*(1.-smoothstep(1400.,2600.,dist));body=mix(body,cD*(.45+.75*texture2D(uSand,bd/19.).r)*cShal*2.1,bed*.62);body*=1.+(net*1.5-.62)*exp(-depth/5.)*lit*smoothstep(.2,1.6,depth)*(1.-smoothstep(700.,2200.,dist));}if(fresh)body=mix(vec3(.020,.030,.018),body*.5,.28);body*=(uAmb+sunlight*lit)*(1.+clamp(dot(rp.xy,normalize(uSun.xz))*3.4,-.42,.9));
    float sp=max(dot(r,uSun),0.);vec3 glint=uSunC*lit*(pow(sp,mix(120.,1400.,f))*mix(1.6,14.,f)+pow(sp,24.)*.05);
    col=mix(body,rf,F)+glint+cShal*.3*lamps(vW,n,.3)+lampGlint(vW,r,mix(14.,48.,f))*(.12+F)*.4;
    float fw=texture2D(uWave,p/41.+uTime*.01).r,sw=sin(depth*1.7+uTime*.8+fw*6.)*.5+.5;
    float foam=fresh?smoothstep(.985,.93,A.r*A.r*0.+sqrt(max(1.-dot(A.rg*2.-1.,A.rg*2.-1.),0.)))*smoothstep(.4,.75,fw)*.8:(1.-smoothstep(0.,5.,depth))*smoothstep(.5,.85,fw*.7+sw*.5)+smoothstep(.80,.93,texture2D(uWave,p/210.+uTime*.004).r*.5+fw*.5)*.5*clamp(uSea-.6,0.,1.);
    foam=max(foam,rp.z*.85*smoothstep(.34,.80,fw*.85+rp.z*.22));col=mix(col,(uAmb+sunlight*lit)*.8,clamp(foam,0.,1.)*mix(.35,1.,f));
    if(uKind.x>.5&&fresh){ // lava: dark plates of crust drifting on a glow that shows through the cracks
      vec4 c1=texture2D(uRock,p/115.+uTime*vec2(.0016,.0030)),c2=texture2D(uWave,p/47.+uTime*vec2(-.002,.004));float hot=1.-smoothstep(.30,.62,c1.r*.72+c2.r*.34);hot*=smoothstep(.48,.66,C.b)*.75+.25;hot=max(hot,(1.-smoothstep(.5,.64,C.b))*.34);
      col=vec3(.030,.022,.020)*(uSunC*lit*max(uSun.y,.1)+uAmb)*(.5+c1.r)+(vec3(1.,.16,.02)*hot+vec3(1.,.55,.14)*hot*hot*hot*1.6)*uIn_;}
    if(uKind.y>.5&&!fresh){ // cloud tops: soft slow billows, bright toward the sun
      vec4 a=texture2D(uWave,p/2600.+uTime*.0006),b=texture2D(uSnowT,p/900.-uTime*.0011),c=texture2D(uSnowT,p.yx/260.+uTime*.002);vec2 g=(a.gb-.5)*1.5+(b.gb-.5)*1.5+(c.gb-.5)*.5*f;vec3 m=normalize(vec3(g.x+rp.x*.3,1.,g.y+rp.y*.3));float nl=dot(m,uSun)*.5+.5,hollow=a.a*.5+b.a*.5;
      col=uSunC*lit*(.06+.44*nl*nl)+uAmb*(.42+.5*hollow)+uSunC*pow(max(dot(-V,uSun),0.),8.)*.20;}
  }else{
    vec3 n;n.xz=A.rg*2.-1.;n.y=sqrt(max(1.-dot(n.xz,n.xz),.04));float flow=A.a,y=vW.y;
    float mac=texture2D(uGrass,p/2300.).a,mac2=texture2D(uRock,p/900.).r;
    float wr=1.-smoothstep(.71,.91,n.y+(mac-.5)*.26-flow*.03),ws=smoothstep(uSnowL-60.,uSnowL+120.,y+(mac-.5)*340.+(n.y-.86)*420.+flow*60.)*smoothstep(.60,.76,n.y),wd=max(1.-smoothstep(3.,10.,hs+(mac2-.5)*7.),uKind.z*(1.-wr*.9));
    vec4 g=vec4(.5),s=vec4(.8,.5,.5,.5),d=vec4(.5),k=vec4(.5);
    if(wr<1.&&ws<1.)g=two(uGrass,p,gx.xz,gy.xz,19.,157.);if(ws>0.)s=two(uSnowT,p,gx.xz,gy.xz,37.,280.);if(wd>0.||flow>.6)d=two(uSand,p,gx.xz,gy.xz,21.,133.);
    vec3 an=pow(abs(n),vec3(4.));an/=an.x+an.y+an.z; // rock is projected from three sides so cliffs do not smear
    if(wr>0.&&ws<1.){k=two(uRock,p,gx.xz,gy.xz,53.,340.)*an.y;float t=an.y;if(an.x>.14){k+=two(uRock,vW.zy,gx.zy,gy.zy,53.,340.)*an.x;t+=an.x;}if(an.z>.14){k+=two(uRock,vW.xy,gx.xy,gy.xy,53.,340.)*an.z;t+=an.z;}k/=t;}
    vec4 w=vec4((1.-wr)*(1.-wd),wr*(1.-.6*wd),ws*1.5,wd*(1.-wr));w.xyw*=1.-ws;
    vec4 h=vec4(g.a,k.a,s.a,d.a)*.8+w*1.4,b=max(h-(max(max(h.x,h.y),max(h.z,h.w))-.3),0.)*step(vec4(.004),w);b/=max(b.x+b.y+b.z+b.w,1e-4);
    vec3 gc=mix(cG1,cG2,clamp(mac*1.5-.35+y/650.-flow*.5,0.,1.))*(.35+g.r*1.3);
    float strata=sin(y*.06+mac2*13.+mac*9.)*.5+.5;vec3 rc=mix(cR1,cR2,clamp(k.r*.95+strata*.13+(mac2-.5)*.35,0.,1.))*(.45+k.r*1.05);
    rc=mix(rc,cR2*(.55+d.r*.7),smoothstep(.6,.9,flow)*smoothstep(.75,.9,n.y)*.8);
    gc=mix(gc,cR2*(.4+d.r*.8),smoothstep(.66,.92,flow)*.75);gc*=mix(.86,1.12,B.b);
    vec3 alb=gc*b.x+rc*b.y+cS*s.r*1.05*b.z+cD*(.35+d.r*.95)*b.w;
    // forest: needle floor under the real trees close by, sunlit canopy farther off
    float wood=C.a*(1.-ws)*(1.-wd),fc=smoothstep(700.,1900.,dist);vec4 cn=vec4(.5);if(wood>.02&&fc>0.)cn=tg(uRock,p/74.,gx.xz/74.,gy.xz/74.);alb=mix(alb,mix(vec3(.040,.040,.022),mix(vec3(.018,.040,.014),vec3(.075,.095,.024),cn.r*mac*1.6)*(.45+cn.r*1.2),fc),wood*mix(.75,.97,fc));
    if(uKind.w>0.){float vine=smoothstep(.40,.62,mac2*.55+k.r*.35+(n.y-.35)*.55);alb=mix(alb,mix(cG1*.55,cG2*.8,k.r)*(.5+k.a*.8),vine*b.y*.88);}
    if(uKind.x>.5){float old=smoothstep(.45,.7,mac);alb*=mix(.62,1.15,k.r*.6+old*.5);alb=mix(alb,vec3(.115,.052,.034)*(.6+k.r),old*wr*.5);}
    alb*=mix(1.,.62,smoothstep(.12,.45,C.b)); // damp banks
    vec2 dn=(cn.gb-.5)*wood*fc*2.6+(g.gb-.5)*b.x*.9+(k.gb-.5)*b.y*2.+(s.gb-.5)*b.z*.7+(d.gb-.5)*b.w*.8;n=normalize(n+vec3(dn.x,0.,dn.y)*(.25+.75/(1.+dist*.0006)));
    // close to the ground another layer of grain and stones comes in
    float cls=1.-smoothstep(140.,760.,dist),cav=1.;if(cls>0.&&uQ>.5){vec4 z1=tg(uRock,p/11.3+.21,gx.xz/11.3,gy.xz/11.3),z2=wr>.35?tg(uRock,vec2(p.x+p.y,vW.y)/9.1,vec2(gx.x+gx.z,gx.y)/9.1,vec2(gy.x+gy.z,gy.y)/9.1):tg(uGrass,p.yx/5.3,gx.zx/5.3,gy.zx/5.3);float kk=cls*(b.y*.95+b.x*.75+b.w*.5+b.z*.3);alb*=mix(1.,(.52+z1.r*.62)*(.56+z2.r*.60)*1.62,kk);n=normalize(n+vec3((z1.g-.5)+(z2.g-.5)*.8,0.,(z1.b-.5)+(z2.b-.5)*.8)*kk*.95);cav=mix(1.,.55+.75*z1.a,kk*.7);}
    cav*=mix(1.,.62+.62*(g.a*b.x+k.a*b.y+s.a*b.z+d.a*b.w),.8);
    float nl=max(dot(n,uSun),0.);vec3 H=normalize(V+uSun);
    alb=mix(alb,vec3(.16,.17,.16)*(.8+.4*g.r),B.a*.0);
    col=alb*(uSunC*nl*lit+ambient(n)*B.g*cav)+uSunC*lit*nl*(b.z*.12*pow(max(dot(n,H),0.),50.)+(b.w*(1.-smoothstep(0.,2.5,hs)))*.25*pow(max(dot(n,H),0.),30.));
    col+=alb*lamps(vW,n,.12);col=mix(col*.6,col,smoothstep(0.,2.2,hs));
  }
  gl_FragColor=vec4(aerial(col,vW),1.);}`;
  const clip = new T.Group(), levels = [];
  { const full = gridGeo(0), ring = gridGeo(M / 2 - 2);
    for (let l = 0; l < LEVELS; l++) { const u = Object.assign({ uOff: { value: new T.Vector2() }, uStep: { value: STEP0 * 2 ** l }, uIn: { value: new T.Vector3(0, 0, -1) } }, land, U), m = new T.Mesh(l ? ring : full, new T.ShaderMaterial({ uniforms: u, vertexShader: terrVS, fragmentShader: terrFS })); m.frustumCulled = false; clip.add(m); levels.push(u); } }
  function moveClip(eye) { let px = 0, pz = 0; for (let l = 0; l < LEVELS; l++) { const u = levels[l], st = u.uStep.value, sn = st * 2, x = Math.round(eye.x / sn) * sn, z = Math.round(eye.z / sn) * sn; u.uOff.value.set(x, z); if (l) u.uIn.value.set(px, pz, M * st / 2 - .3 * st); px = x; pz = z; } }

  /* ---------- clouds: lit billboard puffs ---------- */
  const PUFFS = 15, MAXC = 100, cg = new T.InstancedBufferGeometry(), cPos = new Float32Array(MAXC * PUFFS * 3), cDat = new Float32Array(MAXC * PUFFS * 4);
  cg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); cg.setIndex([0, 1, 2, 0, 2, 3]);
  const aPos = new T.InstancedBufferAttribute(cPos, 3), aDat = new T.InstancedBufferAttribute(cDat, 4); cg.setAttribute('iP', aPos); cg.setAttribute('iD', aDat); cg.instanceCount = 0;
  const cloudU = Object.assign({ uPuff: { value: tex1(0, 128, 128, 0) }, uTint: { value: new T.Vector3(1, 1, 1) }, uCov: { value: 1 } }, U);
  const clouds = new T.Mesh(cg, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: cloudU,
    vertexShader: `attribute vec3 iP;attribute vec4 iD;varying vec2 vU;varying vec3 vW,vR,vUp;varying vec2 vS;
void main(){float a=iD.y*6.28;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 q=r*position.xy;vU=position.xy*.5+.5;
  vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vW=iP+(vR*q.x+vUp*q.y*.72)*iD.x;vec3 R=vR*cos(a)+vUp*sin(a);vUp=-vR*sin(a)+vUp*cos(a);vR=R;vS=iD.zw;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: AIR + `varying vec2 vU,vS;varying vec3 vW,vR,vUp;uniform sampler2D uPuff;uniform vec3 uTint;uniform float uCov;
void main(){vec4 t=texture2D(uPuff,vU);vec3 V=vW-uEye;float d=length(V);V/=d;float a=t.a*smoothstep(50.,300.,d)*uCov*(1.-smoothstep(26000.,36000.,d));if(a<.004)discard;
  vec3 n=normalize((vR*(t.g-.5)+vUp*(t.b-.5))*1.7+vR*(vU.x-.5)+vUp*(vU.y-.5)-V*.55);
  float nl=dot(n,uSun)*.5+.5,mu=max(dot(V,uSun),0.);
  vec3 c=uSunC*(.10+.42*nl*nl)*vS.x+uAmb*(.55+.5*vS.x)+uGnd*.3+uSunC*pow(mu,10.)*(1.-t.a*.75)*.9+lamps(vW,n,.6);
  gl_FragColor=vec4(aerial(c*uTint,vW),a);}` })); clouds.frustumCulled = false; clouds.renderOrder = 5;
  let puffs = [], sortT = 0, csun = null, cmap = null;
  function seedClouds(m) {
    puffs = []; const heads = []; let s = m.seed * 977 + 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = Math.min(MAXC, phone ? Math.round(m.clouds * .6) : m.clouds);
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 21000, x = Math.cos(a) * d, z = Math.sin(a) * d, y = m.cloudY[0] + r() * (m.cloudY[1] - m.cloudY[0]), sz = 170 + r() * 300, st = r() * 3.14, big = (m.cloudBig || 1.75) * (.75 + .6 * r()), floor = y - sz * .25, clear = !(m.storm && d > 8300); // the storm's ring stands alone
      for (let j = 0; j < PUFFS; j++) { const q = (r() + r() - 1) * 1.9, w = (r() + r() - 1) * .8, h = Math.pow(r(), 1.6) * (1 - Math.abs(q) * .42) * .85; if (clear) { const g = sz * big, rad = g * (.42 + .4 * r()) * (1 - h * .3); heads.push([x + (Math.cos(st) * q - Math.sin(st) * w) * g, floor + h * sz * 1.7, z + (Math.sin(st) * q + Math.cos(st) * w) * g, rad, floor]); } puffs.push([x + (Math.cos(st) * q - Math.sin(st) * w) * sz, y + h * sz, z + (Math.sin(st) * q + Math.cos(st) * w) * sz, sz * (.45 + .5 * r()) * (1 - h * .3), r(), .55 + .55 * h, r(), 0]); } }
    // the eyewall: a ring of towering cloud just past the edge of the patrol area, open to the sky in the middle
    if (m.storm) for (let i = 0; i < 150; i++) { const a = i / 150 * 6.2832 + r() * .05, d = 11300 + r() * 3600, g = 850 + r() * 900; heads.push([Math.cos(a) * d, 1500 + r() * r() * 2300, Math.sin(a) * d, g, 520 + r() * 160]); }
    { const { shadow, y } = SL.clouds.build(m, heads), t = dataTex(csun = shadow, 256, 256, { clamp: true, flat: true }); if (U.uCS.value) U.uCS.value.dispose(); U.uCS.value = t; U.uCY.value = y; }
    cg.instanceCount = puffs.length; sortT = 0; cloudU.uTint.value.set(...(m.cloudTint || [1, 1, 1])); cloudU.uCov.value = m.cloudA || .92;
  }
  function sortClouds(eye, dt) { if ((sortT -= dt) > 0) return; sortT = .35; for (const p of puffs) p[7] = (p[0] - eye.x) ** 2 + (p[1] - eye.y) ** 2 + (p[2] - eye.z) ** 2; puffs.sort((a, b) => b[7] - a[7]); puffs.forEach((p, i) => { cPos.set([p[0], p[1], p[2]], i * 3); cDat.set([p[3], p[4], p[5], p[6]], i * 4); }); aPos.needsUpdate = aDat.needsUpdate = true; }

  /* ---------- worker ---------- */
  // two lanes: what the player asked for, and quiet preparation of the other sorties
  let jobN = 0; const lanes = [], waiting = new Map();
  const done = e => { const j = waiting.get(e.data.id); if (!j) return; if (e.data.r) { waiting.delete(e.data.id); j.ok(e.data.r); } else if (j.p) j.p(e.data.p); };
  function lane(n) {
    if (lanes[n]) return lanes[n]; let w = null;
    try { w = new Worker(URL.createObjectURL(new Blob(['(' + carveMain.toString() + ')(self)'], { type: 'text/javascript' }))); w.onmessage = done; }
    catch (e) { const s = { postMessage: d => setTimeout(() => done({ data: d }), 0) }; carveMain(s); w = { postMessage: d => setTimeout(() => s.onmessage({ data: d }), 30) }; } // no workers here: do it on the page
    return lanes[n] = w;
  }
  const run = (job, P, p, n) => new Promise(ok => { const id = ++jobN; waiting.set(id, { ok, p }); lane(n || 0).postMessage({ id, job, P }); });
  const dataTex = (d, w, h, o) => { const t = new T.DataTexture(d, w, h, T.RGBAFormat, o && o.type || T.UnsignedByteType); t.wrapS = t.wrapT = o && o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = o && o.flat ? T.LinearFilter : T.LinearMipmapLinearFilter; t.generateMipmaps = !(o && o.flat); t.anisotropy = o && o.flat ? 1 : 2; t.needsUpdate = true; return t; };

  /* ---------- world state ---------- */
  const cache = new Map(); let c_order = [], tilesReady = null, scene, renderer, pmrem, sunLight, cur = null, token = 0, h = null, rising = false;
  // the canyon is carved beside the land, in a worker of its own
  const shape = async (m, c, P, n) => { const note = p => c.note && c.note(p); if (!m.canyon) return run('land', P, note, n); const [L, r] = await Promise.all([run('land', P, null, n), SL.canyon.bake(m.sunDir, m.seed, note)]); L.rock = r; return L; };
  const W = SL.world = {
    dome, landU: land, puff: cloudU.uPuff, noise: land.uSnowT, exposure: 1, ready: false, city: null, base: { sun: new T.Vector3(), amb: new T.Vector3() },
    init(sc, rd) { scene = sc; renderer = rd; sunLight = new T.DirectionalLight(0xffffff, 1); sunLight.castShadow = true; sunLight.shadow.mapSize.set(1024, 1024); const c = sunLight.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 1; c.far = 80; sunLight.shadow.bias = -.003; sunLight.shadow.normalBias = .32; W.sun = sunLight; scene.add(dome, clip, clouds, sunLight, sunLight.target); for (const o of [dome, clouds, ...clip.children]) o.layers.enable(2); SL.clouds.init(scene, clouds); if (SL.flora) SL.flora.init(scene, land); if (SL.nature) SL.nature.init(scene, land); SL.canyon.init(scene, land); },
    params: m => ({ seed: m.seed, land: m.land, relief: m.relief, clear: m.clear, cityAt: m.cityAt, drops: m.drops || (phone ? 130000 : 220000), canyon: m.canyon ? { SHAPE: SL.STRATA.SHAPE, TOP: SL.STRATA.TOP } : null, biome: m.biome || null, sink: m.sink || 0, lanes: SL.LANES.SRC, sun: m.sunDir, E: m.E, dust: m.dust, snow: m.snow }),
    async load(m, note) {
      const mine = ++token; let c = cache.get(m); if (!c) cache.set(m, c = {}); W.ready = false; const P = W.params(m);
      if (!c.sky) c.sky = run('sky', P); const s = await c.sky;
      if (!pmrem) { if (W.warm) await W.warm(r => new T.PMREMGenerator(r).fromScene(envScene, 0, .1, 200)); pmrem = pmrem || new T.PMREMGenerator(renderer); } if (mine !== token) return false; applySky(m, s); if (W.prime && !W.begun) { W.begun = true; W.prime(); }
      if (!tilesReady) tilesReady = run('tiles').then(t => { for (const [k, u] of [['grass', 'uGrass'], ['rock', 'uRock'], ['snow', 'uSnowT'], ['sand', 'uSand'], ['wave', 'uWave']]) land[u].value = dataTex(t[k], 512, 512); cloudU.uPuff.value = dataTex(t.cloud, 512, 512, { clamp: true }); SL.clouds.noise(t.vol); });
      if (cur !== m) { h = null; cmap = null; W.city = null; SL.canyon.show(null); land.uRise.value = 0; U.uCB.value.w = 0; if (SL.city) SL.city.clear(); } c.note = note;
      if (!c.land) c.land = shape(m, c, P, 0); await tilesReady; const L = await c.land; c.note = null; if (mine !== token) return false; applyLand(m, L); W.primed = false; if (W.prime) await W.prime(); if (mine !== token) return false; W.primed = true; return true;
    },
    prefetch(list) { (async () => { for (const m of list) { let c = cache.get(m); if (!c) cache.set(m, c = {}); if (!c.sky) c.sky = run('sky', W.params(m), null, 1); await c.sky; if (!c.land) c.land = shape(m, c, W.params(m), 1); await c.land; } })(); },
    // terrain only, sampled exactly as the vertex shader does
    land(x, z) { if (!h) return -70; if (SL.canyon.on) { const g = SL.canyon.ground(x, z); if (g !== null) return g; } const gx = x / CELL + N / 2, gz = z / CELL + N / 2, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, a = (j & MASK) * N, b = (j + 1 & MASK) * N, p = i & MASK, q = i + 1 & MASK; return (h[a + p] * (1 - u) + h[a + q] * u) * (1 - v) + (h[b + p] * (1 - u) + h[b + q] * u) * v; },
    height(x, z) { const g = W.land(x, z); return W.city && SL.city ? Math.max(g, SL.city.top(x, z)) : g; },
    // how much sun reaches a point: used to light the aircraft and to open the camera's iris
    // what covers the ground: 2 river, 3 forest
    cover(x, z, k) { if (!cmap) return 0; const i = Math.floor(x / CELL + N / 2) & MASK, j = Math.floor(z / CELL + N / 2) & MASK; return cmap[(j * N + i) * 4 + k] / 255; },
    sunAt(p) { let v = 1; if (SL.canyon.inside(p.x, p.z)) v = SL.canyon.sun(p); else if (cmap) { const i = Math.floor(p.x / CELL + N / 2) & MASK, j = Math.floor(p.z / CELL + N / 2) & MASK, d = p.y - cmap[(j * N + i) * 4 + 1] / 255 * 1600; v = clamp((d + 16) / 38, 0, 1); } if (csun) { const k = Math.max(U.uCY.value - p.y, 0) / Math.max(U.uSun.value.y, .06), i = Math.floor(((p.x + U.uSun.value.x * k) / 44000 + .5) * 256), j = Math.floor(((p.z + U.uSun.value.z * k) / 44000 + .5) * 256); if (i >= 0 && j >= 0 && i < 256 && j < 256) v *= 1 - .78 * csun[(j * 256 + i) * 4] / 255; } if (W.city && SL.city) v *= SL.city.sun(p); return v * (1 - .7 * SL.clouds.at(p)); },
    update(dt, eye, focus, cam) {
      U.uTime.value += dt; land.uQ.value = SL.quality; U.uEye.value.copy(eye); dome.position.copy(eye); moveClip(eye); SL.canyon.update(eye, cam); sortClouds(eye, dt); if (rising) { const r = land.uRise; r.value = Math.min(1, r.value + dt * .7); if (r.value >= 1) rising = false; }
      sunLight.intensity += (W.sunAt(focus) * (W.indoors || 1) - sunLight.intensity) * Math.min(1, dt * (W.indoors < 1 ? 99 : 7)); if (SL.flora) SL.flora.update(eye, W.ready, cam); if (SL.nature) SL.nature.update(eye, dt, W.ready, cam); sunLight.target.position.copy(focus); sunLight.position.copy(focus).addScaledVector(U.uSun.value, 40);
    },
    isReady: m => W.ready && W.primed && cur === m,
    flash(f) { U.uAmb.value.copy(W.base.amb).multiplyScalar(1 + f * 5); U.uSunC.value.copy(W.base.sun); }
  };
  function applySky(m, s) {
    const t = U.uSky.value = dataTex(s.lut, s.W, s.H, { type: T.HalfFloatType, clamp: true, flat: true }); if (W.lut) W.lut.dispose(); W.lut = t;
    U.uSun.value.set(...m.sunDir).normalize(); U.uSunC.value.fromArray(s.sun); U.uAmb.value.fromArray(s.amb).multiplyScalar(1.45); U.uGnd.value.fromArray(s.gnd); U.uHaze.value = m.haze; U.uNight.value = m.night || 0; W.base.sun.fromArray(s.sun); W.base.amb.copy(U.uAmb.value);
    const Y = a => a[0] * .21 + a[1] * .72 + a[2] * .07; W.exposure = (m.exp || 1) * .36 / (Y(s.amb) * .75 + Y(s.sun) * clamp(U.uSun.value.y, .22, .33) * .8);
    sunLight.color.setRGB(...s.sun); sunLight.intensity = 1; dome.material.uniforms.uHalo.value = m.halo; dome.material.uniforms.uStars.value = m.stars || 0;
    // 5. image-based lighting: the solved sky is prefiltered into roughness levels and lights every aircraft
    const old = W.env; W.env = pmrem.fromScene(envScene, 0, .1, 200); scene.environment = W.env.texture; if (old) old.dispose();
    const c = m.colors || {}; for (const k of ['cG1', 'cG2', 'cR1', 'cR2', 'cS', 'cD', 'cDeep', 'cShal']) if (c[k]) land[k].value.copy(linV(c[k])); land.uKind.value.set(m.biome === 'fire' ? 1 : 0, m.cloudSea ? 1 : 0, m.biome === 'dunes' ? 1 : 0, m.biome === 'towers' ? 1 : 0); land.uIn_.value = 2.6 / W.exposure; land.uSnowL.value = m.snow; land.uSea.value = m.waves; if (SL.nature) SL.nature.dress(m); seedClouds(m); cur = cur === m ? m : null;
  }
  function applyLand(m, L) {
    if (cur !== m) { for (const k of ['uH', 'uA', 'uB']) if (land[k].value) land[k].value.dispose(); const t = new T.DataTexture(L.h, N, N, T.RedFormat, T.FloatType); t.needsUpdate = true; land.uH.value = t; land.uA.value = dataTex(L.A, N, N); land.uB.value = dataTex(L.B, N, N); U.uC.value.dispose(); U.uC.value = dataTex(L.C, N, N); land.uRise.value = 0; rising = true; if (SL.city && L.city) SL.city.build(scene, m, L.city); if (L.rock) { land.uRise.value = 1; rising = false; } SL.canyon.show(L.rock || null); }
    const keep = phone ? 1 : 4; c_order = [m, ...c_order.filter(x => x !== m)]; for (const x of c_order.splice(keep)) { const c = cache.get(x); if (c) c.land = null; } // twelve maps would not fit in memory
    cur = m; h = L.h; cmap = L.C; if (SL.flora) SL.flora.dress(); if (SL.nature) SL.nature.dress(m); W.city = L.city; W.top = L.top; W.ready = true;
  }

})();
