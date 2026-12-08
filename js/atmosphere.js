// Atmosphere: sun-tinted height fog for every material, a cloudy sky dome,
// sky-lit environment reflections, and the final colour grade.
import * as THREE from 'three';

// ------------------------------------------------------------------ fog
// Shared by every built-in material (patched through the shader chunks below).
export const FOGU = {
  uFogSunDir: { value: new THREE.Vector3(0, 0.2, -1) },
  uFogSunCol: { value: new THREE.Color('#ffb070') },
  uFogHaze: { value: 0.55 },
};
export function addFogUniforms(sh) {
  sh.uniforms.uFogSunDir = FOGU.uFogSunDir;
  sh.uniforms.uFogSunCol = FOGU.uFogSunCol;
  sh.uniforms.uFogHaze = FOGU.uFogHaze;
}

export function installFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
  // world position from the view-space position: works for meshes, instances, points and sprites
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = cameraPosition + ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  uniform vec3 uFogSunDir;
  uniform vec3 uFogSunCol;
  uniform float uFogHaze;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  vec3 fogV = vFogWorld - cameraPosition;
  float fogD = length( fogV );
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogD * fogD );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, fogD );
  #endif
  // low-lying sea haze: thick near the ground, thin up high
  float fogH = exp( - max( vFogWorld.y, 0.0 ) * 0.024 );
  float haze = ( 1.0 - exp( - fogD * 0.0032 ) ) * fogH * uFogHaze;
  fogFactor = clamp( fogFactor + haze * ( 1.0 - fogFactor ), 0.0, 1.0 );
  // in-scatter: the haze glows where it lies between you and the sun
  float sunAmt = pow( max( dot( fogV / max( fogD, 1e-3 ), uFogSunDir ), 0.0 ), 7.0 );
  vec3 fogCol = fogColor + uFogSunCol * sunAmt * 0.6;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogCol, fogFactor );
#endif`;
  // every material gets the shared fog uniforms unless it brings its own onBeforeCompile
  THREE.Material.prototype.onBeforeCompile = function (sh) { addFogUniforms(sh); };
}

// ------------------------------------------------------------------ sky
export const NOISE_GLSL = /* glsl */`
  float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(h12(i), h12(i+vec2(1,0)), u.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

export function makeSky() {
  const u = {
    uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
    uCloudCol: { value: new THREE.Color('#fff') }, uCover: { value: 0.45 }, uNight: { value: 0 }, uTime: { value: 0 }, uEnv: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.6).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */`varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uZenith, uHorizon, uGround, uSunCol, uSunDir, uCloudCol, uMoonDir;
      uniform float uNight, uTime, uCover, uEnv;
      varying vec3 vDir;
      ${NOISE_GLSL}
      float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 S = normalize(uSunDir);
        float sd = max(dot(d, S), 0.0);
        // base gradient, with a warmer band hugging the horizon on the sun side
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.45));
        col += uSunCol * pow(sd, 3.0) * 0.28 * smoothstep(0.5, -0.05, h);
        col += uSunCol * (pow(sd, 10.0) * 0.25 + pow(sd, 80.0) * 0.6);
        // sun disc, softened by the haze near the horizon
        float disc = smoothstep(0.99935, 0.99965, sd);
        col += mix(uSunCol, vec3(1.0, 0.95, 0.85), 0.4) * disc * 3.2 * (1.0 - uNight) * smoothstep(-0.03, 0.02, h) * (1.0 - smoothstep(0.7, 0.88, uCover));

        // clouds on a plane above the city
        if (h > 0.0) {
          vec2 cp = d.xz / (h + 0.06) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
          float n = fbm(cp * 0.9);
          float n2 = fbm(cp * 2.6 + 4.0);
          float c = smoothstep(1.0 - uCover, 1.0 - uCover + 0.32, n * 0.75 + n2 * 0.35);
          // light from the sun side, darker cores, glowing rims at sunset
          float thick = smoothstep(0.35, 1.05, n * 0.75 + n2 * 0.35);
          vec3 lit = uCloudCol * (1.0 - thick * 0.45);
          lit += uSunCol * pow(sd, 4.0) * (1.2 - thick) * 0.9 * (1.0 - uCover * 0.65);
          // city glow under the clouds at night
          lit += vec3(0.55, 0.28, 0.14) * uNight * 0.35 * (1.0 - smoothstep(0.0, 0.35, h));
          float fade = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.75, 1.0, h) * 0.6);
          col = mix(col, lit, c * fade * 0.92);
        }
        // below the horizon: haze into the ground colour
        col = mix(col, uGround, smoothstep(0.0, -0.08, h));

        // night: stars and a moon
        vec3 sp = floor(d * 600.0);
        float st = step(0.9972, hash3(sp));
        float tw = 0.55 + 0.45 * sin(uTime * 1.7 + hash3(sp + 3.0) * 60.0);
        col += vec3(st * tw) * uNight * smoothstep(0.06, 0.4, h) * 0.9;
        float md = max(dot(d, normalize(uMoonDir)), 0.0);
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.99955, 0.99975, md) * 2.2 * uNight;
        col += vec3(0.55, 0.6, 0.85) * pow(md, 60.0) * 0.25 * uNight;
        // reflection capture only: the city's skyline, trees and haze occlude the low sky, so whatever
        // reflects at grazing angles (wet road, glass, car paint) sees a darker band, not open sky
        col *= mix(1.0, 0.3 + 0.7 * smoothstep(-0.02, 0.3, h), uEnv);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.scale.setScalar(2400);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, u, mat };
}

