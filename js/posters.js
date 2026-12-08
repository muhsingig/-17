// Project posters: drawn on canvas, hung in the monsoon clouds as 3D panels.
import * as THREE from 'three';

const W = 640, H = 960;
const SERIF = '"Instrument Serif", Georgia, serif';
const MONO = '"DM Mono", ui-monospace, monospace';

function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

const ART = {
  mehernosh(g, p) {
    const [bg, red, ink] = p.palette;
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // checked tablecloth in perspective
    const top = 560;
    for (let r = 0; r < 12; r++) {
      const y0 = top + Math.pow(r / 12, 1.6) * (H - top), y1 = top + Math.pow((r + 1) / 12, 1.6) * (H - top);
      for (let c = -10; c < 10; c++) {
        if ((r + c) % 2 === 0) continue;
        const sx0 = W / 2 + c * (18 + r * 9), sx1 = W / 2 + (c + 1) * (18 + r * 9);
        const sx2 = W / 2 + (c + 1) * (18 + (r + 1) * 9), sx3 = W / 2 + c * (18 + (r + 1) * 9);
        g.fillStyle = red;
        g.beginPath(); g.moveTo(sx0, y0); g.lineTo(sx1, y0); g.lineTo(sx2, y1); g.lineTo(sx3, y1); g.fill();
      }
    }
    // saucer + chai glass
    g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(W / 2, 600, 150, 34, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#c98a4b';
    g.beginPath(); g.moveTo(W / 2 - 70, 420); g.lineTo(W / 2 + 70, 420); g.lineTo(W / 2 + 54, 596); g.lineTo(W / 2 - 54, 596); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(W / 2 - 52, 430, 14, 150);
    g.strokeStyle = ink; g.lineWidth = 3;
    g.beginPath(); g.moveTo(W / 2 - 70, 420); g.lineTo(W / 2 + 70, 420); g.lineTo(W / 2 + 54, 596); g.lineTo(W / 2 - 54, 596); g.closePath(); g.stroke();
    // steam
    g.lineWidth = 4; g.strokeStyle = 'rgba(43,38,34,0.5)';
    for (const dx of [-30, 0, 30]) {
      g.beginPath(); g.moveTo(W / 2 + dx, 400);
      g.bezierCurveTo(W / 2 + dx - 30, 360, W / 2 + dx + 30, 330, W / 2 + dx, 290);
      g.stroke();
    }
    // bentwood chair arcs
    g.strokeStyle = ink; g.lineWidth = 5;
    g.beginPath(); g.arc(W / 2, 250, 120, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.beginPath(); g.arc(W / 2, 250, 95, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    return ink;
  },
  'kaali-peeli'(g, p) {
    const [yel, blk, cream] = p.palette;
    g.fillStyle = blk; g.fillRect(0, 0, W, H);
    g.fillStyle = yel;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 380); g.lineTo(0, 560); g.closePath(); g.fill();
    g.fillStyle = blk; g.font = `700 330px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText('Kp', W / 2 - 10, 420);
    // painted door numbers
    g.fillStyle = yel; g.font = `400 64px ${MONO}`;
    g.fillText('MH · 01 · 7311', W / 2, 700);
    // chequer strip
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? yel : cream; g.fillRect(i * 40, 600, 40, 20); g.fillStyle = i % 2 ? cream : yel; g.fillRect(i * 40, 620, 40, 20); }
    return cream;
  },
  'deco-ledger'(g, p) {
    const [mint, coral, deep] = p.palette;
    g.fillStyle = mint; g.fillRect(0, 0, W, H);
    // sunburst
    g.save(); g.translate(W / 2, 470);
    for (let i = 0; i < 19; i++) {
      const a = Math.PI + (i / 18) * Math.PI;
      g.strokeStyle = i % 2 ? coral : 'rgba(47,74,68,0.4)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); g.lineTo(Math.cos(a) * 300, Math.sin(a) * 300); g.stroke();
    }
    g.fillStyle = coral; g.beginPath(); g.arc(0, 0, 58, Math.PI, 0); g.fill();
    g.restore();
    // facades
    const fac = ['#f1e4c8', '#efcbb8', '#c6d9e2', '#f2da9f', '#ead2da'];
    let x = 20; const r = rnd(4);
    while (x < W - 20) {
      const w = 90 + r() * 50, h = 200 + r() * 180;
      g.fillStyle = fac[Math.floor(r() * fac.length)];
      const y = 790 - h;
      g.beginPath(); g.moveTo(x, 790); g.lineTo(x, y + 30); g.quadraticCurveTo(x, y, x + 30, y); g.lineTo(x + w, y); g.lineTo(x + w, 790); g.fill();
      g.fillStyle = deep;
      for (let fy = y + 30; fy < 770; fy += 34) g.fillRect(x + 12, fy, w - 24, 4);
      x += w + 8;
    }
    g.fillStyle = deep; g.fillRect(0, 790, W, H - 790);
    return mint;
  },
  dabba(g, p) {
    const [navy, cream, orange] = p.palette;
    g.fillStyle = navy; g.fillRect(0, 0, W, H);
    const r = rnd(9);
    const nodes = Array.from({ length: 26 }, () => [40 + r() * (W - 80), 60 + r() * 620]);
    g.strokeStyle = 'rgba(246,239,224,0.35)'; g.lineWidth = 2;
    nodes.forEach((a, i) => { for (let k = 1; k <= 2; k++) { const b = nodes[(i + k * 5) % nodes.length]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } });
    // the railway spine
    g.strokeStyle = cream; g.lineWidth = 6;
    g.beginPath(); g.moveTo(80, 700); g.bezierCurveTo(200, 500, 380, 420, 560, 80); g.stroke();
    nodes.forEach(([x, y]) => { g.fillStyle = cream; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); });
    for (let i = 0; i < 40; i++) { const [x, y] = nodes[Math.floor(r() * nodes.length)]; g.fillStyle = orange; g.beginPath(); g.arc(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30, 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = orange; g.font = `400 44px ${MONO}`; g.textAlign = 'left';
    g.fillText('4,000 / day', 40, 770);
    return cream;
  },
  'high-tide'(g, p) {
    const [deep, aqua, cream] = p.palette;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1b6c8a'); gr.addColorStop(1, deep);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 16; k++) {
      g.strokeStyle = k % 3 ? 'rgba(127,209,216,0.55)' : cream; g.lineWidth = k % 3 ? 2 : 4;
      g.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = 200 + k * 34 + Math.sin(x * 0.018 + k * 0.7) * (26 - k) + Math.sin(x * 0.05 + k) * 6;
        x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = cream; g.font = `400 210px ${SERIF}`; g.textAlign = 'left';
    g.fillText('4.8m', 34, 190);
    return cream;
  },
  banganga(g, p) {
    const [violet, peach, cream] = p.palette;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, violet); gr.addColorStop(1, '#6b4a78');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // temple shikhara
    g.fillStyle = peach;
    g.beginPath(); g.moveTo(W / 2 - 70, 330); g.quadraticCurveTo(W / 2 - 50, 160, W / 2, 110); g.quadraticCurveTo(W / 2 + 50, 160, W / 2 + 70, 330); g.fill();
    g.fillRect(W / 2 - 4, 80, 8, 34);
    // steps
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(240,180,138,0.55)' : 'rgba(240,180,138,0.35)'; g.fillRect(40 + i * 12, 330 + i * 18, W - 80 - i * 24, 18); }
    // ripples
    g.strokeStyle = cream; g.lineWidth = 2.5;
    for (let k = 1; k < 9; k++) { g.globalAlpha = 1 - k / 10; g.beginPath(); g.ellipse(W / 2, 640, k * 34, k * 11, 0, 0, Math.PI * 2); g.stroke(); }
    g.globalAlpha = 1;
    return cream;
  },
};

export function drawPoster(p) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = ART[p.id](g, p);
  // frame typography
  g.textBaseline = 'alphabetic';
  g.fillStyle = ink; g.textAlign = 'left';
  g.font = `400 26px ${MONO}`;
  g.fillText(p.no, 36, 56);
  g.textAlign = 'right';
  g.fillText(p.kind.toUpperCase(), W - 36, 56);
  // title band
  const bandY = H - 150;
  g.fillStyle = 'rgba(0,0,0,0)';
  g.textAlign = 'left';
  g.fillStyle = ink;
  g.font = `400 76px ${SERIF}`;
  wrap(g, p.title, 36, bandY + 20, W - 72, 72);
  g.font = `400 22px ${MONO}`;
  g.fillText(p.client.toUpperCase(), 38, H - 34);
  g.textAlign = 'right';
  g.fillText(p.year, W - 36, H - 34);
  return c;
}

function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', lines = [];
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line);
  const y0 = y - (lines.length - 1) * lh;
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
}

// 3D panels along the monsoon flight
export function buildPanels(scene, route, projects) {
  const group = new THREE.Group();
  const panels = [];
  const S = { p: new THREE.Vector3(), t: new THREE.Vector3(), left: new THREE.Vector3() };
  const s0 = route.sTake + 175, s1 = route.sLand - 215;
  const frameMat = new THREE.MeshStandardMaterial({ color: '#f6efe0', roughness: 0.6 });
  projects.forEach((p, i) => {
    const canvas = drawPoster(p);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const s = s0 + ((s1 - s0) * i) / (projects.length - 1);
    route.sample(s, S);
    const side = i % 2 ? 1 : -1; // alternate left / right
    const lat = 10.5;
    const holder = new THREE.Group();
    holder.position.set(S.p.x - S.left.x * lat * side, S.p.y + 3.2, S.p.z - S.left.z * lat * side);
    // face back along the route, angled in toward the rider
    const yaw = Math.atan2(-S.t.x, -S.t.z) - side * 0.42;
    holder.rotation.y = yaw;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.6, 12.6, 0.25), frameMat);
    frame.position.z = -0.14;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: true }));
    face.userData.project = p;
    holder.add(frame, face);
    // hanging cords into the cloud above
    const cordMat = new THREE.MeshBasicMaterial({ color: '#f6efe0', transparent: true, opacity: 0.6 });
    for (const x of [-3.6, 3.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 30, 4).translate(0, 21, 0), cordMat); c.position.x = x; holder.add(c); }
    group.add(holder);
    panels.push({ holder, face, project: p, s, base: holder.position.y, canvas, hover: 0 });
  });
  scene.add(group);
  return { group, panels, faces: panels.map((p) => p.face) };
}
