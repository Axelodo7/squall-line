(()=>{'use strict';
const $=id=>document.getElementById(id), T=window.THREE;
if(!T)return SQUALL_STOP('Part of the game is missing','The 3D library did not load. Check your connection, then try again.');

/* ---------- helpers ---------- */
const V=T.Vector3,Q=T.Quaternion,PI=Math.PI,UP=new V(0,1,0),AX=new V(1,0,0),AZ=new V(0,0,1);
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, rnd=(a,b)=>a+Math.random()*(b-a);
const sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
const wrap=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a;};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const store={get(k,d){try{const v=localStorage.getItem('squall-'+k);return v===null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem('squall-'+k,JSON.stringify(v));}catch(e){}}};
const DIFF={Breeze:{door:78,fast:380,help:1,wall:32,scrape:18,dmg:.5,hp:.8,aim:.035,mul:1},Gale:{door:66,fast:350,help:.8,wall:48,scrape:30,dmg:1,hp:1,aim:.022,mul:1.5},Hurricane:{door:52,fast:320,help:.5,wall:65,scrape:40,dmg:1.6,hp:1.3,aim:.013,mul:2}};
const opt=SL.loadOptions(store),binds=SL.keys;binds.load(store); // see settings.js
const best=store.get('best',{});{const old=Object.keys(best).filter(k=>k[0]==='d').sort();for(const k of old.slice(0,-40))delete best[k];}
const KT=1.94,FT=3.28;

/* ---------- renderer ---------- */
let renderer=null;for(const power of['high-performance','default'])if(!renderer)try{renderer=new T.WebGLRenderer({canvas:$('gl'),antialias:false,powerPreference:power});}catch(e){}
if(!renderer||!renderer.capabilities.isWebGL2)return SQUALL_STOP('3D graphics are off','This browser is not drawing 3D at the moment, and the game needs it. Close the browser or app completely, open it again and come back. If that does not help, turn on hardware acceleration in its settings, or open this page in another browser.');
// the graphics card can drop a page mid-flight; say so, and start lighter next time
let gone=false;$('gl').addEventListener('webglcontextlost',()=>{if(gone)return;gone=true;store.set('lost',true);sfx.hush();sfx.hold(true);SQUALL_STOP('The graphics stopped','Your graphics card dropped the game. Try again to reload it'+(opt.gfx==='Auto'?', and it will start on lighter graphics.':'. If it keeps happening, choose Low under Settings, Graphics.'));});
const frail=store.get('lost',false)&&opt.gfx==='Auto';if(store.get('lost',false))store.set('lost',false);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,3,90000),phone=matchMedia('(pointer:coarse)').matches;
const hud=$('hud'),g2=hud.getContext('2d');
let W=1,H=1,DPR=1,qual=1;SL.quality=phone?0:2;
function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(devicePixelRatio||1,2);const r=Math.min(DPR,phone?1.5:1.15)*qual*opt.res;renderer.setPixelRatio(r);renderer.setSize(W,H,false);SL.frame.resize(W*r,H*r);cam.aspect=W/H;cam.updateProjectionMatrix();hud.width=W*DPR;hud.height=H*DPR;}
// Auto starts high and steps down only if frames run late; the other levels stay where they are put
const LEVELS={Low:[0,.75],Medium:[1,.9],High:[2,1]};
const RUNGS=phone?[[0,1,0,1],[0,.86,0,1],[0,.74,0,0],[0,.62,0,0],[0,.52,0,0]]:[[2,1,1,1],[2,.92,0,1],[1,.92,0,1],[1,.80,0,1],[0,.80,0,1],[0,.68,0,0],[0,.56,0,0]];let rung=0,ceil_=0,calmT=0; // detail, sharpness, contact shading, deep clouds
function climb(n){rung=clamp(n,0,RUNGS.length-1);const r=RUNGS[rung];SL.quality=r[0];qual=r[1];SL.frame.shade=!!r[2];SL.clouds.use(!!r[3]&&opt.clouds&&!frail);calmT=0;resize();}
function detail(){const v=LEVELS[opt.gfx];if(!v){ceil_=0;climb(frail?RUNGS.length-3:0);return;}SL.frame.shade=true;SL.quality=v[0];qual=v[1];resize();}
function look(){const F=SL.frame,puffy=opt.clouds&&!frail;if(SL.clouds.on!==puffy)SL.clouds.use(puffy);F.bright=opt.bright;F.glow=opt.glow;F.flare=opt.flare?1:0;scene.traverse(o=>{if(o.isDirectionalLight)o.castShadow=opt.shadow;});$('fps').hidden=!opt.fps;}
addEventListener('resize',resize);detail();
SL.world.init(scene,renderer);
SL.fx.init(scene);const G=SL.models();G.razorbill=G.shrike;const Geo=SL.Geo,mat=SL.craftMaterial(),glassMat=SL.glassMaterial(),hot=new T.MeshBasicMaterial({color:0xffffff}),R=SL.rot;
let field=null; // the runway in use, if there is one: solid ground wherever its deck and banks are
const deckH=(x,z)=>field?field.h(x,z):-1e9,heightAt=(x,z)=>Math.max(SL.world.height(x,z),deckH(x,z)),landAt=(x,z)=>Math.max(SL.world.land(x,z),deckH(x,z));

const TYPES={
  petrel:{hp:100,spd:190,turn:1,r:9,jets:[[0,0,9.1,1]],tips:[[9,.35,-1.4]]},
  magpie:{name:'Magpie',hp:38,spd:158,turn:.72,r:16,pts:100,jets:[[-3.4,0,7.9,.52],[3.4,0,7.9,.52]],tips:[[8.4,-.9,5.4]]},
  heron:{name:'Heron',hp:130,spd:92,turn:.25,r:27,pts:200,jets:[[-14,.1,3,.7],[-8,.1,3,.7],[8,.1,3,.7],[14,.1,3,.7]]},
  ragwing:{name:'Ragwing',hp:430,spd:192,turn:.98,r:17,pts:1000,jets:[[0,0,9.4,1.05]],tips:[[10.5,.6,5.4]]},
  jackdaw:{name:'Jackdaw',hp:150,spd:165,turn:1.75,r:15,pts:400,jets:[[-1.1,.1,8.2,.6],[1.1,.1,8.2,.6]],tips:[[6.4,.5,5.6]]},
  shrike:{name:'Shrike',hp:300,spd:178,turn:2.4,r:15,pts:500,jets:[[-1.3,.02,8.6,.7],[1.3,.02,8.6,.7]],tips:[[8.2,-.2,6.4]]},
  barge:{name:'Barge',hp:340,spd:20,turn:.1,r:34},
  tower:{name:'Siphon',hp:80,spd:0,turn:0,r:30,pts:150},
  mine:{name:'Mine',hp:18,spd:0,r:15,pts:60,big:.9},charge:{name:'Charge',hp:60,spd:0,r:22,pts:120,big:1.8},rig:{name:'Drill rig',hp:190,spd:0,r:32,pts:250,big:2.6},flak:{name:'Flak gun',late:900,hp:48,spd:0,r:17,pts:120,big:1.3},
  loco:{name:'Engine',hp:430,spd:50,r:25,pts:800,big:2.8},wagon:{name:'Wagon',late:2600,hp:90,spd:50,r:22,pts:100,big:1.6},guncar:{name:'Gun wagon',hp:140,spd:50,r:22,pts:250,big:2},
  rookery:{name:'Rookery',hp:1e9,spd:27,r:1,pts:0},pod:{name:'Engine',hp:170,spd:27,r:24,pts:250,big:2.4},turret:{name:'Gun turret',hp:95,spd:27,r:19,pts:150,big:1.7},core:{name:'Storm core',hp:430,spd:27,r:26,pts:1500,big:3},
  lock:{name:'Lock',late:-300,hp:230,spd:0,r:34,pts:400,big:3},heart:{name:'Engine heart',hp:560,spd:0,r:66,pts:2500,big:4},jammer:{name:'Jamming kite',late:-900,hp:44,spd:0,r:19,pts:150,big:1.4},
  trainer:{name:'Fulmar',hp:1e9,spd:188,turn:1.02,r:13,pts:0,jets:[[0,0,9.1,1]],tips:[[9,.35,-1.4]]},tern:{name:'Tern',hp:1e9,spd:192,turn:.98,r:13,pts:0,jets:[[0,0,9.1,1]],tips:[[9,.35,-1.4]]},razorbill:{name:'Razorbill',hp:300,spd:186,turn:1.02,r:15,pts:450,jets:[[-1.3,.02,8.6,.7],[1.3,.02,8.6,.7]],tips:[[8.2,-.2,6.4]]},
  relay:{name:'Relay',late:-400,hp:210,spd:0,r:34,pts:600,big:3},warship:{name:'Bellwether',hp:1e9,spd:16,r:1,pts:0},
  pelican:{name:'Pelican',hp:440,spd:132,turn:.3,r:24,jets:[[-15.2,2.5,1.9,.55],[-7.6,2.1,.6,.55],[7.6,2.1,.6,.55],[15.2,2.5,1.9,.55]]},
  skua:{name:'Skua',hp:1e9,spd:190,turn:1.5,r:13,pts:0,jets:[[0,0,9.5,.84]],tips:[[6.6,.22,5]]}
};

/* ---------- particles and tracers ---------- */
const PN=1600,pt={i:0,p:new Float32Array(PN*3),c:new Float32Array(PN*4),s:new Float32Array(PN),v:new Float32Array(PN*3),l:new Float32Array(PN),m:new Float32Array(PN),s0:new Float32Array(PN),s1:new Float32Array(PN),a:new Float32Array(PN)};
const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pt.p,3));pg.setAttribute('col',new T.BufferAttribute(pt.c,4));pg.setAttribute('size',new T.BufferAttribute(pt.s,1));
const pmat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{k:{value:600}},
  vertexShader:'attribute vec4 col;attribute float size;varying vec4 c;uniform float k;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(size*k/max(-m.z,1.),420.);gl_Position=projectionMatrix*m;}',
  fragmentShader:'varying vec4 c;void main(){float r=length(gl_PointCoord-.5);if(r>.5||c.a<.01)discard;gl_FragColor=vec4(c.rgb,c.a*(1.-smoothstep(.12,.5,r)));}'});
const pts=new T.Points(pg,pmat);pts.frustumCulled=false;pts.renderOrder=6;scene.add(pts);
const tc=new T.Color();
function puff(p,vx,vy,vz,life,s0,s1,col,al,fire){const i=pt.i=(pt.i+1)%PN,u=SL.U,x=SL.world.exposure;tc.set(col).convertSRGBToLinear();if(fire)tc.multiplyScalar(4.5/x);else{tc.r*=u.uAmb.value.x+u.uSunC.value.x*.3;tc.g*=u.uAmb.value.y+u.uSunC.value.y*.3;tc.b*=u.uAmb.value.z+u.uSunC.value.z*.3;}pt.p.set([p.x,p.y,p.z],i*3);pt.v.set([vx,vy,vz],i*3);pt.l[i]=pt.m[i]=life;pt.s0[i]=s0;pt.s1[i]=s1;pt.a[i]=al;pt.c.set([tc.r,tc.g,tc.b,al],i*4);}
function stepPuffs(dt){for(let i=0;i<PN;i++){if(pt.l[i]<=0){pt.s[i]=0;continue;}pt.l[i]-=dt;const t=1-Math.max(pt.l[i],0)/pt.m[i];for(let k=0;k<3;k++)pt.p[i*3+k]+=pt.v[i*3+k]*dt;pt.s[i]=lerp(pt.s0[i],pt.s1[i],Math.sqrt(t));pt.c[i*4+3]=pt.a[i]*(1-t*t);if(pt.l[i]<=0)pt.s[i]=0;}
  pg.attributes.position.needsUpdate=pg.attributes.col.needsUpdate=pg.attributes.size.needsUpdate=true;pmat.uniforms.k.value=H*renderer.getPixelRatio()/(2*Math.tan(cam.fov*PI/360));}
const vv=new V(),ball=(o,a,b)=>{const u=rnd(-1,1),f=rnd(0,6.283),r=Math.sqrt(1-u*u),s=rnd(a,b);return o.set(Math.cos(f)*r*s,u*s,Math.sin(f)*r*s);};
let flashes=[],bits=[];
function boom(p,s,vel){reel.boom(p,s,vel);let k=phone?.55:1;
  const FX=SL.fx,add=(x)=>{if(vel)vv.addScaledVector(vel,x);return vv;};flashes.push({p:p.clone(),t:0,s});if(s>=.45&&FX.fireball(p,s,vel))k*=.7;
  for(let i=0;i<15*s*k;i++){ball(vv,6,52*s);FX.smoke(p,add(.35),{s0:1.6*s,s1:rnd(9,17)*s,life:rnd(1.3,2.6),drag:rnd(2.4,4),lum:.13,op:.8,heat:rnd(.85,1.15),cool:rnd(1.5,2.6)});}
  for(let i=0;i<8*s*k;i++){ball(vv,3,24*s);vv.y+=9;FX.smoke(p,add(.2),{s0:4*s,s1:rnd(20,34)*s,life:rnd(4,7.5),drag:1.6,lum:rnd(.10,.26),op:.5,heat:.35,cool:2.4});}
  for(let i=0;i<46*s*k;i++){ball(vv,50,230);FX.spark(p,add(.4),rnd(.35,1.3),rnd(1.2,2.6),rnd(.06,.16),rnd(.7,1.15));}
  if(s>=1)for(let i=0;i<5*s*k;i++){ball(vv,35,95);vv.y+=25;bits.push({p:p.clone(),v:add(.6).clone(),t:0,l:rnd(1.6,3.4),e:0});}
  sfx.boom(s,p);}
// Water stands up in a column and falls back as spray. Rock breaks into chunks and dust that keep the color of the place.
function splash(p,s){const FX=SL.fx,k=phone?.5:1,p0={x:p.x,z:p.z};t3.copy(p).setY(.5);SL.ripple.add(p.x,p.z,1.8+4.2*Math.sqrt(s),-(.16+.62*s));if(s>.5)for(const w of[.16,.4,.75])after(w,()=>SL.ripple.add(p0.x,p0.z,3+3.4*s,(w<.3?.42:-.3)*s));
  for(let i=0;i<(5+40*s)*k;i++){const h=Math.random();FX.smoke(t3,vv.set(rnd(-1,1)*(9-6*h)*s,(12+62*h)*Math.sqrt(s),rnd(-1,1)*(9-6*h)*s),{s0:rnd(1,1.9)*s,s1:rnd(4.5,8)*s*(1.35-.6*h),life:rnd(1.2,2.5),drag:.4,lum:rnd(1.05,1.4),op:.55,cool:-19});}
  for(let i=0;i<11*s*k;i++){const a=rnd(0,6.283),r=rnd(12,34)*s;FX.smoke(t3,vv.set(Math.cos(a)*r,rnd(3,9)*s,Math.sin(a)*r),{s0:2*s,s1:rnd(6,12)*s,life:rnd(1.2,2.4),drag:1.7,lum:.85,op:.34,cool:-3});}
  for(let i=0;i<(6+110*s)*k;i++){const a=rnd(0,6.283),r=rnd(1,24)*s;FX.drop(t3,vv.set(Math.cos(a)*r,rnd(14,64)*Math.sqrt(s),Math.sin(a)*r),rnd(1.2,3.4),rnd(.07,.17),.8);}}
const nrm=new V(),rockC=new T.Color();
function groundColor(x,y,z){const C=SL.canyon,c=mission&&mission.colors||{};if(C.inside(x,z))return rockC.set(C.colorAt(-z,y));if(heightAt(x,z)-landAt(x,z)>4)return rockC.set('#8d9294');if(mission&&y>mission.snow+40)return rockC.set('#e4ebef');return rockC.set(c.cR2||'#8f8172').lerp(tc.set(c.cR1||'#4c443f'),Math.random()*.6);}
function debris(p,n,s){const FX=SL.fx,k=phone?.45:1,floor=Math.max(0,SL.canyon.inside(p.x,p.z)?Math.min(landAt(p.x+n.x*26,p.z+n.z*26),p.y):landAt(p.x,p.z))+.2;
  for(let i=0;i<(3+52*s)*k;i++){ball(vv,4,26+34*s).addScaledVector(n,rnd(10,34));vv.y+=rnd(2,20);const c=groundColor(p.x,p.y+rnd(-9,9),p.z).convertSRGBToLinear().multiplyScalar(rnd(.55,1.1));FX.chunk(p,vv,rnd(.10,.34)+Math.pow(Math.random(),5)*1.3*s,c,rnd(1.6,4.2),floor);}
  for(let i=0;i<(1.5+15*s)*k;i++){ball(vv,2,8+20*s).addScaledVector(n,rnd(6,24));FX.smoke(p,vv,{s0:.8+2*s,s1:rnd(4,9)+14*s,life:rnd(1.6,3)+2.6*s,drag:2.4,lum:2+rnd(.6,.95),op:.5});}}
// something struck the world at p, travelling along v: water splashes, ground and walls break
const solid=p=>p.y<Math.max(0,heightAt(p.x,p.z))||SL.canyon.rock(p.x,p.y,p.z);
function struck(p,v,s){for(let i=0,h=.5;i<5;i++,h*=.5){t4.copy(p).addScaledVector(v,-h);if(solid(t4))p.copy(t4);}
  if(landAt(p.x,p.z)<.4&&p.y<7&&!SL.canyon.rock(p.x,p.y,p.z)){splash(p,s);return true;}
  const e=5,l=(a,b)=>landAt(p.x+a,p.z+b);nrm.set(l(-e,0)-l(e,0),2*e,l(0,-e)-l(0,e)).normalize();if(SL.canyon.rock(p.x,p.y,p.z))nrm.set(0,.1,p.z+SL.canyon.near(p.z)>0?1:-1);p.addScaledVector(nrm,1.2);debris(p,nrm,s);return false;}
/* bombs: they fall on the river ahead of you, and the column they raise hits like a wall */
let bombs=[],columns=[];
function stepBombs(dt){
  for(const b of bombs){b.t+=dt;b.v.y-=17*dt;b.p.addScaledVector(b.v,dt);b.m.position.copy(b.p);b.m.quaternion.setFromUnitVectors(AZ,t1.copy(b.v).normalize().negate());SL.fx.glow(b.p,1.5,5,1.7,.35,0);
    if(solid(b.p)||b.t>9){b.done=true;scene.remove(b.m);const at=b.p.clone(),wet=struck(at,t2.copy(b.v).multiplyScalar(dt),1.35);if(wet){flashes.push({p:at.clone().setY(3),t:.02,s:.7});sfx.splash(at,1);columns.push({p:at.clone(),t:0});}else boom(at,.9);const d=at.distanceTo(player.pos);if(d<900)shake=Math.max(shake,.9*(1-d/900));if(d<46)hurt(player,15);}}
  bombs=bombs.filter(b=>!b.done);
  for(const c of columns){c.t+=dt;const h=92*(1-(c.t/1.25-1)**2),p=player;if(c.t<2.3&&!c.hit&&!p.dead&&Math.hypot(p.pos.x-c.p.x,p.pos.z-c.p.z)<19&&p.pos.y<h){c.hit=true;hurt(p,9);p.spd*=.9;shake=Math.max(shake,1);splash(t1.copy(p.pos),.4);for(let i=0;i<14;i++)SL.fx.drop(p.pos,ball(vv,5,30).add(p.vel),rnd(.5,1.1),.16,.8);}}
  columns=columns.filter(c=>c.t<2.6);}
function stepBlasts(dt){const FX=SL.fx;FX.step(dt);
  for(const f of flashes){f.t+=dt;const k=Math.exp(-f.t*13);FX.glow(f.p,30*f.s*(1+f.t*4),15*k,10*k,5*k,.6);FX.lamp(f.p,30*f.s*Math.exp(-f.t*7),1,.62,.3,900);}flashes=flashes.filter(f=>f.t<.6);
  for(const b of bits){b.t+=dt;b.v.y-=9.8*dt;b.v.multiplyScalar(1/(1+.004*b.v.length()*dt));b.p.addScaledVector(b.v,dt);const h=1-b.t/b.l;b.e-=dt;if(b.e<=0){b.e=.028;FX.smoke(b.p,vv.copy(b.v).multiplyScalar(.15),{s0:1,s1:rnd(5,8.5),life:rnd(1.8,3.2),drag:2,lum:.16,op:.5*h+.1,heat:h,cool:6});}FX.glow(b.p,2.2*h,7*h,3*h,.8*h,0);if(b.p.y<Math.max(0,heightAt(b.p.x,b.p.z)))b.t=9;}bits=bits.filter(b=>b.t<b.l);stepBombs(dt);}
const BN=260,bullets=[],tr=new T.InstancedMesh(new T.BoxGeometry(.36,.36,17),new T.MeshBasicMaterial({color:0xffffff}),BN);tr.frustumCulled=false;scene.add(tr);
for(let i=0;i<BN;i++){bullets.push({p:new V(),v:new V(),l:0,team:0,dmg:0});tr.setColorAt(i,tc.set('#fff'));}
let bi=0;
function shoot(c,dir,dmg,col){const b=bullets[bi=(bi+1)%BN];b.p.copy(c.pos).addScaledVector(dir,14);b.v.copy(dir).multiplyScalar(1150).add(c.vel);b.l=1.15;b.team=c.team;b.dmg=dmg;b.own=c===player;reel.shot(b);tr.setColorAt(bi,tc.set(col).convertSRGBToLinear());tr.instanceColor.needsUpdate=true;
  if(c.q){const me=c===player;t3.set(me?-1.16:0,me?.42:-.2,me?-4.3:-9.5).applyQuaternion(c.q).add(c.pos);SL.fx.glow(t3,rnd(1.6,2.8),11,6.5,2.4,.8);if(me||c.pos.distanceTo(player.pos)<700)SL.fx.lamp(t3,rnd(.9,1.5),1,.72,.38,150);}}

const sfx=SL.makeSound(()=>opt.sound,()=>opt.voice,()=>({fx:opt.vMain*opt.vFx,music:opt.vMain*opt.vMusic,voice:opt.vMain*opt.vVoice})); // see audio.js
// Recording for each spoken line, found by how the line begins (t Tallow, b Bracken, r Ragwing)
const VOICE={'t-three':'Three more coming','t-clear':'Sky is clear','t-barges':'Clover, Tansy','t-flight':'Another flight',
  't-clover':'We have lost Clover','t-tansy':'We have lost Tansy','t-yarrow':'We have lost Yarrow','t-low':'They can see you','t-cover':'Two Magpies scrambling','t-network':'Every tower is down','t-there':'There they are, right','t-arch':'Stone arch ahead','t-more':'Two more, diving','t-left':'One left, running','t-nearly':'They are nearly out','t-rim':'You are over the rim','t-cores':'Every storm core','t-halyard':'That is Halyard','t-runner':'Someone is running','t-lights':'Halyard is safe',
  't-winds':'Winds at force','t-ragdown':'Ragwing is down','t-sky':'The sky is yours','t-have':'I have your controls','t-yours':'Your controls','t-fast':'A little too fast','t-wide':'Just wide of','h-clear':'Sky is clear, and the hangar','h-wheels':'Wheels, Petrel!','h-round':'Round again, then','h-frame':'That was the door frame','h-low':'Too low! Power on','h-fast':'Too fast. She will not','h-bounce':'That was a bounce','h-perfect':'Perfect landing. I am','h-belly':'No wheels at all','h-net':'The net has you','b-wing':'I am on your wing','b-roll':'If they get behind','b-herons':'Herons are tough',
  'b-high':'I will hold high','b-gaps':'The gaps between','b-lock':'Towers will block','b-after':'Never flown in','b-hit':'Good hit','b-swim':'That one is swimming','b-mad':'You are mad, going','t-marigold':'Petrel, the Marigold','b-water':'I will keep an eye','b-floes':'Two Magpies, low','t-lane':'Herons, coming','t-jam':'The lane is blocked','b-open':'There it goes!','t-woke':'Three more Magpies','t-warm':'She is through','t-rigs':'Three rigs, right','b-rocks':'And mind the rocks','b-incoming':'Incoming rocks!','t-shaking':'That was the last rig','t-souvenir':'You are clear!','t-train':'There is the train','t-armor':'The engine is armored','b-escorts':'Escorts!','t-shield':'Its shield is down','t-halfway':'Halfway to the mountain','t-stopped':'Train stopped','b-smaller':'Well, there it is','t-rookery':'That is the Rookery','t-launching':'It is launching Magpies','r-roof':'Get off my roof','t-bare':'It is stripped bare','b-down':'It is going down!','t-bay':'The Rookery is at the bottom','s-gates':'Thirteen gates, Petrel','s-warming':'Not bad. I was only','s-all':'Is that all it does','t-gates':'Every gate you clear','t-quiet':'First through the last','b-bombs':'Bombs! Break left','b-clean':'Clean shot','b-wire':'One less bird','r-flock':'Flock, to me'};
const LINES=Object.assign({},SL.STORY.VOICE,VOICE),voiceOf=txt=>Object.keys(LINES).find(k=>txt.startsWith(LINES[k]))||null;

/* ---------- state ---------- */
let sky=null;
let state='menu',sel=0,mission=null,player=null,ace=null,crafts=[],missiles=[],flares=[],rings=[],pops=[],msgs=[],timers=[];
let phase='',time=0,score=0,stats={},target=null,lock=0,view=0,shake=0,endT=0,docked=false,lightning=0,nextBolt=6,objective='',tender=null,tenderBase=new V(),boltMesh=null,ringN=0,dq=null;
const camQ=new Q(),t1=new V(),t2=new V(),t3=new V(),t4=new V(),m4=new T.Matrix4(),q1=new Q();
// lines wait their turn; one that has waited too long is no longer news. A pressing line goes to the front.
const say=(who,txt,d,now)=>{const m={who,txt,d:d||clamp(txt.length*.062,2.6,6),v:voiceOf(txt),age:0};if(now)msgs.unshift(m);else msgs.push(m);};
const after=(s,f)=>timers.push({t:s,f});
const unseen=c=>!!c.dark&&!(c.seen>0); // flying with its lights out, until something lights it up
const tactics=SL.moves({rnd,steer,lead:(a,b,o)=>lead(a,b,o),shoot,sees,land:(x,z)=>heightAt(x,z),missile:(a,b)=>fireMissile(a,b),gun:p=>sfx.gun(p),call:(c,m)=>{if(mission&&mission.onMove)mission.onMove(c,m);},pop:(s,p)=>pops.push({p:p.clone(),t:1.6,s}),score:v=>{score+=v;},ping:(f,n)=>sfx.ping(f,n),get P(){return player;},get time(){return time;},get phase(){return phase;},get aim(){return DIFF[opt.diff].aim;},get diff(){return opt.diff;},get missiles(){return missiles;},get mock(){return !!(mission&&mission.mock);},get rockets(){return sel>0;}});
sky=SL.skyway({land:(x,z)=>landAt(x,z),say:(w,t)=>say(w,t),ping:(f,n)=>sfx.ping(f,n),pop:(s,p)=>pops.push({p,t:1.6,s}),get missiles(){return missiles;},get phase(){return phase;}});
const foes=()=>crafts.filter(c=>c.team===1&&!c.dead&&!c.hid);
// things a sortie puts in the world, and the point it wants you to fly to
let props=[],way=null,wayName='',wayFirst=false,cue=''; // wayFirst: the place matters more than any target

function place(c){c.fwd.set(0,0,-1).applyQuaternion(c.q);c.mesh.quaternion.copy(c.q);c.mesh.position.copy(c.pos);}
function spawn(type,team,x,y,z,dx,dz,extra){
  const d=TYPES[type],hp=d.hp*(team===1?DIFF[opt.diff].hp:1);
  const c=Object.assign({type,team,def:d,pos:new V(x,y,z),fwd:new V(dx,0,dz).normalize(),vel:new V(),q:new Q(),spd:d.spd,hp,max:hp,dead:false,mode:'attack',mt:0,fire:rnd(1,3),burst:0,msl:rnd(7,13),aimed:0,blink:0,load:0,g:0,burn:0,side:new V(),seed:rnd(0,10),mesh:SL.ships.mesh(type,G[type])||new T.Mesh(G[type],mat)},extra);
  R.look(c.q,c.fwd);c.plumes=(d.jets||[]).map(j=>{const f=SL.plume(...j);c.mesh.add(f);return f;});c.tips=(d.tips||[]).flatMap(t=>[-1,1].map(s=>({at:new V(t[0]*s,t[1],t[2]),v:new SL.Vortex(scene)})));
  if(c.skill===undefined&&team===1)c.skill={magpie:1,ragwing:3}[type]||0;if(type==='trainer'||type==='tern'){const w=new T.Mesh(G.petrelGlass,glassMat);w.renderOrder=5;c.mesh.add(w,new T.Mesh(G.petrelPilot,mat));}if(type==='petrel'){rack(c);const w=new T.Mesh(G.petrelGlass,glassMat);w.renderOrder=5;c.glass=w;c.pilot=new T.Mesh(G.petrelPilot,mat);c.mesh.add(w,c.pilot);}c.vel.copy(c.fwd).multiplyScalar(c.spd);place(c);scene.add(c.mesh);crafts.push(c);return c;}
function steer(c,d,turn,dt){c.load=R.chase(c.q,d,turn,dt,c.type==='heron'||c.type==='barge');place(c);c.vel.copy(c.fwd).multiplyScalar(c.spd);c.pos.addScaledVector(c.vel,dt);c.mesh.position.copy(c.pos);}
const rack=c=>{c.rack=SL.stations.map(s=>{const m=new T.Mesh(G.missile,mat);m.position.set(...s);c.mesh.add(m);return m;});};
const strip=c=>{SL.damage.drop(c);for(const t of c.tips)t.v.drop();c.tips=[];scene.remove(c.mesh);};
// exhaust, vortices and vapor follow from what the aircraft is doing
const heatBox={a:new V(),b:new V(),k:0};
function dress(c,dt){
  if(c.dead)return;SL.damage.step(c,dt);const me=c===player,b=me?(c.boost?1:0):c.type==='petrel'?clamp((c.spd-225)/60,0,1):c.type==='heron'?0:c.type==='shrike'?(c.spd>186?.9:.3):(c.type==='ragwing'||c.mode!=='attack'?.85:.25);c.burn+=(b-c.burn)*Math.min(1,dt*7);
  const gain=(c.dark?.05:.5)/SL.world.exposure;for(const f of c.plumes)f.set(c.dark?0:c.burn,me?c.thr:.55,gain);if(me){for(const f of c.extra)f.set(c.burn,c.thr,gain);cold();}
  if(c.tips.length){c.g+=(c.load-c.g)*Math.min(1,dt*9);const wet=mission&&mission.storm?1:.9,k=sm(me?.52:.42,me?1.05:.85,c.g)*sm(80,170,c.spd)*wet;for(const t of c.tips)t.v.update(t1.copy(t.at).applyQuaternion(c.q).add(c.pos),k,dt);}
  if(c.cone){const m=c.mach||0,air=1-sm(1700,3300,c.pos.y);c.vapor=c.cone.set(Math.exp(-(((m-.995)/.038)**2))*air>.22?Math.min(1,Math.exp(-(((m-.995)/.045)**2))*1.25)*air:0,sm(.8,1.35,c.g)*sm(110,190,c.spd)*air,dt);}
  if(me){const h=heatBox;h.a.set(0,0,11).applyQuaternion(c.q).add(c.pos);h.b.set(0,0,34).applyQuaternion(c.q).add(c.pos);h.k=view===1||!opt.motion?0:.22+.25*c.thr+.6*c.burn;SL.frame.heat=h;if(c.burn>.06)SL.fx.lamp(t1.set(0,0,13).applyQuaternion(c.q).add(c.pos),1.5*c.burn,1,.6,.46,170);}
}

