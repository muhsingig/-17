// Builds South Bombay: sky, sea, land, roads, city blocks, landmarks, Marine Drive, life.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BAY, ROAD_R, HILL, arcPoint, bayDist, hillHeight, landPolygon, pointInPoly } from './route.js';
import { U, facadeMaterial, glowMaterial, dotTexture, cloudTexture, tint } from './materials.js';
import { makeSky, addFogUniforms, FOGU, NOISE_GLSL } from './atmosphere.js';
import { noiseTexture, streakTexture } from './textures.js';
import { buildDetailed, STYLE, STYLE_PAL } from './buildings.js';
import { makeCrowd } from './life.js';
import { buildLeafyTrees } from './trees.js';

const V3 = THREE.Vector3;
const D2R = Math.PI / 180;

export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(1931);
const pick = (a) => a[Math.floor(R() * a.length)];
const range = (a, b) => a + R() * (b - a);

const PAL = {
  colonial: ['#dcc6a0', '#cfb18a', '#c2aa8d', '#e8d8ba', '#cbbba4', '#bda38a', '#dacdb6', '#e3c7a2'],
  colaba: ['#ead9b9', '#d8b998', '#f0e5d0', '#cbab8c', '#e4c4a4', '#c3cdbb', '#e9cfb8', '#d9c2a8'],
  deco: ['#f1e4c8', '#efcbb8', '#cde0cf', '#f2da9f', '#c6d9e2', '#ead2da', '#f5e9d5', '#e8d6b0'],
  modern: ['#d2d5d7', '#bcc3c8', '#dbd5ca', '#adb6bd', '#e4dfd6', '#c7c0b4', '#9aa6ad'],
};

