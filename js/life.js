// Life on the street: people who walk (vertex-animated), parked cars and scooters,
// and the Queen's Necklace reflected on the water at night.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './materials.js';
import { addFogUniforms, FOGU } from './atmosphere.js';
import { noiseTexture } from './textures.js';
import { taxiGeometry, carGeometry, bikeGeometry } from './vehicles.js';
import { BAY, arcPoint } from './route.js';

const V3 = THREE.Vector3;
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// ------------------------------------------------------------------ a person (faces +z, 1.7 tall)
// parts: 0 torso, 1/2 legs, 3/4 arms (shirt), 5 head, 6 hair, 7/8 hands
function personGeometry() {
  const parts = [];
  const add = (g, part) => {
    g = g.index ? g.toNonIndexed() : g;
    if (g.attributes.uv) g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    parts.push(g);
  };
  add(new THREE.CapsuleGeometry(0.19, 0.42, 1, 6).scale(1, 1, 0.7).translate(0, 1.2, 0), 0);
  add(new THREE.CylinderGeometry(0.2, 0.17, 0.16, 6, 1, true).translate(0, 0.95, 0), 1.5); // hips (pants, static)
  for (const [x, p] of [[-0.09, 1], [0.09, 2]]) {
    add(new THREE.CapsuleGeometry(0.075, 0.7, 1, 5).translate(x, 0.5, 0), p);
    add(new THREE.BoxGeometry(0.11, 0.07, 0.24).translate(x, 0.05, 0.05), p);
  }
  for (const [x, p, h] of [[-0.25, 3, 7], [0.25, 4, 8]]) {
    add(new THREE.CapsuleGeometry(0.058, 0.3, 1, 4).translate(x, 1.27, 0), p);
    add(new THREE.CapsuleGeometry(0.048, 0.26, 1, 4).translate(x, 0.98, 0.02), h);
  }
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 5, 1, true).translate(0, 1.5, 0), 5);
  add(new THREE.SphereGeometry(0.115, 7, 5).scale(1, 1.12, 1.05).translate(0, 1.63, 0.01), 5);
  add(new THREE.SphereGeometry(0.12, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 1.05, 1.05).translate(0, 1.645, -0.01), 6);
  return mergeGeometries(parts);
}

function personMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    addFogUniforms(sh);
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        attribute float aPart; attribute vec3 aShirt; attribute vec3 aPants; attribute vec3 aSkin; attribute vec4 aAnim;
        varying vec3 vPCol;
        float pAng; vec3 pPiv;
        vec3 rotX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        {
          float sw = sin(uTime * aAnim.y + aAnim.z) * aAnim.x;
          pAng = 0.0; pPiv = vec3(0.0);
          if (aPart > 0.5 && aPart < 1.4) { pAng = sw * 0.5 - aAnim.w * 1.5; pPiv = vec3(0.0, 0.9, 0.0); }
          else if (aPart > 1.6 && aPart < 2.5) { pAng = -sw * 0.5 - aAnim.w * 1.5; pPiv = vec3(0.0, 0.9, 0.0); }
          else if ((aPart > 2.5 && aPart < 3.5) || (aPart > 6.5 && aPart < 7.5)) { pAng = -sw * 0.4 - aAnim.w * 0.5; pPiv = vec3(0.0, 1.42, 0.0); }
          else if ((aPart > 3.5 && aPart < 4.5) || aPart > 7.5) { pAng = sw * 0.4 - aAnim.w * 0.5; pPiv = vec3(0.0, 1.42, 0.0); }
          objectNormal = rotX(objectNormal, pAng);
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = rotX(transformed - pPiv, pAng) + pPiv;
        transformed.y += abs(sin(uTime * aAnim.y + aAnim.z)) * 0.035 * aAnim.x;
        vPCol = aPart < 0.5 || (aPart > 2.5 && aPart < 4.5) ? aShirt : (aPart < 2.6 ? aPants : (aPart < 5.5 || aPart > 6.5 ? aSkin : vec3(0.04, 0.035, 0.03)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPCol;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPCol;');
  };
  m.customProgramCacheKey = () => 'person-v1';
  return m;
}

const SHIRTS = ['#f3efe6', '#d9412b', '#2f6f9f', '#f0b429', '#7b4ea0', '#2f8f83', '#e46f2e', '#ececec', '#c43b6c', '#455a64', '#9bc1d9', '#f5d6c6', '#3a5a40', '#e9d8a6'];
const PANTS = ['#2b3a55', '#1f1f22', '#5a4a3a', '#c9bfa8', '#36454f', '#e8e2d4', '#8a2b2b'];
const SKINS = ['#6b4a35', '#8a5f44', '#5a3d2c', '#a0714f', '#7a533b', '#94664a'];

// list items: { x, y, z, yaw, sit, walk, shirt? }
export function makeCrowd(scene, list, seed = 3, shadows = false) {
  const R = rng(seed);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const geo = personGeometry();
  const mesh = new THREE.InstancedMesh(geo, personMaterial(), list.length);
  const n = list.length;
  const shirt = new Float32Array(n * 3), pants = new Float32Array(n * 3), skin = new Float32Array(n * 3), anim = new Float32Array(n * 4);
  const c = new THREE.Color();
  const lin = (hex, arr, i) => { c.set(hex); arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), pv = new V3(), sc = new V3();
  list.forEach((p, i) => {
    lin(p.shirt || pick(SHIRTS), shirt, i);
    lin(R() < 0.12 ? pick(SHIRTS) : pick(PANTS), pants, i);
    lin(pick(SKINS), skin, i);
    anim[i * 4] = p.walk ? 1 : (p.sit ? 0.0 : 0.06);
    anim[i * 4 + 1] = p.walk ? 6.2 + R() * 1.6 : 1.4;
    anim[i * 4 + 2] = R() * 6.28;
    anim[i * 4 + 3] = p.sit ? 1 : 0;
    const s = 0.9 + R() * 0.16;
    q.setFromAxisAngle(up, p.yaw);
    m4.compose(pv.set(p.x, p.y, p.z), q, sc.set(s, s, s));
    mesh.setMatrixAt(i, m4);
  });
  geo.setAttribute('aShirt', new THREE.InstancedBufferAttribute(shirt, 3));
  geo.setAttribute('aPants', new THREE.InstancedBufferAttribute(pants, 3));
  geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
  geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(anim, 4));
  mesh.castShadow = shadows;
  scene.add(mesh);
  return mesh;
}

