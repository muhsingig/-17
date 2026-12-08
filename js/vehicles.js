import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowMaterial, tint } from './materials.js';

const V3 = THREE.Vector3;

function limbGeo(a, b, r) {
  const A = new V3(...a), B = new V3(...b);
  const geo = new THREE.CapsuleGeometry(r, A.distanceTo(B), 4, 10);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize()));
  geo.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return geo;
}
const clean = (g) => { if (g.index) g = g.toNonIndexed(); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };

// ------------------------------------------------------------------ scooter + rider
// faces -z. ~1.9 units long, rider ~1.75 tall seated.
export function buildRider() {
  const root = new THREE.Group();       // positioned on the route
  const lean = new THREE.Group();       // leans into turns
  root.add(lean);

  const teal = new THREE.MeshStandardMaterial({ color: '#2a8c82', roughness: 0.35, metalness: 0.25 });
  const cream = new THREE.MeshStandardMaterial({ color: '#f1e6cf', roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d1d20', roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d9d9d9', roughness: 0.2, metalness: 0.9 });
  const seat = new THREE.MeshStandardMaterial({ color: '#4a2f22', roughness: 0.8 });
  const head = glowMaterial('#fff7e0', '#ffe7a8', 3.5, { roughness: 0.3 });
  const tail = glowMaterial('#9b1c1c', '#ff2a1a', 3, { roughness: 0.4 });

  const add = (geo, mat, parent = lean) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };

  // body shell
  add(new THREE.SphereGeometry(1, 24, 16).scale(0.36, 0.34, 0.62).translate(0, 0.62, 0.42), teal);
  add(new THREE.SphereGeometry(1, 20, 12).scale(0.3, 0.2, 0.32).translate(0, 0.42, 0.72), teal);
  add(new THREE.BoxGeometry(0.44, 0.08, 0.78).translate(0, 0.32, -0.2), dark);       // floorboard
  add(new THREE.BoxGeometry(0.5, 0.82, 0.1).rotateX(-0.18).translate(0, 0.72, -0.62), teal); // leg shield
  add(new THREE.BoxGeometry(0.46, 0.06, 0.12).rotateX(-0.18).translate(0, 1.14, -0.68), chrome);
  add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.2, 0.2, 0.36).translate(0, 0.36, -0.78), teal); // front mudguard
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8).rotateX(-0.25).translate(0, 0.78, -0.76), chrome); // fork
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 10).rotateX(-0.2).translate(0, 1.18, -0.66), teal); // steering column
  add(new THREE.BoxGeometry(0.74, 0.06, 0.08).translate(0, 1.33, -0.62), chrome);    // handlebar
  add(new THREE.SphereGeometry(0.065, 8, 6).translate(-0.4, 1.33, -0.62), dark);
  add(new THREE.SphereGeometry(0.065, 8, 6).translate(0.4, 1.33, -0.62), dark);
  add(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 16).rotateX(Math.PI / 2).translate(0, 1.32, -0.74), chrome);
  add(new THREE.CircleGeometry(0.085, 16).translate(0, 1.32, -0.785).rotateY(Math.PI).translate(0, 0, -1.57), head).rotation.y = 0;
  add(new THREE.BoxGeometry(0.34, 0.12, 0.62).translate(0, 1.0, 0.36), seat);       // seat
  add(new THREE.BoxGeometry(0.16, 0.06, 0.06).translate(0, 0.66, 1.05), tail);
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 8).rotateX(Math.PI / 2 - 0.2).translate(0.2, 0.3, 0.75), chrome); // exhaust
  add(new THREE.BoxGeometry(0.06, 0.04, 0.5).translate(-0.24, 0.62, 0.45), cream);  // side stripe
  add(new THREE.BoxGeometry(0.06, 0.04, 0.5).translate(0.24, 0.62, 0.45), cream);
  // spare wheel on the back (classic)
  add(new THREE.TorusGeometry(0.17, 0.06, 8, 18).translate(0, 0.78, 1.02), dark);

  const wheels = [];
  for (const z of [-0.78, 0.66]) {
    const w = new THREE.Group();
    w.position.set(0, 0.23, z);
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.065, 10, 22).rotateY(Math.PI / 2), dark);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12).rotateZ(Math.PI / 2), chrome);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.03), chrome);
    tyre.castShadow = true;
    w.add(tyre, hub, spoke);
    lean.add(w);
    wheels.push(w);
  }

  // rider
  const shirt = new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: '#2b3a55', roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: '#8a5d40', roughness: 0.7 });
  const helmet = new THREE.MeshStandardMaterial({ color: '#e7b02b', roughness: 0.35, metalness: 0.1 });
  const visor = new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: 0.1, metalness: 0.6 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.8 });
  const scarf = new THREE.MeshStandardMaterial({ color: '#c8312b', roughness: 0.8 });

  const body = new THREE.Group();
  lean.add(body);
  add(limbGeo([0, 1.12, 0.3], [0, 1.62, 0.16], 0.22), shirt, body);                // torso
  add(limbGeo([-0.14, 1.06, 0.28], [-0.17, 1.1, -0.2], 0.105), pants, body);       // thighs
  add(limbGeo([0.14, 1.06, 0.28], [0.17, 1.1, -0.2], 0.105), pants, body);
  add(limbGeo([-0.17, 1.08, -0.22], [-0.15, 0.48, -0.3], 0.085), pants, body);     // shins
  add(limbGeo([0.17, 1.08, -0.22], [0.15, 0.48, -0.3], 0.085), pants, body);
  add(new THREE.BoxGeometry(0.13, 0.09, 0.28).translate(-0.15, 0.4, -0.36), shoe, body);
  add(new THREE.BoxGeometry(0.13, 0.09, 0.28).translate(0.15, 0.4, -0.36), shoe, body);
  add(limbGeo([-0.25, 1.62, 0.16], [-0.33, 1.4, -0.2], 0.075), shirt, body);       // upper arms
  add(limbGeo([0.25, 1.62, 0.16], [0.33, 1.4, -0.2], 0.075), shirt, body);
  add(limbGeo([-0.33, 1.4, -0.2], [-0.4, 1.34, -0.58], 0.065), skin, body);        // forearms
  add(limbGeo([0.33, 1.4, -0.2], [0.4, 1.34, -0.58], 0.065), skin, body);
  add(new THREE.CylinderGeometry(0.075, 0.09, 0.12, 10).translate(0, 1.79, 0.12), skin, body); // neck
  add(new THREE.TorusGeometry(0.13, 0.05, 8, 16).rotateX(Math.PI / 2).translate(0, 1.76, 0.13), scarf, body);
  const scarfTail = add(new THREE.BoxGeometry(0.1, 0.03, 0.42).translate(0, 0, 0.21), scarf, body);
  scarfTail.position.set(0.06, 1.74, 0.24);
  const headG = new THREE.Group();
  headG.position.set(0, 1.98, 0.08);
  body.add(headG);
  add(new THREE.SphereGeometry(0.17, 16, 12), skin, headG);
  add(new THREE.SphereGeometry(0.205, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(0, 0.03, 0.01), helmet, headG);
  add(new THREE.SphereGeometry(0.208, 16, 10, Math.PI * 0.7, Math.PI * 0.6, Math.PI * 0.32, Math.PI * 0.22).rotateY(Math.PI * 0.5 + Math.PI), visor, headG);
  add(new THREE.BoxGeometry(0.05, 0.03, 0.4).translate(0, 0.21, 0), new THREE.MeshStandardMaterial({ color: '#1d1d20' }), headG);

  // headlight beam
  const spot = new THREE.SpotLight('#ffe3a8', 0, 40, 0.5, 0.6, 1.4);
  spot.position.set(0, 1.32, -0.8);
  spot.target.position.set(0, 0, -12);
  lean.add(spot, spot.target);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });

  let wheelA = 0;
  return {
    root, lean, body, headG, wheels, spot, scarfTail,
    update(dt, speed, leanAmt, night, t) {
      wheelA += (speed * dt) / 0.23;
      for (const w of wheels) w.rotation.x = -wheelA;
      lean.rotation.z = leanAmt;
      body.rotation.x = -Math.min(0.12, Math.abs(speed) * 0.003);
      headG.rotation.y = Math.sin(t * 0.6) * 0.12 * (1 - Math.min(1, Math.abs(speed) / 8));
      scarfTail.rotation.x = 0.4 + Math.sin(t * 14) * 0.12 * Math.min(1, Math.abs(speed) / 10) - Math.min(0.5, Math.abs(speed) * 0.02);
      scarfTail.rotation.y = Math.sin(t * 9) * 0.2;
      spot.intensity = night * 60;
      // idle putter
      lean.position.y = Math.sin(t * 40) * 0.004 * (speed === 0 ? 1 : 0.4);
    },
  };
}