function skim(c,dt){const h=c.pos.y;if(c.dead||h>75||c.spd<70||landAt(c.pos.x,c.pos.z)>.2)return;const k=(1-h/75)**2,me=c===player;SL.ripple.add(c.pos.x,c.pos.z,3.6+h*.09,-.036*k);c.sk=(c.sk||0)+dt;
  if(c.sk>.05){c.sk=0;const s=c.side2=-(c.side2||1);t1.set(s*7.5,0,2).applyQuaternion(c.q).add(c.pos);SL.ripple.add(t1.x,t1.z,2.4,.075*k);}
  if(h<26&&Math.random()<dt*(me?70:40)*(1-h/26)){const w=(1-h/26);t1.copy(c.pos).addScaledVector(c.fwd,-rnd(16,34)).setY(.6);t1.x+=rnd(-3,3);SL.fx.smoke(t1,vv.copy(c.vel).multiplyScalar(.16).add(t2.set(rnd(-5,5),rnd(5,13)*w,rnd(-5,5))),{s0:1.2,s1:rnd(4,8),life:rnd(.9,1.8),drag:1.3,lum:1.05,op:.32*w,cool:-7});for(let i=0;i<3;i++)SL.fx.drop(t1,vv.copy(c.vel).multiplyScalar(.2).add(t2.set(rnd(-9,9),rnd(6,20)*w,rnd(-9,9))),rnd(.6,1.3),.07,.7);}}
// the four nearest aircraft throw shadows; the airship counts as one very large body
const casts=[];
function shadows(){const L=SL.U.uCP.value,U2=SL.U.uCU.value,F2=SL.U.uCF.value,p=player.pos;casts.length=0;for(const c of crafts)if(!c.dead&&c.def.jets&&c.def.jets.length&&c.mesh.visible)casts.push([c.pos,c.q,c.type==='heron'?18:10.6,c.type==='heron'?1.42:.86,c.type==='heron'?.15:.13,c===player?-1:c.pos.distanceTo(p)]);
  if(tender)casts.push([tender.position,tender.quaternion,232,0,.23,tender.position.distanceTo(p)*.4]);casts.sort((a,b)=>a[5]-b[5]);for(let i=0;i<4;i++){const c=casts[i];if(!c||c[5]>2600){L[i].w=0;continue;}L[i].set(c[0].x,c[0].y,c[0].z,c[2]);up.set(0,1,0).applyQuaternion(c[1]);U2[i].set(up.x,up.y,up.z,c[3]);t1.set(0,0,-1).applyQuaternion(c[1]);F2[i].set(t1.x,t1.y,t1.z,c[4]);}}
function clearSortie(){boarding.end(false);tactics.clear();if(field)field.remove();field=null;SL.world.indoors=1;crafts.forEach(strip);for(const m of missiles){scene.remove(m.mesh);m.tips.forEach(t=>t.v.drop());}ghosts.forEach(g=>g.v.drop());ghosts=[];queue=[];flashes=[];bits=[];SL.fx.clear();SL.ripple.clear();for(const m of props)scene.remove(m);props=[];way=null;wayFirst=false;cue='';extras=[];for(const b of bombs)scene.remove(b.m);bombs=[];columns=[];for(const r of rings)scene.remove(r.mesh);if(tender)scene.remove(tender);if(boltMesh)scene.remove(boltMesh);
  crafts=[];missiles=[];flares=[];rings=[];pops=[];msgs=[];timers=[];tender=null;boltMesh=null;target=null;ace=null;lock=0;bullets.forEach(b=>b.l=0);pt.l.fill(0);radio=null;$('radio').style.opacity=0;}
const CREW=['petrel','bracken','chief','hand'],crewOf=m=>m&&m.wing?['petrel',m.wing,'chief','hand']:CREW,boarding=SL.board({cam});
// the people arrive while the menu is up; a sortie waits a moment for them, but never for long
const crewIn=m=>!m.solo&&!m.as&&opt.cine&&!calm&&SL.people.can?Promise.race([SL.people.all(crewOf(m)),new Promise(r=>setTimeout(r,6000))]).catch(()=>{}):Promise.resolve();
let asked=false;function crewCall(){if(asked||!SL.people.can)return;asked=true;setTimeout(()=>SL.people.all(CREW).then(()=>SL.people.seat(G.petrelPilot,mat)).catch(()=>{asked=false;}),900);}let boarded=-1,homed=false;
// any key, click or tap sends the pilots straight to their jets; the press that launched the sortie does not count
for(const n of['keydown','pointerdown'])addEventListener(n,e=>{if(state==='board'&&boarding.t>.45&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();boarding.end();}},true);
// put the chosen jet and its fittings on a player
let playAs=null;
function suit(p){const as=playAs,f=p.fit=as?{id:as,top:1.04,burn:1.3,turn:1.08,hp:1.25,gun:1.1,mr:1.2,m:6,fl:5}:bay.fit();p.max=p.hp=100*f.hp;p.mMax=p.m=f.m;p.fMax=p.fl=f.fl;for(const x of p.extra||[])p.mesh.remove(x);p.extra=[];
  if(as){p.mesh.geometry=G[as];p.glass.visible=p.pilot.visible=false;p.rack.forEach(r=>{r.scale.setScalar(0);});p.seats=SL.stations;const T_=TYPES[as];p.plumes[0].position.set(...T_.jets[0].slice(0,3));p.tips.forEach((t,i)=>t.at.set(T_.tips[0][0]*(i%2?1:-1),T_.tips[0][1],T_.tips[0][2]));return;}
  p.mesh.geometry=bay.model(G.petrel);p.seats=SL.stations.map(s=>bay.seat(s));p.rack.forEach((r,i)=>r.position.set(...p.seats[i]));p.tips.forEach((t,i)=>t.at.set(...bay.seat([9*(i%2?1:-1),.35,-1.4])));for(const j of bay.jets()){const x=SL.plume(...j);p.mesh.add(x);p.extra.push(x);}}
function setupPlayer(pos){player=spawn('petrel',0,pos.x,pos.y,pos.z,0,-1,{thr:.62,ab:1,ix:0,iy:0,gun:0,m:6,mr:0,fl:4,fr:0,calm:0,boost:false,safe:3,mach:0,hitIn:9,w:new V(),cone:SL.vapor(),old:new V(0,0,-1),rolling:null,base:new Q(),cool:0,turnTo:1});player.q.set(0,0,0,1);suit(player);player.mesh.castShadow=player.mesh.receiveShadow=true;player.mesh.add(player.cone);player.gear=SL.gear(G,mat);player.gear.set(0);player.mesh.add(player.gear);camQ.copy(player.q);cam.position.copy(pos).add(new V(0,12,50));}
function placeTender(x,y,z){tenderBase.set(x,y,z);tender=SL.ships.mesh('tender',G.tender);tender.add(SL.ships.props());tender.position.copy(tenderBase);tender.add(SL.build.holdMesh());scene.add(tender);}
let drill=false; // practising the landing on its own: no raiders, no story, nothing at stake
function start(i,only){
  sel=i;drill=!!only;const m=MISSIONS[i];sfx.init();sfx.hush();const again=state==='pause'||state==='debrief'&&briefed===i;if(!again)briefed=-1;
  const due=opt.story&&state!=='pause'&&!drill?tale.due(m.sid):[];if(due.length){const go=()=>SL.world.isReady(m)?begin(i):wait_(i,()=>begin(i));sfx.ready_(due.flatMap(k=>SL.STORY.SCENES[k].lines.map(l=>l[2])));tell(due,go);if(!SL.world.isReady(m)){if(due[0][0]==='b'||due.length>1||!SL.world.ready)SL.world.load(m,()=>{});else SL.world.prefetch([m]);}return;}
  if(SL.world.isReady(m))return begin(i);
  // the wait is a good time to hear the briefing
  $('lbrief').textContent=m.brief;if(!again&&!drill){briefed=i;if(m.sid!==30)sfx.say('brief-'+m.sid,false);}wait_(i,()=>begin(i));}
function wait_(i,go){const m=MISSIONS[i];state='load';for(const s of['menu','pause','debrief'])$(s).hidden=true;$('loading').hidden=false;$('ltext').textContent=m.name;const bar=$('lbar');bar.style.transform='scaleX(0)';
  SL.world.load(m,p=>{bar.style.transform='scaleX('+p+')';}).then(ok=>crewIn(m).then(()=>{if(ok&&state==='load'&&!tale.on)go();}));}
// a story scene plays over the live sky; the next map is carved behind it
function tell(ids,then,o){stage();state='load';for(const s of['menu','pause','debrief','loading','logbook'])$(s).hidden=true;$('fade').style.opacity=0;tale.play(ids,then,o);}
let cast={},castAt=null,castN=0,castT=0;
function stage(){playAs=null;sfx.hush();clearSortie();placeTender(-260,760,1700);setupPlayer(new V(0,680,3000));menuY=680;phase='';sfx.mood=0;sfx.tone(0,0);sfx.engine(false,0);$('touch').hidden=true;mission=mission||MISSIONS[sel];
  cast={};for(const[k,ty,x,y,z]of[['Bracken','petrel',62,10,34],['Skua','skua',-58,16,26],['Ragwing','ragwing',-90,30,90],['Fulmar','trainer',-64,14,20],['Tern','tern',74,20,-14],['Wren','magpie',-70,18,40]]){const c=spawn(ty,0,0,0,0,0,-1);c.off=new V(x,y,z);c.mesh.visible=false;cast[k]=c;}}
// whoever is talking is on camera; three angles for each, taken in turn
function castCamera(dt){const p=player,w=castAt,c=cast[w],pos=c&&!(w==='Ragwing'&&tale.save.done[3])?c.pos:w==='Bracken'||w==='Skua'||w==='Fulmar'||w==='Tern'||w==='Wren'?p.pos:tender.position,big=pos===tender.position,n=castN%3;castT+=dt;for(const k in cast)cast[k].mesh.visible=cast[k].pos===pos||k==='Bracken'&&!big&&w!=='Ragwing';
  const s=big?9.6:1,a=castT*.035*(castN&1?-1:1);t1.set(...[[-19,5,-27],[30,-3,15],[-11,9,33]][n]).multiplyScalar(s).applyAxisAngle(UP,a);cam.position.copy(pos).add(t1);const g=Math.max(0,heightAt(cam.position.x,cam.position.z))+12;if(cam.position.y<g)cam.position.y=g;cam.up.copy(UP);t2.copy(pos);t2.y-=big?14:1.2;cam.lookAt(t2);cam.fov=big?40:36;cam.updateProjectionMatrix();if(cam.view&&cam.view.enabled)cam.clearViewOffset();SL.frame.bar+=(.8-SL.frame.bar)*Math.min(1,dt*3);SL.frame.rush=0;SL.frame.grain=opt.grain?.6:-.15;}
function begin(i){
  sel=i;mission=MISSIONS[i];playAs=mission.as||null;clearSortie();placeTender(...mission.tender);const x=SL.world.exposure;hot.color.setScalar(7/x);tr.material.color.setScalar(7/x);
  const nar=mission.canyon&&SL.canyon,from=nar?-7820:0;setupPlayer(nar?new V(nar.ctr(from),62,-from):tenderBase.clone().add(new V(0,-70,-300)));if(nar){R.look(player.q,t1.set(nar.ctr(from+120)-nar.ctr(from),0,-120).normalize());camQ.copy(player.q);if(bay.plain())player.mesh.geometry=G.petrelDesert;player.thr=.72;player.spd=175;}SL.fx.dust(nar?[.95,.66,.44]:[.9,.84,.74]);
  time=0;score=0;stats={shots:0,hits:0,kills:0,rings:0,time:0,docks:0};phase='fight';order='cover';drawT=drawCool=0;docked=auto=lane=homed=false;sway=1;SLIP.step(0);$('tland').hidden=true;endT=0;lightning=0;nextBolt=6;view=0;target=null;shot=null;slowmo=0;intro=opt.cine&&!calm?(nar?INTRO:4.7):0;introAt.copy(player.pos);
  $('menu').hidden=$('pause').hidden=$('debrief').hidden=$('loading').hidden=true;$('fade').style.opacity=0;$('touch').hidden=!touchy;padT='';tilt0=null;if(opt.tilt&&touchy)tiltOn();coach=touchy&&!(store.get('coached',false)&&looked)?11:0;lk.id=null;lk.x=lk.y=lk.sx=lk.sy=lk.far=0;state='fly';sfx.init();sfx.hold(false);sfx.mood=2;
  if(mission.field)field=SL.airfield(scene,mat,SL.world.land,mission.field[0],mission.field[1],mission.turf);if(field&&field.flat)SL.nature.pad.value.set(field.pos.x-70,field.pos.z,190,600);else SL.nature.pad.value.set(0,0,-1,-1);for(const s of SL.nature.sets)s.clear();
  sky.reset(mission);reel.reset();for(const k in stockOf)delete stockOf[k];reel.race.clear();if(mission.setup)mission.setup();
  const told=briefed===i,brief=()=>{if(briefed!==i){briefed=i;msgs.unshift({who:mission.as?'Ragwing':'Tallow',txt:mission.brief,d:6,v:mission.sid===30?null:'brief-'+mission.sid,age:-99});}radioGap=Math.max(.6,sfx.speaking+.4);},go=()=>{state='fly';$('touch').hidden=!touchy;if(mission.from)lineUp();else{mission.begin();brief();}};
  if(drill){practise();return;}
  // first time out, the pilots are seen boarding: on the apron, or in the airship's hangar
  if(opt.cine&&!calm&&!nar&&!mission.solo&&!mission.as&&boarded!==i&&SL.people.ready(crewOf(mission))){boarded=i;const p=player,keep=p.pos.clone(),deck_=mission.from==='deck',apron=mission.from==='field'||deck_;p.pos.copy(deck_?field.at(t1,6,SL.RIDE,84):apron?field.at(t1,-88,SL.RIDE,392):t1.copy(tender.position).add(t2.set(-13,-91.9+SL.RIDE,46)));p.q.setFromAxisAngle(UP,deck_?0:apron?-PI/2:PI);place(p);SL.world.indoors=apron?1:.22;state='board';phase='board';$('touch').hidden=true;objective='';brief();
    boarding.start({wing:mission.wing,jet:p,mat,G,scene,kind:mission.board,indoors:!apron,mate:deck_?[-3,27]:apron?null:[-27,10]},()=>{SL.world.indoors=1;p.pos.copy(keep);p.q.identity();p.gear.set(0);p.thr=.62;p.spd=190;place(p);camQ.copy(p.q);introAt.copy(keep);phase='fight';for(const k in edge)edge[k]=false;go();});return;}
  go();
}
function practise(){const p=player;intro=0;phase='fight';p.ground=false;mission.begin();for(const c of crafts)if(c!==p&&c.type!=='warship'){c.dead=true;strip(c);}crafts=crafts.filter(c=>!c.dead);msgs.length=0;timers.length=0;way=null;cue='';target=null;coach=0;briefed=-1;recover();if(!berth().roof)msgs.length=0;again(1);stats.again=0;}
/* ---------- replays, photographs and ghosts: see reel.js ---------- */
// a stand-in on film: the same model as the aircraft it plays, with its own exhaust
const stockOf={},actor=(kind,id,me)=>{const o={pos:new V(),q:new Q(),fwd:new V(0,0,-1),vel:new V(),burn:0,on:false};if(kind==='msl'){o.mesh=new T.Mesh(G.missile,mat);o.fire=SL.plume(0,0,2.28,.34);o.mesh.add(o.fire);}
  else{const k=stockOf[id];if(!k)return null;o.mesh=new T.Mesh(k.geo,mat);if(k.glass){const w=new T.Mesh(G.petrelGlass,glassMat);w.renderOrder=5;o.mesh.add(w,new T.Mesh(G.petrelPilot,mat));}o.jets=k.jets.map(j=>{const f=SL.plume(...j);o.mesh.add(f);return f;});}
  o.mesh.castShadow=me;scene.add(o.mesh);o.show=(on,m,dt)=>{o.on=on;o.mesh.visible=on;if(!on)return;o.mesh.position.copy(o.pos);o.mesh.quaternion.copy(o.q);const g=.5/SL.world.exposure;if(kind==='msl'){o.fire.set(1,1,g);if(dt>0)for(let i=0;i<2;i++)SL.fx.smoke(t2.copy(o.pos).addScaledVector(o.fwd,-3-i*4),vv.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)),{s0:.6,s1:rnd(3,6),life:rnd(1.4,2.6),drag:1.6,lum:.9,op:.42});}else for(const f of o.jets)f.set(o.burn,.6,g);};o.gone=()=>scene.remove(o.mesh);return o;};
const reel=SL.reel({store,time:()=>time,player:()=>player,crafts:()=>{for(const c of crafts)if(c.rid&&!stockOf[c.rid]||!c.rid){}return crafts;},missiles:()=>missiles,actor,heading:()=>{const f=reel.on?player.fwd:player.fwd;return Math.atan2(-f.x,-f.z);},
  boom:(p,s,v)=>boom(p.clone(),s,v||undefined),tracer:(p,v,c)=>{const b=bullets[bi=(bi+1)%BN];b.p.copy(p);b.v.copy(v);b.l=1.15;b.team=9;b.dmg=0;b.own=false;tr.setColorAt(bi,tc.set(c===1?'#ffe98a':c===2?'#ff5c8a':'#b8fff0').convertSRGBToLinear());tr.instanceColor.needsUpdate=true;},
  calm(){SL.fx.clear();flashes=[];bits=[];bullets.forEach(b=>b.l=0);pt.l.fill(0);},clear(){for(const c of crafts)if(c!==player)strip(c);for(const m of missiles){scene.remove(m.mesh);m.tips.forEach(t=>t.v.drop());}missiles=[];flares=[];ghosts.forEach(g=>g.v.drop());ghosts=[];queue=[];crafts=[player];player.mesh.visible=false;for(const t of player.tips)t.v.drop();player.tips=[];$('debrief').hidden=true;$('fade').style.opacity=0;SL.world.indoors=1;state='replay';sfx.hold(false);},
  closed(){player.mesh.visible=false;state='debrief';SL.frame.bar=0;$('debrief').hidden=false;$('dreel').focus();},
  shoot(on,back){if(on){state='photo';$('pause').hidden=true;}else if(back)state='replay';else{state='pause';$('pause').hidden=false;$('p-photo').focus();}},
  picture(){const b=SL.frame.bar;SL.frame.bar=0;draw3(renderer,0);SL.frame.bar=b;return renderer.domElement;},where:()=>mission.name,click:()=>sfx.ping(1500,2),
  ghost(){const m=new T.Mesh(G.petrel,new T.MeshBasicMaterial({color:new T.Color(.45,1.5,1.9).multiplyScalar(1/SL.world.exposure),transparent:true,opacity:.34,depthWrite:false,blending:T.AdditiveBlending}));m.renderOrder=6;props.push(m);scene.add(m);return m;}});
const stock=c=>{if(!c.def.jets||!c.def.jets.length)return;reel.id=(reel.id||0);if(c.stocked)return;c.stocked=true;c.rid=c.rid||(stockN++);stockOf[c.rid]={geo:c.mesh.geometry,glass:c.type==='petrel'&&!playAs||c.type==='trainer'||c.type==='tern',jets:c.def.jets.concat(c===player&&!playAs?bay.jets():[])};};let stockN=100000;
/* ---------- on the ground ---------- */
// The start of a sortie from a runway: lined up on the threshold, wheels down, engine idling. The sortie itself begins in the air.
const rollText=()=>opt.help==='Full'?'Taking off':touchy?'Hold Boost to roll, then drag down to lift off':'Hold '+binds.name('boost')+', then pull up to lift off';
function lineUp(){const p=player;field.at(p.pos,0,SL.RIDE,field.start);p.q.identity();p.spd=0;p.thr=0;p.nose=0;p.wait=0;p.ground=true;p.gear.set(1);p.climb=0;place(p);camQ.copy(p.q);phase='roll';intro=0;shot=null;cut=true;objective=rollText();say('Tallow','The runway is clear, Petrel. Full power, and pull up gently.');}
function airborne(){const p=player;p.ground=false;p.climb=5;p.safe=5;p.spd=Math.max(p.spd,86);p.w.set(0,0,0);p.thr=Math.max(p.thr,.8);phase='fight';time=0;score=0;stats.time=0;sfx.ping(520,2);if(coach<=0&&touchy&&!store.get('coached',false))coach=11;mission.begin();if(briefed!==sel){briefed=sel;msgs.unshift({who:mission.as?'Ragwing':'Tallow',txt:mission.brief,d:6,v:mission.sid===30?null:'brief-'+mission.sid,age:-99});}radioGap=Math.max(.6,sfx.speaking+.4);}
// wheels on the deck: rolling out to take off, or braking after a landing
function taxi(dt){
  const p=player,k=input(),F=field,off=phase==='roll',dx=p.pos.x-F.pos.x,left=p.pos.z-F.pos.z-F.end,full=opt.help==='Full';p.wait+=dt;p.safe=Math.max(p.safe,1);p.hitIn=9;p.pull=false;p.wall=0;p.agl=SL.RIDE;
  if(off){const push=k.boost||k.thr>0||full&&p.wait>1.4;p.boost=!!k.boost&&p.ab>.02;p.thr=clamp(p.thr+(push?.75:k.thr<0?-1:p.thr>.3?.4:0)*dt,0,1);if(F.cat){if(push&&!p.shot_){p.shot_=true;sfx.dock();shake=1.1;for(let i=0;i<30;i++)SL.fx.smoke(t2.set(rnd(-2,2),-2.9,rnd(-9,6)).add(p.pos),t3.set(rnd(-5,5),rnd(1,6),rnd(-3,12)),{s0:.7,s1:rnd(3,7),life:rnd(1,2.6),drag:1.8,lum:.8,op:.4});}if(p.shot_)p.spd+=58*dt;}else p.spd+=((p.thr*17+(p.boost?9:0))-p.spd*.03)*dt;}
  else{p.boost=false;p.thr=0;if(F.wire)p.spd=Math.max(0,p.spd-58*dt);const need=p.spd*p.spd/(2*Math.max(30,left-40));p.spd=Math.max(0,p.spd-Math.max(k.thr<0||k.boost?20:14,need)*dt);}
  // nose wheel steering, with a pull back to the center line when hands are off
  const steer=k.x*.30*clamp(p.spd/30,0,1)/(1+p.spd*.008),want=clamp(-dx*.010,-.12,.12);p.yaw=(p.yaw||0);p.yaw+=(-steer)*dt;if(Math.abs(k.x)<.1)p.yaw+=(-want-p.yaw)*Math.min(1,dt*1.6);p.yaw=clamp(p.yaw,-.3,.3);
  const lift=off&&p.spd>70&&(k.y>.25||opt.assist&&p.spd>98||full&&p.spd>84||left<230);p.nose+=((lift?.2:off?0:p.spd>46?.07:0)-p.nose)*Math.min(1,dt*(lift?2.4:1.7));
  p.pos.x+=(-Math.sin(p.yaw)*p.spd+F.vel.x)*dt;p.pos.z+=(-Math.cos(p.yaw)*p.spd+F.vel.z)*dt;const edge_=F.half-4;if(Math.abs(p.pos.x-F.pos.x)>edge_){p.pos.x=F.pos.x+Math.sign(dx)*edge_;p.spd*=1-dt*.8;p.yaw*=.9;}
  p.pos.y=F.pos.y+SL.RIDE+Math.sin(p.nose)*2.35;p.q.setFromEuler(new T.Euler(p.nose,p.yaw,0,'YXZ'));place(p);p.vel.copy(p.fwd).multiplyScalar(p.spd);p.mach=p.spd/340;p.load=0;p.old.copy(p.fwd);p.burnt=false;
  if(p.spd>20&&Math.random()<dt*p.spd*.12)shake=Math.max(shake,.10);
  if(off&&p.nose>.13&&p.spd>74){R.look(p.q,t1.set(-Math.sin(p.yaw),.17,-Math.cos(p.yaw)).normalize());place(p);airborne();}
  if(phase==='rollout'&&p.spd<6){phase='docked';docked=true;endT=1.7;sfx.ping(523,4);objective='Down and safe';}
  if(edge.view)view=(view+1)%3;}
// Flying down to a runway or a ship's deck. The path slopes: the height wanted depends on how far there is to go.
function glide(p,k,dt){const F=field,D=DIFF[opt.diff];if(edge.dock){auto=!auto;sfx.ping(auto?660:440,2);p.rolling=null;msgs.length=0;say('Tallow',auto?'I have your controls, Petrel. Sit back.':'Your controls, Petrel.',0,true);}
  const dx=p.pos.x-F.pos.x,dz=p.pos.z-F.pos.z-F.td,want=F.pos.y+SL.RIDE+Math.max(-2,dz)*F.slope,dy=p.pos.y-want,ax=Math.abs(dx),off=Math.hypot(dx,dy),s=dx<0?-1:1;gate.set(F.pos.x,want,F.pos.z+F.td);
  lane=dz>-260&&dz<3000&&p.fwd.z<-.5&&ax<110+dz*.22&&Math.abs(dy)<80+Math.max(0,dz)*.12;p.gearDown=dz<2400&&dz>-700&&ax<900&&p.fwd.z<-.3;
  if(p.climb>0)lane=p.gearDown=false;
  const inbound=dz>1000&&ax<dz*.4&&Math.abs(dy)<dz*.4||dz>-260&&off<90+Math.max(0,dz)*.3&&p.fwd.z<-.3,ahead=clamp(dz*.45,190,900);
  if(inbound)goal.set(-dx,clamp(-dy,-ahead*.4,ahead*.5)-ahead*F.slope,-ahead);else if(dz<900)goal.set(F.pos.x+s*Math.max(620,Math.min(ax,1100)),F.pos.y+260,p.pos.z+800).sub(p.pos);else goal.set(F.pos.x+s*Math.min(ax,500),F.pos.y+240,F.pos.z+F.td+2900).sub(p.pos);goal.normalize();
  const pace=(clamp(94+(dz-350)*.036,92,205)-92)/130;
  if(auto){k.x=k.y=k.yaw=k.thr=0;k.gun=k.boost=false;edge.roll=edge.rollL=edge.rollR=false;if(!(inbound&&dz<2400))for(const l of[200,450,800,1250]){const h=Math.max(0,heightAt(p.pos.x+goal.x*l,p.pos.z+goal.z*l));goal.y=Math.max(goal.y,(h+130-p.pos.y)/l);}goal.normalize();p.thr=inbound&&dz<3200?pace:.95;}
  else if(lane&&!(k.boost&&dz>1100)){k.boost=false;const soft=1-.6*D.help*clamp((1500-dz)/700,0,1);k.x*=soft;k.y*=soft;p.thr=Math.min(p.thr,pace);
    // help drifts the jet onto the path when the stick is quiet, and flares it for the touchdown
    const q=Math.min(1,dt*(.35+.65*D.help))*(1-.7*Math.min(1,Math.hypot(k.x,k.y)));p.pos.x-=clamp(dx,-22,22)*q*.8;p.pos.y-=clamp(dy,-16,16)*q*.75;}
  if(lane&&dz<420&&p.pos.y-F.pos.y<26){p.sink=true;const l=t1.set(-dx*.004,-F.slope*clamp((p.pos.y-F.pos.y-SL.RIDE)/14,F.wire?1:.22,1),-1).normalize();t4.crossVectors(p.fwd,l);const a=t4.length();if(a>1e-4)R.turn(p.q,t4.divideScalar(a),Math.min(a,1.1*dt));}else p.sink=false;}
function touchdown(){const p=player,F=field;rings.forEach((r,i)=>{r.mesh.position.set(F.pos.x,F.pos.y+SL.RIDE+r.z*F.slope,F.pos.z+F.td+r.z);r.mesh.material.opacity=r.done?.12:i===ringN?1:.45;r.mesh.scale.setScalar(i===ringN?1+Math.sin(time*5)*.03:1);});
  if(p.pz!==undefined)for(let i=ringN;i<rings.length;i++){const q=rings[i].mesh.position;if(p.pz>q.z&&p.pos.z<=q.z){const off=Math.hypot(p.pos.x-q.x,p.pos.y-q.y);if(off<420){if(off<rings[i].r){rings[i].done=true;if(!auto){stats.rings++;score+=50;}sfx.ping(520+i*110,1);}ringN=i+1;}}}
  if(lane)while(ringN<rings.length&&rings[ringN].mesh.position.z>p.pos.z+20)ringN++;const z0=p.pz;p.pz=p.pos.z;
  if(!(p.climb>0)&&F.on(p.pos.x,p.pos.z)&&p.pos.y<=F.pos.y+SL.RIDE+.45&&p.fwd.z<-.6){const bank=Math.abs(R.bank(p.q)),hard=p.vel.y<-17||bank>.45;stats.auto=auto;stats.off=Math.abs(p.pos.x-F.pos.x);score+=auto?100:250;if(hard){hurt(p,8);if(p.dead)return;}
    p.ground=true;p.wait=0;p.rolling=null;p.yaw=clamp(Math.atan2(-p.fwd.x,-p.fwd.z),-.2,.2);p.nose=Math.max(.05,Math.asin(clamp(p.fwd.y,-.1,.14)));p.gear.set(1);phase='rollout';auto=lane=false;$('tland').hidden=true;objective='Braking';shake=Math.max(shake,hard?1.1:.55);sfx.dock();rings.forEach(r=>r.mesh.visible=false);say('Tallow',hard?'That was a firm one. You are down.':'Wheels down. Lovely landing, Petrel.',0,true);
    for(const s of[-1,1])for(let i=0;i<14;i++)SL.fx.smoke(t2.set(s*1.7+rnd(-.4,.4),-2.9,2.4+rnd(-1,3)).add(p.pos),t3.set(rnd(-3,3)+s*2,rnd(1,5),-p.spd*rnd(.05,.4)),{s0:.6,s1:rnd(3,6),life:rnd(.7,1.8),drag:2,lum:.8,op:.42});return;}
  if(z0!==undefined&&p.pos.z<F.pos.z+F.end+60&&z0>=F.pos.z+F.end+60&&Math.abs(p.pos.x-F.pos.x)<300){ringN=2;rings.forEach((r,i)=>{if(i>1)r.done=false;});stats.docks++;say('Tallow','Too long. '+(touchy?'Tap Land and I will bring you round.':'Press '+binds.name('dock')+' and I will bring you round.'));}}
