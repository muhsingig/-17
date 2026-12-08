// The ride: geography of South Bombay, squashed into a stylised island.
// Axes: +x = east, -z = north. 1 unit ≈ 1 metre-ish.
import * as THREE from 'three';

export const BAY = { cx: -420, cz: -760, R: 255 };      // Back Bay: coastline radius
export const ROAD_R = 268;                              // Marine Drive road centre radius
export const HILL = { x: -560, z: -1095, r: 128, h: 52 }; // Malabar Hill
export const LIFT_H = 58;                               // monsoon flight altitude

// point on the Back Bay arc. theta: 90 = north end (Chowpatty), 0 = east, -90 = south.
export function arcPoint(thetaDeg, r) {
  const t = THREE.MathUtils.degToRad(thetaDeg);
  return new THREE.Vector3(BAY.cx + r * Math.cos(t), 0, BAY.cz - r * Math.sin(t));
}
export function bayDist(x, z) { return Math.hypot(x - BAY.cx, z - BAY.cz); }

export function hillHeight(x, z) {
  const d = Math.hypot(x - HILL.x, z - HILL.z);
  if (d >= HILL.r) return 0;
  const k = 1 - d / HILL.r;
  const n = Math.sin(x * 0.07) * Math.cos(z * 0.06) * 2.5 * k;
  return HILL.h * k * k * (3 - 2 * k) + n;
}

// land outline, as [x, z] pairs
export function landPolygon() {
  const P = [];
  // Colaba waterfront by the Gateway, west → east
  P.push([-75, 14], [-20, 14], [-9, 12], [9, 12], [22, 14], [50, 14]);
  // east (harbour) coast, south → north
  P.push([74, -120], [68, -380], [34, -640], [-36, -880], [-130, -1090], [-250, -1215], [-420, -1255]);
  // round the Malabar Hill headland
  for (let a = 80; a <= 300; a += 10) {
    const t = THREE.MathUtils.degToRad(a);
    const r = 142 + Math.sin(a * 0.11) * 6;
    P.push([HILL.x + r * Math.cos(t), HILL.z - r * Math.sin(t)]);
  }
  // Back Bay coastline, north → south
  for (let th = 96; th >= -84; th -= 3) {
    const p = arcPoint(th, BAY.R);
    P.push([p.x, p.z]);
  }
  // Nariman Point and the Colaba west coast, back south
  P.push([-414, -494], [-406, -468], [-330, -398], [-250, -300], [-170, -170], [-112, -62]);
  return P;
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function smoother(e0, e1, x) {
  x = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export class Route {
  constructor() {
    const P = [
      [0, 100], [0, 60], [0, 28], [0, 12], [0, 0], [0, -14], [-2, -45], [-7, -88], [-13, -132], [-17, -178],
      [-19, -222], [-25, -266], [-42, -306], [-66, -342], [-80, -388], [-86, -432], [-86, -470], [-82, -500],
      [-90, -528], [-115, -546],
      // monsoon flight, out over the Back Bay and round Malabar Hill
      [-165, -566], [-232, -610], [-305, -688], [-372, -778], [-432, -868], [-488, -948], [-512, -1004],
      [-488, -1042], [-446, -1046],
    ];
    for (let th = 84; th >= -76; th -= 6) { const p = arcPoint(th, ROAD_R); P.push([p.x, p.z]); }
    P.push([-382, -494], [-398, -490]);

    this.curve = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0.5);
    this.curve.arcLengthDivisions = 6000;
    this.L = this.curve.getLength();

    // lookup table, 1 sample per unit
    this.step = 1;
    this.n = Math.ceil(this.L / this.step) + 1;
    this.pts = new Float32Array(this.n * 2);
    this.tans = new Float32Array(this.n * 2);
    const v = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const u = Math.min(1, (i * this.step) / this.L);
      this.curve.getPointAt(u, v);
      this.curve.getTangentAt(u, t);
      t.y = 0; t.normalize();
      this.pts[i * 2] = v.x; this.pts[i * 2 + 1] = v.z;
      this.tans[i * 2] = t.x; this.tans[i * 2 + 1] = t.z;
    }

    // anchors
    this.sGateway = this.nearest(0, 0);
    this.sKala = this.nearest(-19, -222);
    this.sRaja = this.nearest(-80, -388);
    this.sFlora = this.nearest(-82, -500);
    this.sTake = this.nearest(-96, -534);
    const land = arcPoint(84, ROAD_R);
    this.sLand = this.nearest(land.x, land.z);
    this.sEnd = this.L;
    // where the takeoff road meets the Marine Drive road
    this.sRoadEnd = this.sTake;
    for (let s = this.sTake; s < this.sTake + 300; s += 1) {
      const i = this.idx(s);
      if (bayDist(this.pts[i * 2], this.pts[i * 2 + 1]) < ROAD_R + 6) { this.sRoadEnd = s; break; }
    }
  }

  idx(s) { return Math.max(0, Math.min(this.n - 1, Math.round(s / this.step))); }

  nearest(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const dx = this.pts[i * 2] - x, dz = this.pts[i * 2 + 1] - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    return best * this.step;
  }

  // smooth sample at distance s (interpolates the table)
  sample(s, out) {
    s = Math.max(0, Math.min(this.L, s));
    const f = s / this.step;
    const i = Math.min(this.n - 2, Math.floor(f));
    const k = f - i;
    const x = this.pts[i * 2] + (this.pts[i * 2 + 2] - this.pts[i * 2]) * k;
    const z = this.pts[i * 2 + 1] + (this.pts[i * 2 + 3] - this.pts[i * 2 + 1]) * k;
    let tx = this.tans[i * 2] + (this.tans[i * 2 + 2] - this.tans[i * 2]) * k;
    let tz = this.tans[i * 2 + 1] + (this.tans[i * 2 + 3] - this.tans[i * 2 + 1]) * k;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    out = out || { p: new THREE.Vector3(), t: new THREE.Vector3(), left: new THREE.Vector3() };
    out.p.set(x, this.lift(s), z);
    out.t.set(tx, 0, tz);
    out.left.set(tz, 0, -tx);
    return out;
  }

  lift(s) {
    return LIFT_H * smoother(this.sTake, this.sTake + 150, s) * (1 - smoother(this.sLand - 190, this.sLand - 8, s));
  }
  liftAmount(s) { return this.lift(s) / LIFT_H; }

  // ground-level segments (where there is road under the wheels)
  onGround(s) { return s <= this.sRoadEnd || s >= this.sLand - 30; }
}