export function buildWorld(scene, route) {
  const world = { updaters: [], pickables: [], glowPoints: [], landmarks: {} };
  const poly = landPolygon();
  const onLand = (x, z) => pointInPoly(x, z, poly);
  world.onLand = onLand;

  // ---------------------------------------------------------------- sky
  const skyObj = makeSky();
  const skyU = skyObj.u;
  skyU.uNight = U.uNight; skyU.uTime = U.uTime;
  const sky = skyObj.mesh;
  scene.add(sky);
  world.sky = sky; world.skyU = skyU; world.skyMat = skyObj.mat;

  // ---------------------------------------------------------------- sea
  const seaU = {
    uDeep: { value: new THREE.Color('#2f5f78') }, uHorizon: skyU.uHorizon, uZenith: skyU.uZenith, uCloudCol: skyU.uCloudCol,
    uSunDir: skyU.uSunDir, uSunCol: skyU.uSunCol, uTime: U.uTime, uNight: U.uNight, uNoise: { value: noiseTexture() },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 100 }, fogFar: { value: 900 },
    uFogSunDir: FOGU.uFogSunDir, uFogSunCol: FOGU.uFogSunCol, uBay: { value: new THREE.Vector3(BAY.cx, BAY.cz, BAY.R) },
  };
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(8000, 8000, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: seaU,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uDeep, uHorizon, uZenith, uCloudCol, uSunDir, uSunCol, fogColor, uFogSunDir, uFogSunCol, uBay;
        uniform float uTime, uNight, fogNear, fogFar; uniform sampler2D uNoise;
        varying vec3 vW;
        vec2 wave(vec2 p, vec2 dir, float k, float sp, float a){ float ph = dot(p, dir) * k + uTime * sp; return dir * (a * k * cos(ph)); }
        void main(){
          vec2 p = vW.xz; float t = uTime;
          float dist = length(cameraPosition - vW);
          float amp = 1.0 - 0.8 * smoothstep(90.0, 900.0, dist);
          vec2 g = vec2(0.0);
          g += wave(p, normalize(vec2(0.8, 0.6)), 0.16, 1.1, 0.55);
          g += wave(p, normalize(vec2(-0.3, 1.0)), 0.27, 1.5, 0.28);
          g += wave(p, normalize(vec2(1.0, -0.2)), 0.51, 2.1, 0.12);
          g += wave(p, normalize(vec2(-0.7, -0.7)), 0.93, 2.9, 0.05);
          // small ripples from the noise texture, scrolling two ways
          vec2 r1 = texture2D(uNoise, p * 0.045 + vec2(t * 0.012, t * 0.007)).rg - 0.5;
          vec2 r2 = texture2D(uNoise, p * 0.11 - vec2(t * 0.02, -t * 0.013)).rg - 0.5;
          g += (r1 * 0.35 + r2 * 0.2) * (1.0 - smoothstep(60.0, 400.0, dist));
          vec3 n = normalize(vec3(-g.x * amp, 1.0, -g.y * amp));
          vec3 V = normalize(cameraPosition - vW);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
          vec3 Rf = reflect(-V, n);
          Rf.y = abs(Rf.y);
          vec3 refl = mix(uHorizon, uZenith, pow(clamp(Rf.y, 0.0, 1.0), 0.5));
          float sd = max(dot(Rf, normalize(uSunDir)), 0.0);
          refl += uSunCol * pow(sd, 8.0) * 0.35;
          // murky shallows near the sea wall, deeper offshore
          float bd = abs(length(p - uBay.xy) - uBay.z);
          float shore = 1.0 - smoothstep(0.0, 70.0, bd);
          vec3 body = mix(uDeep, uDeep * vec3(1.05, 1.12, 0.85) + vec3(0.02, 0.03, 0.0), shore * 0.7);
          body *= 0.85 + 0.3 * texture2D(uNoise, p * 0.006).g;
          vec3 col = mix(body, refl, clamp(fres * 1.15 + 0.08, 0.0, 1.0));
          // sun glitter
          float sp = pow(sd, 260.0) * 14.0 + pow(sd, 40.0) * 0.6;
          col += uSunCol * sp * (1.0 - uNight * 0.8);
          // foam where the swell breaks on the tetrapods and the jetty
          float jet = (1.0 - smoothstep(7.0, 10.0, abs(p.x))) * step(p.y, 104.0) * step(12.0, p.y);
          float fz = max((1.0 - smoothstep(0.0, 9.0, bd)) * step(length(p - uBay.xy), uBay.z), jet);
          float fn = texture2D(uNoise, p * 0.25 + vec2(t * 0.05, 0.0)).r * texture2D(uNoise, p * 0.09 - vec2(0.0, t * 0.03)).g;
          float surge = 0.6 + 0.4 * sin(t * 0.9 + p.x * 0.05 + p.y * 0.03);
          col = mix(col, mix(vec3(0.92, 0.9, 0.86), uHorizon, 0.25) * (1.0 - uNight * 0.75), smoothstep(0.18, 0.42, fn * fz * surge * 1.6) * 0.85);
          // fog with the same sun in-scatter as the land
          vec3 fv = vW - cameraPosition;
          float ff = smoothstep(fogNear, fogFar, dist);
          float haze = (1.0 - exp(-dist * 0.0032)) * 0.55;
          ff = clamp(ff + haze * (1.0 - ff), 0.0, 1.0);
          vec3 fc = fogColor + uFogSunCol * pow(max(dot(fv / max(dist, 1e-3), uFogSunDir), 0.0), 7.0) * 0.6;
          col = mix(col, fc, ff);
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  sea.position.y = -1.3;
  scene.add(sea);
  world.seaU = seaU;

  // ---------------------------------------------------------------- land
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const landGeo = new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false, curveSegments: 1 });
  landGeo.rotateX(-Math.PI / 2);
  landGeo.translate(0, -4, 0);
  const land = new THREE.Mesh(landGeo, new THREE.MeshStandardMaterial({ color: '#a99b84', roughness: 1 }));
  land.receiveShadow = true;
  scene.add(land);

  // Malabar Hill
  {
    const rings = 22, segs = 72;
    const pos = [], col = [], idx = [];
    const cLow = new THREE.Color('#7d8a5e'), cHigh = new THREE.Color('#4f6b45'), c = new THREE.Color();
    for (let i = 0; i <= rings; i++) {
      const r = (i / rings) * (HILL.r + 2);
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const x = HILL.x + Math.cos(a) * r, z = HILL.z + Math.sin(a) * r;
        const h = hillHeight(x, z);
        pos.push(x, h - (i === rings ? 0.3 : 0), z);
        c.copy(cLow).lerp(cHigh, Math.min(1, h / 30));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = i * segs + j, b = i * segs + ((j + 1) % segs), c2 = (i + 1) * segs + j, d = (i + 1) * segs + ((j + 1) % segs);
      idx.push(a, c2, b, b, c2, d);
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    hg.setIndex(idx);
    hg.computeVertexNormals();
    if (hg.attributes.normal.getY(rings * segs / 2) < 0) { hg.index.array.reverse(); hg.computeVertexNormals(); }
    const hill = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    hill.receiveShadow = true;
    scene.add(hill);
  }

  // ---------------------------------------------------------------- road ribbons
  const S = { p: new V3(), t: new V3(), left: new V3() };
  const MED = 1.7; // Marine Drive median, lateral offset (traffic keeps to +3.4/+7, the rider to <= +0.8)
  function ribbon(s0, s1, step, o0, o1, y, color, colorFn) {
    const pos = [], col = [], idx = [];
    const c = new THREE.Color(color);
    let k = 0;
    for (let s = s0; s <= s1 + 0.001; s += step) {
      route.sample(s, S);
      const rx = -S.left.x, rz = -S.left.z;
      if (colorFn) colorFn(s, c);
      pos.push(S.p.x + rx * o0, y, S.p.z + rz * o0, S.p.x + rx * o1, y, S.p.z + rz * o1);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (k > 0) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      k++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    return g;
  }
  function arcRibbon(r0, r1, th0, th1, y, color) {
    const pos = [], col = [], idx = [];
    const c = new THREE.Color(color);
    const steps = Math.ceil(Math.abs(th1 - th0) / 0.75);
    for (let i = 0; i <= steps; i++) {
      const th = th0 + ((th1 - th0) * i) / steps;
      const a = arcPoint(th, r0), b = arcPoint(th, r1);
      pos.push(a.x, y, a.z, b.x, y, b.z);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    return g;
  }

  const sJettyEnd = route.nearest(0, 12);
  world.sJettyEnd = sJettyEnd;
  const asphaltParts = [], paveParts = [], slabParts = [], plainParts = [];
  asphaltParts.push(ribbon(sJettyEnd, route.sRoadEnd + 6, 2, -7, 7, 0.03, '#3b3c3e'));
  asphaltParts.push(ribbon(route.sLand - 40, route.L, 2, -9, 9, 0.03, '#393a3c'));
  slabParts.push(ribbon(0, sJettyEnd, 2, -7, 7, 0.03, '#a39d92'));
  // footpaths (kerbs are added separately)
  paveParts.push(ribbon(sJettyEnd, route.sRoadEnd, 2, -10.5, -7, 0.2, '#8f8d88'));
  paveParts.push(ribbon(sJettyEnd, route.sRoadEnd, 2, 7, 10.5, 0.2, '#8f8d88'));
  paveParts.push(ribbon(route.sLand - 40, route.L - 4, 2, -12.5, -9, 0.2, '#8f8d88'));
  // lane markings: broken centre line, solid edge lines
  {
    const dashes = [];
    const dash = (s0, s1, o) => { for (let s = s0; s < s1; s += 7) dashes.push(ribbon(s, s + 3.4, 1.7, o - 0.12, o + 0.12, 0.05, '#e3dccb')); };
    dash(sJettyEnd + 4, route.sRoadEnd, 0);
    dash(route.sLand - 36, route.L - 8, -4.5); dash(route.sLand - 36, route.L - 8, 4.5);
    dashes.push(ribbon(sJettyEnd + 4, route.sRoadEnd, 2, -6.6, -6.45, 0.05, '#d8d0bd'));
    dashes.push(ribbon(sJettyEnd + 4, route.sRoadEnd, 2, 6.45, 6.6, 0.05, '#d8d0bd'));
    // zebra crossings at the landmarks
    for (const sz of [route.sKala - 14, route.sRaja - 30, route.sFlora - 16, sJettyEnd + 40]) {
      for (let k = -6; k <= 6; k += 1.1) dashes.push(ribbon(sz, sz + 4, 2, k, k + 0.55, 0.05, '#ece6d6'));
    }
    plainParts.push(mergeGeometries(dashes.map((g) => g.toNonIndexed())));
  }
  // Marine Drive promenade, sea wall and Chowpatty sand
  slabParts.push(arcRibbon(BAY.R + 0.2, ROAD_R - 9, 70, -84, 0.2, '#8d8e8b'));
  plainParts.push(arcRibbon(BAY.R - 26, BAY.R + 1.5, 98, 66, 0.12, '#e3cfa6'));
  {
    // plazas: Gateway (Apollo Bunder), Kala Ghoda, Flora Fountain, Oval Maidan
    const plaza = (arr, geo, y, color) => { const g = tint(geo, color); g.translate(0, y, 0); arr.push(g); };
    plaza(slabParts, new THREE.PlaneGeometry(112, 70).rotateX(-Math.PI / 2).translate(-7, 0, -22), 0.015, '#a8a196');
    plaza(slabParts, new THREE.CircleGeometry(15, 40).rotateX(-Math.PI / 2).translate(-36, 0, -228), 0.02, '#a49e93');
    plaza(slabParts, new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2).translate(-100, 0, -505), 0.02, '#a49e93');
    plaza(plainParts, new THREE.PlaneGeometry(103, 152, 1, 1).rotateX(-Math.PI / 2).translate(-183, 0, -394), 0.02, '#6f8f4c');
    for (let i = 0; i < 9; i++) {
      const px = -215 + (i % 3) * 32, pz = -440 + Math.floor(i / 3) * 46;
      plaza(plainParts, new THREE.PlaneGeometry(3, 20).rotateX(-Math.PI / 2).rotateY(range(-0.3, 0.3)).translate(px, 0, pz), 0.03, '#c9b98a');
    }
  }
  const mergeAll = (arr) => mergeGeometries(arr.map((g) => (g.index ? g.toNonIndexed() : g)).map(stripUV));
  for (const [arr, kind] of [[asphaltParts, 0], [paveParts, 1], [slabParts, 2], [plainParts, 3]]) {
    const m = new THREE.Mesh(mergeAll(arr), groundMaterial(kind));
    m.receiveShadow = true;
    scene.add(m);
  }

  // black-and-yellow kerbs
  {
    const list = [];
    const kerb = (s0, s1, o) => {
      let k = 0;
      for (let s = s0; s < s1; s += 1.2, k++) {
        route.sample(s, S);
        const x = S.p.x - S.left.x * o, z = S.p.z - S.left.z * o;
        if (inZone(x, z, -4)) continue;
        list.push([x, z, Math.atan2(S.t.x, S.t.z), k & 1]);
      }
    };
    world._kerb = () => {
      kerb(sJettyEnd + 2, route.sRoadEnd - 2, 7); kerb(sJettyEnd + 2, route.sRoadEnd - 2, -7);
      kerb(route.sLand - 38, route.L - 4, -9); kerb(route.sLand - 38, route.L - 4, 9);
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.24, 1.16).translate(0, 0.12, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), list.length);
      const yel = new THREE.Color('#e9b520'), blk = new THREE.Color('#1d1d1f');
      list.forEach(([x, z, yaw, k], i) => { q.setFromEuler(e.set(0, yaw, 0)); m4.compose(pv.set(x, 0, z), q, sc.set(1, 1, 1)); im.setMatrixAt(i, m4); im.setColorAt(i, k ? yel : blk); });
      im.receiveShadow = true;
      scene.add(im);
    };
  }

  // sea wall parapet along Marine Drive (people sit here)
  {
    const g = arcWall(BAY.R + 0.2, BAY.R + 1.1, 70, -84, 0.2, 1.0);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#bdb09b', roughness: 0.9 }));
    m.receiveShadow = true; m.castShadow = true;
    scene.add(m);
  }

  // jetty (Apollo Bunder pier) — a stone deck on pillars
  {
    const parts = [];
    parts.push(tint(new THREE.BoxGeometry(14, 3.2, 92).translate(0, -1.6, 58), '#b3a286'));
    for (let z = 20; z <= 100; z += 8) {
      parts.push(tint(new THREE.BoxGeometry(0.5, 0.9, 0.5).translate(-6.6, 0.45, z), '#3b3530'));
      parts.push(tint(new THREE.BoxGeometry(0.5, 0.9, 0.5).translate(6.6, 0.45, z), '#3b3530'));
    }
    parts.push(tint(new THREE.BoxGeometry(0.3, 0.5, 88).translate(-6.85, 0.25, 58), '#9d8d74'));
    parts.push(tint(new THREE.BoxGeometry(0.3, 0.5, 88).translate(6.85, 0.25, 58), '#9d8d74'));
    // steps down to the boats
    for (let k = 0; k < 4; k++) parts.push(tint(new THREE.BoxGeometry(4, 0.4, 1).translate(9, -0.2 - k * 0.4, 70 + k), '#a8977c'));
    const m = new THREE.Mesh(mergeGeometries(parts.map(stripUV)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    m.receiveShadow = true; m.castShadow = true;
    scene.add(m);
  }

  // ---------------------------------------------------------------- occupancy
  const grid = new Grid(4);
  for (let s = 0; s <= route.L; s += 2) {
    if (!route.onGround(s)) continue;
    route.sample(s, S);
    grid.mark(S.p.x, S.p.z, 9.5);
  }
  const zones = [
    { x0: -64, x1: 50, z0: -60, z1: 16 },       // Apollo Bunder
    { x0: -120, x1: -90, z0: -80, z1: -44 },    // Taj Tower
    { cx: -36, cz: -228, r: 18 },                // Kala Ghoda
    { x0: -152, x1: -92, z0: -425, z1: -360 },   // Rajabai + library
    { x0: -130, x1: -100, z0: -476, z1: -426 },  // High Court
    { x0: -236, x1: -130, z0: -472, z1: -316 },  // Oval Maidan
    { cx: -100, cz: -505, r: 18 },               // Flora Fountain
  ];
  const inZone = (x, z, pad = 0) => zones.some((q) => (q.r ? Math.hypot(x - q.cx, z - q.cz) < q.r + pad : x > q.x0 - pad && x < q.x1 + pad && z > q.z0 - pad && z < q.z1 + pad));

  // ---------------------------------------------------------------- buildings
  const B = [];   // {x, y, z, w, h, d, yaw, color, roof, tank}
  const footR = (w, d) => Math.min(w, d) * 0.5 + Math.abs(w - d) * 0.25;
  function fits(x, z, w, d, yaw) {
    const r = footR(w, d);
    // corners must be on land
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
      const lx = (a * w) / 2, lz = (b * d) / 2;
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      if (!onLand(wx, wz)) return false;
    }
    if (inZone(x, z, r)) return false;
    if (hillHeight(x, z) > 0.2 || hillHeight(x + 8, z) > 0.2 || hillHeight(x - 8, z) > 0.2) return false;
    if (bayDist(x, z) < 300) return false;
    return grid.free(x, z, r);
  }
  function add(b) { B.push(b); grid.mark(b.x, b.z, footR(b.w, b.d)); }

  const styleAt = (x, z) => {
    if (z > -170) return { pal: PAL.colaba, h: [8, 19], roof: 0.12 };
    if (z > -560) return { pal: PAL.colonial, h: [10, 23], roof: 0.38 };
    return { pal: PAL.colonial.concat(PAL.modern), h: [10, 30], roof: 0.15 };
  };

  // 1) frontage rows along the ride
  for (let s = sJettyEnd + 50; s < route.sRoadEnd - 4; s += range(8, 12)) {
    route.sample(s, S);
    const yaw = Math.atan2(-S.t.z, S.t.x);
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const st = styleAt(S.p.x, S.p.z);
        const w = range(7, 12), d = range(9, 15);
        const lat = 12.5 + row * 17 + d / 2 + range(0, 2);
        const x = S.p.x + S.left.x * lat * -side, z = S.p.z + S.left.z * lat * -side;
        if (!fits(x, z, w, d, yaw)) continue;
        const h = range(st.h[0], st.h[1]) * (row === 0 ? 1 : 1.15);
        add({ x, y: 0, z, w, h, d, yaw, color: pick(st.pal), roof: R() < st.roof, tank: R() < 0.45 });
      }
    }
  }

  // 2) Marine Drive art deco frontage (the necklace row)
  const decoEyebrows = [];
  {
    let th = 66;
    while (th > -73) {
      const w = range(15, 21), d = range(14, 20);
      const r = 287 + d / 2;
      const p = arcPoint(th, r);
      const tx = Math.sin(th * D2R), tz = Math.cos(th * D2R);
      const yaw = Math.atan2(-tz, tx);
      const h = range(16, 25);
      if (onLand(p.x, p.z) && grid.free(p.x, p.z, footR(w, d) * 0.6)) {
        const color = pick(PAL.deco);
        add({ x: p.x, y: 0, z: p.z, w, h, d, yaw, color, roof: false, tank: R() < 0.5, deco: true });
      }
      th -= (w + range(0.8, 2.2)) / (r * D2R);
    }
  }

  // 3) the rest of the island
  for (let i = 0; i < 5200 && B.length < 1500; i++) {
    const x = range(-700, 80), z = range(-1260, 14);
    if (!onLand(x, z)) continue;
    const yaw = (R() < 0.7 ? 0 : range(-0.6, 0.6)) + (z < -700 ? -0.5 : 0);
    let w = range(8, 15), d = range(8, 15), h;
    let pal = PAL.colonial;
    const cuffe = x < -230 && z > -430 && z < -300;
    const nariman = Math.hypot(x + 345, z + 455) < 45;
    const north = z < -880;
    if (cuffe || nariman) { h = R() < 0.55 ? range(45, 105) : range(14, 30); pal = PAL.modern; w = range(10, 16); d = range(10, 16); }
    else if (north) { h = R() < 0.32 ? range(45, 135) : range(12, 32); pal = R() < 0.6 ? PAL.modern : PAL.deco; }
    else if (z > -170) { h = range(8, 20); pal = PAL.colaba; }
    else { h = R() < 0.09 ? range(28, 48) : range(10, 26); pal = R() < 0.75 ? PAL.colonial : PAL.modern; }
    if (!fits(x, z, w, d, yaw)) continue;
    add({ x, y: 0, z, w, h, d, yaw, color: pick(pal), roof: h < 26 && R() < 0.18, tank: h < 40 && R() < 0.5, beacon: h > 70 });
  }

  // 4) Malabar Hill: bungalows and towers on the slope
  const hillLights = [];
  for (let i = 0; i < 260; i++) {
    const a = R() * Math.PI * 2, r = range(10, HILL.r - 10);
    const x = HILL.x + Math.cos(a) * r, z = HILL.z + Math.sin(a) * r;
    if (!onLand(x, z) || !onLand(x + 10, z) || !onLand(x - 10, z) || !onLand(x, z + 10) || !onLand(x, z - 10)) continue;
    const tall = R() < 0.45;
    const w = tall ? range(10, 14) : range(7, 10), d = tall ? range(10, 14) : range(7, 10);
    if (!grid.free(x, z, footR(w, d))) continue;
    const y = hillHeight(x, z) - 1.5;
    const h = tall ? range(30, 80) : range(7, 12);
    add({ x, y, z, w, h, d, yaw: range(-0.5, 0.5), color: pick(tall ? PAL.modern : PAL.deco), roof: !tall && R() < 0.3, tank: R() < 0.5, beacon: h > 65 });
  }

  // ---- classify: everything you ride past gets a real facade, the rest stay instanced blocks
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(), pv = new V3(), col = new THREE.Color();
  const near = [];
  let adN = 0;
  for (const b of B) {
    if (b.y > 0.1) continue;
    const s = route.nearest(b.x, b.z);
    if (!route.onGround(s)) continue;
    route.sample(s, S);
    const dx = b.x - S.p.x, dz = b.z - S.p.z, dist = Math.hypot(dx, dz);
    if (dist > 85 && !b.deco) continue;
    let tx = -dx, tz = -dz;
    if (b.deco) { tx = BAY.cx - b.x; tz = BAY.cz - b.z; }
    let best = -9, bk = 0;
    for (let k = 0; k < 4; k++) {
      const y = b.yaw + (k * Math.PI) / 2;
      const dot = Math.sin(y) * tx + Math.cos(y) * tz;
      if (dot > best) { best = dot; bk = k; }
    }
    b.yaw += (bk * Math.PI) / 2;
    if (bk & 1) { const t = b.w; b.w = b.d; b.d = t; }
    const r = R();
    b.style = b.deco ? 2 : b.z > -170 ? (r < 0.6 ? 1 : r < 0.86 ? 0 : 2) : b.z > -560 ? (r < 0.64 ? 0 : r < 0.82 ? 2 : 1) : (r < 0.5 ? 2 : r < 0.75 ? 3 : 0);
    const st = STYLE[b.style];
    b.w = Math.max(st.bay * 2, Math.floor(b.w / st.bay) * st.bay) + 0.3;
    b.color = pick(STYLE_PAL[b.style]);
    b.seed = R() * 10;
    b.street = b.deco || dist - b.d / 2 < 22;
    b.roof = b.style === 0 && b.roof;
    if (b.style === 1) b.h = Math.min(b.h, 21);
    if (b.street && !b.deco && b.h < 30 && R() < 0.14) b.ad = adN++ % 8;
    b.s = s; b.near = true;
    near.push(b);
  }
  const detailed = buildDetailed(scene, near, (b) => Math.floor(b.s / 160) + (b.deco ? 100 : 0), R);
  const far = B.filter((b) => !b.near);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const facade = facadeMaterial();
  const blocks = new THREE.InstancedMesh(boxGeo, facade, far.length);
  far.forEach((b, i) => {
    q.setFromEuler(e.set(0, b.yaw, 0));
    m4.compose(pv.set(b.x, b.y, b.z), q, sc.set(b.w, b.h, b.d));
    blocks.setMatrixAt(i, m4);
    blocks.setColorAt(i, col.set(b.color));
  });
  blocks.castShadow = true; blocks.receiveShadow = true;
  scene.add(blocks);
  world.buildings = B;
  world._kerb();

  // pitched Mangalore-tile roofs
  {
    const roofs = B.filter((b) => b.roof);
    const sh = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
    g.rotateY(Math.PI / 2); // ridge along local x
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), roofs.length);
    const tiles = ['#a4523a', '#b5603f', '#94503d', '#7d4a3c'];
    roofs.forEach((b, i) => {
      q.setFromEuler(e.set(0, b.yaw, 0));
      m4.compose(pv.set(b.x, b.y + b.h, b.z), q, sc.set(b.w * 1.04, Math.min(b.w, b.d) * 0.38, b.d * 1.06));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.set(pick(tiles)));
    });
    im.castShadow = true;
    scene.add(im);
  }
  // black rooftop water tanks — the true Bombay skyline
  {
    const tanks = [];
    for (const t of detailed.tanks) tanks.push(t);
    far.forEach((b) => {
      if (!b.tank || b.roof) return;
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const lx = range(-0.35, 0.35) * b.w, lz = range(-0.35, 0.35) * b.d;
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        tanks.push([b.x + lx * c + lz * s, b.y + b.h, b.z - lx * s + lz * c]);
      }
    });
    const g = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 10).translate(0, 0.75, 0);
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#232323', roughness: 0.6 }), tanks.length);
    tanks.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); });
    scene.add(im);
  }
  // red aviation beacons on the towers
  {
    const pts = B.filter((b) => b.beacon || b.h > 70).map((b) => [b.x, b.y + b.h + 1, b.z]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    const mat = new THREE.PointsMaterial({ map: dotTexture(), color: '#ff3b2f', size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    scene.add(new THREE.Points(g, mat));
    world.glowPoints.push({ mat, base: 1, blink: true });
  }

  // ---------------------------------------------------------------- landmarks
  buildGateway(scene, world);
  buildTaj(scene, world);
  buildKalaGhoda(scene, world);
  buildRajabai(scene, world);
  buildFlora(scene, world);

  // ---------------------------------------------------------------- Marine Drive props
  // tetrapods
  {
    const arms = [];
    const dirs = [new V3(1, 1, 1), new V3(-1, -1, 1), new V3(-1, 1, -1), new V3(1, -1, -1)];
    for (const d of dirs) {
      const c = new THREE.ConeGeometry(0.55, 1.6, 6).translate(0, 0.8, 0);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()));
      arms.push(c);
    }
    const g = mergeGeometries(arms);
    const list = [];
    for (let th = 70; th > -84; th -= 0.42) {
      for (let k = 0; k < 2; k++) {
        const p = arcPoint(th + range(-0.2, 0.2), BAY.R - range(1.5, 6.5));
        list.push([p.x, range(-1.1, -0.3) + k * 0.2, p.z, R() * 6, R() * 6, R() * 6]);
      }
    }
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: 0.95 }), list.length);
    list.forEach(([x, y, z, a, b, c], i) => { q.setFromEuler(e.set(a, b, c)); m4.compose(pv.set(x, y, z), q, sc.set(1.3, 1.3, 1.3)); im.setMatrixAt(i, m4); });
    im.receiveShadow = true;
    scene.add(im);
  }

  // street lamps: city route + the Queen's Necklace
  {
    const lamps = []; // [x,z,yaw, h]
    for (let s = sJettyEnd + 10; s < route.sRoadEnd; s += 22) {
      route.sample(s, S);
      for (const side of [-1, 1]) {
        const x = S.p.x - S.left.x * 9.4 * side, z = S.p.z - S.left.z * 9.4 * side;
        if (inZone(x, z, -6)) continue;
        lamps.push([x, z, Math.atan2(S.left.x * side, S.left.z * side), 7]);
      }
    }
    // jetty lamps
    for (let z = 24; z <= 96; z += 18) { lamps.push([-6.4, z, Math.PI / 2, 5.5]); lamps.push([6.4, z, -Math.PI / 2, 5.5]); }
    // Marine Drive — promenade side, closely spaced
    const necklace = [];
    for (let th = 69; th > -84; th -= 1.35) {
      const p = arcPoint(th, BAY.R + 4.2);
      const out = Math.atan2(BAY.cx - p.x, BAY.cz - p.z);
      lamps.push([p.x, p.z, out + Math.PI, 9]);
      necklace.push(p);
    }
    for (let th = 66; th > -78; th -= 2.7) {
      const p = arcPoint(th, ROAD_R + 10.5);
      lamps.push([p.x, p.z, Math.atan2(BAY.cx - p.x, BAY.cz - p.z), 8]);
    }
    // the median: tall double-arm masts, one arm over each carriageway
    for (let s = route.sLand + 6; s < route.L - 40; s += 30) {
      route.sample(s, S);
      lamps.push([S.p.x - S.left.x * MED, S.p.z - S.left.z * MED, Math.atan2(S.left.x, S.left.z), 11.5, 2]);
    }
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.17, 1, 6).translate(0, 0.5, 0);
    const armCurve = new THREE.QuadraticBezierCurve3(new V3(0, -1.1, 0), new V3(0, 0.45, 0.1), new V3(0, 0.22, 1.5));
    const armGeo = mergeGeometries([
      stripUV(new THREE.TubeGeometry(armCurve, 10, 0.055, 5)),
      stripUV(new THREE.BoxGeometry(0.34, 0.13, 0.7).translate(0, 0.2, 1.5)),
      stripUV(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8).translate(0, -0.9, 0)),
    ]);
    const lampMat = new THREE.MeshStandardMaterial({ color: '#3d4442', roughness: 0.6 });
    // a double mast gets a second arm turned to face the other way
    const armList = [];
    for (const [x, z, yaw, h, dbl] of lamps) {
      const as = dbl ? 1.5 : 1;
      armList.push([x, z, yaw, h, as]);
      if (dbl) armList.push([x, z, yaw + Math.PI, h, as]);
    }
    const im = new THREE.InstancedMesh(poleGeo, lampMat, lamps.length);
    const arms = new THREE.InstancedMesh(armGeo, lampMat, armList.length);
    const heads = [];
    lamps.forEach(([x, z, yaw, h, dbl], i) => {
      q.setFromEuler(e.set(0, yaw, 0));
      m4.compose(pv.set(x, 0, z), q, sc.set(dbl ? 1.35 : 1, h, dbl ? 1.35 : 1));
      im.setMatrixAt(i, m4);
    });
    armList.forEach(([x, z, yaw, h, as], i) => {
      q.setFromEuler(e.set(0, yaw, 0));
      m4.compose(pv.set(x, h, z), q, sc.set(as, as, as));
      arms.setMatrixAt(i, m4);
      heads.push(x + Math.sin(yaw) * 1.55 * as, h + 0.1 * as, z + Math.cos(yaw) * 1.55 * as);
    });
    im.castShadow = true;
    scene.add(im, arms);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 0.3, 1.5), glowMaterial('#fff2d6', '#ffcf7a', 3), armList.length);
    for (let i = 0; i < armList.length; i++) { m4.makeTranslation(heads[i * 3], heads[i * 3 + 1], heads[i * 3 + 2]); bulbs.setMatrixAt(i, m4); }
    scene.add(bulbs);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(heads, 3));
    const glowMat = new THREE.PointsMaterial({ map: dotTexture(), color: '#ffc46b', size: 5.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    scene.add(new THREE.Points(g, glowMat));
    world.glowPoints.push({ mat: glowMat, base: 1 });
    world.roadLamps = armList.map((a, i) => [heads[i * 3], heads[i * 3 + 2], a[3]]);
    world.reflectLamps = world.roadLamps.filter((l) => l[2] >= 8);
    // black-and-yellow bollards along the promenade edge, two between each necklace lamp
    {
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
      const cx = cv.getContext('2d');
      for (let k = 0; k < 8; k++) { cx.fillStyle = k % 2 ? '#1c1c1a' : '#e3b51d'; cx.fillRect(0, k * 8, 4, 8); }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const bGeo = mergeGeometries([
        new THREE.CylinderGeometry(0.13, 0.15, 0.9, 10, 1, true).translate(0, 0.45, 0),
        (() => { const g = new THREE.SphereGeometry(0.13, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.9, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.05); return g; })(),
      ].map((g) => g.index ? g.toNonIndexed() : g));
      const pts = [];
      for (let th = 69; th > -84; th -= 1.35) for (const f of [0.33, 0.66]) pts.push(arcPoint(th - 1.35 * f, BAY.R + 4.0));
      const bm = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), pts.length);
      pts.forEach((p, i) => { m4.makeTranslation(p.x, 0.2, p.z); bm.setMatrixAt(i, m4); });
      bm.castShadow = true;
      scene.add(bm);
    }
    // wide halo for the necklace seen from afar
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(necklace.flatMap((p) => [p.x, 8.8, p.z]), 3));
    const haloMat = new THREE.PointsMaterial({ map: dotTexture(), color: '#ffb347', size: 16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    scene.add(new THREE.Points(g2, haloMat));
    world.glowPoints.push({ mat: haloMat, base: 0.55 });
  }

  // Marine Drive median: black-and-yellow kerb blocks, a planted strip, a pipe railing; and the green
  // municipal dustbins along the promenade
  {
    const s0 = route.sLand + 2, s1 = route.L - 36, L = 1.2;
    const kerbs = [], posts = [], rails = [], bushes = [];
    for (let s = s0; s < s1; s += L) {
      route.sample(s + L / 2, S);
      kerbs.push([S.p.x - S.left.x * MED, S.p.z - S.left.z * MED, Math.atan2(S.t.x, S.t.z)]);
    }
    for (let s = s0; s < s1; s += 2.4) {
      route.sample(s, S);
      posts.push([S.p.x - S.left.x * MED, S.p.z - S.left.z * MED]);
      route.sample(s + 1.2, S);
      rails.push([S.p.x - S.left.x * MED, S.p.z - S.left.z * MED, Math.atan2(S.t.x, S.t.z)]);
      for (let k = 0; k < 3; k++) if (R() < 0.8) { route.sample(s + range(0, 2.4), S); const o = MED + range(-0.22, 0.22); bushes.push([S.p.x - S.left.x * o, S.p.z - S.left.z * o, range(0.55, 1.0)]); }
    }
    const yellow = new THREE.Color('#d9ab1f'), black = new THREE.Color('#1b1b1a');
    const kerb = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.26, L).translate(0, 0.13, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), kerbs.length);
    const fill = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.29, L + 0.01).translate(0, 0.145, 0), new THREE.MeshStandardMaterial({ color: '#4b473d', roughness: 1 }), kerbs.length);
    kerbs.forEach(([x, z, yaw], i) => {
      q.setFromEuler(e.set(0, yaw, 0)); m4.compose(pv.set(x, 0.02, z), q, sc.set(1, 1, 1));
      kerb.setMatrixAt(i, m4); fill.setMatrixAt(i, m4);
      kerb.setColorAt(i, i % 2 ? black : yellow);
    });
    const railMat = new THREE.MeshStandardMaterial({ color: '#59605d', roughness: 0.45, metalness: 0.5 });
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6).translate(0, 0.78, 0), railMat, posts.length);
    posts.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); post.setMatrixAt(i, m4); });
    const railGeo = mergeGeometries([0.72, 1.22].map((y) => new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6).rotateX(Math.PI / 2).translate(0, y, 0)));
    const rail = new THREE.InstancedMesh(railGeo, railMat, rails.length);
    rails.forEach(([x, z, yaw], i) => { q.setFromEuler(e.set(0, yaw, 0)); m4.compose(pv.set(x, 0, z), q, sc.set(1, 1, 1)); rail.setMatrixAt(i, m4); });
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.85, 1.1).translate(0, 0.42, 0), new THREE.MeshStandardMaterial({ color: '#2a3a24', roughness: 0.95, flatShading: true }), bushes.length);
    bushes.forEach(([x, z, k], i) => { q.setFromEuler(e.set(0, R() * 6, 0)); m4.compose(pv.set(x, 0, z), q, sc.set(k, k, k)); bush.setMatrixAt(i, m4); });
    for (const m of [kerb, fill, post, rail, bush]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
    // dustbins
    const bins = [];
    for (let th = 67; th > -82; th -= range(3.5, 6)) bins.push(arcPoint(th, BAY.R + range(2.2, 3.0)));
    const binGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.3, 0.26, 0.78, 14).translate(0, 0.39, 0),
      new THREE.CylinderGeometry(0.33, 0.33, 0.07, 14).translate(0, 0.8, 0),
    ]);
    const bin = new THREE.InstancedMesh(binGeo, new THREE.MeshStandardMaterial({ color: '#2f8a3a', roughness: 0.4 }), bins.length);
    bins.forEach((p, i) => { m4.makeTranslation(p.x, 0.2, p.z); bin.setMatrixAt(i, m4); });
    bin.castShadow = true;
    scene.add(bin);
  }

  // Chowpatty stalls with string lights
  {
    const parts = [], lights = [];
    const canopy = ['#d9412b', '#f0b429', '#2f8f83', '#e46f2e', '#8e3b8a', '#f2e3c6'];
    for (let th = 94; th > 70; th -= 1.6) {
      const p = arcPoint(th, BAY.R - range(4, 18));
      const yaw = range(0, Math.PI);
      const stall = mergeGeometries([
        tint(new THREE.BoxGeometry(2.4, 1.1, 1.6).translate(0, 0.55, 0), '#7a5a3a'),
        tint(new THREE.BoxGeometry(2.8, 0.15, 2.2).translate(0, 2.3, 0), pick(canopy)),
        tint(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 4).translate(-1.2, 1.15, 0.9), '#2a2a2a'),
        tint(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 4).translate(1.2, 1.15, 0.9), '#2a2a2a'),
      ].map(stripUV));
      stall.rotateY(yaw).translate(p.x, 0.12, p.z);
      parts.push(stall);
      for (let k = -2; k <= 2; k++) lights.push(p.x + Math.cos(yaw) * k * 0.6, 2.2, p.z - Math.sin(yaw) * k * 0.6);
    }
    // beach umbrellas
    for (let i = 0; i < 18; i++) {
      const p = arcPoint(range(72, 96), BAY.R - range(6, 24));
      parts.push(mergeGeometries([
        tint(new THREE.ConeGeometry(1.6, 0.6, 8).translate(0, 2.3, 0), pick(canopy)),
        tint(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 4).translate(0, 1.15, 0), '#333'),
      ].map(stripUV)).translate(p.x, 0.12, p.z));
    }
    const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    m.castShadow = true;
    scene.add(m);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    const mat = new THREE.PointsMaterial({ map: dotTexture(), color: '#ffd27a', size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    scene.add(new THREE.Points(g, mat));
    world.glowPoints.push({ mat, base: 1 });
  }

  // ---------------------------------------------------------------- trees
  {
    const trees = []; // x,z,kind,scale
    for (let s = sJettyEnd + 30; s < route.sRoadEnd; s += range(11, 17)) {
      route.sample(s, S);
      for (const side of [-1, 1]) {
        if (R() < 0.25) continue;
        const lat = range(8.2, 9.2);
        const x = S.p.x - S.left.x * lat * side, z = S.p.z - S.left.z * lat * side;
        if (inZone(x, z, -8) || Math.hypot(x + 36, z + 228) < 34) continue;
        trees.push([x, 0, z, R() < 0.16 ? 1 : 0, range(1.0, 1.35)]);
      }
    }
    // Oval Maidan edges and Kala Ghoda
    for (let i = 0; i < 40; i++) {
      const edge = Math.floor(R() * 4);
      const x = edge < 2 ? range(-234, -132) : edge === 2 ? -234 : -132;
      const z = edge >= 2 ? range(-470, -318) : edge === 0 ? -470 : -318;
      trees.push([x, 0, z, R() < 0.3 ? 1 : 0, range(1.1, 1.5)]);
    }
    // palms along Marine Drive's land side and Chowpatty
    for (let th = 64; th > -74; th -= range(4, 7)) {
      const p = arcPoint(th, ROAD_R + 11.5);
      trees.push([p.x, 0, p.z, 2, range(0.95, 1.2)]);
    }
    for (let i = 0; i < 26; i++) { const p = arcPoint(range(70, 97), BAY.R - range(1, 22)); trees.push([p.x, 0.1, p.z, 2, range(0.9, 1.25)]); }
    // hill greenery
    for (let i = 0; i < 380; i++) {
      const a = R() * Math.PI * 2, r = range(4, HILL.r - 4);
      const x = HILL.x + Math.cos(a) * r, z = HILL.z + Math.sin(a) * r;
      if (!onLand(x, z) || !grid.free(x, z, 1.5)) continue;
      trees.push([x, hillHeight(x, z) - 0.3, z, R() < 0.2 ? 1 : 0, range(1.0, 1.8)]);
    }
    // scattered city trees
    for (let i = 0; i < 900; i++) {
      const x = range(-650, 70), z = range(-1240, 10);
      if (!onLand(x, z) || bayDist(x, z) < 292 || hillHeight(x, z) > 0 || !grid.free(x, z, 1.8) || inZone(x, z, 0)) continue;
      trees.push([x, 0, z, R() < 0.28 ? 1 : 0, range(0.9, 1.5)]);
    }
    buildTrees(scene, trees);
  }

  // ---------------------------------------------------------------- people
  {
    const people = []; // x,y,z,yaw,color,sit
    const shirts = ['#f3efe6', '#d9412b', '#2f6f9f', '#f0b429', '#7b4ea0', '#2f8f83', '#e46f2e', '#ececec', '#c43b6c', '#455a64'];
    for (let i = 0; i < 90; i++) {
      const x = range(-58, 44), z = range(-50, 10);
      if (Math.abs(x) < 12 || (x < -42 && z < -20)) continue;
      people.push([x, 0, z, R() * 6.28, pick(shirts), 0]);
    }
    // Marine Drive: the famous wall-sitters, facing the sea
    for (let th = 68; th > -82; th -= range(0.35, 1.6)) {
      if (R() < 0.35) continue;
      const p = arcPoint(th, BAY.R + 0.65);
      const yaw = Math.atan2(BAY.cx - p.x, BAY.cz - p.z);
      people.push([p.x, 0.16, p.z, yaw, pick(shirts), 1]);
    }
    for (let i = 0; i < 80; i++) { const p = arcPoint(range(-80, 68), BAY.R + range(2, 6)); people.push([p.x, 0.2, p.z, R() * 6.28, pick(shirts), 0]); }
    for (let i = 0; i < 70; i++) { const p = arcPoint(range(70, 96), BAY.R - range(2, 24)); people.push([p.x, 0.12, p.z, R() * 6.28, pick(shirts), 0]); }
    // cricketers on the Oval
    for (let i = 0; i < 9; i++) {
      const px = -215 + (i % 3) * 32, pz = -440 + Math.floor(i / 3) * 46;
      for (let k = 0; k < 9; k++) people.push([px + range(-14, 14), 0, pz + range(-18, 18), R() * 6.28, '#f6f3ea', 0]);
    }
    buildPeople(scene, people, world);
  }

  // ---------------------------------------------------------------- boats in the harbour
  {
    const boats = [];
    const hullCols = ['#f2efe8', '#e9e2d2', '#f5f1e9'];
    const bands = ['#1f5fa0', '#c8312b', '#f0b429', '#2f8f83', '#1d3f73'];
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * range(16, 70), z = range(24, 150);
      const shp = new THREE.Shape([new THREE.Vector2(-2, 6), new THREE.Vector2(2, 6), new THREE.Vector2(2.2, -2), new THREE.Vector2(0, -6.5), new THREE.Vector2(-2.2, -2)]);
      const hull = new THREE.ExtrudeGeometry(shp, { depth: 1.8, bevelEnabled: false });
      hull.rotateX(-Math.PI / 2);
      const band = pick(bands);
      const g = mergeGeometries([
        tint(hull, pick(hullCols)),
        tint(new THREE.BoxGeometry(4.5, 0.35, 12.5).translate(0, 1.2, 0.1), band),
        tint(new THREE.BoxGeometry(3.4, 1.8, 6).translate(0, 2.7, 1.2), '#f7f3ea'),
        tint(new THREE.BoxGeometry(3.8, 0.2, 6.6).translate(0, 3.7, 1.2), band),
        tint(new THREE.BoxGeometry(3.45, 0.5, 6.05).translate(0, 2.9, 1.2), '#2b3640'),
      ].map(stripUV));
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      mesh.position.set(x, -1.6, z);
      mesh.rotation.y = range(-0.5, 0.5) + (R() < 0.5 ? Math.PI : 0);
      mesh.castShadow = true;
      scene.add(mesh);
      boats.push({ mesh, ph: R() * 10, y: -1.6 });
    }
    // koli fishing boats with flags in the Back Bay
    const flags = ['#d9412b', '#f0b429', '#2f8f83', '#e46f2e', '#1f5fa0'];
    for (let i = 0; i < 10; i++) {
      const p = arcPoint(range(60, 100), BAY.R - range(30, 90));
      const shp = new THREE.Shape([new THREE.Vector2(-1.1, 3.5), new THREE.Vector2(1.1, 3.5), new THREE.Vector2(1.2, -1), new THREE.Vector2(0, -4), new THREE.Vector2(-1.2, -1)]);
      const hull = new THREE.ExtrudeGeometry(shp, { depth: 1.1, bevelEnabled: false }).rotateX(-Math.PI / 2);
      const g = mergeGeometries([
        tint(hull, pick(['#2f6f9f', '#c8312b', '#2f8f83', '#6b4a2b'])),
        tint(new THREE.CylinderGeometry(0.06, 0.06, 5, 4).translate(0, 3.5, 0), '#4a3a2a'),
        tint(new THREE.BoxGeometry(0.05, 0.9, 1.4).translate(0, 5.4, 0.7), pick(flags)),
        tint(new THREE.BoxGeometry(0.05, 0.7, 1.1).translate(0, 4.5, 0.55), pick(flags)),
      ].map(stripUV));
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      mesh.position.set(p.x, -1.45, p.z);
      mesh.rotation.y = R() * 6.28;
      scene.add(mesh);
      boats.push({ mesh, ph: R() * 10, y: -1.45 });
    }
    world.updaters.push((t) => {
      for (const b of boats) {
        b.mesh.position.y = b.y + Math.sin(t * 1.1 + b.ph) * 0.18;
        b.mesh.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.04;
        b.mesh.rotation.x = Math.sin(t * 0.7 + b.ph * 2) * 0.025;
      }
    });
  }

  // ---------------------------------------------------------------- gulls over the jetty
  {
    const gulls = [];
    const wingL = new THREE.BufferGeometry();
    wingL.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, -1.1, 0.1, 0], 3));
    const wingR = new THREE.BufferGeometry();
    wingR.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.25, 1.1, 0.1, 0], 3));
    const gm = new THREE.MeshBasicMaterial({ color: '#f6f1ea', side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const l = new THREE.Mesh(wingL, gm), r = new THREE.Mesh(wingR, gm);
      g.add(l, r);
      g.userData = { l, r, cx: range(-30, 30), cz: range(10, 110), rad: range(8, 26), y: range(9, 22), sp: range(0.25, 0.5) * (R() < 0.5 ? 1 : -1), ph: R() * 6.28 };
      scene.add(g);
      gulls.push(g);
    }
    world.updaters.push((t) => {
      for (const g of gulls) {
        const u = g.userData, a = t * u.sp + u.ph;
        g.position.set(u.cx + Math.cos(a) * u.rad, u.y + Math.sin(a * 2) * 1.2, u.cz + Math.sin(a) * u.rad);
        g.rotation.y = -a + (u.sp > 0 ? 0 : Math.PI);
        const f = Math.sin(t * 7 + u.ph) * 0.5;
        u.l.rotation.z = f; u.r.rotation.z = -f;
      }
    });
  }

  // ---------------------------------------------------------------- clouds
  {
    const tex = cloudTexture();
    const mats = [];
    const clouds = new THREE.Group();
    const mk = (x, y, z, s, op, monsoon = false) => {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: op, color: '#ffffff', fog: true });
      m.userData = { base: op, monsoon };
      mats.push(m);
      const sp = new THREE.Sprite(m);
      sp.position.set(x, y, z);
      sp.scale.set(s, s * 0.62, 1);
      clouds.add(sp);
      return sp;
    };
    // monsoon bank along the flight
    for (let i = 0; i < 170; i++) {
      const s = range(route.sTake + 40, route.sLand - 40);
      route.sample(s, S);
      const lat = range(-110, 110);
      const below = R() < 0.62;
      if (!below && Math.abs(lat) < 18) continue;
      const y = S.p.y + (below ? range(-42, -12) : range(-10, 22));
      mk(S.p.x + S.left.x * lat, y, S.p.z + S.left.z * lat, range(28, 75), range(0.4, 0.8), true);
    }
    // horizon ring
    for (let i = 0; i < 46; i++) {
      const a = R() * Math.PI * 2, r = range(1100, 1600);
      mk(-250 + Math.cos(a) * r, range(110, 300), -560 + Math.sin(a) * r, range(260, 520), range(0.5, 0.85));
    }
    scene.add(clouds);
    world.cloudMats = mats;
  }

  // ---------------------------------------------------------------- rain
  {
    const N = 1600, pos = new Float32Array(N * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#dfe7f2', transparent: true, opacity: 0, depthWrite: false, fog: true });
    const rain = new THREE.LineSegments(g, mat);
    rain.frustumCulled = false;
    scene.add(rain);
    const seeds = [];
    for (let i = 0; i < N; i++) seeds.push([R() * 120 - 60, R() * 70, R() * 120 - 60, range(40, 60)]);
    world.rain = { mesh: rain, mat, seeds, pos, g };
  }

  return world;
}

