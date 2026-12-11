// Minechy quarry: a voxel Bitcoin block being mined, in one hue (ember), WebGL2 instancing, orthographic three-quarter camera.
// Adapted from the Minetum world renderer: the 'block' shape is a square block with an open-pit quarry stepping down toward
// the camera, ore veins, a few loose blocks in the air, and a base that dissolves into the black page block by block.
// createWorld(canvas, opts) -> { setSeed, mine, setMining, setPalette, still, frame, setView, dispose }
//   opts: seed, shape ('block' | 'island'), size, fit, offsetX/offsetY, sway, clouds, dpr, palette, glowK, onReady()
// The canvas is transparent: the page shows through, and the base of the block fades into it.

const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aFC; layout(location=2) in vec2 aUV;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in uvec4 iC;
uniform mat4 uVP; uniform float uTime; uniform vec3 uPal[9]; uniform float uSpan; uniform float uCx;
out vec3 vCol; out float vAO; out vec2 vUV; out float vEmit; out float vFlash; out float vY; flat out uint vSeed; flat out int vFace; out float vEdge; out float vD;
float h1(float n){ return fract(sin(n)*43758.5453); }
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
void main(){
  int face = int(aFC.x + .5), corner = int(aFC.y + .5);
  uint mat = iC.x, lo = iC.y, hi = iC.z, sd = iC.w;
  uint mask = (hi >> 16u) & 63u;
  vFace = face; vSeed = sd; vUV = aUV;
  if(((mask >> uint(face)) & 1u) == 0u){ gl_Position = vec4(2.,2.,2.,1.); return; }
  uint word = face < 4 ? lo : hi; uint sh = uint((face & 3) * 8 + corner * 2);
  float ao = float((word >> sh) & 3u) / 3.;
  vAO = ao;
  float kind = iA.w, t0 = iB.x, ph = iB.y;
  vec3 p = aPos - .5; float s = 1.; vec3 off = vec3(0.); float flash = 0.; float rot = 0.; float rx = 0.;
  if(kind > .5 && kind < 1.5){ // pop: the block is mined
    float t = clamp((uTime - t0) / .95, 0., 1.);
    float e = 1. - pow(1. - t, 3.);
    off.y += e * 1.35; rot = e * 2.4; rx = e * .9;
    s = (1. + .22 * sin(min(t * 4.5, 1.) * 3.14159)) * (1. - smoothstep(.3, 1., t));
    flash = (1. - t) * 1.1;
    if(t >= 1.) s = 0.;
  } else if(kind > 1.5 && kind < 2.5){ // regrow
    float t = clamp((uTime - t0) / .7, 0., 1.);
    float c1 = 1.70158, c3 = c1 + 1.; float b = 1. + c3 * pow(t - 1., 3.) + c1 * pow(t - 1., 2.);
    s = t <= 0. ? 0. : b; flash = (1. - t) * .9;
  } else if(kind > 2.5 && kind < 3.5){ // floating fragment
    off.y += sin(uTime * .7 + ph * 6.283) * .28; rot = sin(uTime * .35 + ph * 9.) * .35 + uTime * .08; rx = cos(uTime * .3 + ph * 5.) * .2; s = .5 + ph * .25;
  } else if(kind > 3.5 && kind < 4.5){ // particle
    float t = clamp((uTime - t0) / 1.1, 0., 1.);
    vec3 v = iB.yzw;
    off = v * t + vec3(0., -2.6, 0.) * t * t; rot = t * 7. * (h1(float(sd)) - .5); rx = t * 5.;
    s = .2 * (1. - t * t); flash = .8 * (1. - t);
    if(t >= 1. || t0 <= 0.) s = 0.;
  } else if(kind > 4.5 && kind < 5.5){ // cloud slab: drift and wrap
    float x = mod(iA.x - uCx + uTime * .22 + uSpan * .5, uSpan) - uSpan * .5 + uCx;
    off.x = x - iA.x;
  }
  vec3 wp = rotY(rot) * rotX(rx) * (p * s) + iA.xyz + .5 + off;
  vY = wp.y; vD = length(wp.xz - vec2(uCx));
  vec3 base = uPal[int(mat)];
  float tone = face == 2 ? 1. : face == 0 ? .84 : face == 4 ? .70 : face == 3 ? .52 : .62;
  if(mat == 7u) tone = face == 2 ? 1. : face == 3 ? .82 : .9;
  vCol = base * tone;
  vEmit = (mat == 4u || mat == 6u) ? 1. : 0.;
  vFlash = flash;
  vEdge = mat == 7u ? 0. : 1.;
  gl_Position = uVP * vec4(wp, 1.);
}`;

const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 vCol; in float vAO; in vec2 vUV; in float vEmit; in float vFlash; in float vY; flat in uint vSeed; flat in int vFace; in float vEdge; in float vD;
uniform float uTime; uniform vec3 uFog; uniform vec2 uFogY; uniform vec3 uGlow; uniform float uMining; uniform float uAlpha; uniform float uEmitK;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 c = vCol;
  // the Minecraft whisper: a washed-out 8x8 texel pattern, one hue, a few percent
  vec2 cell = floor(vUV * 8.);
  float n = hash(cell + vec2(float(vSeed % 997u), float(vFace) * 13.1));
  c *= 1. + (n - .5) * .085 * vEdge;
  // smooth lighting
  c *= mix(.6, 1., smoothstep(0., 1., vAO));
  // crisp block edges
  float e = min(min(vUV.x, 1. - vUV.x), min(vUV.y, 1. - vUV.y));
  float w = fwidth(e) * 1.15;
  c *= 1. - .085 * (1. - smoothstep(0., w * 1.6, e)) * vEdge;
  // quantum ore: it shimmers, brighter while this tab mines
  if(vEmit > .5){
    float s = .5 + .5 * sin(uTime * (1.6 + uMining * 2.2) + float(vSeed % 101u));
    c = mix(c, uGlow, (.25 + .25 * s + uMining * .15) * uEmitK);
    c += uGlow * (.10 + .14 * s) * uEmitK;
  }
  c = mix(c, vec3(1.), clamp(vFlash, 0., 1.) * .85);
  // the base of the island dissolves into the sky behind the canvas; clouds thin out toward the edges
  float a = uAlpha;
  if(vEdge > .5){
    float f = clamp((uFogY.x - vY) / (uFogY.x - uFogY.y), 0., 1.); f = f * f * (3. - 2. * f);
    c = mix(c, uFog, f * .55); a *= 1. - f * .97;
  } else {
    a *= 1. - smoothstep(9., 27., vD);
  }
  o = vec4(c * a, a);
}`;