// ------------------------------------------------------------------ walkers on the footpaths and the promenade
export function buildWalkers(scene, route, world) {
  const R = rng(77);
  const S = { p: new V3(), t: new V3(), left: new V3() };
  const W = [];
  const a = world.sJettyEnd + 25, b = route.sRoadEnd - 5;
  for (let i = 0; i < 170; i++) {
    const s = a + R() * (b - a);
    const side = R() < 0.5 ? -1 : 1;
    W.push({ kind: 0, s, lat: side * (7.75 + R() * 0.35), dir: R() < 0.5 ? 1 : -1, v: 1.0 + R() * 0.5, a, b });
  }
  // Marine Drive promenade (by angle along the arc)
  for (let i = 0; i < 150; i++) {
    W.push({ kind: 1, th: 68 - R() * 150, r: BAY.R + 2.2 + R() * 5.2, dir: R() < 0.5 ? 1 : -1, v: 0.9 + R() * 0.6 });
  }
  const list = W.map(() => ({ x: 0, y: 0.2, z: 0, yaw: 0, walk: true }));
  const mesh = makeCrowd(scene, list, 91, true);
  mesh.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), pv = new V3(), sc = new V3();
  const scales = W.map(() => 0.9 + R() * 0.16);
  const D2R = Math.PI / 180;
  return {
    update(dt) {
      for (let i = 0; i < W.length; i++) {
        const w = W[i];
        let x, z, yaw;
        if (w.kind === 0) {
          w.s += w.v * w.dir * dt;
          if (w.s > w.b) w.s = w.a; if (w.s < w.a) w.s = w.b;
          route.sample(w.s, S);
          x = S.p.x - S.left.x * w.lat; z = S.p.z - S.left.z * w.lat;
          yaw = Math.atan2(S.t.x * w.dir, S.t.z * w.dir);
        } else {
          w.th -= (w.v * w.dir * dt) / (w.r * D2R);
          if (w.th < -82) w.th = 68; if (w.th > 68) w.th = -82;
          const p = arcPoint(w.th, w.r);
          x = p.x; z = p.z;
          const t = w.th * D2R;
          yaw = Math.atan2(Math.sin(t) * w.dir, Math.cos(t) * w.dir);
        }
        q.setFromAxisAngle(up, yaw);
        const s = scales[i];
        m4.compose(pv.set(x, 0.2, z), q, sc.set(s, s, s));
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ parked cars, taxis and scooters along the kerbs
export function buildParked(scene, route, world) {
  const R = rng(55);
  const S = { p: new V3(), t: new V3(), left: new V3() };
  const taxis = [], cars = [], bikes = [];
  const busy = [route.sKala, route.sRaja, route.sFlora];
  for (const side of [-1, 1]) {
    let s = world.sJettyEnd + 70;
    while (s < route.sRoadEnd - 20) {
      if (busy.some((b) => Math.abs(s - b) < 34) || R() < 0.35) { s += 8 + R() * 14; continue; }
      route.sample(s, S);
      const r = R();
      if (r < 0.2) {
        // a row of two-wheelers, angled to the kerb
        const n = 3 + Math.floor(R() * 5);
        for (let k = 0; k < n; k++) {
          route.sample(s + k * 0.9, S);
          const lat = side * 6.1;
          bikes.push([S.p.x - S.left.x * lat, S.p.z - S.left.z * lat, Math.atan2(S.t.x, S.t.z) + side * 0.9 + (R() - 0.5) * 0.3]);
        }
        s += n * 0.9 + 2;
      } else {
        const lat = side * 5.85;
        const rec = [S.p.x - S.left.x * lat, S.p.z - S.left.z * lat, Math.atan2(S.t.x, S.t.z) + (R() < 0.5 ? Math.PI : 0)];
        (r < 0.6 ? taxis : cars).push(rec);
        s += 5.2 + R() * 1.6;
      }
    }
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), pv = new V3(), one = new V3(1, 1, 1), c = new THREE.Color();
  const paints = ['#f2f2ee', '#b9bcc0', '#8a1c1c', '#26467a', '#e8e4da', '#3c3f44', '#7d8b6a', '#c9b48a'];
  const bikeCols = ['#1d1d1d', '#8a1c1c', '#26467a', '#e8e4da', '#2f8f83', '#b9bcc0', '#d9412b'];
  for (const [list, geo, cols] of [[taxis, taxiGeometry(), ['#ffffff']], [cars, carGeometry(), paints], [bikes, bikeGeometry(), bikeCols]]) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, yaw], i) => {
      q.setFromAxisAngle(up, yaw); m4.compose(pv.set(x, 0.03, z), q, one); im.setMatrixAt(i, m4);
      im.setColorAt(i, c.set(cols[Math.floor(R() * cols.length)]));
    });
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
  }
}