// ================================================================== helpers
function stripUV(g) {
  if (g.index) g = g.toNonIndexed();
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

function arcWall(r0, r1, th0, th1, y0, y1) {
  const parts = [];
  const steps = Math.ceil(Math.abs(th1 - th0) / 0.75);
  for (let i = 0; i < steps; i++) {
    const a = th0 + ((th1 - th0) * i) / steps, b = th0 + ((th1 - th0) * (i + 1)) / steps;
    const pa = arcPoint((a + b) / 2, (r0 + r1) / 2);
    const len = (Math.abs(b - a) * D2R) * ((r0 + r1) / 2) + 0.05;
    const g = new THREE.BoxGeometry(len, y1 - y0, r1 - r0);
    const th = ((a + b) / 2) * D2R;
    const tx = Math.sin(th), tz = Math.cos(th);
    g.rotateY(Math.atan2(-tz, tx));
    g.translate(pa.x, (y0 + y1) / 2, pa.z);
    parts.push(stripUV(g));
  }
  return mergeGeometries(parts);
}

class Grid {
  constructor(c) { this.c = c; this.m = new Set(); }
  k(i, j) { return i * 1000003 + j; }
  free(x, z, r) {
    const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) if (this.m.has(this.k(i, j))) return false;
    return true;
  }
  mark(x, z, r) {
    const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const cx = (i + 0.5) * c, cz = (j + 0.5) * c;
        if (Math.hypot(cx - x, cz - z) <= r + c * 0.5) this.m.add(this.k(i, j));
      }
  }
}