// ------------------------------------------------------------------ environment (sky reflections)
export class SkyEnv {
  constructor(renderer, skyMat) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.scene = new THREE.Scene();
    this.skyMat = skyMat;
    const m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat);
    m.frustumCulled = false;
    this.scene.add(m);
    this.rt = null;
    this.last = { s: -1e9, night: -1, t: -1e9 };
  }
  update(scene, s, night, now, force = false) {
    const L = this.last;
    if (!force && Math.abs(s - L.s) < 28 && Math.abs(night - L.night) < 0.04) return;
    if (!force && now - L.t < 0.45) return;
    L.s = s; L.night = night; L.t = now;
    const u = this.skyMat.uniforms; u.uEnv.value = 1;
    const rt = this.pmrem.fromScene(this.scene, 0, 1, 200);
    u.uEnv.value = 0;
    if (this.rt) this.rt.dispose();
    this.rt = rt;
    scene.environment = rt.texture;
  }
}

// ------------------------------------------------------------------ colour grade (after OutputPass, display space)
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uVig: { value: 0.26 }, uGrain: { value: 0.035 }, uCA: { value: 0.0008 },
    uShadow: { value: new THREE.Color('#24343e') }, uHigh: { value: new THREE.Color('#e6e9ea') }, uSplit: { value: 0.05 },
    uContrast: { value: 1.06 }, uSat: { value: 0.86 }, uFade: { value: 0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA, uSplit, uContrast, uSat, uFade;
    uniform vec2 uRes; uniform vec3 uShadow, uHigh;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      // lens: a touch of chromatic fringing towards the edges
      vec2 off = c * r2 * uCA * 6.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv - off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv + off).b;
      // film-ish contrast and saturation
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      // split tone: cool shadows, warm highlights
      l = clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      col += (uShadow - 0.5) * uSplit * (1.0 - l) * (1.0 - l);
      col += (uHigh - 0.5) * uSplit * l * l;
      // vignette
      col *= 1.0 - uVig * smoothstep(0.12, 0.62, r2 * 1.35);
      // grain
      float g = hash(vUv * uRes + fract(uTime * 7.31) * 113.0) - 0.5;
      col += g * uGrain * (1.0 - l * 0.6);
      col = mix(col, vec3(0.0), uFade);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};
