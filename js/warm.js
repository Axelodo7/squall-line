// Getting the graphics ready without freezing the page. A browser builds the small programs that draw land, sky, water and metal
// the first time each is needed, one after another, and nothing else can happen meanwhile: on a first visit that took eight
// seconds. So the scene is first drawn by a renderer whose graphics card is a stand-in. It draws nothing, but it hears which
// programs are asked for. Those are then built side by side in the background, and when the real renderer asks for one of them it is
// handed the finished article.
window.SL = window.SL || {};
SL.warmer = real => {
  'use strict';
  const T = THREE, gl = real.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'), DONE = 0x91B1, shelf = new Map(), key = (srcs, names) => srcs.join('\u0000') + JSON.stringify(names); let list = [];
  // the counter where the real renderer collects them: each finished program is given out once, because it remembers its own settings
  const text = new WeakMap(), parts = new WeakMap(), given = new WeakMap(), base = {}; for (const k of ['shaderSource', 'compileShader', 'attachShader', 'bindAttribLocation', 'linkProgram', 'getShaderInfoLog', 'getShaderParameter']) base[k] = gl[k].bind(gl);
  const late = new WeakSet(), build = s => { if (!late.has(s)) { late.add(s); base.compileShader(s); } }, own_ = p => { let o = parts.get(p); if (!o) parts.set(p, o = { sh: [], names: [] }); return o; };
  gl.shaderSource = (s, src) => { text.set(s, src); base.shaderSource(s, src); }; gl.compileShader = () => {}; gl.attachShader = (p, s) => { own_(p).sh.push(s); base.attachShader(p, s); }; gl.bindAttribLocation = (p, i, n) => { own_(p).names.push([i, n]); base.bindAttribLocation(p, i, n); };
  gl.linkProgram = p => { const o = own_(p), ready = shelf.get(key(o.sh.map(s => text.get(s)), o.names)); if (ready && ready.length) { given.set(p, ready.pop()); return; } SL.cold = (SL.cold || 0) + 1; o.sh.forEach(build); base.linkProgram(p); };
  gl.getShaderInfoLog = s => late.has(s) ? base.getShaderInfoLog(s) : ''; gl.getShaderParameter = (s, e) => late.has(s) ? base.getShaderParameter(s, e) : true;
  for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation', 'useProgram', 'deleteProgram']) { const f = base[k] = gl[k].bind(gl); gl[k] = (p, a) => f(p && given.get(p) || p, a); }
  const pass = new Set(['getParameter', 'getExtension', 'getSupportedExtensions', 'getShaderPrecisionFormat', 'getContextAttributes', 'getInternalformatParameter', 'isContextLost']), nil = () => {};
  const own = {
    createShader: type => ({ type, src: '' }), shaderSource: (s, src) => { s.src = src; }, createProgram: () => ({ parts: [], names: [] }), attachShader: (p, s) => { p.parts.push(s); }, bindAttribLocation: (p, i, n) => { p.names.push([i, n]); },
    linkProgram: p => { list.push(p); },
    getProgramParameter: (p, e) => e === gl.ACTIVE_UNIFORMS || e === gl.ACTIVE_ATTRIBUTES ? 0 : true, getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '', getUniformLocation: () => null, getAttribLocation: () => -1, checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE, getError: () => 0
  };
  const memo = Object.create(null), stand = new Proxy(Object.create(WebGL2RenderingContext.prototype), { get(_, k) {
    if (k in memo) return memo[k]; const v = gl[k]; if (typeof v !== 'function') return v;
    return memo[k] = own[k] || (pass.has(k) ? v.bind(gl) : /^create/.test(k) ? () => ({}) : nil); }, set: () => true });
  const ear = new T.WebGLRenderer({ canvas: document.createElement('canvas'), context: stand });
  for (const k of ['outputEncoding', 'toneMapping', 'toneMappingExposure', 'physicallyCorrectLights']) ear[k] = real[k]; ear.shadowMap.enabled = real.shadowMap.enabled; ear.shadowMap.type = real.shadowMap.type;
  const rest = ms => new Promise(r => setTimeout(r, ms));
  // draw is handed the stand-in; note hears how far along the building is, 0 to 1
  return async (draw, note) => {
    try { draw(ear); } catch (e) { console.warn('warm-up skipped: ' + e.message); }
    const todo = list, made = new Map(); list = []; if (!todo.length) return 0;
    const part = s => { const k = s.type + s.src; let r = made.get(k); if (!r) { r = gl.createShader(s.type); base.shaderSource(r, s.src); base.compileShader(r); made.set(k, r); } return r; };
    const work = todo.map(p => () => { const r = gl.createProgram(); for (const s of p.parts) base.attachShader(r, part(s)); for (const [i, n] of p.names) base.bindAttribLocation(r, i, n); base.linkProgram(r); return { r, k: key(p.parts.map(s => s.src), p.names) }; }), keep = o => { if (!base.getProgramParameter(o.r, gl.LINK_STATUS)) return; const a = shelf.get(o.k); if (a) a.push(o.r); else shelf.set(o.k, [o.r]); };
    if (par) {
      let left = work.map(f => f()); const n = left.length, end = performance.now() + 30000;
      while (left.length && performance.now() < end && !gl.isContextLost()) { await rest(24); left = left.filter(o => { if (!base.getProgramParameter(o.r, DONE)) return true; keep(o); return false; }); if (note) note(1 - left.length / n); }
    } else for (let i = 0; i < work.length; i++) { keep(work[i]()); if (note) note((i + 1) / work.length); await rest(8); } // one at a time, with room for the page to answer in between
    for (const s of made.values()) gl.deleteShader(s);
    return todo.length;
  };
};