// ------------------------------------------------------------------ vehicle bodies from side profiles
// Profiles are drawn side-on: u from the rear bumper to the front, y up. Width is extruded and bevelled
// so every edge is rounded. Output faces -z (front), x across, like everything else.
function profileBody(pts, width, bevel = 0.08) {
  const sh = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)));
  const depth = width - bevel * 2.4;
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel * 1.2, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const toCar = (g, len) => clean(g).translate(-len / 2, 0, 0).rotateY(Math.PI / 2);
function colourBy(g, fn) {
  const pos = g.attributes.position, n = pos.count, arr = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.set(fn(pos.getX(i), pos.getY(i), pos.getZ(i))); arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
// a flat pane hugging the profile between two points, pushed out along its normal
function pane(u0, y0, u1, y1, width, col, out = 0.025) {
  const du = u1 - u0, dy = y1 - y0, L = Math.hypot(du, dy);
  const g = new THREE.BoxGeometry(L, 0.02, width).rotateZ(Math.atan2(dy, du));
  const nx = -dy / L, ny = du / L;
  g.translate((u0 + u1) / 2 + nx * out, (y0 + y1) / 2 + ny * out, 0);
  return tint(g, col);
}
// side windows (both sides) as flat shapes
function sideGlass(poly, halfW, col) {
  const sh = new THREE.Shape(poly.map(([u, y]) => new THREE.Vector2(u, y)));
  const a = new THREE.ShapeGeometry(sh).translate(0, 0, halfW + 0.012);
  const b = new THREE.ShapeGeometry(sh).rotateY(Math.PI).translate(0, 0, -halfW - 0.012);
  // ShapeGeometry rotated by PI mirrors u; flip it back
  b.scale(-1, 1, 1); b.index && b.index.array.reverse();
  return [tint(a, col), tint(b, col)];
}
function wheels(us, halfW, r, w) {
  const out = [];
  for (const u of us) for (const z of [-halfW, halfW]) {
    out.push(tint(new THREE.CylinderGeometry(r, r, w, 16).rotateX(Math.PI / 2).translate(u, r, z), '#151515'));
    out.push(tint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.04, 12).rotateX(Math.PI / 2).translate(u, r, z), '#b9b9b9'));
  }
  return out;
}

