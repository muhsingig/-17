import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

import { Route, BAY, landPolygon } from './route.js';
import { buildWorld } from './world.js';
import { buildRider, buildTraffic } from './vehicles.js';
import { buildPanels } from './posters.js';
import { U, updateNightMaterials } from './materials.js';
import { Soundscape } from './audio.js';
import { buildWalkers, buildParked, buildReflections } from './life.js';
import { installFog, FOGU, SkyEnv, GradeShader } from './atmosphere.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
installFog();
import * as D from './data.js';

const $ = (s) => document.querySelector(s);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const isMobile = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

const loader = {
  set(p, step) {
    $('#loaderPct').textContent = Math.round(p * 100) + '%';
    document.querySelector('.loader-gateway').style.setProperty('--p', p);
    if (step) $('#loaderStep').textContent = step;
  },
};
const frame = () => new Promise((r) => setTimeout(r, 20));

async function boot() {
  loader.set(0.05, 'Waking up the taxi drivers');
  await Promise.race([
    Promise.all([
      document.fonts.load('400 76px "Instrument Serif"'),
      document.fonts.load('400 26px "DM Mono"'),
      document.fonts.load('600 15px "Hanken Grotesk"'),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});

  // ------------------------------------------------------------ renderer
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#f3c9a2', 80, 700);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 6000);

  loader.set(0.15, 'Laying the road from Apollo Bunder');
  await frame();
  const route = new Route();

  loader.set(0.3, 'Building Fort, one cornice at a time');
  await frame();
  const world = buildWorld(scene, route);

  loader.set(0.62, 'Polishing the Rajabai clock');
  await frame();
  const rider = buildRider();
  scene.add(rider.root);
  const traffic = buildTraffic(scene, route);
  const walkers = buildWalkers(scene, route, world);
  buildParked(scene, route, world);
  const refl = buildReflections(scene, world.reflectLamps);
  const roadRefl = buildReflections(scene, world.roadLamps, { water: false, color: '#ffc27a', gain: 0.55 });

  loader.set(0.74, 'Hanging the posters in the monsoon');
  await frame();
  const work = buildPanels(scene, route, D.PROJECTS);

  // lights
  const hemi = new THREE.HemisphereLight('#ffe2c0', '#6b5a4a', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffc27a', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // post
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  // ground-truth ambient occlusion: under overcast skies the contact shadows are what sell it
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.6, thickness: 1.4, scale: 1.2, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
  ao.blendIntensity = 1;
  {
    // leaf cards (alpha-tested), glows, reflections and the sky stay out of the AO buffer
    const ov = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = function () {
      ov();
      scene.traverse((o) => {
        const m = o.material;
        if (m && !Array.isArray(m) && (m.transparent || m.alphaTest > 0 || m.isShaderMaterial || m.isPointsMaterial || o.userData.noAO)) o.visible = false;
      });
    };
  }
  ao.enabled = !isMobile;
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.3, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  document.querySelector('.vignette')?.remove();
  const skyEnv = new SkyEnv(renderer, world.skyMat);

  // the 3D sign over the bay (font loads in the background)
  loader.set(0.84, 'Painting the sign over the bay');
  await frame();
  const sign = new THREE.Group();
  sign.visible = false;
  scene.add(sign);
  buildSign(sign);

  // anchors along the ride
  const A = {
    start: 0, gateway: route.sGateway, kala: route.sKala, raja: route.sRaja, flora: route.sFlora,
    take: route.sTake, land: route.sLand, end: route.L,
  };
  const CH = [
    { id: 'apollo', from: 0, jump: 0 },
    { id: 'kala', from: A.kala - 70, jump: A.kala - 26 },
    { id: 'fort', from: A.raja - 78, jump: A.raja - 40 },
    { id: 'work', from: A.take + 60, jump: A.take + 150 },
    { id: 'drive', from: A.land - 30, jump: A.land + 20 },
    { id: 'contact', from: A.end - 70, jump: A.end },
  ];
  const chapterAt = (s) => { let c = 0; for (let i = 0; i < CH.length; i++) if (s >= CH[i].from) c = i; return c; };

  // cards and when they're on screen
  const cardDefs = [
    { id: 'hello', from: 6, to: A.kala - 92 },
    { id: 'about', from: A.kala - 62, to: A.raja - 96 },
    { id: 'services', from: A.raja - 74, to: A.take + 25 },
    { id: 'work', from: A.take + 40, to: A.take + 150 },
    { id: 'exp', from: A.land - 12, to: A.land + 235 },
    { id: 'rec', from: A.land + 255, to: A.land + 470 },
    { id: 'words', from: A.land + 490, to: A.end - 92 },
    { id: 'contact', from: A.end - 42, to: A.end + 10 },
  ];
  buildCards();
  const cardEls = Object.fromEntries(cardDefs.map((c) => [c.id, document.getElementById('card-' + c.id)]));

  // time of day keyframes
  // natural Bombay light: a bright monsoon break in Colaba, grey rain over the bay, a hazy orange sunset, sodium night
  // Monsoon light, as in the Bambai reference: a flat, bright overcast all day (no hard sun, soft contact
  // shadows), a storm over the maidan, an overcast blue hour on Marine Drive, then the necklace at night.
  const TOD = [
    { s: 0, zen: '#7f8a93', hor: '#cfd3d4', sun: '#eef0f0', fog: '#a8b0b4', hs: '#d6dde2', hg: '#55524d', si: 0.7, hi: 1.15, el: 38, br: 300, night: 0, deep: '#3d4a50', cloud: '#c3c8cb', cov: 0.93 },
    { s: A.raja, zen: '#77838c', hor: '#c9cdcf', sun: '#eceeef', fog: '#a3abaf', hs: '#d2d9de', hg: '#524f4b', si: 0.6, hi: 1.15, el: 36, br: 292, night: 0, deep: '#3a474d', cloud: '#b9bec1', cov: 0.95 },
    { s: A.take + 260, zen: '#4f585f', hor: '#8c9396', sun: '#c8ccce', fog: '#7d8588', hs: '#b5bcc0', hg: '#45464a', si: 0.25, hi: 1.3, el: 30, br: 280, night: 0.04, deep: '#33404a', cloud: '#8f969a', cov: 1.0 },
    { s: A.land + 40, zen: '#7d8891', hor: '#cdd1d2', sun: '#e9ecee', fog: '#a2abb0', hs: '#d2d9de', hg: '#4f4d4a', si: 0.55, hi: 1.15, el: 30, br: 262, night: 0, deep: '#384850', cloud: '#bcc1c4', cov: 0.95 },
    { s: A.land + 0.62 * (A.end - A.land), zen: '#2a3546', hor: '#6f7987', sun: '#8f9bb0', fog: '#4a5461', hs: '#66717f', hg: '#26272c', si: 0.18, hi: 0.85, el: 20, br: 258, night: 0.72, deep: '#1d2834', cloud: '#4f5866', cov: 0.95 },
    { s: A.end - 25, zen: '#0b111e', hor: '#2f2f3a', sun: '#6f7fc0', fog: '#1e2230', hs: '#3a4560', hg: '#141518', si: 0.25, hi: 0.6, el: -9, br: 255, night: 1, deep: '#0b1422', cloud: '#2c2e3a', cov: 0.85 },
  ];
  for (const k of TOD) for (const key of ['zen', 'hor', 'sun', 'fog', 'hs', 'hg', 'deep', 'cloud']) k[key] = new THREE.Color(k[key]);
  const tod = { zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color(), deep: new THREE.Color(), cloud: new THREE.Color(), si: 0, hi: 0, el: 0, br: 0, night: 0, cov: 0.5 };
  function sampleTOD(s) {
    let i = 0;
    while (i < TOD.length - 2 && s > TOD[i + 1].s) i++;
    const a = TOD[i], b = TOD[i + 1];
    const t = smooth(a.s, b.s, s);
    for (const key of ['zen', 'hor', 'sun', 'fog', 'hs', 'hg', 'deep', 'cloud']) tod[key].copy(a[key]).lerp(b[key], t);
    for (const key of ['si', 'hi', 'el', 'br', 'night', 'cov']) tod[key] = lerp(a[key], b[key], t);
    return tod;
  }

  // ------------------------------------------------------------ state
  const st = {
    started: false, s: 0, target: 0, prevS: 0, speed: 0, keyVel: 0, keys: {}, auto: false,
    jump: null, lat: -3.2, latV: 0, lean: 0, modal: false, menu: false, moved: 0, chapter: -1,
    introT: 0, startBlend: 0, todS: 0,
  };
  const S = { p: new V3(), t: new V3(), left: new V3() };
  const S2 = { p: new V3(), t: new V3(), left: new V3() };
  const camPos = new V3(), camLook = new V3(), tmpPos = new V3(), tmpLook = new V3();
  const audio = new Soundscape();

  // finale pose
  const endP = route.sample(route.L, { p: new V3(), t: new V3(), left: new V3() }).p.clone();
  const finalePos = new V3(-660, 165, -600);
  const finaleLook = new V3(-170, 0, -690);
  function placeSign() {
    const dir = finaleLook.clone().sub(finalePos).normalize();
    const right = new V3().crossVectors(dir, new V3(0, 1, 0)).normalize();
    const tall = camera.aspect < 0.8;
    sign.position.copy(finalePos).addScaledVector(dir, tall ? 260 : 150).addScaledVector(right, tall ? 0 : -38);
    sign.position.y += tall ? 70 : 34;
    sign.lookAt(finalePos.x, finalePos.y, finalePos.z);
  }
  placeSign();
  // intro pose
  const introPos = new V3(20, 6.5, 128), introLook = new V3(-12, 11, -6);

  const glances = [
    { p: new V3(0, 12, 0), a: 0, b: 25, c: 70, d: 95, w: 0.22 },
    { p: new V3(-36, 3, -228), a: A.kala - 75, b: A.kala - 35, c: A.kala - 12, d: A.kala + 6, w: 0.2 },
    { p: new V3(-112, 18, -392), a: A.raja - 90, b: A.raja - 45, c: A.raja - 22, d: A.raja + 2, w: 0.14 },
    { p: new V3(-100, 6, -505), a: A.flora - 50, b: A.flora - 25, c: A.flora - 8, d: A.flora + 6, w: 0.25 },
  ];
  function followPose(s, outPos, outLook) {
    route.sample(s, S);
    const fly = route.liftAmount(s);
    const back = lerp(8.4, 13.5, fly), up = lerp(3.1, 4.4, fly), ahead = lerp(8, 15, fly);
    const right = -1;
    if (s - back >= 0) {
      route.sample(s - back, S2);
      outPos.set(S2.p.x + S2.left.x * right * st.lat * 0.7, Math.max(S2.p.y, S.p.y - 1.5) + up, S2.p.z + S2.left.z * right * st.lat * 0.7);
    } else {
      outPos.set(S.p.x - S.t.x * back, S.p.y + up, S.p.z - S.t.z * back);
    }
    route.sample(Math.min(route.L, s + ahead * 0.6), S2);
    outLook.set(S2.p.x + S2.t.x * ahead * 0.4, S.p.y + lerp(1.55, 0.6, fly), S2.p.z + S2.t.z * ahead * 0.4);
    // on Marine Drive, glance toward the sea and the sunset
    const drive = smooth(A.land - 20, A.land + 80, s) * (1 - smooth(A.end - 120, A.end - 40, s));
    const seaDirX = BAY.cx - S.p.x, seaDirZ = BAY.cz - S.p.z, sl = Math.hypot(seaDirX, seaDirZ) || 1;
    const glanceAmt = camera.aspect < 0.8 ? 0.6 : 2.5; // a narrow portrait frame can't afford to look away
    outLook.x += (seaDirX / sl) * glanceAmt * drive; outLook.z += (seaDirZ / sl) * glanceAmt * drive;
    // glance at the landmarks as they pass
    for (const g of glances) {
      const w = smooth(g.a, g.b, s) * (1 - smooth(g.c, g.d, s)) * g.w;
      if (w > 0) outLook.lerp(g.p, w);
    }
    // portrait screens: sit the rider in the upper half, above the cards
    if (camera.aspect < 0.8) {
      outPos.y += 0.6;
      outLook.y -= 4.8 * (1 - fly * 0.4);
      outPos.x += S2.left.x * right * st.lat * 0.3; outPos.z += S2.left.z * right * st.lat * 0.3;
      // and aim at the rider's lane, not the road's centre line
      outLook.x += S2.left.x * right * st.lat * 0.85; outLook.z += S2.left.z * right * st.lat * 0.85;
    }
  }

  // ------------------------------------------------------------ input
  const addTarget = (d) => {
    if (!st.started || st.modal || st.menu) return;
    st.jump = null;
    st.target = clamp(st.target + d, 0, route.L);
    st.target = clamp(st.target, st.s - 160, st.s + 160);
  };
  addEventListener('wheel', (e) => {
    if (st.modal || st.menu) return;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    addTarget(clamp(e.deltaY * k, -240, 240) * 0.16);
  }, { passive: false });
  let touchY = null;
  addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (touchY == null) return;
    const y = e.touches[0].clientY;
    addTarget((touchY - y) * 0.32);
    touchY = y;
  }, { passive: true });
  addEventListener('touchend', () => { touchY = null; });
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    if (e.key === 'Escape') { closeModal(); closeMenu(); return; }
    if (st.modal || st.menu) return;
    st.keys[e.key.toLowerCase()] = true;
    if (['ArrowUp', 'ArrowDown', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (e.key.toLowerCase() === 'h') audio.horn();
    if (!st.started && (e.key === 'Enter')) start(true);
  });
  addEventListener('keyup', (e) => { st.keys[e.key.toLowerCase()] = false; });

  // pointer / posters
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-9, -9);
  let hovered = null;
  canvas.addEventListener('pointermove', (e) => { pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
  canvas.addEventListener('pointerleave', () => pointer.set(-9, -9));
  canvas.addEventListener('click', () => { if (hovered) openModal(D.PROJECTS.indexOf(hovered.project)); });

  // ------------------------------------------------------------ UI wiring
  $('#startSound').addEventListener('click', () => start(true));
  $('#startSilent').addEventListener('click', () => start(false));
  $('#soundBtn').addEventListener('click', () => {
    if (!audio.ctx) audio.start(); else audio.setOn(!audio.on);
    $('#soundBtn').setAttribute('aria-pressed', String(audio.on));
  });
  $('#autoBtn').addEventListener('click', () => setAuto(!st.auto));
  $('#brand').addEventListener('click', (e) => { e.preventDefault(); if (st.started) jumpTo(0); });
  $('#routeBtn').addEventListener('click', () => (st.menu ? closeMenu() : openMenu()));
  $('#routeClose').addEventListener('click', closeMenu);
  $('#routeMenu').addEventListener('click', (e) => { if (e.target.id === 'routeMenu') closeMenu(); });
  $('#modalClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  $('#modalPrev').addEventListener('click', () => openModal((modalIdx + D.PROJECTS.length - 1) % D.PROJECTS.length));
  $('#modalNext').addEventListener('click', () => openModal((modalIdx + 1) % D.PROJECTS.length));
  document.addEventListener('click', (e) => {
    const again = e.target.closest('[data-again]');
    if (again) jumpTo(0);
  });

  function setAuto(on) { st.auto = on; $('#autoBtn').setAttribute('aria-pressed', String(on)); }

  function start(withSound) {
    if (st.started) return;
    st.started = true;
    $('#intro').classList.add('gone');
    document.body.classList.add('riding');
    setTimeout(() => $('#hint').classList.add('show'), 1400);
    if (withSound) { audio.start(); $('#soundBtn').setAttribute('aria-pressed', 'true'); }
    canvas.focus();
  }

  function jumpTo(s) {
    closeMenu();
    const from = st.s;
    const dist = Math.abs(s - from);
    st.jump = { from, to: s, t0: performance.now(), dur: clamp(dist * 2.2, 900, 4200) };
  }

  function openMenu() {
    st.menu = true;
    const el = $('#routeMenu'); el.hidden = false;
    $('#routeBtn').setAttribute('aria-expanded', 'true');
    const cur = chapterAt(st.s);
    $('#routeStops').innerHTML = D.CHAPTERS.map((c, i) => `
      <li><button type="button" data-stop="${i}" class="${i === cur ? 'on' : ''}">
        <span class="dot"></span>
        <span class="nm">${c.name}<small>Stop ${c.no} · ${c.coord}</small></span>
        <span class="what">${c.what}</span>
      </button></li>`).join('');
    $('#routeStops').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => jumpTo(CH[+b.dataset.stop].jump)));
    $('#routeStops button.on, #routeStops button')?.focus();
  }
  function closeMenu() {
    if (!st.menu) return;
    st.menu = false; $('#routeMenu').hidden = true; $('#routeBtn').setAttribute('aria-expanded', 'false');
  }

  let modalIdx = 0;
  function openModal(i) {
    modalIdx = i;
    const p = D.PROJECTS[i];
    st.modal = true;
    $('#modal').hidden = false;
    $('#modalImg').src = work.panels[i].canvas.toDataURL('image/jpeg', 0.9);
    $('#modalImg').alt = `${p.title} poster`;
    $('#modalMeta').textContent = `${p.no} / 0${D.PROJECTS.length} · ${p.kind}`;
    $('#modalTitle').textContent = p.title;
    $('#modalSummary').textContent = p.summary;
    $('#modalFacts').innerHTML = [['Client', p.client], ['Year', p.year], ['Role', p.role], ['Stack', p.stack.join(', ')], ['Outcome', p.result]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    $('#modalClose').focus();
  }
  function closeModal() { if (!st.modal) return; st.modal = false; $('#modal').hidden = true; canvas.focus(); }

  // ------------------------------------------------------------ map
  const map = buildMap(route);

  // ------------------------------------------------------------ resize
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 68 : 52;
    camera.updateProjectionMatrix();
    placeSign();
  }
  addEventListener('resize', resize);
  resize();

  loader.set(1, 'Kick-start ready');
  await frame();
  const clock = new THREE.Clock();
  let elapsed = 0, clockTick = 0;
  // warm the GPU so the first frames are smooth
  // light balance: overcast means a bright sky over a darker, wet street
  const LK = { hemi: 0.55, env: 1.0, sun: 1.25, exp: 1.35 };
  sampleTOD(0); applyTOD(0, 0);
  camera.position.copy(introPos); camera.lookAt(introLook);
  renderer.compile(scene, camera);
  setTimeout(() => $('#loader').classList.add('done'), 250);

  // ------------------------------------------------------------ loop

  function applyTOD(s, flyAmt) {
    const T = sampleTOD(s);
    world.skyU.uZenith.value.copy(T.zen);
    world.skyU.uHorizon.value.copy(T.hor);
    world.skyU.uGround.value.copy(T.fog);
    world.skyU.uSunCol.value.copy(T.sun);
    const el = THREE.MathUtils.degToRad(T.el), br = THREE.MathUtils.degToRad(T.br);
    const sunDir = new V3(Math.sin(br) * Math.cos(el), Math.sin(el), -Math.cos(br) * Math.cos(el));
    world.skyU.uSunDir.value.copy(sunDir);
    world.skyU.uCloudCol.value.copy(T.cloud);
    world.skyU.uCover.value = T.cov;
    FOGU.uFogSunDir.value.copy(sunDir);
    FOGU.uFogSunCol.value.copy(T.sun).multiplyScalar(1 - T.night * 0.7);
    if (skyEnv) skyEnv.update(scene, s, T.night, elapsed);
    scene.environmentIntensity = lerp(LK.env, 0.3, T.night);
    world.seaU.uDeep.value.copy(T.deep);
    scene.fog.color.copy(T.fog);
    hemi.color.copy(T.hs); hemi.groundColor.copy(T.hg); hemi.intensity = T.hi * LK.hemi;
    // after sunset the key light becomes a cool moon
    const moon = smooth(2, -6, T.el);
    sun.color.copy(T.sun).lerp(new THREE.Color('#8ea0ff'), moon);
    sun.intensity = T.si * LK.sun;
    const lightDir = sunDir.clone();
    if (lightDir.y < 0.12) lightDir.y = lerp(0.12, 0.6, moon);
    lightDir.normalize();
    U.uNight.value = T.night;
    updateNightMaterials(T.night);
    for (const g of world.glowPoints) g.mat.opacity = g.base * smooth(0.18, 0.7, T.night) * (g.blink ? (Math.sin(elapsed * 3) > 0 ? 1 : 0.15) : 1);
    const monsoon = smooth(A.take - 80, A.take + 40, s) * (1 - smooth(A.land + 40, A.land + 260, s));
    for (const m of world.cloudMats) { m.color.copy(T.cloud); if (m.userData.monsoon) m.opacity = m.userData.base * monsoon; }
    bloom.strength = 0.06 + T.night * 0.42;
    bloom.threshold = lerp(0.9, 0.74, T.night);
    renderer.toneMappingExposure = lerp(LK.exp, 1.45, T.night) - flyAmt * 0.1;
    return lightDir;
  }

  // adaptive quality: if frames run long for a few seconds, step down (resolution, MSAA, shadows, bloom)
  const perf = { last: 0, d: [], level: 0, wait: 3 };
  function degrade() {
    perf.level++;
    if (perf.level === 1) { ao.enabled = false; renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1)); resize(); }
    else if (perf.level === 2) { for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = 0; rt.dispose(); } }
    else if (perf.level === 3) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; bloom.enabled = false; }
    else if (perf.level === 4) { renderer.setPixelRatio(0.8); resize(); }
  }
  function tick(now) {
    step();
    if (perf.last && st.started && document.visibilityState === 'visible') {
      const d = now - perf.last;
      if (d < 250) perf.d.push(d);
      if (perf.d.length >= 90) {
        perf.d.sort((a, b) => a - b);
        const med = perf.d[perf.d.length >> 1];
        perf.d.length = 0;
        if (perf.wait > 0) perf.wait--;
        else if (med > 38 && perf.level < 4) degrade();
      }
    }
    perf.last = now;
    requestAnimationFrame(tick);
  }
  function step(forceDt) {
    const dt = forceDt ?? Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    U.uTime.value = elapsed;
    grade.uniforms.uTime.value = elapsed;
    grade.uniforms.uRes.value.set(innerWidth, innerHeight);

    // ---- ride state
    st.prevS = st.s;
    if (st.started && !st.modal && !st.menu) {
      const fwd = st.keys['arrowup'] || st.keys['w'] || st.keys[' '];
      const bwd = st.keys['arrowdown'] || st.keys['s'];
      const want = fwd ? 34 : bwd ? -24 : 0;
      st.keyVel += (want - st.keyVel) * (1 - Math.exp(-dt * (want ? 2.2 : 4)));
      if (Math.abs(st.keyVel) > 0.05) { st.jump = null; st.target = clamp(st.target + st.keyVel * dt, 0, route.L); }
      if (st.auto) {
        const near = work.panels.some((p) => Math.abs(p.s - st.s) < 30);
        st.target = clamp(st.target + (near ? 12 : 22) * dt, 0, route.L);
        if (st.s >= route.L - 0.5) setAuto(false);
      }
      // weave
      const flying = route.liftAmount(st.s) > 0.3;
      const home = flying ? 0 : -3.2;
      const steer = (st.keys['arrowleft'] || st.keys['a'] ? -1 : 0) + (st.keys['arrowright'] || st.keys['d'] ? 1 : 0);
      const latMin = flying ? -7 : -4.6, latMax = flying ? 7 : 0.8;
      st.latV += ((steer ? steer * 9 : (home - st.lat) * 1.6) - st.latV) * (1 - Math.exp(-dt * 5));
      st.lat = clamp(st.lat + st.latV * dt, latMin, latMax);
    }
    if (st.jump) {
      const k = clamp((performance.now() - st.jump.t0) / st.jump.dur, 0, 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      st.s = lerp(st.jump.from, st.jump.to, e);
      st.target = st.s;
      if (k >= 1) st.jump = null;
    } else {
      st.s += (st.target - st.s) * (1 - Math.exp(-dt * 2.6));
    }
    st.s = clamp(st.s, 0, route.L);
    const ds = st.s - st.prevS;
    st.speed = lerp(st.speed, ds / Math.max(dt, 1e-4), 1 - Math.exp(-dt * 8));
    st.moved += Math.abs(ds);
    if (st.moved > 60) $('#hint').classList.remove('show');

    // ---- rider
    route.sample(st.s, S);
    const fly = route.liftAmount(st.s);
    const rx = S.p.x - S.left.x * st.lat, rz = S.p.z - S.left.z * st.lat;
    const bob = Math.sin(elapsed * 1.3) * 0.45 * fly;
    rider.root.position.set(rx, S.p.y + bob, rz);
    const yaw = Math.atan2(-S.t.x, -S.t.z);
    const slope = (route.lift(st.s + 2) - route.lift(st.s - 2)) / 4;
    route.sample(st.s + 6, S2);
    const turn = S.t.x * S2.t.z - S.t.z * S2.t.x; // signed curvature-ish
    const leanTarget = clamp(-st.latV * 0.045 + turn * st.speed * 0.09, -0.5, 0.5);
    st.lean += (leanTarget - st.lean) * (1 - Math.exp(-dt * 4));
    rider.root.rotation.set(Math.atan(slope) * 0.9, yaw, 0, 'YXZ');
    rider.update(dt, st.speed, st.lean, U.uNight.value, elapsed);

    // ---- camera
    st.startBlend = st.started ? Math.min(1, st.startBlend + dt / 2.4) : 0;
    const sb = smooth(0, 1, st.startBlend);
    followPose(st.s, tmpPos, tmpLook);
    // intro: slow drift by the jetty
    const drift = Math.sin(elapsed * 0.12);
    const iPos = new V3(introPos.x + drift * 4, introPos.y + Math.sin(elapsed * 0.2) * 0.6, introPos.z - drift * 2);
    tmpPos.lerpVectors(iPos, tmpPos, sb);
    tmpLook.lerpVectors(introLook, tmpLook, sb);
    // finale: crane up over the bay
    const fin = smooth(A.end - 55, A.end - 2, st.s) * sb;
    tmpPos.lerp(finalePos, fin);
    tmpLook.lerp(finaleLook, fin);
    const follow = 1 - Math.exp(-dt * (st.jump ? 7 : 4.2));
    camPos.lerp(tmpPos, st.started && !st.snap ? follow : 1);
    camLook.lerp(tmpLook, st.started && !st.snap ? 1 - Math.exp(-dt * 6) : 1);
    st.snap = false;
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // ---- world
    const lightDir = applyTOD(st.s, fly);
    sun.position.copy(rider.root.position).addScaledVector(lightDir, 200);
    sun.target.position.copy(rider.root.position);
    world.sky.position.copy(camera.position);
    world.seaU.fogColor.value.copy(scene.fog.color);
    const far = lerp(lerp(620, 1200, fly), 2200, fin);
    scene.fog.near = lerp(lerp(90, 240, fly), 500, fin);
    scene.fog.far = far;
    world.seaU.fogNear.value = scene.fog.near; world.seaU.fogFar.value = far;
    for (const u of world.updaters) u(elapsed);
    traffic.update(dt, st.s);
    walkers.update(dt);
    for (const r of [refl, roadRefl]) { r.u.fogColor.value.copy(scene.fog.color); r.u.fogNear.value = scene.fog.near; r.u.fogFar.value = far; }

    // rain in the monsoon
    const rainAmt = fly * (1 - smooth(A.land - 260, A.land - 120, st.s));
    updateRain(rainAmt, dt);

    // posters
    for (let i = 0; i < work.panels.length; i++) {
      const p = work.panels[i];
      p.hover += ((hovered === p ? 1 : 0) - p.hover) * (1 - Math.exp(-dt * 10));
      p.holder.position.y = p.base + Math.sin(elapsed * 0.8 + i) * 0.5;
      p.holder.rotation.z = Math.sin(elapsed * 0.6 + i * 2) * 0.025;
      const s = 1 + p.hover * 0.05;
      p.holder.scale.set(s, s, s);
    }
    hovered = null;
    const ch = chapterAt(st.s);
    if (CH[ch].id === 'work' && !st.modal && pointer.x > -2) {
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(work.faces, false)[0];
      if (hit) hovered = work.panels.find((p) => p.face === hit.object);
    }
    canvas.style.cursor = hovered ? 'pointer' : '';

    // sign over the bay
    sign.visible = fin > 0.01;
    sign.children.forEach((m, i) => {
      const k = smooth(0.3 + i * 0.035, 0.7 + i * 0.035, fin);
      m.position.y = m.userData.y + (1 - k) * -14 + Math.sin(elapsed * 1.2 + i * 0.5) * 0.4;
      m.material.opacity = k;
    });

    // ---- audio
    const nearSea = st.s < route.nearest(0, 12) + 30 ? 1 : st.s > A.land - 40 ? 0.9 : fly * 0.6;
    const city = st.s > 40 && st.s < A.take ? 1 : st.s > A.land ? 0.5 : 0;
    audio.update(st.started ? st.speed : 0, nearSea, city, rainAmt, U.uNight.value);

    // ---- UI
    syncUI(ch);
    composer.render();
  }

  function updateRain(amt, dt) {
    const r = world.rain;
    r.mat.opacity = amt * 0.42;
    r.mesh.visible = amt > 0.01;
    if (!r.mesh.visible) return;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < r.seeds.length; i++) {
      const sd = r.seeds[i];
      sd[1] -= sd[3] * dt;
      if (sd[1] < 0) sd[1] += 70;
      const x = cx + sd[0], y = cy - 35 + sd[1], z = cz + sd[2];
      r.pos[i * 6] = x; r.pos[i * 6 + 1] = y; r.pos[i * 6 + 2] = z;
      r.pos[i * 6 + 3] = x + 0.12; r.pos[i * 6 + 4] = y - 1.5; r.pos[i * 6 + 5] = z + 0.05;
    }
    r.g.attributes.position.needsUpdate = true;
  }

  function syncUI(ch) {
    if (ch !== st.chapter) {
      st.chapter = ch;
      const c = D.CHAPTERS[ch];
      $('#stampNo').textContent = c.no;
      $('#stampName').textContent = c.name;
      $('#stampCoord').textContent = c.coord;
      $('#mapStop').textContent = c.name;
      const el = $('#stamp'); el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip');
      map.setStop(ch);
    }
    const s = st.s;
    for (const c of cardDefs) {
      const on = st.started && s >= c.from && s <= c.to && !st.modal;
      cardEls[c.id].classList.toggle('on', on);
    }
    // poster caption
    const cap = $('#caption');
    let near = null, nd = 1e9;
    for (const p of work.panels) { const d = Math.abs(p.s - 10 - s); if (d < nd) { nd = d; near = p; } }
    const show = st.started && CH[ch].id === 'work' && nd < 28;
    if (show && cap.dataset.id !== near.project.id) {
      const p = near.project;
      cap.innerHTML = `<span class="cap-no">${p.no} / 0${D.PROJECTS.length}</span><span class="cap-title">${p.title}</span><span class="cap-kind">${p.kind} · Click the poster</span>`;
      cap.dataset.id = p.id;
    }
    cap.classList.toggle('on', show);
    // progress + map
    const prog = s / route.L;
    $('#progressBar').style.transform = `scaleX(${prog})`;
    map.setPos(rider.root.position.x, rider.root.position.z, prog);
    $('#mapKm').textContent = ((s / 1000) * 3.1).toFixed(1) + ' km';
    // contact clock
    clockTick -= 1;
    if (clockTick <= 0) {
      clockTick = 30;
      const t = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date());
      const el = document.getElementById('bomTime');
      if (el) el.textContent = t + ' in Bombay';
    }
  }

  function buildMap(route) {
    const svg = $('#mapSvg');
    const poly = landPolygon();
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    const minX = Math.min(...xs) - 10, maxX = Math.max(...xs, 10) + 10, minZ = Math.min(...zs) - 10, maxZ = 110;
    const w = maxX - minX, h = maxZ - minZ;
    svg.setAttribute('viewBox', `0 0 ${w.toFixed(0)} ${h.toFixed(0)}`);
    const P = (x, z) => `${(x - minX).toFixed(1)},${(z - minZ).toFixed(1)}`;
    const coast = poly.map(([x, z]) => P(x, z)).join(' ');
    const pts = [];
    for (let s = 0; s <= route.L; s += 8) { route.sample(s, S); pts.push(P(S.p.x, S.p.z)); }
    const sw = w / 100;
    svg.innerHTML = `
      <polygon class="coast" points="${coast}" style="stroke-width:${sw * 0.8}"/>
      <polyline class="route" points="${pts.join(' ')}" style="stroke-width:${sw * 1.4};stroke-dasharray:${sw * 3} ${sw * 2.4}"/>
      <polyline class="route-done" id="mapDone" points="" style="stroke-width:${sw * 2.2}"/>
      ${CH.map((c, i) => { route.sample(c.jump, S); const [x, y] = P(S.p.x, S.p.z).split(','); return `<circle class="stop" data-i="${i}" cx="${x}" cy="${y}" r="${sw * 3.6}" style="stroke-width:${sw}"><title>${D.CHAPTERS[i].name}</title></circle>`; }).join('')}
      <circle class="me" id="mapMe" r="${sw * 4.6}" cx="0" cy="0" style="stroke-width:${sw * 1.2}"/>`;
    svg.querySelectorAll('.stop').forEach((c) => c.addEventListener('click', () => jumpTo(CH[+c.dataset.i].jump)));
    const me = svg.querySelector('#mapMe'), done = svg.querySelector('#mapDone');
    let lastN = -1;
    return {
      setPos(x, z, prog) {
        const [cx, cy] = P(x, z).split(',');
        me.setAttribute('cx', cx); me.setAttribute('cy', cy);
        const n = Math.round(prog * (pts.length - 1));
        if (n !== lastN) { lastN = n; done.setAttribute('points', pts.slice(0, n + 1).join(' ') + ' ' + P(x, z)); }
      },
      setStop(i) { svg.querySelectorAll('.stop').forEach((c) => c.classList.toggle('on', +c.dataset.i <= i)); },
    };
  }

  // debug hook: __sobo.snap(distance) puts the rider there and renders
  window.__sobo = {
    st, route, A, jumpTo, start, renderer, scene, step, composer, bloom, grade, skyEnv, sun, perf, ao, hemi, LK, world, finalePos, finaleLook, placeSign, sign, openModal, openMenu,
    snap(s) { st.jump = null; st.s = st.target = st.prevS = s; st.startBlend = 1; st.snap = true; step(0.016); step(0.016); return s; },
  };
  tick();
}