/* ---------- landing by hand ---------- */
// Nothing flies for you here. You lower the wheels, set the speed, hold the slope and the centre line, meet the ground gently
// and brake. How it goes depends on how fast the jet sinks and rolls, and on how level and how straight it is.
const hand=()=>!opt.landHelp,LIM={Breeze:{hard:9,fast:105,slow:58},Gale:{hard:7.5,fast:98,slow:61},Hurricane:{hard:6.5,fast:92,slow:63}};
// the airship's hangar as a place to land: a floor with wires across it, a net at the far end, and a door frame to miss
const SLIP={pos:new V(),vel:new V(),half:22,td:92,end:-30,net:12,slope:.07,wire:true,roof:true,name:'Longshore',on(x,z){x-=this.pos.x;z-=this.pos.z;return Math.abs(x)<26&&z<150&&z>-39;},at(o,x,y,z){return o.set(x,y,z).add(this.pos);},
  step(dt){const t=tender.position,y=t.y-91.93;if(dt>0&&Math.abs(t.x-this.pos.x)+Math.abs(t.z-this.pos.z)<40)this.vel.set((t.x-this.pos.x)/dt,(y-this.pos.y)/dt,(t.z-this.pos.z)/dt);else this.vel.set(0,0,0);this.pos.set(t.x,y,t.z);}};
const berth=()=>field&&mission.to==='field'?field:SLIP;let sway=1;
const KEY=a=>touchy?'':' ('+binds.name(a)+')';
function final(p,k,dt){const F=berth(),L=LIM[opt.diff];auto=lane=false;if(edge.dock){p.wheels=!p.wheels;p.nag=0;sfx.ping(p.wheels?420:620,2);}
  const dx=p.pos.x-F.pos.x,dz=p.pos.z-F.pos.z-F.td;p.near=Math.abs(dx)<700&&dz<3600&&dz>-1500;gate.set(F.pos.x,F.pos.y+SL.RIDE+Math.max(0,dz)*F.slope,F.pos.z+F.td);
  p.final=dz>-260&&dz<3000&&p.fwd.z<-.5&&Math.abs(dx)<150+Math.max(0,dz)*.24;if(p.final){const soft=1-.6*DIFF[opt.diff].help*clamp((1500-dz)/700,0,1);k.x*=soft;k.y*=soft;}
  // too slow with the wheels down, and the wings stop holding her up
  const q=p.gear.k>.5?clamp((L.slow-p.spd)/10,0,1):0;p.mush=(p.mush||0)+(q*13-(p.mush||0))*Math.min(1,dt*1.6);
  if(!p.wheels&&!p.nag&&dz>200&&dz<1300&&Math.abs(dx)<160&&p.fwd.z<-.6&&p.pos.y<gate.y+120){p.nag=1;say('Tallow','Wheels, Petrel! Your wheels are still up.',0,true);}}
// every frame of the approach: the rings, the door frame, the ground
function meet(dt){const p=player,F=berth(),L=LIM[opt.diff],x=p.pos.x-F.pos.x,z=p.pos.z-F.pos.z,y=p.pos.y-F.pos.y,z0=p.rz===undefined?z:p.rz;p.rz=z;
  rings.forEach((r,i)=>{r.mesh.position.set(F.pos.x,F.pos.y+SL.RIDE+r.z*F.slope,F.pos.z+F.td+r.z);r.mesh.material.opacity=r.done?.12:i===ringN?1:.45;r.mesh.scale.setScalar(i===ringN?1+Math.sin(time*5)*.03:1);});
  for(let i=ringN;i<rings.length;i++){const r=rings[i],q=F.td+r.z;if(z0>q&&z<=q){const off=Math.hypot(x,y-SL.RIDE-r.z*F.slope);if(off<420){if(off<r.r){r.done=true;if(!r.paid){r.paid=true;stats.rings++;score+=50;}sfx.ping(520+i*110,1);}ringN=i+1;}}}
  // lamps lead in to the airship, and four more beside her door say whether you are high (white) or low (red)
  if(F.roof&&p.pos.distanceTo(F.pos)<4600){const d=cam.position.z-F.pos.z-F.td,q=(cam.position.y-F.pos.y)/Math.max(60,d);for(let i=0;i<12;i++){const a=i*165+40,g=.35+3.2*Math.pow(1-((time*1.15+i/12)%1),5);for(const s of[-1,1])SL.fx.glow(F.at(t1,s*(30+i*2.4),(F.td+a-60)*F.slope-10,150+a),8+i*.7,g,.72*g,.2*g,.35);}
    for(let i=0;i<4;i++){const w=q>F.slope*(.62+.25*i);SL.fx.glow(F.at(t1,-42-i*5,14,150),clamp(d*.0022,1.4,6),w?9:10,w?8.6:.5,w?7.4:.3,.5);}}
  // passed it without landing
  if(!F.roof||y<-9||y>60||Math.abs(x)>50){const e=F.roof?-60:F.end-60;if(z0>=e&&z<e&&Math.abs(x)<500){ringN=0;rings.forEach(r=>r.done=false);stats.rounds=(stats.rounds||0)+1;p.nag=0;if(p.wheels&&stats.rounds<6)say('Tallow','Round again, then. No hurry.');}}
  if(F.roof){
    if(z0>150&&z<=150&&Math.abs(x)<46&&y>-9&&y<48&&!(Math.abs(x)<24.5&&y>2&&y<34.5)){ // the door frame
      p.safe=0;hurt(p,30);boom(p.pos,.8);shake=1.4;if(p.dead)return;p.safe=2.5;p.pos.y=F.pos.y-26;p.pos.z=F.pos.z+148;R.look(p.q,t1.set(p.fwd.x*.4,-.04,-1).normalize());p.w.set(0,0,0);p.rz=z;place(p);say('Tallow','That was the door frame! Go round, and slower.',0,true);return;}
    if(z>150||z<-39||y<-9||y>48||Math.abs(x)>46)return;
    if(Math.abs(x)>24){p.safe=0;hurt(p,8);p.pos.x=F.pos.x+Math.sign(x)*23.6;R.look(p.q,t1.set(0,p.fwd.y,-1).normalize());p.spd*=.9;if(p.dead)return;}
    if(y>34.5){p.pos.y=F.pos.y+34.4;if(p.fwd.y>0){p.safe=0;hurt(p,6);R.look(p.q,t1.set(p.fwd.x,-.05,p.fwd.z).normalize());if(p.dead)return;}}}
  const flat=F.on(p.pos.x,p.pos.z)||!F.wire&&F.flat(p.pos.x,p.pos.z);if(!flat)return;const down=p.gear.k>.9,foot=SL.RIDE-(down?0:1.75);
  if(F.wire&&z<F.net&&z>F.end&&y<16){p.ground=true;roll0(F,y-foot,down);snag(F);return;} // floated over every wire
  if(!F.roof&&!(F.on(p.pos.x,F.pos.z+z0)||!F.wire&&F.flat(p.pos.x,F.pos.z+z0))&&y<foot-1.4){ // short: into the edge of it
    p.safe=0;hurt(p,38);boom(p.pos,1);shake=1.4;if(p.dead)return;p.safe=1.5;p.pos.y=F.pos.y+foot+10;p.climb=.8;p.spd=Math.max(p.spd,84);p.thr=Math.max(p.thr,.7);R.look(p.q,t1.set(p.fwd.x,.16,p.fwd.z).normalize());p.w.set(0,0,0);place(p);say('Tallow','Too low! Power on, and climb.',0,true);return;}
  if(y<=foot&&!(p.climb>0))touch(F,x,down);}
function touch(F,x,down){const p=player,L=LIM[opt.diff],sink=Math.max(0,F.vel.y-p.vel.y),yaw=Math.atan2(-p.fwd.x,-p.fwd.z),crab=F.wire?Math.abs(yaw):Math.min(Math.abs(yaw),PI-Math.abs(yaw)),bank=Math.abs(R.bank(p.q)),on=Math.abs(x)<(F.wire?F.half+4:33),hard=L.hard+(F.wire?2:0),quick=p.spd>L.fast;
  let d=0;if(sink>hard)d+=10+(sink-hard)*6;if(bank>.3)d+=10+(bank-.3)*40;if(crab>.3)d+=10+(crab-.3)*30;if(!down)d+=26+Math.max(0,p.spd-120)*.6;if(!on)d+=8;
  if(d){p.safe=0;hurt(p,d);if(p.dead)return;}
  const puff_=n=>{for(const s of[-1,1])for(let i=0;i<n;i++)SL.fx.smoke(t2.set(s*1.7+rnd(-.4,.4),-2.9,2.4+rnd(-1,3)).add(p.pos),t3.set(rnd(-3,3)+s*2,rnd(1,5),-p.spd*rnd(.05,.4)),{s0:.6,s1:rnd(3,6),life:rnd(.7,1.8),drag:2,lum:on?.8:.45,op:.42});};
  sfx.dock();shake=Math.max(shake,d?1.2:.3+sink*.05);buzz(d?90:30);puff_(phone?7:14);
  // too fast or too hard, and she leaps off the runway again; wires hold on instead
  if(!F.wire&&down&&(sink>hard||quick)){stats.bounces=(stats.bounces||0)+1;p.pos.y=F.pos.y+SL.RIDE+.7;R.look(p.q,t1.set(p.fwd.x,0,p.fwd.z).normalize().setY(.04+Math.min(.07,Math.max(0,sink-hard)*.012)).normalize());p.w.set(0,0,0);p.spd*=.95;place(p);if(stats.bounces<3)say('Tallow',quick?'Too fast. She will not settle. Slow down and hold her off.':'That was a bounce. Hold her off, or go round again.',0,true);return;}
  const soft=F.wire?2:0,off=Math.abs(x),g=!down?'belly':d||!on||stats.bounces>1?'rough':sink<=3.6+soft&&off<=5&&crab<.08&&!stats.bounces?'perfect':sink<=5.9+soft&&off<=11?'good':'firm';
  stats.land={g,sink,off,kt:Math.round(p.spd*KT)};p.snap=F.wire&&p.spd>L.fast+8;p.ground=true;roll0(F,0,down);
  say('Tallow',{perfect:'Perfect landing. I am putting that one in the log.',good:'Wheels down. Lovely landing, Petrel.',firm:'That was a firm one. You are down.',rough:'That was a firm one. You are down.',belly:'No wheels at all! Hold her straight, the crew is coming.'}[g],0,true);}
function roll0(F,hop,down){const p=player;p.mine=true;p.wait=0;p.hop=Math.max(0,hop);p.rolling=null;p.belly=!down;p.netted=p.hitWall=p.rough=false;p.yaw=Math.atan2(-p.fwd.x,-p.fwd.z);p.nose=clamp(Math.asin(clamp(p.fwd.y,-.1,.14)),.03,.14);p.mush=0;phase='rollout';auto=lane=false;$('tland').hidden=true;objective=F.wire?'Caught':'Slow down and stop on the runway';if(!stats.land)stats.land={g:'rough',sink:0,off:Math.abs(p.pos.x-F.pos.x),kt:Math.round(p.spd*KT)};rings.forEach(r=>r.mesh.visible=false);}
function snag(F){const p=player;if(p.netted)return;p.netted=true;const d=(p.spd-24)*.4;stats.land.g=stats.land.g==='belly'?'belly':'rough';stats.land.net=true;sfx.dock();shake=1.2;if(d>0){p.safe=0;hurt(p,d);}if(!p.dead)say('Tallow','The net has you. We will call that a landing.',0,true);}
// rolling out: you brake and you steer. Opening the throttle again is a go-around.
function rollOut(dt){const p=player,k=input(),F=berth(),x=p.pos.x-F.pos.x,z=p.pos.z-F.pos.z,on=Math.abs(x)<(F.wire?F.half+4:33)&&Math.abs(z)<505,stop=k.brake||k.thr<0,go=!F.wire&&!p.belly&&!docked&&!p.netted,dir=Math.cos(p.yaw)<0?1:-1;
  p.wait+=dt;p.hitIn=9;p.pull=false;p.wall=0;p.agl=SL.RIDE;p.boost=go&&!!k.boost&&p.ab>.02;p.thr=docked||F.wire||p.belly?0:clamp(p.thr+k.thr*dt*.65,0,1);p.brk=stop?1:Math.max(0,(p.brk||0)-dt*4);
  if((F.wire?z<F.net:z*dir>F.net)&&p.spd>18)snag(F);if(p.dead)return;
  const a=(go?p.thr*17+(p.boost?11:0):0)-p.spd*.03-1.2-(stop||docked?15:0)-(F.wire?p.snap?20:58:0)-(p.belly?13:0)-(on||F.wire?0:7)-(p.netted?150:0);p.spd=Math.max(0,p.spd+a*dt);
  if(p.hop>0)p.hop=Math.max(0,p.hop-12*dt);
  p.yaw=wrap(p.yaw-(p.belly?.3:1)*k.x*.30*clamp(p.spd/30,0,1)/(1+p.spd*.008)*dt);if(Math.abs(k.x)<.1){const back=Math.abs(x)<34?clamp(x*.010,-.12,.12):0,to=dir>0?wrap(PI-back):back;p.yaw=wrap(p.yaw+wrap(to-p.yaw)*Math.min(1,dt*1.6));}const lift=go&&p.spd>68&&k.y>.25&&(p.thr>.45||p.boost);p.nose+=((lift?.2:0)-p.nose)*Math.min(1,dt*(lift?2.6:1.5));
  p.pos.x+=(-Math.sin(p.yaw)*p.spd+F.vel.x)*dt;p.pos.z+=(-Math.cos(p.yaw)*p.spd+F.vel.z)*dt;
  // edges: catwalk nets on the ship, walls in the hangar, a fence and buildings beside a runway
  {const nx=p.pos.x-F.pos.x,nz=p.pos.z-F.pos.z,lim=F.wire?F.half+(F.roof?2:-1):0,out=F.wire?Math.abs(nx)>lim:nx>33||nx<-172||nx<-38&&nz>286&&nz<486;if(out){if(!p.hitWall){p.hitWall=true;stats.land.g=p.belly?'belly':'rough';p.safe=0;hurt(p,6+p.spd*.3);sfx.hit();shake=1.2;if(p.dead)return;}p.spd*=Math.exp(-dt*7);if(F.wire)p.pos.x=F.pos.x+Math.sign(nx)*lim;else{p.pos.x-=(-Math.sin(p.yaw)*p.spd)*dt;p.pos.z-=(-Math.cos(p.yaw)*p.spd)*dt;}}}
  if(!on&&!F.wire&&p.spd>6){p.rough=true;if(stats.land.g!=='belly')stats.land.g='rough';stats.land.grass=true;shake=Math.max(shake,.4);if(Math.random()<dt*40)SL.fx.smoke(t2.set(rnd(-2,2),-2.8,rnd(1,5)).add(p.pos),t3.set(rnd(-3,3),rnd(2,6),0),{s0:.8,s1:rnd(3,7),life:rnd(.8,2),drag:1.6,lum:.4,op:.4});if((p.jolt=(p.jolt||0)+dt)>.5&&p.spd>28){p.jolt=0;p.safe=0;hurt(p,2.5);if(p.dead)return;}}
  if(p.belly&&p.spd>8)for(let i=0;i<3;i++){ball(vv,2,14).addScaledVector(p.vel,.7);vv.y=Math.abs(vv.y);SL.fx.spark(t2.set(rnd(-.8,.8),-1.2,rnd(-3,4)).applyQuaternion(p.q).add(p.pos),vv,rnd(.2,.6),2,.05,1.1);}
  p.pos.y=F.pos.y+SL.RIDE-(p.belly?1.75:0)+p.hop+Math.sin(p.nose)*2.35;p.q.setFromEuler(new T.Euler(p.nose,p.yaw,0,'YXZ'));place(p);p.vel.copy(p.fwd).multiplyScalar(p.spd);p.mach=p.spd/340;p.load=0;p.old.copy(p.fwd);p.burnt=false;p.safe=Math.max(p.safe,.2);
  if(p.spd>20&&Math.random()<dt*p.spd*.12)shake=Math.max(shake,.10);
  if(lift&&p.nose>.12){p.ground=p.mine=false;p.climb=1.6;p.rz=undefined;R.look(p.q,t1.set(-Math.sin(p.yaw),.14,-Math.cos(p.yaw)).normalize());p.w.set(0,0,0);place(p);phase='recover';stats.land=null;stats.bounces=0;ringN=0;rings.forEach(r=>{r.done=false;r.mesh.visible=true;});objective=mission.free?freeText():homeText();$('tland').hidden=false;say('Tallow','Round again, then. No hurry.',0,true);return;}
  if(phase==='rollout'&&p.spd<3){phase='docked';docked=true;endT=1.7;sfx.ping(523,4);objective=F.roof?'Aboard Longshore':'Down and safe';stats.auto=false;stats.off=stats.land.off;score+=(stats.land.pts=stats.again?60:{perfect:450,good:330,firm:240,rough:120,belly:60}[stats.land.g]);}
  if(edge.view)view=(view+1)%3;}
// lost on the way in: another go from three kilometers out, rather than the whole sortie again
function again(full){const F=berth(),old=player,hp=old.max;if(!old.dead)strip(old);SLIP.step(0);for(const s of['menu','pause','debrief','loading'])$(s).hidden=true;$('fade').style.opacity=0;old.dead=true;scene.remove(old.mesh);let y=F.pos.y+SL.RIDE+3000*F.slope;const z=F.pos.z+F.td+3000;for(let d=0;d<=3000;d+=150)y=Math.max(y,heightAt(F.pos.x,z-d)+150-(3000-d)*.0);
  setupPlayer(new V(F.pos.x,Math.min(y,F.pos.y+700),z));if(mission.canyon&&bay.plain())player.mesh.geometry=G.petrelDesert;player.spd=140;player.thr=.4;player.hp=hp*(full===1||drill?1:.6);player.wheels=false;crafts=crafts.filter(c=>c!==old);
  stats.again=(stats.again||0)+1;stats.land=null;stats.bounces=0;phase='recover';docked=false;endT=0;intro=0;slowmo=0;shot=null;view=0;ringN=0;if(!rings.length)hoops();rings.forEach(r=>{r.done=false;r.mesh.visible=true;});for(const k in key)key[k]=false;for(const k in edge)edge[k]=false;tx=ty=0;
  state='fly';$('touch').hidden=!touchy;$('tland').hidden=false;padT='';objective=mission.free?freeText():homeText();sfx.init();sfx.hold(false);sfx.mood=1;$('dnext').blur();}
function landTalk(p){const F=berth(),L=LIM[opt.diff],x=p.pos.x-F.pos.x,dz=p.pos.z-F.pos.z-F.td,h=p.pos.y-F.pos.y-SL.RIDE,ax=Math.abs(x),sink=-p.vel.y,OK='#9fe8d8';
  if(phase==='rollout'||phase==='docked')return p.netted?['IN THE NET',GOLD]:p.belly?['NO WHEELS, SLIDING',PINK]:F.wire?['CAUGHT THE WIRE',OK]:Math.abs(x)>33?['OFF THE RUNWAY',PINK]:phase==='docked'?null:p.brk>.5?['BRAKING',OK]:['BRAKE'+(touchy?': HOLD SLOWER':': HOLD '+binds.name('brake').toUpperCase()),GOLD];
  if(!(dz>-800&&dz<2700&&p.fwd.z<-.55&&ax<70+Math.max(0,dz)*.36)||dz<0&&F.wire)return null;
  if(!p.wheels&&dz<1900)return['WHEELS ARE UP'+KEY('dock'),PINK];if(p.gear.k>.6&&p.spd<L.slow+2)return['TOO SLOW'+KEY('thrU'),PINK];if(dz<1300&&p.spd>L.fast)return['TOO FAST'+KEY('thrD'),PINK];
  if(dz>220){const q=h/dz/F.slope;if(q<.5)return['TOO LOW',PINK];if(ax>15+dz*.05)return[x<0?'LEFT OF THE LINE':'RIGHT OF THE LINE',GOLD];if(q>1.6)return['TOO HIGH',GOLD];}
  else if(!F.wire&&h<16&&sink>4.4)return['EASE THE NOSE UP',GOLD];if(dz<-440)return['TOO LONG, GO ROUND',PINK];if(dz<-60&&h>1.2)return['LET HER SETTLE',GOLD];return dz<2300?['ON THE LINE',OK]:null;}
function landHud(p,sm_,cx){const F=berth(),L=LIM[opt.diff],c=landTalk(p),dz=p.pos.z-F.pos.z-F.td;
  if(phase==='recover'&&rings.length){const r=rings[ringN],round=p.fwd.z>-.3||p.pos.z<F.pos.z+F.td+60,q=round?F.at(t1,p.pos.x<F.pos.x?-500:500,300,F.td+3000):r?r.mesh.position:F.at(t1,0,3,F.td);mark(q,GOLD,(round?'Turn in here ':r?'Ring ':F.roof?'Hangar ':F.wire?'Flight deck ':'Runway ')+(q.distanceTo(p.pos)/1000).toFixed(1)+' km',46,true);
    if(!c&&(!mission.free||q.distanceTo(p.pos)<2600)){FN(sm_?10:12);text(round?'Fly out behind '+(F.roof?'the airship':F.wire?'the ship':'the runway')+', then turn north to face the rings':'Follow the rings down. Wheels down, and slow to about 140 knots',cx,H*.26+24,GOLD,'center');}}
  if(c){FN(sm_?13:16,700);text(c[0],cx,H*.26+24,c[1],'center');}
  if(phase==='recover'&&!p.wheels&&(dz>2700||dz<-500))return;
  // speed, sink and wheels, close to the sight line
  const kt=Math.round(p.spd*KT),fpm=Math.max(0,Math.round(-p.vel.y*FT*60/50)*50),y=sm_?H<480?66:H*.26-15:78,w=sm_?86:112,wh=p.gear.k>.95?'DOWN':p.gear.k<.05?'UP':'MOVING';
  [['SPEED',kt+' kt',p.spd<L.slow+2&&!p.ground?PINK:p.spd>L.fast?GOLD:'#9fe8d8'],['SINK',fpm+' ft/min',!p.ground&&-p.vel.y>L.hard+(F.wire?2:0)?PINK:'#9fe8d8'],['WHEELS',p.belly?'UP':wh,wh==='DOWN'?'#9fe8d8':wh==='UP'?PINK:GOLD]].forEach(([a,b,col],i)=>{const X=cx+(i-1)*w;FN(sm_?8.5:9.5);text(a,X,y,'#a9cdc8','center');FN(sm_?11:14,700);text(b,X,y+(sm_?14:18),col,'center');});}
let briefed=-1;
const homeText=()=>{if(hand()){const F=berth();return(F.roof?'Land aboard Longshore':'Land on '+F.name)+(touchy?'':'. '+binds.name('dock')+' lowers the wheels');}const to=field&&mission.to==='field'?field.name:'Longshore';return touchy?'Return to '+to+'. Tap Land, or fly the rings in':'Return to '+to+'. Press '+binds.name('dock')+' to land, or fly the rings in';},freeText=()=>hand()?'Free flight. Land when you like'+(touchy?'':'. '+binds.name('dock')+' lowers the wheels'):touchy?'Free flight. Tap Land when you want to finish':'Free flight. Press '+binds.name('dock')+' when you want to land';
function recover(line,who){if(phase==='recover')return;phase='recover';msgs.length=0;objective=homeText();$('tland').hidden=false;sfx.mood=1;player.wheels=false;player.rz=undefined;say(who||'Tallow',line||(hand()?'Sky is clear, and the hangar door is open. Wheels down, nice and slow, and bring her in yourself.':'Sky is clear. Longshore has the hangar door open. Fly the rings, or give me the controls and I will land her for you.'));hoops();}
function hoops(){
  [2300,1650,1050,520].forEach((z,i)=>{const r=new T.Mesh(new T.TorusGeometry(140-i*15,3.6,5,32),new T.MeshBasicMaterial({color:SL.lin('#ffb81f').multiplyScalar(1.7/SL.world.exposure),transparent:true}));r.renderOrder=6;scene.add(r);rings.push({mesh:r,z:150+z,r:140-i*15,done:false});});ringN=0;}

/* ---------- sorties ---------- */
function wave(list,line){for(const s of list)spawn(...s);if(line)say('Tallow',line);}
function ahead(type,n,dist,spread,y,extra){const f=player.fwd.clone().setY(0).normalize(),r=new V(-f.z,0,f.x);let c=player.pos.clone().addScaledVector(f,dist);
  if(Math.hypot(c.x,c.z)>7600)c=new V(rnd(-1500,1500),0,rnd(-1500,1500));
  return Array.from({length:n},(_,i)=>{const x=c.x+r.x*(i-(n-1)/2)*spread,z=c.z+r.z*(i-(n-1)/2)*spread;return spawn(type,1,x,Math.max(y+rnd(-120,120),heightAt(x,z)+260),z,player.pos.x-x,player.pos.z-z,extra);});}