// Premier Padmini kaali-peeli: black body, yellow roof
export function taxiGeometry() {
  const L = 4.0, W = 1.62, glass = '#1c2228';
  const body = profileBody([[0.03, 0.34], [0, 0.58], [0.05, 0.86], [0.18, 0.95], [1.05, 0.98], [1.22, 1.0], [1.52, 1.38], [1.75, 1.46], [2.6, 1.47], [2.8, 1.42], [3.08, 1.01], [3.88, 0.95], [3.99, 0.8], [4.0, 0.6], [3.97, 0.34]], W);
  colourBy(body, (x, y) => (y > 1.34 ? '#f2c230' : '#121214'));
  const p = [
    body,
    pane(1.22, 1.0, 1.52, 1.38, 1.34, glass), pane(2.8, 1.42, 3.08, 1.01, 1.36, glass),
    ...sideGlass([[1.3, 1.02], [1.56, 1.35], [2.62, 1.37], [2.95, 1.03]], W / 2 - 0.02, glass),
    tint(new THREE.BoxGeometry(0.09, 0.36, W + 0.02).translate(2.12, 1.19, 0), '#121214'),
    tint(new THREE.BoxGeometry(0.14, 0.13, W + 0.06).translate(4.0, 0.42, 0), '#d6d6d6'),
    tint(new THREE.BoxGeometry(0.14, 0.13, W + 0.06).translate(0.0, 0.42, 0), '#d6d6d6'),
    tint(new THREE.BoxGeometry(0.05, 0.22, 0.9).translate(4.02, 0.68, 0), '#c9c9c9'),
    tint(new THREE.BoxGeometry(0.34, 0.16, 0.62).translate(2.2, 1.55, 0), '#f2c230'),
    tint(new THREE.BoxGeometry(0.02, 0.06, W + 0.01).translate(2.2, 0.75, 0), '#2a2a2c'),
    tint(new THREE.BoxGeometry(0.06, 0.12, 0.3).translate(0.0, 0.82, 0.55), '#a0141a'),
    tint(new THREE.BoxGeometry(0.06, 0.12, 0.3).translate(0.0, 0.82, -0.55), '#a0141a'),
    ...wheels([0.8, 3.2], W / 2 - 0.08, 0.3, 0.2),
  ];
  return toCar(mergeGeometries(p.map(clean)), L);
}
export function taxiLightsGeometry() {
  const p = [];
  for (const x of [-0.56, 0.56]) p.push(new THREE.CircleGeometry(0.11, 12).rotateY(Math.PI).translate(x, 0.72, -2.03));
  return mergeGeometries(p.map(clean));
}
// small private hatchback (instance colour paints the body)
export function carGeometry() {
  const L = 3.65, W = 1.56, glass = '#141a20';
  const body = profileBody([[0.02, 0.34], [0, 0.72], [0.04, 1.05], [0.14, 1.22], [0.42, 1.47], [2.0, 1.49], [2.52, 1.02], [3.5, 0.88], [3.63, 0.72], [3.64, 0.5], [3.6, 0.34]], W);
  colourBy(body, () => '#ffffff');
  const p = [
    body,
    pane(0.14, 1.22, 0.42, 1.47, 1.3, glass), pane(2.0, 1.49, 2.52, 1.02, 1.36, glass),
    ...sideGlass([[0.36, 1.05], [0.52, 1.38], [1.96, 1.4], [2.38, 1.05]], W / 2 - 0.02, glass),
    tint(new THREE.BoxGeometry(0.08, 0.36, W + 0.01).translate(1.3, 1.21, 0), '#1a1a1a'),
    tint(new THREE.BoxGeometry(0.12, 0.16, W + 0.04).translate(3.64, 0.42, 0), '#2a2a2c'),
    tint(new THREE.BoxGeometry(0.12, 0.16, W + 0.04).translate(0.0, 0.42, 0), '#2a2a2c'),
    tint(new THREE.BoxGeometry(0.05, 0.12, 0.34).translate(0.0, 0.9, 0.52), '#a0141a'),
    tint(new THREE.BoxGeometry(0.05, 0.12, 0.34).translate(0.0, 0.9, -0.52), '#a0141a'),
    ...wheels([0.7, 2.95], W / 2 - 0.08, 0.29, 0.19),
  ];
  return toCar(mergeGeometries(p.map(clean)), L);
}
export function carLightsGeometry() {
  const p = [];
  for (const x of [-0.55, 0.55]) p.push(new THREE.PlaneGeometry(0.3, 0.12).rotateY(Math.PI).translate(x, 0.78, -1.85));
  return mergeGeometries(p.map(clean));
}
// BEST double-decker
export function busGeometry() {
  const L = 10.4, W = 2.5, red = '#c22a24', glass = '#1b2229', cream = '#efe6d2';
  const body = profileBody([[0, 0.45], [0, 3.95], [0.15, 4.25], [0.45, 4.35], [9.95, 4.35], [10.3, 4.2], [10.4, 3.9], [10.42, 0.45]], W, 0.16);
  colourBy(body, () => red);
  const hw = W / 2 + 0.02;
  const p = [body];
  for (const [u0, u1, y0, y1] of [[1.0, 8.2, 1.35, 2.25], [0.35, 10.0, 2.85, 3.8]]) {
    for (const z of [-hw, hw]) p.push(tint(new THREE.BoxGeometry(u1 - u0, y1 - y0, 0.02).translate((u0 + u1) / 2, (y0 + y1) / 2, z), glass));
    // window pillars
    for (let u = u0 + 1.2; u < u1 - 0.3; u += 1.2) for (const z of [-hw - 0.01, hw + 0.01]) p.push(tint(new THREE.BoxGeometry(0.12, y1 - y0, 0.02).translate(u, (y0 + y1) / 2, z), red));
  }
  p.push(tint(new THREE.BoxGeometry(L + 0.06, 0.22, W + 0.06).translate(L / 2, 2.5, 0), cream));
  p.push(tint(new THREE.BoxGeometry(L + 0.04, 0.1, W + 0.05).translate(L / 2, 0.62, 0), '#3a1210'));
  p.push(tint(new THREE.BoxGeometry(0.02, 1.25, 2.2).translate(L + 0.03, 1.65, 0), glass));
  p.push(tint(new THREE.BoxGeometry(0.02, 0.95, 2.2).translate(L + 0.03, 3.3, 0), glass));
  p.push(tint(new THREE.BoxGeometry(0.03, 0.34, 1.7).translate(L + 0.04, 4.02, 0), '#121212'));
  p.push(tint(new THREE.BoxGeometry(1.0, 1.9, 0.02).translate(9.0, 1.45, -hw - 0.005), '#20262c'));
  p.push(tint(new THREE.BoxGeometry(0.03, 0.2, 2.3).translate(L + 0.05, 0.62, 0), '#bcbcbc'));
  p.push(...wheels([2.1, 8.3], W / 2 - 0.12, 0.52, 0.32));
  return toCar(mergeGeometries(p.map(clean)), L);
}
export function busLightsGeometry() {
  const p = [];
  for (const x of [-0.9, 0.9]) p.push(new THREE.CircleGeometry(0.15, 12).rotateY(Math.PI).translate(x, 0.95, -5.25));
  p.push(new THREE.PlaneGeometry(1.6, 0.28).rotateY(Math.PI).translate(0, 4.02, -5.26));
  return mergeGeometries(p.map(clean));
}
// a parked scooter or motorbike
export function bikeGeometry() {
  const p = [
    tint(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12).rotateZ(Math.PI / 2).translate(0, 0.24, -0.62), '#141414'),
    tint(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12).rotateZ(Math.PI / 2).translate(0, 0.24, 0.6), '#141414'),
    tint(new THREE.BoxGeometry(0.3, 0.42, 0.9).translate(0, 0.6, 0.15), '#ffffff'),
    tint(new THREE.BoxGeometry(0.28, 0.12, 0.6).translate(0, 0.86, 0.25), '#1d1d1d'),
    tint(new THREE.BoxGeometry(0.34, 0.7, 0.12).rotateX(-0.2).translate(0, 0.7, -0.5), '#ffffff'),
    tint(new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, 1.12, -0.6), '#2a2a2a'),
  ];
  return mergeGeometries(p.map(clean));
}