function buildTrees(scene, trees) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), pv = new V3();
  buildLeafyTrees(scene, trees);
  // whitewashed trunks with a red band, as on every Bombay street
  const ring = mergeGeometries([
    tint(new THREE.CylinderGeometry(0.4, 0.42, 0.95, 8).translate(0, 0.47, 0), '#ece8df'),
    tint(new THREE.CylinderGeometry(0.405, 0.405, 0.16, 8).translate(0, 1.0, 0), '#b8322a'),
  ].map(stripUV));
  const street = trees.filter((t) => t[3] < 2 && t[1] === 0);
  const rm = new THREE.InstancedMesh(ring, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), street.length);
  street.forEach(([x, y, z, k, s], i) => { m4.compose(pv.set(x, y, z), q.identity(), sc.set(s, s, s)); rm.setMatrixAt(i, m4); });
  scene.add(rm);
}

function buildPeople(scene, people, world) {
  makeCrowd(scene, people.map(([x, y, z, yaw, c, sit]) => ({ x, y, z, yaw, shirt: c, sit: !!sit, walk: false })), 12);
}

// ------------------------------------------------------------------ landmarks
function buildGateway(scene, world) {
  const g = new THREE.Group();
  const stone = glowMaterial('#d9b47c', '#ffb867', 0.32, { roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: '#8c6d48', roughness: 0.9 });
  const W = 14, H = 22, D = 7;
  const outline = new THREE.Shape();
  outline.moveTo(-W, 0); outline.lineTo(-5.6, 0); outline.lineTo(-5.6, 11);
  outline.quadraticCurveTo(-5.4, 15.4, 0, 17.4);
  outline.quadraticCurveTo(5.4, 15.4, 5.6, 11);
  outline.lineTo(5.6, 0); outline.lineTo(W, 0); outline.lineTo(W, H); outline.lineTo(-W, H); outline.lineTo(-W, 0);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: D * 2, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -D), stone);
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  // blind side arches on both faces
  const small = new THREE.Shape();
  small.moveTo(-2, 0); small.lineTo(-2, 5); small.quadraticCurveTo(-1.9, 7.2, 0, 8.2); small.quadraticCurveTo(1.9, 7.2, 2, 5); small.lineTo(2, 0); small.lineTo(-2, 0);
  const sg = new THREE.ExtrudeGeometry(small, { depth: 0.3, bevelEnabled: false, curveSegments: 8 });
  for (const zf of [-D - 0.12, D - 0.18]) for (const x of [-9.6, 9.6]) for (const y of [1.2, 11.6]) {
    const m = new THREE.Mesh(sg, dark);
    m.position.set(x, y, zf);
    m.scale.setScalar(y > 5 ? 0.75 : 1);
    g.add(m);
  }
  // cornices
  for (const y of [10.2, 19.6, H]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.8, 0.5, D * 2 + 0.8), stone);
    c.position.y = y; g.add(c);
  }
  // lattice band (jaali)
  const jaali = new THREE.Mesh(new THREE.BoxGeometry(W * 2 - 1, 1.2, D * 2 + 0.2), dark);
  jaali.position.y = 18.6; g.add(jaali);
  // four corner turrets + central dome
  const tur = new THREE.CylinderGeometry(1.7, 1.9, 6.5, 8).translate(0, 3.25, 0);
  const dome = new THREE.SphereGeometry(1.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const fin = new THREE.ConeGeometry(0.25, 1.6, 6).translate(0, 0.8, 0);
  for (const x of [-W + 1.6, W - 1.6]) for (const z of [-D + 1.6, D - 1.6]) {
    const t = new THREE.Mesh(tur, stone); t.position.set(x, H, z); t.castShadow = true; g.add(t);
    const d = new THREE.Mesh(dome, stone); d.position.set(x, H + 6.5, z); g.add(d);
    const f = new THREE.Mesh(fin, dark); f.position.set(x, H + 8.3, z); g.add(f);
    // tiny chhatri arches
    const a = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.4, 0.2), dark); a.position.set(x, H + 3.4, z + (z > 0 ? 1.85 : -1.85)); g.add(a);
  }
  const cd = new THREE.Mesh(new THREE.SphereGeometry(6.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), stone);
  cd.position.y = H + 0.3; g.add(cd);
  // side towers
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(6, 15, 11).translate(0, 7.5, 0), stone);
    t.position.set(sx * (W + 3), 0, 0); t.castShadow = true; g.add(t);
    const d = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone);
    d.position.set(sx * (W + 3), 15, 0); g.add(d);
    const ar = new THREE.Mesh(sg, dark); ar.position.set(sx * (W + 3), 2, -5.62); ar.scale.set(0.8, 1, 1); g.add(ar);
    const ar2 = new THREE.Mesh(sg, dark); ar2.position.set(sx * (W + 3), 2, 5.35); ar2.scale.set(0.8, 1, 1); g.add(ar2);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  world.landmarks.gateway = g;
}