// ------------------------------------------------------------------ the sign
async function buildSign(group) {
  let font;
  try {
    font = await Promise.race([
      new Promise((res, rej) => new FontLoader().load('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/fonts/gentilis_bold.typeface.json', res, undefined, rej)),
      new Promise((_, rej) => setTimeout(() => rej(new Error('font timeout')), 8000)),
    ]);
  } catch { return group; }
  const text = 'MILTE HAIN';
  const size = 11, gap = 2.2;
  const mats = [];
  const letters = [];
  let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += size * 0.55; continue; }
    const geo = new TextGeometry(ch, { font, size, depth: 2.2, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.22, bevelSegments: 2 });
    geo.computeBoundingBox();
    const w = geo.boundingBox.max.x - geo.boundingBox.min.x;
    const m = new THREE.MeshStandardMaterial({ color: '#ffe9c4', emissive: '#ffb347', emissiveIntensity: 1.4, roughness: 0.4, transparent: true, opacity: 0 });
    mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.x = x - geo.boundingBox.min.x;
    letters.push(mesh);
    x += w + gap;
  }
  const total = x - gap;
  letters.forEach((m) => { m.position.x -= total / 2; m.userData.y = 0; group.add(m); });
}

// ------------------------------------------------------------------ cards
function buildCards() {
  const c = D.CHAPTERS;
  const eb = (i, extra = '') => `<p class="card-eyebrow"><span><b>${c[i].no}</b> · ${c[i].name}</span><span>${extra || c[i].what}</span></p>`;
  const html = `
  <article class="card" id="card-hello">
    ${eb(0)}
    <h2>${D.HELLO.title}</h2>
    <p>${D.HELLO.body}</p>
    <p class="card-hint">${D.HELLO.hint}</p>
  </article>
  <article class="card" id="card-about">
    ${eb(1)}
    <h2>${D.ABOUT.title}</h2>
    <p>${D.ABOUT.body}</p>
    <dl class="facts">${D.ABOUT.facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
  </article>
  <article class="card" id="card-services">
    ${eb(2)}
    <h2>${D.SERVICES.title}</h2>
    <ul class="svc">${D.SERVICES.items.map(([t, d], i) => `<li><span class="n">0${i + 1}</span><strong>${t}</strong><span class="d">${d}</span></li>`).join('')}</ul>
    <div class="chips">${D.SERVICES.stack.map((s) => `<span>${s}</span>`).join('')}</div>
  </article>
  <article class="card" id="card-work">
    ${eb(3)}
    <h2>${D.WORK_INTRO.title}</h2>
    <p>${D.WORK_INTRO.body}</p>
    <ol class="timeline">${D.PROJECTS.map((p) => `<li><span class="when">${p.no} · ${p.year}</span><strong>${p.title}</strong><span class="d">${p.kind}</span></li>`).join('')}</ol>
  </article>
  <article class="card" id="card-exp">
    ${eb(4)}
    <h2>Eleven years along the necklace.</h2>
    <ol class="timeline">${D.EXPERIENCE.map(([w, r, d]) => `<li><span class="when">${w}</span><strong>${r}</strong><span class="d">${d}</span></li>`).join('')}</ol>
  </article>
  <article class="card" id="card-rec">
    ${eb(4, 'Recognition')}
    <h2>A few lights along the way.</h2>
    <div class="stats">${D.RECOGNITION.map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>
  </article>
  <article class="card" id="card-words">
    ${eb(4, 'Kind words')}
    <ul class="quotes">${D.WORDS.map(([q, n, r]) => `<li><q>${q}</q><cite>${n} · ${r}</cite></li>`).join('')}</ul>
  </article>
  <article class="card card-contact" id="card-contact">
    ${eb(5)}
    <h2>${D.CONTACT.title}<small>${D.CONTACT.sub}</small></h2>
    <p>${D.CONTACT.body}</p>
    <a class="mail" href="mailto:${D.PERSON.email}">${D.PERSON.email} <span aria-hidden="true">↗</span></a>
    <ul class="socials">${D.PERSON.socials.map((s) => `<li><a href="${s.href}">${s.label}<span>${s.handle}</span></a></li>`).join('')}</ul>
    <div class="contact-foot"><span class="avail">${D.PERSON.availability}</span><span id="bomTime"></span></div>
    <button class="btn btn-ghost btn-small again" type="button" data-again>↺ Ride again from the Gateway</button>
  </article>`;
  $('#cards').innerHTML = html;
}

boot().catch((err) => {
  console.error(err);
  $('#loaderStep').textContent = 'Something went wrong loading the city. Try a refresh, or a browser with WebGL.';
});