const MISSIONS=[
{name:'Morning Sounding',sid:0,hour:'06:40',par:1300,brief:'Raiders are after our weather balloons. Take off, stop the thieves, and catch any pod they drop. Then bring the Petrel back to the runway.',seed:11,mist:.95,land:.02,relief:1050,snow:560,waves:.7,dust:1.3,haze:2.3,E:[21,21,21],clouds:52,cloudY:[1150,2100],sunDir:[.34,.155,-1],halo:1,grade:[1.02,1,.98],tender:[900,1000,4200],clear:[[900,2400,900,9600]],field:[900,3500],turf:'green',from:'field',to:'field',
 colors:{cG1:'#47682f',cG2:'#8f9a52',cR1:'#4d423b',cR2:'#a08d7a',cD:'#dcc698',cDeep:'#0b4453',cShal:'#46b3a4'},
 /* what happens is in sorties.js */},
{name:'The Long Convoy',sid:1,hour:'13:15',par:2300,brief:'Three weather barges are crossing open water to Gannet Field. Keep the Herons off them, and bring every one of them safely to the runway.',seed:29,mist:.35,fog:.8,land:-.05,relief:980,snow:330,waves:1,dust:.8,haze:2.2,E:[21,21,21],clouds:80,cloudY:[1250,2600],sunDir:[-.8,.72,-.5],halo:.4,grade:[.98,1,1.03],tender:[1200,1000,4900],clear:[[1200,3000,1200,9600],[-300,2600,-2000,-5600]],field:[-1500,-2600],turf:'green',to:'field',
 colors:{cG1:'#4a5f3c',cG2:'#808a5e',cR1:'#454850',cR2:'#8b8f96',cD:'#cfc6ac',cDeep:'#08334f',cShal:'#3f9fae'},
 /* what happens is in sorties.js */},
{name:'Under the Glass',sid:2,hour:'16:05',par:2100,brief:'Six raider towers are listening to our stations. Photograph every one, and find out what they are talking to. Stay under 1,700 ft or their launchers will see you.',seed:46,mist:1.5,fog:1.15,land:.05,relief:900,snow:760,waves:.8,dust:2.6,haze:2.6,E:[17,18.5,19],exp:.95,clouds:96,cloudY:[1000,1500],sunDir:[.7,.42,.4],halo:.2,grade:[.97,1.02,.98],tender:[-600,1250,4700],clear:[[-600,3300,-600,9600]],
 colors:{cG1:'#3f5a2c',cG2:'#6f7c43',cR1:'#3d3b38',cR2:'#7f7a70',cD:'#b9ac86',cDeep:'#0c3a40',cShal:'#4a9384'},
 /* what happens is in sorties.js */},
{name:'Streetlight Run',sid:5,hour:'19:20',par:2300,brief:'Raiders have bolted siphons to the rooftops of Halyard. Clear them, then run down the thief who flees between the towers.',seed:94,mist:.7,fog:1.1,land:-.01,relief:1000,snow:560,waves:.6,dust:1.5,haze:2.1,E:[21,17,20],exp:.78,night:1.1,stars:.12,clouds:46,cloudY:[1300,2300],cloudTint:[1,.93,1.02],sunDir:[-.72,.085,-.7],halo:.35,grade:[1.02,.97,1.06],tender:[0,820,3000],field:[700,3000],turf:'dusk',to:'field',cityAt:[0,-1408],cityDense:.24,clear:[[0,1500,0,7600],[0,-1408,0,-1408]],
 colors:{cG1:'#3d5530',cG2:'#7d8450',cR1:'#453d42',cR2:'#93847f',cD:'#cdb894',cDeep:'#0a2c40',cShal:'#3a8f92'},
 begin(){this.w=1;this.t=0;const pick=[];for(const r of SL.city.roofs)if(pick.length<4&&r.y>95&&pick.every(q=>Math.hypot(q.x-r.x,q.z-r.z)>190))pick.push(r);for(const r of pick)spawn('tower',1,r.x,r.y,r.z,Math.sin(r.x),1,{roof:true});this.n=pick.length;
  wing();objective='Clear the rooftops';say('Tallow','That is Halyard ahead. Raiders have bolted siphons to the tallest roofs, and the whole city is losing its storm warnings.');say('Bracken','The gaps between those towers are wider than they look. Stay above the low roofs and you will be fine.');
  after(4,()=>{const c=SL.world.city;for(const s of[-1,1])spawn('magpie',1,c[0]+s*420,470,c[1]-500,-s,.6);});},
 tick(dt){if(phase!=='fight')return;const f=foes(),left=f.filter(c=>c.type==='tower').length;
  if(this.w===1){objective='Clear the rooftops ('+(this.n-left)+' of '+this.n+')';if(!left&&time>5){this.w=2;this.t={Breeze:160,Gale:130,Hurricane:105}[opt.diff];const c=SL.world.city;ace=spawn('jackdaw',1,c[0]+(player.pos.x>c[0]?-1:1)*520,120,c[1],0,-1,{fl:2});target=ace;lock=0;
    say('Tallow','Someone is running. A Jackdaw, down between the buildings, with every warning they stole.');say('Bracken','Towers will block your lock. Get in behind it and use guns, or catch it on a straight.');}}
  else if(this.w===2){this.t-=dt;const s=Math.max(0,Math.ceil(this.t));objective='Catch the Jackdaw  '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
    if(ace.dead){this.w=3;const c=SL.world.city;say('Tallow','Got it! The data is ours again. But that was bait. Three Magpies, right behind you!',0,true);for(const m of ahead('magpie',3,-1150,230,Math.max(420,player.pos.y+60)))m.skill=opt.diff==='Breeze'?1:2;objective='Shake them off your tail';}
    else if(this.t<=0)fail('The Jackdaw got away','It slipped out over the harbour with the stolen warnings. Cut across its circle instead of following it round.');}
  else if(!f.length)recover('Halyard is safe, and every light is still on. The city has switched on its own runway for you. Go and say hello.');}},
{name:'The Narrows',sid:6,canyon:true,hour:'16:50',par:2400,brief:'Shrikes are running stolen storm cores up the desert canyon. Go in after them, and stay below the rim.',seed:21,mist:.5,fog:1.5,land:.2,relief:900,snow:5000,waves:.35,dust:2.1,haze:1.9,E:[22,20.5,18.5],exp:1.02,clouds:26,cloudY:[1700,2600],sunDir:[-.5,.7,-.75],halo:.3,grade:[1.05,1,.94],tender:[300,820,-5200],clear:[],colors:{cG1:'#ab8566',cG2:'#cfb08c',cR1:'#7a4030',cR2:'#c07a52',cS:'#d8b48c',cD:'#cfa377',cDeep:'#273a34',cShal:'#667560'},
  begin(){this.w=1;this.over=0;this.told=false;this.bombed=this.late=this.more=false;this.ps=0;this.arch=new Set();const C=SL.canyon;this.b=[0,1].map(i=>{const s=-7470+i*150;return spawn('shrike',1,C.ctr(s),74+i*34,-s,C.ctr(s+90)-C.ctr(s),-90,{slot:i,fl:2,off:i?20:-20,alt:70+i*30});});target=this.b[0];objective='Stop the Shrikes';
   say('Tallow','There they are, right down on the river. Stay below the rim, Petrel. Their battery watches everything above it.');say('Bracken','You are mad, going in there. I will be up in the sunshine if you need me.');},
  tick(dt){const p=player,C=SL.canyon,left=this.b.filter(c=>!c.dead),s=-p.pos.z;
   // flying under a stone arch is worth doing
   for(const a of C.ARCHES)if(this.ps<a.s&&s>=a.s&&!this.arch.has(a.s)&&p.pos.y<a.h&&Math.abs(p.pos.x-C.ctr(a.s))<a.w){this.arch.add(a.s);score+=75;pops.push({p:p.pos.clone().addScaledVector(p.vel,.7),t:1.6,s:'UNDER THE ARCH +75'});sfx.ping(620,3);}this.ps=s;
   if(phase!=='fight'){this.seen=false;return;}
   // the second pair dives in over the rim once the first is down, or halfway up
   if(!this.more&&(!left.length&&time>4||s>-300)){this.more=true;this.w=Math.max(this.w,3);for(let i=0;i<2;i++){const q=s+820+i*190;this.b.push(spawn('shrike',1,C.ctr(q),C.TOP+90+i*50,-q,C.ctr(q+90)-C.ctr(q),-90,{slot:i,fl:2,off:i?22:-22,alt:80+i*30,ot:3}));}say('Tallow','Two more, diving in over the rim. They have the last of the cores.',0,true);return;}
   if(!left.length){recover('Every storm core is safe. Climb out of there and come home to Longshore.');return;}
   const far=Math.max(...left.map(c=>-c.pos.z));objective='Stop the Shrikes ('+(this.b.length-left.length)+' of 4), '+Math.max(0,(7650-far)/1000).toFixed(1)+' km left';
   if(!this.told&&s>C.ARCHES[0].s-1250){this.told=true;say('Tallow','Stone arch ahead. Go under it, not over.');}
   if(this.more&&this.w<4&&left.length===1&&time>8){this.w=4;say('Tallow','One left, running flat out for the end of the canyon.',0,true);}
   if(far>4600&&!this.late){this.late=true;say('Tallow','They are nearly out of the canyon. Finish it now.',0,true);}
   if(far>7650){this.late=false;fail('The Shrikes got away','They reached the open desert with the storm cores. Use full throttle to close the gap, and fire when the canyon runs straight.');return;}
   this.seen=p.pos.y>C.TOP+35;if(this.seen){this.over+=dt;if(this.over>3.2){this.over=-5;const x=p.pos.x+(Math.random()<.5?-1:1)*1500,z=p.pos.z-1100;fireMissile({type:'tower',team:1,pos:new V(x,landAt(x,z),z),vel:new V()},p);say('Tallow','You are over the rim and their battery sees you. Get back down!',0,true);}}else this.over=Math.min(this.over,.5);}},
{name:'Eyewall',sid:3,hour:'23:50',par:3000,brief:'The engine is in the eye of the storm, and Ragwing is guarding the way in. Get past that jet and you can reach it. Nobody else is close enough to try.',seed:73,land:0,relief:1150,snow:480,waves:1.7,dust:2.2,haze:2,E:[9,10,17],exp:.36,fog:.55,mist:.35,night:1.35,stars:.05,clouds:100,cloudY:[1300,2700],cloudTint:[.8,.78,1],sunDir:[-.3,.5,-1],halo:.7,storm:true,grade:[.94,.95,1.12],tender:[0,1050,4700],clear:[[0,2700,0,9600]],
 colors:{cG1:'#33472f',cG2:'#5b6447',cR1:'#35333c',cR2:'#77747f',cD:'#9d957f',cDeep:'#06182c',cShal:'#22606c'},
 begin(){objective='Find Ragwing';this.w=1;this.sorry=this.dk=false;wing();say('Tallow','Winds at force eleven and rising. Ragwing is in there with four of the flock.');say('Bracken','Never flown in anything like this. After you.');after(2,()=>ahead('magpie',4,3400,420,1100));},
 tick(dt){if(phase!=='fight')return;
  // halfway through, Ragwing switches everything off: no marker and no lock, except when lightning or a flare gives the jet away
  if(this.w>=2&&ace&&!ace.dead){if(!this.dk&&ace.hp<ace.max*.68){this.dk=true;ace.dark=true;ace.seen=.8;lock=0;say('Ragwing','Lights out, then. Can you fly by lightning, little bird?',0,true);say('Tallow','I have lost that jet on the scope. Watch for the lightning, and shoot when you see it.');}
   if(ace.dark){nextBolt=Math.min(nextBolt,2.6);const lit=lightning>.3||ace.pos.distanceTo(player.pos)<360||ace.burst>0||flares.some(f=>f.pos.distanceTo(ace.pos)<900);ace.seen=lit?1.6:Math.max(0,ace.seen-dt);if(ace.hp<ace.max*.3){ace.dark=false;say('Bracken','It is on fire, and that is as good as a lamp. Finish it!',0,true);}}}
  if(this.w===1&&time>6&&foes().length<=1){this.w=2;ace=ahead('ragwing',1,3200,0,1300)[0];objective='Bring down Ragwing';say('Ragwing','So she sent you. Of course she did. She never did come herself.');}
  if(this.w===2&&ace&&ace.hp<ace.max*.78&&!this.sorry){this.sorry=true;say('Tallow','Linnet, it is Tallow. I heard her. I heard every word, and I left her there. I am sorry.',0,true);say('Ragwing','Twelve years. You could have said that on any day, in twelve years.');}
  if(this.w===2&&ace&&ace.hp<ace.max*.5){this.w=3;ahead('magpie',2,2600,500,1300);say('Ragwing','Flock, to me. This one bites.');}
  if(this.w>=2&&ace&&ace.dead&&!foes().length)recover('Ragwing is down. The storm is not. Longshore is rolling, so take your time.');}},
{name:'Clear Air',sid:4,lift:8,hour:'Free flight',par:1,free:true,brief:'No raiders and no clock. Thread the city towers, run the valleys, break the sound barrier. Land whenever you like.',seed:58,mist:.8,land:.04,relief:1200,snow:520,waves:.6,dust:1,haze:2.4,E:[21,21,21],clouds:58,cloudY:[1300,2300],sunDir:[-.75,.2,-.8],halo:.8,grade:[1.02,1,.97],tender:[0,1000,3200],clear:[[0,1600,0,8600]],field:[300,3700],turf:'green',from:'field',to:'field',
 colors:{cG1:'#40652c',cG2:'#939a4e',cR1:'#4f4139',cR2:'#a5907b',cD:'#dfca9c',cDeep:'#0a4258',cShal:'#48b7a8'},
 begin(){wing();recover('The sky is yours, Petrel. The city is marked on your display, and the runway will be here when you are done.');objective=freeText();},
 tick(){}}
];
// the other lands, see levels.js. They reach the game through this one object.
let extras=[];
const LG={get six(){return tactics.six;},ally:()=>crafts.find(c=>c.ally&&c.label==='Bracken'),move:(c,m)=>tactics.start(c,m),seat(q,dx,dz,spd){const p=player;p.pos.set(...q);R.look(p.q,t1.set(dx,0,dz).normalize());p.w.set(0,0,0);p.spd=spd;p.rolling=null;p.safe=Math.max(p.safe,1.5);p.climb=0;p.m=p.mMax;p.ab=1;place(p);p.vel.copy(p.fwd).multiplyScalar(spd);p.old.copy(p.fwd);camQ.copy(p.q);cut=true;},fade(f){$('fade').style.opacity=1;after(.55,()=>{f();$('fade').style.opacity=0;});},get field(){return field;},deck:f=>{field=f;},key:k=>binds.name(k),cue:s=>{cue=s;},raid:(h,m)=>raid(h,m),launch:()=>sfx.clunk(),race:{start:()=>reel.race.begin(),step:t=>reel.race.step(t),end:t=>reel.race.end(t)},dock:()=>sfx.dock(),voice:k=>sfx.say(k,true),snap(){sfx.ping(1500,2);shake=Math.max(shake,.08);const f=$('flash');f.style.opacity=calm?0:.55;after(.09,()=>{f.style.opacity=0;});},get T(){return tender;},get mercy(){return tale.mercy;},get touch(){return touchy;},get talking(){return !!radio||msgs.length>0;},mood:v=>{sfx.mood=v;},ace:c=>{ace=c;},strip:c=>strip(c),strike:(x,z)=>strike(x,z),
  // a crackling tie between two points; flicker(0) puts it out
  beam(a,b){const g=new Geo(),d=new V().subVectors(b,a),n=9,s=new V().crossVectors(d,UP).normalize(),u=new V().crossVectors(s,d).normalize(),P=[];for(let i=0;i<=n;i++){const k=i/n,j=Math.sin(k*PI)*16;P.push(new V().copy(a).addScaledVector(d,k).addScaledVector(s,rnd(-j,j)).addScaledVector(u,rnd(-j,j)));}for(let i=0;i<n;i++)for(const w of[s,u]){const q=(p,m)=>[p.x+w.x*m,p.y+w.y*m,p.z+w.z*m];g.quad(q(P[i],-1.7),q(P[i],1.7),q(P[i+1],1.7),q(P[i+1],-1.7),'#fff');}
    const m=new T.Mesh(g.done(),new T.MeshBasicMaterial({color:new T.Color(9,6.4,3).multiplyScalar(1/SL.world.exposure),transparent:true,side:T.DoubleSide,depthWrite:false}));props.push(m);scene.add(m);return{flicker(v){m.visible=v>0;m.material.opacity=v;}};}};
const API=Object.create(LG,Object.getOwnPropertyDescriptors({rnd,sm,goal:s=>{objective=s;},say,after,spawn,place,steer,lead:(a,b,o)=>lead(a,b,o),sees,shoot,hurt,boom,splash,debris,foes,wing,ahead,recover,fail,look:R.look,land:landAt,pressed:k=>!!edge[k],finish(title,text){if(state==='debrief')return;endAs={title,text};sfx.tone(0,0);win();},missile:o=>fireMissile(o,player),
  kill:(c,own)=>kill(c,own),mesh:k=>SL.ships.mesh(k,G[k])||new T.Mesh(typeof k==='string'?G[k]:k,mat),prop:m=>{props.push(m);scene.add(m);return m;},target:(c,hold)=>{if(target!==c)lock=0;target=c;if(hold)player.pick=2;},shake:v=>{shake=Math.max(shake,v);},score:v=>{score+=v;},pop:(s,p)=>pops.push({p:p.clone(),t:1.6,s}),ping:(f,n)=>sfx.ping(f,n),rumble:(p,s)=>sfx.boom(s,p),
  extra:(name,v)=>{extras.push([name,v]);score+=v;},way:(p,n,first)=>{way=p;wayName=n||'';wayFirst=!!(p&&first);},turn:(a,b)=>new Q().setFromEuler(new T.Euler(-a,0,b)),
  get P(){return player;},get time(){return time;},get phase(){return phase;},get diff(){return opt.diff;},get aim(){return DIFF[opt.diff].aim;},get help(){return opt.help;}})),L5=SL.levels(API),S5=Object.assign(SL.sorties(API),SL.school(API));
for(const m of MISSIONS)if(S5[m.sid])Object.assign(m,S5[m.sid]);
// flown in the order the story tells them, with the free flight last
{const all=[...MISSIONS,...Object.values(L5),S5[15],S5[16],S5[17],S5[18]];MISSIONS.length=0;for(const id of SL.STORY.ORDER)MISSIONS.push(all.find(m=>m.sid===id));MISSIONS.push(all.find(m=>m.sid===4));}
const MODES=SL.modes(API,MISSIONS),FREE=MISSIONS.length-1;MISSIONS.push(MODES.daily(new Date()),MODES.endless);{const X=SL.flights(API),K=SL.flock(API,MODES.of);MISSIONS.push(X[19],X[20],X[21],K[22],K[23],K[24]);}
const idOf=m=>m.key||m.sid;
function raid(h,m){const b=mission.b.find(b=>!b.dead)||player,a=rnd(-.7,.7)+PI;for(let i=0;i<h;i++){const x=b.pos.x+Math.sin(a)*4300+i*190,z=b.pos.z+Math.cos(a)*4300;spawn('heron',1,x,b.pos.y+80+i*50,z,b.pos.x-x,b.pos.z-z);}
  for(let i=0;i<m;i++){const x=b.pos.x+Math.sin(a)*3700+(i-1)*260,z=b.pos.z+Math.cos(a)*3700;spawn('magpie',1,x,b.pos.y+260,z,b.pos.x-x,b.pos.z-z);}}
function wing(){spawn('petrel',0,player.pos.x+60,player.pos.y+10,player.pos.z+50,0,-1,{ally:true,label:'Bracken',hp:1e9,max:1e9});}

/* ---------- combat ---------- */
let tick_=0,tickBig=false; // four short strokes on the sight when a shot of yours connects
function hurt(c,d,own){if(c===player&&opt.help==='Full')d*=.7;
  if(c.dead||(c===player&&(c.safe>0||docked||state!=='fly')))return;
  if(mission.mock&&phase!=='recover'){if(!c.hid&&mission.tag)mission.tag(c,d,own);return;} // paint, not bullets
  if(c.ally||c.hid||c.type==='skua')return;if(c===player){d*=DIFF[opt.diff].dmg*(opt.help==='Full'?.7:1);c.calm=0;shake=Math.min(1.4,shake+d*.05);buzz(Math.min(120,20+d*6));$('hurt').style.opacity=clamp(d/18,.25,.9);sfx.hit();}
  c.hp-=d;if(c.def.jets&&c.hp>0){SL.damage.hit(c,hitAt||t1.copy(c.pos).add(ball(vv,6,11)),d,c===player?shed:null);if(c===player){const k=clamp((.62-c.hp/c.max)*2.1,0,1);if(k>0){if(!c.ownGlass){c.ownGlass=true;c.glass.material=SL.glassMaterial();}c.glass.material.crack.value=Math.max(c.glass.material.crack.value,.25+.75*k);}}}if(own){tick_=.16;tickBig=d>30;}if(c.hp<=0){tickBig=true;kill(c,own);}}
// a piece of the aircraft comes away and tumbles behind it
let hitAt=null;function shed(p,r){const col=[ '#e8eeea','#17616c','#a3a9ab'],FX=SL.fx,floor=Math.max(0,landAt(p.x,p.z));for(let i=0;i<14;i++){ball(vv,5,26).addScaledVector(player.vel,.72);FX.chunk(p,vv,rnd(.18,.62)*r,rockC.set(col[i%3]).convertSRGBToLinear(),rnd(1.6,3.6),floor);}for(let i=0;i<26;i++){ball(vv,12,60).addScaledVector(player.vel,.75);FX.spark(p,vv,rnd(.2,.7),2,.05,1);}FX.fireball(p,.28,player.vel);shake=Math.max(shake,.9);sfx.hit();}
const SKIN={razorbill:['#1b1a20','#e8e4e0','#3d3c45'],relay:['#6b6f78','#dc2260','#3a3d44'],lock:['#b98a4a','#221f29','#d3cbbd'],heart:['#ffd08a','#6d6776'],jammer:['#dc2260','#221f29'],mine:['#221f29','#dc2260'],charge:['#e8581c','#d3cbbd'],rig:['#3b3842','#d3cbbd','#dc2260'],flak:['#34313c','#221f29'],loco:['#221f29','#e8581c','#5b5563'],wagon:['#d3cbbd','#221f29'],guncar:['#3b3745','#dc2260'],pod:['#221f29','#dc2260'],turret:['#221f29','#6d6776'],core:['#ffd08a','#6d6776'],magpie:['#1a1723','#e6e2ea','#dc2260'],heron:['#332c45','#cbc1d4'],ragwing:['#a5102f','#201019','#eaa6b4'],jackdaw:['#8b82a6','#25222f'],shrike:['#1b1a20','#3d3c45','#e8581c'],petrel:['#e8eeea','#17616c','#a3a9ab'],tower:['#6b6f78','#3a3d44'],barge:['#9aa3a0','#59646a']};
function chips(c,p,dir,s){const FX=SL.fx,col=SKIN[c.type]||SKIN.petrel,floor=Math.max(0,landAt(p.x,p.z)),k=phone?.5:1;t4.copy(dir).normalize();
  for(let i=0;i<7*s*k;i++){ball(vv,20,95).addScaledVector(t4,-rnd(10,60)).addScaledVector(c.vel,.8);FX.spark(p,vv,rnd(.12,.45),rnd(1.5,3),rnd(.03,.08),rnd(.8,1.15));}
  for(let i=0;i<2*s*k;i++){ball(vv,6,34).addScaledVector(c.vel,.72);FX.chunk(p,vv,rnd(.12,.34)*(s>3?1.9:1),rockC.set(col[Math.floor(Math.random()*col.length)]).convertSRGBToLinear(),rnd(1,3.2),floor);}}
function kill(c,own){chips(c,t3.copy(c.pos),c.vel,9);if(own&&c.team===1&&opt.cine&&!calm&&state==='fly'&&(c.type==='ragwing'||c.type==='jackdaw'||!foes().some(f=>f!==c)))slowmo=1.25; // the last or biggest one gets its moment
  c.dead=true;strip(c);boom(c.pos,c.def.big||(c.type==='magpie'?1.2:c.type==='petrel'?1.4:2.2));
  if(c===player){c.lost=hand()&&(phase==='recover'||phase==='rollout')&&!foes().length&&!mission.free;endT=2.6;state='down';sfx.tone(0,0);return;}
  if(c.team===1){stats.kills++;const p=own?c.def.pts:Math.round(c.def.pts/2);if(own&&c.def.jets&&c.def.jets.length)reel.kill(c,c.def.pts);score+=p;pops.push({p:c.pos.clone(),t:1.6,s:'+'+p});if(own){sfx.ping(660,2);if(!radio&&!msgs.length&&Math.random()<.5&&!(mission.eye&&tale.mercy))say('Bracken',['Good hit.','That one is swimming.','Clean shot, Petrel.','One less bird on the wire.'][Math.floor(Math.random()*4)],2);}}
  else if(c.type==='barge')say('Tallow','We have lost '+c.label+'.');}
/* ---------- missiles ---------- */
// The rail lets go, the missile falls clear, then the motor lights. It burns for a couple of seconds and coasts on what speed it
// has left, so range, hard turns and climbing all cost it. Steering is proportional navigation: turn in step with the way the
// line of sight to the target swings, which flies a collision course instead of a tail chase.
let ghosts=[],queue=[];
const SPEC=[{push:430,burn:2.1,turn:2.5,drag:.00024,life:9,lum:.9},{push:250,burn:1.7,turn:1.12,drag:.00036,life:9,lum:.5}];
function fireMissile(from,tgt){
  const me=from===player,up=from.type==='tower',s=SPEC[from.team],q=up?R.look(new Q(),t1.subVectors(tgt.pos,from.pos).setY(0).normalize().setY(1.15).normalize()):from.q.clone(),at=me?new V(...player.seats[player.m]):new V(0,up?62:-1.6,0),mesh=new T.Mesh(G.missile,mat);
  const m={s,pos:up?from.pos.clone().add(at):at.applyQuaternion(q).add(from.pos),vel:up?new V(0,0,-38).applyQuaternion(q):from.vel.clone().add(t1.set(0,-8.5,0).applyQuaternion(q)),q,dir:new V(0,0,-1).applyQuaternion(q),tgt,team:from.team,own:me,t:0,ign:up?.02:.36,life:s.life,mesh,trail:0,seek:0,w:new V(),roll:0,mach:0,cone:SL.vaporCone(),
    tips:[-1,1].map(k=>({at:new V(.62*k*.7,.62*.7*k,1.9),v:new SL.Vortex(scene)}))};
  m.plume=SL.plume(0,0,2.28,.34);m.plume.children[0].material.uniforms.uTintP.value.set(1.35,1,.62);m.plume.visible=false;m.cone.scale.setScalar(.2);mesh.add(m.plume,m.cone);mesh.position.copy(m.pos);mesh.quaternion.copy(q);scene.add(mesh);missiles.push(m);if(me)sfx.clunk();return m;}
// A seeker cannot see through a mountain or a building.
function sees(a,b,up){const n=18,by=b.y+(up||0);for(let i=1;i<n;i++){const k=i/n;if(heightAt(lerp(a.x,b.x,k),lerp(a.z,b.z,k))>lerp(a.y,by,k)+4||SL.canyon.on&&SL.canyon.rock(lerp(a.x,b.x,k),lerp(a.y,by,k),lerp(a.z,b.z,k)))return false;}return true;}
// A heat seeker follows whatever is hottest near the middle of its view. An afterburner outshines a flare.
const reject={Breeze:1,Gale:.8,Hurricane:.6};
function heatSeek(m){
  const on=(o,heat)=>{t1.subVectors(o.pos,m.pos);const d=t1.length(),a=Math.acos(clamp(t1.dot(m.dir)/d,-1,1));return a>.62?0:heat/(1+(a/.2)**2)*Math.min(4,(260/Math.max(d,60))**.6+.35);};
  let best=null,b=.04;if(!player.dead){t2.subVectors(player.pos,m.pos).normalize();const h=on(player,(.75+2.9*player.burn+.35*player.thr)*(.72+.5*Math.max(0,t2.dot(player.fwd))));if(h>b){b=h;best=player;}}
  for(const f of flares){const h=on(f,4.4*f.I*reject[opt.diff]);if(h>b){b=h;best=f;}}m.tgt=best;}
function stepMissiles(dt){const FX=SL.fx;
  for(const m of missiles){
    m.t+=dt;m.life-=dt;const lit=m.t>m.ign&&m.t<m.ign+m.s.burn,g=m.tgt,free=m.t<m.ign;let spd=m.vel.length();
    if(lit&&!m.hot){m.hot=true;m.plume.visible=true;const d=m.pos.distanceTo(player.pos);sfx.launch(m.pos,m.own);flashes.push({p:m.pos.clone(),t:.12,s:.12});if(m.own)shake=Math.max(shake,.35);for(let i=0;i<9;i++){ball(vv,2,13).addScaledVector(m.vel,.5);FX.smoke(m.pos,vv,{s0:.6,s1:rnd(4,7),life:rnd(1.4,2.6),drag:3,lum:m.s.lum,op:.5,heat:.9,cool:9});}}
    if(free)m.vel.y-=9.8*dt;
    else{
      // the launcher steers it until the seeker head can see its target for itself
      if(m.blind>0)m.blind-=dt;else if(m.team&&(m.seek-=dt)<=0){m.seek=.1;if(!m.eyes&&m.tgt&&!m.tgt.dead&&(m.t>3.2||t1.subVectors(m.tgt.pos,m.pos).normalize().dot(m.dir)>.9))m.eyes=true;if(m.eyes)heatSeek(m);}
      m.w.set(0,0,0);if(m.tgt&&!m.tgt.dead&&m.t>m.ign+.12){
        const tv=m.tgt.vel||t4.set(0,0,0);t1.subVectors(m.tgt.pos,m.pos);if(m.tgt.type==='tower')t1.y+=32+clamp((t1.length()-450)*.11,0,190);const d=t1.length();t2.subVectors(tv,m.vel);const close=Math.max(120,-t1.dot(t2)/d);
        m.w.crossVectors(t1,t2).multiplyScalar(4/(d*d));                                        // proportional navigation
        t3.copy(t1).addScaledVector(tv,Math.min(3,d/close)).normalize();t4.crossVectors(m.dir,t3);m.w.addScaledVector(t4,2.4); // plus a pull toward the intercept point
        m.w.addScaledVector(m.dir,-m.w.dot(m.dir));const top=m.s.turn*clamp(spd/430,.3,1.1),l=m.w.length();if(l>top)m.w.multiplyScalar(top/l);
        if(t1.dot(m.dir)/d<-.1&&d>60&&(m.eyes||m.own))m.tgt=null;}                                               // overshot: nothing left to see
      const l=m.w.length();if(l>1e-4){t4.copy(m.w).divideScalar(l);m.dir.applyAxisAngle(t4,l*dt).normalize();R.turn(m.q,t4,l*dt);}
      spd+=((lit?m.s.push:0)-m.s.drag*spd*spd-9.8*m.dir.y-26*l*l)*dt;spd=Math.max(spd,70);m.vel.copy(m.dir).multiplyScalar(spd);m.roll=1.7;R.spin(m.q,0,0,m.roll*dt,1);}
    // closest approach inside this step decides the fuse
    if(m.fool>0&&(m.fool-=dt)<=0){let b=1e9,f=null;for(const q of flares){const d=q.pos.distanceTo(m.pos);if(d<b&&t1.subVectors(q.pos,m.pos).dot(m.dir)>0){b=d;f=q;}}if(f)m.tgt=f;}
    let end=m.life<=0,hit=null;if(m.tgt&&!m.tgt.dead){t1.subVectors(m.tgt.pos,m.pos);if(m.tgt.type==='tower')t1.y+=32;t2.copy(m.vel).negate();if(m.tgt.vel)t2.add(m.tgt.vel);const k=clamp(-t1.dot(t2)/Math.max(t2.lengthSq(),1),0,dt);if(t1.addScaledVector(t2,k).length()<(m.tgt.def?m.tgt.def.r+3:9)){m.pos.addScaledVector(m.vel,k);end=true;hit=m.tgt;}}
    t3.copy(m.pos);if(!hit)m.pos.addScaledVector(m.vel,dt);
    let ground=false;if(m.pos.y<1500&&solid(m.pos))end=ground=true;
    // airframe leads its flight path a little when pulling
    const l=m.w.length();m.mesh.position.copy(m.pos);m.mesh.quaternion.copy(m.q);if(l>.01)R.turn(m.mesh.quaternion,t4.copy(m.w).divideScalar(l),Math.min(.24,l*.1));
    const now=spd/(340-m.pos.y*.0039),cross=m.hot&&now>.96&&now<1.16&&lit;m.cone.set(cross?1:0,dt);m.mach=now;m.plume.visible=lit;m.plume.set(1,1,1.5/SL.world.exposure);
    for(const t of m.tips)t.v.update(t1.copy(t.at).applyQuaternion(m.mesh.quaternion).add(m.pos),sm(.7,1.7,l)*.8,dt);
    if(lit){ // exhaust: one puff every few metres of flight, born hot
      t1.set(0,0,2.6).applyQuaternion(m.q);const step=phone?5.5:2.5,far=t3.distanceTo(m.pos);for(m.trail+=far;m.trail>=step;m.trail-=step){const k=far?clamp(m.trail/far,0,1):0;vv.copy(m.pos).lerp(t3,k).add(t1);t2.copy(m.dir).multiplyScalar(-46).add(t4.set(rnd(-3,3),rnd(-3,3),rnd(-3,3)));FX.smoke(vv,t2,{s0:.7,s1:rnd(5,8),life:rnd(4.2,6.8),drag:3.2,lum:m.s.lum*rnd(.85,1),op:.34,heat:1.1,cool:15},k*dt);}
      if(Math.random()<dt*50){ball(t2,4,20).addScaledVector(m.dir,-70);FX.spark(t4.copy(m.pos).add(t1),t2,rnd(.2,.5),2.5,.05,.9);}
      t4.copy(m.pos).add(t1);const f=rnd(.85,1.1);FX.glow(t4,3*f,4.6*f,3*f,1.5*f,.25);FX.lamp(t4,1.9*f,1,.66,.34,420);}
    if(end){if(hit&&hit.def)hurt(hit,m.team?26:(hit.type==='ragwing'?62:hit.type==='shrike'?85:92),m.own);if(hit&&!hit.def)hit.t=Math.max(hit.t,hit.l-.2);if(ground&&!hit)struck(m.pos,t2.copy(m.vel).multiplyScalar(dt),.75);boom(m.pos,hit?.85:.5,hit?m.vel.clone().multiplyScalar(.25):null);m.life=0;scene.remove(m.mesh);m.plume.children[0].material.dispose();m.cone.material.dispose();for(const t of m.tips)ghosts.push({v:t.v,p:t1.copy(t.at).applyQuaternion(m.mesh.quaternion).add(m.pos).clone(),l:3.4});}}
  missiles=missiles.filter(m=>m.life>0);for(const h of ghosts){h.l-=dt;if(h.l>0)h.v.update(h.p,0,dt);else h.v.drop();}ghosts=ghosts.filter(h=>h.l>0);}

