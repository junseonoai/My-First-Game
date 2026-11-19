/* 바람골 농장 — 게임 진행: 플레이어, 카메라, 농사, 주민, 하루의 흐름, 저장 */
'use strict';

const SAVE_KEY = 'windhollow.save.v1';
const SET_KEY = 'windhollow.settings.v1';
const V3 = THREE.Vector3;

let S = null;
let SETTINGS = { muted: false, music: 0.5, hires: false, dither: true };
let scene, camera, P;
const NPC_RT = {};
const G = {
  mode: 'boot', busy: 0, t: 0, lock: null, hint: null, hintT: 0, recenter: 0, aAction: null,
  area: null, areaT: 0, areaShown: null, fish: null, slimes: [], drops: [], forage: [], cropMeshes: {}, sprMeshes: {},
  soilDirty: false, cullT: 0, slimeT: 2, fullT: 0, warned: {}, override: {}, musicT: 0, mapT: 0, spinners: [], active: new Set(),
  ending: false, titlePhase: 'press', titleSel: 0, season: -1,
};
const CAM = { pos: new V3(-22, 7, 4), look: new V3(-30, 1.3, -8), cut: null, fp: null, dist: 7.4, h: 3.1, fov: 55 };

// ---------- 작은 도움 함수 ----------
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
function absDay() { return (S.year - 1) * 112 + S.season * 28 + S.day; }
function weekday() { return (absDay() - 1) % 7; }
function timeStr(t) {
  const m = Math.floor(t / 10) * 10; const h = Math.floor(m / 60) % 24; const mm = m % 60;
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${h < 12 ? '오전' : '오후'} ${hh}:${String(mm).padStart(2, '0')}`;
}
const WX_NAME = { sun: '맑음', rain: '비', snow: '눈' };
const WX_ICON = {
  sun: '<svg viewBox="0 0 20 20" aria-label="맑음"><circle cx="10" cy="10" r="4.2" fill="#ffd34a"/><g stroke="#ffd34a" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.5v2.4M10 16.1v2.4M1.5 10h2.4M16.1 10h2.4M4 4l1.7 1.7M14.3 14.3L16 16M4 16l1.7-1.7M14.3 5.7L16 4"/></g></svg>',
  rain: '<svg viewBox="0 0 20 20" aria-label="비"><path d="M5 11.5a3.5 3.5 0 0 1 .6-6.9A4.6 4.6 0 0 1 14.4 6a3 3 0 0 1 .6 5.5z" fill="#c9d4e4"/><g stroke="#7fb6ff" stroke-width="1.6" stroke-linecap="round"><path d="M6.5 14l-1 3M10.5 14l-1 3M14.5 14l-1 3"/></g></svg>',
  snow: '<svg viewBox="0 0 20 20" aria-label="눈"><path d="M5 11.5a3.5 3.5 0 0 1 .6-6.9A4.6 4.6 0 0 1 14.4 6a3 3 0 0 1 .6 5.5z" fill="#e4ecf6"/><g fill="#fff"><circle cx="6" cy="15.5" r="1.3"/><circle cx="10" cy="17" r="1.3"/><circle cx="14" cy="15.5" r="1.3"/></g></svg>',
};
function toolName(id, lvl) { const l = lvl == null ? S.tools[id] : lvl; return `${TOOL_LEVELS[Math.max(0, l)]} ${TOOLS[id].name}`; }
function turnToward(a, b, step) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + clamp(d, -step, step); }
function facing() { return { x: Math.sin(P.rot), z: Math.cos(P.rot) }; }

// ---------- 소지품 ----------
function addItem(id, n = 1) {
  const max = ITEMS[id].stack;
  for (const s of S.inv) if (s && s.id === id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; if (!n) return 0; }
  for (let i = 0; i < S.inv.length; i++) if (!S.inv[i]) { const k = Math.min(n, max); S.inv[i] = { id, n: k }; n -= k; if (!n) return 0; }
  return n;
}
function countItem(id) { return S.inv.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0); }
function removeItem(id, n = 1) {
  if (countItem(id) < n) return false;
  for (let i = S.inv.length - 1; i >= 0 && n > 0; i--) {
    const s = S.inv[i];
    if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) S.inv[i] = null; }
  }
  return true;
}
function takeSlot(i, n) { const s = S.inv[i]; if (!s) return; s.n -= n; if (s.n <= 0) S.inv[i] = null; }
function assignC(k, id) {
  const j = S.c.indexOf(id);
  if (j >= 0 && j !== k) S.c[j] = S.c[k];
  S.c[k] = id;
}
function eatItem(id) {
  const d = ITEMS[id];
  if (!removeItem(id, 1)) return;
  S.energy = Math.min(S.maxEnergy, S.energy + (d.energy || 0));
  S.hp = Math.min(S.maxHp, S.hp + (d.hp || 0));
  AUDIO.sfx('eat');
  UI.toast(`${josa(d.name, '을', '를')} 먹었다. 기력 +${d.energy || 0}`, iconFor(id));
  if (P && !P.act) P.act = { kind: 'eat', mode: 'eat', dur: 0.7 };
}

// ---------- 저장 ----------
function defaultState(name) {
  const f = {}; for (const id of Object.keys(NPCS)) f[id] = { p: 0, talk: 0, gift: 0, met: false };
  return {
    v: 1, name, farm: josa(name, '이네', '네') + ' 농장',
    day: 1, season: 0, year: 1, time: DAY_START,
    gold: 500, energy: 100, maxEnergy: 100, hp: 6, maxHp: 6,
    tools: { hoe: 0, can: 0, axe: 0, pick: 0, sword: 0, rod: -2 }, water: CAN_CAPACITY[0],
    inv: Array(18).fill(null), c: ['hoe', 'can', 's_turnip'],
    tiles: {}, gone: {}, forage: [], forageDay: 0, f,
    bundles: {}, bundlesDone: [], req: null, offer: null, up: null, ship: [],
    wx: 'sun', tmr: 'sun', stats: { earned: 0, fish: 0, slimes: 0, crops: 0, caught: {} }, flags: {},
  };
}
function migrate(s) {
  const d = defaultState(s.name || '농부');
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  for (const id of Object.keys(NPCS)) if (!s.f[id]) s.f[id] = d.f[id];
  if (!s.stats.caught) s.stats.caught = {};
  return s;
}
function saveGame() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); return true; } catch (e) { UI.toast('저장하지 못했어요. 이 브라우저는 저장소를 막고 있어요.'); return false; }
}
function loadSave() { try { const s = localStorage.getItem(SAVE_KEY); return s ? migrate(JSON.parse(s)) : null; } catch (e) { return null; } }
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(SETTINGS)); } catch (e) { /* 저장소 없음 */ } }
function loadSettings() {
  try { const s = JSON.parse(localStorage.getItem(SET_KEY) || 'null'); if (s) Object.assign(SETTINGS, s); } catch (e) { /* 기본값 */ }
  AUDIO.setMuted(!!SETTINGS.muted); AUDIO.setMusicVol(SETTINGS.music);
  GFX.settings.hires = !!SETTINGS.hires; GFX.settings.dither = SETTINGS.dither !== false;
}

// ---------- 주민 길찾기 ----------
const NAV = {
  house: [-27, -8.6], farmGate: [-9, -7], junction: [0, -1], villageW: [12, 0],
  pW: [25.8, 1.2], pN: [32, -5.5], pE: [38.2, 1.2], pS: [32, 6.6],
  shopSide: [25, -8.2], shopBack: [24.4, -9.45], smithSide: [40.3, -8.0], smithBack: [41.2, -9.35],
  dodamDoor: [20, 11.2], hanuiDoor: [44, 11.2],
  forestS: [0, -12], forestMid: [0, -24], pondPath: [-3, -33], pondSpot: [-5.5, -38.8],
  meadow: [0, 18], riverSpot: [3, 0],
};
const NAV_EDGES = [['house', 'farmGate'], ['farmGate', 'junction'], ['junction', 'villageW'], ['villageW', 'pW'], ['pW', 'pN'], ['pN', 'pE'], ['pE', 'pS'], ['pS', 'pW'],
  ['pW', 'shopSide'], ['shopSide', 'shopBack'], ['pN', 'smithSide'], ['pE', 'smithSide'], ['smithSide', 'smithBack'], ['pS', 'dodamDoor'], ['pS', 'hanuiDoor'],
  ['junction', 'forestS'], ['forestS', 'forestMid'], ['forestMid', 'pondPath'], ['pondPath', 'pondSpot'], ['junction', 'meadow'], ['meadow', 'riverSpot']];
const LOC = {
  home_dodam: { node: 'dodamDoor', x: 20, z: 11.2, home: true },
  home_hanui: { node: 'hanuiDoor', x: 44, z: 11.2, home: true },
  home_boram: { node: 'shopBack', x: 24.4, z: -9.45, home: true },
  home_musoe: { node: 'smithBack', x: 41.2, z: -9.35, home: true },
  towerBench: { node: 'pS', x: 28, z: 5.15, rot: Math.PI, sit: true },
  shopCounter: { node: 'shopBack', x: 22, z: -9.45, rot: 0, reach: 3.4 },
  anvil: { node: 'smithBack', x: 43, z: -9.4, rot: 0, reach: 3.2 },
  plazaW: { node: 'pW', x: 26.8, z: -1.6, rot: Math.PI / 2 },
  plazaE: { node: 'pE', x: 37.4, z: -1.4, rot: -Math.PI / 2 },
  plazaS: { node: 'pS', x: 34.2, z: 6.5, rot: Math.PI },
  pond: { node: 'pondSpot', x: -5.8, z: -39.2, rot: -1.79 },
  riverBank: { node: 'riverSpot', x: 3, z: 0, rot: 0 },
  farmIntro: { node: 'house', x: -27.2, z: -6.6, rot: -2.24 },
};
function initNav() {
  const rz = WORLD.riverZ(3) - 5.6;
  NAV.riverSpot[1] = rz - 1.2; LOC.riverBank.z = rz;
}
function navRoute(fromX, fromZ, toNode) {
  let best = null, bd = 1e9;
  for (const [k, p] of Object.entries(NAV)) { const d = Math.hypot(p[0] - fromX, p[1] - fromZ); if (d < bd) { bd = d; best = k; } }
  const adj = {}; for (const [a, b] of NAV_EDGES) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  const prev = { [best]: null }; const q = [best];
  while (q.length) { const c = q.shift(); if (c === toNode) break; for (const n of adj[c] || []) if (!(n in prev)) { prev[n] = c; q.push(n); } }
  const path = []; let c = toNode; if (!(c in prev)) return [];
  while (c) { path.unshift(NAV[c]); c = prev[c]; }
  return path.map((p) => ({ x: p[0], z: p[1] }));
}

// ---------- 시작 ----------
function boot(hotData) {
  loadSettings();
  const canvas = $('gl');
  GFX.init(canvas);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, GFX.aspect, 0.1, 420);
  WORLD.build(scene);
  initNav();
  makePlayer();
  makeNPCs();
  makeMarkers();
  UI.init();
  INPUT.bindButtons($('pad'));
  INPUT.bindStage($('stage'), $('stick'));
  INPUT.onAny(() => AUDIO.init());
  window.addEventListener('resize', onResize);
  onResize();
  bindTitle();
  if (window.claude && window.claude.hot && typeof window.claude.hot.snapshot === 'function') {
    try { window.claude.hot.snapshot(() => ({ save: S && G.mode === 'play' ? JSON.stringify(S) : null })); } catch (e) { /* 선택 기능 */ }
  }
  if (hotData && hotData.save) { try { resumeGame(migrate(JSON.parse(hotData.save)), true); } catch (e) { showTitle(); } }
  else showTitle();
  $('boot').hidden = true;
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    try { frame(dt); } catch (e) { console.error(e); }
  }
  requestAnimationFrame(loop);
}
function onResize() {
  GFX.resize();
  const portrait = GFX.aspect < 0.9;
  camera.aspect = GFX.aspect; camera.fov = portrait ? 66 : 55; camera.updateProjectionMatrix();
  CAM.dist = portrait ? 9 : 7.4; CAM.h = portrait ? 3.8 : 3.1;
}

// ---------- 플레이어 ----------
function makePlayer() {
  const ch = makeCharacter({ skin: 0xf0c49a, shirt: 0xf4ecd8, pants: 0x3b62b0, overalls: true, hair: 0x6a3a1e, hat: 'straw', scarf: 0xd8402e, boots: 0x5a3a22 });
  scene.add(ch.root);
  P = { ch, x: -30, z: -8.8, y: 0, rot: 0, act: null, invuln: 0, knock: 0, kx: 0, kz: 0, phase: 0, walk: 0, pose: null, heldKey: '', held: null };
  const bs = toolModel('sword', 0); bs.position.set(-0.24, 0.42, -0.02); bs.rotation.set(0, 0, 0.6); ch.back.add(bs); P.backSword = bs;
  P.light = new THREE.PointLight(0xffd59a, 0, 11, 2); scene.add(P.light);
}
function setHeld(id) {
  const lvl = id && TOOLS[id] ? Math.max(0, S.tools[id]) : 0;
  const key = id ? id + lvl : '';
  if (key === P.heldKey) return;
  P.heldKey = key;
  if (P.held) { P.ch.hand.remove(P.held); P.held = null; }
  if (id === 'sword' || !id) { P.backSword.visible = !id; }
  if (!id) { P.backSword.visible = true; return; }
  P.backSword.visible = id !== 'sword';
  if (id === 'sword') { P.backSword.parent.remove(P.backSword); const nb = toolModel('sword', lvl); nb.position.copy(P.backSword.position); nb.rotation.copy(P.backSword.rotation); nb.visible = false; P.ch.back.add(nb); P.backSword = nb; }
  P.held = toolModel(id, lvl);
  const rot = { hoe: [0.4, 0, 0], axe: [0.4, 0, 0], pick: [0.4, 0, 0], can: [1.25, 0, 0], rod: [-0.9, 0, 0], sword: [0, 0, 0] }[id] || [0, 0, 0];
  P.held.rotation.set(...rot);
  P.ch.hand.add(P.held);
}
function resolveCollisions(x, z, r, self) {
  for (const o of WORLD.objects) {
    if (o.gone || !o.solid) continue;
    const dx = x - o.x, dz = z - o.z;
    if (dx > 3 || dx < -3 || dz > 3 || dz < -3) continue;
    const rr = r + o.r, d2 = dx * dx + dz * dz;
    if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; x = o.x + dx / d * rr; z = o.z + dz / d * rr; }
  }
  for (const c of WORLD.circles) {
    const dx = x - c.x, dz = z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
    if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; x = c.x + dx / d * rr; z = c.z + dz / d * rr; }
  }
  for (const b of WORLD.boxes) {
    if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue;
    const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
    const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
    if (d2 > r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; }
    else {
      const pl = x - b.x0, pr = b.x1 - x, pt = z - b.z0, pb = b.z1 - z, m = Math.min(pl, pr, pt, pb);
      if (m === pl) x = b.x0 - r; else if (m === pr) x = b.x1 + r; else if (m === pt) z = b.z0 - r; else z = b.z1 + r;
    }
  }
  if (self === P) for (const n of Object.values(NPC_RT)) {
    if (n.hidden) continue;
    const dx = x - n.x, dz = z - n.z, rr = r + 0.32, d2 = dx * dx + dz * dz;
    if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; x = n.x + dx / d * rr; z = n.z + dz / d * rr; }
  }
  return [x, z];
}
function moveEntity(e, dx, dz, r) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
  for (let s = 0; s < steps; s++) {
    let [nx, nz] = resolveCollisions(e.x + dx / steps, e.z + dz / steps, r, e);
    if (!WORLD.walkable(nx, nz)) {
      if (WORLD.walkable(nx, e.z)) nz = e.z; else if (WORLD.walkable(e.x, nz)) nx = e.x; else { nx = e.x; nz = e.z; }
      [nx, nz] = resolveCollisions(nx, nz, r, e);
      if (!WORLD.walkable(nx, nz)) { nx = e.x; nz = e.z; }
    }
    e.x = nx; e.z = nz;
  }
}
function camFwd() {
  let x = P.x - CAM.pos.x, z = P.z - CAM.pos.z;
  if (CAM.cut) { x = Math.sin(P.rot); z = Math.cos(P.rot); }
  const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l };
}

function updatePlayer(dt, blocked) {
  const ch = P.ch;
  P.invuln = Math.max(0, P.invuln - dt);
  let moving = 0;
  if (P.knock > 0) { P.knock -= dt; moveEntity(P, P.kx * dt, P.kz * dt, 0.35); }
  const canCtrl = !blocked && !G.fish && !CAM.fp;
  if (P.act) {
    const a = P.act; a.t = (a.t || 0) + dt;
    const k = a.t / a.dur;
    if (a.move) { moveEntity(P, Math.sin(P.rot) * a.move * dt, Math.cos(P.rot) * a.move * dt, 0.35); moving = 3; }
    if (!a.hit && k >= (a.hitAt == null ? 1 : a.hitAt)) { a.hit = true; if (a.onHit) a.onHit(); }
    if (k >= 1 && P.act === a) { P.act = null; if (a.onEnd) a.onEnd(); }
  } else if (canCtrl && INPUT.pad.mag > 0) {
    const f = camFwd();
    const rx = -f.z, rz = f.x;
    let mx = f.x * INPUT.pad.y + rx * INPUT.pad.x, mz = f.z * INPUT.pad.y + rz * INPUT.pad.x;
    const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    const run = INPUT.pad.mag > 0.62;
    const spd = (run ? 5.4 : 2.3) * (S.energy <= 0 ? 0.7 : 1) * (G.lock ? 0.8 : 1);
    moveEntity(P, mx * spd * dt, mz * spd * dt, 0.35);
    moving = spd;
    if (!G.lock && !INPUT.held('Z')) P.rot = turnToward(P.rot, Math.atan2(mx, mz), dt * 14);
  }
  if (G.lock && !blocked) { const t = G.lock; P.rot = turnToward(P.rot, Math.atan2(t.x - P.x, t.z - P.z), dt * 12); }
  P.y = WORLD.groundY(P.x, P.z);
  P.walk = lerp(P.walk, moving ? Math.min(1, moving / 5.4 + 0.3) : 0, 1 - Math.exp(-dt * 12));
  P.phase += dt * moving * 2.1;
  const mode = P.act ? P.act.mode : (P.pose || 'idle');
  poseCharacter(ch, { mode, walk: P.act && !P.act.move ? 0 : P.walk, phase: P.phase, act: P.act ? Math.min(1, P.act.t / P.act.dur) : 0 }, G.t);
  ch.root.position.set(P.x, P.y, P.z);
  ch.root.rotation.y = P.rot;
  ch.root.visible = !CAM.fp && !(P.invuln > 0 && Math.floor(G.t * 18) % 2);
  // 손에 든 것
  let held = P.act && P.act.tool ? P.act.tool : null;
  if (G.fish) held = 'rod';
  setHeld(held);
  if (held === 'can' && P.held) P.held.rotation.x = 1.25 + (P.act ? Math.sin(Math.min(1, P.act.t / P.act.dur) * Math.PI) * 0.7 : 0);
  // 밤에는 등불
  const night = WORLD.skyAt(S.time, S.wx).night;
  P.light.intensity = night > 0.3 ? smooth(0.3, 0.8, night) * 1.5 : 0;
  P.light.position.set(P.x, P.y + 1.7, P.z);
}

// ---------- 카메라 ----------
const _v = new V3(), _v2 = new V3();
function updateCamera(dt) {
  if (G.mode === 'title') {
    const a = G.t * 0.045 + 1.2;
    CAM.pos.set(-12 + Math.cos(a) * 26, 17 + Math.sin(a * 0.7) * 2, 2 + Math.sin(a) * 24);
    CAM.look.set(-8, 1, -6);
    camera.position.copy(CAM.pos); camera.lookAt(CAM.look);
    return;
  }
  if (CAM.cut) {
    const k = 1 - Math.exp(-dt * (CAM.cut.speed || 5));
    CAM.pos.lerp(CAM.cut.pos, k); CAM.look.lerp(CAM.cut.look, k);
    camera.position.copy(CAM.pos); camera.lookAt(CAM.look);
    return;
  }
  if (CAM.fp) {
    const n = INPUT.pad;
    CAM.fp.yaw -= n.x * dt * 1.8; CAM.fp.pitch = clamp(CAM.fp.pitch + n.y * dt * 1.4, -0.9, 0.9);
    CAM.fp.yaw -= INPUT.takeCam();
    const eye = _v.set(P.x, P.y + 1.45, P.z);
    camera.position.copy(eye);
    camera.lookAt(eye.x + Math.sin(CAM.fp.yaw) * Math.cos(CAM.fp.pitch), eye.y + Math.sin(CAM.fp.pitch), eye.z + Math.cos(CAM.fp.yaw) * Math.cos(CAM.fp.pitch));
    CAM.pos.copy(camera.position);
    return;
  }
  let ox = CAM.pos.x - P.x, oz = CAM.pos.z - P.z;
  let ang = Math.atan2(ox, oz);
  const drag = INPUT.takeCam();
  if (drag) ang -= drag;
  if (G.lock) {
    const t = G.lock;
    const want = Math.atan2(P.x - t.x, P.z - t.z) + 0.25;
    ang = turnToward(ang, want, dt * 4.5);
  } else if (G.recenter > 0) {
    G.recenter -= dt;
    ang = turnToward(ang, P.rot + Math.PI, dt * 9);
  }
  const dist = G.lock ? CAM.dist * 0.92 : CAM.dist;
  const want = _v.set(P.x + Math.sin(ang) * dist, P.y + CAM.h + (G.lock ? -0.4 : 0), P.z + Math.cos(ang) * dist);
  // 건물에 가리지 않게
  const head = _v2.set(P.x, P.y + 1.4, P.z);
  let lastFree = 0;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const x = lerp(head.x, want.x, t), z = lerp(head.z, want.z, t), y = lerp(head.y, want.y, t);
    let hit = y < WORLD.height(x, z) + 0.5;
    if (!hit) for (const b of WORLD.boxes) if (x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3 && b.x1 - b.x0 > 1.2 && b.z1 - b.z0 > 1.2 && y < 4.8) { hit = true; break; }
    if (hit) break;
    lastFree = t;
  }
  const tt = Math.max(0.25, lastFree);
  want.set(lerp(head.x, want.x, tt), lerp(head.y, want.y, tt), lerp(head.z, want.z, tt));
  CAM.pos.x = want.x; CAM.pos.z = want.z;
  CAM.pos.y = lerp(CAM.pos.y, Math.max(want.y, WORLD.height(want.x, want.z) + 0.8), 1 - Math.exp(-dt * 7));
  const lookT = _v2.set(P.x, P.y + 1.25, P.z);
  if (G.lock) lookT.lerp(_v.set(G.lock.x, G.lock.y - 0.6, G.lock.z), 0.38);
  CAM.look.lerp(lookT, 1 - Math.exp(-dt * 10));
  camera.position.copy(CAM.pos); camera.lookAt(CAM.look);
}

// ---------- 주목 (Z) ----------
let arrow, reticle, tileCursor, bobber, fishLine;
function makeMarkers() {
  arrow = new THREE.Mesh(coneG(0.2, 0.4, 4), new THREE.MeshBasicMaterial({ color: 0x8fe0ff, fog: false }));
  arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  reticle = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(coneG(0.13, 0.32, 3), new THREE.MeshBasicMaterial({ color: 0xffd040, fog: false }));
    const a = i * Math.PI / 2; m.position.set(Math.cos(a), 0, Math.sin(a)); m.rotation.z = Math.PI / 2; m.rotation.y = -a + Math.PI;
    reticle.add(m);
  }
  reticle.visible = false; scene.add(reticle);
  const tc = document.createElement('canvas'); tc.width = tc.height = 32; const cx = tc.getContext('2d');
  cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = 3; cx.strokeRect(2, 2, 28, 28);
  tileCursor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tc), transparent: true, opacity: 0.55, depthWrite: false }));
  tileCursor.rotation.x = -Math.PI / 2; tileCursor.visible = false; scene.add(tileCursor);
  bobber = cachedModel('bobber', (b) => { b.add(sphG(0.09, 6, 4), 0xe8322f, M(0, 0.05, 0)); b.add(sphG(0.085, 6, 3), 0xffffff, M(0, -0.01, 0)); });
  bobber.visible = false; scene.add(bobber);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  fishLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.8 }));
  fishLine.frustumCulled = false; fishLine.visible = false; scene.add(fishLine);
}
function targetCandidates() {
  const list = [];
  for (const n of Object.values(NPC_RT)) if (!n.hidden) list.push({ kind: 'npc', ref: n, x: n.x, z: n.z, y: n.y + 2.0 * n.def.look.height + 0.25 });
  for (const s of G.slimes) if (!s.dead) list.push({ kind: 'slime', ref: s, x: s.x, z: s.z, y: s.y + 1.25 });
  for (const sp of WORLD.spots) if (sp.target) list.push({ kind: 'spot', ref: sp, x: sp.x, z: sp.z, y: WORLD.height(sp.x, sp.z) + 2.1 });
  return list;
}
function bestTarget(maxD = 10, exclude) {
  const f = camFwd(); let best = null, bs = 1e9;
  for (const c of targetCandidates()) {
    if (exclude && c.ref === exclude) continue;
    const dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz);
    if (d > maxD || d < 0.05) continue;
    const dot = (dx * f.x + dz * f.z) / d;
    if (dot < 0.15) continue;
    const pf = (dx * Math.sin(P.rot) + dz * Math.cos(P.rot)) / d;
    const score = d * (1.6 - 0.6 * Math.max(dot, pf)) * (c.kind === 'slime' ? 0.7 : 1);
    if (score < bs) { bs = score; best = c; }
  }
  return best;
}
function refreshLock() {
  if (!G.lock) return;
  const r = G.lock.ref;
  if ((r.hidden) || (r.dead)) { G.lock = null; return; }
  if (G.lock.kind === 'npc') { G.lock.x = r.x; G.lock.z = r.z; G.lock.y = r.y + 2.0 * r.def.look.height + 0.25; }
  else if (G.lock.kind === 'slime') { G.lock.x = r.x; G.lock.z = r.z; G.lock.y = r.y + 1.25; }
  if (Math.hypot(G.lock.x - P.x, G.lock.z - P.z) > 15) G.lock = null;
}
function pressZ() {
  if (G.lock) {
    const nx = bestTarget(12, G.lock.ref);
    G.lock = nx || null;
    AUDIO.sfx(nx ? 'cursor' : 'cancel');
    return;
  }
  const t = bestTarget();
  if (t) { G.lock = t; AUDIO.sfx('select'); }
  else { G.recenter = 0.35; }
}
function updateMarkers(dt) {
  G.hintT -= dt;
  if (G.hintT <= 0) { G.hintT = 0.15; G.hint = G.lock ? null : bestTarget(9); }
  const t = G.lock || G.hint;
  const show = t && !CAM.cut && !CAM.fp && !UI.blocking() && G.busy === 0;
  arrow.visible = !!show;
  if (show) {
    arrow.position.set(t.x, t.y + 0.35 + Math.sin(G.t * 5) * 0.12, t.z);
    arrow.rotation.y = G.t * 2;
    arrow.material.color.setHex(t.kind === 'slime' ? (G.lock ? 0xff6a3a : 0xffd040) : (G.lock ? 0x5ac8ff : 0xa8e8ff));
  }
  reticle.visible = !!(show && G.lock);
  if (reticle.visible) {
    const k = 0.75 + Math.abs(Math.sin(G.t * 3)) * 0.35;
    reticle.position.set(G.lock.x, G.lock.y - (G.lock.kind === 'slime' ? 0.75 : 1.0), G.lock.z);
    reticle.scale.setScalar(k); reticle.rotation.y = G.t * 1.6;
    reticle.lookAt(camera.position.x, reticle.position.y, camera.position.z); reticle.rotateX(Math.PI / 2);
  }
  // 밭 칸 표시
  const onFarm = WORLD.region(P.x, P.z) === 'farm';
  const [ti, tj] = frontTile();
  const showTile = onFarm && WORLD.tillable(ti, tj) && !P.act && !UI.blocking() && G.busy === 0 && !CAM.fp && !G.fish;
  tileCursor.visible = showTile;
  if (showTile) tileCursor.position.set(ti + 0.5, WORLD.groundY(ti + 0.5, tj + 0.5) + 0.06, tj + 0.5);
}

// ---------- 밭 ----------
function frontDir() { const f = facing(); return Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z)]; }
function frontTile() { const [dx, dz] = frontDir(); return [Math.floor(P.x) + dx, Math.floor(P.z) + dz]; }
function patternTiles(lvl) {
  const [dx, dz] = frontDir(); const [bi, bj] = frontTile(); const px = -dz, pz = dx;
  const out = [[bi, bj]];
  if (lvl >= 1) out.push([bi + px, bj + pz], [bi - px, bj - pz]);
  if (lvl >= 2) for (const k of [-1, 0, 1]) out.push([bi + dx + px * k, bj + dz + pz * k]);
  if (lvl >= 3) for (const k of [-1, 0, 1]) out.push([bi + 2 * dx + px * k, bj + 2 * dz + pz * k]);
  return out;
}
function tileBlocked(i, j) {
  const cx = i + 0.5, cz = j + 0.5;
  for (const o of WORLD.objects) if (!o.gone && Math.abs(o.x - cx) < o.r + 0.45 && Math.abs(o.z - cz) < o.r + 0.45) return true;
  for (const c of WORLD.circles) if (Math.abs(c.x - cx) < c.r + 0.45 && Math.abs(c.z - cz) < c.r + 0.45) return true;
  return false;
}
function cropStage(c) {
  const d = CROPS[c.id].days;
  if (c.dead) return 2;
  if (c.age >= d) return 4;
  if (c.age <= 0) return 0;
  return 1 + Math.min(2, Math.floor(c.age / d * 3));
}
function refreshCrop(key) {
  if (G.cropMeshes[key]) { scene.remove(G.cropMeshes[key]); delete G.cropMeshes[key]; }
  if (G.sprMeshes[key]) { scene.remove(G.sprMeshes[key]); delete G.sprMeshes[key]; }
  const t = S.tiles[key]; if (!t) return;
  const [i, j] = key.split(',').map(Number);
  const y = WORLD.groundY(i + 0.5, j + 0.5) + 0.03;
  if (t.crop) {
    const m = cropModel(t.crop.id, cropStage(t.crop), t.crop.dead);
    m.position.set(i + 0.5, y, j + 0.5); m.rotation.y = ((i * 7 + j * 13) % 10) * 0.63;
    scene.add(m); G.cropMeshes[key] = m;
  }
  if (t.spr) {
    const m = itemModel(t.spr); m.scale.setScalar(1.7); m.position.set(i + 0.5, y, j + 0.5);
    scene.add(m); G.sprMeshes[key] = m;
  }
}
function refreshAllCrops() {
  for (const k of Object.keys(G.cropMeshes)) { scene.remove(G.cropMeshes[k]); delete G.cropMeshes[k]; }
  for (const k of Object.keys(G.sprMeshes)) { scene.remove(G.sprMeshes[k]); delete G.sprMeshes[k]; }
  for (const k of Object.keys(S.tiles)) refreshCrop(k);
  G.soilDirty = true;
}
function nearWaterFront() {
  const f = facing();
  for (const d of [0.9, 1.6, 2.4]) if (WORLD.isWater(P.x + f.x * d, P.z + f.z * d)) return true;
  return false;
}

// ---------- 도구 쓰기 ----------
function tired(cost) {
  if (S.energy >= cost) return false;
  UI.toast('너무 지쳤어요… 무언가 먹거나 잠을 자요.', null, 'tired'); AUDIO.sfx('error');
  return true;
}
function useSlot(k) {
  if (P.act) return;
  const id = S.c[k];
  if (!id) { UI.toast('START 메뉴의 소지품에서 C 버튼에 지정할 수 있어요.', null, 'noc'); AUDIO.sfx('error'); return; }
  if (TOOLS[id]) return useTool(id);
  const def = ITEMS[id];
  if (!countItem(id)) { UI.toast(`${josa(def.name, '이', '가')} 없어요.`, iconFor(id), 'none' + id); AUDIO.sfx('error'); return; }
  if (def.kind === 'seed') return plantSeed(id);
  if (def.kind === 'place') return placeSprinkler(id);
  if (def.energy) return eatItem(id);
  UI.toast(`${josa(def.name, '은', '는')} 여기서 쓸 수 없어요.`, iconFor(id), 'cant'); AUDIO.sfx('error');
}
function useTool(id) {
  const lvl = S.tools[id];
  if (lvl === -1) { UI.toast(`${josa(TOOLS[id].name, '은', '는')} 무쇠의 대장간에 맡겨 두었어요.`, null, 'away'); AUDIO.sfx('error'); return; }
  if (lvl === -2) return;
  if (id === 'sword') return slash();
  if (id === 'rod') return castRod();
  if (id === 'can') {
    if (nearWaterFront()) {
      P.act = { kind: 'tool', tool: 'can', mode: 'pour', dur: 0.7, hitAt: 0.5, onHit: () => { S.water = CAN_CAPACITY[lvl]; AUDIO.sfx('fill'); UI.toast('물뿌리개에 물을 가득 채웠어요.', iconFor('can', lvl), 'fill'); } };
      return;
    }
    if (S.water <= 0) { UI.toast('물뿌리개가 비었어요. 물가를 바라보고 쓰면 채워져요.', iconFor('can', lvl), 'empty'); AUDIO.sfx('error'); return; }
  }
  if (tired(2)) return;
  P.act = { kind: 'tool', tool: id, mode: id === 'can' ? 'pour' : 'swing', dur: id === 'can' ? 0.6 : 0.55, hitAt: id === 'can' ? 0.35 : 0.52, onHit: () => toolHit(id) };
  if (id !== 'can') AUDIO.sfx('swing');
}
function findObj(types, px, pz, reach) {
  let best = null, bd = 1e9;
  for (const o of WORLD.objects) {
    if (o.gone || o.falling || !types.includes(o.type)) continue;
    const d = Math.hypot(o.x - px, o.z - pz) - o.r;
    if (d < reach && d < bd) { bd = d; best = o; }
  }
  return best;
}
function toolHit(id) {
  const lvl = Math.max(0, S.tools[id]);
  S.energy = Math.max(0, S.energy - 2);
  const f = facing();
  const px = P.x + f.x * 0.95, pz = P.z + f.z * 0.95;
  if (id === 'hoe') {
    let n = 0;
    for (const [i, j] of patternTiles(lvl)) {
      if (!WORLD.tillable(i, j) || tileBlocked(i, j)) continue;
      const key = i + ',' + j, t = S.tiles[key];
      if (t && t.till) { if (t.crop && t.crop.dead) { delete t.crop; refreshCrop(key); n++; } continue; }
      if (t && t.spr) continue;
      S.tiles[key] = Object.assign(t || {}, { till: true, wet: false }); n++;
      WORLD.burst(i + 0.5, 0.15, j + 0.5, 0x8a5a34, 5, 1.4, 2.6);
    }
    if (n) { AUDIO.sfx('dig'); G.soilDirty = true; }
    else {
      AUDIO.sfx('thunk');
      const [i, j] = frontTile();
      if (!WORLD.tillable(i, j)) UI.toast('밭은 농장 안의 빈 땅에만 만들 수 있어요.', null, 'notill');
    }
  } else if (id === 'can') {
    let n = 0;
    for (const [i, j] of patternTiles(lvl)) {
      const key = i + ',' + j, t = S.tiles[key];
      if (S.water <= 0) break;
      if (t && t.till && !t.wet) { t.wet = true; n++; }
      WORLD.burst(i + 0.5, 0.5, j + 0.5, 0x8fc8ff, 4, 0.8, 1.5, 0.5);
    }
    if (n) S.water = Math.max(0, S.water - 1);
    AUDIO.sfx('water');
    G.soilDirty = true;
    if (S.water === 0) UI.toast('물뿌리개가 비었어요. 물가에서 채우세요.', iconFor('can', lvl), 'empty');
  } else if (id === 'axe') {
    const o = findObj(['tree', 'stump', 'twig', 'weed'], px, pz, 0.85);
    if (o) hitObj(o, [1, 2, 3, 5][lvl], 'axe'); else AUDIO.sfx('swing');
  } else if (id === 'pick') {
    const o = findObj(['rock', 'pebble', 'weed'], px, pz, 0.85);
    if (o) return hitObj(o, [1, 2, 3, 5][lvl], 'pick');
    const [i, j] = frontTile(); const key = i + ',' + j; const t = S.tiles[key];
    if (t && t.spr) {
      const left = addItem(t.spr, 1); if (left) spawnDrops(t.spr, 1, i + 0.5, j + 0.5);
      delete t.spr; if (!t.till) delete S.tiles[key]; refreshCrop(key); AUDIO.sfx('pick'); return;
    }
    if (t && t.till && !t.crop) { delete S.tiles[key]; G.soilDirty = true; AUDIO.sfx('dig'); return; }
    AUDIO.sfx('thunk');
  }
}
function hitObj(o, dmg, tool) {
  if (o.type === 'rock' && ROCKS[o.kind].minLevel && S.tools.pick < ROCKS[o.kind].minLevel) {
    AUDIO.sfx('clang'); o.shake = 0.3; G.active.add(o);
    UI.toast('곡괭이가 튕겨 나왔어요! 대장간에서 강화한 곡괭이가 필요해요.', null, 'boulder');
    WORLD.burst(o.x, 0.8, o.z, 0xffe8a0, 6, 2, 3, 0.3);
    return;
  }
  o.hp -= dmg; o.shake = 0.25; G.active.add(o);
  const y = o.type === 'tree' ? 1.2 : 0.4;
  if (tool === 'axe') { AUDIO.sfx('chop'); WORLD.burst(o.x, y, o.z, o.type === 'weed' ? 0x6fae3a : 0xc89a62, 6, 2, 3); }
  else if (tool === 'pick') { AUDIO.sfx('pick'); WORLD.burst(o.x, y, o.z, 0x9a968c, 6, 2, 3); }
  else { AUDIO.sfx('hit'); WORLD.burst(o.x, y, o.z, 0x6fae3a, 6, 2, 3); }
  if (o.hp <= 0) destroyObj(o);
}
function destroyObj(o) {
  S.gone[o.id] = o.respawn ? absDay() + o.respawn : -1;
  const drop = (id, a, b) => { const n = randi(a, b); if (n > 0) spawnDrops(id, n, o.x, o.z, 0.6); };
  switch (o.type) {
    case 'tree': {
      const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz) || 1;
      o.falling = { t: 0, ry: Math.atan2(dx / d, dz / d) };
      o.mesh.rotation.order = 'YXZ'; o.mesh.rotation.y = o.falling.ry;
      G.active.add(o);
      AUDIO.sfx('fall');
      return;
    }
    case 'stump': drop('wood', 3, 5); break;
    case 'twig': drop('wood', 1, 2); break;
    case 'weed': drop('fiber', 1, 2); break;
    case 'pebble': drop('stone', 1, 2); break;
    case 'rock':
      for (const [id, a, b] of ROCKS[o.kind].drop) drop(id, a, b);
      if (o.kind !== 'boulder' && Math.random() < 0.06) drop('crystal', 1, 1);
      AUDIO.sfx('crumble');
      break;
  }
  WORLD.burst(o.x, 0.4, o.z, o.type === 'rock' || o.type === 'pebble' ? 0x8a867c : 0x8a6a3a, 12, 2.5, 3.5);
  WORLD.setGone(o, true);
  o.hp = o.maxHp;
  if (o.id === 'boulder') { S.flags.quarry = true; UI.toast('큰 바위가 부서졌다! 채석장으로 가는 길이 열렸어요.', null, 'q'); AUDIO.sfx('jingle'); }
}
function updateObjects(dt) {
  for (const o of G.active) {
    if (o.falling) {
      const F = o.falling; F.t += dt;
      o.mesh.rotation.x = Math.min(1.45, F.t * F.t * 3.2);
      if (F.t > 0.75) {
        o.falling = null; o.mesh.rotation.set(0, o.ry || 0, 0); o.mesh.rotation.order = 'XYZ';
        WORLD.burst(o.x + Math.sin(F.ry) * 3, 1, o.z + Math.cos(F.ry) * 3, WORLD.season === 2 ? 0xe08a2a : 0x5fae3a, 20, 3, 3, 0.8);
        WORLD.setGone(o, true); o.hp = o.maxHp;
        const n = randi(4, 7);
        spawnDrops('wood', n, o.x + Math.sin(F.ry) * 0.8, o.z + Math.cos(F.ry) * 0.8, 0.8);
        if (Math.random() < 0.15) spawnDrops(FORAGE_BY_SEASON[S.season][0], 1, o.x, o.z, 1);
        AUDIO.sfx('thunk');
        G.active.delete(o);
      }
      continue;
    }
    if (o.shake > 0) {
      o.shake -= dt;
      const k = Math.max(0, o.shake) / 0.25;
      o.mesh.position.x = o.x + Math.sin(G.t * 70) * 0.07 * k;
      o.mesh.position.z = o.z + Math.cos(G.t * 55) * 0.05 * k;
      if (o.shake <= 0) { o.mesh.position.x = o.x; o.mesh.position.z = o.z; G.active.delete(o); }
      o.mesh.updateMatrixWorld(true);
    } else G.active.delete(o);
  }
  G.cullT -= dt;
  if (G.cullT <= 0) {
    G.cullT = 0.3;
    const cx = camera.position.x, cz = camera.position.z;
    for (const o of WORLD.objects) {
      const v = !o.gone && (o.x - cx) ** 2 + (o.z - cz) ** 2 < 78 * 78;
      if (o.mesh.visible !== v && !o.falling) o.mesh.visible = v;
    }
  }
  for (const s of G.spinners) s.rotation.y += dt * 2.4;
}

// ---------- 심기, 수확, 줍기 ----------
function plantSeed(id) {
  const [i, j] = frontTile(); const key = i + ',' + j; const t = S.tiles[key];
  const crop = ITEMS[id].crop;
  if (!t || !t.till) { UI.toast('먼저 괭이로 땅을 갈아요.', iconFor('hoe', 0), 'needtill'); AUDIO.sfx('error'); return; }
  if (t.crop || t.spr) { UI.toast('이미 무언가 있어요.', null, 'occupied'); AUDIO.sfx('error'); return; }
  if (!CROPS[crop].seasons.includes(S.season)) { UI.toast(`${josa(CROPS[crop].name, '은', '는')} ${CROPS[crop].seasons.map((s) => SEASONS[s]).join('·')}에만 심을 수 있어요.`, iconFor(id), 'season'); AUDIO.sfx('error'); return; }
  P.act = { kind: 'plant', mode: 'pluck', dur: 0.3, hitAt: 0.5, onHit: () => {
    if (!removeItem(id, 1)) return;
    t.crop = { id: crop, age: 0 };
    refreshCrop(key); AUDIO.sfx('pickup');
    WORLD.burst(i + 0.5, 0.2, j + 0.5, 0x7a5a34, 4, 1, 1.6);
  } };
}
function placeSprinkler(id) {
  const [i, j] = frontTile(); const key = i + ',' + j; const t = S.tiles[key];
  if (!WORLD.tillable(i, j) || tileBlocked(i, j)) { UI.toast('농장 안의 빈 칸에만 놓을 수 있어요.', null, 'nospr'); AUDIO.sfx('error'); return; }
  if (t && (t.crop || t.spr)) { UI.toast('이미 무언가 있어요.', null, 'occupied'); AUDIO.sfx('error'); return; }
  removeItem(id, 1);
  S.tiles[key] = Object.assign(t || {}, { spr: id });
  refreshCrop(key); AUDIO.sfx('thunk');
  UI.toast(`${josa(ITEMS[id].name, '을', '를')} 놓았어요. 곡괭이로 다시 주울 수 있어요.`, iconFor(id), 'spr');
}
function frontCropTile() {
  const f = facing();
  const cands = [frontTile(), [Math.floor(P.x + f.x * 0.7), Math.floor(P.z + f.z * 0.7)], [Math.floor(P.x), Math.floor(P.z)]];
  for (const [i, j] of cands) {
    const key = i + ',' + j, t = S.tiles[key];
    if (t && t.crop && (t.crop.dead || cropStage(t.crop) === 4)) return key;
  }
  return null;
}
function harvest(key) {
  const t = S.tiles[key]; if (!t || !t.crop) return;
  const c = t.crop;
  const [i, j] = key.split(',').map(Number);
  P.act = { kind: 'harvest', mode: 'pluck', dur: 0.32, hitAt: 0.5, onHit: () => {
    if (c.dead) { delete t.crop; refreshCrop(key); AUDIO.sfx('dig'); WORLD.burst(i + 0.5, 0.3, j + 0.5, 0x8a7a4a, 6); return; }
    const def = CROPS[c.id];
    let n = 1; if (c.id === 'potato' && Math.random() < 0.3) n = 2; if (c.id === 'pepper' && Math.random() < 0.3) n = 2;
    spawnDrops(c.id, n, i + 0.5, j + 0.5, 0.4);
    if (def.regrow) c.age = def.days - def.regrow; else delete t.crop;
    S.stats.crops += n;
    AUDIO.sfx('harvest'); refreshCrop(key);
    WORLD.burst(i + 0.5, 0.5, j + 0.5, 0x7fd04a, 6, 1.5, 2.5);
  } };
}
function pickForage(fo) {
  P.act = { kind: 'harvest', mode: 'pluck', dur: 0.3, hitAt: 0.5, onHit: () => {
    const i = G.forage.indexOf(fo); if (i < 0) return;
    const left = addItem(fo.id, 1);
    if (left) { UI.toast('가방이 가득 찼어요.', null, 'full'); AUDIO.sfx('error'); return; }
    G.forage.splice(i, 1); scene.remove(fo.mesh);
    S.forage = S.forage.filter((x) => x.key !== fo.key);
    AUDIO.sfx('pickup');
    UI.toast(`${ITEMS[fo.id].name} +{n}`, iconFor(fo.id), 'got' + fo.id);
  } };
}
function spawnForage() {
  for (const f of G.forage) scene.remove(f.mesh);
  G.forage = [];
  if (S.forageDay !== absDay()) {
    S.forageDay = absDay(); S.forage = [];
    const kinds = FORAGE_BY_SEASON[S.season];
    let tries = 0;
    while (S.forage.length < 9 && tries++ < 400) {
      const forest = Math.random() < 0.7;
      const x = rand(-50, 50), z = forest ? rand(-55, -24) : rand(26, 33);
      if (!WORLD.walkable(x, z) || WORLD.height(x, z) > 1.3 || WORLD.pathDist(x, z) < 1.2) continue;
      if (WORLD.region(x, z) === 'quarry' || WORLD.region(x, z) === 'farm' || WORLD.region(x, z) === 'village') continue;
      let ok = true; for (const o of WORLD.objects) if (!o.gone && Math.hypot(o.x - x, o.z - z) < o.r + 1) { ok = false; break; }
      if (!ok) continue;
      S.forage.push({ id: kinds[Math.floor(Math.random() * kinds.length)], x, z, key: 'fg' + tries });
    }
  }
  for (const f of S.forage) {
    const m = WORLD.forageModel(f.id); m.position.set(f.x, WORLD.height(f.x, f.z), f.z); m.rotation.y = Math.random() * 6;
    scene.add(m); G.forage.push(Object.assign({}, f, { mesh: m }));
  }
}

// ---------- 떨어진 아이템 ----------
function spawnDrops(id, n, x, z, y = 0.5) {
  const pieces = Math.min(n, 5);
  for (let k = 0; k < pieces; k++) {
    const cnt = Math.floor(n / pieces) + (k < n % pieces ? 1 : 0);
    const m = itemModel(id); m.scale.setScalar(0.85);
    const a = Math.random() * Math.PI * 2, s = rand(1, 2.4);
    const d = { id, n: cnt, x, z, y: WORLD.groundY(x, z) + y, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(3.5, 5.5), t: 0, mesh: m, rest: false };
    m.position.set(d.x, d.y, d.z); scene.add(m); G.drops.push(d);
  }
}
function updateDrops(dt) {
  G.fullT -= dt;
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i]; d.t += dt;
    const gy = WORLD.groundY(d.x, d.z);
    const dx = P.x - d.x, dz = P.z - d.z, dist = Math.hypot(dx, dz);
    if (d.t > 0.5 && dist < 3.4 && !d.full) {
      const sp = 9 * dt;
      d.x += dx / dist * Math.min(dist, sp); d.z += dz / dist * Math.min(dist, sp);
      d.y = lerp(d.y, P.y + 0.8, 1 - Math.exp(-dt * 8));
      if (dist < 0.55) {
        const left = addItem(d.id, d.n);
        const got = d.n - left;
        if (got > 0) { AUDIO.sfx('pickup'); UI.toast(`${ITEMS[d.id].name} +{n}`, iconFor(d.id), 'got' + d.id); for (let q = 1; q < got; q++) UI.toast(`${ITEMS[d.id].name} +{n}`, iconFor(d.id), 'got' + d.id); }
        if (left) { d.n = left; d.full = true; if (G.fullT <= 0) { G.fullT = 3; UI.toast('가방이 가득 찼어요!', null, 'full'); AUDIO.sfx('error'); } }
        else { scene.remove(d.mesh); G.drops.splice(i, 1); continue; }
      }
    } else if (!d.rest) {
      d.vy -= 18 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt;
      if (d.y <= gy + 0.05) { d.y = gy + 0.05; d.vy = -d.vy * 0.35; d.vx *= 0.6; d.vz *= 0.6; if (Math.abs(d.vy) < 0.8) { d.rest = true; d.vy = 0; } }
    } else {
      d.y = gy + 0.08 + Math.sin(G.t * 3 + i) * 0.04;
      if (d.full && dist > 3) d.full = false;
    }
    d.mesh.position.set(d.x, d.y, d.z); d.mesh.rotation.y += dt * 2;
  }
}

// ---------- 슬라임 ----------
const SLIME_KIND = { green: { col: 0x6ad04a, hp: 3, dmg: 1, spd: 2.6 }, blue: { col: 0x4a8af0, hp: 5, dmg: 1, spd: 3.0 }, red: { col: 0xe8504a, hp: 7, dmg: 2, spd: 3.5 } };
function slimeMesh(kind) {
  return cachedModel('slime_' + kind, (b) => {
    b.add(sphG(0.55, 10, 7), SLIME_KIND[kind].col, M(0, 0.42, 0, 0, 0, 0, 1, 0.8, 1), 'slime', 0.05);
    b.add(sphG(0.2, 6, 4), 0xffffff, M(0.0, 0.25, 0, 0, 0, 0, 1.6, 0.6, 1.6), 'slime', 0);
    b.add(boxG(0.09, 0.14, 0.04), 0x111111, M(-0.17, 0.55, 0.47), 'vc', 0);
    b.add(boxG(0.09, 0.14, 0.04), 0x111111, M(0.17, 0.55, 0.47), 'vc', 0);
  });
}
function spawnSlime(kind, x, z) {
  const k = SLIME_KIND[kind];
  const m = slimeMesh(kind); scene.add(m);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), MAT.blob); sh.rotation.x = -Math.PI / 2; scene.add(sh);
  G.slimes.push({ kind, x, z, y: WORLD.groundY(x, z), vy: 0, vx: 0, vz: 0, hp: k.hp, mesh: m, shadow: sh, hopT: rand(0.3, 1.5), air: false, knock: 0, kx: 0, kz: 0, squash: 0, flash: 0, dead: false });
}
function updateSlimes(dt, blocked) {
  const night = S.time >= 18 * 60 + 30;
  G.slimeT -= dt;
  if (G.slimeT <= 0 && !blocked) {
    G.slimeT = 3;
    const inForest = G.slimes.filter((s) => WORLD.region(s.x, s.z) === 'forest').length;
    const inQuarry = G.slimes.filter((s) => WORLD.region(s.x, s.z) === 'quarry').length;
    if (night && inForest < 6) {
      for (let k = 0; k < 20; k++) {
        const x = rand(-50, 50), z = rand(-55, -24), d = Math.hypot(x - P.x, z - P.z);
        if (d < 13 || d > 34 || !WORLD.walkable(x, z) || WORLD.region(x, z) !== 'forest') continue;
        spawnSlime(S.time > 22 * 60 && Math.random() < 0.25 ? 'red' : 'green', x, z); break;
      }
    }
    if (S.flags.quarry && inQuarry < 4) {
      const Q = WORLD.QUARRY;
      for (let k = 0; k < 20; k++) {
        const x = rand(Q.x0 + 2, Q.x1 - 2), z = rand(Q.z0 + 2, Q.z1 - 2), d = Math.hypot(x - P.x, z - P.z);
        if (d < 9 || d > 30 || !WORLD.walkable(x, z)) continue;
        spawnSlime(Math.random() < 0.15 ? 'red' : 'blue', x, z); break;
      }
    }
  }
  for (let i = G.slimes.length - 1; i >= 0; i--) {
    const s = G.slimes[i];
    const k = SLIME_KIND[s.kind];
    const dx = P.x - s.x, dz = P.z - s.z, d = Math.hypot(dx, dz);
    if (s.dead || d > 48 || (!night && WORLD.region(s.x, s.z) === 'forest' && d > 16)) { scene.remove(s.mesh); scene.remove(s.shadow); G.slimes.splice(i, 1); continue; }
    if (!blocked) {
      s.hopT -= dt;
      if (!s.air && s.hopT <= 0 && s.knock <= 0) {
        s.air = true; s.vy = 5.2;
        let ax, az;
        if (d < 10) { const j = rand(-0.4, 0.4); const a = Math.atan2(dx, dz) + j; ax = Math.sin(a); az = Math.cos(a); }
        else { const a = rand(0, Math.PI * 2); ax = Math.sin(a); az = Math.cos(a); }
        s.vx = ax * k.spd; s.vz = az * k.spd;
        s.hopT = rand(0.7, 1.4) * (s.kind === 'red' ? 0.7 : 1);
        if (d < 14) AUDIO.sfx('boing');
      }
      if (s.knock > 0) { s.knock -= dt; moveEntity(s, s.kx * dt, s.kz * dt, 0.45); }
      if (s.air) {
        s.vy -= 16 * dt; s.y += s.vy * dt;
        moveEntity(s, s.vx * dt, s.vz * dt, 0.45);
        const gy = WORLD.groundY(s.x, s.z);
        if (s.y <= gy) { s.y = gy; s.air = false; s.squash = 1; }
      } else s.y = WORLD.groundY(s.x, s.z);
      if (d < 0.9 && Math.abs(s.y - P.y) < 0.9) hurtPlayer(k.dmg, s.x, s.z);
    }
    s.squash = Math.max(0, s.squash - dt * 4);
    s.flash = Math.max(0, s.flash - dt);
    const sy = s.air ? 1.15 : 1 - 0.3 * s.squash, sxz = s.air ? 0.92 : 1 + 0.2 * s.squash;
    s.mesh.scale.set(sxz, sy, sxz);
    s.mesh.position.set(s.x, s.y, s.z);
    s.mesh.rotation.y = Math.atan2(dx, dz);
    s.mesh.visible = !(s.flash > 0 && Math.floor(G.t * 30) % 2);
    s.shadow.position.set(s.x, WORLD.groundY(s.x, s.z) + 0.04, s.z);
  }
}
function damageSlime(s, dmg, nx, nz) {
  s.hp -= dmg; s.knock = 0.22; s.kx = nx * 7; s.kz = nz * 7; s.flash = 0.25; s.air = false;
  AUDIO.sfx('hit');
  WORLD.burst(s.x, s.y + 0.5, s.z, SLIME_KIND[s.kind].col, 8, 2.5, 3);
  if (s.hp <= 0) {
    s.dead = true; AUDIO.sfx('splat');
    WORLD.burst(s.x, s.y + 0.4, s.z, SLIME_KIND[s.kind].col, 22, 3.5, 4, 0.8);
    spawnDrops('jelly', 1, s.x, s.z);
    if (s.kind === 'blue' && Math.random() < 0.35) spawnDrops('copper', 1, s.x, s.z);
    if (s.kind === 'red') spawnDrops(Math.random() < 0.5 ? 'iron' : 'gold', 1, s.x, s.z);
    S.stats.slimes++;
    if (G.lock && G.lock.ref === s) G.lock = null;
  }
}
function hurtPlayer(n, sx, sz) {
  if (P.invuln > 0 || G.busy || UI.blocking()) return;
  S.hp = Math.max(0, S.hp - n);
  P.invuln = 1.3;
  const dx = P.x - sx, dz = P.z - sz, d = Math.hypot(dx, dz) || 1;
  P.knock = 0.22; P.kx = dx / d * 8; P.kz = dz / d * 8;
  P.act = { kind: 'hurt', mode: 'hurt', dur: 0.3 };
  AUDIO.sfx('hurt');
  if (G.fish) endFish(null);
  if (S.hp <= 0) endDay('faint');
}

// ---------- 검과 구르기 ----------
function slash() {
  if (P.act) return;
  P.act = { kind: 'slash', tool: 'sword', mode: 'slash', dur: 0.36, hitAt: 0.42, onHit: swordHit };
  AUDIO.sfx('swing');
}
function swordHit() {
  const dmg = [1, 2, 3, 4][Math.max(0, S.tools.sword)];
  const f = facing();
  for (const s of G.slimes) {
    if (s.dead) continue;
    const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < 2.0 && (dx * f.x + dz * f.z) / d > 0.2) damageSlime(s, dmg, dx / d, dz / d);
  }
  const o = findObj(['weed'], P.x + f.x * 0.9, P.z + f.z * 0.9, 0.9);
  if (o) hitObj(o, 1, 'sword');
  const [i, j] = frontTile(); const t = S.tiles[i + ',' + j];
  if (t && t.crop && t.crop.dead) { delete t.crop; refreshCrop(i + ',' + j); }
}
function roll() { P.act = { kind: 'roll', mode: 'roll', dur: 0.5, move: 8 }; AUDIO.sfx('roll'); }

// ---------- 낚시 ----------
function castRod() {
  if (tired(3)) return;
  const f = facing();
  let tx = null, tz = null;
  for (const d of [3.2, 4.2, 5.2, 2.4, 6.2]) { const x = P.x + f.x * d, z = P.z + f.z * d; if (WORLD.isWater(x, z)) { tx = x; tz = z; break; } }
  if (tx === null) { UI.toast('물가를 바라보고 던져요.', iconFor('rod', 0), 'nowater'); AUDIO.sfx('error'); return; }
  S.energy -= 3;
  AUDIO.sfx('swing');
  P.act = { kind: 'cast', tool: 'rod', mode: 'cast', dur: 0.65, hitAt: 0.62, onHit: () => {
    G.fish = { state: 'wait', t: rand(1.5, 6.5), x: tx, z: tz, kind: WORLD.waterKind(tx, tz), bob: 0 };
    P.pose = 'fish';
    AUDIO.sfx('splash'); WORLD.burst(tx, -0.25, tz, 0xcfe8ff, 8, 1.4, 2.4);
  } };
}
function pickFish(kind) {
  const night = S.time >= 19 * 60;
  const c = [];
  for (const [id, f] of Object.entries(FISH)) {
    if (!f.where.includes(kind) || !f.seasons.includes(S.season)) continue;
    if (f.night === 'night' && !night && S.wx !== 'rain') continue;
    if (f.night === 'day' && night) continue;
    const w = f.rare ? 1.5 : 10 + (id === 'catfish' && S.wx === 'rain' ? 6 : 0);
    c.push([id, w]);
  }
  if (!c.length) return 'crucian';
  let r = Math.random() * c.reduce((a, x) => a + x[1], 0);
  for (const [id, w] of c) { r -= w; if (r <= 0) return id; }
  return c[0][0];
}
function rodButtonPressed() { return ['CL', 'CD', 'CR'].some((b, i) => S.c[i] === 'rod' && INPUT.pressed(b)); }
function endFish(msg) {
  G.fish = null; P.pose = null; bobber.visible = false; fishLine.visible = false; $('excl').hidden = true;
  if (msg) UI.toast(msg, null, 'fishmsg');
}
function updateFishing(dt, blocked) {
  const F = G.fish;
  if (!F) { bobber.visible = false; fishLine.visible = false; return; }
  F.bob += dt;
  let dip = 0;
  if (F.state === 'wait') {
    F.t -= dt;
    if (!blocked && (INPUT.pressed('A') || INPUT.pressed('B') || rodButtonPressed())) { endFish('아무것도 걸리지 않았어요.'); return; }
    if (F.t <= 0) { F.state = 'bite'; F.t = 0.8 + Math.max(0, S.tools.rod) * 0.18; AUDIO.sfx('bite'); WORLD.burst(F.x, -0.25, F.z, 0xcfe8ff, 6, 1, 2); }
  } else if (F.state === 'bite') {
    dip = 0.12 + Math.abs(Math.sin(F.bob * 20)) * 0.08;
    F.t -= dt;
    if (!blocked && (INPUT.pressed('A') || INPUT.pressed('B') || rodButtonPressed())) { F.state = 'mini'; reelIn(F); }
    else if (F.t <= 0) { endFish('놓쳐 버렸어요…'); return; }
  } else if (F.state === 'mini') dip = 0.1;
  bobber.visible = true;
  bobber.position.set(F.x, -0.33 - dip + Math.sin(F.bob * 3) * 0.025, F.z);
  if (P.held) {
    P.held.updateMatrixWorld(true);
    const tip = new V3(0, -1.55, 0).applyMatrix4(P.held.matrixWorld);
    const a = fishLine.geometry.attributes.position.array;
    a[0] = tip.x; a[1] = tip.y; a[2] = tip.z; a[3] = bobber.position.x; a[4] = bobber.position.y + 0.05; a[5] = bobber.position.z;
    fishLine.geometry.attributes.position.needsUpdate = true; fishLine.visible = true;
  }
  const ex = $('excl');
  ex.hidden = F.state !== 'bite';
  if (!ex.hidden) {
    const v = new V3(P.x, P.y + 2.4, P.z).project(camera);
    ex.style.left = ((v.x + 1) / 2 * window.innerWidth) + 'px'; ex.style.top = ((1 - v.y) / 2 * window.innerHeight) + 'px';
  }
}
async function reelIn(F) {
  const id = pickFish(F.kind);
  G.busy++;
  P.pose = 'reel'; $('excl').hidden = true;
  const ok = await UI.fishing(FISH[id], Math.max(0, S.tools.rod));
  G.busy--;
  if (!ok) { endFish('물고기가 도망쳤어요…'); return; }
  const len = randi(FISH[id].len[0], FISH[id].len[1]);
  endFish(null);
  S.stats.fish++;
  const first = !S.stats.caught[id];
  S.stats.caught[id] = Math.max(S.stats.caught[id] || 0, len);
  const left = addItem(id, 1);
  if (left) spawnDrops(id, 1, P.x, P.z);
  await raiseItem(id, `*${josa(FISH[id].name, '을', '를')}* 낚았다! 길이 ${len}cm${first ? '\n처음 잡은 물고기예요.' : ''}${left ? '\n(가방이 가득 차서 발밑에 떨어뜨렸어요)' : ''}`, null, first ? 'fanfare' : 'jingle', !first);
}

// ---------- 아이템을 높이 들기 ----------
async function raiseItem(id, text, lvl, snd = 'fanfare', quick = false) {
  G.busy++;
  const savedLock = G.lock; G.lock = null;
  P.act = null; P.pose = 'raise'; setHeld(null);
  const m = TOOLS[id] ? toolModel(id, lvl == null ? Math.max(0, S.tools[id]) : lvl) : itemModel(id);
  const holder = new THREE.Group(); holder.add(m);
  if (TOOLS[id]) { m.rotation.set(0, 0, Math.PI); m.position.y = TOOLS[id] && id === 'rod' ? -0.2 : -0.5; }
  holder.scale.setScalar(TOOLS[id] ? 0.9 : 1.5);
  holder.position.set(P.x, P.y + 2.15, P.z); scene.add(holder); G.spinners.push(holder);
  const saved = CAM.pos.clone();
  // 지금 카메라가 있는 쪽으로 돌아서서 들어 올림 (앞을 가로막는 사람이 없도록)
  let fx = CAM.pos.x - P.x, fz = CAM.pos.z - P.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
  P.rot = Math.atan2(fx, fz);
  CAM.cut = { pos: new V3(P.x + fx * 3.8 + fz * 0.8, P.y + 2.1, P.z + fz * 3.8 - fx * 0.8), look: new V3(P.x, P.y + 1.9, P.z), speed: 8 };
  UI.letterbox(true);
  AUDIO.sfx(snd);
  await wait(quick ? 0.35 : 0.7);
  await UI.say(text);
  scene.remove(holder); G.spinners.splice(G.spinners.indexOf(holder), 1);
  P.pose = null; CAM.cut = null; CAM.pos.copy(saved);
  UI.letterbox(false);
  G.lock = null; void savedLock;
  G.busy--;
}

// ---------- 주민 ----------
function makeNPCs() {
  for (const [id, def] of Object.entries(NPCS)) {
    const ch = makeCharacter(def.look); scene.add(ch.root);
    NPC_RT[id] = { id, def, ch, x: 0, z: 0, y: 0, rot: 0, path: [], locKey: null, loc: null, hidden: true, phase: 0, walk: 0, arrived: false, face: null };
    ch.root.visible = false;
  }
}
function scheduleKey(id) {
  if (G.override[id]) return G.override[id];
  const def = NPCS[id];
  let sch = def.schedule;
  if (id === 'boram' && weekday() === 2) sch = def.wedSchedule;
  if (id === 'hanui' && S.wx !== 'sun') sch = [[0, 'home_hanui'], [9 * 60, 'plazaS'], [19 * 60, 'home_hanui']];
  let key = sch[0][1];
  for (const [t, k] of sch) if (S.time >= t) key = k;
  return key;
}
function placeNPC(n, key) {
  const L = LOC[key];
  n.locKey = key; n.loc = L; n.x = L.x; n.z = L.z; n.rot = L.rot || 0; n.path = []; n.arrived = true; n.hidden = !!L.home;
}
function placeAllNPCs() { for (const n of Object.values(NPC_RT)) placeNPC(n, scheduleKey(n.id)); }
function updateNPCs(dt, blocked) {
  for (const n of Object.values(NPC_RT)) {
    const key = scheduleKey(n.id);
    if (key !== n.locKey) {
      const L = LOC[key];
      if (n.hidden) { const H = n.loc || L; n.x = H.x; n.z = H.z; n.hidden = false; }
      n.locKey = key; n.loc = L; n.arrived = false;
      n.path = navRoute(n.x, n.z, L.node).concat([{ x: L.x, z: L.z }]);
    }
    let moving = false;
    if (!blocked && !n.arrived && n.path.length) {
      const p = n.path[0];
      const dx = p.x - n.x, dz = p.z - n.z, d = Math.hypot(dx, dz);
      const pd = Math.hypot(P.x - n.x, P.z - n.z);
      const ahead = pd < 1.0 && ((P.x - n.x) * dx + (P.z - n.z) * dz) > 0;
      if (d < 0.08) n.path.shift();
      else if (!ahead) {
        const step = Math.min(d, 2.1 * dt);
        n.x += dx / d * step; n.z += dz / d * step;
        n.rot = turnToward(n.rot, Math.atan2(dx, dz), dt * 8);
        moving = true;
      }
      if (!n.path.length) { n.arrived = true; if (n.loc.home) n.hidden = true; }
    }
    if (n.arrived && !moving && n.face == null && n.loc && n.loc.rot != null) n.rot = turnToward(n.rot, n.loc.rot, dt * 5);
    if (n.face != null) n.rot = turnToward(n.rot, n.face, dt * 10);
    n.y = WORLD.groundY(n.x, n.z);
    n.walk = lerp(n.walk, moving ? 0.55 : 0, 1 - Math.exp(-dt * 10));
    n.phase += dt * (moving ? 5.5 : 0);
    const sit = n.arrived && n.loc && n.loc.sit && n.face == null;
    poseCharacter(n.ch, { mode: n.talking ? 'idle' : sit ? 'sit' : 'idle', walk: n.walk, phase: n.phase, act: 0 }, G.t + n.x);
    if (n.wave > 0) { n.wave -= dt; poseCharacter(n.ch, { mode: 'wave', walk: 0, phase: 0, act: 0 }, G.t); }
    n.ch.root.position.set(n.x, n.y, n.z); n.ch.root.rotation.y = n.rot;
    n.ch.root.visible = !n.hidden && (n.x - camera.position.x) ** 2 + (n.z - camera.position.z) ** 2 < 80 * 80;
  }
}
function dailyLine(n) {
  const def = n.def, id = n.id;
  const r = mulberry32(absDay() * 131 + id.charCodeAt(0) * 7 + id.charCodeAt(1))();
  const hearts = Math.floor(S.f[id].p / 200);
  if (id === 'dodam' && r < 0.3) return `내일은 ${{ sun: '날이 맑을', rain: '비가 올', snow: '눈이 올' }[S.tmr]} 것 같구먼. 무릎이 그렇게 말하네.`;
  if (S.wx === 'rain' && r < 0.5) return def.rain[0];
  if (hearts >= 3 && r > 0.82) return def.close[Math.floor(r * 100) % def.close.length];
  if (r < 0.62) return def.season[S.season][0];
  return def.lines[Math.floor(r * 1000) % def.lines.length];
}
async function talkTo(n) {
  G.busy++;
  const id = n.id, def = n.def, f = S.f[id], today = absDay();
  n.face = Math.atan2(P.x - n.x, P.z - n.z); n.talking = true;
  P.rot = Math.atan2(n.x - P.x, n.z - P.z);
  UI.letterbox(true);
  const name = def.name;
  try {
    if (!f.met) {
      f.met = true;
      await UI.say(def.intro, { name });
      if (id === 'hanui' && S.tools.rod === -2) {
        await UI.say(['나 낚싯대가 하나 더 있거든. 너 가져!', '물가를 바라보고 던진 다음, 입질이 오면 바로 당기는 거야!'], { name });
        S.tools.rod = 0;
        const empty = S.c.indexOf(null); if (empty >= 0) S.c[empty] = 'rod';
        await raiseItem('rod', '*낚싯대*를 받았다!\nSTART 메뉴의 소지품에서 C 버튼에 지정하고, 물가를 바라보며 써 보세요.');
      }
    } else {
      await UI.say(dailyLine(n), { name });
    }
    if (f.talk !== today) { f.talk = today; f.p = Math.min(1000, f.p + 20); }
    const shopOpen = id === 'boram' && n.locKey === 'shopCounter' && n.arrived;
    const smithOpen = id === 'musoe' && n.locKey === 'anvil' && n.arrived;
    if (smithOpen && S.up && today >= S.up.ready) await pickupUpgrade();
    const opts = [];
    if (shopOpen) opts.push(['물건 사기', shopUI]);
    if (smithOpen) { opts.push(['도구 강화', upgradeUI]); opts.push(['스프링클러 만들기', craftUI]); }
    if (S.req && S.req.npc === id) opts.push(['부탁한 물건 건네기', () => deliver(n)]);
    if (f.gift !== today) opts.push(['선물하기', () => giveGift(n)]);
    if (opts.length) {
      opts.push(['그만', null]);
      const c = await UI.ask('무엇을 할까요?', opts.map((o) => o[0]));
      if (c >= 0 && opts[c][1]) await opts[c][1]();
    }
  } finally {
    UI.letterbox(false); n.face = null; n.talking = false; G.busy--;
  }
}
async function giveGift(n) {
  const def = n.def, f = S.f[n.id];
  const slot = await UI.pick({ title: `${def.name}에게 줄 선물`, hint: 'A 선물하기 · B 그만' });
  if (slot < 0) return;
  const it = S.inv[slot]; const id = it.id;
  takeSlot(slot, 1);
  const rel = def.loves.includes(id) ? 'love' : def.likes.includes(id) ? 'like' : def.hates.includes(id) ? 'hate' : 'neutral';
  f.p = clamp(f.p + { love: 140, like: 70, neutral: 25, hate: -30 }[rel], 0, 1000);
  f.gift = absDay();
  if (rel === 'love' || rel === 'like') { n.wave = 1.2; AUDIO.sfx('jingle'); }
  await UI.say(def.react[rel], { name: def.name });
  if (rel === 'love') UI.toast(`${def.name}의 마음이 크게 열렸어요!`, null, 'love');
}
async function deliver(n) {
  const r = S.req;
  const have = countItem(r.item);
  if (have < r.n) { await UI.say(`아직 모자라요. (${ITEMS[r.item].name} ${have}/${r.n})`); return; }
  removeItem(r.item, r.n);
  S.gold += r.reward; S.f[n.id].p = Math.min(1000, S.f[n.id].p + 100);
  S.req = null;
  AUDIO.sfx('coin'); n.wave = 1.2;
  await UI.say(['정말 고마워요! 약속한 사례예요.', `*${fmt(r.reward)}G*를 받았다.`], { name: n.def.name });
}

// ---------- 상점, 대장간 ----------
async function shopUI() {
  await UI.list({
    title: '보람 잡화점', sub: () => `소지금 ${fmt(S.gold)}G`, qty: true,
    rows: () => {
      const rows = [];
      const seeds = Object.keys(CROPS).filter((k) => CROPS[k].seasons.includes(S.season));
      if (!seeds.length) rows.push({ name: '겨울에는 씨앗이 들어오지 않아요', disabled: true, why: '봄이 오면 다시 들어와요.', desc: '겨울엔 숲과 채석장, 낚시로 돈을 벌어 보세요.' });
      for (const k of seeds) { const id = 's_' + k; rows.push({ icon: iconFor(id), name: ITEMS[id].name, small: `${CROPS[k].days}일 · 수확 ${CROPS[k].sell}G${CROPS[k].regrow ? ' · 계속 열림' : ''}`, right: `${CROPS[k].seed}G`, price: CROPS[k].seed, desc: ITEMS[id].desc, id }); }
      for (const [id, p] of SHOP_FOOD) rows.push({ icon: iconFor(id), name: ITEMS[id].name, small: `기력 +${ITEMS[id].energy}`, right: `${p}G`, price: p, desc: ITEMS[id].desc, id });
      const bp = BACKPACK.find((b) => b.size > S.inv.length);
      if (bp) rows.push({ name: `큰 배낭 (${bp.size}칸)`, small: `지금 ${S.inv.length}칸`, right: `${fmt(bp.price)}G`, price: bp.price, single: true, desc: `가방이 ${bp.size}칸으로 늘어나요.`, bp });
      return rows;
    },
    onSelect: async (r, q) => {
      const cost = r.price * q;
      if (S.gold < cost) { AUDIO.sfx('error'); UI.toast('돈이 모자라요.', null, 'money'); return; }
      if (r.bp) { S.gold -= cost; while (S.inv.length < r.bp.size) S.inv.push(null); AUDIO.sfx('fanfare'); UI.toast(`배낭이 ${r.bp.size}칸으로 커졌어요!`); return; }
      const left = addItem(r.id, q); const got = q - left;
      if (!got) { AUDIO.sfx('error'); UI.toast('가방에 자리가 없어요.', null, 'full'); return; }
      S.gold -= r.price * got; AUDIO.sfx('coin');
      UI.toast(`${ITEMS[r.id].name} ${got}개를 샀어요.`, iconFor(r.id));
    },
  });
}
function upgradeDesc(t, lv) {
  if (t === 'hoe') return ['', '한 번에 3칸을 갈아요.', '한 번에 6칸을 갈아요.', '한 번에 9칸을 갈아요.'][lv];
  if (t === 'can') return ['', `한 번에 3칸, 물 ${CAN_CAPACITY[1]}번.`, `한 번에 6칸, 물 ${CAN_CAPACITY[2]}번.`, `한 번에 9칸, 물 ${CAN_CAPACITY[3]}번.`][lv];
  if (t === 'axe' || t === 'pick') return `더 세게 내리쳐요 (위력 ${[1, 2, 3, 5][lv]}).${t === 'pick' && lv === 1 ? ' 채석장 앞 큰 바위를 부술 수 있어요.' : ''}`;
  if (t === 'sword') return `슬라임에게 주는 피해가 ${[1, 2, 3, 4][lv]}가 돼요.`;
  if (t === 'rod') return '입질을 알아챌 시간이 길어지고 낚시 막대가 넓어져요.';
  return '';
}
async function upgradeUI() {
  await UI.list({
    title: '무쇠 대장간 · 도구 강화', sub: () => `소지금 ${fmt(S.gold)}G`,
    rows: () => TOOL_ORDER.filter((t) => S.tools[t] !== -2).map((t) => {
      const lv = S.tools[t];
      if (lv === -1) return { icon: iconFor(t, S.up.lvl), name: toolName(t, S.up.lvl), small: '벼리는 중', disabled: true, why: '내일 아침에 찾으러 오세요.', desc: '무쇠가 벼리는 중이에요.' };
      if (lv >= 3) return { icon: iconFor(t, 3), name: toolName(t), small: '최고 단계', disabled: true, why: '이미 최고 단계예요.', desc: '더 강화할 수 없어요.' };
      const cost = UPGRADE_COST[lv + 1];
      const ok = S.gold >= cost.gold && countItem(cost.ore) >= cost.n && !S.up;
      return { icon: iconFor(t, lv + 1), name: toolName(t, lv + 1), small: `${fmt(cost.gold)}G · ${ITEMS[cost.ore].name} ${cost.n}개 (가진 수 ${countItem(cost.ore)})`, disabled: !ok, why: S.up ? '한 번에 하나씩만 맡길 수 있어요.' : '돈이나 광석이 모자라요.', desc: upgradeDesc(t, lv + 1), single: true, t, cost, lvl: lv + 1 };
    }),
    onSelect: async (r) => {
      const c = await UI.ask(`${josa(toolName(r.t), '을', '를')} 맡길까요?\n내일 아침에 찾을 수 있고, 그동안은 쓸 수 없어요.`, ['맡긴다', '그만둔다']);
      if (c !== 0) return;
      S.gold -= r.cost.gold; removeItem(r.cost.ore, r.cost.n);
      S.up = { tool: r.t, lvl: r.lvl, ready: absDay() + 1 }; S.tools[r.t] = -1;
      AUDIO.sfx('clang');
      await UI.say('좋아. 내일 아침에 찾으러 와라.', { name: '무쇠' });
      return 'close';
    },
  });
}
async function pickupUpgrade() {
  const u = S.up;
  S.tools[u.tool] = u.lvl; if (u.tool === 'can') S.water = CAN_CAPACITY[u.lvl];
  S.up = null;
  await UI.say('다 됐다. 받아 가라.', { name: '무쇠' });
  await raiseItem(u.tool, `*${josa(toolName(u.tool), '을', '를')}* 받았다!\n${upgradeDesc(u.tool, u.lvl)}`, u.lvl);
}
async function craftUI() {
  await UI.list({
    title: '무쇠 대장간 · 만들기', sub: () => `소지금 ${fmt(S.gold)}G`,
    rows: () => CRAFTS.map((c) => {
      const ok = S.gold >= c.gold && c.need.every(([id, n]) => countItem(id) >= n);
      return { icon: iconFor(c.id), name: ITEMS[c.id].name, small: `${c.gold}G · ` + c.need.map(([id, n]) => `${ITEMS[id].name} ${n} (${countItem(id)})`).join(' · '), disabled: !ok, why: '재료가 모자라요.', desc: ITEMS[c.id].desc, single: true, c };
    }),
    onSelect: async (r) => {
      const c = r.c;
      if (addItem(c.id, 1)) { AUDIO.sfx('error'); UI.toast('가방에 자리가 없어요.', null, 'full'); return; }
      S.gold -= c.gold; for (const [id, n] of c.need) removeItem(id, n);
      AUDIO.sfx('clang'); UI.toast(`${josa(ITEMS[c.id].name, '을', '를')} 만들었어요!`, iconFor(c.id));
    },
  });
}

// ---------- 장소 ----------
function spotLabel(sp) {
  if (sp.id === 'shop') return '읽기';
  if (sp.id === 'smith') return '읽기';
  return sp.label;
}
async function useSpot(sp) {
  G.busy++;
  try {
    switch (sp.id) {
      case 'bed': {
        const c = await UI.ask(S.time < 18 * 60 ? '아직 해가 높아요. 그래도 잠자리에 들까요?' : '오늘 하루를 마치고 잠자리에 들까요?', ['잔다', '아직']);
        if (c === 0) { G.busy--; endDay('sleep'); G.busy++; }
        break;
      }
      case 'bin': await shippingBin(); break;
      case 'shop': await UI.say(['*보람 잡화점*\n영업시간 오전 8:30 ~ 오후 5:00 · 수요일 쉼', NPC_RT.boram.locKey === 'shopCounter' ? '보람이 계산대에 있어요. 말을 걸어 보세요.' : '지금은 아무도 없어요.']); break;
      case 'smith': await UI.say(['*무쇠 대장간*\n영업시간 오전 8:00 ~ 오후 6:00', NPC_RT.musoe.locKey === 'anvil' ? '무쇠가 모루 앞에 있어요. 말을 걸어 보세요.' : '화로만 조용히 타고 있어요.']); break;
      case 'altar': await altarUI(); break;
      case 'board': await boardUI(); break;
      case 'door_dodam': case 'door_hanui': {
        const who = sp.id === 'door_dodam' ? NPC_RT.dodam : NPC_RT.hanui;
        await UI.say(who.hidden ? '똑똑… 안에서 인기척이 들려요. 지금은 쉬는 중인가 봐요.' : '똑똑… 아무도 없는 것 같아요.');
        break;
      }
      default: if (sp.text) await UI.say(sp.text());
    }
  } finally { G.busy--; }
}
async function shippingBin() {
  const total = () => S.ship.reduce((a, r) => a + ITEMS[r.id].sell * r.n, 0);
  await UI.pick({
    title: '출하 상자', sub: () => `오늘 넣은 물건 ${fmt(total())}G어치 · 밤사이 팔려요`, keepOpen: true, hint: 'A 한 묶음 넣기 · B 닫기',
    filter: (it) => ITEMS[it.id].sell > 0,
    detail: (it) => `${ITEMS[it.id].sell}G × ${it.n} = *${fmt(ITEMS[it.id].sell * it.n)}G*`,
    onPick: (slot, it) => {
      const r = S.ship.find((x) => x.id === it.id);
      if (r) r.n += it.n; else S.ship.push({ id: it.id, n: it.n });
      S.inv[slot] = null; AUDIO.sfx('thunk');
    },
  });
}
async function boardUI() {
  const head = `*바람골 게시판*\n내일 날씨: ${WX_NAME[S.tmr]}`;
  if (S.req) {
    const r = S.req;
    await UI.say([head, `맡은 부탁: ${NPCS[r.npc].name}에게 ${ITEMS[r.item].name} ${r.n}개\n남은 날 ${Math.max(0, r.due - absDay())}일 · 사례 ${fmt(r.reward)}G · 가진 수 ${countItem(r.item)}`]);
  } else if (S.offer) {
    const r = S.offer;
    const c = await UI.ask([head, `*부탁해요!*\n「${ITEMS[r.item].name} ${r.n}개가 필요해요.」 — ${NPCS[r.npc].name}\n사례 ${fmt(r.reward)}G · 기한 3일`], ['맡는다', '그만둔다']);
    if (c === 0) { S.req = Object.assign({}, r, { due: absDay() + 3 }); S.offer = null; AUDIO.sfx('select'); UI.toast(`${NPCS[r.npc].name}의 부탁을 맡았어요.`); }
  } else await UI.say([head, '새로 붙은 부탁은 없어요.']);
}
async function altarUI() {
  if (!S.flags.altarIntro) {
    S.flags.altarIntro = true;
    await UI.say(['오래된 돌 제단이에요. 바람의 종을 되살리는 *꾸러미*가 새겨져 있어요.', '꾸러미에 적힌 물건을 모두 바치면 종탑이 조금씩 되살아나요.']);
  }
  let completed = null;
  await UI.list({
    title: '바람의 종 · 제단', sub: () => `완성 ${S.bundlesDone.length} / ${BUNDLES.length}`, hint: 'A 가진 물건 바치기 · B 닫기',
    rows: () => BUNDLES.map((b) => {
      const st = S.bundles[b.id] || {};
      const fin = S.bundlesDone.includes(b.id);
      const can = b.items.filter(([id, n]) => !st[id] && countItem(id) >= n).length;
      return { icon: iconFor(b.items[0][0]), name: b.name, small: b.items.map(([id, n]) => `${st[id] ? '✓ ' : ''}${ITEMS[id].name} ${n}`).join(' · '), right: fin ? '완성' : `${b.items.filter(([id]) => st[id]).length}/${b.items.length}`, done: fin, disabled: fin, why: '이미 완성한 꾸러미예요.', desc: fin ? '이미 바친 꾸러미예요.' : can ? `지금 바칠 수 있는 물건이 ${can}가지 있어요.` : '필요한 물건을 모아 오세요. 가진 것이 충분하면 A로 바쳐요.', single: true, b };
    }),
    onSelect: (r) => {
      const b = r.b; const st = S.bundles[b.id] || (S.bundles[b.id] = {});
      let n = 0;
      for (const [id, k] of b.items) if (!st[id] && countItem(id) >= k) { removeItem(id, k); st[id] = true; n++; }
      if (!n) { AUDIO.sfx('error'); UI.toast('바칠 수 있는 물건이 아직 없어요.', null, 'nobundle'); return; }
      AUDIO.sfx('ding');
      if (b.items.every(([id]) => st[id])) { S.bundlesDone.push(b.id); completed = b; return 'close'; }
      UI.toast(`${b.name}에 ${n}가지를 바쳤어요.`);
    },
  });
  if (completed) await bundleComplete(completed);
}
async function bundleComplete(b) {
  G.busy++; UI.letterbox(true);
  const saved = CAM.pos.clone();
  CAM.cut = { pos: new V3(32, 6, 17), look: new V3(32, 6, -1), speed: 3 };
  await wait(1.1);
  WORLD.setTowerStage(S.bundlesDone.length);
  WORLD.burst(32, 8, -1, 0xfff0a0, 40, 4, 4, 1.4, 3);
  AUDIO.sfx('bell', 392);
  await wait(1.4);
  const rw = b.reward; const msgs = [`*${josa(b.name, '을', '를')}* 완성했다!\n종탑이 조금 되살아났다.`];
  if (rw.gold) { S.gold += rw.gold; msgs.push(`종탑 아래에서 *${fmt(rw.gold)}G*가 든 주머니를 찾았다.`); }
  if (rw.heart) { S.maxHp = Math.min(20, S.maxHp + 2); S.hp = S.maxHp; msgs.push('*생명의 그릇*을 얻었다! 하트가 한 칸 늘었다.'); }
  if (rw.energy) { S.maxEnergy += rw.energy; S.energy = S.maxEnergy; msgs.push(`기력의 한계가 *${rw.energy}* 늘었다.`); }
  if (rw.item) { const left = addItem(rw.item[0], rw.item[1]); if (left) spawnDrops(rw.item[0], left, P.x, P.z); msgs.push(`*${ITEMS[rw.item[0]].name}* ${rw.item[1]}개를 받았다.`); }
  AUDIO.sfx('fanfare');
  await UI.say(msgs);
  CAM.cut = null; CAM.pos.copy(saved);
  UI.letterbox(false); G.busy--;
  if (S.bundlesDone.length === BUNDLES.length) await ending();
}
async function ending() {
  G.busy++; UI.letterbox(true);
  const saved = CAM.pos.clone();
  CAM.cut = { pos: new V3(32, 3, 19), look: new V3(32, 8.5, -1), speed: 2 };
  AUDIO.playMusic(null);
  for (const f of [392, 330, 440]) { AUDIO.sfx('bell', f); await wait(1.1); }
  for (let i = 0; i < 14; i++) WORLD.burst(18 + i * 2.2, 3 + Math.random() * 5, -4 + Math.random() * 9, [0xf8c0d8, 0x9ad45a, 0xf2d24a][i % 3], 6, 6, 2, 2.2, 0.4);
  await UI.say(['댕—— 댕——\n바람의 종이 다시 울렸다!', '골짜기를 따라 따뜻한 바람이 불어온다.\n바람골에 바람이 돌아왔다.']);
  await UI.say(['허허… 정말 해냈구먼, {name}! 이 종소리를 다시 듣게 될 줄이야.', '이제 바람골은 자네 덕분에 다시 살아날 걸세. 앞으로도 잘 부탁하네.'], { name: '도담 할아버지' });
  await UI.say('— 바람골 농장 · 끝 —\n함께해 주셔서 고마워요! 농장 생활은 계속 이어집니다.');
  S.flags.ending = true;
  CAM.cut = null; CAM.pos.copy(saved);
  UI.letterbox(false); G.busy--;
  updateMusic(true);
}

// ---------- 하루 ----------
function rollWeather(season, day) {
  if (season === 0 && day <= 2) return 'sun';
  const r = Math.random();
  if (season === 3) return r < 0.28 ? 'snow' : 'sun';
  return r < [0.22, 0.14, 0.2][season] ? 'rain' : 'sun';
}
function sprinklerTiles(key, kind) {
  const [i, j] = key.split(',').map(Number);
  const out = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]];
  if (kind === 'sprinkler2') out.push([i + 1, j + 1], [i - 1, j - 1], [i + 1, j - 1], [i - 1, j + 1]);
  return out;
}
function overnight(reason) {
  const late = S.time >= 24 * 60;
  for (const key of Object.keys(S.tiles)) {
    const t = S.tiles[key];
    if (t.crop && !t.crop.dead && t.wet) t.crop.age++;
    t.wet = false;
    if (t.till && !t.crop && !t.spr && Math.random() < 0.08) delete S.tiles[key];
  }
  S.day++;
  if (S.day > DAYS_PER_SEASON) {
    S.day = 1; S.season = (S.season + 1) % 4; if (S.season === 0) S.year++;
    for (const t of Object.values(S.tiles)) if (t.crop && !CROPS[t.crop.id].seasons.includes(S.season)) t.crop.dead = true;
    G.newSeason = true;
  }
  S.wx = S.tmr;
  const nd = S.day + 1 > DAYS_PER_SEASON ? 1 : S.day + 1, ns = S.day + 1 > DAYS_PER_SEASON ? (S.season + 1) % 4 : S.season;
  S.tmr = rollWeather(ns, nd);
  if (S.wx === 'rain') for (const t of Object.values(S.tiles)) if (t.till) t.wet = true;
  for (const [key, t] of Object.entries(S.tiles)) if (t.spr) for (const [i, j] of sprinklerTiles(key, t.spr)) { const n = S.tiles[i + ',' + j]; if (n && n.till) n.wet = true; }
  S.energy = reason === 'sleep' ? Math.round(S.maxEnergy * (late ? 0.8 : 1)) : Math.round(S.maxEnergy * 0.5);
  S.hp = reason === 'faint' ? Math.max(2, Math.ceil(S.maxHp / 2)) : S.maxHp;
  for (const id of Object.keys(S.gone)) if (S.gone[id] > 0 && absDay() >= S.gone[id]) delete S.gone[id];
  if (S.req && absDay() > S.req.due) { G.reqFailed = S.req; S.req = null; }
  if (S.offer && absDay() > S.offer.day + 1) S.offer = null;
  if (!S.req && !S.offer && Math.random() < 0.6) {
    const pool = REQUEST_POOL.filter((r) => r.season.includes(S.season));
    const r = pool[Math.floor(Math.random() * pool.length)];
    if (r) S.offer = { npc: r.npc, item: r.item, n: r.n, reward: Math.round((ITEMS[r.item].sell * r.n * 3 + 60) / 10) * 10, day: absDay() };
  }
}
function applyWorldState() {
  if (G.season !== S.season) { WORLD.setSeason(S.season); G.season = S.season; }
  WORLD.setTowerStage(S.bundlesDone.length);
  for (const o of WORLD.objects) {
    const gone = S.gone[o.id] !== undefined;
    o.hp = o.maxHp; o.falling = null; o.shake = 0;
    o.mesh.rotation.order = 'XYZ'; o.mesh.rotation.set(0, o.ry || 0, 0); o.mesh.position.set(o.x, o.mesh.position.y, o.z);
    WORLD.setGone(o, gone);
  }
  G.active.clear();
  refreshAllCrops();
}
function clearTransient() {
  for (const s of G.slimes) { scene.remove(s.mesh); scene.remove(s.shadow); } G.slimes = [];
  for (const d of G.drops) scene.remove(d.mesh); G.drops = [];
  G.lock = null; G.fish = null; bobber.visible = false; fishLine.visible = false;
}
function startDay() {
  S.time = DAY_START;
  clearTransient();
  applyWorldState();
  spawnForage();
  placeAllNPCs();
  P.x = -30; P.z = -8.8; P.rot = 0; P.act = null; P.pose = null; P.invuln = 0; P.knock = 0;
  P.y = WORLD.groundY(P.x, P.z);
  CAM.pos.set(P.x + 3, P.y + 3.4, P.z + 7); CAM.look.set(P.x, P.y + 1.2, P.z);
  G.warned = {}; G.area = null; G.areaShown = 'farm';
  updateMusic(true);
}
async function endDay(reason) {
  if (G.ending) return;
  G.ending = true; G.busy++;
  try {
    G.lock = null; if (G.fish) endFish(null);
    if (reason === 'pass') await UI.say('너무 늦었어요… 눈꺼풀이 무거워져요…');
    if (reason === 'faint') await UI.say('눈앞이 캄캄해졌다…');
    AUDIO.sfx('sleep'); AUDIO.playMusic(null); AUDIO.ambience(null);
    await UI.fade(1, 1.0);
    let note = '';
    if (reason !== 'sleep') {
      const loss = Math.min(1000, Math.floor(S.gold * 0.1));
      S.gold -= loss;
      note = `${reason === 'faint' ? '마을 사람들이 당신을 집까지 옮겨 주었어요.' : '누군가 당신을 집에 데려다 주었어요.'} 약값으로 ${fmt(loss)}G를 썼어요.`;
    }
    const rows = S.ship.slice(); const total = rows.reduce((a, r) => a + ITEMS[r.id].sell * r.n, 0);
    S.gold += total; S.stats.earned += total; S.ship = [];
    await UI.summary(rows, total, note);
    overnight(reason);
    startDay();
    const saved = saveGame();
    await UI.fade(0, 0.9);
    const wd = WEEKDAYS[weekday()];
    UI.banner(`${SEASONS[S.season]} ${S.day}일 (${wd})`, G.newSeason ? `${SEASONS[S.season]}이 왔어요! · ${WX_NAME[S.wx]}` : `${S.year}년째 · ${WX_NAME[S.wx]}${saved ? ' · 저장했어요' : ''}`);
    if (G.newSeason) { G.newSeason = false; if (S.season === 3) UI.toast('겨울엔 작물이 자라지 않아요. 숲과 채석장, 낚시를 즐겨 보세요.'); }
    if (S.up && absDay() >= S.up.ready) UI.toast(`${TOOLS[S.up.tool].name} 강화가 끝났어요. 대장간에 들르세요.`);
    if (G.reqFailed) { UI.toast(`${NPCS[G.reqFailed.npc].name}의 부탁 기한이 지났어요.`); G.reqFailed = null; }
    if (S.offer) UI.toast('마을 게시판에 새 부탁이 붙었어요.');
  } finally { G.busy--; G.ending = false; }
}
function advanceTime(dt) {
  S.time += dt * (10 / REAL_SEC_PER_10MIN);
  if (S.time >= 24 * 60 && !G.warned.mid) { G.warned.mid = true; UI.toast('자정이 지났어요. 서둘러 잠자리에 드세요.'); }
  if (S.time >= DAY_END) { S.time = DAY_END; endDay('pass'); }
}
function updateMusic(force) {
  if (G.mode !== 'play' || G.ending) return;
  const night = S.time >= 19 * 60 + 30;
  const key = S.wx === 'rain' ? null : night ? 'night' : S.season === 3 ? 'winter' : 'day';
  const tr = key === 'day' ? [0, 2, -2, 0][S.season] : 0;
  AUDIO.playMusic(key, tr);
  AUDIO.ambience(S.wx === 'rain' ? 'rain' : night && S.season !== 3 ? 'crickets' : null);
  void force;
}

// ---------- A 버튼 ----------
function resolveA() {
  if (P.act || G.fish || CAM.fp) return null;
  const f = facing();
  const inFront = (x, z, maxD, minDot = 0.25) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return d < maxD && (d < 0.6 || (dx * f.x + dz * f.z) / d > minDot); };
  for (const n of Object.values(NPC_RT)) {
    if (n.hidden) continue;
    const locked = G.lock && G.lock.ref === n;
    const reach = n.arrived && n.loc && n.loc.reach ? n.loc.reach : 2.1;
    if (inFront(n.x, n.z, locked ? Math.max(3.6, reach) : reach, locked ? -1 : 0.3)) return { label: '말하기', fn: () => talkTo(n) };
  }
  for (const sp of WORLD.spots) if (inFront(sp.x, sp.z, sp.r, 0.15)) return { label: spotLabel(sp), fn: () => useSpot(sp) };
  for (const fo of G.forage) if (inFront(fo.x, fo.z, 1.5, 0.2)) return { label: '줍기', fn: () => pickForage(fo) };
  const ck = frontCropTile();
  if (ck) return { label: S.tiles[ck].crop.dead ? '치우기' : '수확', fn: () => harvest(ck) };
  if (INPUT.pad.mag > 0.5) return { label: '구르기', fn: roll };
  return null;
}
function handleInput() {
  if (INPUT.pressed('START')) { openMenu(); return; }
  if (CAM.fp) {
    if (['A', 'B', 'CU', 'Z', 'CL', 'CD', 'CR'].some((b) => INPUT.pressed(b))) { CAM.fp = null; CAM.pos.set(P.x - Math.sin(P.rot) * CAM.dist, P.y + CAM.h, P.z - Math.cos(P.rot) * CAM.dist); }
    return;
  }
  if (G.fish) return;
  if (INPUT.pressed('Z')) pressZ();
  if (INPUT.pressed('CU') && !P.act) { CAM.fp = { yaw: P.rot, pitch: 0.05 }; G.lock = null; AUDIO.sfx('cursor'); return; }
  G.aAction = resolveA();
  if (INPUT.pressed('A') && G.aAction) G.aAction.fn();
  else if (INPUT.pressed('B')) slash();
  else if (INPUT.pressed('CL')) useSlot(0);
  else if (INPUT.pressed('CD')) useSlot(1);
  else if (INPUT.pressed('CR')) useSlot(2);
}
async function openMenu() {
  G.busy++;
  G.lock = null;
  await UI.openMenu(0);
  G.busy--;
}
async function quitToTitle() {
  G.busy++;
  const c = await UI.ask('타이틀로 돌아갈까요?\n오늘 한 일은 저장되지 않아요. (잠자리에 들 때 저장돼요)', ['돌아간다', '그만둔다']);
  G.busy--;
  if (c !== 0) return;
  await UI.fade(1, 0.6);
  clearTransient();
  for (const n of Object.values(NPC_RT)) { n.hidden = true; n.ch.root.visible = false; }
  S = null;
  showTitle();
  await UI.fade(0, 0.6);
}

// ---------- HUD ----------
function feedHUD() {
  const c = S.c.map((id) => {
    if (!id) return null;
    if (TOOLS[id]) { const lv = S.tools[id]; if (lv === -2) return null; return { icon: iconFor(id, Math.max(0, lv === -1 ? S.up.lvl - 1 : lv)), n: id === 'can' ? S.water : null, dim: lv === -1 }; }
    const n = countItem(id); return { icon: iconFor(id), n, dim: n === 0 };
  });
  let a = G.aAction ? G.aAction.label : '';
  if (G.fish) a = G.fish.state === 'bite' ? '당기기!' : '거두기';
  if (CAM.fp) a = '돌아가기';
  if (G.busy || UI.blocking()) a = UI.blocking() ? '다음' : a;
  UI.hud({
    hp: S.hp, maxHp: S.maxHp, energy: S.energy, maxEnergy: S.maxEnergy, gold: S.gold,
    date: `${SEASONS[S.season]} ${S.day}일 (${WEEKDAYS[weekday()]})`, time: timeStr(S.time), wxIcon: WX_ICON[S.wx],
    aLabel: a, c, swordIcon: iconFor('sword', Math.max(0, S.tools.sword)), cuLabel: CAM.fp ? '돌아가기' : '보기',
  });
}
function drawMinimap() {
  const cv = $('minimap'); if (!cv || !cv.offsetParent) return;
  const mp = WORLD.map; if (!mp) return;
  const ctx = cv.getContext('2d'); const W = cv.width;
  const sx = 220 / 120, sz = 220 / 112, span = 52;
  const [px, pz] = mp.toPx(P.x, P.z);
  ctx.clearRect(0, 0, W, W);
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, 7); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mp, px - span * sx / 2, pz - span * sz / 2, span * sx, span * sz, 0, 0, W, W);
  const k = W / span;
  ctx.fillStyle = '#7fd0ff';
  for (const n of Object.values(NPC_RT)) { if (n.hidden) continue; const x = W / 2 + (n.x - P.x) * k, y = W / 2 + (n.z - P.z) * k; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#ff7a4a';
  for (const s of G.slimes) { const x = W / 2 + (s.x - P.x) * k, y = W / 2 + (s.z - P.z) * k; ctx.fillRect(x - 2, y - 2, 4, 4); }
  ctx.translate(W / 2, W / 2); ctx.rotate(-P.rot + Math.PI);
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#2a1a08'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function updateArea(dt) {
  const r = WORLD.region(P.x, P.z);
  if (r !== G.area) { G.area = r; G.areaT = 0; }
  G.areaT += dt;
  if (G.areaT > 0.7 && G.areaShown !== r) { G.areaShown = r; UI.areaCard(r === 'farm' ? S.farm : WORLD.REGION_NAME[r]); }
}

// ---------- 매 프레임 ----------
function frame(dt) {
  G.t += dt;
  INPUT.poll(dt);
  if (G.mode === 'title') {
    UI.update(dt);
    updateTitle(dt);
    updateCamera(dt);
    WORLD.update(dt, 7 * 60 + 30, 'sun', camera.position);
    GFX.render(scene, camera);
    return;
  }
  if (G.mode !== 'play') return;
  UI.update(dt);
  const blocked = UI.blocking() || G.busy > 0;
  if (!blocked) { handleInput(); if (G.mode !== 'play') return; if (!UI.blocking() && !G.busy) advanceTime(dt); }
  if (!S) return;
  refreshLock();
  updatePlayer(dt, UI.blocking() || G.busy > 0);
  updateNPCs(dt, UI.blocking() || G.busy > 0);
  updateSlimes(dt, UI.blocking() || G.busy > 0);
  updateDrops(dt);
  updateFishing(dt, UI.blocking());
  updateObjects(dt);
  updateMarkers(dt);
  updateArea(dt);
  if (G.soilDirty) { G.soilDirty = false; WORLD.rebuildSoil(S.tiles); }
  G.musicT -= dt; if (G.musicT <= 0) { G.musicT = 1; updateMusic(); }
  document.body.classList.toggle('lb', !!(UI.lb || G.lock || INPUT.held('Z') || CAM.cut));
  feedHUD();
  G.mapT -= dt; if (G.mapT <= 0) { G.mapT = 0.1; drawMinimap(); }
  updateCamera(dt);
  WORLD.update(dt, S.time, S.wx, camera.position);
  GFX.render(scene, camera);
}

// ---------- 타이틀 ----------
function showTitle() {
  G.mode = 'title'; G.titlePhase = 'press'; G.titleSel = 0;
  $('title').hidden = false; $('hud').hidden = true; $('pad').hidden = true;
  $('press').hidden = false; $('files').hidden = true; $('namebox').hidden = true;
  P.ch.root.visible = false;
  for (const k of Object.keys(G.cropMeshes)) { scene.remove(G.cropMeshes[k]); delete G.cropMeshes[k]; }
  for (const k of Object.keys(G.sprMeshes)) { scene.remove(G.sprMeshes[k]); delete G.sprMeshes[k]; }
  for (const f of G.forage) scene.remove(f.mesh); G.forage = [];
  WORLD.rebuildSoil({});
  for (const n of Object.values(NPC_RT)) { n.hidden = true; n.ch.root.visible = false; }
  if (G.season !== 0) { WORLD.setSeason(0); G.season = 0; }
  WORLD.setTowerStage(0);
  for (const o of WORLD.objects) WORLD.setGone(o, false);
  AUDIO.playMusic('title'); AUDIO.ambience(null);
}
function bindTitle() {
  $('title').addEventListener('pointerdown', (e) => { AUDIO.init(); AUDIO.playMusic('title'); if (G.titlePhase === 'press' && !e.target.closest('button,input,form')) toFiles(); });
  $('btnContinue').addEventListener('click', () => { const s = loadSave(); if (s) resumeGame(s); });
  $('btnNew').addEventListener('click', () => toName());
  $('namebox').addEventListener('submit', (e) => { e.preventDefault(); const v = $('nameInput').value.trim().slice(0, 8) || '바람이'; $('nameInput').blur(); newGame(v); });
}
function toFiles() {
  G.titlePhase = 'files'; AUDIO.sfx('open');
  const s = loadSave();
  $('press').hidden = true; $('files').hidden = false;
  $('btnContinue').disabled = !s;
  $('saveInfo').textContent = s ? `${s.name} · ${SEASONS[s.season]} ${s.day}일 · ${fmt(s.gold)}G` : '저장된 농장이 없어요';
  G.titleSel = s ? 0 : 1; paintTitleSel();
}
function toName() {
  G.titlePhase = 'name'; AUDIO.sfx('select');
  $('files').hidden = true; $('namebox').hidden = false;
  $('nameWarn').hidden = !loadSave();
  setTimeout(() => { if (!INPUT.touch) { $('nameInput').focus(); $('nameInput').select(); } }, 50);
}
function paintTitleSel() { $('btnContinue').classList.toggle('sel', G.titleSel === 0); $('btnNew').classList.toggle('sel', G.titleSel === 1); }
function updateTitle() {
  if (G.titlePhase === 'press' && (INPUT.pressed('A') || INPUT.pressed('START'))) toFiles();
  else if (G.titlePhase === 'files') {
    const n = INPUT.pad.nav;
    if ((n === 'up' || n === 'down') && !$('btnContinue').disabled) { G.titleSel = 1 - G.titleSel; AUDIO.sfx('cursor'); paintTitleSel(); }
    if (INPUT.pressed('A') || INPUT.pressed('START')) { if (G.titleSel === 0) $('btnContinue').click(); else toName(); }
    if (INPUT.pressed('B')) { G.titlePhase = 'press'; $('files').hidden = true; $('press').hidden = false; }
  } else if (G.titlePhase === 'name' && INPUT.pressed('B') && document.activeElement !== $('nameInput')) toFiles();
}
function enterPlay() {
  G.mode = 'play';
  $('title').hidden = true; $('hud').hidden = false; $('pad').hidden = false;
  P.ch.root.visible = true;
  INPUT.clear();
}
async function resumeGame(save, keepTime) {
  AUDIO.init();
  await UI.fade(1, keepTime ? 0 : 0.5);
  S = save; G.season = -1;
  enterPlay();
  const t = S.time;
  startDay();
  if (keepTime) { S.time = t; placeAllNPCs(); }
  await UI.fade(0, 0.8);
  UI.banner(`${SEASONS[S.season]} ${S.day}일 (${WEEKDAYS[weekday()]})`, `${S.farm} · ${WX_NAME[S.wx]}`);
}
async function newGame(name) {
  AUDIO.init();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 무시 */ }
  await UI.fade(1, 0.6);
  S = defaultState(name); G.season = -1;
  enterPlay();
  G.busy++;
  G.override.dodam = 'farmIntro';
  startDay();
  $('hud').hidden = true;
  await UI.say([
    '오래전, 바람골에는 계절이 바뀔 때마다 *바람의 종*이 울렸습니다.',
    '종소리를 따라 골짜기에 바람이 돌았고, 바람은 비와 햇살과 웃음을 함께 데려왔지요.',
    '하지만 종이 무너져 멈춘 뒤로 골짜기의 바람은 잦아들었고, 사람들도 하나둘 떠나갔습니다.',
    '그리고 어느 봄날, 촌장의 편지를 받은 {name}이(가) 버려진 농장에 도착했습니다.',
  ]);
  P.rot = 0.9;
  CAM.pos.set(-24.5, 3.2, -3); CAM.look.set(-28.5, 1.2, -7.8);
  await UI.fade(0, 1.2);
  $('hud').hidden = false;
  UI.letterbox(true);
  const dod = NPC_RT.dodam;
  dod.face = Math.atan2(P.x - dod.x, P.z - dod.z); dod.wave = 1.5;
  const D = { name: '도담 할아버지' };
  await UI.say(['오오, 자네가 {name}로구먼! 먼 길 오느라 고생 많았네.', '나는 바람골의 촌장 도담이라네. 이 농장은 오랫동안 비어 있었지. 잡초랑 돌투성이일 걸세.'], D);
  await UI.say(['자네 집 앞에 *출하 상자*가 있다네. 작물이든 물고기든 넣어 두면 밤사이 내가 팔아 주지.', '밭은 *괭이*로 갈고, 씨앗을 심고, *물뿌리개*로 매일 물을 줘야 자란다네.'], D);
  await UI.say('자, 이거 받게. 봄에 금방 자라는 순무 씨앗이네.', D);
  addItem('s_turnip', 12);
  await raiseItem('s_turnip', '*순무 씨앗* 12개를 받았다!\nC▶ 버튼(3)에 지정되어 있어요. 갈아 둔 밭을 바라보고 쓰면 심어요.');
  await UI.say(['C◀ 버튼(1)엔 괭이, C▼ 버튼(2)엔 물뿌리개를 달아 두었네. START로 소지품을 열면 바꿀 수 있지.', '마을은 동쪽 길 끝, 숲은 북쪽이네. 마을 한가운데엔… 무너진 *바람의 종탑*이 있지.', '언젠가 그 종을 다시 울릴 수 있다면 좋겠구먼. 종탑 앞 제단을 한번 살펴보게나. 그럼, 바람골 생활을 즐기게!'], D);
  S.f.dodam.met = true; S.f.dodam.talk = absDay(); S.f.dodam.p = 20;
  dod.face = null;
  G.override.dodam = null;
  UI.letterbox(false);
  G.busy--;
  UI.banner('봄 1일 (월)', `${S.farm} · 맑음`);
  setTimeout(() => UI.toast('*C◀(1)* 괭이로 땅을 갈고 *C▶(3)* 씨앗을 심어요.'), 2500);
  setTimeout(() => UI.toast('*C▼(2)* 물뿌리개로 물을 주면 내일 자라요.'), 5500);
  setTimeout(() => UI.toast('*START* 메뉴 · *Z* 주목 · 달리며 *A* 구르기'), 8500);
}

// ---------- 시작 ----------
(function start() {
  const go = (data) => {
    try { boot(data || {}); } catch (e) {
      console.error(e);
      const b = $('boot'); b.hidden = false;
      b.querySelector('p').textContent = '3D 화면을 시작하지 못했어요. 이 브라우저가 WebGL을 지원하는지 확인해 주세요.';
    }
  };
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.ready === 'function') hot.ready(go); else go(hot && hot.data ? hot.data : {});
})();
