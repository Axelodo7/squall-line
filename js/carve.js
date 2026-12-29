// World builder. carveMain is turned into a Web Worker by world.js, so it must stay self-contained.
// Jobs: 'sky'   -> Rayleigh + Mie scattering solved into a lookup table, plus sun and ambient light
//       'tiles' -> tiling detail textures used for splatting, waves and clouds
//       'land'  -> height field, hydraulic erosion, thermal slumping, baked normals, shadow and occlusion
function carveMain(scope) {
  'use strict';
  const N = 1024, MASK = N - 1, S = 30720, CELL = S / N;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Gradient noise on a wrapping lattice, so every map tiles and the world has no edge.
  function perlin(seed) {
    const r = rng(seed), p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) { p[i] = i; const a = r() * 6.2831853; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
    return (x, y, per) => {
      const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
      let x0 = X % per; if (x0 < 0) x0 += per; let y0 = Y % per; if (y0 < 0) y0 += per;
      const x1 = x0 + 1 === per ? 0 : x0 + 1, y1 = y0 + 1 === per ? 0 : y0 + 1;
      const a = p[p[x0 & 255] + (y0 & 255)], b = p[p[x1 & 255] + (y0 & 255)], c = p[p[x0 & 255] + (y1 & 255)], d = p[p[x1 & 255] + (y1 & 255)];
      const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
      const n0 = gx[a] * u + gy[a] * v, n1 = gx[b] * (u - 1) + gy[b] * v, n2 = gx[c] * u + gy[c] * (v - 1), n3 = gx[d] * (u - 1) + gy[d] * (v - 1);
      const t0 = n0 + (n1 - n0) * su, t1 = n2 + (n3 - n2) * su;
      return (t0 + (t1 - t0) * sv) * 1.5;
    };
  }
  const fbm = (n, u, v, f, o, g) => { let a = 1, t = 0, s = 0; for (let i = 0; i < o; i++) { t += a * n(u * f, v * f, f); s += a; a *= g; f *= 2; } return t / s; };
  const ridged = (n, u, v, f, o, g) => { let a = 1, t = 0, s = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(n(u * f, v * f, f)); r *= r * w; w = clamp(r * 1.6, 0, 1); t += a * r; s += a; a *= g; f *= 2; } return t / s; };

  const fl = new Float32Array(1), il = new Int32Array(fl.buffer);
  function half(v) { fl[0] = v; const x = il[0]; let b = x >> 16 & 0x8000, m = x >> 12 & 0x07ff; const e = x >> 23 & 0xff; if (e < 103) return b; if (e > 142) return b | 0x7bff; if (e < 113) { m |= 0x0800; return b | (m >> 114 - e) + (m >> 113 - e & 1); } b |= e - 112 << 10 | m >> 1; return b + (m & 1); }

  /* ---------- 4. Rayleigh scattering ---------- */
  // Single scattering through a spherical atmosphere (Rayleigh, Mie and ozone), units in kilometres.
  function sky(P) {
    const RG = 6371, RT = 6471, bR = [5.802e-3, 13.558e-3, 33.1e-3], bM = 3.996e-3 * P.dust, bO = [.65e-3, 1.881e-3, .085e-3], g = .78, PI = Math.PI;
    const l = Math.hypot(...P.sun), sx = P.sun[0] / l, sy = P.sun[1] / l, sz = P.sun[2] / l;
    const exit = (r, mu, R) => { const d = r * r * (mu * mu - 1) + R * R; return d < 0 ? -1 : -r * mu + Math.sqrt(d); };
    const hitsGround = (r, mu) => mu < 0 && r * r * (mu * mu - 1) + RG * RG > 0;
    const depth = (r, mu, out) => { // optical depth to space
      out[0] = out[1] = out[2] = 0; if (hitsGround(r, mu)) return false; const L = exit(r, mu, RT), n = 10; let last = 0;
      for (let i = 0; i < n; i++) { const e = (i + 1) / n, t = L * e * e, m = (t + last) / 2, dt = t - last; last = t; const h = Math.sqrt(r * r + m * m + 2 * r * mu * m) - RG; out[0] += Math.exp(-h / 8) * dt; out[1] += Math.exp(-h / 1.2) * dt; out[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt; } return true; };
    const od = [0, 0, 0], T = (o, c) => Math.exp(-(bR[c] * o[0] + bM * 1.11 * o[1] + bO[c] * o[2]));
    function ray(cosS, dy, out) { // radiance arriving from elevation sine dy, at angle acos(cosS) from the sun
      const r0 = RG + .6, hit = hitsGround(r0, dy), dd = r0 * r0 * (dy * dy - 1) + RG * RG, L = hit ? -r0 * dy - Math.sqrt(dd) : exit(r0, dy, RT), n = 26, v = [0, 0, 0]; let last = 0; out[0] = out[1] = out[2] = 0;
      const pR = 3 / (16 * PI) * (1 + cosS * cosS), pM = 3 / (8 * PI) * (1 - g * g) * (1 + cosS * cosS) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * cosS, 1.5));
      for (let i = 0; i < n; i++) {
        const e = (i + 1) / n, t = L * e * e, m = (t + last) / 2, dt = t - last; last = t; const r = Math.sqrt(r0 * r0 + m * m + 2 * r0 * dy * m), h = r - RG, dR = Math.exp(-h / 8), dM = Math.exp(-h / 1.2), dO = Math.max(0, 1 - Math.abs(h - 25) / 15);
        // sun height angle barely changes along the ray, so reuse it
        const lit = depth(r, sy, od), hv = [v[0] + dR * dt / 2, v[1] + dM * dt / 2, v[2] + dO * dt / 2];
        for (let c = 0; c < 3; c++) { const tv = T(hv, c), sR = bR[c] * dR, sM = bM * dM; if (lit) out[c] += P.E[c] * tv * dt * (T(od, c) * (sR * pR + sM * pM) + (sR + sM) * .032 * Math.sqrt(T(od, c))); }
        v[0] += dR * dt; v[1] += dM * dt; v[2] += dO * dt;
      }
    }
    const W = 96, H = 128, lut = new Float32Array(W * H * 4), px = [0, 0, 0], sh = Math.hypot(sx, sz);
    const cosAt = (az, el) => clamp(Math.cos(el) * Math.cos(az) * sh + Math.sin(el) * sy, -1, 1);
    for (let j = H / 2; j < H; j++) for (let i = 0; i < W; i++) { const v = (j + .5 - H / 2) / (H / 2), el = v * v * PI / 2, az = i / (W - 1) * PI; ray(cosAt(az, el), Math.sin(el), px); const k = (j * W + i) * 4; lut[k] = px[0]; lut[k + 1] = px[1]; lut[k + 2] = px[2]; lut[k + 3] = 1; }
    const sun = [0, 0, 0], amb = [0, 0, 0]; depth(RG + .3, sy, od); for (let c = 0; c < 3; c++) sun[c] = P.E[c] * T(od, c) / PI;
    let ws = 0; for (let j = H / 2; j < H; j++) { const v = (j + .5 - H / 2) / (H / 2), el = v * v * PI / 2, w = Math.sin(el) * Math.cos(el) * v; for (let i = 0; i < W; i++) { ws += w; for (let c = 0; c < 3; c++) amb[c] += lut[(j * W + i) * 4 + c] * w; } } for (let c = 0; c < 3; c++) amb[c] /= ws;
    // below the horizon: haze fading into sunlit sea, which is what the underside of the jet reflects
    const gnd = [.05, .13, .14].map((a, c) => a * (sun[c] * Math.max(sy, 0) + amb[c]) + amb[c] * .1);
    for (let j = 0; j < H / 2; j++) { const v = (H / 2 - j - .5) / (H / 2), k = sm(.12, .5, v); for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) lut[(j * W + i) * 4 + c] = lerp(lut[(H / 2 * W + i) * 4 + c], gnd[c], k); }
    const out = new Uint16Array(lut.length); for (let i = 0; i < lut.length; i++) out[i] = half(lut[i]);
    return { lut: out, W, H, sun, amb, gnd };
  }

  /* ---------- 3. detail tiles for splatting: R tint, GB normal, A height ---------- */
  function tiles() {
    const Z = 512, out = {}, n1 = perlin(5), n2 = perlin(91), r = rng(7);
    const pts = []; const W = 12; for (let i = 0; i < W * W; i++) pts.push(r(), r());
    const worley = (u, v) => { const x = u * W, y = v * W, X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (((Y + j) % W + W) % W * W + ((X + i) % W + W) % W) * 2, d = Math.hypot(X + i + pts[k] - x, Y + j + pts[k + 1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
    const make = (name, str, hf, tf) => {
      const h = new Float32Array(Z * Z), o = new Uint8Array(Z * Z * 4);
      for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) h[j * Z + i] = hf(i / Z, j / Z);
      for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) { const k = j * Z + i, dx = (h[j * Z + (i + 1) % Z] - h[j * Z + (i + Z - 1) % Z]) * str, dy = (h[(j + 1) % Z * Z + i] - h[(j + Z - 1) % Z * Z + i]) * str, l = Math.sqrt(dx * dx + dy * dy + 1); o[k * 4] = clamp(tf(i / Z, j / Z, h[k]) * 255, 0, 255); o[k * 4 + 1] = (-dx / l * .5 + .5) * 255; o[k * 4 + 2] = (-dy / l * .5 + .5) * 255; o[k * 4 + 3] = clamp(h[k] * 255, 0, 255); }
      out[name] = o;
    };
    { // 3D billows for the clouds: rounded lumps on rounded lumps, large in the first channel, small in the second
      const V = 64, o = new Uint8Array(V * V * V * 2), lumps = F => { const q = new Float32Array(F * F * F * 3); for (let i = 0; i < q.length; i++) q[i] = r(); const out = new Float32Array(V * V * V); let k = 0; for (let z = 0; z < V; z++) for (let y = 0; y < V; y++) for (let x = 0; x < V; x++, k++) { const X = x / V * F, Y = y / V * F, Z_ = z / V * F, a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z_); let m = 9; for (let w = -1; w < 2; w++) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const n = (((c + w + F) % F) * F * F + ((b + v + F) % F) * F + (a + u + F) % F) * 3, dx = a + u + q[n] - X, dy = b + v + q[n + 1] - Y, dz = c + w + q[n + 2] - Z_, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } out[k] = 1 - Math.min(1, Math.sqrt(m)); } return out; };
      const a = lumps(4), b = lumps(8), c = lumps(16); for (let i = 0; i < V * V * V; i++) { o[i * 2] = clamp((a[i] * .58 + b[i] * .29 + c[i] * .13 - .12) * 1.42, 0, 1) * 255; o[i * 2 + 1] = clamp((b[i] * .6 + c[i] * .4 - .12) * 1.42, 0, 1) * 255; } out.vol = o; }
    make('grass', 5, (u, v) => .5 + .34 * fbm(n1, u, v, 22, 4, .7) + .2 * fbm(n2, u, v, 6, 2, .5), (u, v, h) => .5 + .55 * (h - .5) + .22 * fbm(n2, u, v, 9, 3, .6));
    make('rock', 9, (u, v) => { const w = fbm(n2, u, v, 5, 3, .5) * .05; return clamp(.62 * ridged(n1, u + w, v - w, 6, 6, .58) + .38 * sm(0, .16, worley(u + w, v + w)), 0, 1); }, (u, v, h) => .24 + .55 * h + .14 * fbm(n2, u, v, 4, 4, .6));
    make('snow', 4, (u, v) => .5 + .4 * fbm(n1, u, v, 5, 4, .45) + .04 * fbm(n2, u, v, 90, 1, 1), (u, v, h) => .78 + .28 * (h - .5));
    make('sand', 3, (u, v) => .5 + .2 * Math.sin(6.2831853 * (v * 24 + 1.1 * fbm(n1, u, v, 4, 3, .5))) + .25 * fbm(n2, u, v, 12, 4, .6), (u, v, h) => .55 + .32 * (h - .5) + .15 * fbm(n2, u, v, 5, 3, .5));
    make('wave', 6, (u, v) => { const w = fbm(n2, u, v, 4, 2, .5) * .03; return clamp(.85 - .9 * Math.abs(fbm(n1, u + w, v, 7, 5, .55)) - .25 * Math.abs(fbm(n2, u, v + w, 16, 3, .5)), 0, 1); }, (u, v, h) => h);
    { // cloud puff: density in alpha, billowy normal in GB
      const h = new Float32Array(Z * Z); for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) { const x = i / Z * 2 - 1, y = j / Z * 2 - 1, d = Math.hypot(x, y), b = 1 - Math.abs(fbm(n1, i / Z, j / Z, 4, 5, .46)) * 1.7; h[j * Z + i] = clamp((1 - d * 1.06) * 1.5 + (b - .72) * 1.15 * (1 - d * d * .4), 0, 1) * sm(1, .8, d); }
      const o = new Uint8Array(Z * Z * 4); for (let j = 1; j < Z - 1; j++) for (let i = 1; i < Z - 1; i++) { const k = j * Z + i, dx = (h[k + 4 < Z * Z ? k + 4 : k] - h[k > 4 ? k - 4 : k]) * 4.5, dy = (h[Math.min(k + Z * 4, Z * Z - 1)] - h[Math.max(k - Z * 4, 0)]) * 4.5, l = Math.sqrt(dx * dx + dy * dy + 1); o[k * 4] = h[k] * 255; o[k * 4 + 1] = (-dx / l * .5 + .5) * 255; o[k * 4 + 2] = (-dy / l * .5 + .5) * 255; o[k * 4 + 3] = sm(.02, .62, h[k]) * 255; } out.cloud = o;
    }
    return out;
  }

  /* ---------- 1a. hydraulic erosion, large scale: rivers cut the ranges ---------- */
  // Rain is routed downhill cell by cell, so every point knows how much land drains through it. Channels cut in proportion to that
  // flow while the ground slowly rises, which is what grows branching valleys and knife-edge ridges out of plain noise.
  const NB = [[1, 0, 1], [0, 1, 1], [-1, 0, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]];
  function drainage(z, n) {
    const m = n - 1, T = n * n, rec = new Int32Array(T), first = new Int32Array(T), next = new Int32Array(T), order = new Int32Array(T), area = new Float32Array(T), len = new Float32Array(T), seen = new Uint8Array(T), heap = new Int32Array(T + 1); let sd = 4711;
    // raise every hollow to its spill point, lowest rim first, so all water finds the sea
    function fill() {
      seen.fill(0); let c = 0; const push = k => { let i = ++c; const v = z[k]; while (i > 1 && z[heap[i >> 1]] > v) { heap[i] = heap[i >> 1]; i >>= 1; } heap[i] = k; };
      const pop = () => { const o = heap[1], k = heap[c--], v = z[k]; let i = 1; for (;;) { let j = i * 2; if (j > c) break; if (j < c && z[heap[j + 1]] < z[heap[j]]) j++; if (z[heap[j]] >= v) break; heap[i] = heap[j]; i = j; } heap[i] = k; return o; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (z[k] <= 0) { seen[k] = 1; if (z[j * n + (i + 1 & m)] > 0 || z[j * n + (i - 1 & m)] > 0 || z[(j + 1 & m) * n + i] > 0 || z[(j - 1 & m) * n + i] > 0) push(k); } }
      while (c) { const k = pop(), i = k % n, j = k / n | 0, v = z[k]; for (const b of NB) { const q = (j + b[1] & m) * n + (i + b[0] & m); if (seen[q]) continue; seen[q] = 1; if (z[q] < v + .02) z[q] = v + .02; push(q); } }
    }
    function route(jig) { // jig: a little chance in which way water turns, so valleys do not follow the grid
      first.fill(-1); let c = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, v = z[k]; let best = 0, to = k, d = 1; if (v > 0) for (const b of NB) { const q = (j + b[1] & m) * n + (i + b[0] & m), g = (v - z[q]) / b[2] * (jig ? .7 + .6 * ((sd = sd * 16807 % 2147483647) / 2147483647) : 1); if (g > best) { best = g; to = q; d = b[2]; } } rec[k] = to; len[k] = d; if (to === k) order[c++] = k; else { next[k] = first[to]; first[to] = k; } }
      for (let i = 0; i < c; i++) for (let q = first[order[i]]; q >= 0; q = next[q]) order[c++] = q;
      area.fill(1); for (let i = c - 1; i >= 0; i--) { const k = order[i]; if (rec[k] !== k) area[rec[k]] += area[k]; } return c;
    }
    return { fill, route, rec, order, area, len };
  }
  function incise(z, up, n, steps, note) {
    const D = drainage(z, n); for (let s = 0; s < steps; s++) { note(s / steps); if (s % 8 === 0) D.fill(); const c = D.route(true); for (let i = 0; i < c; i++) { const k = D.order[i], q = D.rec[k]; if (q === k) continue; const F = .3 * Math.pow(D.area[k], .46) / D.len[k]; z[k] = Math.min((z[k] + up[k] * 34 + F * z[q]) / (1 + F), z[q] + 47 * D.len[k]); } }
  }

  /* ---------- 1b. hydraulic erosion, small scale: single droplets ---------- */
  // Each droplet runs downhill, picks up rock where it is fast, and drops it where it slows. Heights are in cells.
  function erode(z, flow, drops, rnd, note) {
    const R = 3, bx = [], by = [], bw = []; let ws = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R) { bx.push(i); by.push(j); bw.push(R - d); ws += R - d; } } const BN = bx.length; for (let i = 0; i < BN; i++) bw[i] /= ws;
    const inertia = .07, K = 2.6, minS = .012, take = .28, drop = .22, evap = .014, grav = .35, life = 72, every = Math.floor(drops / 24);
    for (let d = 0; d < drops; d++) {
      if (d % every === 0) note(d / drops);
      let x = rnd() * N, y = rnd() * N; for (let t = 0; t < 5 && z[(y | 0) * N + (x | 0)] < .5; t++) { x = rnd() * N; y = rnd() * N; }
      let dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
      for (let s = 0; s < life; s++) {
        const ix = x & MASK, iy = y & MASK, fx = x - Math.floor(x), fy = y - Math.floor(y), jx = ix + 1 & MASK, r0 = iy * N, r1 = (iy + 1 & MASK) * N, a = z[r0 + ix], b = z[r0 + jx], c = z[r1 + ix], e = z[r1 + jx];
        const gx = (b - a) * (1 - fy) + (e - c) * fy, gy = (c - a) * (1 - fx) + (e - b) * fx, hh = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
        flow[r0 + ix] += w; dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia); const L = Math.sqrt(dx * dx + dy * dy); if (L < 1e-7) break; dx /= L; dy /= L;
        x += dx; y += dy; if (x < 0) x += N; else if (x >= N) x -= N; if (y < 0) y += N; else if (y >= N) y -= N;
        const kx = x & MASK, ky = y & MASK, ux = x - Math.floor(x), uy = y - Math.floor(y), lx = kx + 1 & MASK, q0 = ky * N, q1 = (ky + 1 & MASK) * N, hn = (z[q0 + kx] * (1 - ux) + z[q0 + lx] * ux) * (1 - uy) + (z[q1 + kx] * (1 - ux) + z[q1 + lx] * ux) * uy, dh = hn - hh;
        const cap = Math.max(-dh, minS) * sp * w * K;
        if (sed > cap || dh > 0) { const p = dh > 0 ? Math.min(dh, sed) : (sed - cap) * drop; sed -= p; z[r0 + ix] += p * (1 - fx) * (1 - fy); z[r0 + jx] += p * fx * (1 - fy); z[r1 + ix] += p * (1 - fx) * fy; z[r1 + jx] += p * fx * fy; }
        else { const p = Math.min((cap - sed) * take, -dh); for (let k = 0; k < BN; k++) z[(iy + by[k] & MASK) * N + (ix + bx[k] & MASK)] -= p * bw[k]; sed += p; }
        if (hn < -.9) break; sp = Math.sqrt(Math.max(.04, sp * sp - dh * grav)); w *= 1 - evap;
      }
    }
  }
  // Loose rock slides once a face is steeper than it can hold.
  function slump(z, talus, passes) { for (let p = 0; p < passes; p++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, h = z[k]; let m = 0, t = 0; const a = [j * N + (i + 1 & MASK), j * N + (i - 1 & MASK), (j + 1 & MASK) * N + i, (j - 1 & MASK) * N + i]; for (const q of a) { const d = h - z[q]; if (d > m) { m = d; t = q; } } if (m > talus) { const v = (m - talus) * .3; z[k] -= v; z[t] += v; } } }

  function desert(P, h) {
    const { ctr } = new Function(P.canyon.SHAPE + 'return{ctr};')(), T = P.canyon.TOP, n1 = perlin(P.seed), n2 = perlin(P.seed * 7 + 3), n3 = perlin(P.seed * 13 + 5);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, x = (i - N / 2) * CELL, z = (j - N / 2) * CELL, d = Math.abs(x - ctr(-z)), out = sm(430, 1500, d), wash = ridged(n2, u + fbm(n3, u, v, 6, 2, .5) * .04, v, 14, 4, .5);
      const e = fbm(n1, u, v, 7, 4, .55) + .16 * fbm(n3, u, v, 40, 3, .5), step = q => sm(q, q + .035, e); let y = T + out * (34 * fbm(n1, u, v, 22, 4, .5) - 60 * sm(.62, .95, wash) + (95 * step(.10) + 80 * step(.19) + 70 * step(.27)) * sm(700, 2200, d) + 14 * fbm(n3, u, v, 70, 2, .5));
      h[j * N + i] = lerp(-8, y, sm(115, 365, d)); // a plain valley; close to the eye the canyon's own rock replaces it
    }
  }
  /* ---------- other lands ---------- */
  // Each fills h with its own kind of country and may return a map of where its rivers run (or its lava).
  const cells = (u, v, K, sd) => { const x = u * K, y = v * K, X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9, id = 0, id2 = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = ((X + i) % K + K) % K, cy = ((Y + j) % K + K) % K, q = Math.sin(cx * 127.1 + cy * 311.7 + sd * 74.7) * 43758.5453, w = Math.sin(cx * 269.5 + cy * 183.3 + sd * 41.3) * 43758.5453, r1 = q - Math.floor(q), r2 = w - Math.floor(w), d = Math.hypot(X + i + .15 + r1 * .7 - x, Y + j + .15 + r2 * .7 - y); if (d < a) { b = a; a = d; id = r1; id2 = r2; } else if (d < b) b = d; } return { a, e: b - a, id, id2 }; };
  const LANDS = {
    // what the sea left of Merrow: tide flats cut by winding channels, the top of one hill, and broken cliffs a long way out
    drowned(h, at, n1, n2, n3) { at((k, u, v, x, z) => {
      const w = fbm(n1, u, v, 9, 4, .5), run = ridged(n2, u + w * .01, v, 24, 4, .5), r = Math.hypot(x, z + 900); const bar = w + .16 * fbm(n3, u, v, 34, 3, .5) - .34 * sm(.52, .80, run); let y = lerp(-15, 6.5, sm(-.075, .055, bar)) + 5 * sm(.05, .4, bar);
      y = Math.max(y, -8 + 66 * Math.exp(-(((x - 900) / 560) ** 2) - ((z + 2650) / 430) ** 2) * (.82 + .5 * fbm(n3, u, v, 40, 3, .5))); const m = ridged(n2, u, v + w * .02, 8, 6, .5), far = sm(5200, 7600, r + 1500 * w); h[k] = lerp(y, Math.max(y, -40 + 640 * Math.pow(m, 1.5)), far); }); },
    // the Terraces: hills cut into broad steps by eight hundred years of farmers, a pond lying on most of them
    terraces(h, at, n1, n2, n3, L, pond) { const D = 40; at((k, u, v, x, z) => {
      const w = fbm(n3, u, v, 5, 3, .5) * .03, b = fbm(n1, u + w, v - w, 6, 4, .5) + .13, m = ridged(n2, u + w, v, 7, 4, .5); let y = -40 + 900 * Math.pow(clamp(.2 + b * 1.05, 0, 1), 1.1) * (.36 + .95 * m) * (.55 + .45 * sm(500, 2600, Math.hypot(x, z)));
      if (y > 3) { const q = y / D, f = q - Math.floor(q), c = cells(u, v, 190, 13); y = (Math.floor(q) + sm(.66, .97, f)) * D + 4; pond[k] = y < 640 && c.id > .30 ? sm(.10, .20, f) * (1 - sm(.44, .54, f)) * sm(.05, .14, c.e) : 0; } h[k] = y; }); },
    // the floor of the storm's eye: thousands of basalt columns standing in a broken ring around deep water
    flats(h, at, n1, n2, n3) { at((k, u, v, x, z) => { // a white salt plain, cracked into plates, with shallow mirrors of water and red mesas around its edge
      const w = fbm(n1, u, v, 8, 4, .5), c = cells(u, v, 150, 31), r = Math.hypot(x, z), pool = sm(.02, .16, fbm(n2, u, v, 13, 3, .5)); let y = 7 + 2.4 * w + 1.1 * sm(.05, .0, c.e) - 9.6 * pool; const m = cells(u + .01 * w, v, 19, 7), R = 420 + 520 * m.id2, d = m.a * 1617 + 120 * fbm(n3, u, v, 40, 3, .5), out = sm(3600, 5200, r + 900 * w); if (m.id > .45) { const t = sm(R, R - 150, d) * out, H = 190 + 330 * m.id2; y = Math.max(y, y * (1 - t) + t * (H * (.55 + .28 * sm(R - 190, R - 260, d) + .17 * sm(R - 330, R - 400, d)) + 14 * fbm(n3, u, v, 60, 2, .5))); } const far = sm(8800, 11800, r); h[k] = lerp(y, Math.max(y, 700 * Math.pow(ridged(n2, u, v, 9, 6, .5), 1.5)), far); }); },
    ocean(h, at, n1, n2, n3) { at((k, u, v, x, z) => { // deep water, with a few bare rocks a long way off the shipping lane
      const c = cells(u, v, 34, 23), r = Math.hypot(x, z), R = 150 + 190 * c.id2, d = c.a * 903 + 60 * fbm(n1, u, v, 60, 3, .5), m = ridged(n2, u, v, 9, 6, .5); let y = -70; if (c.id > .74 && Math.abs(x) > 2900) y = Math.max(y, lerp(-70, (70 + 230 * c.id2) * (.7 + .5 * fbm(n3, u, v, 80, 3, .5)), sm(R, R * .45, d))); const far = sm(8600, 11500, r); h[k] = lerp(y, Math.max(y, -60 + 720 * Math.pow(m, 1.6)), far); }); },
    eye(h, at, n1, n2, n3, L) { at((k, u, v, x, z) => {
      const r = Math.hypot(x, z), c = cells(u, v, 118, 9), lump = fbm(n1, u, v, 11, 3, .5), out = sm(4700, 5600, r) * (1 - sm(8200, 9600, r)); let e = sm(780, 1150, r) * (1 - sm(2300, 3500, r)) * clamp(.42 + 1.7 * lump, 0, 1) + out * clamp(1.9 * lump, 0, 1) * .8, H = 330 * e * (.18 + 1.15 * c.id2);
      for (const q of L.locks) { const d = Math.hypot(x - q[0], z - q[1]); H = d < 190 ? 84 : d < 470 ? Math.min(H, 40 + 60 * c.id2) : H; } H = Math.round(H / 16) * 16; h[k] = H < 16 ? -34 + 18 * lump : H - 26 * (1 - sm(.0, .09, c.e)); }); },
    // pack ice: tilted plates with open leads between them, stray icebergs, and glacier mountains on either hand
    ice(h, at, n1, n2, n3, L) { at((k, u, v, x, z) => {
      const wx = fbm(n3, u, v, 9, 3, .5) * .012, c = cells(u + wx, v - wx, 26, 3), edge = c.e * 590, crack = 34 + 60 * Math.max(0, fbm(n2, u, v, 14, 2, .5) + .25), top = 6 + 24 * c.id2 + 5 * fbm(n1, u, v, 60, 3, .5) + 16 * Math.exp(-(((edge - crack - 60) / 34) ** 2)) * (.5 + fbm(n3, u, v, 90, 2, .5));
      let y = c.id < .24 ? -30 : lerp(-30, top, sm(crack, crack + 26, edge)); const b = cells(u, v, 74, 11), R = 60 + 75 * b.id2, d = b.a * 415 + 26 * fbm(n1, u, v, 110, 2, .5); if (b.id > .80 && y < 2) y = Math.max(y, lerp(-30, 30 + 80 * b.id2 + 12 * fbm(n2, u, v, 100, 2, .5), sm(R, R - 34, d)));
      const side = sm(3300, 6800, Math.abs(x) + 700 * fbm(n1, u, v, 7, 2, .5)), m = ridged(n2, u + wx, v, 10, 6, .5); if (side > 0) y = Math.max(y, lerp(-30, 60 + 1250 * Math.pow(m, 1.3), side)); const lane = Math.abs(x - L.ice(z)); h[k] = lane < 230 ? Math.min(y, lerp(-30, y, sm(125, 230, lane))) : y; }); },
    // a volcano standing in the sea: gullied flanks, a crater with a lava lake, and a breach where the lava runs out
    fire(h, at, n1, n2, n3, L, lava) { const [cx, cz] = L.crater; at((k, u, v, x, z) => {
      const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) * (1 + .10 * fbm(n1, u, v, 8, 3, .5)), a = Math.atan2(dx, dz), gap = Math.exp(-((a / .30) ** 2)), gully = ridged(n2, u, v, 26, 5, .5);
      let y = r > 1500 ? 12 + 930 * Math.pow(clamp(1 - (r - 1500) / 5400, 0, 1), 1.75) : 232 + 710 * sm(760, 1480, r); y += (r > 1500 ? 1 : .35) * (gully - .5) * 150 * sm(20, 300, y) + 30 * fbm(n3, u, v, 34, 3, .5); y = lerp(y, Math.min(y, r < 1500 ? 246 : 246 * clamp(1 - (r - 1500) / 5600, .03, 1)), gap * sm(300, 900, r));
      const rim = sm(7300, 9000, r); y = lerp(y, -45, rim); const c = cells(u, v, 34, 7); if (c.id > .82 && r > 3600 && r < 7200) y += 190 * Math.pow(clamp(1 - c.a * 1.9, 0, 1), 1.4);
      const lx = dx - dz * 0 - 150 * Math.sin(z * .0021) * sm(1400, 2600, dz), run = dz > 0 && dz < 7600 ? 1 - sm(34, 74, Math.abs(lx)) : 0; lava[k] = Math.max(1 - sm(440, 500, r), run, r < 900 && r > 480 ? sm(.62, .7, ridged(n1, u, v, 60, 2, .5)) * .8 : 0); if (lava[k] > .5) y = Math.min(y, r < 520 ? 226 : y - 5); h[k] = y; }); },
    // a sand sea: long dunes with a gentle back and a steep lee, small ones riding on them, and a few drowned mesas
    dunes(h, at, n1, n2, n3, L) { at((k, u, v, x, z) => {
      const lee = (p, c) => { p -= Math.floor(p); return p < c ? sm(0, c, p) : 1 - sm(c, 1, p); }, w = fbm(n1, u, v, 6, 3, .5), amp = 34 + 95 * clamp(.5 + 1.5 * fbm(n2, u, v, 8, 2, .5), 0, 1); let y = 10 + amp * Math.pow(lee((x * .86 + z * .5) / 820 + w * 2.6, .74), 1.25) + 13 * lee((x * .7 - z * .7) / 210 + 1.6 * fbm(n3, u, v, 26, 2, .5), .7) * (.35 + .65 * clamp(amp / 100, 0, 1)) + 26 * w;
      const c = cells(u + .006 * fbm(n3, u, v, 30, 2, .5), v, 15, 5), R = 330 + 330 * c.id2, d = c.a * 2048 + 90 * fbm(n2, u, v, 40, 3, .5); if (c.id > .66) { const t = sm(R, R - 120, d), H = 150 + 210 * c.id2; y = Math.max(y, y * (1 - t) + t * (H * (.62 + .38 * sm(R - 150, R - 230, d)) + 10 * fbm(n1, u, v, 60, 2, .5))); }
      const e = Math.abs(x - L.rail(z)); h[k] = lerp(15, Math.max(y, 6), sm(70, 380, e)); }); },
    // drowned limestone country: sheer green towers standing in a shallow bay
    towers(h, at, n1, n2, n3, L) { at((k, u, v, x, z) => {
      let y = -9 + 26 * (fbm(n1, u, v, 8, 4, .5) + .16) + 5 * fbm(n3, u, v, 50, 2, .5); const r = Math.hypot(x, z), ring = Math.abs(r - L.ring), open = sm(330, 520, ring); for (const [K, sd, cut, r0, r1, H0, H1] of [[42, 9, .36, 95, 120, 170, 300], [66, 21, .58, 60, 60, 90, 170]]) { const c = cells(u, v, K, sd), S = 30720 / K, R = (r0 + r1 * c.id2) * open, d = c.a * S + 30 * fbm(n2, u, v, 70, 3, .55); if (c.id > cut && d < R) y = Math.max(y, y + (H0 + H1 * c.id2) * Math.pow(1 - Math.pow(clamp(d / R, 0, 1), 5), .5) * (.86 + .3 * fbm(n3, u, v, 90, 2, .5) + .1)); } h[k] = y; }); }
  };
  function land(P, note) {
    const h = new Float32Array(N * N), lift = new Float32Array(N * N), n1 = perlin(P.seed), n2 = perlin(P.seed * 7 + 3), n3 = perlin(P.seed * 13 + 5), rnd = rng(P.seed * 101);
    const seg = (x, z, s) => { const ax = s[2] - s[0], az = s[3] - s[1], t = clamp(((x - s[0]) * ax + (z - s[1]) * az) / (ax * ax + az * az || 1), 0, 1); return Math.hypot(x - s[0] - ax * t, z - s[1] - az * t); };
    const wild = P.canyon || P.biome && LANDS[P.biome], lava = P.biome === 'fire' || P.biome === 'terraces' ? new Float32Array(N * N) : null; // lava, or the ponds on the terraces
    if (P.canyon) desert(P, h); else if (wild) LANDS[P.biome](h, f => { for (let j = 0; j < N; j++) { if (!(j & 63)) note(j / N * .25); for (let i = 0; i < N; i++) f(j * N + i, i / N, j / N, (i - N / 2) * CELL, (j - N / 2) * CELL); } }, n1, n2, n3, new Function(P.lanes + 'return{ice,rail,ring,crater,locks};')(), lava); else for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, x = (i - N / 2) * CELL, z = (j - N / 2) * CELL, wx = fbm(n3, u, v, 5, 3, .5) * .045, wz = fbm(n3, v + .37, u + .11, 5, 3, .5) * .045;
      const e = fbm(n1, u + wx, v + wz, 5, 5, .5) + P.land; let rel = P.relief * lerp(.85, 1.3, sm(6500, 13000, Math.hypot(x, z)));
      for (const s of P.clear) rel *= lerp(.28, 1, sm(800, 2600, seg(x, z, s)));
      const r = ridged(n2, u + wx * .6, v + wz * .6, 9, 6, .5), k = sm(-.17, .24, e);
      h[j * N + i] = lerp(-70, 10 + rel * Math.pow(r, 1.25) + 70 * fbm(n3, u, v, 20, 3, .5), k); lift[j * N + i] = k * rel / P.relief * (.55 + .9 * r);
    }
    if (!wild) { // carve on a half-size grid, then put the result back under the finer noise
      const n = N / 2, z = new Float32Array(n * n), up = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * 2 * N + i * 2; z[j * n + i] = h[k] > 0 ? 4 + h[k] * .4 : h[k]; up[j * n + i] = lift[k]; }
      incise(z, up, n, 22, q => note(.08 + q * .2)); const s = []; for (let i = 0; i < z.length; i += 37) if (z[i] > 20) s.push(z[i]); s.sort((a, b) => a - b); const g = P.relief * .92 / (s[Math.floor(s.length * .985)] || 1);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (h[k] <= 0) continue; const a = i >> 1, b = j >> 1, u = (i & 1) / 2, v = (j & 1) / 2, a1 = a + 1 & n - 1, b1 = b + 1 & n - 1, q = (z[b * n + a] * (1 - u) + z[b * n + a1] * u) * (1 - v) + (z[b1 * n + a] * (1 - u) + z[b1 * n + a1] * u) * v; h[k] = Math.max(1.5, lerp(h[k], Math.max(q, 0) * g, .82 * sm(0, 30, h[k]))); }
    }
    note(.3);
    // the city goes on the flattest coast within reach
    let city = null, bestS = 1e9; if (P.cityAt) city = P.cityAt.slice(); for (let t = 0; t < 500 && !P.cityAt && !wild; t++) { const a = rnd() * 6.283, r = lerp(2600, 6800, rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (P.clear.some(s => seg(x, z, s) < 2300)) continue; let s = r * .008, wet = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const q = h[((z + j * 230) / CELL + N / 2 & MASK) * N + ((x + i * 230) / CELL + N / 2 & MASK)]; s += Math.abs(q - 14) / 8; if (q < 0) wet++; } s += Math.abs(wet - 26) * 2.5; if (s < bestS) { bestS = s; city = [Math.round(x / 64) * 64, Math.round(z / 64) * 64]; } }
    const level = (k0, k1) => { const ci = Math.round(city[0] / CELL + N / 2), cj = Math.round(city[1] / CELL + N / 2), R = 75; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.pow(Math.pow(Math.abs(i * CELL), 3) + Math.pow(Math.abs(j * CELL), 3), 1 / 3), w = 1 - sm(k0, k1, d), q = (cj + j & MASK) * N + (ci + i & MASK); h[q] = lerp(h[q], h[q] < -6 && d > 950 ? h[q] : 13, w); } };
    if (city) level(1000, 2200);
    const flow = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] /= CELL;
    if (!wild) { slump(h, 1.5, 3); erode(h, flow, P.drops, rnd, p => note(.3 + p * .5)); slump(h, 1.15, 5); } else if (P.biome === 'fire') { erode(h, flow, P.drops * .6, rnd, p => note(.3 + p * .5)); slump(h, 1.3, 2); } else if (P.biome === 'dunes') slump(h, .72, 4); else if (P.biome === 'towers') slump(h, 2.7, 6);
    if (P.sink) for (let i = 0; i < h.length; i++) h[i] -= P.sink / CELL; // drown the valleys
    for (let i = 0; i < h.length; i++) h[i] *= CELL; if (city) level(940, 1500); note(.82);

    // rivers and lakes: route the finished land once more, then draw each channel as a soft line in a distance map
    const wet = lava || new Float32Array(N * N); if (!wild) {
      const n = N / 2, z = new Float32Array(n * n), raw = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) raw[j * n + i] = z[j * n + i] = h[j * 2 * N + i * 2]; const D = drainage(z, n); D.fill(); D.route();
      const town = (x, y) => Math.max(Math.abs((x - N / 2) * CELL - city[0]), Math.abs((y - N / 2) * CELL - city[1])) < 1150;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = i * 2, y = j * 2; if (z[k] <= 1 || town(x, y)) continue;
        if (z[k] - raw[k] > 3.5) for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) { const q = (y + b & MASK) * N + (x + a & MASK); if (h[q] < z[k] + 1.5) { h[q] = Math.max(h[q], z[k]); wet[q] = 1; } }
        const A = D.area[k]; if (A < 130 || D.rec[k] === k) continue; const q = D.rec[k]; let x1 = q % n * 2, y1 = (q / n | 0) * 2; if (x1 - x > n) x1 -= N; if (x - x1 > n) x1 += N; if (y1 - y > n) y1 -= N; if (y - y1 > n) y1 += N; const w = clamp(.34 + Math.sqrt(A) * .017, .4, 1.35), R = 3, dx = x1 - x, dy = y1 - y, L = dx * dx + dy * dy;
        for (let b = Math.min(y, y1) - R; b <= Math.max(y, y1) + R; b++) for (let a = Math.min(x, x1) - R; a <= Math.max(x, x1) + R; a++) { const t = clamp(((a - x) * dx + (b - y) * dy) / L, 0, 1), d = Math.hypot(a - x - dx * t, b - y - dy * t), v = clamp(.5 + (w - d) * .42, 0, 1), c = (b & MASK) * N + (a & MASK); if (v > wet[c]) wet[c] = v; } }
      for (let i = 0; i < h.length; i++) if (wet[i] > .3 && h[i] > 2) h[i] -= 2.2 * sm(.3, .7, wet[i]);
    }
    note(.88);

    // C: height, height at which the sun clears the ridges, water, forest.
    // baked maps. A: normal xz, height near the shoreline, water flow. B: sun shadow, occlusion, sediment tint, city.
    const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), C = new Uint8Array(N * N * 4), blur = new Float32Array(N * N), tmp = new Float32Array(N * N), R = 9;
    for (let j = 0; j < N; j++) { let s = 0; for (let i = -R; i <= R; i++) s += h[j * N + (i & MASK)]; for (let i = 0; i < N; i++) { tmp[j * N + i] = s / (2 * R + 1); s += h[j * N + (i + R + 1 & MASK)] - h[j * N + (i - R & MASK)]; } }
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -R; j <= R; j++) s += tmp[(j & MASK) * N + i]; for (let j = 0; j < N; j++) { blur[j * N + i] = s / (2 * R + 1); s += tmp[(j + R + 1 & MASK) * N + i] - tmp[(j - R & MASK) * N + i]; } }
    const sl = Math.hypot(P.sun[0], P.sun[2]), sx = P.sun[0] / sl, sz = P.sun[2] / sl, ty = P.sun[1] / sl * CELL; let top = 0; for (let i = 0; i < h.length; i++) if (h[i] > top) top = h[i];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, y = h[k], dx = (h[j * N + (i + 1 & MASK)] - h[j * N + (i - 1 & MASK)]) / (2 * CELL), dz = (h[(j + 1 & MASK) * N + i] - h[(j - 1 & MASK) * N + i]) / (2 * CELL), l = Math.sqrt(dx * dx + dz * dz + 1);
      let lit = 1, dark = 0; const y0 = Math.max(y, 0) + 3; for (let t = 1.6; t < 300; t *= 1.09) { if (top - ty * t < dark) break; const o = h[(j + sz * t + .5 & MASK) * N + (i + sx * t + .5 & MASK)], c = (y0 + ty * t - o) / (t * CELL) * 26 + .5; if (c < lit) lit = c; if (o - ty * t > dark) dark = o - ty * t; } if (lit < 0) lit = 0;
      const o = k * 4; A[o] = (-dx / l * .5 + .5) * 255; A[o + 1] = (-dz / l * .5 + .5) * 255; A[o + 2] = clamp((y + 32) * 2, 0, 255); A[o + 3] = clamp(Math.log(1 + flow[k]) * 46, 0, 255);
      B[o] = lit * 255; B[o + 1] = clamp(1 - (blur[k] - y) / 190, .3, 1) * 255; B[o + 2] = clamp(128 + (blur[k] - y) * 1.1, 0, 255); const cd = city ? Math.max(Math.abs((i - N / 2) * CELL - city[0]), Math.abs((j - N / 2) * CELL - city[1])) : 1e9; B[o + 3] = (1 - sm(780, 1050, cd)) * 255;
      const u = i / N, v = j / N, grove = fbm(n3, u, v, 14, 4, .55), tl = P.snow - 60 + 160 * fbm(n1, u, v, 30, 2, .5), wood = sm(-.12, .1, grove + (blur[k] - y) * .0022 + A[o + 3] / 1400) * sm(.74, .85, 1 / l) * sm(9, 22, y) * (1 - sm(tl - 70, tl + 30, y)) * (1 - sm(900, 1000, 1900 - cd)) * (wet[k] > .35 || wild && P.biome !== 'towers' && P.biome !== 'terraces' ? 0 : 1);
      C[o] = clamp(y / 1600 * 255, 0, 255); C[o + 1] = clamp(dark / 1600 * 255, 0, 255); C[o + 2] = wet[k] * 255; C[o + 3] = wood * 255;
    }
    note(1); return { h, A, B, C, city, top };
  }

  scope.onmessage = e => {
    const { id, job, P } = e.data;
    if (job === 'sky') { const r = sky(P); scope.postMessage({ id, r }, [r.lut.buffer]); }
    else if (job === 'tiles') { const r = tiles(); scope.postMessage({ id, r }, Object.values(r).map(a => a.buffer)); }
    else { const r = land(P, p => scope.postMessage({ id, p })); scope.postMessage({ id, r }, [r.h.buffer, r.A.buffer, r.B.buffer, r.C.buffer]); }
  };
}