/* ---------- flares ---------- */
// Pressed magnesium: kicked down and out of the tail in pairs, braked hard by the air, burning white for about four seconds.
function popFlares(c,n){for(let i=0;i<n;i++)queue.push({c,t:(i>>1)*.13,s:i%2?1:-1});}
function stepFlares(dt){const FX=SL.fx;
  for(const q of queue)if((q.t-=dt)<=0&&!q.c.dead){const p=q.c,pos=new V(q.s*.8,-.95,5.2).applyQuaternion(p.q).add(p.pos),vel=new V(q.s*rnd(13,21),-rnd(24,32),rnd(6,16)).applyQuaternion(p.q).add(p.vel);flares.push({pos,vel,t:0,l:rnd(3.7,4.6),I:0,e:0,seed:rnd(0,9)});if(q.s>0&&p===player)sfx.flare(pos);for(let i=0;i<5;i++){ball(vv,2,9).add(vel);FX.spark(pos,vv,rnd(.15,.35),3,.05,1);}}
  queue=queue.filter(q=>q.t>0);
  for(const f of flares){
    f.t+=dt;const v=f.vel.length();f.vel.multiplyScalar(1/(1+.0165*v*dt));f.vel.y-=9.8*dt;f.vel.x+=Math.sin(f.t*9+f.seed)*7*dt;f.vel.z+=Math.cos(f.t*8+f.seed*2)*7*dt;t3.copy(f.pos);f.pos.addScaledVector(f.vel,dt);
    const flick=.86+.09*Math.sin(f.t*61+f.seed*7)+.09*Math.sin(f.t*37+f.seed*3);f.I=sm(0,.09,f.t)*(1-sm(f.l-1.1,f.l,f.t))*flick;
    const step=phone?.045:.02;for(f.e+=dt;f.e>=step;f.e-=step){const k=clamp(f.e/dt,0,1);vv.copy(f.pos).lerp(t3,k);t2.copy(f.vel).multiplyScalar(.22).add(t4.set(rnd(-2.2,2.2),rnd(-1,3),rnd(-2.2,2.2)));FX.smoke(vv,t2,{s0:.3,s1:rnd(2.4,4.4),life:rnd(2.6,4.8),drag:2.2,lum:.9,op:.14+.3*Math.min(1,f.I+.2),heat:.62*f.I,cool:20},k*dt);}
    if(Math.random()<dt*46*f.I){ball(t2,3,15).addScaledVector(f.vel,.75);FX.spark(f.pos,t2,rnd(.45,1.2),1.6,.045,rnd(.75,1.1));}
    const I=f.I,hot=sm(.1,.6,I);FX.glow(f.pos,6.5*Math.sqrt(I)+.3,15*I,(7.5+5.5*hot)*I,(2+7.5*hot)*I,1);FX.lamp(f.pos,5.5*I,1,.84,.62,1100);
    if(f.pos.y<Math.max(0,heightAt(f.pos.x,f.pos.z))){f.t=f.l;for(let i=0;i<6;i++){ball(vv,2,9);vv.y=Math.abs(vv.y)+6;FX.smoke(f.pos,vv,{s0:1,s1:7,life:2.4,drag:2,lum:.95,op:.5});}}
    if(f.t>=f.l)f.dead=true;}
  flares=flares.filter(f=>!f.dead);}
function stepBullets(dt){let n=0;const live=crafts.filter(c=>!c.dead);
  for(let i=0;i<BN;i++){const b=bullets[i];if(b.l>0){b.l-=dt;t1.copy(b.v).multiplyScalar(dt);const L2=t1.lengthSq();
      for(const c of live){if(c.dead||c.team===b.team||c.rolling)continue;t2.subVectors(c.pos,b.p);if(c.type==='tower')t2.y+=clamp(-t2.y,0,52);const k=clamp(t2.dot(t1)/L2,0,1),r=c.def.r;t3.copy(t1).multiplyScalar(k).sub(t2);if(t3.lengthSq()<r*r){b.l=0;t3.add(c.pos);if(c!==player)puff(t3,0,0,0,.18,7,2,'#fff3b8',1,1);chips(c,t3,b.v,1);if(b.own)stats.hits++;hitAt=t3;hurt(c,b.dmg,b.own);hitAt=null;break;}}
      b.p.add(t1);if(b.l>0&&b.p.y<1500&&solid(b.p)){struck(b.p,t1,.1);b.l=0;}}
    if(b.l>0){q1.setFromUnitVectors(AZ,t3.copy(b.v).normalize());m4.compose(b.p,q1,t2.set(1,1,1));}else m4.makeScale(0,0,0);tr.setMatrixAt(i,m4);}
  tr.instanceMatrix.needsUpdate=true;}
const lead=(me,tg,out)=>{const t=me.pos.distanceTo(tg.pos)/1150;out.copy(tg.pos);if(tg.type==='tower')out.y+=30;return out.addScaledVector(tg.vel,t).addScaledVector(me.vel,-t);};

// The Jackdaw circles downtown barely above the low roofs. It feels along a fan of headings for the longest gap between
// towers, threads it, and only climbs when every way ahead is walled off.
function gap(c,a){const sx=Math.sin(a),sz=-Math.cos(a),y=c.pos.y-11;for(let d=36;d<430;d+=26){const x=c.pos.x+sx*d,z=c.pos.z+sz*d;if(heightAt(x+sz*13,z-sx*13)>y||heightAt(x-sz*13,z+sx*13)>y||heightAt(x,z)>y)return d;}return 430;}
function runner(c,dt){
  const at=SL.world.city,cur=Math.atan2(c.fwd.x,-c.fwd.z),pd=c.pos.distanceTo(player.pos);c.look=(c.look||0)-dt;
  if(c.look<=0){c.look=.09;const x=c.pos.x-at[0],z=c.pos.z-at[1],r=Math.hypot(x,z)||1,e=clamp((r-(300+150*Math.sin(time*.23+c.seed)))/170,-1,1),a0=Math.atan2(-z/r-x/r*e,-(x/r-z/r*e));let b=-1e9;
    for(let i=-8;i<=8;i++){const a=a0+i*.19,s=gap(c,a)-Math.abs(i)*17-Math.abs(wrap(a-cur))*70;if(s>b){b=s;c.way=a;}}c.front=gap(c,cur);}
  const floor=heightAt(c.pos.x,c.pos.z),want=t4.set(Math.sin(c.way),c.front<200?1.15:clamp((82-c.pos.y)*.016,-.4,.6),-Math.cos(c.way)).normalize();
  c.spd+=((pd>1300?132:pd<280?186:160)-c.spd)*Math.min(1,dt*.9);steer(c,want,c.def.turn,dt);if(c.pos.y<Math.max(floor,0)+9){c.pos.y=Math.max(floor,0)+9;c.mesh.position.copy(c.pos);}
  // it carries two loads of flares for missiles that get close
  c.wait=(c.wait||0)-dt;if(c.fl>0&&c.wait<=0)for(const m of missiles)if(m.tgt===c&&m.pos.distanceTo(c.pos)<700){c.fl--;c.wait=5;popFlares(c,6);if(Math.random()<.7)m.fool=.35;break;}
  if(c.hp<c.max*.5&&Math.random()<dt*20)SL.fx.smoke(c.pos,vv.copy(c.vel).multiplyScalar(.25),{s0:1.2,s1:rnd(9,15),life:rnd(2.4,4.2),drag:2,lum:.14,op:.55,heat:.6,cool:7});
}
// Shrikes run the canyon ahead of you. Each steers for a point further along the river, swaps side and height when you line up
// on it, ducks through the arches, and lets the gap close as it tires.
function canyonRun(c,dt){
  const C=SL.canyon,p=player,s=-c.pos.z,gap=s+p.pos.z;t1.subVectors(c.pos,p.pos);const pd=t1.length();c.aimed=pd<1400&&p.fwd.dot(t1.multiplyScalar(1/pd))>.986?c.aimed+dt:Math.max(0,c.aimed-dt*.5);c.ot=(c.ot||0)-dt;c.age=(c.age||0)+dt;
  if(c.ot<=0||c.aimed>.8){c.ot=rnd(1.5,2.8);c.aimed=0;const k=rnd(-1,1);c.off=(Math.abs(k)<.35?Math.sign(k||1)*.6:k)*46;c.alt=rnd(36,150);}
  let off=c.off,alt=c.alt;const L=clamp(c.spd*.8,100,185);for(const a of C.ARCHES)if(s>a.s-480&&s<a.s+70){off=clamp(off,-16,16);alt=a.h*.44+(c.slot?10:-8);}
  const q=s+L;let x=C.ctr(q)+off;if(heightAt(x,-q)>alt-16)x=C.ctr(q);t4.set(x-c.pos.x,alt-c.pos.y,-L).normalize();
  const hold=Math.max(c.slot?290:180,(c.slot?500:330)-c.age*2.6),v=clamp(p.spd+(hold-gap)*.2,116,{Breeze:194,Gale:206,Hurricane:214}[opt.diff]);c.spd+=(v-c.spd)*Math.min(1,dt*1.2);steer(c,t4,c.def.turn,dt);
  const g=Math.max(0,heightAt(c.pos.x,c.pos.z));if(c.pos.y<g+9){if(g<50)c.pos.y=g+9;c.pos.x+=(C.ctr(s)-c.pos.x)*Math.min(1,dt*3);c.mesh.position.copy(c.pos);}
  const calmArch=C.ARCHES.some(a=>Math.abs(s-a.s)<170);
  // bombs in pairs, tail guns between them, and forward guns if you overshoot
  c.bt2=(c.bt2===undefined?rnd(3,5)+c.slot*2.5:c.bt2)-dt;if(phase==='fight'&&!p.dead&&gap>150&&gap<980&&c.bt2<=0&&!calmArch&&c.age>4){c.bt2=rnd(4.2,7)*(opt.diff==='Hurricane'?.7:1);for(let i=0;i<(mission.w>2&&opt.diff!=='Breeze'?3:2);i++)c.drops=(c.drops||[]).concat(i*.3);}
  if(c.drops)c.drops=c.drops.filter(t=>true).map(t=>t-dt).filter(t=>{if(t>0)return true;const m=new T.Mesh(G.bomb,mat);scene.add(m);bombs.push({p:c.pos.clone().add(t1.set(0,-2.4,0)),v:c.vel.clone().multiplyScalar(.62).add(t2.set(rnd(-13,13),-36,0)),t:0,m});if(!mission.bombed){mission.bombed=true;say('Bracken','Bombs! Break left and right, and keep out of the spray.',0,true);}return false;});
  c.fire-=dt;const back=gap<-40;if(phase==='fight'&&!p.dead&&pd<900&&pd>120&&c.fire<0){c.fire=back?1.8:rnd(3.4,5.6);c.burst=back?8:6;}
  if(c.burst>0&&(c.bt=(c.bt||0)-dt)<=0){c.bt=.1;c.burst--;const a=DIFF[opt.diff].aim*1.9;lead(c,p,t1).sub(c.pos).normalize();t1.x+=rnd(-a,a);t1.y+=rnd(-a,a);if(sees(c.pos,p.pos))shoot(c,t1.normalize(),2,'#ff8a3c');}
  c.wait=(c.wait||0)-dt;if(c.fl>0&&c.wait<=0)for(const m of missiles)if(m.tgt===c&&m.pos.distanceTo(c.pos)<600){c.fl--;c.wait=4;popFlares(c,6);if(Math.random()<.75)m.fool=.3;break;}
  if(c.hp<c.max*.55&&Math.random()<dt*22)SL.fx.smoke(c.pos,vv.copy(c.vel).multiplyScalar(.25),{s0:1.2,s1:rnd(9,15),life:rnd(2.4,4.2),drag:2,lum:.14,op:.55,heat:.7,cool:7});
}
// What Bracken has been asked to do. Covering means minding your tail; drawing fire pulls everyone off you for a while.
const ORDERS={cover:['covering you','Covering you, Petrel.'],attack:['on your target','On your target.'],draw:['drawing their fire','Over here, you lot! Follow me!']};let order='cover',drawT=0,drawCool=0;
const wingman=()=>mission&&!mission.mock&&phase!=='roll'?crafts.find(c=>c.ally&&c.label==='Bracken'&&!c.run&&!c.dead):null;
function command(){const b=wingman();if(!b||phase!=='fight')return;const L_=['cover','attack','draw'];let n=L_[(L_.indexOf(order)+1)%3];if(n==='draw'&&drawCool>0){n='cover';msgs=msgs.filter(m=>!m.ord);const m={who:'Bracken',txt:'Give me a moment to get my breath back.',d:2.4,v:voiceOf('Give me a moment'),age:0,ord:true};msgs.unshift(m);}else{msgs=msgs.filter(m=>!m.ord);const t=ORDERS[n][1];msgs.unshift({who:'Bracken',txt:t,d:2.2,v:voiceOf(t),age:0,ord:true});}if(order==='draw')endDraw();order=n;if(n==='draw')drawT=15;b.tt=-1;sfx.ping(n==='attack'?760:620,2);padT='';}
function endDraw(){drawT=0;drawCool=24;for(const f of crafts)if(f.lured){f.lured=false;f.prey=null;f.tgt=null;f.tt=-1;}}
function minding(dt){drawCool=Math.max(0,drawCool-dt);if(order!=='draw')return;const b=wingman();if(!b||(drawT-=dt)<=0){endDraw();order='cover';padT='';return;}for(const f of foes())if(!f.run&&f.def.jets&&f.def.jets.length&&f.type!=='heron'&&f.type!=='jackdaw'&&f.pos.distanceTo(b.pos)<3200){f.lured=true;f.prey=b;f.tgt=b;f.tt=2;}}
function wingTarget(c){const p=player,F=foes().filter(f=>f.type!=='tower'&&f.def.spd>30&&!f.run||f.type==='heron'&&!f.hid);if(order==='attack'&&target&&!target.dead&&target.def.spd>30&&target.type!=='loco'&&target.type!=='wagon'&&target.type!=='guncar')return target;let b=order==='cover'?2600:1e9,n=null;for(const f of F){const d=order==='cover'?f.pos.distanceTo(p.pos)-(f===tactics.six?1500:0)-(f.tgt===p?400:0):f.pos.distanceTo(c.pos)+(f===target?1500:0);if(d<b){b=d;n=f;}}return n;}
function think(c,dt){
  if(c.run){c.run(c,dt);return;}
  if(c.type==='shrike'){canyonRun(c,dt);return;}
  if(c.type==='jackdaw'){runner(c,dt);return;}
  if(c.type==='tower'){const d=c.pos.distanceTo(player.pos);c.fire-=dt;if(d<(c.roof?820:1250)&&!player.dead&&phase==='fight'){if(c.fire<0){c.burst=c.roof?6:8;c.fire=c.roof?3.8:2.6;}if(c.burst>0&&(c.bt=(c.bt||0)-dt)<=0){c.bt=.09;c.burst--;const o={pos:c.pos.clone().setY(c.pos.y+58),vel:new V(),team:1};lead(o,player,t1).sub(o.pos).normalize();t1.x+=rnd(-1,1)*DIFF[opt.diff].aim;t1.y+=rnd(-1,1)*DIFF[opt.diff].aim;shoot(o,t1.normalize(),4,'#ff5c8a');}}return;}
  if(c.type==='barge'){steer(c,t4.copy(c.fwd).setY(0).normalize(),.1,dt);return;}
  if(c.skill&&tactics.fly(c,dt))return;
  c.mt-=dt;const want=new V();
  if(!c.tgt||c.tgt.dead||c.tt<0){c.tt=5;
    if(c.team===0){c.tgt=wingTarget(c);c.tt=order==='cover'?2:5;}
    else if(c.type==='heron')c.tgt=crafts.filter(b=>b.type==='barge'&&!b.dead).sort((a,b)=>a.pos.distanceTo(c.pos)-b.pos.distanceTo(c.pos))[0]||player;
    else{const al=crafts.find(b=>b.ally);c.tgt=al&&c.seed>7.5&&c.type==='magpie'?al:player;}}
  c.tt-=dt;const tg=c.tgt,free=!tg||tg.dead;let turn=c.def.turn,spd=c.def.spd;
  if(free){ // formate on the player or loiter
    if(c.ally&&!player.dead){want.set(70,14,60).applyAxisAngle(UP,Math.atan2(-player.fwd.x,-player.fwd.z)).add(player.pos).sub(c.pos);const d=want.length();spd=clamp(player.spd+(want.dot(player.fwd))*.5,60,360);want.multiplyScalar(.004*Math.min(1,150/Math.max(d,1))).add(player.fwd);turn=1.4;}
    else want.set(Math.sin(time*.1+c.seed),0,Math.cos(time*.1+c.seed));
  }else{
    lead(c,tg,want).sub(c.pos);const dist=want.length();want.normalize();const on=c.fwd.dot(want);
    if(c.type==='heron'){if(dist<650)want.set(-c.fwd.z,.05,c.fwd.x).add(c.fwd);else want.y+=.08;c.fire-=dt;if(dist<1300&&c.fire<0){c.fire=.42;t1.subVectors(tg.pos,c.pos).normalize();t1.x+=rnd(-.02,.02);t1.y+=rnd(-.02,.02);shoot(c,t1.normalize(),tg===player?3:5,'#ff5c8a');}}
    else{
      // is the player lining up on me?
      if(c.team===1){t1.subVectors(c.pos,player.pos);const pd=t1.length();c.aimed=pd<1500&&player.fwd.dot(t1.multiplyScalar(1/pd))>.975?c.aimed+dt:Math.max(0,c.aimed-dt);
        if(c.mode==='attack'&&c.aimed>(c.type==='ragwing'?.5:1.1)){c.mode='evade';c.mt=rnd(1.6,3);c.aimed=0;t4.crossVectors(c.fwd,UP).normalize();c.side.copy(t4).multiplyScalar(Math.random()<.5?-1:1);c.side.y=rnd(-.5,.7);}}
      if(c.mode==='attack'&&dist<190){c.mode='extend';c.mt=rnd(2.2,3.6);c.side.copy(c.fwd).applyAxisAngle(UP,rnd(-.5,.5));c.side.y=rnd(-.1,.35);}
      if(c.mode!=='attack'&&c.mt<=0)c.mode='attack';
      if(c.mode==='evade'){want.copy(c.side).addScaledVector(c.fwd,.6);turn*=1.15;spd*=1.08;}else if(c.mode==='extend'){want.copy(c.side);spd*=1.15;}
      else{if(on<.3&&dist<900)spd*=.85;
        c.fire-=dt;if(on>.985&&dist<950&&c.fire<0&&c.burst<=0){c.burst=c.type==='ragwing'?12:7;c.fire=c.type==='ragwing'?1.6:2.4;}
        c.msl-=dt;if(c.team===1&&tg===player&&sel>0&&on>.93&&dist>700&&dist<2300&&c.msl<0&&!missiles.some(m=>m.team===1)){c.msl=rnd(11,18)*(c.type==='ragwing'?.6:1);fireMissile(c,player);}}
      if(c.burst>0){c.bt=(c.bt||0)-dt;if(c.bt<=0){c.bt=.1;c.burst--;const a=c.team?DIFF[opt.diff].aim:.03;t1.copy(on>.97?want:c.fwd);t1.x+=rnd(-a,a);t1.y+=rnd(-a,a);t1.z+=rnd(-a,a);shoot(c,t1.normalize(),c.team?4:order==='attack'?4.5:3,c.team?'#ff5c8a':'#b8fff0');if(dist<700)sfx.gun(c.pos);}}
    }}
  // stay out of the ground and inside the patrol area
  const gx=c.pos.x+c.fwd.x*420,gz=c.pos.z+c.fwd.z*420,gh=Math.max(0,heightAt(gx,gz),heightAt(c.pos.x,c.pos.z),heightAt(c.pos.x+c.fwd.x*950,c.pos.z+c.fwd.z*950)-60);if(c.pos.y<gh+170){want.normalize();want.y+=clamp((gh+190-c.pos.y)/110,.2,2.4);turn=Math.max(turn,1.3);}
  if(c.pos.y>3000)want.y-=1;if(c.team===1&&Math.hypot(c.pos.x,c.pos.z)>9000){want.normalize();want.x-=c.pos.x/6000;want.z-=c.pos.z/6000;}
  c.spd+=(spd-c.spd)*Math.min(1,dt*1.2);steer(c,want.normalize(),turn,dt);
  if(c.hp<c.max*.45&&Math.random()<dt*14)SL.fx.smoke(c.pos,vv.copy(c.vel).multiplyScalar(.25),{s0:1.2,s1:rnd(9,15),life:rnd(2.4,4.2),drag:2,lum:.14,op:.55,heat:c.hp<c.max*.25?.8:.25,cool:7});
}

/* ---------- input ---------- */
const key={},pad={},edge={};let tapK='',tapT=0;let touchy=matchMedia('(pointer:coarse)').matches,mx=0,my=0,tx=0,ty=0;
const MAP=binds.map;
addEventListener('keydown',e=>{
  const act=MAP[e.code];if(act==='mute'){if(!e.repeat)flip('sound');return;}
  if(e.code==='Escape'||act==='pause'){if(!e.repeat){if(state==='fly')pause(true);else if(state==='pause')pause(false);}return;}
  const k=MAP[e.code];if(!k||state==='menu'||state==='load'||state==='pause'||state==='debrief'||state==='bay'||state==='photo'||state==='replay')return;if(!e.ctrlKey&&!e.metaKey)e.preventDefault();if(!key[k])edge[k]=true;key[k]=true;
  // two quick taps of a turn key also roll, except on the final approach
  if(opt.tap&&!e.repeat&&(k==='left'||k==='right')){const n=performance.now();if(tapK===k&&n-tapT<240&&!(phase==='recover'&&(lane||auto||player.wheels))){edge[k==='left'?'rollL':'rollR']=true;tapK='';}else tapK=k;tapT=n;}});
addEventListener('keyup',e=>{const k=MAP[e.code];if(k)key[k]=false;});
document.documentElement.addEventListener('mouseleave',()=>{mx=my=0;}); // a pointer that has left the window must not hold the jet in a turn
addEventListener('blur',()=>{for(const k in key)key[k]=false;mx=my=0;if(state==='fly'&&time>1)pause(true);});
$('gl').addEventListener('mousemove',e=>{const r=Math.min(W,H)*.36/opt.msens;mx=clamp((e.clientX-W/2)/r,-1,1);my=clamp((H/2-e.clientY)/r,-1,1);});
$('gl').addEventListener('mousedown',e=>{if(state!=='fly'||!opt.mouse)return;const k=e.button===2?'missile':'gun';key[k]=true;edge[k]=true;});
addEventListener('mouseup',e=>{if(opt.mouse)key[e.button===2?'missile':'gun']=false;});
$('gl').addEventListener('contextmenu',e=>e.preventDefault());
// where the view is turned to (x right, y up, in radians), and where it has got to
const lk={id:null,px:0,py:0,x:0,y:0,sx:0,sy:0,wait:0,far:0},lookQ=new Q(),lookP=new Q();
function lookAt_(e,first){if(first){if(lk.id!==null)return;lk.id=e.pointerId;lk.px=e.clientX;lk.py=e.clientY;lk.go=false;return;}if(e.pointerId!==lk.id)return;const k=2.3/Math.max(W*.5,260)*opt.look,dx=e.clientX-lk.px,dy=e.clientY-lk.py;if(!lk.go){if(Math.hypot(dx,dy)<14)return;lk.go=true;lk.px=e.clientX;lk.py=e.clientY;return;}lk.px=e.clientX;lk.py=e.clientY;lk.x=clamp(lk.x+dx*k,-PI,PI);lk.y=clamp(lk.y-dy*k*.75,-1.15,1);lk.far+=Math.hypot(dx,dy);if(lk.far>60&&!looked){looked=true;store.set('looked',true);}}
function lookEnd(e){if(e.pointerId===lk.id){lk.id=null;lk.wait=.2;}}
let looked=store.get('looked',false);
function lookStep(dt){if(lk.id===null&&opt.lookBack&&(lk.wait-=dt)<=0){const k=Math.exp(-dt*5);lk.x*=k;lk.y*=k;if(Math.abs(lk.x)+Math.abs(lk.y)<.002)lk.x=lk.y=0;}const q=1-Math.exp(-dt*16);lk.sx+=(lk.x-lk.sx)*q;lk.sy+=(lk.y-lk.sy)*q;lookQ.setFromAxisAngle(UP,-lk.sx).multiply(lookP.setFromAxisAngle(AX,lk.sy));return Math.abs(lk.sx)+Math.abs(lk.sy)>.001;}
// The stick appears wherever the thumb lands. Small movements steer gently, and it follows if the thumb wanders past its edge.
{let id=null,ox=0,oy=0;const s=$('stick'),R0=50,mv=e=>{if(e.pointerId!==id)return;let dx=e.clientX-ox,dy=e.clientY-oy,d=Math.hypot(dx,dy);if(d>R0*1.35){const k=1-R0*1.35/d;ox+=dx*k;oy+=dy*k;dx=e.clientX-ox;dy=e.clientY-oy;d=R0*1.35;}
    const m=clamp((d-5)/(R0-5),0,1),v=Math.pow(m,1.35)/(d||1),flat=(a,b)=>a*clamp((Math.abs(a)/(Math.abs(b)+1e-3)-.18)/.32,0,1);tx=flat(dx,dy)*v;ty=-flat(dy,dx)*v; // a turn that is nearly level stays level, a climb that is nearly straight stays straight
    const r=s.getBoundingClientRect(),q=Math.min(1,R0/(d||1));s.style.setProperty('--bx',ox-r.left+'px');s.style.setProperty('--by',oy-r.top+'px');s.style.setProperty('--sx',dx*q*.72+'px');s.style.setProperty('--sy',dy*q*.72+'px');};
  s.addEventListener('pointerdown',e=>{if(id!==null)return;id=e.pointerId;try{s.setPointerCapture(id);}catch(x){}ox=e.clientX;oy=e.clientY;s.classList.add('on');mv(e);});s.addEventListener('pointermove',mv);
  const up=e=>{if(e.pointerId!==id)return;id=null;tx=ty=0;s.classList.remove('on');for(const k of['--bx','--by','--sx','--sy'])s.style.removeProperty(k);};s.addEventListener('pointerup',up);s.addEventListener('pointercancel',up);
  // The other thumb presses the buttons, and looks around when it drags on open sky. A tap that just misses a button still
  // presses it, and a thumb that slides about on a button leaves the view alone.
  const held=new Map(),B=[...document.querySelectorAll('.pads button')],press=(b,id)=>{const n=b.dataset.k;held.set(id,b);key[n]=true;edge[n]=true;b.classList.add('down');},let_=e=>{const b=held.get(e.pointerId);if(b){held.delete(e.pointerId);if(![...held.values()].includes(b)){key[b.dataset.k]=false;b.classList.remove('down');}}lookEnd(e);};
  const near=(x,y)=>{let o=null,m=26;for(const b of B)if(b.offsetParent){const r=b.getBoundingClientRect(),d=Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2)-r.width/2;if(d<m){m=d;o=b;}}return o;};
  const L=$('look');let tap=0;L.addEventListener('pointerdown',e=>{try{L.setPointerCapture(e.pointerId);}catch(x){}const b=near(e.clientX,e.clientY);if(b){press(b,e.pointerId);return;}const n=performance.now();if(n-tap<300&&!opt.lookBack)lk.x=lk.y=0;tap=n;lookAt_(e,true);});
  L.addEventListener('pointermove',e=>lookAt_(e));for(const ev of['pointerup','pointercancel','lostpointercapture'])L.addEventListener(ev,let_);
  for(const b of B){b.addEventListener('pointerdown',e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch(x){}press(b,e.pointerId);if(opt.fireLook&&b.dataset.k==='gun')lookAt_(e,true);});b.addEventListener('pointermove',e=>lookAt_(e));for(const ev of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,let_);b.addEventListener('contextmenu',e=>e.preventDefault());}}
const buzz=n=>{if(opt.buzz&&touchy&&navigator.vibrate)try{navigator.vibrate(n);}catch(e){}};
// steering by tilt: however the phone is held at launch counts as level
let tilt=null,tilt0=null;function tiltOn(){const D=window.DeviceOrientationEvent;if(!D)return;const go=()=>{removeEventListener('deviceorientation',onTilt);addEventListener('deviceorientation',onTilt);};if(D.requestPermission)D.requestPermission().then(r=>{if(r==='granted')go();}).catch(()=>{});else go();}
function onTilt(e){if(e.beta===null)return;const a=(screen.orientation&&screen.orientation.angle||window.orientation||0)*PI/180,b=e.beta,c=e.gamma,x=c*Math.cos(a)+b*Math.sin(a),y=b*Math.cos(a)-c*Math.sin(a);tilt=[x,y];if(!tilt0)tilt0=[x,y];}
// buttons show what they can do right now
let padT='';function pads(){if(!touchy||state!=='fly')return;const p=player,by=hand()&&(phase==='recover'||phase==='rollout'),home=by?!mission.free||p.wheels||phase==='rollout':phase==='recover'&&!mission.free,k=[by,p.wheels,p.m,p.fl,lock>=1&&p.m>0,missiles.some(m=>m.tgt===p),home,phase,order,!!wingman(),!!mission.free,!!mission.canLeave,opt.lefty,opt.pad,opt.help,W].join();if(k===padT)return;padT=k;$('tms').textContent=p.m;const w_=wingman(),to=$('torder');to.hidden=!w_||phase!=='fight';to.lastChild.textContent={cover:'covers you',attack:'attacks',draw:'draws fire'}[order];$('tfl').textContent=p.fl;const q=n=>document.querySelector('.pads [data-k='+n+']').classList;q('missile').toggle('ready',lock>=1&&p.m>0);q('flare').toggle('ready',missiles.some(m=>m.tgt===p)&&p.fl>0);$('touch').classList.toggle('home',home);$('touch').classList.toggle('hand',by&&home);{const b=$('tland'),q=hand();b.firstChild.textContent=q&&by?'Wheels':'Land';b.lastChild.textContent=q&&by?p.wheels?'down':'up':q?'go home':'for me';b.classList.toggle('set',by&&!!p.wheels);}$('touch').classList.toggle('free',!!mission.free||!!mission.canLeave);$('tland').hidden=!(phase==='recover'||mission.canLeave);$('touch').classList.toggle('easy',opt.help==='Full');$('touch').classList.toggle('lefty',opt.lefty);$('touch').style.setProperty('--pz',opt.pad*(H<370?.88:W<400?.92:1));}
function input(){
  let x=(key.right?1:0)-(key.left?1:0),y=(key.up?1:0)-(key.down?1:0),thr=(key.thrU?1:0)-(key.thrD?1:0);if(opt.stick)y=-y;
  if(opt.mouse&&!touchy&&!x&&!y){const d=v=>Math.abs(v)<.06?0:v;x=d(mx);y=d(my)*(opt.stick?-1:1);}
  if(tx||ty){x=tx;y=opt.stick?-ty:ty;}
  else if(opt.tilt&&tilt&&tilt0&&touchy){const f=v=>{const a=Math.max(0,Math.abs(v)-2.5)/20;return Math.sign(v)*Math.min(1,Math.pow(a,1.25));};x=f(wrap((tilt[0]-tilt0[0])*PI/180)*180/PI);y=-f(wrap((tilt[1]-tilt0[1])*PI/180)*180/PI)*(opt.stick?-1:1);}
  let gun=!!key.gun,boost=!!key.boost;let brake=!!key.brake;if(brake)thr=-1.6;
  const gp=(navigator.getGamepads?[...navigator.getGamepads()]:[]).find(Boolean);
  if(gp){const dz=opt.dead,d=v=>Math.abs(v)<dz?0:(v-Math.sign(v)*dz)/(1-dz),b=i=>gp.buttons[i]&&gp.buttons[i].pressed;if(d(gp.axes[0])||d(gp.axes[1])){x=d(gp.axes[0]);y=-d(gp.axes[1])*(opt.stick?-1:1);}gun=gun||b(0);boost=boost||b(5);thr+=(b(7)?1:0)-(b(6)?1:0);
    for(const[i,k]of[[1,'missile'],[2,'flare'],[4,'roll'],[8,'dock'],[3,'next'],[12,'order'],[9,'pause']]){if(b(i)&&!pad[k])edge[k]=true;pad[k]=b(i);}if(edge.pause){edge.pause=false;pause(true);}}
  return{x,y,thr,gun,boost,brake,yaw:(key.yawL?1:0)-(key.yawR?1:0)};}