const GVS = `#version 300 es
precision highp float;
layout(location=0) in vec4 gA; // xyz, size
layout(location=1) in vec4 gB; // phase, kind, t0, strength
uniform mat4 uVP; uniform float uTime; uniform float uPx; uniform float uMining;
out float vA; out float vK;
void main(){
  vec4 p = uVP * vec4(gA.xyz, 1.);
  p.z -= .02;
  float k = gB.y, a = gB.w;
  if(k < .5){ a *= .42 + .3 * sin(uTime * (1.4 + uMining * 2.) + gB.x * 6.283) + uMining * .25; }
  else { float t = clamp((uTime - gB.z) / .9, 0., 1.); a *= (1. - t) * (1. - t); if(gB.z <= 0. || t >= 1.) a = 0.; }
  vA = a; vK = k;
  gl_Position = p; gl_PointSize = gA.w * uPx * (k < .5 ? 1. : 1.6);
}`;
const GFS = `#version 300 es
precision highp float;
in float vA; in float vK; uniform vec3 uGlow; out vec4 o;
void main(){
  vec2 d = gl_PointCoord - .5; float r = length(d) * 2.;
  float a = exp(-r * r * 3.2) * vA;
  if(r > 1.) discard;
  o = vec4(uGlow * a, 0.);
}`;
const BVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q;
uniform vec4 uRect; // x0,y0 (clip) x1,y1
out vec2 vq;
void main(){ vq = q; gl_Position = vec4(mix(uRect.xy, uRect.zw, q), 0., 1.); }`;
const BFS = `#version 300 es
precision highp float;
in vec2 vq; uniform vec3 uGlow; uniform float uA; uniform float uTime; out vec4 o;
void main(){
  float x = abs(vq.x - .5) * 2.;
  float core = exp(-x * x * 18.), halo = exp(-x * x * 3.);
  float y = vq.y;
  float fall = smoothstep(0., .06, y) * (1. - smoothstep(.35, 1., y));
  float flick = .85 + .15 * sin(uTime * 9. + y * 40.);
  float a = (core * .9 + halo * .35) * fall * uA * flick;
  o = vec4(uGlow * a, 0.);
}`;

function hashStr(s) { let h = 2166136261 >>> 0; s = String(s || 'mintum'); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rngOf(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise2(rng) {
  const P = new Uint8Array(512), G = new Float32Array(256); for (let i = 0; i < 256; i++) { P[i] = i; G[i] = rng(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; } for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const v = (x, y) => G[P[(P[x & 255] + y) & 255]];
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1); const u = sm(xf), w = sm(yf); return (a + (b - a) * u) * (1 - w) + (c + (d - c) * u) * w; };
}
const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };

// materials: 0 turf, 1 soil, 2 stone, 3 deep stone, 4 quantum ore, 5 rig, 6 rig light, 7 cloud, 8 bedrock tint
const PALETTES = {
  mint: { pal: ['#e2f9ef', '#b5ebd5', '#8bd6b9', '#5fb898', '#ffffff', '#0f3a30', '#d9fff0', '#f7fffb', '#4f9a82'], glow: '#7ff0c6', fog: '#d4efe4' },
  dusk: { pal: ['#e4f6ee', '#b3e3cf', '#82c9ae', '#4f9a80', '#ffffff', '#0d2b24', '#c9ffe9', '#eefcf6', '#3c7e69'], glow: '#62e8b6', fog: '#b9e2d2' },
  night: { pal: ['#a8dcc6', '#78bca2', '#4f977e', '#2f6c58', '#eafff6', '#061a15', '#b8ffe4', '#cfeee1', '#204d40'], glow: '#5df0bd', fog: '#0f2c25' },
  // Minechy: Etchy's stone orange, from sunlit cream on top down to burnt rust, on the black page
  ember: { emitK: .38, pal: ['#ffd396', '#f6a457', '#de7a2e', '#a4481b', '#ffc867', '#1b0d06', '#ffe2bf', '#3a2416', '#6b2b0f'], glow: '#fff0cf', fog: '#050505' },
  // an open slot: the same block in cold slate, no ore glint
  slate: { emitK: .2, pal: ['#cfc9c3', '#a9a39d', '#85807b', '#5f5b57', '#d9d3cd', '#141210', '#e8e2dc', '#2a2826', '#46423e'], glow: '#5f5b57', fog: '#050505' }
};

export function generate(seed, N = 18, shape = 'island') {
  if (shape === 'block') return generateBlock(seed, N);
  const H = 18, rng = rngOf(hashStr(seed)), nz = noise2(rng), nz2 = noise2(rng);
  const idx = (x, y, z) => (y * N + z) * N + x;
  const occ = new Int8Array(N * N * H).fill(-1);
  const cx = (N - 1) / 2, cz = (N - 1) / 2, R = N * .47;
  const top = new Int16Array(N * N).fill(-1), bot = new Int16Array(N * N);
  const ang = rng() * 6.283;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx);
    const rr = R * (.86 + .2 * nz(Math.cos(a + ang) * 1.7 + 3, Math.sin(a + ang) * 1.7 + 3) + .06 * Math.sin(a * 3 + ang));
    const d = Math.hypot(dx, dz) / rr; if (d > 1) continue;
    const t = Math.round(11 + nz2(x * .19, z * .19) * 2.2 - d * d * 2.4);
    const b = Math.round(1 + Math.pow(d, 1.35) * 8.5 + nz(x * .33 + 9, z * .33 + 4) * 2.2);
    if (b > t - 2) continue;
    top[z * N + x] = t; bot[z * N + x] = b;
    for (let y = b; y <= t; y++) occ[idx(x, y, z)] = y === t ? 0 : y >= t - 2 ? 1 : y >= 5 ? 2 : 3;
  }
  // the open pit: terraces stepping down toward the camera side
  const px = cx + 1.6 + (rng() - .5) * 1.2, pz = cz + 1.6 + (rng() - .5) * 1.2, rmax = N * .3;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const t = top[z * N + x]; if (t < 0) continue;
    const dd = Math.hypot(x - px, (z - pz) * 1.08);
    const depth = Math.max(0, Math.min(6, Math.floor((rmax - dd) / .82) + 1));
    if (!depth) continue;
    const nt = t - depth; top[z * N + x] = nt;
    for (let y = t; y > nt; y--) occ[idx(x, y, z)] = -1;
    if (nt >= 0 && occ[idx(x, nt, z)] >= 0) occ[idx(x, nt, z)] = nt >= 5 ? 1 : 2;
  }
  // quantum ore on the exposed walls and seams in the rock
  const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < H && z < N && occ[idx(x, y, z)] >= 0;
  for (let y = 0; y < H; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const m = occ[idx(x, y, z)]; if (m !== 2 && m !== 3) continue;
    const exposed = !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y + 1, z) || !solid(x, y, z + 1) || !solid(x, y, z - 1);
    const vein = nz(x * .5 + y * .37, z * .5 - y * .29);
    if ((exposed && rng() < .09) || vein > .86) occ[idx(x, y, z)] = 4;
  }
  // the rig on the pit floor: a dark column with a light on top
  let rx = Math.round(px), rz = Math.round(pz);
  if (top[rz * N + rx] < 0) { rx = Math.round(cx); rz = Math.round(cz); }
  const ry = top[rz * N + rx] + 1;
  if (ry > 0 && ry + 1 < H) { occ[idx(rx, ry, rz)] = 5; occ[idx(rx, ry + 1, rz)] = 6; }
  // floating fragments, loose blocks in the air around the island
  const frags = [];
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.283, r = R * (1.05 + rng() * .55);
    frags.push({ x: cx + Math.cos(a) * r, y: 3 + rng() * 9, z: cz + Math.sin(a) * r, m: rng() < .35 ? 4 : rng() < .5 ? 2 : 1, ph: rng() });
  }
  // cloud slabs below and around, Minecraft style: one block thick, flat, drifting
  const clouds = [], CS = 64, cnz = noise2(rng);
  for (let z = Math.round(cz) - 26; z < Math.round(cz) + 26; z += 1) for (let x = Math.round(cx) - CS / 2; x < Math.round(cx) + CS / 2; x += 1) {
    const v = cnz(x * .09 + 40, z * .09 + 11) * .75 + cnz(x * .23, z * .23) * .25;
    const lay = v > .64 ? (cnz(x * .05, z * .05) > .5 ? 2 : 0) : -1;
    if (lay >= 0) clouds.push({ x, y: lay, z });
  }
  return { N, H, occ, idx, frags, clouds, rig: [rx, ry, rz], pit: [px, pz], spanX: CS };
}


// The Minechy block: a square chunk of ground with an open-pit quarry cut into its front, square terraces stepping down
// toward the viewer, strata from cream topsoil to rust, ore on the cut faces, loose blocks in the air, and a base that
// breaks up row by row (ordered dither) into the black page, a few blocks drifting loose underneath.
function generateBlock(seed, N = 15) {
  const H = 15, rng = rngOf(hashStr(seed)), nz = noise2(rng), nz2 = noise2(rng);
  const idx = (x, y, z) => (y * N + z) * N + x;
  const occ = new Int8Array(N * N * H).fill(-1);
  const top = new Int16Array(N * N).fill(-1);
  const T = 11, B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], KEEP = [.2, .45, .7, .9];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const ex = Math.min(x, N - 1 - x), ez = Math.min(z, N - 1 - z), e = Math.min(ex, ez);
    if (ex + ez === 0) continue; // the four corners are knocked off
    if (ex + ez === 1 && rng() < .5) continue;
    const t = T + (e === 0 && rng() < .22 ? -1 : 0) + (e > 1 && nz2(x * .27, z * .27) > .8 ? 1 : 0);
    top[z * N + x] = t;
    for (let y = 0; y <= t; y++) {
      if (y < KEEP.length) {
        const th = (B4[(z & 3) * 4 + (x & 3)] + .5) / 16 * .7 + nz(x * .45 + y * 3.1, z * .45 - y * 1.7) * .3;
        if (th > KEEP[y]) continue;
      }
      occ[idx(x, y, z)] = y === t ? 0 : y >= t - 1 ? 1 : y >= 6 ? 2 : 3;
    }
  }
  // the quarry: square terraces (Chebyshev distance) around a point toward the front corner, so the near walls drop
  // and the far walls climb back up in steps the camera looks straight at
  const px = N - 1 - 3.6 + (rng() - .5) * .6, pz = N - 1 - 3.6 + (rng() - .5) * .6, rmax = N * .43;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const t = top[z * N + x]; if (t < 0) continue;
    const dd = Math.max(Math.abs(x - px), Math.abs(z - pz) * 1.04);
    const depth = Math.max(0, Math.min(6, Math.floor((rmax - dd) / .92) + 1));
    if (!depth) continue;
    const nt = t - depth; top[z * N + x] = nt;
    for (let y = t; y > nt; y--) occ[idx(x, y, z)] = -1;
    if (nt >= 0 && occ[idx(x, nt, z)] >= 0) occ[idx(x, nt, z)] = nt >= 8 ? 1 : 2;
  }
  // ore: the bright blocks the pool is after, sparse on the cut faces and along a couple of veins
  const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < H && z < N && occ[idx(x, y, z)] >= 0;
  for (let y = 0; y < H; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const m = occ[idx(x, y, z)]; if (m !== 2 && m !== 3) continue;
    const exposed = !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y + 1, z) || !solid(x, y, z + 1) || !solid(x, y, z - 1);
    const vein = nz(x * .52 + y * .41, z * .52 - y * .33);
    if ((exposed && rng() < .03) || vein > .92) occ[idx(x, y, z)] = 4;
  }
  // loose blocks: a few in the air around the chunk, a few more drifting off its base
  const frags = [], c = (N - 1) / 2;
  for (let i = 0; i < 6; i++) {
    const a = rng() * 6.283, r = N * (.6 + rng() * .22);
    frags.push({ x: c + Math.cos(a) * r, y: 6 + rng() * 6, z: c + Math.sin(a) * r, m: rng() < .3 ? 4 : rng() < .5 ? 2 : 1, ph: rng() });
  }
  for (let i = 0; i < 7; i++) {
    frags.push({ x: 1.5 + rng() * (N - 3), y: -1.2 - rng() * 2.6, z: 1.5 + rng() * (N - 3), m: rng() < .5 ? 3 : 2, ph: rng() });
  }
  const rx = Math.round(px), rz = Math.round(pz);
  return { N, H, occ, idx, frags, clouds: [], rig: [rx, Math.max(0, top[rz * N + rx]) + 1, rz], pit: [px, pz], spanX: 64, cy: 6, fogY: [3.2, -4.2] };
}

export function createWorld(canvas, opts = {}) {
  const O = Object.assign({ seed: 'minechy', shape: 'island', glowK: 1, size: 18, fit: .62, offsetX: 0, offsetY: 0, sway: true, clouds: true, dpr: 2, palette: 'mint', yaw: 45, pitch: 31, keep: false }, opts);
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!O.keep, powerPreference: 'high-performance' });
  if (!gl) { canvas.dataset.nogl = '1'; return null; }
  const pc = gl.getExtension('KHR_parallel_shader_compile');
  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); }
    gl.linkProgram(p); return p;
  }
  const P = prog(VS, FS), G = prog(GVS, GFS), B = prog(BVS, BFS);
  const linked = p => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const sh = gl.getAttachedShaders(p); throw new Error('world shader: ' + gl.getProgramInfoLog(p) + sh.map(s => gl.getShaderInfoLog(s)).join('\n')); } };
  const U = (p, n) => gl.getUniformLocation(p, n);

  // the unit cube: 6 faces x 4 corners, (face, corner) and uv per vertex
  const cube = [], fc = [], uv = [], ind = [];
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, sg = f % 2 === 0 ? 1 : 0, u = (ax + 1) % 3, v = (ax + 2) % 3;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([cu, cv], c) => { const p = [0, 0, 0]; p[ax] = sg; p[u] = cu; p[v] = cv; cube.push(...p); fc.push(f, c); uv.push(cu, cv); });
    const b = f * 4; ind.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = (data, loc, size, type = gl.FLOAT) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, false, 0, 0); return b; };
  buf(new Float32Array(cube), 0, 3); buf(new Float32Array(fc), 1, 2); buf(new Float32Array(uv), 2, 2);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ind), gl.STATIC_DRAW);
  const bA = gl.createBuffer(), bB = gl.createBuffer(), bC = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(4, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.enableVertexAttribArray(5); gl.vertexAttribIPointer(5, 4, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  // glow points
  const gvao = gl.createVertexArray(); gl.bindVertexArray(gvao);
  const gA = gl.createBuffer(), gB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gA); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gB); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  // beam quad
  const bvao = gl.createVertexArray(); gl.bindVertexArray(bvao);
  const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

  let W = null, blocks = [], cloudN = 0, solidN = 0, partBase = 0, nInst = 0, glowN = 0, popGlow = 0;
  const PARTS = 48;
  let fA, fB, uC, gAf, gBf;
  const state = { mining: 0, miningTo: 0, beam: 0, t0: performance.now(), yaw: O.yaw, pitch: O.pitch, sx: 0, sy: 0, tx: 0, ty: 0, alive: true, visible: true, popQ: [], regrow: [], part: 0, last: 0 };
  const now = () => O.clock ? O.clock() : (performance.now() - state.t0) / 1000;

  function build(seed) {
    W = generate(seed, O.size, O.shape);
    const { N, H, occ, idx } = W;
    const at = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < H && z < N ? occ[idx(x, y, z)] : -1;
    blocks = [];
    for (let y = 0; y < H; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const m = occ[idx(x, y, z)]; if (m >= 0) blocks.push({ x, y, z, m, kind: 0, t0: 0, gone: false }); }
    solidN = blocks.length;
    W.at = at;
    refreshAll();
  }
  function faceInfo(b, isSolid) {
    let mask = 0, lo = 0, hi = 0;
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, sg = f % 2 === 0 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3;
      const base = [b.x, b.y, b.z]; base[ax] += sg;
      if (isSolid(base[0], base[1], base[2])) continue;
      mask |= 1 << f;
      [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([cu, cv], c) => {
        const du = cu ? 1 : -1, dv = cv ? 1 : -1;
        const s1 = base.slice(), s2 = base.slice(), cc = base.slice();
        s1[u] += du; s2[v] += dv; cc[u] += du; cc[v] += dv;
        const a = isSolid(...s1) ? 1 : 0, bb = isSolid(...s2) ? 1 : 0, k = isSolid(...cc) ? 1 : 0;
        const ao = a && bb ? 0 : 3 - (a + bb + k);
        const sh = (f & 3) * 8 + c * 2;
        if (f < 4) lo |= ao << sh; else hi |= ao << sh;
      });
    }
    return { mask, lo: lo >>> 0, hi: hi >>> 0 };
  }
  function refreshAll() {
    const { N, H, occ, idx } = W;
    const isSolid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < H && z < N && occ[idx(x, y, z)] >= 0 && occ[idx(x, y, z)] !== 5 && occ[idx(x, y, z)] !== 6;
    const clouds = O.clouds ? W.clouds : [];
    const cset = new Set(clouds.map(c => c.x + ',' + c.y + ',' + c.z));
    const isCloud = (x, y, z) => cset.has(x + ',' + y + ',' + z);
    nInst = solidN + W.frags.length + clouds.length + PARTS; cloudN = clouds.length;
    fA = new Float32Array(nInst * 4); fB = new Float32Array(nInst * 4); uC = new Uint32Array(nInst * 4);
    let i = 0;
    const put = (x, y, z, kind, t0, ph, m, info, seed, vx = 0, vy = 0, vz = 0) => {
      fA.set([x, y, z, kind], i * 4); fB.set([t0, kind === 4 ? vx : ph, vy, vz], i * 4);
      uC.set([m, info.lo, (info.hi | (info.mask << 16)) >>> 0, seed >>> 0], i * 4); i++;
    };
    const glows = [];
    for (const b of blocks) {
      const info = b.gone ? { mask: 0, lo: 0, hi: 0 } : (b.m === 5 || b.m === 6) ? { mask: 63, lo: 0xffffffff, hi: 0xffff } : faceInfo(b, isSolid);
      put(b.x, b.y, b.z, b.kind, b.t0, 0, b.m, info, (b.x * 73856093) ^ (b.y * 19349663) ^ (b.z * 83492791));
      if (!b.gone && (b.m === 4 || b.m === 6) && info.mask) glows.push([b.x + .5, b.y + .5, b.z + .5, b.m === 6 ? 70 : 34, (b.x * 7 + b.z * 13 + b.y) % 17 / 17, 0, 0, (b.m === 6 ? 1 : .8) * O.glowK]);
    }
    for (const f of W.frags) { put(f.x, f.y, f.z, 3, 0, f.ph, f.m, { mask: 63, lo: 0xffffffff, hi: 0xffff }, Math.floor(f.ph * 1e6)); if (f.m === 4) glows.push([f.x + .5, f.y + .5, f.z + .5, 30, f.ph, 0, 0, .7 * O.glowK]); }
    for (const c of clouds) { const info = faceInfo(c, isCloud); put(c.x, c.y, c.z, 5, 0, 0, 7, info, 1); }
    partBase = i;
    for (let k = 0; k < PARTS; k++) put(0, -99, 0, 4, 0, 0, 4, { mask: 63, lo: 0xffffffff, hi: 0xffff }, k * 2654435761);
    gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferData(gl.ARRAY_BUFFER, fA, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferData(gl.ARRAY_BUFFER, fB, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.bufferData(gl.ARRAY_BUFFER, uC, gl.DYNAMIC_DRAW);
    // glow points + a pool for pop flashes
    glowN = glows.length; popGlow = 12;
    const ga = new Float32Array((glowN + popGlow) * 4), gb = new Float32Array((glowN + popGlow) * 4);
    glows.forEach((g, k) => { ga.set(g.slice(0, 4), k * 4); gb.set([g[4], 0, 0, g[7]], k * 4); });
    for (let k = 0; k < popGlow; k++) { ga.set([0, -99, 0, 90], (glowN + k) * 4); gb.set([0, 1, 0, O.glowK], (glowN + k) * 4); }
    gAf = ga; gBf = gb;
    gl.bindBuffer(gl.ARRAY_BUFFER, gA); gl.bufferData(gl.ARRAY_BUFFER, ga, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, gB); gl.bufferData(gl.ARRAY_BUFFER, gb, gl.DYNAMIC_DRAW);
    fitCamera();
  }

  // camera
  let VP = new Float32Array(16), half = 10, cam = { c: [0, 0, 0] };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function basis() {
    const yw = (state.yaw + state.sx) * Math.PI / 180, pt = (state.pitch + state.sy) * Math.PI / 180;
    const d = [Math.cos(pt) * Math.sin(yw), Math.sin(pt), Math.cos(pt) * Math.cos(yw)];
    const r = norm(cross([0, 1, 0], d)), u = cross(d, r);
    return { d, r, u };
  }
  function fitCamera() {
    const { N } = W; const c = [N / 2, W.cy ?? 7.5, N / 2]; cam.c = c;
    const { r, u } = basis();
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    for (let k = 0; k < solidN; k++) { const b = blocks[k]; for (const dx of [0, 1]) for (const dy of [0, 1]) for (const dz of [0, 1]) { const p = sub([b.x + dx, b.y + dy, b.z + dz], c); const x = dot(p, r), y = dot(p, u); if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; } }
    cam.ext = { mnx, mxx, mny, mxy };
  }
  function matrices() {
    const w = canvas.width, h = canvas.height, asp = w / Math.max(1, h);
    const { d, r, u } = basis(), e = cam.ext;
    const needH = (e.mxy - e.mny) / 2, needW = (e.mxx - e.mnx) / 2;
    half = Math.max(needH, needW / asp) / O.fit;
    const ccx = (e.mxx + e.mnx) / 2, ccy = (e.mxy + e.mny) / 2;
    const ox = ccx - O.offsetX * 2 * half * asp, oy = ccy - O.offsetY * 2 * half;
    const target = [cam.c[0] + r[0] * ox + u[0] * oy, cam.c[1] + r[1] * ox + u[1] * oy, cam.c[2] + r[2] * ox + u[2] * oy];
    const eye = [target[0] + d[0] * 80, target[1] + d[1] * 80, target[2] + d[2] * 80];
    // view
    const z = d, x = r, y = u;
    const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
    const l = -half * asp, rr = half * asp, bt = -half, tp = half, n = .1, f = 220;
    const Pm = [2 / (rr - l), 0, 0, 0, 0, 2 / (tp - bt), 0, 0, 0, 0, -2 / (f - n), 0, -(rr + l) / (rr - l), -(tp + bt) / (tp - bt), -(f + n) / (f - n), 1];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += Pm[k * 4 + j] * V[i * 4 + k]; VP[i * 4 + j] = s; }
    return { asp };
  }
  const project = p => { const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]; return [x, y]; };

  // palette
  let pal = PALETTES[O.palette] || PALETTES.mint;
  function setPalette(name) { pal = typeof name === 'object' ? name : (PALETTES[name] || PALETTES.mint); }

  // mining: pick an exposed block, lift it out, regrow it later
  function candidates() {
    const out = [];
    const { N, H, occ, idx } = W;
    for (let k = 0; k < solidN; k++) {
      const b = blocks[k]; if (b.gone || b.kind || b.m === 5 || b.m === 6) continue;
      const up = b.y + 1 >= H || occ[idx(b.x, b.y + 1, b.z)] < 0;
      const side = b.x + 1 >= N || occ[idx(b.x + 1, b.y, b.z)] < 0 || b.z + 1 >= N || occ[idx(b.x, b.y, b.z + 1)] < 0;
      if (!up && !side) continue;
      const dp = Math.hypot(b.x - W.pit[0], b.z - W.pit[1]);
      if (dp < O.size * .34 || b.m === 4) out.push(k);
    }
    return out;
  }
  function mine(digest) {
    if (!W) return;
    const c = candidates(); if (!c.length) return;
    let h = 0; const s = String(digest || Math.random()); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    const k = c[h % c.length], b = blocks[k], t = now();
    b.kind = 1; b.t0 = t; write(k, b);
    // particles
    for (let q = 0; q < 6; q++) {
      const pi = partBase + (state.part++ % PARTS), a = (q / 6) * 6.283 + (h % 7);
      const v = [Math.cos(a) * (.8 + (q % 3) * .35), 1.6 + (q % 2) * .9, Math.sin(a) * (.8 + (q % 3) * .35)];
      fA.set([b.x + .4, b.y + .5, b.z + .4, 4], pi * 4); fB.set([t, v[0], v[1], v[2]], pi * 4);
      uC[pi * 4] = b.m === 4 ? 4 : 0;
      gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferSubData(gl.ARRAY_BUFFER, pi * 16, fA.subarray(pi * 4, pi * 4 + 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferSubData(gl.ARRAY_BUFFER, pi * 16, fB.subarray(pi * 4, pi * 4 + 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.bufferSubData(gl.ARRAY_BUFFER, pi * 16, uC.subarray(pi * 4, pi * 4 + 4));
    }
    const gi = glowN + (state.pg = ((state.pg || 0) + 1) % popGlow);
    gAf.set([b.x + .5, b.y + 1.2, b.z + .5, 110], gi * 4); gBf.set([0, 1, t, O.glowK], gi * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, gA); gl.bufferSubData(gl.ARRAY_BUFFER, gi * 16, gAf.subarray(gi * 4, gi * 4 + 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, gB); gl.bufferSubData(gl.ARRAY_BUFFER, gi * 16, gBf.subarray(gi * 4, gi * 4 + 4));
    setTimeout(() => { if (!state.alive) return; b.gone = true; b.kind = 0; W.occ[W.idx(b.x, b.y, b.z)] = -1; refreshAll(); state.regrow.push({ k, m: b.m, at: now() + 7 + Math.random() * 5 }); }, 980);
    return { x: b.x, y: b.y, z: b.z, ore: b.m === 4 };
  }
  function write(k, b) {
    fA[k * 4 + 3] = b.kind; fB[k * 4] = b.t0;
    gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferSubData(gl.ARRAY_BUFFER, k * 16, fA.subarray(k * 4, k * 4 + 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferSubData(gl.ARRAY_BUFFER, k * 16, fB.subarray(k * 4, k * 4 + 4));
  }
  function regrowTick(t) {
    let changed = false;
    state.regrow = state.regrow.filter(r => {
      if (t < r.at) return true;
      const b = blocks[r.k]; b.gone = false; b.kind = 2; b.t0 = t; W.occ[W.idx(b.x, b.y, b.z)] = r.m; changed = true;
      setTimeout(() => { if (state.alive && b.kind === 2) { b.kind = 0; write(r.k, b); } }, 800);
      return false;
    });
    if (changed) refreshAll();
  }

  // frame
  const uP = { vp: U(P, 'uVP'), t: U(P, 'uTime'), pal: U(P, 'uPal'), span: U(P, 'uSpan'), fog: U(P, 'uFog'), fogy: U(P, 'uFogY'), glow: U(P, 'uGlow'), mining: U(P, 'uMining'), alpha: U(P, 'uAlpha'), cx: U(P, 'uCx'), emitK: U(P, 'uEmitK') };
  let ready = false;
  function draw(t) {
    if (!W) return;
    const dpr = Math.min(O.dpr, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    // ease sway on real time
    const dt = Math.min(.1, t - (state.last || t)); state.last = t;
    const k = 1 - Math.exp(-dt / .45);
    const idle = Math.sin(t * .18) * 2.2;
    state.sx += (state.tx * 7 + idle - state.sx) * k; state.sy += (state.ty * 3 - state.sy) * k;
    state.mining += (state.miningTo - state.mining) * (1 - Math.exp(-dt / .5));
    const { asp } = matrices();
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.useProgram(P);
    gl.uniformMatrix4fv(uP.vp, false, VP); gl.uniform1f(uP.t, t);
    gl.uniform3fv(uP.pal, new Float32Array(pal.pal.flatMap(hex)));
    gl.uniform1f(uP.span, W.spanX); gl.uniform1f(uP.cx, W.N / 2); gl.uniform3fv(uP.fog, hex(pal.fog)); gl.uniform2f(uP.fogy, ...(W.fogY || [6.5, -.5]));
    gl.uniform3fv(uP.glow, hex(pal.glow)); gl.uniform1f(uP.mining, state.mining); gl.uniform1f(uP.alpha, 1); gl.uniform1f(uP.emitK, pal.emitK ?? 1);
    gl.bindVertexArray(vao);
    // island + fragments + particles (opaque), then clouds (soft)
    const islandN = solidN + W.frags.length;
    gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, islandN);
    // particles live after the clouds in the buffer: draw them by offsetting the instance attributes
    drawRange(partBase, PARTS);
    if (cloudN) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniform1f(uP.alpha, .82);
      drawRange(islandN, cloudN);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    // glow (off when glowK is 0: Minechy keeps light on the blocks, no halos)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    if (O.glowK > 0) {
    gl.useProgram(G);
    gl.uniformMatrix4fv(U(G, 'uVP'), false, VP); gl.uniform1f(U(G, 'uTime'), t); gl.uniform1f(U(G, 'uPx'), h / 900 * 1.0 * (12 / half)); gl.uniform1f(U(G, 'uMining'), state.mining);
    gl.uniform3fv(U(G, 'uGlow'), hex(pal.glow));
    gl.bindVertexArray(gvao); gl.drawArrays(gl.POINTS, 0, glowN + popGlow); gl.bindVertexArray(null);
    }
    // the rig's light column while this tab mines
    if (state.mining > .01) {
      const [rx, ry, rz] = W.rig, p0 = project([rx + .5, ry + 2, rz + .5]);
      const bw = .035 * (12 / half) * 2 / asp;
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(B); gl.uniform4f(U(B, 'uRect'), p0[0] - bw, p0[1], p0[0] + bw, 1.2); gl.uniform3fv(U(B, 'uGlow'), hex(pal.glow)); gl.uniform1f(U(B, 'uA'), state.mining * .9); gl.uniform1f(U(B, 'uTime'), t);
      gl.bindVertexArray(bvao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  // draw a sub-range of instances by rebinding the per-instance pointers with an offset
  function drawRange(first, count) {
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, first * 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, first * 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.vertexAttribIPointer(5, 4, gl.UNSIGNED_INT, 0, first * 16);
    gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);
    gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.vertexAttribIPointer(5, 4, gl.UNSIGNED_INT, 0, 0);
  }

  // loop at ~60 fps whatever the monitor does
  let raf = 0, frames = 0, ema = 16.7, lastTs = 0, nth = 1, skip = 0;
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (lastTs) { const d = ts - lastTs; if (d > 2 && d < 100) ema += (d - ema) * .05; }
    lastTs = ts; nth = Math.max(1, Math.floor(16.67 / ema + .25));
    if (!state.visible) return;
    if (++skip < nth) return; skip = 0;
    const t = O.clock ? O.clock() : now();
    regrowTick(t);
    draw(t);
    if (++frames === 2) { canvas.classList.add('on'); O.onReady && O.onReady(); }
  }
  function start() {
    if (ready) return; ready = true;
    linked(P); linked(G); linked(B);
    build(O.seed);
    if (!O.manual) raf = requestAnimationFrame(loop);
  }
  // let the driver compile in parallel before the first draw
  (function waitCompile(n) {
    if (!pc || n > 60 || [P, G, B].every(p => gl.getProgramParameter(p, pc.COMPLETION_STATUS_KHR))) return start();
    setTimeout(() => waitCompile(n + 1), 16);
  })(0);

  // pointer parallax + visibility
  const onMove = e => { const r = canvas.getBoundingClientRect(); state.tx = ((e.clientX - r.left) / Math.max(1, r.width) - .5); state.ty = ((e.clientY - r.top) / Math.max(1, r.height) - .5); };
  if (O.sway) window.addEventListener('pointermove', onMove, { passive: true });
  let io = null;
  if ('IntersectionObserver' in window && !O.manual) { io = new IntersectionObserver(es => { for (const e of es) state.visible = e.isIntersecting; }, { rootMargin: '120px' }); io.observe(canvas); }

  return {
    get world() { return W; },
    setSeed(s) { O.seed = s; if (ready) build(s); },
    mine, setPalette,
    setMining(on) { state.miningTo = on ? 1 : 0; },
    frame(t) { if (!ready) start(); regrowTick(t); draw(t); },
    still(t = 2) { if (!ready) start(); draw(t); return canvas; },
    setView(v) { Object.assign(O, v); if (v.yaw != null) state.yaw = v.yaw; if (v.pitch != null) state.pitch = v.pitch; },
    dispose() { state.alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); window.removeEventListener('pointermove', onMove); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
  };
}

// one shared offscreen renderer for card thumbnails (a mine per seed, drawn once, cached)
const thumbs = new Map(); let tw = null, tc = null;
export function thumb(seed, w = 360, h = 260, palette = 'ember', shape = 'block') {
  const key = seed + '|' + w + 'x' + h + '|' + palette + '|' + shape; if (thumbs.has(key)) return Promise.resolve(thumbs.get(key));
  if (!tc) { tc = document.createElement('canvas'); tc.style.cssText = 'position:fixed;left:-9999px;top:0;width:' + w + 'px;height:' + h + 'px'; document.body.appendChild(tc); tw = createWorld(tc, { seed, shape, size: 15, palette, glowK: 0, manual: true, keep: true, sway: false, clouds: false, fit: .8, dpr: 2 }); }
  return new Promise(res => {
    const go = () => { if (!tw) return res(''); tc.style.width = w + 'px'; tc.style.height = h + 'px'; tw.setView({ shape }); tw.setPalette(palette); tw.setSeed(seed); tw.still(3); const url = tc.toDataURL('image/png'); thumbs.set(key, url); res(url); };
    setTimeout(go, 30);
  });
}
