import * as THREE from 'three';
import { addFogUniforms } from './atmosphere.js';

// Shared, animated uniforms (night 0..1, time)
export const U = {
  uNight: { value: 0 },
  uTime: { value: 0 },
};

// Facade material: procedural windows that light up at night, ground-floor shops.
// Works for InstancedMesh (unit box, base at y=0) and for plain meshes built at real size.
export function facadeMaterial(opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    roughness: 0.88,
    metalness: 0,
  });
  const cellW = (opts.cellW ?? 2.6).toFixed(2);
  const cellH = (opts.cellH ?? 3.3).toFixed(2);
  const lit = (opts.lit ?? 0.34).toFixed(2);
  mat.onBeforeCompile = (sh) => {
    addFogUniforms(sh);
    sh.uniforms.uNight = U.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec2 vFac; varying vec3 vFacN; varying float vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 sc = vec3(1.0);
        float seed = 0.0;
        #ifdef USE_INSTANCING
          sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          seed = floor(instanceMatrix[3].x * 0.37) * 0.137 + floor(instanceMatrix[3].z * 0.53) * 0.291;
        #endif
        vFacN = normal;
        float baseY = 0.0;
        #ifdef USE_INSTANCING
          baseY = instanceMatrix[3].y;
        #endif
        vFac = abs(normal.z) > 0.5 ? vec2(position.x * sc.x, position.y * sc.y + baseY) : vec2(position.z * sc.z, position.y * sc.y + baseY);
        vSeed = seed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; varying vec2 vFac; varying vec3 vFacN; varying float vSeed;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (abs(vFacN.y) < 0.5) {
          vec2 cell = vec2(vFac.x / ${cellW}, vFac.y / ${cellH});
          vec2 f = fract(cell);
          float win = step(0.24, f.x) * step(f.x, 0.76) * step(0.26, f.y) * step(f.y, 0.80);
          float ground = step(vFac.y, ${cellH});
          win *= 1.0 - ground;
          float rnd = h21(floor(cell) + vec2(vSeed * 3.1, vSeed * 7.7) + vFacN.xz * 13.0);
          diffuseColor.rgb *= mix(1.0, 0.42, win);
          float lit = step(1.0 - ${lit}, rnd) * win;
          vec3 warm = mix(vec3(1.0, 0.70, 0.36), vec3(0.80, 0.88, 1.0), step(0.93, rnd));
          totalEmissiveRadiance += lit * uNight * warm * 0.95;
          float sx = fract(vFac.x / 5.0);
          float shop = ground * step(0.45, vFac.y) * step(vFac.y, 2.6) * step(0.12, sx) * step(sx, 0.88);
          diffuseColor.rgb *= mix(1.0, 0.5, shop);
          totalEmissiveRadiance += shop * uNight * vec3(1.0, 0.72, 0.40) * 0.9;
          // cornice line every floor
          float corn = smoothstep(0.0, 0.06, f.y) * (1.0 - ground);
          diffuseColor.rgb *= mix(0.86, 1.0, corn);
        } else {
          diffuseColor.rgb *= 0.78;
        }`);
  };
  mat.customProgramCacheKey = () => `facade-${cellW}-${cellH}-${lit}`;
  return mat;
}

// materials whose emissive ramps with the night (floodlit monuments, lamps)
export const nightGlow = [];
export function glowMaterial(color, emissive, strength = 1, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.8, ...extra });
  m.userData.glow = strength;
  nightGlow.push(m);
  return m;
}

export function updateNightMaterials(night) {
  for (const m of nightGlow) m.emissiveIntensity = m.userData.glow * night;
}

// soft round sprite texture
let _dot;
export function dotTexture() {
  if (_dot) return _dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,240,210,0.9)');
  gr.addColorStop(0.45, 'rgba(255,200,140,0.25)');
  gr.addColorStop(1, 'rgba(255,180,120,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  _dot = new THREE.CanvasTexture(c);
  _dot.colorSpace = THREE.SRGBColorSpace;
  return _dot;
}

let _cloud;
export function cloudTexture() {
  if (_cloud) return _cloud;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = 128 + (r() - 0.5) * 120, y = 140 + (r() - 0.5) * 50 - Math.abs(x - 128) * 0.15;
    const rad = 30 + r() * 46;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  _cloud = new THREE.CanvasTexture(c);
  _cloud.colorSpace = THREE.SRGBColorSpace;
  return _cloud;
}

// vertex-coloured helpers for baking small props into one geometry
export function tint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geo.index) return geo.toNonIndexed();
  return geo;
}