/* ---------- player ---------- */
const fw=new V(),up=new V(),rt=new V();
// The steering attitude (base) keeps flying underneath. The roll wraps a full turn and a slight nose-up around it, so the
// jet draws a corkscrew and comes out exactly where it was heading. It upsets gunners, and a missile that is already close
// cannot follow the sudden swing.
const ROLL=.82;
// Keep a camera out of the rock: slide it toward the middle of the canyon rather than up the wall.
function unbury(v,h){const C=SL.canyon;if(!C.inside(v.x,v.z)){return;}for(let i=0;i<16;i++){const g=Math.max(0,landAt(v.x,v.z))+h;if(v.y>=g)return;if(g-v.y<14){v.y=g;return;}v.x+=(C.ctr(-v.z)-v.x)*.14;}}
function gorge(p,k,dt){const C=SL.canyon;p.lean=0;p.wall=0;if(!C.inside(p.pos.x,p.pos.z)||p.pos.y>C.TOP+15)return;
  const dir=fw.z<0?1:-1,s=-p.pos.z,la=clamp(p.spd*1.05,120,330),ahead=q=>{const x=p.pos.x+fw.x*p.spd*q,z=p.pos.z+fw.z*p.spd*q,y=p.pos.y+fw.y*p.spd*q;return heightAt(x,z)>y-9&&heightAt(x,z)>Math.max(26,p.pos.y*.6);};
  p.wall=ahead(.45)?1:ahead(.8)?.75:ahead(1.15)?.4:0;if(!opt.assist||auto||lane)return;
  const want=Math.atan2(C.ctr(s+dir*la)-p.pos.x,la),cur=Math.atan2(fw.x,-fw.z*dir),e=clamp(wrap(want-cur)*2.4,-1,1),r=e*Math.max(p.wall*1.5,.34*(1-Math.abs(k.x)))*dir;R.turn(p.q,UP,-r*dt);p.lean=clamp(r*.85,-.9,.9);}
function crash(p){const C=SL.canyon,arch=C.near(p.pos.z);p.safe=0;const s=-p.pos.z;hurt(p,DIFF[opt.diff].wall/DIFF[opt.diff].dmg*.8);debris(t1.copy(p.pos),nrm.set(Math.sign(C.ctr(s)-p.pos.x)||1,.2,0),.8);boom(p.pos,.5);p.safe=1.6;if(p.dead)return;p.rolling=null;
  if(C.rock(p.pos.x,p.pos.y,p.pos.z)){const a=C.ARCHES.find(a=>a.s===arch);p.pos.y=p.pos.y>a.h+a.t*.5?a.h+a.t+16:a.h*.5;p.pos.x+=(C.ctr(s)-p.pos.x)*.7;}
  for(let i=0;i<30&&landAt(p.pos.x,p.pos.z)>p.pos.y-14;i++)p.pos.x+=(C.ctr(s)-p.pos.x)*.12;const d=p.fwd.z<0?1:-1;R.look(p.q,t1.set(C.ctr(s+d*160)-p.pos.x,8,-d*160).normalize());p.w.set(0,0,0);p.spd*=.8;place(p);}
// Flying help. Full keeps a sensible speed, nudges the nose onto a target that is already ahead, and fires; it adds to a turn you
// are making toward the target but never turns the jet by itself or against your hands. Both levels work
// the guns and the flares. Anything the player does with their own hands always wins.
const aid={gun:false,hold:0,last:-9,own:0,away:0,out:0};
function helper(p,k,dt){aid.gun=aid.busy=false;if(opt.help==='Off'||auto||phase==='docked'||intro>.8)return;const full=opt.help==='Full',t=target&&!target.dead&&!(way&&wayFirst)?target:null,push=Math.hypot(k.x,k.y);
  if(k.thr)aid.own=5;else aid.own-=dt;aid.still=push>.33?0:(aid.still||0)+dt;
  if(full&&aid.own<=0&&!(phase==='recover'&&(lane||hand()&&(!mission.free||p.wheels)))){const d=t?t.pos.distanceTo(p.pos):0,close=t&&t1.subVectors(t.pos,p.pos).dot(p.fwd)>0,want=!t?way?1:.8:aid.out>0?.95:!close?.62:d>1300?1:d>520?.9:d<240?.5:.76;p.thr+=(want-p.thr)*Math.min(1,dt*1.6);}
  // attack runs on things near the ground: break off in good time, climb out over the target, then come round again
  aid.away=Math.max(0,(aid.away||0)-dt);if(full&&!SL.canyon.on){const high=t&&(t.roof||t.at),low=t&&(high||t.pos.y-Math.max(0,landAt(t.pos.x,t.pos.z))<110),d=t?t.pos.distanceTo(p.pos):9e9;if(p.hitIn<=2)aid.away=Math.max(aid.away,1.2);if(low&&(d<(high?470:360)||p.hitIn<=2&&d<900)&&aid.out<=0)aid.out=8;
    // fly out far enough to line up again, instead of circling on top of it
    if(aid.out>0){aid.out-=dt;if(!low||d>1500)aid.out=0;else aid.away=Math.max(aid.away,.1);}
    if(aid.away>0&&!p.rolling){k.y=Math.max(k.y,p.hitIn<=2||high&&d<520&&p.pos.y<t.pos.y+70?.95:p.agl<260?.42:p.agl>(high?640:420)?-.12:0);k.x*=p.hitIn<=1.6?.35:.3;}}
  if(t&&phase==='fight'){lead(p,t,t1).sub(p.pos);const d=t1.length();t1.divideScalar(d);const c=clamp(fw.dot(t1),-1,1),a=Math.acos(c),open=d<2600&&sees(p.pos,t.pos,t.type==='tower'?50:0);
    const with_=push>.05?(k.x*rt.dot(t1)+k.y*up.dot(t1))/(push*Math.max(Math.hypot(rt.dot(t1),up.dot(t1)),1e-3)):0,mine=push>.33;
    if(open&&!aid.away&&(a<(full?.2:.12)||mine&&with_>.35&&a<(full?.62:.3))&&a>.002&&p.hitIn>1.4&&!p.wall&&!p.rolling){const rate=(full?.62:.2)*(1-(with_>.4?.25:.75)*Math.min(1,push))*(SL.canyon.on?.6:1);aid.busy=true;t4.crossVectors(fw,t1);const l=t4.length();if(l>1e-4)R.turn(p.q,t4.divideScalar(l),Math.min(a,rate*Math.min(1,a*7+.12)*dt));}
    // it has slipped behind: tighten the turn you are making toward it, level first, so nobody is left climbing away from the fight
    else if(full&&!aid.away&&a>=.62&&Math.abs(k.x)>.3&&(k.x*rt.dot(t1)>0||a>2.7)&&p.hitIn>1.4&&!p.wall&&!p.rolling&&!SL.canyon.on){t3.copy(t1);t3.y=clamp(t3.y,-.22,.22);if(a>2.7)t3.addScaledVector(rt,(k.x<0?-1:1)*.9);t3.normalize();t4.crossVectors(fw,t3);const l=t4.length();if(l>1e-4)R.turn(p.q,t4.divideScalar(l),(.42+.2*Math.min(1,push))*dt);}
    aid.gun=open&&d<(t.type==='tower'?1100:980)&&a<(full?.085:.055);
    aid.hold=lock>=1?aid.hold+dt:0;if(full&&aid.hold>.3&&p.m>0&&time-aid.last>1.7&&d>230&&!missiles.some(m=>m.own&&m.tgt===t)){edge.missile=true;aid.last=time;}}
  else if(way&&phase==='fight'&&p.hitIn>1.2&&!p.rolling){t1.subVectors(way,p.pos).normalize();const a=Math.acos(clamp(fw.dot(t1),-1,1)),to=(k.x*rt.dot(t1)+k.y*up.dot(t1))/Math.max(push*Math.hypot(rt.dot(t1),up.dot(t1)),1e-4),on=push>.33?to>.35||a<.6&&to>-.3:a<(full&&aid.still>.5?.6:.2);if(on)aid.busy=true;if(on&&a>.004&&a<1.5){t4.crossVectors(fw,t1);const l=t4.length();if(l>1e-4)R.turn(p.q,t4.divideScalar(l),Math.min(a,(full?.75:.25)*(1-.7*Math.min(1,push))*Math.min(1,a*5+.15)*dt));}}
  if(p.fl>0&&!flares.length&&!queue.length)for(const m of missiles)if(m.tgt===p&&m.t>.5&&m.pos.distanceTo(p.pos)<(full?520:380)){edge.flare=true;break;}
  if(full&&missiles.some(m=>m.tgt===p&&m.pos.distanceTo(p.pos)<700))k.boost=false;
  if(aid.gun)k.gun=true;}
function startRoll(d){const p=player;if(p.rolling||p.cool>0||phase==='docked'||p.wheels&&phase==='recover')return;p.rolling={t:0,d};p.base.copy(p.q);sfx.roll();}
function shakeOff(p){for(const m of missiles)if(m.tgt===p&&m.t>m.ign&&m.pos.distanceTo(p.pos)<330){m.tgt=null;m.blind=1.5;stats.dodged=(stats.dodged||0)+1;score+=25;pops.push({p:p.pos.clone().addScaledVector(p.vel,.5),t:1.6,s:'LOCK BROKEN +25'});sfx.ping(740,2);}}
function fly(dt){
  if(player.ground){(player.mine?rollOut:taxi)(dt);return;}
  const p=player,k=input(),own=phase==='recover'&&hand(),strip_=!own&&phase==='recover'&&mission.to==='field'&&field;if(p.rolling)p.q.copy(p.base);if(own)final(p,k,dt);else if(strip_)glide(p,k,dt);else if(phase==='recover')approach(p,k,dt);
  if(p.climb>0){p.climb-=dt;if(p.fwd.y<.13&&k.y>-.5)k.y=Math.max(k.y,.45);}{const g=own?p.wheels?1:0:strip_&&p.gearDown?1:0;if(p.gear.k!==g&&(g||!(p.climb>3.6)))p.gear.set(clamp(p.gear.k+Math.sign(g-p.gear.k)*dt*.6,0,1));}
  if(edge.rollL)startRoll(-1);else if(edge.rollR)startRoll(1);else if(edge.roll)startRoll(k.x?Math.sign(k.x):(p.turnTo=-p.turnTo));p.safe-=dt;p.calm+=dt;if(p.calm>6&&p.hp<p.max)p.hp=Math.min(p.max,p.hp+4*dt);
  const flap=own?p.gear.k:0,low=lerp(80,46,flap);p.thr=clamp(p.thr+k.thr*dt*lerp(.65,.38,flap),0,1);p.boost=k.boost&&p.ab>.02&&!p.dry;if(p.boost)p.ab-=dt*(mission.free?.04:.095)/p.fit.burn;else p.ab=Math.min(1,p.ab+dt*.09);if(p.ab<=.03)p.dry=true;if(p.ab>.25||!k.boost)p.dry=false;
  R.axes(p.q,fw,up,rt);helper(p,k,dt);
  // drag rises steeply around Mach 1, so the jet lingers there before it breaks through
  const snd=340-p.pos.y*.0039,wave=Math.exp(-(((p.mach-.995)/.05)**2)),was=p.mach;p.spd+=(lerp(p.boost?395*p.fit.top:lerp(92,222*p.fit.top,p.thr),p.boost?170:lerp(52,150,p.thr),flap)*(1-.20*sky.ice)-p.spd)*Math.min(1,dt*(p.boost?.6*(1-.66*wave):.7));if(k.brake){p.spd=Math.max(low,p.spd-lerp(74,24,flap)*dt);p.brk=Math.min(1,(p.brk||0)+dt*6);shake=Math.max(shake,.16);}else p.brk=Math.max(0,(p.brk||0)-dt*4);p.spd=Math.max(low,p.spd-fw.y*24*dt);p.mach=p.spd/snd;
  if(was<1&&p.mach>=1&&time>1){sfx.sonic();shake=Math.max(shake,1);if(opt.motion)SL.frame.ring={p:p.pos.clone(),t:0};pops.push({p:p.pos.clone().addScaledVector(p.vel,.6),t:1.6,s:'MACH 1'});}
  const ag=lerp(1.16,.68,clamp((p.spd-92)/300,0,1))*p.fit.turn*(1-.30*sky.ice),s=Math.min(1,dt*7*opt.sens),keen=clamp(.55+.45*opt.sens,.6,1.45);p.ix+=(k.x-p.ix)*s;p.iy+=(k.y-p.iy)*s;
  // stick -> body rates -> attitude quaternion. Assist levels the wings and carries the nose round in a bank.
  // below half airframe the jet drags toward its torn wing; help, automatic landing and mock fights leave it alone
  const limp=p.limp=auto||lane||mission.tag||opt.help==='Full'||!p.side_?0:clamp((.5-p.hp/p.max)*2,0,1)*(opt.diff==='Breeze'?.4:opt.diff==='Gale'?.8:1),sag=(p.side_||0)*limp*(.15+.05*Math.sin(time*2.3));if(limp){p.spd-=p.spd*.06*limp*dt;shake=Math.max(shake,limp*(p.boost?.16:.07));}
  const bank=R.bank(p.q);let roll=p.ix*3.1*keen+sag*2,pitch=p.iy*1.12*ag*keen,turn=0;
  if(!opt.assist&&Math.abs(k.x)<=.05&&Math.abs(k.y)<.1)roll=clamp(wrap(sag-bank)*4,-4.2,4.2)*(1-fw.y*fw.y); // hands off, she rights herself even without assist
  if(opt.assist){roll=0;if(Math.abs(k.x)>.05)roll=clamp(wrap(p.ix*1.22+(p.lean||0)*.5+sag-bank)*3.4,-3.2,3.2)*keen;else if(Math.abs(k.y)<.1||up.y>0)roll=clamp(wrap((p.lean||0)+sag-bank)*2.2,-2,2)*(1-fw.y*fw.y);const calmT=!auto&&!lane&&!(own&&p.final);if(Math.abs(k.y)<.05&&up.y>.3)pitch-=calmT&&!aid.busy&&Math.abs(k.x)<.05&&!(tilt&&opt.tilt)?clamp(fw.y*1.9,-.8,.8):clamp(fw.y,-.4,.4)*.3;if(calmT&&opt.help==='Full'&&up.y>0&&!aid.busy&&!aid.away&&!SL.canyon.on){if(pitch>0)pitch*=clamp((.82-fw.y)/.25,0,1);else pitch*=clamp((.82+fw.y)/.25,0,1);}turn=-Math.sin(bank)*.66*ag*keen;if(p.hitIn<=(opt.help==='Full'?1.8:1.25)&&(k.y>-.5||opt.help==='Full')&&up.y>0&&!p.wall)pitch=Math.max(pitch,(p.hitIn<=.75?1.15:.75)*ag);} // assist lifts the nose over an obstacle unless you push down
  if(own&&p.mush>.5)pitch-=p.mush*.018;p.w.x+=(pitch-p.w.x)*Math.min(1,dt*14);p.w.y+=(k.yaw*.38*ag-p.w.y)*Math.min(1,dt*5);p.w.z+=(-roll-p.w.z)*Math.min(1,dt*16);
  if(auto){p.w.set(0,0,0);R.chase(p.q,goal,1.05,dt);}else{R.spin(p.q,p.w.x,p.w.y,p.w.z,dt);if(turn)R.turn(p.q,UP,turn*dt);if(SL.canyon.on)gorge(p,k,dt);if(lane)lean(p,k,dt);}
  // the patrol boundary turns the jet back
  const far=Math.hypot(p.pos.x,p.pos.z);p.out=far>9000;if(far>10300){const want=Math.atan2(p.pos.x,p.pos.z),cur=Math.atan2(-fw.x,-fw.z);p.q.premultiply(q1.setFromAxisAngle(UP,clamp(wrap(want-cur),-1,1)*1.3*dt));}
  if(p.pos.y>3400&&fw.y>0)p.q.multiply(q1.setFromAxisAngle(AX,-fw.y*1.6*dt));
  p.cool=Math.max(0,p.cool-dt);sky.step(p,dt,mission);
  if(p.rolling){const r=p.rolling;p.base.copy(p.q);r.t+=dt;const u=Math.min(1,r.t/ROLL);shakeOff(p);if(u>=1){p.rolling=null;p.cool=.9;}else p.q.multiply(q1.setFromAxisAngle(AZ,-r.d*(2*PI*u-.5*Math.sin(2*PI*u)))).multiply(q1.setFromAxisAngle(AX,.25*Math.sin(PI*u)));}
  fw.set(0,0,-1).applyQuaternion(p.q);p.fwd.copy(fw);p.vel.copy(fw).multiplyScalar(p.spd);if(own&&p.mush>.05)p.vel.y-=p.mush;p.pos.addScaledVector(p.vel,dt);
  p.load=p.old.angleTo(fw)/Math.max(dt,1e-4);p.old.copy(fw);
  const gy=Math.max(0,heightAt(p.pos.x,p.pos.z));p.agl=p.pos.y-gy;
  if(SL.canyon.inside(p.pos.x,p.pos.z)&&(p.agl<-10||SL.canyon.rock(p.pos.x,p.pos.y,p.pos.z))){crash(p);return;}
  if(p.agl<-14&&gy-landAt(p.pos.x,p.pos.z)>20){p.safe=0;hurt(p,DIFF[opt.diff].wall/DIFF[opt.diff].dmg);p.safe=1.5;if(p.dead)return;p.rolling=null;boom(p.pos,.7);p.pos.addScaledVector(p.vel,-.35);R.look(p.q,t1.set(-fw.x,.55,-fw.z).normalize());p.w.set(0,0,0);place(p);return;}
  if(p.agl<(flap>.5&&p.near?3.4:7)&&!(p.climb>0)&&!(own&&!berth().roof&&(field.wire?field.on(p.pos.x,p.pos.z):field.flat(p.pos.x,p.pos.z)))&&!(strip_&&field.on(p.pos.x,p.pos.z)&&p.fwd.z<-.6)){ // one scrape costs once, then the jet skips off along the slope
    const e=14,l=(a,b)=>Math.max(0,landAt(p.pos.x+a,p.pos.z+b));t1.set((l(-e,0)-l(e,0))/(2*e),1,(l(0,-e)-l(0,e))/(2*e)).normalize();p.pos.y=gy+9;t2.copy(fw).addScaledVector(t1,.3-fw.dot(t1)).normalize();
    if(p.safe<=0){hurt(p,DIFF[opt.diff].scrape/DIFF[opt.diff].dmg);if(p.dead)return;p.safe=1.2;boom(p.pos,.5);}p.rolling=null;R.look(p.q,t2);p.w.set(0,0,0);place(p);}
  // feel along the flight path for ground, roofs and walls: seconds until the first one, or 9
  p.hitIn=9;for(let q=.25;q<=2;q+=.25){const la=p.spd*q;if(p.pos.y+fw.y*la<Math.max(0,heightAt(p.pos.x+fw.x*la,p.pos.z+fw.z*la))+(q>1?16:9)){p.hitIn=q;break;}}if(p.wall!==undefined&&SL.canyon.on&&SL.canyon.inside(p.pos.x,p.pos.z)&&p.pos.y<SL.canyon.TOP){const low=landAt(p.pos.x+fw.x*p.spd*p.hitIn,p.pos.z+fw.z*p.spd*p.hitIn)<Math.max(26,p.pos.y*.6);p.pull=p.hitIn<=1.5&&low||p.wall>=.75;if(!low)p.hitIn=9;}else{p.wall=0;p.pull=p.hitIn<9;}
  if(own&&p.near&&(p.wheels||p.spd<140&&p.fwd.z<-.6&&Math.abs(p.pos.x-berth().pos.x)<120)){p.hitIn=9;p.pull=false;}if(p.climb>0||strip_&&lane){p.hitIn=9;p.pull=false;if(p.pos.y<Math.max(0,heightAt(p.pos.x,p.pos.z))+SL.RIDE)p.pos.y=Math.max(0,heightAt(p.pos.x,p.pos.z))+SL.RIDE;}
  p.mesh.position.copy(p.pos);p.mesh.quaternion.copy(p.q);
  if(p.rolling){fw.set(0,0,-1).applyQuaternion(p.base);p.fwd.copy(fw);} // guns and seekers stay on the line of flight
  // guns
  p.gun-=dt;if(k.gun&&p.gun<=0&&phase!=='docked'){p.gun=.065;t1.copy(fw);if(target&&!target.dead){lead(p,target,t2).sub(p.pos).normalize();if(fw.dot(t2)>.9975)t1.lerp(t2,.8);}t1.x+=rnd(-.003,.003);t1.y+=rnd(-.003,.003);shoot(p,t1.normalize(),6*p.fit.gun,'#ffe98a');stats.shots++;sfx.gun();shake=Math.max(shake,.12);}
  // missiles and flares reload slowly in flight
  if(p.m<p.mMax&&(p.mr+=dt*p.fit.mr)>9){p.m++;p.mr=0;}if(p.fl<p.fMax&&(p.fr+=dt)>11){p.fl++;p.fr=0;}
  if(edge.missile&&!(mission.drop&&phase==='fight'&&mission.drop())){if(lock>=1&&target&&p.m>0){p.m--;p.mr=0;fireMissile(p,target);lock=.35;}else sfx.ping(180,1);}
  if(edge.flare&&p.fl>0){p.fl--;p.fr=0;popFlares(p,8);}
  p.rack.forEach((r,i)=>r.visible=i<p.m);
  if(edge.view){view=(view+1)%3;shot=null;}if(edge.order)command();minding(dt);
  // target choice and lock
  const fs=foes();if(edge.next&&fs.length){const o=fs.slice().sort((a,b)=>a.pos.distanceTo(p.pos)-b.pos.distanceTo(p.pos));target=o[(o.indexOf(target)+1)%o.length];lock=0;p.pick=6;}p.pick=(p.pick||0)-dt;
  if(!target||target.dead||p.pick<0){let b=1e9,n=null;for(const f of fs){t1.subVectors(f.pos,p.pos);const d=t1.length(),a=Math.acos(clamp(fw.dot(t1)/d,-1,1)),s=d*.5+a*2600+(f.def.late||0)-(f===target?500:0);if(s<b){b=s;n=f;}}if(n!==target){target=n;lock=0;}p.pick=.4;}
  if(target){t1.subVectors(target.pos,p.pos);const d=t1.length(),cone=d<3300&&fw.dot(t1)/d>.972&&!unseen(target)&&!(sky.jam>0),in_=cone&&sees(p.pos,target.pos,target.type==='tower'?50:0);p.masked=cone&&!in_;lock=in_?Math.min(1,lock+dt/1.15):Math.max(0,lock-dt*1.6);}else lock=0;
  const inc=missiles.some(m=>m.tgt===player);if(inc)sfx.tone(Math.floor(time*9)%2?920:700,.12);else if(p.pull)sfx.tone(300,Math.floor(time*5)%2?.12:0);else if(lock>=1)sfx.tone(1180,.05);else if(lock>.05)sfx.tone(880,Math.floor(time*8)%2?.045:0);else sfx.tone(0,0);
}
/* Landing help. In the lane behind Longshore the throttle trims itself and the nose leans toward the door, so holding roughly
   straight is enough. L hands the whole approach over: out past the stern, a turn onto the lane, then in. */
let auto=false,lane=false;const gate=new V(),goal=new V(),leanAx=new V();
function approach(p,k,dt){
  const D=DIFF[opt.diff];gate.copy(tender.position);gate.y-=70;gate.z+=150;
  if(edge.dock){auto=!auto;sfx.ping(auto?660:440,2);p.rolling=null;msgs.length=0;say('Tallow',auto?'I have your controls, Petrel. Sit back.':'Your controls, Petrel.',0,true);}
  const dx=p.pos.x-gate.x,dy=p.pos.y-gate.y,dz=p.pos.z-gate.z,ax=Math.abs(dx),off=Math.hypot(dx,dy),s=dx<0?-1:1;
  lane=dz>0&&dz<2900&&p.fwd.z<-.5&&off<150+dz*.24;
  const inbound=dz>1000&&ax<dz*.4||dz>0&&off<90+dz*.3&&p.fwd.z<-.3,ahead=clamp(dz*.45,240,900);
  if(inbound)goal.set(-dx,clamp(-dy,-ahead*.5,ahead*.5),-ahead);
  else if(dz<700)goal.set(gate.x+s*Math.max(420,Math.min(ax,900)),gate.y+60,p.pos.z+700).sub(p.pos); // pass wide of the hull
  else goal.set(gate.x+s*Math.min(ax,600),gate.y+30,gate.z+2600).sub(p.pos);
  goal.normalize();
  const deep=SL.canyon.inside(p.pos.x,p.pos.z)&&p.pos.y<SL.canyon.TOP+70;if(deep&&auto){const d=p.fwd.z<0?1:-1,q=-p.pos.z+d*190;goal.set(SL.canyon.ctr(q)-p.pos.x,p.pos.y<90?70:125,-d*190).normalize();} // follow the river up and out first
  if(auto){k.x=k.y=k.yaw=k.thr=0;k.gun=k.boost=false;edge.roll=edge.rollL=edge.rollR=false;
    if(!deep&&!(inbound&&dz<900))for(const l of[200,450,800,1250]){const h=Math.max(0,heightAt(p.pos.x+goal.x*l,p.pos.z+goal.z*l));goal.y=Math.max(goal.y,(h+150-p.pos.y)/l);} // over the ridges
    goal.normalize();p.thr=inbound&&dz<1700?.3:.95;}
  else if(lane&&!(k.boost&&dz>1100)){k.boost=false;const soft=1-.6*D.help*clamp((1500-dz)/700,0,1);k.x*=soft;k.y*=soft; // gentler stick on short final
    p.thr=Math.min(p.thr,(clamp(136+(dz-500)*.032,136,205)-92)/130);}
}
function lean(p,k,dt){ // a light hand on the stick; steering hard overrides most of it
  const D=DIFF[opt.diff],h=D.help*(opt.assist?1:.4),dz=p.pos.z-gate.z,own=Math.min(1,Math.hypot(k.x,k.y));
  fw.set(0,0,-1).applyQuaternion(p.q);const a=fw.angleTo(goal);if(a>1e-3)R.turn(p.q,leanAx.crossVectors(fw,goal).normalize(),Math.min(a,h*(.62-.42*own)*dt));
  if(dz<900&&dz>0){const c=1-Math.exp(-dt*1.25*h*(1-.5*own));p.pos.x+=(gate.x-p.pos.x)*c;p.pos.y+=(gate.y-p.pos.y)*c;}
}
function recovery(){
  const p=player,D=DIFF[opt.diff];gate.copy(tender.position);gate.y-=70;gate.z+=150;rings.forEach((r,i)=>{r.mesh.position.set(gate.x,gate.y,tender.position.z+r.z);r.mesh.material.opacity=r.done?.12:i===ringN?1:.45;r.mesh.scale.setScalar(i===ringN?1+Math.sin(time*5)*.03:1);});
  // running lights lead the eye down the lane
  if(p.pos.distanceTo(gate)<4200)for(let i=0;i<13;i++){const z=i*165,g=.35+3.4*Math.pow(1-((time*1.15+i/13)%1),5);for(const s of[-1,1])SL.fx.glow(t1.set(gate.x+s*(38+i*2.4),gate.y-26-i*1.6,gate.z+z+20),10+i*.7,(lane?.35:1)*g,(lane?1:.72)*g,(lane?.6:.2)*g,.35);}
  if(p.pz!==undefined){const heading=p.fwd.z<-.5,off=Math.hypot(p.pos.x-gate.x,p.pos.y-gate.y);
    for(let i=ringN;i<rings.length;i++){const z=rings[i].mesh.position.z;if(p.pz>z&&p.pos.z<=z&&off<420){if(off<rings[i].r){rings[i].done=true;if(!auto){stats.rings++;score+=50;}sfx.ping(520+i*110,1);}ringN=i+1;}}
    if(lane)while(ringN<rings.length&&rings[ringN].mesh.position.z>p.pos.z+20)ringN++; // joined the lane part way along
    if(p.pz>gate.z&&p.pos.z<=gate.z&&heading){const slow=p.spd*KT<=D.fast;
      if(off<D.door&&slow){docked=true;phase='docked';objective='Aboard Longshore';endT=2.7;stats.auto=auto;score+=auto?100:250;stats.off=off;auto=lane=false;p.rolling=null;$('tland').hidden=true;sfx.dock();sfx.ping(523,4);return;}
      if(off<420){ringN=2;rings.forEach((r,i)=>{if(i>1)r.done=false;});stats.docks++;p.safe=2.5;say('Tallow',(off<D.door?'A little too fast. ':'Just wide of the door. ')+(touchy?'Tap Land and I will bring you round.':'Press '+binds.name('dock')+' and I will bring you round.'));}}}
  p.pz=p.pos.z;
}
function settle(dt){ // roll out along the hangar floor and stop under the lights
  const p=player,k=1-Math.exp(-dt*3.4);p.spd*=Math.exp(-dt*1.75);p.pos.z-=p.spd*dt;p.pos.x+=(tender.position.x-p.pos.x)*k;p.pos.y+=(tender.position.y-86-p.pos.y)*k;R.look(q1,t1.set(0,.03,-1).normalize());p.q.slerp(q1,k);
  p.fwd.set(0,0,-1).applyQuaternion(p.q);p.vel.copy(p.fwd).multiplyScalar(p.spd);p.boost=false;p.mesh.position.copy(p.pos);p.mesh.quaternion.copy(p.q);if(endT<.75)$('fade').style.opacity=1;}
