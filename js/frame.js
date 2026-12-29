// Everything between the 3D scene and the screen: live reflections, volumetric light, bloom, lens and film.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, U = SL.U, W = SL.world, phone = matchMedia('(pointer:coarse)').matches, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const HF = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };

  /* ---------- 5. live reflections ---------- */
  // A small cube of the real surroundings is photographed from the jet, one face at a time. Paint, canopy and city glass sample it,
  // so they reflect these mountains, this sea and those towers, not only the sky.
  const SIZE = phone ? 64 : 128, cube = new T.WebGLCubeRenderTarget(SIZE, { type: T.HalfFloatType, format: T.RGBAFormat, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }), blank = new T.WebGLCubeRenderTarget(1, {}), eyes = [];
  for (const [d, u] of [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]]) { const c = new T.PerspectiveCamera(90, 1, 6, 60000); c.up.set(...u); c.lookAt(new T.Vector3(...d)); c.layers.set(2); eyes.push(c); }
  let face = 0, tick = 0, rounds = 0; U.uLive.value = blank.texture;
  function photograph(renderer, scene, from, now) {
    if (!now && (SL.quality < 1 || ++tick % (SL.quality > 1 ? 2 : 4))) { if (SL.quality < 1) U.uLiveOn.value = 0; return; }
    const c = eyes[face]; c.position.copy(from); c.updateMatrixWorld(); U.uLive.value = blank.texture; const on = U.uLiveOn.value; U.uLiveOn.value = 0; const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; cube.texture.generateMipmaps = face === 5; W.dome.material.uniforms.uDisc.value = 0;
    renderer.setRenderTarget(cube, face); renderer.render(scene, c); renderer.shadowMap.autoUpdate = sh; W.dome.material.uniforms.uDisc.value = 1; U.uLive.value = cube.texture; face = (face + 1) % 6; if (!face) rounds++; U.uLiveOn.value = rounds ? 1 : on;
  }

  /* ---------- passes ---------- */
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', pass = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false });

  /* ---------- 6. volumetric light ---------- */
  // Each ray is walked through the haze. At every step the shader asks whether a ridge, a cloud or a tower stands between that
  // point and the sun, so beams and shadows hang in the air in three dimensions and stay put as you fly through them.
  const vol = pass(Object.assign({ uInv: { value: new T.Matrix4() }, uFog: { value: 1 }, uMist: { value: .5 }, uMul: { value: 1 } }, U), SL.AIR + `uniform mat4 uInv;uniform float uFog,uMist,uMul;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uEye);float mu=dot(d,uSun),g=.74,ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5))+.018;
  const int N=${phone ? 12 : 19};float j=fract(ign(gl_FragCoord.xy)+fract(uTime*37.)*.618),far=inNar(uEye)?5200.:15000.,last=0.,tr=1.;vec3 L=vec3(0.);
  for(int i=0;i<N;i++){float e=(float(i)+j)/float(N),t=30.+far*e*e;vec3 p=uEye+d*t;if(p.y<0.||p.y>4200.)break;vec4 c=texture2D(uC,p.xz/30720.+.5+.5/1024.);float gh=c.r*1600.;vec2 nh;bool nr=narAt(p,nh);if(nr)gh=nh.x;if(p.y<gh-5.)break;
    float town=0.;if(uCB.w>.5){vec2 q=(p.xz-uCB.xy)/uCB.z;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){vec2 k=texture2D(uCT,q).rg*400.;if(p.y<k.r-2.)break;town=1.;}}
    float up=max(p.y-gh,0.),low=exp(-up/70.)*(1.-smoothstep(260.,620.,gh))*uMist,rho=(exp(-p.y/520.)+low*3.2+town*1.6*exp(-p.y/160.))*uFog*3.7e-5,dt=t-last;last=t;
    float a=exp(-rho*dt);vec3 S=uSunC*2.1*ph*(nr?narSun(p,nh.y):ridgeSun(p))*cloudSun(p)*townSun(p)+uAmb*(.30+.25*low);L+=tr*(1.-a)*S;tr*=a;if(tr<.03)break;}
  gl_FragColor=vec4(L*uMul,tr);}`);
  const soft = pass({ tC: { value: null }, uP: { value: new T.Vector2() } }, `uniform sampler2D tC;uniform vec2 uP;void main(){vec4 s=vec4(0.);for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++)s+=texture2D(tC,vUv+(vec2(x,y)+.5)*uP);gl_FragColor=s/16.;}`);
  // a gentle screen-space pass still handles fine edges: propellers of light round the jet and cloud rims
  const rays = pass({ tC: { value: null }, uS: { value: new T.Vector2() }, uK: { value: 0 }, uAsp: { value: 1 }, uCol: { value: new T.Vector3() } }, `uniform sampler2D tC;uniform vec2 uS;uniform float uK,uAsp;uniform vec3 uCol;
void main(){if(uK<=0.){gl_FragColor=vec4(0.);return;}const int N=${phone ? 14 : 20};vec2 st=(uS-vUv)*.94/float(N),p=vUv+st*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);float a=0.,w=1.,t=0.;
  for(int i=0;i<N;i++){vec2 q=clamp(p,.002,.998);float open=max(1.-texture2D(tC,q).a,0.);vec2 d=(p-uS)*vec2(uAsp,1.);a+=open*(exp(-dot(d,d)*7.)+.22*exp(-dot(d,d)*1.2))*w;t+=w;w*=.965;p+=st;}
  a/=t;gl_FragColor=vec4(uCol*a*(.2+1.6*a)*uK,1.);}`);
  const bright = pass({ tC: { value: null }, uE: { value: 1 }, uP: { value: new T.Vector2() } }, `uniform sampler2D tC;uniform float uE;uniform vec2 uP;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=min(texture2D(tC,vUv+o*uP).rgb*uE,vec3(14.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*max(l-1.,0.)/max(l,1e-3),1.);}`);
  const blur = pass({ tC: { value: null }, uD: { value: new T.Vector2() } }, `uniform sampler2D tC;uniform vec2 uD;void main(){vec3 c=texture2D(tC,vUv).rgb*.19;float w[5];w[0]=.17;w[1]=.12;w[2]=.07;w[3]=.03;w[4]=.015;for(int i=0;i<5;i++){vec2 o=uD*(float(i)*1.6+1.);c+=(texture2D(tC,vUv+o).rgb+texture2D(tC,vUv-o).rgb)*w[i];}gl_FragColor=vec4(c,1.);}`);

  /* ---------- contact shading ---------- */
  // Where two surfaces meet, less of the sky can reach them. The depth of the finished picture tells how much is in the way.
  const occ = pass({ tD: { value: null }, uInvP: { value: new T.Matrix4() }, uF: { value: new T.Vector2() }, uPx: { value: new T.Vector2() } }, `uniform sampler2D tD;uniform mat4 uInvP;uniform vec2 uF,uPx;
vec3 at(vec2 u){vec4 p=uInvP*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.);return p.xyz/p.w;}
void main(){vec2 u0=(floor(vUv/uPx)+.5)*uPx;if(texture2D(tD,u0).r>.999995){gl_FragColor=vec4(1.,9e4,0.,1.);return;}vec3 p=at(u0);float z=-p.z;if(z>1500.){gl_FragColor=vec4(1.,z,0.,1.);return;}
  vec3 a=at(u0+vec2(uPx.x,0.))-p,b=p-at(u0-vec2(uPx.x,0.)),c=at(u0+vec2(0.,uPx.y))-p,d=p-at(u0-vec2(0.,uPx.y)),n=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(d,d)?c:d));
  float R=clamp(z*.026,1.2,11.),g=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),s=0.;vec2 r=R*.5*uF/z;
  for(int i=0;i<7;i++){float k=(float(i)+g)/7.,t=float(i)*2.39996+g*6.2832;vec3 v=(at(u0+vec2(cos(t),sin(t))*k*r)-p)/R;float vv=dot(v,v),f=max(1.-vv,0.);s+=f*f*max(dot(v,n)-.05,0.)/(.05+vv);}
  gl_FragColor=vec4(mix(exp(-s*.43),1.,smoothstep(700.,1500.,z)),z,0.,1.);}`);
  const occSoft = pass({ tC: { value: null }, uPx: { value: new T.Vector2() } }, `uniform sampler2D tC;uniform vec2 uPx;void main(){vec2 c=texture2D(tC,vUv).rg;float s=0.,w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=texture2D(tC,vUv+vec2(x,y)*1.25*uPx).rg;float k=exp(-abs(q.g-c.g)/(c.g*.02+.05))+1e-4;s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`);

  /* ---------- lens and film ---------- */
  const lens = { tC: { value: null }, tV: { value: null }, tR: { value: null }, tB: { value: null }, tS: { value: null }, uE: { value: 1 }, uGrade: { value: new T.Vector3(1, 1, 1) }, uAsp: { value: 1.6 }, uTime: U.uTime, uHeat: { value: new T.Vector4() }, uHeatR: { value: new T.Vector3() }, uRing: { value: new T.Vector4(0, 0, 0, 0) }, uRush: { value: 0 }, uBar: { value: 0 }, uSunP: { value: new T.Vector3() }, uSunC: U.uSunC, uGrain: { value: 1 }, uGlow: { value: 1 }, uFogK: { value: 1 }, uVeil: { value: SL.clouds.veil }, tO: { value: null }, uOcc: { value: 0 }, uWet: { value: 0 } };
  const comp = pass(lens, `uniform sampler2D tC,tV,tR,tB,tS,tO;uniform float uOcc,uWet;uniform float uE,uAsp,uTime,uRush,uBar,uGrain,uGlow,uFogK;uniform vec3 uGrade,uHeatR,uSunP,uSunC;uniform vec4 uHeat,uRing,uVeil;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}float hs(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
// jets write alpha above 1 when they are close, which keeps the haze behind them instead of over them
vec3 look(vec2 u){vec4 c=texture2D(tC,u),v=texture2D(tV,u);float k=1.-clamp(c.a-1.,0.,1.);if(uOcc>0.)c.rgb*=mix(1.,mix(texture2D(tO,u).r,1.,.45*smoothstep(1.2,4.,dot(c.rgb,vec3(.3,.6,.1))*uE)),uOcc);return c.rgb*mix(1.,v.a,k)+v.rgb*k;}
// how much a spot may smear: the haze in front of it tells how far off it is, and close jets are left out
float nearby(vec2 u){float a=texture2D(tC,u).a,d=-log(max(texture2D(tV,u).a,1e-3))/uFogK;return (1.-smoothstep(70.,330.,d))*clamp(a,0.,1.)*(1.-smoothstep(.02,.25,a-1.));}
void main(){vec2 u=vUv,v=u-.5;
  if(uHeatR.z>0.){vec2 a=(u-uHeat.xy)*vec2(uAsp,1.),b=(uHeat.zw-uHeat.xy)*vec2(uAsp,1.);float t=clamp(dot(a,b)/max(dot(b,b),1e-6),0.,1.),r=mix(uHeatR.x,uHeatR.y,t),d=length(a-b*t),m=(1.-smoothstep(r*.35,r,d))*smoothstep(0.,.12,t)*(1.-t*.7)*uHeatR.z;
    if(m>.001){vec2 q=u*vec2(uAsp,1.)/max(r,.004);u+=(vec2(ns(q*4.5+vec2(0.,uTime*13.)),ns(q*4.5+vec2(7.,uTime*15.)))-.5)*m*r*.16;}}          // hot exhaust bends the light behind it
  if(uRing.w>0.){vec2 a=(u-uRing.xy)*vec2(uAsp,1.);float d=length(a),m=exp(-pow((d-uRing.z)/.03,2.))*uRing.w;u-=a/max(d,1e-3)*m*.03/vec2(uAsp,1.);} // the shock front at Mach 1
  if(uWet>.01){vec2 q=u*vec2(uAsp,1.)*7.;for(int i=0;i<2;i++){vec2 j=floor(q),f=fract(q)-.5;float a=hs(j+3.),life=fract(uTime*(.22+.3*a)+a*9.),b=hs(j+floor(uTime*(.22+.3*a)+a*9.)*7.);vec2 o=vec2(b-.5,hs(j+b*50.)-.5)*.55;o.y-=life*life*.22;vec2 e=(f-o)*vec2(1.,.82);float r=(.05+.15*b)*(1.-life*.6)*step(.62,b),m=smoothstep(r,r*.45,length(e));u-=e*m*.075*uWet*(1.-life);q=q*2.3+5.;}} // drops on the glass bend what is behind them
  float rr=dot(v,v);vec3 c=look(u);
  float edge=smoothstep(.045,.36,rr)*uRush;if(edge>.01){edge*=nearby(u);if(edge>.01){vec3 s=c;float n=1.;for(int i=1;i<7;i++){vec2 q=u-v*float(i)*.013*edge;float w=nearby(q);s+=look(q)*w;n+=w;}c=s/n;}}                 // speed smears the edge of the view
  if(rr>.09){float k=(rr-.09)*.0008;c.r=mix(c.r,look(u+v*k*2.).r,.8);c.b=mix(c.b,look(u-v*k*2.).b,.8);}
  c=mix(c,uVeil.rgb,uVeil.a);c+=texture2D(tR,u).rgb;c*=uE; // inside a cloud even the near air is white
  vec3 bl=texture2D(tB,u).rgb;c+=(bl*.24+texture2D(tS,u).rgb*vec3(.55,.75,1.15)*.10)*uGlow;
  if(uSunP.z>0.){float vis=0.;for(int i=0;i<5;i++)vis+=max(1.-texture2D(tC,uSunP.xy+vec2(float(i)-2.,mod(float(i),2.)-.5)*.004).a,0.);vis*=.2*uSunP.z;if(vis>.01){vec2 s=uSunP.xy-.5;vec3 f=vec3(0.),sc=uSunC/max(max(uSunC.r,uSunC.g),uSunC.b);
    for(int i=0;i<4;i++){float k=i==0?-.35:i==1?-.8:i==2?.45:-1.35,z=i==0?.055:i==1?.10:i==2?.03:.17;float d=length((v-s*k)*vec2(uAsp,1.));f+=(1.-smoothstep(z*.82,z,d))*(.35+.65*smoothstep(z*.3,z,d))*(i==0?vec3(.35,.8,.6):i==1?vec3(.7,.45,.9):i==2?vec3(1.,.7,.3):vec3(.3,.5,1.));}
    c+=f*sc*vis*.022;c+=sc*vis*.16*exp(-abs(v.y-s.y)*150.)*exp(-abs(v.x-s.x)*2.6);}}
  c*=uGrade*(1.-rr*.62);float l=dot(c,vec3(.21,.72,.07));c=mix(vec3(l),c,1.08);c*=mix(vec3(.915,1.,1.10),vec3(1.06,1.,.925),smoothstep(.05,.9,l));c=pow(aces(c*1.04),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);
  c+=(hs(gl_FragCoord.xy+fract(uTime)*61.)-.5)*(.004+.026*uGrain*(1.-smoothstep(.0,.9,l)));
  float bar=uBar*max(0.,.5-.5*uAsp/2.39);c*=step(bar,vUv.y)*step(vUv.y,1.-bar);gl_FragColor=vec4(c,1.);}`);

  // the last step: find edges by their brightness and blend along them
  const edges = pass({ tC: { value: null }, uPx: { value: new T.Vector2() }, uSharp: { value: .5 } }, `uniform sampler2D tC;uniform vec2 uPx;uniform float uSharp;float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=texture2D(tC,vUv).rgb,A=texture2D(tC,vUv+vec2(-.5,-.5)*uPx).rgb,B=texture2D(tC,vUv+vec2(.5,-.5)*uPx).rgb,C=texture2D(tC,vUv+vec2(-.5,.5)*uPx).rgb,D=texture2D(tC,vUv+vec2(.5,.5)*uPx).rgb;float M=lu(m),a=lu(A),b=lu(B),c=lu(C),d=lu(D),lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));
  if(hi-lo<max(.028,hi*.10)){gl_FragColor=vec4(m+(m-(A+B+C+D)*.25)*uSharp*2.2,1.);return;}vec2 g=vec2((c+d)-(a+b),(a+c)-(b+d));g*=min(7.,1./(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03,.008)));g=clamp(g,-7.,7.)*uPx;
  vec3 p=.5*(texture2D(tC,vUv-g/6.).rgb+texture2D(tC,vUv+g/6.).rgb),q=p*.5+.25*(texture2D(tC,vUv-g*.5).rgb+texture2D(tC,vUv+g*.5).rgb);float L=lu(q);vec3 r=L<lo||L>hi?p:q;gl_FragColor=vec4(r+(r-(A+B+C+D)*.25)*uSharp,1.);}`);
  const none = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); none.needsUpdate = true;
  let rt = null, fin = null, v1, v2, rr, r2, b1, b2, st, o1, o2, fw = 1, fh = 1, expo = 1; const sv = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), dir = new T.Vector3(), up = new T.Vector3();
  const draw = (r, m, to) => { quad.material = m; r.setRenderTarget(to); r.render(qs, qc); };
  const F = SL.frame = {
    heat: null, shade: true, rush: 0, bar: 0, ring: null, grain: 1, bright: 1, glow: 1, flare: 1,
    resize(w, h) { fw = Math.max(2, Math.round(w)); fh = Math.max(2, Math.round(h)); for (const t of [rt, fin, v1, v2, rr, r2, b1, b2, st, o1, o2]) if (t) t.dispose(); const sm = F.samples || (SL.quality > 0 ? 2 : 1); rt = sm > 1 ? new T.WebGLMultisampleRenderTarget(fw, fh, { ...HF, depthBuffer: true }) : new T.WebGLRenderTarget(fw, fh, { ...HF, depthBuffer: true }); if (sm > 1) rt.samples = sm; fin = new T.WebGLRenderTarget(fw, fh, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); rt.depthTexture = new T.DepthTexture(fw, fh, T.UnsignedIntType); /* asks for a 24-bit depth buffer: far clouds and ridges must sort */ const q = d => new T.WebGLRenderTarget(Math.ceil(fw / d), Math.ceil(fh / d), HF); v1 = q(4); v2 = q(4); rr = q(5); r2 = q(5); b1 = q(4); b2 = q(4); st = q(8); const near = { ...HF, minFilter: T.NearestFilter, magFilter: T.NearestFilter }; o1 = new T.WebGLRenderTarget(Math.ceil(fw / 2), Math.ceil(fh / 2), near); o2 = q(2); },
    // for warm.js: every pass once, including the reflections, then forget it happened
    rehearse(r, scene, cam, m, jet) { photograph(r, scene, jet || cam.position, true); F.render(r, scene, cam, m, null, 0); SL.clouds.rehearse(r); face = tick = rounds = 0; U.uLiveOn.value = 0; U.uLive.value = blank.texture; },
    render(renderer, scene, cam, m, jet, dt) {
      if (jet) photograph(renderer, scene, jet);
      SL.clouds.render(renderer, cam, fw, fh, dt); renderer.setRenderTarget(rt); renderer.render(scene, cam);
      cam.getWorldDirection(dir); sv.copy(U.uSun.value).multiplyScalar(1e4).add(cam.position).project(cam); const ahead = U.uSun.value.dot(dir), off = Math.max(Math.abs(sv.x), Math.abs(sv.y)), k = ahead > .05 ? clamp((2 - off) / .9, 0, 1) * clamp(ahead * 4, 0, 1) : 0, sx = sv.x * .5 + .5, sy = sv.y * .5 + .5;
      // the eye adapts: it stops down facing the sun and opens up in shadow
      const lit = W.sunAt(cam.position), want = (1 - .34 * Math.pow(Math.max(ahead, 0), 5) * lit) * (1 + .22 * (1 - lit)); expo += (want - expo) * Math.min(1, (dt || .016) * 1.6); const E = W.exposure * expo * F.bright;
      const vu = vol.uniforms; vu.uInv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); vu.uFog.value = m && m.fog || 1; vu.uMist.value = m && m.mist !== undefined ? m.mist : .5; draw(renderer, vol, v1); soft.uniforms.tC.value = v1.texture; soft.uniforms.uP.value.set(4 / fw, 4 / fh); draw(renderer, soft, v2);
      const ru = rays.uniforms; ru.tC.value = rt.texture; ru.uS.value.set(sx, sy); ru.uK.value = k; ru.uAsp.value = fw / fh; ru.uCol.value.copy(U.uSunC.value).multiplyScalar(.2); if (k > 0) { draw(renderer, rays, rr); soft.uniforms.tC.value = rr.texture; soft.uniforms.uP.value.set(5.2 / fw, 5.2 / fh); draw(renderer, soft, r2); }
      bright.uniforms.tC.value = rt.texture; bright.uniforms.uE.value = E; bright.uniforms.uP.value.set(1 / fw, 1 / fh); draw(renderer, bright, b1);
      blur.uniforms.tC.value = b1.texture; blur.uniforms.uD.value.set(26 / fw, 0); draw(renderer, blur, st); // wide horizontal smear, like an anamorphic lens
      for (let i = 0; i < 2; i++) { blur.uniforms.tC.value = b1.texture; blur.uniforms.uD.value.set((1 + i) * 4 / fw, 0); draw(renderer, blur, b2); blur.uniforms.tC.value = b2.texture; blur.uniforms.uD.value.set(0, (1 + i) * 4 / fh); draw(renderer, blur, b1); }
      const deep = SL.quality > 1 && F.shade; if (deep) { const u = occ.uniforms; u.tD.value = rt.depthTexture; u.uInvP.value.copy(cam.projectionMatrixInverse); u.uF.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); u.uPx.value.set(1 / fw, 1 / fh); draw(renderer, occ, o1); occSoft.uniforms.tC.value = o1.texture; occSoft.uniforms.uPx.value.set(1 / o1.width, 1 / o1.height); draw(renderer, occSoft, o2); }
      const L = lens; L.tO.value = o2.texture; L.uOcc.value = deep ? .9 : 0; L.uWet.value = SL.nature ? SL.nature.wet * (F.drops === false ? 0 : 1) : 0; L.tC.value = rt.texture; L.tV.value = v2.texture; L.tR.value = k > 0 ? r2.texture : none; L.tB.value = b1.texture; L.tS.value = st.texture; L.uE.value = E; L.uAsp.value = fw / fh; if (m && m.grade) L.uGrade.value.set(...m.grade); L.uFogK.value = vu.uFog.value * 3.7e-5 * (1 + 1.6 * vu.uMist.value); L.uRush.value = F.rush; L.uBar.value = F.bar; L.uGrain.value = F.grain; L.uGlow.value = F.glow; L.uSunP.value.set(sx, sy, off < 1 && ahead > 0 ? F.flare : 0);
      L.uHeatR.value.z = 0; if (F.heat && F.heat.k > .02) { const h = F.heat, da = a.copy(h.a).sub(cam.position).dot(dir), db = b.copy(h.b).sub(cam.position).dot(dir); if (da > 1.5 && db > 1.5) { up.set(0, 1, 0).applyQuaternion(cam.quaternion); const s = 1 / Math.tan(cam.fov * Math.PI / 360) / 2; a.copy(h.a).project(cam); b.copy(h.b).project(cam); L.uHeat.value.set(a.x * .5 + .5, a.y * .5 + .5, b.x * .5 + .5, b.y * .5 + .5); L.uHeatR.value.set(1.5 * s / da, 3.6 * s / db, h.k); } }
      L.uRing.value.w = 0; if (F.ring) { F.ring.t += dt || .016; const t = F.ring.t / .55; if (t >= 1) F.ring = null; else { a.copy(F.ring.p).project(cam); if (a.z < 1) L.uRing.value.set(a.x * .5 + .5, a.y * .5 + .5, .03 + t * .75, 1 - t); } }
      draw(renderer, comp, fin); edges.uniforms.tC.value = fin.texture; edges.uniforms.uPx.value.set(1 / fw, 1 / fh); draw(renderer, edges, null);
    }
  };
})();