function buildTaj(scene, world) {
  const g = new THREE.Group();
  g.position.set(-56, 0, -36);
  // the palace wing and its corner towers get real arched facades (front faces the harbour, +x)
  const Y = Math.PI / 2, cream = '#ece0c6';
  const parts = [
    { x: -56, y: 0, z: -36, w: 74, d: 24, h: 29, yaw: Y, style: 0, color: cream, seed: 1.3, street: true },
    { x: -105, y: 0, z: -62, w: 30, d: 20, h: 66, yaw: Y, style: 0, color: '#e6dccb', seed: 4.1, street: false, tank: true },
  ];
  for (const x of [-9, 9]) for (const z of [-33, 33]) parts.push({ x: -56 + x, y: 0, z: -36 + z, w: 8.4, d: 8.4, h: 33, yaw: Y, style: 0, color: '#e6d6b8', seed: 2 + x + z * 0.1, street: false });
  buildDetailed(scene, parts, () => 999, R);
  const red = glowMaterial('#b44a30', '#ff7a45', 0.2, { roughness: 0.55 });
  const cream2 = new THREE.MeshStandardMaterial({ color: '#efe3cb', roughness: 0.8 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8, 8.6, 5, 24).translate(0, 2.5, 0), cream2);
  drum.position.y = 29.5; g.add(drum);
  // ribbed onion-ish central dome
  const prof = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(8.8 * Math.sin(Math.PI * 0.55 * t + 0.05) * (1 - 0.15 * t * t), t * 11)); }
  prof.push(new THREE.Vector2(0.01, 11.2));
  const dome = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), red);
  dome.position.y = 34.5; g.add(dome);
  for (let k = 0; k < 16; k++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.12, 4, 20, Math.PI * 0.5), cream2);
    rib.position.y = 34.5; rib.rotation.y = (k / 16) * Math.PI * 2; rib.scale.set(1, 1.25, 1); g.add(rib);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 3.2, 8).translate(0, 1.6, 0), cream2);
  lantern.position.y = 45.4; g.add(lantern);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.4, 8).translate(0, 1.2, 0), red);
  finial.position.y = 48.6; g.add(finial);
  for (const x of [-9, 9]) for (const z of [-33, 33]) {
    const d = new THREE.Mesh(new THREE.LatheGeometry(prof.map((v) => v.clone().multiplyScalar(0.52)), 16), red);
    d.position.set(x, 33.4, z); g.add(d);
  }
  // gables along the harbour facade
  for (const z of [-20, -8, 8, 20]) {
    const gb = new THREE.Mesh(new THREE.ConeGeometry(3.6, 4.2, 4).rotateY(Math.PI / 4).scale(0.6, 1, 1.1), red);
    gb.position.set(10.5, 31.6, z); g.add(gb);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  world.landmarks.taj = g;
}

