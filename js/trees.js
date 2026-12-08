// Leafy trees: rain trees and gulmohars built from alpha-textured leaf clusters whose normals point
// out of the canopy (so they light like a soft ball of leaves), and palms with arching fronds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function leafTexture(flowers) {
  const N = 256;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const r = rnd(flowers ? 17 : 5);
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * N * 0.44;
    const x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.9;
    const s = 5 + r() * 8;
    const shade = 0.42 + r() * 0.58;
    const bloom = flowers && r() < 0.3;
    g.fillStyle = bloom
      ? `rgb(${Math.round(225 * shade + 25)},${Math.round(80 * shade)},${Math.round(30 * shade)})`
      : `rgb(${Math.round(44 * shade)},${Math.round(70 * shade)},${Math.round(34 * shade)})`;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI);
    g.beginPath(); g.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // a few twigs
  g.strokeStyle = 'rgba(60,45,30,0.9)'; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(N / 2, N / 2); g.lineTo(N / 2 + (r() - 0.5) * N * 0.7, N / 2 + (r() - 0.5) * N * 0.7); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function frondTexture() {
  const W = 64, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.strokeStyle = '#5b5232'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  for (let y = 8; y < H; y += 5) {
    const k = 1 - y / H;
    const len = (W / 2 - 2) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, (y / H) * 1.1)));
    for (const sd of [-1, 1]) {
      const sh = 0.6 + Math.random() * 0.4;
      g.strokeStyle = `rgb(${Math.round(60 * sh)},${Math.round(80 * sh)},${Math.round(38 * sh)})`;
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W / 2 + sd * len, y + 10 + k * 6); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a canopy of leaf cards with outward normals
function canopy(R, cards, rx, ry, cy, size) {
  const pos = [], nrm = [], uv = [], idx = [];
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < cards; i++) {
    // points biased to the shell of an oblate ellipsoid
    const th = R() * Math.PI * 2, ph = Math.acos(1 - 2 * Math.pow(R(), 0.8)) * 0.85;
    const rr = 0.55 + 0.45 * Math.sqrt(R());
    const c = new THREE.Vector3(Math.sin(ph) * Math.cos(th) * rx * rr, Math.cos(ph) * ry * rr, Math.sin(ph) * Math.sin(th) * rx * rr);
    if (c.y < -ry * 0.3) c.y *= 0.4;
    const s = size * (0.75 + R() * 0.5);
    q.setFromEuler(e.set(R() * 6.28, R() * 6.28, R() * 6.28));
    a.set(s / 2, 0, 0).applyQuaternion(q); b.set(0, s / 2, 0).applyQuaternion(q);
    n.copy(c).multiply(new THREE.Vector3(1 / rx, 1.4 / ry, 1 / rx)).normalize();
    const base = pos.length / 3;
    for (const [i0, j0] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.copy(c).addScaledVector(a, i0).addScaledVector(b, j0);
      pos.push(v.x, v.y + cy, v.z); nrm.push(n.x, n.y, n.z); uv.push((i0 + 1) / 2, (j0 + 1) / 2);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const noUV = (g) => { g = g.index ? g.toNonIndexed() : g; return g; };

function branchGeo(R, n, y0, y1, reach) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.6;
    const from = new THREE.Vector3(0, y0, 0), to = new THREE.Vector3(Math.cos(a) * reach, y1 + R() * 0.8, Math.sin(a) * reach);
    const len = from.distanceTo(to);
    const g = new THREE.CylinderGeometry(0.09, 0.17, len, 5).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    g.translate(from.x, from.y, from.z);
    parts.push(noUV(g));
  }
  return parts;
}

