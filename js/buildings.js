// Detailed Bombay buildings for everything you ride past:
//   0 Fort colonial: stone, arched windows with green louvred shutters, arcade over the footpath
//   1 Colaba chawl:  pastel, galleries with iron railings, laundry, AC units, shop shutters and awnings
//   2 Art deco:      rounded corners, sunshade eyebrows, a vertical fin, stacked balconies
//   3 Modern:        glass bands
// Geometry is merged per stretch of road so it culls (and casts shadows) in chunks.
import * as THREE from 'three';
import { U } from './materials.js';
import { addFogUniforms } from './atmosphere.js';
import { noiseTexture, signAtlas, signUV, adAtlas, adUV, railingTexture } from './textures.js';
import { glowMaterial } from './materials.js';

export const STYLE = {
  0: { gf: 5.0, fh: 4.0, bay: 3.2 },
  1: { gf: 3.8, fh: 3.1, bay: 3.0 },
  2: { gf: 4.2, fh: 3.3, bay: 3.6 },
  3: { gf: 4.6, fh: 3.4, bay: 3.2 },
};
export const STYLE_PAL = {
  // weathered, monsoon-washed: real SoBo walls are off-white, buff and faded pastel, never candy
  0: ['#c9b597', '#bfaa8a', '#b9a88f', '#cfc0a3', '#b19c80', '#c4ae8c', '#b8a283'],
  1: ['#d4c3a8', '#bfc8bd', '#d3c4b8', '#c9b98e', '#b3bec4', '#cdb3a6', '#dbcfb6', '#b9b99c', '#d5c9ab', '#c4b2b4'],
  2: ['#ddd5c3', '#d9c6b6', '#c4cdbf', '#dccfa8', '#bccac9', '#d6c9c6', '#e2dbcb', '#d3c6a8', '#cfcabe'],
  3: ['#b9bdbf', '#a8afb4', '#c9c4ba', '#9ea6ab'],
};

// ------------------------------------------------------------------ geometry batch
class Batch {
  constructor({ uv = false, fu = false, info = false, col = true } = {}) {
    this.pos = []; this.nrm = []; this.idx = []; this.n = 0;
    this.col = col ? [] : null; this.uv = uv ? [] : null; this.fu = fu ? [] : null; this.info = info ? [] : null;
  }
  v(p, n, c, uv, fu, info) {
    this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]);
    if (this.col) this.col.push(c.r, c.g, c.b);
    if (this.uv) this.uv.push(uv[0], uv[1]);
    if (this.fu) this.fu.push(fu[0], fu[1], fu[2]);
    if (this.info) this.info.push(info[0], info[1], info[2], info[3]);
    return this.n++;
  }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  get empty() { return this.n === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.fu) g.setAttribute('aFU', new THREE.Float32BufferAttribute(this.fu, 3));
    if (this.info) g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// local building frame: x along the front, z out of the front face, y up