function buildKalaGhoda(scene, world) {
  const g = new THREE.Group();
  g.position.set(-36, 0, -228);
  const ped = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 8.0).translate(0, 1.5, 0), new THREE.MeshStandardMaterial({ color: '#5d5853', roughness: 0.9 }));
  g.add(ped);
  const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.32, metalness: 0.4 });
  const limb = (a, b, r) => {
    const A = new V3(...a), Bv = new V3(...b), len = A.distanceTo(Bv);
    const geo = new THREE.CapsuleGeometry(r, len, 3, 8);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), Bv.clone().sub(A).normalize()));
    geo.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
    return stripUV(geo);
  };
  const parts = [
    limb([0, 2.0, 0.75], [0, 2.0, -0.75], 0.55),
    stripUV(new THREE.SphereGeometry(0.62, 12, 8).translate(0, 2.05, -0.95)),
    stripUV(new THREE.SphereGeometry(0.64, 12, 8).translate(0, 2.08, 0.9)),
    limb([0, 2.35, -1.05], [0, 3.0, -1.75], 0.32),
    stripUV(new THREE.BoxGeometry(0.38, 0.42, 1.0).rotateX(0.75).translate(0, 3.0, -2.2)),
    stripUV(new THREE.ConeGeometry(0.08, 0.34, 5).translate(0.12, 3.45, -1.85)),
    stripUV(new THREE.ConeGeometry(0.08, 0.34, 5).translate(-0.12, 3.45, -1.85)),
    limb([0.28, 1.8, -0.9], [0.3, 0.15, -1.0], 0.13),
    limb([-0.28, 1.8, -0.9], [-0.35, 0.9, -1.45], 0.13),
    limb([-0.35, 0.9, -1.45], [-0.3, 0.55, -1.2], 0.11),
    limb([0.28, 1.8, 0.95], [0.3, 0.15, 1.1], 0.14),
    limb([-0.28, 1.8, 0.95], [-0.3, 0.15, 0.9], 0.14),
    limb([0, 2.3, 1.45], [0, 1.0, 1.9], 0.1),
  ];
  const horse = new THREE.Mesh(mergeGeometries(parts), black);
  horse.position.y = 3.0;
  horse.scale.setScalar(2.1);
  horse.castShadow = true;
  g.add(horse);
  scene.add(g);
  world.landmarks.kala = g;
}