// trees: [x, y, z, kind (0 rain tree, 1 gulmohar, 2 palm), scale]
export function buildLeafyTrees(scene, trees, seed = 11) {
  const R = rnd(seed);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  const bark = new THREE.MeshStandardMaterial({ color: '#3e3732', roughness: 1 });
  const out = {};

  const broad = trees.filter((t) => t[3] < 2);
  if (broad.length) {
    const trunk = mergeGeometries([
      noUV(new THREE.CylinderGeometry(0.24, 0.38, 3.6, 7).translate(0, 1.8, 0)),
      ...branchGeo(R, 5, 3.2, 5.0, 2.6),
    ]);
    const tm = new THREE.InstancedMesh(trunk, bark, broad.length);
    const leafMats = [false, true].map((fl) => new THREE.MeshStandardMaterial({ map: leafTexture(fl), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }));
    const geos = [canopy(R, 46, 4.0, 1.9, 5.3, 2.7), canopy(R, 46, 3.6, 2.1, 5.4, 2.6)];
    const groups = [[], [], [], []];
    broad.forEach((t, i) => groups[(t[3] === 1 ? 2 : 0) + (i & 1)].push(t));
    broad.forEach(([x, y, z, k, s], i) => {
      q.setFromEuler(e.set(0, R() * 6.28, 0));
      m4.compose(pv.set(x, y, z), q, sc.set(s, s * (0.9 + R() * 0.2), s));
      tm.setMatrixAt(i, m4);
    });
    tm.castShadow = true;
    scene.add(tm);
    const greens = ['#ffffff', '#dfe8d6', '#c9d4c2', '#eef0e4', '#b9c2b0'];
    groups.forEach((list, gi) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[gi & 1], leafMats[gi >> 1], list.length);
      list.forEach(([x, y, z, k, s], i) => {
        q.setFromEuler(e.set(0, R() * 6.28, 0));
        m4.compose(pv.set(x, y, z), q, sc.set(s, s * (0.9 + R() * 0.2), s));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, col.set(greens[Math.floor(R() * greens.length)]));
      });
      im.castShadow = true; im.receiveShadow = true;
      scene.add(im);
    });
  }

  const palms = trees.filter((t) => t[3] === 2);
  if (palms.length) {
    // gently curved trunk
    const trunkParts = [];
    for (let k = 0; k < 6; k++) {
      const y0 = k * 1.3, lean = (y) => 0.012 * y * y;
      const g = new THREE.CylinderGeometry(0.2 - k * 0.012, 0.23 - k * 0.012, 1.34, 7).translate(0, y0 + 0.67, 0);
      g.translate(lean(y0 + 0.65), 0, 0);
      trunkParts.push(noUV(g));
    }
    const top = new THREE.Vector3(0.012 * 7.8 * 7.8, 7.8, 0);
    const pos = [], nrm = [], uv = [], idx = [];
    const nf = 13;
    for (let f = 0; f < nf; f++) {
      const az = (f / nf) * Math.PI * 2 + R() * 0.3;
      const lift = 0.5 - R() * 1.0, len = 3.6 + R() * 1.0, w = 0.8;
      const dir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), side = new THREE.Vector3(-dir.z, 0, dir.x);
      const segs = 5, base = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const p = top.clone().addScaledVector(dir, t * len);
        p.y += lift * t * len * 0.6 - t * t * len * 0.75;
        const ww = w * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.08));
        for (const sd of [-1, 1]) {
          const q2 = p.clone().addScaledVector(side, sd * ww * 0.5);
          q2.y -= 0.12 * Math.abs(sd) * t;
          pos.push(q2.x, q2.y, q2.z); nrm.push(dir.x * 0.3, 1, dir.z * 0.3); uv.push((sd + 1) / 2, t);
        }
        if (i > 0) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx);
    const ptm = new THREE.InstancedMesh(mergeGeometries(trunkParts), new THREE.MeshStandardMaterial({ color: '#6a6259', roughness: 1 }), palms.length);
    const pcm = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }), palms.length);
    palms.forEach(([x, y, z, , s], i) => {
      q.setFromEuler(e.set(0, R() * 6.28, 0));
      m4.compose(pv.set(x, y, z), q, sc.set(s, s, s));
      ptm.setMatrixAt(i, m4); pcm.setMatrixAt(i, m4);
    });
    ptm.castShadow = pcm.castShadow = true;
    scene.add(ptm, pcm);
  }
  return out;
}