// ------------------------------------------------------------------ the necklace reflected in the Back Bay
export function buildReflections(scene, lamps, { water = true, color = '#ffb85c', gain = 1.6 } = {}) {
  const n = lamps.length;
  const base = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const arr = new Float32Array(n * 4);
  lamps.forEach(([x, z, h], i) => { arr[i * 4] = x; arr[i * 4 + 1] = z; arr[i * 4 + 2] = h; arr[i * 4 + 3] = Math.random() * 10; });
  geo.setAttribute('aLamp', new THREE.InstancedBufferAttribute(arr, 4));
  geo.instanceCount = n;
  const u = {
    uNight: U.uNight, uTime: U.uTime, uNoise: { value: noiseTexture() }, uBay: { value: new THREE.Vector3(BAY.cx, BAY.cz, BAY.R) },
    uCol: { value: new THREE.Color(color) }, fogColor: { value: new THREE.Color() }, fogNear: { value: 100 }, fogFar: { value: 900 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    defines: { LIFT: water ? '1.3' : '0.0', PLANE_Y: water ? '-1.24' : '0.055', WATER: water ? 1 : 0, GAIN: gain.toFixed(2) },
    vertexShader: /* glsl */`
      attribute vec4 aLamp; varying vec2 vUv; varying vec2 vW; varying float vD; varying float vSeed;
      void main(){
        vec2 L = aLamp.xy; float h = aLamp.z + LIFT;
        vec2 toC = cameraPosition.xz - L; float D = length(toC); vec2 dir = toC / max(D, 0.001);
        float hc = max(cameraPosition.y + LIFT, 0.6);
        float rp = D * h / (h + hc);
        #if WATER == 1
        float len = clamp(rp * 1.3 + 4.0, 5.0, 160.0); float wid = 0.9 + D * 0.006;
        #else
        // satin asphalt: short, narrow smears under each lamp, not a sheet
        float len = clamp(rp * 0.55 + 2.0, 2.5, 26.0); float wid = 0.45 + D * 0.003;
        #endif
        float along = rp - len * 0.45 + position.y * len;
        vec2 side = vec2(-dir.y, dir.x);
        vec2 w = L + dir * along + side * position.x * wid;
        vW = w; vUv = vec2(position.x + 0.5, position.y); vD = D; vSeed = aLamp.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w.x, PLANE_Y, w.y, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uNight, uTime, fogNear, fogFar; uniform sampler2D uNoise; uniform vec3 uBay, uCol, fogColor;
      varying vec2 vUv; varying vec2 vW; varying float vD; varying float vSeed;
      void main(){
        #if WATER == 1
        if (length(vW - uBay.xy) > uBay.z - 5.5) discard;
        #else
        if (length(vW - uBay.xy) < uBay.z + 0.5) discard;
        #endif
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float core = pow(across, 3.0);
        float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float n = texture2D(uNoise, vec2(vW.x * 0.08 + vSeed, vW.y * 0.35 + uTime * 0.25)).r;
        float n2 = texture2D(uNoise, vec2(vW.y * 0.06 - uTime * 0.05, vW.x * 0.3 + vSeed)).g;
        float broken = smoothstep(0.35, 0.75, n * 0.7 + n2 * 0.5);
        float a = core * along * broken * smoothstep(0.25, 0.75, uNight);
        a *= 1.0 - smoothstep(fogNear, fogFar * 1.1, vD);
        #if WATER == 0
        a *= 1.0 - smoothstep(25.0, 110.0, vD);
        #endif
        gl_FragColor = vec4(uCol * a * GAIN, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return { mesh, u };
}