function buildRajabai(scene, world) {
  const g = new THREE.Group();
  g.position.set(-112, 0, -392);
  const stone = glowMaterial('#cfae7f', '#ffb15e', 0.3, { roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: '#7d6446', roughness: 0.9 });
  const fac = facadeMaterial({ color: '#d4b58a', cellW: 3, cellH: 3.6, lit: 0.5 });
  // the library hall
  const lib = new THREE.Mesh(new THREE.BoxGeometry(15, 14, 56).translate(0, 7, 0), fac);
  lib.castShadow = lib.receiveShadow = true; g.add(lib);
  const rf = new THREE.Shape([new THREE.Vector2(-8, 0), new THREE.Vector2(8, 0), new THREE.Vector2(0, 7)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(rf, { depth: 57, bevelEnabled: false }).translate(0, 14, -28.5), new THREE.MeshStandardMaterial({ color: '#8f5a43', roughness: 0.9 }));
  g.add(roof);
  // tower stages
  const stage = (w, h, y, mat = stone) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  stage(12, 22, 0); stage(10.2, 14, 22); stage(9.4, 9.5, 36);
  // pointed windows / slits
  for (const [y, w] of [[25, 10.25], [12, 12.05]]) for (const r of [0, 1, 2, 3]) for (const off of [-2.4, 0, 2.4]) {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6, 0.2), dark);
    const a = (r * Math.PI) / 2;
    sl.position.set(Math.sin(a) * (w / 2) + Math.cos(a) * off, y + 3, Math.cos(a) * (w / 2) - Math.sin(a) * off);
    sl.rotation.y = a; g.add(sl);
  }
  // clock faces
  const faceMat = glowMaterial('#f6efe0', '#ffe9b8', 1.4, { roughness: 0.5 });
  for (let r = 0; r < 4; r++) {
    const a = (r * Math.PI) / 2;
    const f = new THREE.Mesh(new THREE.CircleGeometry(2.8, 28), faceMat);
    f.position.set(Math.sin(a) * 4.75, 40.8, Math.cos(a) * 4.75); f.rotation.y = a; g.add(f);
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.05).translate(0, 0.8, 0), dark);
    h1.position.copy(f.position).addScaledVector(new V3(Math.sin(a), 0, Math.cos(a)), 0.05); h1.rotation.set(0, a, 0.9); g.add(h1);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.05).translate(0, 1.1, 0), dark);
    h2.position.copy(h1.position); h2.rotation.set(0, a, -0.2); g.add(h2);
  }
  // octagonal lantern, pinnacles, spire
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.6, 9, 8).translate(0, 4.5, 0), stone); lan.position.y = 45.5; g.add(lan);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.0, 17, 8).translate(0, 8.5, 0), stone); spire.position.y = 54.5; g.add(spire);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.3, 3, 6).translate(0, 1.5, 0), dark); fin.position.y = 71.3; g.add(fin);
  const pin = new THREE.ConeGeometry(0.55, 4.5, 6).translate(0, 2.25, 0);
  for (const [y, w] of [[22, 12], [36, 10.2], [45.5, 9.4]]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(pin, stone); p.position.set((sx * w) / 2, y, (sz * w) / 2); g.add(p);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  world.landmarks.rajabai = g;

  // Bombay High Court — long gothic block with steep roof
  const hc = new THREE.Group();
  hc.position.set(-116, 0, -450);
  const hb = new THREE.Mesh(new THREE.BoxGeometry(13, 16, 40).translate(0, 8, 0), facadeMaterial({ color: '#b9a48b', cellW: 3, cellH: 3.8, lit: 0.45 }));
  hb.castShadow = hb.receiveShadow = true; hc.add(hb);
  const hr = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-7, 0), new THREE.Vector2(7, 0), new THREE.Vector2(0, 8)]), { depth: 41, bevelEnabled: false }).translate(0, 16, -20.5), new THREE.MeshStandardMaterial({ color: '#6d4b3f', roughness: 0.9 }));
  hc.add(hr);
  for (const z of [-14, 0, 14]) { const sp = new THREE.Mesh(new THREE.ConeGeometry(1.4, 9, 6).translate(0, 4.5, 0), stone); sp.position.set(6.8, 16, z); hc.add(sp); }
  scene.add(hc);
}