export function buildTraffic(scene, route) {
  const S = { p: new V3(), t: new V3(), left: new V3() };
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
  const lightMat = glowMaterial('#fff4d6', '#ffe2a0', 4, { roughness: 0.3 });
  const segs = [
    [route.nearest(0, 12) + 30, route.sRoadEnd - 10],
    [route.sLand + 10, route.L - 18],
  ];
  const cars = [];
  const R = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  segs.forEach(([a, b], si) => {
    const n = Math.floor((b - a) / (si ? 34 : 46));
    for (let i = 0; i < n; i++) { const r = R(); cars.push({ seg: si, s: a + R() * (b - a), v: 9 + R() * 6, bus: r < 0.18, car: r >= 0.18 && r < 0.5, lane: 3.4 + (si ? (R() < 0.5 ? 0 : 3.6) : 0) }); }
  });
  const taxis = cars.filter((c) => !c.bus && !c.car), buses = cars.filter((c) => c.bus), privs = cars.filter((c) => c.car);
  const tB = new THREE.InstancedMesh(taxiGeometry(), bodyMat, taxis.length);
  const tL = new THREE.InstancedMesh(taxiLightsGeometry(), lightMat, taxis.length);
  const bB = new THREE.InstancedMesh(busGeometry(), bodyMat, buses.length);
  const bL = new THREE.InstancedMesh(busLightsGeometry(), lightMat, buses.length);
  const cB = new THREE.InstancedMesh(carGeometry(), bodyMat, Math.max(1, privs.length));
  const cL = new THREE.InstancedMesh(carLightsGeometry(), lightMat, Math.max(1, privs.length));
  const paints = ['#f2f2ee', '#b9bcc0', '#8a1c1c', '#26467a', '#e8e4da', '#3c3f44', '#7d8b6a'];
  privs.forEach((c, i) => cB.setColorAt(i, new THREE.Color(paints[Math.floor(R() * paints.length)])));
  const white = new THREE.Color('#ffffff');
  taxis.forEach((c, i) => tB.setColorAt(i, white)); buses.forEach((c, i) => bB.setColorAt(i, white));
  for (const m of [tB, bB, cB]) { m.castShadow = true; m.frustumCulled = false; }
  tL.frustumCulled = bL.frustumCulled = cL.frustumCulled = false;
  scene.add(tB, tL, bB, bL, cB, cL);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), pos = new V3(), one = new V3(1, 1, 1);
  return {
    cars,
    update(dt, riderS) {
      let ti = 0, bi = 0, ci = 0;
      for (const c of cars) {
        const [a, b] = segs[c.seg];
        c.s -= c.v * dt;
        if (c.s < a) c.s = b - (a - c.s);
        route.sample(c.s, S);
        pos.set(S.p.x - S.left.x * c.lane, 0, S.p.z - S.left.z * c.lane);
        q.setFromAxisAngle(up, Math.atan2(S.t.x, S.t.z));
        m4.compose(pos, q, one);
        if (c.bus) { bB.setMatrixAt(bi, m4); bL.setMatrixAt(bi, m4); bi++; }
        else if (c.car) { cB.setMatrixAt(ci, m4); cL.setMatrixAt(ci, m4); ci++; }
        else { tB.setMatrixAt(ti, m4); tL.setMatrixAt(ti, m4); ti++; }
      }
      tB.instanceMatrix.needsUpdate = tL.instanceMatrix.needsUpdate = true;
      bB.instanceMatrix.needsUpdate = bL.instanceMatrix.needsUpdate = true;
      cB.instanceMatrix.needsUpdate = cL.instanceMatrix.needsUpdate = true;
    },
  };
}