function hull(){ // glancing the airship costs airframe
  const p=player.pos,t=tender.position;if(player.safe>0||docked||auto||lane)return;const x=(p.x-t.x)/56,y=(p.y-t.y)/54,z=(p.z-t.z)/236;if(x*x+y*y+z*z<1){hurt(player,opt.diff==='Breeze'?10:20);sfx.hit();player.safe=2;player.pos.y+=y>=0?70:-60;}}

/* ---------- camera, HUD ---------- */
function camera(dt){
  if(state==='board'){if(cam.view&&cam.view.enabled)cam.clearViewOffset();boarding.step(dt);SL.frame.bar+=(1-SL.frame.bar)*Math.min(1,dt*9);SL.frame.rush=0;SL.frame.grain=opt.grain?.5:-.15;return;}
  if(state==='load'&&tale.on&&castAt){castCamera(dt);return;}
  if(state==='bay'){const p=player.pos,a=-.72+Math.sin(bayT*.15)*.62,r=W<H?27:23.5;SL.frame.bar=SL.frame.rush=0;SL.frame.grain=opt.grain?.5:-.15;cam.up.copy(UP);cam.fov=W<H?52:42;cam.updateProjectionMatrix();cam.position.set(p.x+Math.sin(a)*r,p.y+2.6+Math.sin(bayT*.21)*1.5,p.z+Math.cos(a)*r);cam.lookAt(t1.copy(p).setY(p.y-.2));if(W>H)cam.setViewOffset(W,H,-W*.21,0,W,H);else cam.setViewOffset(W,H,0,H*.24,W,H);return;}
  if(state==='menu'||state==='load'){SL.frame.bar=SL.frame.rush=0;SL.frame.grain=opt.grain?.5:-.15;const a=time*.06+2.3,p=player.pos;cam.fov=50;cam.updateProjectionMatrix();cam.up.copy(UP);
    cam.position.set(p.x+Math.sin(a)*42,p.y+9+Math.sin(time*.13)*4,p.z+Math.cos(a)*42);cam.lookAt(p);if(W>H)cam.setViewOffset(W,H,-W*.2,H*.06,W,H);else cam.setViewOffset(W,H,0,H*.2,W,H);return;}
  if(cam.view&&cam.view.enabled)cam.clearViewOffset();
  const p=player;if(state==='down'){cam.position.addScaledVector(p.vel,dt*.12);cam.lookAt(p.pos);SL.frame.bar+=((opt.cine?1:0)-SL.frame.bar)*Math.min(1,dt*2);return;}
  camQ.slerp(p.rolling&&(!view||calm)?p.base:p.q,1-Math.exp(-dt*(view===1?14:4.6)));shake=Math.max(0,shake-dt*2);if(intro>0){intro-=dt;if(Object.keys(edge).some(k=>edge[k]&&k!=='view'))intro=Math.min(intro,.8);}
  const film=intro>.8||view===2;SL.frame.bar+=((film?(mission.canyon&&view!==2?.3:1):slowmo>0?.55:0)-SL.frame.bar)*Math.min(1,dt*(film?9:4));SL.frame.rush=calm||!opt.motion||view===2?0:clamp((p.spd-130)/230,0,1)*.9+p.burn*.15;SL.frame.grain=!opt.grain?-.15:calm?.3:.75;
  let f=opt.fov+clamp((p.spd-190)/135,0,1)*16;if(slowmo>0)f-=13*Math.sin(Math.min(1,slowmo/1.25)*PI);
  // the working view: a chase camera that falls back under power and leans with the turn
  if(view===1)t1.set(0,2.2,-8);else t1.set(clamp(p.w.z,-2,2)*.7,9.2-p.burn*.8,(W<H?46:34)+p.burn*5);const cq=view===1?(calm&&p.rolling?p.base:p.q):camQ,turned=lookStep(dt);if(turned&&view!==1)t1.applyQuaternion(lookQ);chasePos.copy(t1.applyQuaternion(cq)).add(p.pos);chaseQ.copy(camQ);if(turned)chaseQ.multiply(lookQ);
  if(!calm){const b=(p.burn*.10+clamp((p.spd-260)/500,0,.22)+shake)*.9*opt.shake;if(b>.01){chasePos.x+=rnd(-1,1)*b;chasePos.y+=rnd(-1,1)*b;}}
  if(film||intro>0)f=direct(p,dt,f);else{cam.position.copy(chasePos);cam.quaternion.copy(chaseQ);}
  cam.fov+=(f-cam.fov)*(cut?1:Math.min(1,dt*3.2));cut=false;cam.updateProjectionMatrix();p.mesh.visible=view!==1||film;
  unbury(cam.position,film?5:4);const gy=Math.max(0,landAt(cam.position.x,cam.position.z))+(film?5:4);if(cam.position.y<gy)cam.position.y=gy;}
/* ---------- the director ---------- */
// Outside shots are picked like a film unit would: a fixed camera as the jet screams past, a mount on the wing, a long lens from
// far off. Orientation is always a quaternion, so shots can blend into each other and into the chase view without a lurch.
let shot=null,intro=0,slowmo=0,cut=false;const introAt=new V(),chasePos=new V(),chaseQ=new Q(),aimQ=new Q(),m5=new T.Matrix4(),upv=new V(),eye=new V(),tgt=new V();
const SHOTS=[
  {n:'flyby',len:6,fov:38,set(p,s){const k=Math.random()<.5?-1:1;s.at=new V(k*rnd(16,30),rnd(-7,9),-p.spd*rnd(1.3,1.8)).applyQuaternion(p.q).add(p.pos);s.at.y=Math.max(s.at.y,heightAt(s.at.x,s.at.z)+7);},run(p,s){eye.copy(s.at);tgt.copy(p.pos);s.z=clamp(52-eye.distanceTo(p.pos)*.10,15,60);if(s.t>1&&eye.distanceTo(p.pos)>330)s.t=99;}},
  {n:'wing',len:5,fov:64,run(p){eye.set(-10.4,1.5,4.2).applyQuaternion(p.q).add(p.pos);tgt.set(5,-.6,-30).applyQuaternion(p.q).add(p.pos);},roll:1},
  {n:'nose',len:5,fov:46,run(p,s){eye.set(-7+s.t*1.2,1.4,-21).applyQuaternion(p.q).add(p.pos);tgt.set(0,.5,3).applyQuaternion(p.q).add(p.pos);},roll:.8},
  {n:'long lens',len:6.5,fov:15,run(p,s){eye.set(130,16+s.t*3,120-s.t*22).applyQuaternion(aimQ.setFromAxisAngle(UP,Math.atan2(-p.fwd.x,-p.fwd.z))).add(p.pos);tgt.copy(p.pos).addScaledVector(p.fwd,3);}},
  {n:'belly',len:4.5,fov:50,run(p){eye.set(7,-5.4,27).applyQuaternion(p.q).add(p.pos);tgt.set(-1,0,-14).applyQuaternion(p.q).add(p.pos);},roll:.6},
  {n:'orbit',len:7,fov:40,run(p,s){const a=s.t*.38+s.a;eye.set(Math.sin(a)*33,7+Math.sin(a*.7)*4,Math.cos(a)*33).add(p.pos);tgt.copy(p.pos);}}];
// Canyon opening: the camera is already racing up the river, alone. The jet comes from behind it, low and left, rips past in
// half a second inside its own burst of cloud, and settles into place.
function overtake(p){const e=INTRO-intro,u=clamp((e-.95)/.55,0,1),k=1-(1-u)**3;if(u<1)p.mesh.position.add(t1.set(-26,-15,86).applyQuaternion(camQ).multiplyScalar(1-k));p.mesh.visible=e>.9;
  if(!p.passed&&e>1.12){p.passed=true;sfx.sonic();shake=Math.max(shake,.9);if(opt.motion)SL.frame.ring={p:p.pos.clone().addScaledVector(p.fwd,20),t:0};}
  if(e>.95&&e<1.6)for(let i=0;i<4;i++){ball(vv,3,15).addScaledVector(p.vel,.9);SL.fx.smoke(t2.copy(p.mesh.position).addScaledVector(p.fwd,rnd(-9,5)).add(t3.set(rnd(-7,7),rnd(-2,3),rnd(-3,3))),vv,{s0:1.6,s1:rnd(6,11),life:rnd(.5,1.1),drag:1.4,lum:.95,op:.3});}}
const INTRO=3.1;
function direct(p,dt,f){
  let to=f;
  if(intro>0&&view!==2&&mission.canyon){overtake(p);shot=null;cam.position.copy(chasePos);cam.quaternion.copy(chaseQ);return f+10*sm(.2,1.4,intro);}
  if(intro>0&&view!==2){ // launch: the jet drops past the lens, then we look back at Longshore, then ease into the chase view
    if(!shot)cut=true;shot=shot||{t:0};const e=4.7-intro;
    if(e<1.85){eye.copy(introAt).add(t1.set(30,-9,-150));tgt.copy(p.pos).addScaledVector(p.fwd,6);to=46;}else{if(!shot.b){shot.b=true;cut=true;}eye.set(-17+(e-1.85)*2,3.2,-37).applyQuaternion(p.q).add(p.pos);tgt.set(3,1.5,10).applyQuaternion(p.q).add(p.pos);to=44;}
  }else{
    if(!shot||shot.t>=shot.d.len){let d;do d=SHOTS[Math.floor(Math.random()*SHOTS.length)];while(shot&&shot.d===d);shot={d,t:0,a:rnd(0,6)};if(d.set)d.set(p,shot);cut=true;}
    shot.t+=dt;shot.d.run(p,shot);to=shot.z||shot.d.fov;}
  upv.copy(UP);if(shot.d&&shot.d.roll)upv.lerp(up.set(0,1,0).applyQuaternion(p.q),shot.d.roll).normalize();
  unbury(eye,4);const fl=Math.max(0,heightAt(eye.x,eye.z))+4;if(eye.y<fl)eye.y=fl;m5.lookAt(eye,tgt,upv);aimQ.setFromRotationMatrix(m5);
  // an operator's hands are never perfectly still
  R.spin(aimQ,Math.sin(time*1.7)*.0028+Math.sin(time*4.3)*.0011,Math.sin(time*1.3+2)*.0032,Math.sin(time*.9)*.003,1);
  const k=intro>0&&intro<.8&&view!==2?1-sm(0,.8,intro):0;cam.position.copy(eye).lerp(chasePos,k);cam.quaternion.copy(aimQ).slerp(chaseQ,k);return lerp(to,f,k);}
const FN=(s,w)=>g2.font=(w||600)+' '+s+'px "Martian Mono",ui-monospace,Consolas,monospace';
const INK='rgba(11,37,48,.62)',FOAM='#eef7f0',GOLD='#ffd23f',PINK='#ff5c8a';
function text(s,x,y,col,al){g2.textAlign=al||'left';g2.lineWidth=3;g2.strokeStyle=INK;g2.strokeText(s,x,y);g2.fillStyle=col||FOAM;g2.fillText(s,x,y);}
const pv=new V();
function proj(p){pv.copy(p).applyMatrix4(cam.matrixWorldInverse);const beh=pv.z>-1;const f=1/Math.tan(cam.fov*PI/360),z=Math.max(Math.abs(pv.z),1);return{x:W/2+pv.x*f/z*H/2,y:H/2-pv.y*f/z*H/2,beh,on:false,d:-pv.z};}
function mark(p,col,label,size,box){const s=proj(p),mgn=44;s.on=!s.beh&&s.x>20&&s.x<W-20&&s.y>20&&s.y<H-20;g2.strokeStyle=col;g2.fillStyle=col;g2.lineWidth=2;
  if(s.on){if(box){const r=clamp(size*H/(s.d*1.1),11,70),c=r*.45;g2.beginPath();for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]]){g2.moveTo(s.x+a*r,s.y+b*(r-c));g2.lineTo(s.x+a*r,s.y+b*r);g2.lineTo(s.x+a*(r-c),s.y+b*r);}g2.stroke();if(label){FN(10.5);text(label,s.x,s.y+r+(box===2?33:15),col,'center');}s.r=r;}
    else{g2.beginPath();g2.moveTo(s.x-6,s.y-22);g2.lineTo(s.x+6,s.y-22);g2.lineTo(s.x,s.y-14);g2.fill();if(label){FN(10);text(label,s.x,s.y-28,col,'center');}}}
  else if(box||label){let dx=s.x-W/2,dy=s.y-H/2;if(s.beh){dx=pv.x;dy=-pv.y+Math.abs(pv.x)*.2;}const a=Math.atan2(dy,dx),rx=Math.min(W/2-mgn,H*.42),ry=H/2-(W<760?150:mgn+40),x=W/2+Math.cos(a)*rx,y=H/2+Math.sin(a)*ry;g2.save();g2.translate(x,y);g2.rotate(a);g2.beginPath();g2.moveTo(14,0);g2.lineTo(-6,-9);g2.lineTo(-1,0);g2.lineTo(-6,9);g2.fill();g2.restore();if(label&&box){FN(10);text(label,x,y+24,col,'center');}}
  return s;}
// the first flight on a touch screen gets three short hints, next to the thing they are about
let coach=0;function hints(){if(coach<=0||intro>.8||$('touch').classList.contains('hand'))return;const say=(s,x,y,al)=>{FN(12,700);const w=g2.measureText(s).width+20,l=al==='right'?x-w:x;g2.fillStyle='rgba(11,37,48,.78)';g2.fillRect(l,y-16,w,25);text(s,l+10,y+1,GOLD);},R_=!opt.lefty;
  if(!store.get('coached',false))say('Drag here to steer',R_?18:W-18,H-178,R_?'left':'right');const seen=store.get('coached',false),guns=!seen&&(looked||coach>6);if(guns||!looked)say(guns?(opt.help==='Off'?'Hold to fire':'Guns fire by themselves when you line up'):'Drag here to look around',R_?W-14-(mission.free?W<H?94:172:0):14+(mission.free?W<H?94:172:0),H-(mission.free?W<H?300:290:252),R_?'right':'left');if(coach<=.1)store.set('coached',true);}
function drawHud(){
  g2.setTransform(DPR,0,0,DPR,0,0);g2.clearRect(0,0,W,H);if(state==='board'&&boarding.t>.8){FN(11);text(touchy?'Tap to skip':'Any key to skip',W-24,H-24,'#a9cdc8','right');}if(state!=='fly'&&state!=='pause')return;
  if(view===2||intro>.8){const danger=missiles.some(m=>m.tgt===player)?'MISSILE':player.pull?(player.wall?'WALL':'PULL UP'):'';if(danger&&view===2){FN(16,700);text(danger,W/2,H*.2,danger==='MISSILE'?PINK:GOLD,'center');}return;}
  const p=player,wide_=H<480,sm_=W<760||wide_,L=sm_?16:28,cx=W/2;g2.lineJoin='round';
  // rain
  if(mission.storm&&!mission.eye&&!calm&&!SL.nature.on){g2.strokeStyle='rgba(200,205,255,.22)';g2.lineWidth=1.2;g2.beginPath();for(let i=0;i<70;i++){const a=i*2.399,r=((i*37+time*900)%900)/900,q=(.12+r*r)*W*.7;const x=cx+Math.cos(a)*q,y=H*.45+Math.sin(a)*q;g2.moveTo(x,y);g2.lineTo(x+Math.cos(a)*r*46,y+Math.sin(a)*r*46+6);}g2.stroke();}
  // everyone else
  for(const c of crafts){if(c.dead||c===p||c===target||unseen(c))continue;if(c.team===1)mark(c.pos,PINK,'',0,false);else if(c.type==='barge')mark(c.pos,'#9fe8d8',c.label+' '+Math.ceil(c.hp/c.max*100)+'%',0,false);else if(c.pos.distanceTo(p.pos)<4000&&!(c.type==='warship'&&c.pos.distanceTo(p.pos)<420)){const s=proj(c.pos);if(!s.beh&&s.x>0&&s.x<W&&!(p.wheels&&phase==='recover')){FN(10);text(c.label,s.x,s.y-20,'#9fe8d8','center');}}}
  // boresight
  const rng=target?target.pos.distanceTo(p.pos):900,b=proj(t1.copy(p.pos).addScaledVector(p.fwd,Math.max(400,rng)));
  if(!b.beh){g2.strokeStyle=FOAM;g2.lineWidth=2;g2.beginPath();g2.moveTo(b.x-18,b.y);g2.lineTo(b.x-6,b.y);g2.moveTo(b.x+6,b.y);g2.lineTo(b.x+18,b.y);g2.moveTo(b.x,b.y-14);g2.lineTo(b.x,b.y-5);g2.stroke();g2.fillStyle=FOAM;g2.fillRect(b.x-1,b.y-1,2,2);}
  if(tick_>0&&!b.beh){const i=tickBig?11:8,o=tickBig?21:14;g2.globalAlpha=Math.min(1,tick_/.1);g2.strokeStyle=tickBig?GOLD:FOAM;g2.lineWidth=2.5;g2.beginPath();for(const[a,c]of[[-1,-1],[1,-1],[1,1],[-1,1]]){g2.moveTo(b.x+a*i,b.y+c*i);g2.lineTo(b.x+a*o,b.y+c*o);}g2.stroke();g2.globalAlpha=1;}
  if(target&&unseen(target)&&!cue){FN(sm_?12:14,700);text('RAGWING IS DARK, WATCH FOR LIGHTNING',cx,H*.26,GOLD,'center');}
  if(cue&&phase==='fight'){FN(sm_?13:17,700);text(cue,cx,H*.26,GOLD,'center');}
  if(target&&!unseen(target)){
    const locked=lock>=1,s=mark(target.pos,locked?GOLD:PINK,(target.type==='trainer'&&target.label||target.def.name)+' '+(rng/1000).toFixed(1)+' km',target.def.r*1.5,2);
    if(s.on){const w=s.r*2;g2.fillStyle=INK;g2.fillRect(s.x-s.r,s.y-s.r-9,w,4);g2.fillStyle=PINK;g2.fillRect(s.x-s.r,s.y-s.r-9,w*clamp(target.hp/target.max,0,1),4);
      if(p.masked){FN(10);text('NO LINE OF SIGHT',s.x,s.y-s.r-26,FOAM,'center');}if(lock>.02){g2.strokeStyle=GOLD;g2.lineWidth=3;g2.beginPath();g2.arc(s.x,s.y,s.r+16,-PI/2,-PI/2+lock*2*PI);g2.stroke();if(locked){FN(11,700);text(p.m?'LOCKED':'RELOADING',s.x,s.y-s.r-26,GOLD,'center');}}}
    if(rng<1400){const l=proj(lead(p,target,t1));if(!l.beh){g2.strokeStyle=GOLD;g2.lineWidth=2;g2.beginPath();g2.arc(l.x,l.y,7,0,7);g2.stroke();}}
  }
  if(hand()&&(phase==='recover'||player.mine))landHud(p,sm_,cx);
  else if(phase==='recover'&&rings.length){const r=rings[ringN],round=r&&!lane&&p.pos.z<r.mesh.position.z+250,q=round?t1.copy(r.mesh.position).add(t2.set(0,0,1500)):r?r.mesh.position:field&&mission.to==='field'?field.at(t1,0,3,field.td):t1.copy(tender.position).add(t2.set(0,-70,150));
    mark(q,GOLD,(round?'Line up here ':r?'Ring ':mission.to==='field'?field.wire?'Flight deck ':'Runway ':'Hangar ')+(q.distanceTo(p.pos)/1000).toFixed(1)+' km',46,true);
    if(!mission.free||auto||lane||q.distanceTo(p.pos)<2600){FN(sm_?10:12);const LK=binds.name('dock'),land=touchy?'Tap Land for an automatic landing':LK+' for an automatic landing',n=auto?(touchy?'Longshore is flying. Tap Land to take over':'Longshore is flying. '+LK+' to take over'):lane?'In the lane. Speed is set, hold it steady':round?(mission.to==='field'?'Circle round behind the runway, or ':'Circle round behind the airship, or ')+(touchy?'tap Land':'press '+LK):p.fwd.z>-.6?'Turn north to face the rings, or '+(touchy?'tap Land':'press '+LK):land;text(n,cx,H*.26+24,lane||auto?'#9fe8d8':GOLD,'center');}}
  if(mission.free&&SL.world.city){const c=SL.world.city,d=Math.hypot(c[0]-p.pos.x,c[1]-p.pos.z);if(d>1300)mark(t1.set(c[0],180,c[1]),'#9fe8d8','City '+(d/1000).toFixed(1)+' km',60,true);}
  for(const m of missiles)if(m.tgt===p)mark(m.pos,PINK,'MISSILE',14,true);
  for(const b of bombs)if(b.p.z<p.pos.z)mark(b.p,PINK,'BOMB',8,true);
  {const g=reel.race.mark;if(g){const s=proj(g.pos);if(!s.beh&&s.x>0&&s.x<W){FN(10);text(g.name+' '+Math.round(g.pos.distanceTo(p.pos))+' m',s.x,s.y-20,'#9fe8ff','center');}}}
  for(const c of sky.columns){const d=Math.hypot(c.x-p.pos.x,c.z-p.pos.z);if(d<2600&&d>170&&p.pos.y<c.top)mark(t1.set(c.x,Math.max(c.h+120,p.pos.y),c.z),'#9fe8d8','Rising air',0,false);}
  if(way&&phase==='fight'&&!mission.blind)mark(way,GOLD,wayName+' '+(way.distanceTo(p.pos)/1000).toFixed(1)+' km',90,true);
  for(const q of pops){const s=proj(q.p);if(!s.beh){g2.globalAlpha=Math.min(1,q.t);FN(15,700);text(q.s,s.x,s.y-(1.6-q.t)*30,GOLD,'center');g2.globalAlpha=1;}}
  // heading strip
  const hd=(Math.atan2(p.fwd.x,-p.fwd.z)*180/PI+360)%360,tw=sm_?150:260;g2.save();g2.beginPath();g2.rect(cx-tw/2,0,tw,48);g2.clip();FN(10);
  for(let a=-60;a<=60;a+=5){const v=(Math.round(hd/5)*5+a+360)%360,x=cx+(a+Math.round(hd/5)*5-hd)*(tw/70);g2.fillStyle=FOAM;g2.fillRect(x-.5,14,1.5,v%15?4:8);if(v%45===0)text(['N','NE','E','SE','S','SW','W','NW'][v/45],x,36,GOLD,'center');else if(v%15===0)text(String(v),x,36,FOAM,'center');}g2.restore();g2.fillStyle=GOLD;g2.beginPath();g2.moveTo(cx-5,6);g2.lineTo(cx+5,6);g2.lineTo(cx,13);g2.fill();
  // objective and score
  FN(sm_?11.5:12);const top=wide_?26:sm_?64:30;if(sm_){const ws=objective.split(' ');let ln='',y=top;for(const w of ws){if((ln+w).length>(wide_?44:34)){text(ln,L,y);y+=15;ln='';}ln+=w+' ';}text(ln,L,y);text(String(score),L,y+18,GOLD);}else{text(objective,L,top);FN(12);text('Score '+score,L,top+20,GOLD);}
  // speed and altitude either side of the sight
  const kt=Math.round(p.spd*KT),ft=Math.round(p.pos.y*FT/10)*10,ox=Math.min(W*.3,250),yy=H/2;const slow=phase==='recover'&&lane&&kt>DIFF[opt.diff].fast&&p.pos.z-gate.z<900,high=mission.seen;
  if(sm_){FN(15);text(kt+' kt',L,H*.3,slow?PINK:FOAM);text(ft.toLocaleString('en-US')+' ft',W-L,H*.3,high?PINK:FOAM,'right');}
  else{FN(20);text(String(kt),cx-ox,yy,slow?PINK:FOAM,'right');text(ft.toLocaleString('en-US'),cx+ox,yy,high?PINK:FOAM);FN(10);text(slow?'knots, too fast to dock':'Mach '+p.mach.toFixed(2)+'  knots',cx-ox,yy+17,slow?PINK:'#a9cdc8','right');text(high?mission.canyon?'feet, get below the rim':'feet, get below 1,700':'feet',cx+ox,yy+17,high?PINK:'#a9cdc8');
    g2.fillStyle=INK;g2.fillRect(cx-ox-80,yy+27,80,5);g2.fillStyle=FOAM;g2.fillRect(cx-ox-80,yy+27,80*p.thr,5);g2.fillStyle=INK;g2.fillRect(cx-ox-80,yy+35,80,5);g2.fillStyle='#7fe9ff';g2.fillRect(cx-ox-80,yy+35,80*p.ab,5);}
  // radar
  if(mission.blind&&phase==='fight'){FN(10);const x=wide_?W-122-40:sm_?W-L-40:L+66,y=wide_?52:sm_?148:H-94;g2.strokeStyle='rgba(238,247,240,.25)';g2.lineWidth=1;g2.beginPath();g2.arc(x,y,sm_?40:66,0,7);g2.stroke();text('No radar',x,y+4,'#a9cdc8','center');}
  const R=sm_?40:66,rx=wide_?W-122-R:sm_?W-L-R:L+R,ry=wide_?12+R:sm_?108+R:H-28-R,yaw=Math.atan2(p.fwd.x,-p.fwd.z);if(!(mission.blind&&phase==='fight')){g2.fillStyle=INK;g2.beginPath();g2.arc(rx,ry,R,0,7);g2.fill();g2.strokeStyle='rgba(238,247,240,.4)';g2.lineWidth=1;for(const k of[1,.5]){g2.beginPath();g2.arc(rx,ry,R*k,0,7);g2.stroke();}
  g2.beginPath();g2.moveTo(rx,ry);g2.lineTo(rx-R*.5,ry-R*.86);g2.moveTo(rx,ry);g2.lineTo(rx+R*.5,ry-R*.86);g2.stroke();
  var blip=(q,col,s)=>{const dx=q.x-p.pos.x,dz=q.z-p.pos.z,c=Math.cos(-yaw),n=Math.sin(-yaw);let x=(dx*c-dz*n)/5000*R,y=(dx*n+dz*c)/5000*R;const d=Math.hypot(x,y);if(d>R-3){x*=(R-3)/d;y*=(R-3)/d;}g2.fillStyle=col;g2.fillRect(rx+x-s/2,ry+y-s/2,s,s);};
  if(tender)blip(tender.position,GOLD,7);if(field)blip(field.pos,GOLD,mission.to==='field'?8:5);for(const c of crafts)if(!c.dead&&c!==p&&!unseen(c))blip(c.pos,c.team?PINK:'#9fe8d8',c===target?7:5);for(const m of missiles)if(m.team)blip(m.pos,'#fff',3);
  g2.fillStyle=FOAM;g2.beginPath();g2.moveTo(rx,ry-5);g2.lineTo(rx+4,ry+4);g2.lineTo(rx-4,ry+4);g2.fill();}
  // airframe, missiles, flares
  const bx=sm_?L:W-28,al=sm_?'left':'right',by=sm_?H*.3+22:H-88,bw=sm_?92:170,x0=sm_?bx:bx-bw,hp=clamp(p.hp/p.max,0,1);
  FN(10);g2.fillStyle=INK;g2.fillRect(x0,by,bw,9);g2.fillStyle=hp<.35?PINK:FOAM;g2.fillRect(x0,by,bw*hp,9);text('Airframe '+Math.ceil(hp*100)+(p.limp>.04?p.side_>0?', pulls right':', pulls left':''),bx,by-6,hp<.35?PINK:FOAM,al);
  for(let i=0,n=p.mMax;i<n;i++){g2.fillStyle=i<p.m?GOLD:INK;g2.fillRect(x0+i*(bw/n),by+20,bw/n-4,8);}for(let i=0,n=p.fMax;i<n;i++){g2.fillStyle=i<p.fl?'#7fe9ff':INK;g2.fillRect(x0+i*(bw/n),by+(sm_?34:50),bw/n-4,6);}
  if(!sm_){text('Missiles',bx,by+42,FOAM,al);text('Flares',bx,by+70,FOAM,al);}
  // who is behind you, and how close
  {const s=tactics.six;if(s&&phase==='fight'&&!cue){FN(sm_?12:15,700);const d=s.pos.distanceTo(p.pos);if(Math.floor(time*4)%2||calm)text((s.label||s.def.name).toUpperCase()+' ON YOUR SIX, '+Math.round(d/10)*10+' m',cx,H*.72,PINK,'center');}}
  // warnings
  FN(sm_?14:18,700);const wy=H*.26;if(missiles.some(m=>m.tgt===p)){if(Math.floor(time*6)%2||calm)text(opt.help==='Full'?'MISSILE BEHIND YOU':p.boost?'MISSILE: OFF THE BURNER, FLARES'+(touchy?'':' ('+binds.name('flare')+')'):'MISSILE: FLARES'+(touchy?'':' ('+binds.name('flare')+')'),cx,wy,PINK,'center');}else if(p.pull){if(Math.floor(time*5)%2||calm)text(p.wall?'WALL':'PULL UP',cx,wy,GOLD,'center');}else if(p.out)text('LEAVING PATROL AREA, TURN BACK',cx,wy,GOLD,'center');else if(sky.word&&!cue)text(sky.word,cx,wy,sky.jam>0?FOAM:GOLD,'center');
  if(sky.up>0){FN(sm_?11:13,700);text('RISING AIR',cx,H*.68,'#9fe8d8','center');}
  const al_=wingman();if(al_){FN(sm_?10.5:12);text('Bracken '+ORDERS[order][0]+(touchy?'':'  ('+binds.name('order')+')'),L,sm_?(wide_?26:64)+(objective.length>(wide_?44:34)?15:0)+36:30+42,'#9fe8d8');}
}

/* ---------- flow ---------- */
let radio=null;
function stepRadio(dt){const el=$('radio');for(const m of msgs)m.age+=dt;if(radio){radio.d-=dt;if(radio.d<=0){radio=null;el.style.opacity=0;radioGap=.35;}}else if((radioGap-=dt)<=0){while(msgs.length&&msgs[0].age>24)msgs.shift();if(!msgs.length)return;radio=msgs.shift();el.textContent='';const b=document.createElement('b');b.textContent=radio.who;el.append(b,radio.txt);el.style.opacity=opt.subs?1:0;sfx.radio();const r=radio;if(r.v)sfx.say(r.v,true,s=>{if(s&&radio===r)r.d=s+.3;});}}
let radioGap=.6;
function pause(on){if(on&&state==='fly'){state='pause';$('ptext').textContent=objective+'.';$('pause').hidden=false;$('touch').hidden=true;sfx.tone(0,0);sfx.hold(true);$('resume').focus();}
  else if(!on&&state==='pause'){state='fly';$('pause').hidden=true;$('touch').hidden=!touchy;sfx.hold(false);}}