function buildFlora(scene, world) {
  const g = new THREE.Group();
  g.position.set(-100, 0, -505);
  const stone = new THREE.MeshStandardMaterial({ color: '#d7cdbd', roughness: 0.7 });
  const white = glowMaterial('#f4f1ea', '#fff4dc', 0.6, { roughness: 0.5 });
  const water = new THREE.MeshStandardMaterial({ color: '#7fb6c4', roughness: 0.15, metalness: 0.1 });
  const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(7.6, 7.8, 1.0, 32).translate(0, 0.5, 0), stone, 0);
  add(new THREE.CylinderGeometry(7.0, 7.0, 0.2, 32), water, 0.9);
  add(new THREE.CylinderGeometry(1.6, 2.2, 5, 12).translate(0, 2.5, 0), stone, 0);
  add(new THREE.CylinderGeometry(3.8, 1.4, 1.1, 16).translate(0, 0.55, 0), stone, 5);
  add(new THREE.CylinderGeometry(3.6, 3.6, 0.1, 16), water, 6.05);
  add(new THREE.CylinderGeometry(0.9, 1.2, 2.6, 10).translate(0, 1.3, 0), stone, 6.1);
  add(new THREE.CapsuleGeometry(0.5, 1.4, 4, 8).translate(0, 1.2, 0), white, 8.7);
  add(new THREE.SphereGeometry(0.34, 10, 8), white, 11.1);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    const f = add(new THREE.CapsuleGeometry(0.35, 0.8, 3, 6).translate(0, 0.75, 0), white, 1.0);
    f.position.x = Math.cos(a) * 2.6; f.position.z = Math.sin(a) * 2.6;
  }
  scene.add(g);
  world.landmarks.flora = g;
}

// ground surfaces: 0 asphalt, 1 paver footpath, 2 stone slabs, 3 plain (sand, grass, paint)
function groundMaterial(kind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 0 ? 0.9 : 0.95 });
  m.onBeforeCompile = (sh) => {
    addFogUniforms(sh);
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW; uniform sampler2D uNoise;\nfloat gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 n1 = texture2D(uNoise, vGW.xz * 0.21);
        vec4 n2 = texture2D(uNoise, vGW.xz * 0.019);
        diffuseColor.rgb *= 0.86 + 0.28 * n2.g;
        float gWet = 0.0, gPud = 0.0;
        #if ${kind} == 0
          diffuseColor.rgb *= 0.78 + 0.42 * n1.r;
          diffuseColor.rgb *= mix(1.0, 0.55, (1.0 - n1.b) * 0.9);
          // after the rain: dark, glossy asphalt with standing puddles
          float pud = smoothstep(0.52, 0.66, n2.g * 0.8 + n1.g * 0.3);
          gPud = pud; gWet = 0.7 + 0.3 * pud;
          diffuseColor.rgb *= mix(1.0, 0.55, gWet);
        #elif ${kind} == 1
          vec2 q = vGW.xz / vec2(0.45, 0.22); q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5;
          vec2 fq = fract(q); float lod = smoothstep(0.15, 0.5, fwidth(q.x));
          float joint = mix(step(0.07, fq.x) * step(0.12, fq.y), 0.85, lod);
          diffuseColor.rgb *= mix(0.7, 1.0, joint) * mix(0.9 + 0.2 * gh(floor(q)), 1.0, lod) * (0.85 + 0.25 * n1.r);
        #elif ${kind} == 2
          vec2 q = vGW.xz / 1.3; vec2 fq = fract(q); float lod = smoothstep(0.15, 0.5, fwidth(q.x));
          float joint = mix(step(0.03, fq.x) * step(0.03, fq.y), 0.95, lod);
          diffuseColor.rgb *= mix(0.78, 1.0, joint) * mix(0.92 + 0.14 * gh(floor(q)), 1.0, lod) * (0.88 + 0.2 * n1.r);
        #else
          diffuseColor.rgb *= 0.88 + 0.22 * n1.r;
        #endif
        #if ${kind} == 1 || ${kind} == 2
          // monsoon-damp paving: a dull sheen everywhere, standing water in the low spots
          gPud = smoothstep(0.5, 0.68, n2.g * 0.8 + n1.g * 0.3);
          gWet = 0.5 + 0.5 * gPud;
          diffuseColor.rgb *= mix(1.0, 0.68, gWet);
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // damp asphalt is satin, only the puddles turn to mirror
        roughnessFactor = mix(roughnessFactor, mix(0.26, 0.05, gPud), gWet);`);
  };
  m.customProgramCacheKey = () => 'ground-' + kind;
  return m;
}
