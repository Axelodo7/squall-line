// The shape of the Narrows, shared by the worker that carves it, the shaders that draw it and the game that flies through it.
window.SL = window.SL || {};
(() => {
  'use strict';
  const phone = matchMedia('(pointer:coarse)').matches, f = v => v.toFixed(5);
  // routes that the other lands keep clear: a shipping lane through the ice, a railway through the dunes, a ring among the towers
  const LANES = SL.LANES = { SRC: 'const ice=z=>260*Math.sin(z*.00055)+90*Math.sin(z*.0016+1),rail=z=>900*Math.sin(z*.00042)+260*Math.sin(z*.0011+1),ring=2700,crater=[0,-2400],locks=[[820,1250],[-1480,180],[760,-1330]];' };
  Object.assign(LANES, new Function(LANES.SRC + 'return{ice,rail,ring,crater,locks};')());
  // s runs down the canyon (s = -z). NS columns of rock by NY rows DY meters apart; the ground map is NX wide and reaches XW either side.
  const Q = SL.STRATA = {
    NS: phone ? 4096 : 8192, NY: 176, DY: 2.2, NX: 512, XW: 400, S0: -8400, SLEN: 16800, TOP: 372, phone,
    // beds from the river up: thickness, how far the face steps back over that height, hard or soft, color
    BEDS: [[26, 34, 0, '#8d5038'], [60, 5, 1, '#b4573a'], [14, 15, 0, '#7a4335'], [30, 3, 1, '#c8784e'], [20, 24, 0, '#8e5845'], [78, 7, 1, '#ad482d'], [12, 14, 0, '#6d3932'], [22, 3, 1, '#d6a075'], [18, 22, 0, '#985842'], [58, 5, 1, '#bf633e'], [34, 40, 0, '#d9b78e']],
    ARCHES: [{ s: -3050, w: 92, h: 116, t: 40, hz: 21 }, { s: 1750, w: 84, h: 98, t: 52, hz: 24 }, { s: 5300, w: 96, h: 128, t: 34, hz: 18 }],
    SHAPE: 'const ctr=s=>210*Math.sin(s*.00105)+95*Math.sin(s*.0026+1.3)+22*Math.sin(s*.0063+.4),dip=s=>9*Math.sin(s*.0021+.7)+4*Math.sin(s*.0083);'
  };
  Object.assign(Q, new Function(Q.SHAPE + 'return{ctr,dip};')()); const n = Q.ARCHES.length, B = Q.BEDS;
  // uNK: how far from the eye the detailed rock reaches (0 = no canyon), first s, length, half width. uNar: ground height, height where the sun clears the rim.
  Q.MAP = `
uniform highp sampler2D uNar;uniform vec4 uNK,uAr[${n}];uniform vec2 uAr2[${n}];
float nCtr(float s){return 210.*sin(s*.00105)+95.*sin(s*.0026+1.3)+22.*sin(s*.0063+.4);}
bool inNar(vec3 p){return uNK.x>.5&&-p.z>uNK.y+8.&&-p.z<uNK.y+uNK.z-8.&&abs(p.x-nCtr(-p.z))<uNK.w-2.;}
// both answers from one lookup: x ground, y sun height; false outside the canyon
bool narAt(vec3 p,out vec2 h){h=vec2(0.);if(uNK.x<.5)return false;float s=-p.z,x=p.x-nCtr(s);if(s<uNK.y+8.||s>uNK.y+uNK.z-8.||abs(x)>uNK.w-2.)return false;h=textureLod(uNar,vec2((s-uNK.y)/uNK.z,(x+uNK.w)/(2.*uNK.w)),0.).rg;return true;}
vec2 narrows(vec3 p){return textureLod(uNar,vec2((-p.z-uNK.y)/uNK.z,(p.x-nCtr(-p.z)+uNK.w)/(2.*uNK.w)),0.).rg;}
`;
  // the stone arches throw their own shadow bands across the canyon
  Q.SHADE = `
float archSun(vec3 p){float v=1.;for(int i=0;i<${n};i++){float dz=uAr[i].x-p.z,t=dz/(abs(uSun.z)<.02?.02:uSun.z);if(abs(dz)<700.&&t>0.){vec3 q=p+uSun*t;float a=q.x-uAr[i].y,x=a/uAr[i].z,k=1.-x*x,lo=k>0.?uAr[i].w*pow(k,.42):-9.,hi=uAr[i].w+uAr2[i].x+x*x*22.;if(abs(a)<152.)v*=1.-.92*smoothstep(-5.,5.,q.y-lo)*smoothstep(-5.,5.,hi-q.y);}}return v;}
`;
  Q.ROCK = `
uniform vec3 uBed[${B.length}];
const float THK[${B.length}]=float[${B.length}](${B.map(b => f(b[0])).join(',')});
float nDip(float s){return 9.*sin(s*.0021+.7)+4.*sin(s*.0083);}
int bedAt(float s,float y){float yy=y+nDip(s),b=0.;int k=0;for(int i=0;i<${B.length - 1};i++){b+=THK[i];if(yy>b)k=i+1;}return k;}
`;
})();