const BEAU=['Calm','Light air','Light breeze','Gentle breeze','Moderate breeze','Fresh breeze','Strong breeze','Near gale','Gale','Strong gale','Storm','Violent storm','Hurricane force'];
function show(title,txt,rows,next){state='debrief';sfx.hush();$('touch').hidden=true;sfx.tone(0,0);sfx.engine(false,0);sfx.mood=0;$('radio').style.opacity=0;$('hurt').style.opacity=0;$('dtitle').textContent=title;$('dtext').textContent=txt;$('dscore').hidden=!rows;$('dreel').hidden=!reel.clips.length;$('dreel').textContent=reel.clips.length>1?'Watch your kills':'Watch your kill';$('dcode').hidden=!(rows&&reel.race.last);$('dcode').textContent='Copy race code';$('dquit').onclick=()=>{if(nextUp!==null)sel=nextUp;menu();};const t=$('tally');t.textContent='';
  if(rows)rows.forEach((r,i)=>{const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=r[0];b.textContent=r[1];if(i===rows.length-1)a.className=b.className='sum';t.append(a,b);});$('dnext').textContent=next.label;dq=next.go;$('debrief').hidden=false;$('fade').style.opacity=0;$('dnext').focus();}
function fail(title,txt){if(state==='debrief')return;show(title,txt,null,{label:'Try again',go:()=>start(sel)});}
// how a practice landing went, in numbers you can try to beat
function landed(){const g=stats.land,k=player.dead?null:g&&g.g,T_={perfect:'Perfect landing',good:'Good landing',firm:'Firm landing',rough:'Rough landing',belly:'Belly landing'},tip=!k?'It got away from you. Slow down earlier, and make small corrections.':k==='perfect'?'You could do that in your sleep.':k==='belly'?'Next time, wheels first.':g.net?'You ran into the net. Touch down sooner'+(berth().wire?'.':', and brake.'):g.grass?'Keep it on the runway: small, early corrections.':g.sink>(berth().wire?7.9:5.9)?'You came down hard. Ease the nose up a little sooner.':g.off>5?'A little wide. Line up early and leave it alone.':'Tidy. Now do it again, smoother.';
  const b=store.get('drill',{}),id=idOf(mission),R=['belly','rough','firm','good','perfect'],best_=k&&(b[id]===undefined||R.indexOf(k)>b[id]);if(best_){b[id]=R.indexOf(k);store.set('drill',b);}
  show(k?T_[k]:'So close',tip,k?[['Speed at touchdown',g.kt+' knots'],['Sinking',Math.round(g.sink*FT*60/10)*10+' feet a minute'],['From the centre line',Math.round(g.off)+' m'],['Rings flown',stats.rings+' of 4'],['Your best here',T_[R[b[id]]]+(best_?', new':'')]]:null,{label:'Again',go:()=>again(1)});$('force').textContent='';$('ftext').textContent='';$('rank').textContent='';}
function win(){
  if(drill){landed();return;}
  if(mission.free){const g=stats.land;show('Down and safe',g?{perfect:'A perfect landing. The sky will keep.',good:'A good landing. The sky will keep.',firm:'A firm landing, but a landing. The sky will keep.',rough:'A rough one. She will need some paint.',belly:'Down on her belly. Next time, wheels first.'}[g.g]+' You touched down at '+g.kt+' knots, '+Math.round(g.off)+' m off centre, sinking '+Math.round(g.sink*FT*60/10)*10+' feet a minute.':'The runway has you. The sky will keep.',null,{label:'Fly again',go:()=>start(sel)});return;}
  const acc=stats.shots?stats.hits/stats.shots:0,D=DIFF[opt.diff],ab=Math.round(clamp(acc,0,1)*400),hb=Math.round(player.hp/player.max*300),base=score+ab+hb,total=Math.round(base*D.mul);
  const f=clamp(Math.round(base/mission.par*10),1,12),id=idOf(mission),old=best[id]||{s:0};if(total>old.s){best[id]={s:total,f};store.set('best',best);}
  $('force').textContent='';for(let i=1;i<=12;i++){const b=document.createElement('i');b.style.height=20+i*6.6+'%';if(i<=f)b.className='on';$('force').append(b);}$('ftext').textContent='Force '+f+', '+BEAU[f].toLowerCase()+(total>old.s&&old.s?'. New best!':'.');
  // the school keeps a board, and everybody is on it
  {const h=k=>{const q=Math.sin((mission.day||mission.sid)*12.9898+k*78.233)*43758.5453;return q-Math.floor(q);},list=[['Fulmar',10+Math.round(h(1))],['Tern',7+Math.round(3*h(2))],['Skua',6+Math.round(4*h(3))],['Bracken',4+Math.round(4*h(4))]],over=list.filter(r=>r[1]>f).sort((a,b)=>a[1]-b[1]),n=over.length+1;$('rank').textContent='School board: '+['','1st','2nd','3rd','4th','5th'][n]+' of 5'+(over.length?', just behind '+over[0][0]:', ahead of Fulmar');}
  const rows=[[mission.mock?'Paint hits':'Raiders brought down',mission.mock?stats.hits:stats.kills],['Time in the air',Math.floor(stats.time/60)+':'+String(Math.floor(stats.time%60)).padStart(2,'0')],['Gun accuracy, '+Math.round(acc*100)+'%','+'+ab],['Airframe left, '+Math.round(player.hp/player.max*100)+'%','+'+hb]];if(stats.extra)rows.push([stats.extra[0],'+'+stats.extra[1]]);for(const x of extras)rows.push([x[0],'+'+x[1]]);
  if(!endAs)rows.push(stats.land?[{perfect:'Perfect landing',good:'Good landing',firm:'Firm landing',rough:'Rough landing',belly:'Belly landing'}[stats.land.g]+', '+Math.round(stats.land.off)+' m off centre','+'+(stats.land.pts+stats.rings*50)]:stats.auto?['Landing, flown by Longshore','+'+(100+stats.rings*50)]:['Landing by hand, '+Math.round(stats.off)+' m off centre','+'+(250+stats.rings*50)]);if(D.mul>1)rows.push([opt.diff+' difficulty','x'+D.mul]);const first=!tale.save.done[mission.sid]&&!old.s&&!mission.key,pay=Math.round((base*D.mul/12*(mission.pay||1)+(first?160:0))/5)*5;bay.earn(pay);rows.push(['Salvage brought home','+'+pay]);rows.push(['Total',total.toLocaleString('en-US')]);stats.extra=null;
  tale.finished(mission.sid);const last=mission.sid===14,more=opt.story?tale.after(mission.sid):[],ending=()=>{sel=FREE;menu();},onward=SL.STORY.ORDER.includes(mission.sid)||SL.STORY.SIDE.includes(mission.sid)&&mission.sid!==SL.STORY.SIDE[SL.STORY.SIDE.length-1];if(first&&onward)nextUp=sel+1;const own_=endAs;endAs=null;
  show(own_?own_.title:last?'The storm is over':mission.to==='field'?'Down and safe':'Safe aboard',own_?own_.text:last?'The engine is at the bottom of the sea, and there is blue sky over every island on the chart.':mission.landed||(mission.to==='field'?'Wheels stopped, engine off. The ground crew is already refueling the Petrel.':'Longshore has you. The deck crew is already refueling the Petrel.'),rows,last?{label:more.length?'Continue':'Main menu',go:()=>more.length?tell(more,ending):ending()}:onward?{label:'Next: '+MISSIONS[sel+1].name,go:()=>start(sel+1)}:more.length?{label:'Continue',go:()=>tell(more,()=>menu())}:{label:'Fly it again',go:()=>start(sel)});
  $('dquit').onclick=last&&more.length?()=>tell(more,ending):!onward&&more.length?()=>tell(more,()=>menu()):()=>{if(nextUp!==null)sel=nextUp;menu();};if(more.length)sfx.ready_(more.flatMap(k=>SL.STORY.SCENES[k].lines.map(l=>l[2])));renderList();}
const bay=SL.garage({store,done:sid=>!!(tale.save.done[sid]||best[sid]),bought:()=>sfx.dock(),changed(){if(player&&player.fit){suit(player);if(state==='bay')player.rack.forEach(r=>r.visible=true);}},closed(){menu();$('o-bay').focus();}});let bayT=0;
function hangar(){sfx.init();$('menu').hidden=true;state='bay';bayT=0;phase='';tender.rotation.set(0,0,0);player.gear.set(1);SL.world.indoors=.22;SL.people.can&&SL.people.seat&&0;const p=player;p.pos.copy(tender.position).add(t2.set(-9,-91.9+SL.RIDE,46));p.q.setFromAxisAngle(UP,PI);p.spd=0;p.thr=0;p.burn=0;p.boost=false;place(p);player.rack.forEach((r,i)=>r.visible=i<p.m);bay.show();}
const cold=()=>{for(const f of [...player.plumes,...player.extra])f.visible=state!=='bay';};
let endAs=null;
let nextUp=null; // after a first win the menu moves on to the next sortie
let menuY=0;
function prepare(m){room.ready(SL.world.isReady(m)?1:.03);SL.world.load(m,p=>{if(mission===m)room.ready(Math.max(.03,Math.min(p,.98)));}).then(ok=>{if(ok){room.ready(1);if(!phone){const i=MISSIONS.indexOf(m);SL.world.prefetch([MISSIONS[(i+1)%MISSIONS.length]]);}}});}
function menu(){nextUp=null;{const i=MISSIONS.findIndex(m=>m.sid===30),d=MODES.dayOf(new Date());if(MISSIONS[i].day!==d)MISSIONS[i]=MODES.daily(new Date());}state='menu';playAs=null;SL.world.indoors=1;$('launch').disabled=false;sfx.hush();clearSortie();mission=MISSIONS[sel];prepare(mission);for(const s of['pause','debrief','loading','logbook'])$(s).hidden=true;$('touch').hidden=true;$('menu').hidden=false;$('fade').style.opacity=0;$('hurt').style.opacity=0;placeTender(-260,700,-900);setupPlayer(new V(0,640,3000));menuY=0;phase='';sfx.mood=0;sfx.hold(false);sfx.tone(0,0);sfx.engine(false,0);renderList();}
const tale=SL.teller({store,say:(n,f)=>sfx.say(n,false,f),hush:()=>sfx.hush(),again:(ids,then)=>tell(ids,()=>{menu();$('menu').hidden=true;then();},{replay:true}),reset:()=>{sel=0;renderList();},onScene:on=>{document.body.classList.toggle('telling',on);if(!on){castAt=null;SL.frame.bar=0;}},cut:who=>{if(who!==castAt||castT>4)castN++;castAt=who;castT=0;}});
{const n=tale.next();if(tale.begun())sel=n===undefined?FREE:MISSIONS.findIndex(m=>m.sid===n);}
const room=SL.menu({tale,missions:MISSIONS,sel:()=>sel,best:m=>best[idOf(m)],streak:()=>{let n=0;const d=new Date();if(!best['d'+MODES.dayOf(d)])d.setDate(d.getDate()-1);while(best['d'+MODES.dayOf(d)]){n++;d.setDate(d.getDate()-1);}return n;},choose:i=>{sel=i;},settle:()=>{if(state==='menu')menu();}}),renderList=()=>room.show(); // see menu.js
function flip(k){if(k==='diff'){const a=Object.keys(DIFF);opt.diff=a[(a.indexOf(opt.diff)+1)%a.length];}else opt[k]=!opt[k];store.set(k,opt[k]);if(k==='sound'||k==='voice'){sfx.mute();if(!opt[k])sfx.hush();}labels();}
function labels(){const s=(id,a,b)=>{const e=$(id);e.textContent=a+' ';const n=document.createElement('b');n.textContent=b;e.append(n);};s('o-diff','Difficulty',opt.diff);s('o-sound','Sound',opt.sound?'on':'off');s('o-help','Flying help',opt.help);s('o-assist','Flight assist',opt.assist?'on':'off');$('o-help').hidden=false;$('o-full').hidden=!(touchy&&document.fullscreenEnabled);}
$('o-assist').onclick=()=>{opt.assist=!opt.assist;store.set('assist',opt.assist);labels();};
$('o-help').onclick=()=>{const a=['Full','Some','Off'];opt.help=a[(a.indexOf(opt.help)+1)%3];store.set('help',opt.help);labels();};
$('o-full').onclick=()=>{const d=document;if(d.fullscreenElement)d.exitFullscreen();else d.documentElement.requestFullscreen().then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{});};
$('o-diff').onclick=()=>flip('diff');$('o-sound').onclick=()=>flip('sound');
// the key list under the menu always shows the keys in use
function keyList(){const d=$('keys');d.textContent='';for(const[k,t]of[[binds.steer(),'Steer'],[binds.name('gun'),'Guns'],[binds.name('missile'),'Missile'],[binds.name('flare'),'Flares'],[binds.name('boost'),'Afterburner'],[binds.name('roll'),'Roll']]){const w=document.createElement('div'),a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=t;w.append(a,b);d.append(w);}} // the rest are in Settings
binds.changed=()=>{keyList();for(const k in key)key[k]=false;if(state==='pause'&&phase==='recover')objective=mission.free?freeText():homeText();if(state==='pause')$('ptext').textContent=objective+'.';};
const saves=()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('squall-'))o[k]=localStorage.getItem(k);}return o;},unsave=t=>{try{const m=t.trim().match(/^SQP1\.([A-Za-z0-9+/=\s]+)$/),o=m&&JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s/g,'')))));return o&&typeof o==='object'&&Object.keys(o).length&&Object.entries(o).every(([k,v])=>k.startsWith('squall-')&&typeof v==='string')?o:null;}catch(e){return null;}};
const ui=SL.settings({opt,inFlight:()=>state==='pause',pack:()=>'SQP1.'+btoa(unescape(encodeURIComponent(JSON.stringify(saves())))),check:t=>!!unsave(t),unpack(t){const o=unsave(t);if(!o)return;for(const k of Object.keys(saves()))localStorage.removeItem(k);for(const k in o)localStorage.setItem(k,o[k]);location.reload();},
  set(k,v){opt[k]=v;store.set(k,v);if(k==='landHelp'){auto=lane=false;padT='';if(state==='pause'&&phase==='recover')$('ptext').textContent=(objective=mission.free?freeText():homeText())+'.';}if(k==='gfx'||k==='res'){slowT=slowN=0;detail();}else if(k==='sound'||k==='voice'||k[0]==='v'){sfx.mute();if(v===false)sfx.hush();}else{look();if(k==='tilt'&&v)tiltOn();padT='';}},
  closed(){labels();const back=state==='pause'?'pause':'menu';$(back).hidden=false;$(back==='pause'?'p-set':'o-set').focus();}});
const settings=()=>{$('menu').hidden=$('pause').hidden=true;ui.show();};$('o-set').onclick=$('p-set').onclick=settings;
$('launch').onclick=()=>{room.cancel();start(sel);};$('resume').onclick=()=>pause(false);$('restart').onclick=()=>start(sel,drill);$('o-prac').onclick=()=>{room.cancel();start(sel,true);};$('quit').onclick=menu;$('o-bay').onclick=hangar;$('o-log').onclick=()=>{$('menu').hidden=true;sfx.init();tale.log(MISSIONS,()=>{menu();$('o-log').focus();});};$('dnext').onclick=()=>dq&&dq();$('dreel').onclick=()=>reel.open();$('p-photo').onclick=()=>{$('hurt').style.opacity=0;reel.photo(false);};$('dcode').onclick=()=>{const c=reel.race.last.code,ok=()=>{$('dcode').textContent='Copied';},no=()=>{openRace(c);};try{navigator.clipboard.writeText(c).then(ok,no);}catch(e){no();}};
  const openRace=code=>{$('race').hidden=false;const f=reel.race.hasFriend,m=reel.race.mine,ck=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');$('rcin').value=code||'';$('rcsay').textContent=code?'Select the code and copy it.':f?'You are racing a friend\u2019s '+ck(f.t)+'.':m?'You are racing your own best, '+ck(m.t)+'.':'Finish the race once and your best run will fly beside you.';$('rcown').hidden=!f;$('rcmine').hidden=!m;$('rcin').focus();if(code)$('rcin').select();};
  $('o-race').onclick=()=>openRace();$('rcgo').onclick=()=>{const g=reel.race.friend($('rcin').value);$('rcsay').textContent=g?'That is a run of '+Math.floor(g.t/60)+':'+(g.t%60).toFixed(1).padStart(4,'0')+'. It will fly beside you in Cloudline.':'That is not a race code. Copy the whole thing, from SQ1 to the end.';if(g){$('rcin').value='';$('rcown').hidden=false;}};$('rcown').onclick=()=>{reel.race.friend(null);openRace();};$('rcmine').onclick=()=>{const m=store.get('ghost',null);$('rcin').value=m||'';$('rcin').select();try{navigator.clipboard.writeText(m).then(()=>{$('rcsay').textContent='Copied. Send it to a friend, and they can race you.';},()=>{$('rcsay').textContent='Select the code and copy it.';});}catch(e){$('rcsay').textContent='Select the code and copy it.';}};$('rcdone').onclick=()=>{$('race').hidden=true;};$('tpause').onclick=()=>pause(true);$('torder').onclick=()=>{edge.order=true;};
addEventListener('touchstart',()=>{if(!touchy){touchy=true;labels();if(state==='fly')$('touch').hidden=false;}},{passive:true});

function strike(x,z){const g=new Geo(),y1=Math.max(0,landAt(x,z));let px=x+rnd(-90,90),pz=z+rnd(-90,90),y=2600;while(y>y1){const k=clamp((y-y1)/2600,0,1),nx=x+rnd(-70,70)*k,nz=z+rnd(-70,70)*k,ny=Math.max(y1,y-rnd(110,220));g.quad([px-6,y,pz],[px+6,y,pz],[nx+6,ny,nz],[nx-6,ny,nz],'#fff');g.quad([px,y,pz-6],[px,y,pz+6],[nx,ny,nz+6],[nx,ny,nz-6],'#fff');px=nx;pz=nz;y=ny;}
  if(boltMesh){scene.remove(boltMesh);boltMesh.geometry.dispose();}boltMesh=new T.Mesh(g.done(),new T.MeshBasicMaterial({color:new T.Color(26,25,34),transparent:true,side:T.DoubleSide}));scene.add(boltMesh);lightning=.8;nextBolt=Math.max(nextBolt,3);if(player)sky.bolt(Math.hypot(x-player.pos.x,z-player.pos.z));t1.set(x,Math.max(y1+4,3),z);SL.fx.fireball(t1.clone(),.8);const at=t1.clone();after(Math.min(1.2,at.distanceTo(player.pos)/1700),()=>sfx.thunder(at));}
function storm(dt){if(!mission||!mission.storm||state==='menu'||state==='load'||state==='bay')return;nextBolt-=dt;if(nextBolt<=0){nextBolt=rnd(6,12)/(mission.wild||1);lightning=1;const a=rnd(0,6.3),r=rnd(1800,4200)/Math.sqrt(mission.wild||1),x=player.pos.x+Math.cos(a)*r,z=player.pos.z+Math.sin(a)*r,g=new Geo();let px=x,pz=z,y=2400;while(y>0){const nx=px+rnd(-130,130),nz=pz+rnd(-130,130),ny=y-rnd(120,260);g.quad([px-7,y,pz],[px+7,y,pz],[nx+7,ny,nz],[nx-7,ny,nz],'#fff');g.quad([px,y,pz-7],[px,y,pz+7],[nx,ny,nz+7],[nx,ny,nz-7],'#fff');px=nx;pz=nz;y=ny;}
    if(boltMesh){scene.remove(boltMesh);boltMesh.geometry.dispose();}boltMesh=new T.Mesh(g.done(),new T.MeshBasicMaterial({color:new T.Color(26,25,34),transparent:true,side:T.DoubleSide}));scene.add(boltMesh);after(r/1700,()=>sfx.thunder(new V(x,500,z)));if(state==='fly')sky.bolt(r);}
  lightning=Math.max(0,lightning-dt*1.6);if(boltMesh)boltMesh.material.opacity=lightning;SL.world.flash(lightning*(calm?.12:1));$('flash').style.opacity=calm?0:lightning*.12;}
function step(dt){
  time+=dt;if(state==='pause')return;if(state==='bay')bayT+=dt;
  if(state==='photo'||state==='replay'){const lift=v=>{unbury(v,4);const g=Math.max(0,landAt(v.x,v.z))+3;if(v.y<g)v.y=g;};if(cam.view&&cam.view.enabled)cam.clearViewOffset();if(state==='replay'){reel.play(dt);reel.camera(cam,dt,lift);stepBullets(dt);stepBlasts(dt);stepPuffs(dt);SL.frame.bar+=(1-SL.frame.bar)*Math.min(1,dt*9);SL.frame.rush=0;SL.frame.grain=opt.grain?.7:-.15;}else{reel.frame(cam,lift);SL.frame.bar=0;SL.frame.rush=0;SL.frame.grain=opt.grain?.35:-.15;dt=0;}cam.updateMatrixWorld();if(state==='replay')sfx.world(dt,cam,player,[],[],2,false,false);SL.fx.flush(reel.hero);SL.world.update(dt,cam.position,reel.hero,cam);for(const k in edge)edge[k]=false;return;}
  if(state==='menu'||state==='load'){const p=player;p.pos.z-=130*dt;if(p.pos.z<-9000)p.pos.z+=18000;let g=0;for(let i=0;i<9;i++)g=Math.max(g,heightAt(p.pos.x,p.pos.z-i*170));const y=Math.max(330,g+190);menuY=menuY?menuY+(y-menuY)*Math.min(1,dt*.7):y;p.pos.y=menuY;p.q.setFromAxisAngle(AZ,-Math.sin(time*.5)*.24);p.thr=.5;p.spd=130;place(p);if(tale.on){tender.position.set(p.pos.x-330,p.pos.y+40,p.pos.z-620);tender.updateMatrixWorld();for(const k in cast){const c=cast[k];c.pos.copy(c.off).add(p.pos);c.q.setFromAxisAngle(AZ,Math.sin(time*.43+c.seed)*.12);c.spd=140;place(c);}}else tender.position.set(p.pos.x-330,p.pos.y+70,p.pos.z-1000);}
  else if(state==='fly'){
    stats.time+=dt;for(const c of crafts)if(!c.stocked)stock(c);if(!player.ground)reel.step(time);for(const t of timers.slice())if((t.t-=dt)<=0){timers.splice(timers.indexOf(t),1);t.f();}
    {const home=hand()&&(phase==='recover'||phase==='rollout'||phase==='docked');sway+=((home?.24:1)-sway)*Math.min(1,dt*.5);} // she turns out of the wind for a landing
    if(mission.storm){tender.position.set(tenderBase.x+Math.sin(time*.35)*26*sway,tenderBase.y+Math.sin(time*.55)*20*sway,tenderBase.z);tender.rotation.z=Math.sin(time*.4)*.05*sway;}SLIP.step(dt);SL.nature.dry=SL.world.indoors<1||Math.abs(cam.position.x-SLIP.pos.x)<33&&Math.abs(cam.position.z-SLIP.pos.z-55)<95&&Math.abs(cam.position.y-SLIP.pos.y-20)<21;
    if(phase!=='docked')fly(dt);
    if(field){field.step&&field.step(dt);field.lights(cam.position,time,mission.night||0,phase==='recover'&&mission.to==='field');}
    if(state==='fly'&&phase!=='docked'&&!player.ground){hull();if(!drill)mission.tick(dt);if(phase==='recover'&&state==='fly'){if(hand())meet(dt);else if(field&&mission.to==='field')touchdown();else recovery();}}
    if(phase==='docked'){if(player.ground){(player.mine?rollOut:taxi)(dt);if(endT<.35)$('fade').style.opacity=1;}else settle(dt);if(endT-dt<=0&&player.ground&&!drill&&!(player.mine&&(berth().roof||stats.land.g==='belly'||stats.land.g==='rough'))&&opt.cine&&!calm&&!homed&&SL.people.ready(crewOf(mission))){homed=true;endT=0;$('fade').style.opacity=0;for(const c of crafts)if(c!==player&&c.ally)c.mesh.visible=false;$('touch').hidden=true;player.boost=false;state='board';phase='board';objective='';boarding.start({wing:mission.wing,jet:player,mat,G,scene,kind:'home',night:mission.night>1},()=>{state='fly';phase='docked';win();});return;}if((endT-=dt)<=0){win();return;}}
    for(const c of crafts)if(c!==player&&!c.dead&&state!=='debrief')think(c,dt);
  }else if(state==='down'){for(const c of crafts)if(!c.dead&&c!==player)think(c,dt);if((endT-=dt)<=0){if(drill){landed();return;}if(player.lost){show('So close','The landing got away from you, and '+(berth().roof?'Longshore':'the crew')+' fished you out. The sortie still counts if you bring the next one down.',null,{label:'Try landing again',go:again});return;}if(mission.down){mission.down();return;}fail(mission.as?'Linnet is down':'Petrel is down',(mission.as?'You bailed out, and Wren came for you in a very small boat. ':'You bailed out and Longshore fished you from the water. ')+(opt.diff==='Breeze'?'Break off when the airframe runs low: it patches itself after a few quiet seconds.':'Lower the difficulty in the main menu if the raiders are winning.'));return;}}
  if(state==='board'){stepRadio(dt);if(field)field.lights(cam.position,time,mission.night||0,false);if(Object.keys(edge).some(k=>edge[k]))boarding.end();}
  else if(state!=='menu'&&state!=='debrief'&&state!=='load'&&state!=='bay'){stepBullets(dt);stepMissiles(dt);storm(dt);stepFlares(dt);stepBlasts(dt);
    if(tick_>0)tick_-=dt;
    crafts=crafts.filter(c=>!c.dead||c===player||c===ace);for(const q of pops)q.t-=dt;pops=pops.filter(q=>q.t>0);tactics.tick(dt);stepRadio(dt);const h=$('hurt');if(+h.style.opacity>0)h.style.opacity=Math.max(0,h.style.opacity-dt*1.6);}
  for(const c of crafts)dress(c,dt);if(state==='fly'||state==='down')for(const c of crafts)skim(c,dt);shadows();stepPuffs(dt);for(const k in edge)edge[k]=false;camera(dt);cam.updateMatrixWorld();sfx.world(dt,cam,player,crafts,missiles,view,slowmo>0,state==='fly'||state==='down');SL.fx.flush(player.pos);SL.world.update(dt,cam.position,player.pos,cam);
}
let last=0,slowT=0,slowN=0,fpsT=0,fpsN=0;
// the 3D view waits until its graphics programs are built (see warm.js); the menu does not
let live=false,building=0,line_=Promise.resolve();const warm=SL.warmer(renderer);
function draw3(r,dt){SL.fx.upload();if(player)SL.ripple.step(r,state==='pause'||state==='photo'?0:Math.min(dt,.05),player.pos,player.fwd);SL.frame.render(r,scene,cam,reel.tint(mission),reel.on?reel.hero:player&&player.pos,dt);}
SL.world.warm=warm;SL.world.prime=()=>line_=line_.then(async()=>{building++;try{await warm(r=>{r.compile(scene,cam);SL.fx.upload();if(player)SL.ripple.step(r,.05,player.pos,player.fwd);SL.frame.rehearse(r,scene,cam,mission,player&&player.pos);});}finally{building--;live=true;document.body.classList.add('live');crewCall();SL.ripple.clear();SL.clouds.use(SL.clouds.on);}});
function paint(dt){pads();if(coach>0&&state==='fly'&&intro<=.8)coach-=dt;if(live&&!building)draw3(renderer,dt);drawHud();if(state==='fly'&&touchy)hints();}
function frame(t){if(gone)return;requestAnimationFrame(frame);const ms=t-last,dt=Math.min(.05,ms/1000||0);last=t;const slow=slowmo>0&&state==='fly';if(slow)slowmo-=dt;step(slow?dt*lerp(1,.3,Math.sin(Math.min(1,slowmo/1.25+.12)*PI)):dt);paint(dt);
  // drop the 3D resolution if this machine cannot keep up
  if(opt.fps){fpsT+=ms;fpsN++;if(fpsT>500){$('fps').textContent=Math.round(fpsN*1000/fpsT)+' fps';fpsT=fpsN=0;}}
  if(opt.gfx==='Auto'&&ms<120&&state==='fly'){slowT+=ms;if(++slowN>=60){const f=slowT/slowN;if(f>(rung<2?19.5:rung<4?23:27)){if(calmT<9&&ceil_<=rung)ceil_=rung+1;if(rung<RUNGS.length-1)climb(rung+1);}else if(f<17.6){if((calmT+=slowT/1000)>30&&rung>ceil_)climb(rung-1);}else calmT+=slowT/1000;slowT=slowN=0;}}}
labels();keyList();look();menu();{const m=MISSIONS[sel];sfx.ready_([...tale.due(m.sid).flatMap(k=>SL.STORY.SCENES[k].lines.map(l=>l[2])),m.sid===30?'brief-0':'brief-'+m.sid,...Object.keys(VOICE).filter(k=>/hit|swim|clean|wire|have|yours|wing|clear/.test(k)),...(phone?[]:[...MISSIONS.filter(m=>m.sid!==30).map(m=>'brief-'+m.sid),...Object.keys(LINES)])]);} // a phone fetches the rest as it is neededif(document.fonts&&document.fonts.load)document.fonts.load('600 12px "Martian Mono"');
window.squall={reel,tale,bay,hangar,modes:MODES,missions:MISSIONS,live:()=>live&&!building,programs:()=>renderer.info.programs.length,step,start,lk,stick:(x,y)=>{tx=x;ty=y;},touch:v=>{touchy=v;labels();},pads,tap:k=>{edge[k]=true;},menu,key,recover,opt,ui,binds,berth,talk:()=>landTalk(player),again,get s(){return{stats,state,phase,auto,lane,sfx,time,qual,lightning,score,player,target,lock,crafts,missiles,flares,rings,ringN,tender,objective,stats,mission,way,wayFirst};},draw:paint,cam,info:()=>renderer.info.render,film:o=>{if('view'in o)view=o.view;if('intro'in o)intro=o.intro;if('shot'in o){view=2;shot={d:SHOTS[o.shot],t:0,a:1};if(shot.d.set)shot.d.set(player,shot);cut=true;}return{view,intro,slowmo,shot:shot&&shot.d&&shot.d.n};}};
requestAnimationFrame(frame);
})();