class Frame {
  constructor(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  p(lx, ly, lz) { return [this.x + lx * this.c + lz * this.s, this.y + ly, this.z - lx * this.s + lz * this.c]; }
  n(nx, ny, nz) { return [nx * this.c + nz * this.s, ny, -nx * this.s + nz * this.c]; }
}

const FACES = [
  // normal, uAxis, vAxis
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
];
// axis-aligned (in the local frame) box, trim batch
function box(B, F, cx, cy, cz, sx, sy, sz, col, bottom = false) {
  const h = [sx / 2, sy / 2, sz / 2];
  for (let f = 0; f < (bottom ? 6 : 5); f++) {
    const [n, u, v] = FACES[f];
    const c = [cx + n[0] * h[0], cy + n[1] * h[1], cz + n[2] * h[2]];
    const hu = Math.abs(u[0]) * h[0] + Math.abs(u[1]) * h[1] + Math.abs(u[2]) * h[2];
    const hv = Math.abs(v[0]) * h[0] + Math.abs(v[1]) * h[1] + Math.abs(v[2]) * h[2];
    const N = F.n(...n);
    const P = (a, b) => F.p(c[0] + u[0] * hu * a + v[0] * hv * b, c[1] + u[1] * hu * a + v[1] * hv * b, c[2] + u[2] * hu * a + v[2] * hv * b);
    const i0 = B.v(P(-1, -1), N, col), i1 = B.v(P(1, -1), N, col), i2 = B.v(P(1, 1), N, col), i3 = B.v(P(-1, 1), N, col);
    B.quad(i0, i1, i2, i3);
  }
}
// a quad in local space (p0..p3 counter-clockwise seen from the front), double sided if asked
function lquad(B, F, p0, p1, p2, p3, n, col, uvs, twoSided = false) {
  const N = F.n(...n);
  const a = B.v(F.p(...p0), N, col, uvs?.[0]), b = B.v(F.p(...p1), N, col, uvs?.[1]), c = B.v(F.p(...p2), N, col, uvs?.[2]), d = B.v(F.p(...p3), N, col, uvs?.[3]);
  B.quad(a, b, c, d);
  if (twoSided) {
    const M = F.n(-n[0], -n[1], -n[2]);
    const a2 = B.v(F.p(...p0), M, col, uvs?.[0]), b2 = B.v(F.p(...p1), M, col, uvs?.[1]), c2 = B.v(F.p(...p2), M, col, uvs?.[2]), d2 = B.v(F.p(...p3), M, col, uvs?.[3]);
    B.quad(a2, d2, c2, b2);
  }
}

// outline (convex, in traversal order) with optional rounded front corners
function outline(w, d, rf) {
  const P = [];
  const hw = w / 2, hd = d / 2;
  const seg = 5;
  if (rf > 0) {
    for (let k = 0; k <= seg; k++) { const a = -Math.PI / 2 + (k / seg) * (Math.PI / 2); P.push([-hw + rf + Math.sin(a) * rf, hd - rf + Math.cos(a) * rf]); }
    for (let k = 0; k <= seg; k++) { const a = (k / seg) * (Math.PI / 2); P.push([hw - rf + Math.sin(a) * rf, hd - rf + Math.cos(a) * rf]); }
  } else { P.push([-hw, hd], [hw, hd]); }
  P.push([hw, -hd], [-hw, -hd]);
  return P;
}
function edgeNormal(a, b) { const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1; return [-ez / l, ex / l]; }

// facade walls + roof cap from an outline
function walls(W, F, P, h, col, info) {
  const n = P.length;
  const en = []; for (let i = 0; i < n; i++) en.push(edgeNormal(P[i], P[(i + 1) % n]));
  let run = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const prev = en[(i - 1 + n) % n], cur = en[i], next = en[(i + 1) % n];
    const smoothA = prev[0] * cur[0] + prev[1] * cur[1] > 0.85, smoothB = next[0] * cur[0] + next[1] * cur[1] > 0.85;
    const na = smoothA ? norm2(prev[0] + cur[0], prev[1] + cur[1]) : cur;
    const nb = smoothB ? norm2(next[0] + cur[0], next[1] + cur[1]) : cur;
    let u0, u1, umax;
    if (len > 2.5) {
      const bay = STYLE[info[0]].bay;
      const nb_ = Math.max(1, Math.floor(len / bay));
      const off = (len - nb_ * bay) / 2;
      u0 = -off; u1 = len - off; umax = nb_ * bay; run = 0;
    } else { u0 = run; u1 = run + len; umax = 1e4; run += len; }
    const NA = F.n(na[0], 0, na[1]), NB = F.n(nb[0], 0, nb[1]);
    const i0 = W.v(F.p(a[0], 0, a[1]), NA, col, null, [u0, 0, umax], info);
    const i1 = W.v(F.p(b[0], 0, b[1]), NB, col, null, [u1, 0, umax], info);
    const i2 = W.v(F.p(b[0], h, b[1]), NB, col, null, [u1, h, umax], info);
    const i3 = W.v(F.p(a[0], h, a[1]), NA, col, null, [u0, h, umax], info);
    W.quad(i0, i1, i2, i3);
  }
  // roof cap (fan)
  const up = [0, 1, 0];
  const c = W.v(F.p(0, h, 0), up, col, null, [0, h, 0], info);
  const ids = P.map((p) => W.v(F.p(p[0], h, p[1]), up, col, null, [p[0], h, 0], info));
  for (let i = 0; i < n; i++) W.idx.push(c, ids[i], ids[(i + 1) % n]);
}
function norm2(x, z) { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }

// a slab (flat prism) following an outline, inflated outwards (mitred corners)
function slab(T, F, P, y0, y1, inflate, col) {
  const n = P.length;
  const en = []; for (let i = 0; i < n; i++) en.push(edgeNormal(P[i], P[(i + 1) % n]));
  const Q = P.map((p, i) => {
    const a = en[(i - 1 + n) % n], b = en[i];
    const k = inflate / (1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
  for (let i = 0; i < n; i++) {
    const a = Q[i], b = Q[(i + 1) % n], N = F.n(en[i][0], 0, en[i][1]);
    const i0 = T.v(F.p(a[0], y0, a[1]), N, col), i1 = T.v(F.p(b[0], y0, b[1]), N, col), i2 = T.v(F.p(b[0], y1, b[1]), N, col), i3 = T.v(F.p(a[0], y1, a[1]), N, col);
    T.quad(i0, i1, i2, i3);
  }
  const up = F.n(0, 1, 0), dn = F.n(0, -1, 0);
  const ct = T.v(F.p(0, y1, 0), up, col), cb = T.v(F.p(0, y0, 0), dn, col);
  const top = Q.map((q) => T.v(F.p(q[0], y1, q[1]), up, col));
  const bot = Q.map((q) => T.v(F.p(q[0], y0, q[1]), dn, col));
  for (let i = 0; i < n; i++) { T.idx.push(ct, top[i], top[(i + 1) % n]); T.idx.push(cb, bot[(i + 1) % n], bot[i]); }
}

// arched arcade bay (built once, copied per bay)
let _arch;
function archBay(bay, gf) {
  if (_arch) return _arch;
  const hw = bay / 2, ow = hw - 0.34, spring = gf * 0.58;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0); s.lineTo(-ow, 0); s.lineTo(-ow, spring);
  s.absarc(0, spring, ow, Math.PI, 0, true);
  s.lineTo(ow, 0); s.lineTo(hw, 0); s.lineTo(hw, gf); s.lineTo(-hw, gf); s.lineTo(-hw, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false, curveSegments: 10 });
  _arch = { pos: g.attributes.position.array, nrm: g.attributes.normal.array };
  return _arch;
}
function pushArch(T, F, ox, oz, col, bay, gf) {
  const A = archBay(bay, gf);
  const base = T.n;
  for (let i = 0; i < A.pos.length; i += 3) {
    T.v(F.p(A.pos[i] + ox, A.pos[i + 1], A.pos[i + 2] + oz), F.n(A.nrm[i], A.nrm[i + 1], A.nrm[i + 2]), col);
  }
  for (let i = 0; i < A.pos.length / 3; i++) T.idx.push(base + i);
}

// ------------------------------------------------------------------ materials
function facadeDetailMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    addFogUniforms(sh);
    sh.uniforms.uNight = U.uNight;
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aFU; attribute vec4 aInfo; varying vec3 vFU; varying vec4 vInfo; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFU = aFU; vInfo = aInfo; vWN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; uniform sampler2D uNoise;
        varying vec3 vFU; varying vec4 vInfo; varying vec3 vWN;
        float fh21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fGlass = 0.0; vec3 fEmis = vec3(0.0); float fMetal = 0.0;
        {
          int st = int(vInfo.x + 0.5); float seed = vInfo.y; float fh = vInfo.z; float gf = vInfo.w;
          float u = vFU.x, v = vFU.y, umax = vFU.z;
          vec4 nf = texture2D(uNoise, vec2(u, v) * 0.31);
          vec4 nz = texture2D(uNoise, vec2(u * 0.07 + seed, v * 0.011));
          if (vWN.y > 0.5) {
            // flat concrete roof, tar patches
            diffuseColor.rgb = mix(vec3(0.46, 0.44, 0.41), vec3(0.3, 0.29, 0.28), smoothstep(0.4, 0.7, nz.g)) * (0.8 + 0.35 * nf.r);
          } else {
            float bay = ${STYLE[1].bay.toFixed(1)};
            if (st == 0) bay = ${STYLE[0].bay.toFixed(1)}; else if (st == 2) bay = ${STYLE[2].bay.toFixed(1)}; else if (st == 3) bay = ${STYLE[3].bay.toFixed(1)};
            vec2 bc = vec2(u / bay, (v - gf) / fh);
            vec2 cell = floor(bc), f = fract(bc);
            float lodf = smoothstep(0.18, 0.55, max(fwidth(bc.x), fwidth(bc.y)));
            float r1 = fh21(cell + seed * 31.7), r2 = fh21(cell * 1.7 + seed * 11.3 + 5.0), r3 = fh21(cell * 2.3 + seed * 5.1 + 9.0);
            float upper = step(gf, v) * step(0.0, u) * step(u, umax);
            float win = 0.0, frame = 0.0, shut = 0.0, bars = 0.0;
            if (st == 0) {
              float body = step(0.31, f.x) * step(f.x, 0.69) * step(0.16, f.y) * step(f.y, 0.6);
              vec2 ac = vec2((f.x - 0.5) / 0.19, (f.y - 0.6) / (0.19 * bay / fh));
              float arch = step(dot(ac, ac), 1.0) * step(0.6, f.y);
              win = max(body, arch);
              vec2 ac2 = vec2((f.x - 0.5) / 0.245, (f.y - 0.6) / (0.245 * bay / fh));
              float outer = max(step(0.255, f.x) * step(f.x, 0.745) * step(0.11, f.y) * step(f.y, 0.6), step(dot(ac2, ac2), 1.0) * step(0.6, f.y));
              frame = outer - win;
              float side = (step(0.14, f.x) * step(f.x, 0.29) + step(0.71, f.x) * step(f.x, 0.86)) * step(0.16, f.y) * step(f.y, 0.62);
              shut = r2 < 0.28 ? win : side * step(0.3, r1);
            } else if (st == 1) {
              win = step(0.22, f.x) * step(f.x, 0.78) * step(0.2, f.y) * step(f.y, 0.8);
              frame = step(0.18, f.x) * step(f.x, 0.82) * step(0.16, f.y) * step(f.y, 0.84) - win;
              bars = win * step(0.8, fract(f.x * 12.0));
              shut = r2 < 0.12 ? win : 0.0;
            } else if (st == 2) {
              float port = step(0.88, r2);
              float circ = step(length((f - 0.5) * vec2(bay, fh)), 0.62);
              float band = step(0.08, f.x) * step(f.x, 0.92) * step(0.26, f.y) * step(f.y, 0.76);
              win = mix(band, circ, port);
              frame = (port > 0.5 ? step(length((f - 0.5) * vec2(bay, fh)), 0.75) : step(0.06, f.x) * step(f.x, 0.94) * step(0.23, f.y) * step(f.y, 0.79)) - win;
              bars = win * (1.0 - port) * step(0.46, abs(fract((f.x - 0.08) / 0.84 * 3.0) - 0.5));
            } else {
              win = step(0.03, f.x) * step(f.x, 0.97) * step(0.08, f.y) * step(f.y, 0.94);
              bars = win * step(0.94, fract(f.x * 2.0));
            }
            win *= upper; frame *= upper; shut *= upper; bars *= upper;
            // far away: blend the pattern to its average so it doesn't shimmer
            win = mix(win, 0.3, lodf); frame = mix(frame, 0.12, lodf); shut = mix(shut, 0.08, lodf); bars = mix(bars, 0.0, lodf);
            vec3 wall = diffuseColor.rgb;
            // stone courses on the colonial ground floors
            if (st == 0 && v < gf) wall *= 0.9 + 0.1 * step(0.08, fract(v / 0.55)) ;
            // monsoon staining, grimy base, shadow under each floor band
            float streak = smoothstep(0.42, 0.8, nz.g) * (0.6 + 0.4 * nf.g);
            wall *= 1.0 - streak * (st == 1 ? 0.5 : 0.4);
            // soot and algae creeping down from every ledge, a touch of desaturation overall
            wall *= 1.0 - 0.16 * smoothstep(0.55, 0.95, f.y) * upper * (0.5 + nz.g);
            wall = mix(wall, vec3(dot(wall, vec3(0.3, 0.59, 0.11))), 0.18);
            wall *= mix(0.62, 1.0, smoothstep(0.0, 1.6, v));
            wall *= mix(1.0, 0.8, smoothstep(0.9, 1.0, f.y) * upper);
            wall *= 0.9 + 0.2 * nf.r;
            float glass = clamp(win - shut, 0.0, 1.0) * (1.0 - bars);
            vec3 curtain = mix(vec3(0.05, 0.055, 0.06), mix(vec3(0.5, 0.2, 0.15), vec3(0.75, 0.68, 0.5), r3) * 0.3, step(0.45, r1));
            vec3 shutCol = st == 0 ? mix(vec3(0.16, 0.31, 0.25), vec3(0.32, 0.22, 0.14), step(0.8, r3)) : vec3(0.55, 0.5, 0.42);
            shutCol *= 0.8 + 0.25 * step(0.5, fract(v * 9.0));
            vec3 frameCol = st == 2 ? vec3(0.93, 0.91, 0.86) : (st == 0 ? wall * 1.18 : vec3(0.82, 0.8, 0.74));
            vec3 col = wall;
            col = mix(col, frameCol, clamp(frame, 0.0, 1.0));
            col = mix(col, curtain, glass);
            col = mix(col, shutCol, clamp(shut, 0.0, 1.0));
            col = mix(col, vec3(0.08), bars * 0.85);
            // ground floor: shops, open or shuttered
            float gu = fract(u / bay), gcell = floor(u / bay);
            float gr = fh21(vec2(gcell, 7.0) + seed * 3.0), gr2 = fh21(vec2(gcell, 3.0) + seed * 9.0);
            float shop = (1.0 - step(gf * 0.8, v)) * step(0.07, gu) * step(gu, 0.93) * step(0.0, u) * step(u, umax);
            shop = mix(shop, 0.4 * (1.0 - step(gf * 0.8, v)), lodf);
            shop *= step(float(st), 1.5);
            float closed = step(0.7, gr);
            vec3 inside = mix(vec3(0.07, 0.06, 0.05), vec3(0.42, 0.3, 0.2) * (0.4 + nf.g), step(0.5, fract(v * 1.3 + gr2)) * 0.6);
            vec3 shutter = vec3(0.5, 0.5, 0.49) * (0.8 + 0.2 * step(0.5, fract(v * 14.0))) * (0.75 + 0.3 * nz.g);
            col = mix(col, mix(inside, shutter, closed), shop);
            diffuseColor.rgb = col;
            fGlass = glass;
            fMetal = shop * closed * 0.3;
            // night: lit rooms (warm bulbs, the odd tubelight or TV) and lit shops
            float on = step(0.52, fh21(cell + 91.0 + seed)) * (1.0 - lodf * 0.4);
            vec3 lampC = r3 < 0.68 ? vec3(1.0, 0.68, 0.34) : (r3 < 0.9 ? vec3(0.78, 0.92, 1.0) : vec3(0.5, 0.62, 1.0));
            fEmis += uNight * on * (glass * 1.25 + clamp(shut, 0.0, 1.0) * 0.12) * lampC;
            fEmis += uNight * mix(shop * (1.0 - closed) * vec3(1.0, 0.74, 0.42) * 1.1, vec3(0.0), lodf * 0.5);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.06, fGlass);
        roughnessFactor = mix(roughnessFactor, 0.45, fMetal);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = max(metalnessFactor, fMetal);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += fEmis;`);
  };
  m.customProgramCacheKey = () => 'facade-detail-v1';
  return m;
}

// ------------------------------------------------------------------ the generator
// b: { x, y, z, w, h, d, yaw (front = local +z), style, color, seed, street (true if it fronts the ride), sea (deco row) }
export function buildDetailed(scene, list, chunkOf, R) {
  const range = (a, b) => a + R() * (b - a);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const chunks = new Map();
  const get = (k) => {
    if (!chunks.has(k)) chunks.set(k, {
      wall: new Batch({ fu: true, info: true }), trim: new Batch(), rail: new Batch({ uv: true }),
      sign: new Batch({ uv: true, col: false }), ad: new Batch({ uv: true, col: false }),
    });
    return chunks.get(k);
  };
  const C = (hex) => new THREE.Color(hex);
  const white = C('#efe9dc'), darkIron = C('#26302c'), stoneDark = C('#8d7d68'), tin = C('#9aa0a2');
  const awn = ['#1f5fa0', '#2f8f83', '#c8312b', '#d9412b', '#f0b429', '#3f6f3a', '#7b4ea0', '#e46f2e'].map(C);
  const cloth = ['#d9412b', '#f0b429', '#2f6f9f', '#f3efe6', '#c43b6c', '#2f8f83', '#e46f2e', '#7b4ea0', '#ececec', '#455a64'].map(C);
  const railTile = 4.0;
  const tanks = [];

  for (const b of list) {
    const S = STYLE[b.style];
    const K = get(chunkOf(b));
    const F = new Frame(b.x, b.y, b.z, b.yaw);
    // snap to whole floors and bays
    const floors = Math.max(1, Math.round((b.h - S.gf) / S.fh));
    const H = S.gf + floors * S.fh;
    b.h = H;
    const w = b.w, d = b.d;
    const col = C(b.color);
    const info = [b.style, b.seed, S.fh, S.gf];
    const rf = b.style === 2 ? Math.min(w, d) * 0.24 : 0;
    const P = outline(w, d, rf);
    walls(K.wall, F, P, H, col, info);
    const trimCol = b.style === 0 ? col.clone().multiplyScalar(1.12) : b.style === 2 ? C('#f7f2e8') : white;
    // plinth
    slab(K.trim, F, P, 0, 0.45, 0.12, stoneDark);

    if (b.style === 0) {
      // cornice at every floor, heavy top cornice and a balustrade
      for (let k = 1; k <= floors; k++) slab(K.trim, F, P, S.gf + k * S.fh - 0.06 - (k === floors ? 0 : 0), S.gf + k * S.fh + (k === floors ? 0.5 : 0.2), k === floors ? 0.45 : 0.16, trimCol);
      slab(K.trim, F, P, S.gf - 0.25, S.gf + 0.12, 0.2, trimCol);
      if (!b.roof) {
        const pw = 0.25, py = H + 0.5, ph = 1.0;
        box(K.trim, F, 0, py + ph / 2, d / 2 - pw / 2 + 0.3, w + 0.6, ph, pw, trimCol);
        box(K.trim, F, 0, py + ph / 2, -d / 2 + pw / 2 - 0.3, w + 0.6, ph, pw, trimCol);
        box(K.trim, F, w / 2 - pw / 2 + 0.3, py + ph / 2, 0, pw, ph, d + 0.6, trimCol);
        box(K.trim, F, -w / 2 + pw / 2 - 0.3, py + ph / 2, 0, pw, ph, d + 0.6, trimCol);
      }
      // wrought-iron balconies on the first floors
      const nb = Math.floor(w / S.bay), off = (w - nb * S.bay) / 2;
      for (let k = 0; k < Math.min(floors, 3); k++) for (let i = 0; i < nb; i++) {
        if (R() > 0.32) continue;
        const cx = -w / 2 + off + (i + 0.5) * S.bay, y = S.gf + k * S.fh + 0.25;
        box(K.trim, F, cx, y, d / 2 + 0.45, S.bay * 0.72, 0.16, 0.9, trimCol, true);
        railQuad(K.rail, F, cx - S.bay * 0.36, cx + S.bay * 0.36, y + 0.08, y + 1.08, d / 2 + 0.88, railTile);
      }
      // the arcade over the footpath
      if (b.street) {
        const depth = 2.2;
        for (let i = 0; i < nb; i++) {
          const cx = -w / 2 + off + (i + 0.5) * S.bay;
          pushArch(K.trim, F, cx, d / 2 + depth - 0.55, col.clone().multiplyScalar(1.05), S.bay, S.gf);
        }
        if (off > 0.05) {
          box(K.trim, F, -w / 2 + off / 2, S.gf / 2, d / 2 + depth - 0.27, off, S.gf, 0.55, col);
          box(K.trim, F, w / 2 - off / 2, S.gf / 2, d / 2 + depth - 0.27, off, S.gf, 0.55, col);
        }
        box(K.trim, F, 0, S.gf + 0.15, d / 2 + depth / 2, w, 0.3, depth, trimCol, true);
        box(K.trim, F, 0, S.gf + 0.75, d / 2 + depth - 0.2, w, 0.9, 0.4, trimCol);
        // painted shop signs along the arcade parapet
        for (let i = 0; i < nb; i++) {
          if (R() < 0.15) continue;
          const cx = -w / 2 + off + (i + 0.5) * S.bay;
          signQuad(K.sign, F, cx, S.gf + 0.75, d / 2 + depth + 0.02, S.bay * 0.86, 0.68, Math.floor(R() * 64));
        }
      }
    } else if (b.style === 1) {
      const nb = Math.floor(w / S.bay), off = (w - nb * S.bay) / 2;
      // top: parapet and a stair room
      box(K.trim, F, 0, H + 0.45, d / 2 - 0.1, w, 0.9, 0.2, trimCol);
      box(K.trim, F, 0, H + 0.45, -d / 2 + 0.1, w, 0.9, 0.2, trimCol);
      box(K.trim, F, w / 2 - 0.1, H + 0.45, 0, 0.2, 0.9, d, trimCol);
      box(K.trim, F, -w / 2 + 0.1, H + 0.45, 0, 0.2, 0.9, d, trimCol);
      if (R() < 0.6) box(K.trim, F, range(-w / 4, w / 4), H + 1.3, -d / 4, 2.6, 2.6, 2.6, col);
      // galleries on the front, with railings and the day's washing
      const gal = R() < 0.75;
      for (let k = 0; k < floors; k++) {
        const y = S.gf + k * S.fh;
        if (gal) {
          box(K.trim, F, 0, y + 0.08, d / 2 + 0.7, w - 0.3, 0.18, 1.4, trimCol, true);
          railQuad(K.rail, F, -w / 2 + 0.2, w / 2 - 0.2, y + 0.17, y + 1.12, d / 2 + 1.38, railTile);
          // washing line
          let x = -w / 2 + 0.6;
          while (x < w / 2 - 0.6) {
            const cw = range(0.35, 0.8);
            if (R() < 0.55) box(K.trim, F, x + cw / 2, y + S.fh - 0.85, d / 2 + 1.25, cw, range(0.45, 0.9), 0.03, pick(cloth), true);
            x += cw + range(0.05, 0.5);
          }
          // gallery posts
          for (let i = 0; i <= nb; i++) box(K.trim, F, -w / 2 + off + i * S.bay, y + S.fh / 2, d / 2 + 1.33, 0.14, S.fh, 0.14, trimCol);
        }
        // window AC units and sunshades
        for (let i = 0; i < nb; i++) {
          const cx = -w / 2 + off + (i + 0.5) * S.bay;
          if (!gal) box(K.trim, F, cx, y + S.fh * 0.84, d / 2 + 0.3, S.bay * 0.7, 0.08, 0.6, tin, true);
          if (R() < 0.16) box(K.trim, F, cx + S.bay * 0.25, y + 0.55, d / 2 + (gal ? 1.1 : 0.25), 0.8, 0.52, 0.45, C('#e6e3db'), true);
        }
      }
      if (b.street) {
        for (let i = 0; i < nb; i++) {
          const cx = -w / 2 + off + (i + 0.5) * S.bay;
          // awning (cloth or tin), sloping out over the footpath
          if (R() < 0.7) {
            const ac = R() < 0.35 ? tin : pick(awn), y0 = S.gf - 0.35, y1 = S.gf - 1.0, z0 = d / 2 + 0.02, z1 = d / 2 + 1.5, hw = S.bay * 0.47;
            lquad(K.trim, F, [cx - hw, y1, z1], [cx + hw, y1, z1], [cx + hw, y0, z0], [cx - hw, y0, z0], [0, 0.9, 0.45], ac, null, true);
          }
          if (R() < 0.85) signQuad(K.sign, F, cx, S.gf - 0.05, d / 2 + 0.06, S.bay * 0.9, 0.62, Math.floor(R() * 64));
        }
      }
    } else if (b.style === 2) {
      // eyebrows on every floor, wrapping the curved corners
      for (let k = 0; k < floors; k++) {
        const y = S.gf + k * S.fh + S.fh * 0.8;
        slab(K.trim, F, P, y, y + 0.13, 0.65, trimCol);
      }
      slab(K.trim, F, P, S.gf - 0.2, S.gf + 0.05, 0.4, trimCol);
      slab(K.trim, F, P, H, H + 0.9, 0.12, trimCol);
      // stacked balconies with solid deco parapets in the middle
      const bw = Math.min(w * 0.36, 5.2);
      for (let k = 0; k < floors; k++) {
        const y = S.gf + k * S.fh;
        box(K.trim, F, 0, y + 0.08, d / 2 + 0.75, bw, 0.16, 1.5, trimCol, true);
        box(K.trim, F, 0, y + 0.6, d / 2 + 1.42, bw, 1.0, 0.16, k % 2 ? col : trimCol);
      }
      // window AC units bolted under the sills, the real Marine Drive tell
      {
        const nbD = Math.floor(w / S.bay), offD = (w - nbD * S.bay) / 2;
        for (let k = 0; k < floors; k++) for (let i = 0; i < nbD; i++) {
          const cx = -w / 2 + offD + (i + 0.5) * S.bay;
          if (Math.abs(cx) < bw / 2 + 0.4 || R() > 0.34) continue;
          const y = S.gf + k * S.fh + 0.75;
          box(K.trim, F, cx + range(-0.5, 0.5), y, d / 2 + 0.28, 0.85, 0.55, 0.5, C(R() < 0.7 ? '#dedbd2' : '#b9b6ae'), true);
        }
      }
      // the fin, rising past the roof
      const fin = R() < 0.7;
      if (fin) box(K.trim, F, bw / 2 + 0.6, (H + 4) / 2, d / 2 + 0.3, 0.45, H + 4, 1.3, trimCol);
      // stepped crown
      if (R() < 0.55) {
        const cw = w * range(0.3, 0.42), cd = d * 0.45;
        const Pc = outline(cw, cd, Math.min(cw, cd) * 0.3);
        const F2 = new Frame(b.x, b.y + H, b.z, b.yaw);
        slab(K.trim, F2, Pc, 0, range(2.6, 4.5), 0, col);
      }
      // garden wall facing the sea
      if (b.sea) {
        box(K.trim, F, 0, 0.6, d / 2 + 5.5, w + 2, 1.2, 0.3, trimCol);
        box(K.trim, F, -w / 2 - 1, 0.6, d / 2 + 2.6, 0.3, 1.2, 6, trimCol);
        box(K.trim, F, w / 2 + 1, 0.6, d / 2 + 2.6, 0.3, 1.2, 6, trimCol);
      }
    } else {
      slab(K.trim, F, P, H, H + 0.6, 0.1, C('#9aa3aa'));
    }

    // rooftop hoarding facing the street
    if (b.ad != null) {
      const aw = 9, ah = 4.5, ay = H + (b.style === 0 ? 1.8 : 1.2), z = d / 2 - 1.5;
      for (const sx of [-3.2, 3.2]) box(K.trim, F, sx, H + (ay - H + ah) / 2, z - 0.3, 0.2, ay - H + ah, 0.2, darkIron);
      box(K.trim, F, 0, ay + ah / 2, z - 0.12, aw + 0.3, ah + 0.3, 0.12, darkIron);
      const [u0, v0, u1, v1] = adUV(b.ad);
      lquad(K.ad, F, [-aw / 2, ay, z], [aw / 2, ay, z], [aw / 2, ay + ah, z], [-aw / 2, ay + ah, z], [0, 0, 1], null, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
    if (b.tank) {
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) tanks.push(F.p(range(-0.3, 0.3) * w, H + (b.style === 0 ? 0.5 : 0), range(-0.35, 0.1) * d));
    }
  }

  // materials
  const facade = facadeDetailMaterial();
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#2a312d', alphaMap: railingTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 });
  const sm = signAtlas();
  const signMat = glowMaterial('#ffffff', '#ffffff', 0.55, { map: sm, emissiveMap: sm, roughness: 0.7 });
  const am = adAtlas();
  const adMat = glowMaterial('#ffffff', '#ffffff', 0.75, { map: am, emissiveMap: am, roughness: 0.6 });
  const meshes = [];
  for (const K of chunks.values()) {
    const add = (batch, mat, cast) => {
      if (batch.empty) return;
      const m = new THREE.Mesh(batch.geometry(), mat);
      m.castShadow = cast; m.receiveShadow = true;
      scene.add(m); meshes.push(m);
    };
    add(K.wall, facade, true);
    add(K.trim, trimMat, true);
    add(K.rail, railMat, false);
    add(K.sign, signMat, false);
    add(K.ad, adMat, false);
  }
  return { meshes, tanks };
}

function railQuad(B, F, x0, x1, y0, y1, z, tile) {
  const len = x1 - x0;
  const N = F.n(0, 0, 1);
  const a = B.v(F.p(x0, y0, z), N, RAILC, [0, 0]), b = B.v(F.p(x1, y0, z), N, RAILC, [len / tile, 0]);
  const c = B.v(F.p(x1, y1, z), N, RAILC, [len / tile, 1]), d = B.v(F.p(x0, y1, z), N, RAILC, [0, 1]);
  B.quad(a, b, c, d);
}
const RAILC = new THREE.Color('#ffffff');
function signQuad(B, F, cx, cy, z, w, h, idx) {
  const [u0, v0, u1, v1] = signUV(idx);
  const N = F.n(0, 0, 1);
  const a = B.v(F.p(cx - w / 2, cy - h / 2, z), N, null, [u0, v0]), b = B.v(F.p(cx + w / 2, cy - h / 2, z), N, null, [u1, v0]);
  const c = B.v(F.p(cx + w / 2, cy + h / 2, z), N, null, [u1, v1]), d = B.v(F.p(cx - w / 2, cy + h / 2, z), N, null, [u0, v1]);
  B.quad(a, b, c, d);
}
