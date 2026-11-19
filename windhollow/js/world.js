/* 바람골 농장 — 세계: 지형, 건물, 나무와 바위, 하늘과 날씨 */
'use strict';

const WORLD = (() => {
  const FARM = { x0: -52, x1: -9, z0: -22, z1: 28 };
  const TILL = { x0: -48, x1: -12, z0: -4, z1: 24 };
  const VILLAGE = { x0: 9, x1: 56, z0: -24, z1: 24 };
  const QUARRY = { x0: 31, x1: 53, z0: -57, z1: -39 };
  const QGATE = { z0: -50, z1: -45.5 };
  const POND = { x: -14, z: -41 };
  const BOUNDS = { x0: -55, x1: 55, z0: -57, z1: 47 };
  const PLAZA = { x: 32, z: 0, r: 9.5 };
  const WATER_Y = -0.35;
  const riverZ = (x) => 39 + Math.sin(x * 0.07) * 2.5 + Math.sin(x * 0.023 + 1) * 1.5;

  const PATHS = [
    [[-30, -10], [-30, -7], [-9, -7], [0, -1], [12, 0], [26, 0.5]],
    [[0, -1], [0, -24], [-3, -33], [-5.5, -39]],
    [[0, -24], [12, -35], [22, -44], [30, -47.7]],
    [[0, -1], [0, 18], [3, 31]],
    [[22, -7.5], [25, -3], [27, 0]],
    [[43, -7.5], [40, -3], [37, 0]],
    [[20, 11], [27, 5]], [[44, 11], [37, 5]],
    [[17, -2.5], [17, 0]],
  ];

  const inRect = (x, z, R) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1;
  function rectDist(x, z, R) {
    const dx = Math.max(R.x0 - x, 0, x - R.x1), dz = Math.max(R.z0 - z, 0, z - R.z1);
    return Math.hypot(dx, dz);
  }
  function segDist(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az; const l2 = vx * vx + vz * vz;
    let t = l2 ? ((px - ax) * vx + (pz - az) * vz) / l2 : 0; t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
  }
  function pathDist(x, z) {
    let d = 1e9;
    for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]));
    return d;
  }

  function height(x, z) {
    let h = noise2(x * 0.045, z * 0.045) * 1.15 + noise2(x * 0.12 + 7, z * 0.12 - 3) * 0.3;
    const flat = Math.max(
      1 - smooth(0, 6, rectDist(x, z, FARM)),
      1 - smooth(0, 6, rectDist(x, z, VILLAGE)),
      1 - smooth(1.5, 4.5, pathDist(x, z)),
      1 - smooth(0, 3, rectDist(x, z, QUARRY)));
    h *= 1 - flat;
    // 채석장 벽
    const dq = rectDist(x, z, QUARRY);
    if (dq > 0 && dq < 5) {
      const gap = x < QUARRY.x0 && z > QGATE.z0 && z < QGATE.z1;
      if (!gap) h += 4.2 * smooth(0, 1.2, dq) * (1 - smooth(3, 5, dq));
    }
    // 세계 가장자리 언덕
    const ed = rectDist(x, z, BOUNDS);
    if (ed > 0) h += ed * ed * 0.22 + ed * 0.9;
    // 강
    const dr = Math.abs(z - riverZ(x));
    if (dr < 6.5) h = lerp(h, -1.6, 1 - smooth(2.5, 6.2, dr));
    // 연못
    const dp = Math.hypot(x - POND.x, z - POND.z);
    if (dp < 10) h = lerp(h, -1.5, 1 - smooth(3.5, 9, dp));
    return h;
  }

  function region(x, z) {
    if (inRect(x, z, QUARRY)) return 'quarry';
    if (inRect(x, z, FARM)) return 'farm';
    if (inRect(x, z, VILLAGE)) return 'village';
    if (z < -22) return 'forest';
    if (z > 31) return 'river';
    return 'meadow';
  }
  const REGION_NAME = { farm: '농장', village: '바람골 마을', forest: '북쪽 숲', quarry: '채석장', meadow: '들판', river: '남쪽 강가' };

  // 지나갈 수 있는 판자(부두) 구역
  const DECKS = [{ x0: -31.1, x1: -28.9, z0: 31.5, z1: 38.5, y: 0.18 }];
  function deckAt(x, z) { for (const d of DECKS) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return d; return null; }
  function groundY(x, z) { const d = deckAt(x, z); const h = height(x, z); return d ? Math.max(h, d.y) : h; }
  function isWater(x, z) { return !deckAt(x, z) && height(x, z) < WATER_Y - 0.12; }
  function waterKind(x, z) { return Math.hypot(x - POND.x, z - POND.z) < 12 ? 'pond' : 'river'; }
  function walkable(x, z) {
    if (deckAt(x, z)) return true;
    if (x < BOUNDS.x0 - 0.5 || x > BOUNDS.x1 + 0.5 || z < BOUNDS.z0 - 0.5 || z > BOUNDS.z1 + 0.5) return false;
    const h = height(x, z);
    return h > WATER_Y + 0.02 && h < 1.75;
  }
  const tillable = (i, j) => i >= TILL.x0 && i < TILL.x1 && j >= TILL.z0 && j < TILL.z1;

  // ---------- 상태 ----------
  let scene, terrain, water, tuftMesh, soilMesh, sky, skyColors, mountains, sun, moon, stars, clouds = [];
  let hemi, dirLight, plazaLight;
  const objects = [];     // 나무, 바위, 잔해 등 상호작용 물체
  const boxes = [];       // 건물 충돌 상자
  const circles = [];     // 고정 원형 충돌체 (가로등 등)
  const spots = [];       // A 버튼 상호작용 지점
  const animated = [];    // 매 프레임 갱신할 것들
  let towerParts = [];
  let season = 0;
  const rnd = mulberry32(20261119);

  function addBox(cx, cz, w, d) { boxes.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }); }
  function place(obj, x, z, ry = 0, y) { obj.position.set(x, y == null ? height(x, z) : y, z); obj.rotation.y = ry; scene.add(obj); obj.updateMatrixWorld(true); return obj; }

  // ---------- 지형 ----------
  const SEASON_GRASS = [[0x72c24c, 0x93d65e], [0x4ea23a, 0x66b84a], [0xa49c48, 0xc4883c], [0xe9eef2, 0xd8e2ea]];
  function groundColor(x, z, h, s, out) {
    const reg = region(x, z);
    const n = noise2(x * 0.09, z * 0.09) * 0.5 + 0.5;
    const g = SEASON_GRASS[s];
    out.setHex(g[0]).lerp(new THREE.Color(g[1]), smooth(0.35, 0.75, n));
    if (reg === 'forest') out.multiplyScalar(s === 3 ? 0.95 : 0.8);
    if (reg === 'farm' && s !== 3) out.lerp(new THREE.Color(0xa8c860), 0.18);
    const pd = pathDist(x, z);
    const pathCol = s === 3 ? new THREE.Color(0xb8aea0) : new THREE.Color(0xb58e5c);
    if (pd < 2.1) out.lerp(pathCol, 1 - smooth(1.2, 2.1, pd));
    const dpz = Math.hypot(x - PLAZA.x, z - PLAZA.z);
    if (dpz < PLAZA.r) out.lerp(new THREE.Color(s === 3 ? 0xc8c6c0 : 0xa8a294), 1 - smooth(PLAZA.r - 1, PLAZA.r, dpz));
    if (reg === 'quarry' || rectDist(x, z, QUARRY) < 1) out.lerp(new THREE.Color(s === 3 ? 0xd8d8d8 : 0x9a8f78), 0.85);
    if (h < 0.15 && h > -2) out.lerp(new THREE.Color(0xd8c890), (1 - smooth(-0.1, 0.15, h)) * 0.9);
    if (h < -0.5) out.lerp(new THREE.Color(0x6a7a5a), 0.6);
    if (h > 1.4) out.lerp(new THREE.Color(s === 3 ? 0xe4e8ec : 0x8a7f6c), smooth(1.4, 2.6, h));
    const v = 0.93 + noise2(x * 0.7, z * 0.7) * 0.07;
    out.multiplyScalar(v);
    return out;
  }

  function buildTerrain() {
    const SZ = 150, SEG = 150;
    const g = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, height(x, z));
      uv.setXY(i, x * 0.5, z * 0.5);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    terrain = new THREE.Mesh(g, MAT.terrain);
    terrain.matrixAutoUpdate = false;
    scene.add(terrain);
    const wg = new THREE.PlaneGeometry(SZ, SZ, 1, 1); wg.rotateX(-Math.PI / 2);
    const wuv = wg.attributes.uv; for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wuv.getX(i) * 40, wuv.getY(i) * 40);
    water = new THREE.Mesh(wg, MAT.water); water.position.y = WATER_Y; water.renderOrder = 2;
    scene.add(water);
  }
  function colorTerrain() {
    const g = terrain.geometry, pos = g.attributes.position, col = g.attributes.color;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      groundColor(pos.getX(i), pos.getZ(i), pos.getY(i), season, c);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  // 풀포기와 꽃 (병합된 하나의 메시)
  const tuftPts = [];
  function buildTufts() {
    if (tuftMesh) { scene.remove(tuftMesh); tuftMesh.geometry.dispose(); tuftMesh = null; }
    if (season === 3) return;
    const P = [], N = [], U = [], C = [];
    const r = mulberry32(99);
    const grassCol = [new THREE.Color(0x8ad65a), new THREE.Color(0x5fb840), new THREE.Color(0xc8a84a)][season];
    const flowerCols = [[0xffffff, 0xf8e04a, 0xf49ac0], [0xe86fb0, 0xb08af0, 0xffffff], [0xf0a040, 0xe8d06a]][season];
    for (const t of tuftPts) {
      const flower = r() < (season === 2 ? 0.05 : 0.16);
      const s = 0.45 + r() * 0.35;
      const col = flower ? new THREE.Color(flowerCols[Math.floor(r() * flowerCols.length)]) : grassCol.clone().multiplyScalar(0.85 + r() * 0.3);
      const u0 = flower ? 0.5 : 0, u1 = flower ? 1 : 0.5;
      const a = r() * Math.PI;
      for (let k = 0; k < 2; k++) {
        const ang = a + k * Math.PI / 2, cx = Math.cos(ang) * s * 0.5, cz = Math.sin(ang) * s * 0.5;
        const y = t.y, H = s * 0.9;
        const v = [[t.x - cx, y, t.z - cz, u0, 0], [t.x + cx, y, t.z + cz, u1, 0], [t.x + cx, y + H, t.z + cz, u1, 1], [t.x - cx, y + H, t.z - cz, u0, 1]];
        for (const idx of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
          P.push(v[idx][0], v[idx][1], v[idx][2]); U.push(v[idx][3], v[idx][4]); N.push(0, 1, 0);
          const shade = idx < 2 ? 0.7 : 1; C.push(col.r * shade, col.g * shade, col.b * shade);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    tuftMesh = new THREE.Mesh(g, MAT.tuft);
    tuftMesh.matrixAutoUpdate = false;
    scene.add(tuftMesh);
  }

  // ---------- 하늘 ----------
  function buildSky() {
    const g = new THREE.SphereGeometry(200, 16, 12);
    skyColors = new Float32Array(g.attributes.position.count * 3);
    g.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; scene.add(sky);
    // 먼 산
    const mb = new Builder();
    const mr = mulberry32(5);
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2 + mr() * 0.1, R = 165 + mr() * 20, H = 22 + mr() * 30, W = 30 + mr() * 25;
      mb.add(coneG(W, H, 5), 0x5a7a8a, M(Math.cos(a) * R, H / 2 - 4, Math.sin(a) * R, 0, mr() * 3, 0), 'vc', 0.2);
      if (H > 40) mb.add(coneG(W * 0.32, H * 0.32, 5), 0xe8eef4, M(Math.cos(a) * R, H - 4 - H * 0.16 + 0.3, Math.sin(a) * R, 0, mr() * 3, 0), 'vc', 0);
    }
    const mg = mb.geoms().vc;
    mountains = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    mountains.renderOrder = -9; scene.add(mountains);
    sun = new THREE.Mesh(new THREE.CircleGeometry(9, 12), new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false, transparent: true, depthWrite: false }));
    moon = new THREE.Mesh(new THREE.CircleGeometry(6, 12), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false, transparent: true, depthWrite: false }));
    sun.renderOrder = moon.renderOrder = -8; scene.add(sun, moon);
    const sp = []; const sr = mulberry32(77);
    for (let i = 0; i < 360; i++) { const a = sr() * Math.PI * 2, e = 0.12 + sr() * 1.3; sp.push(Math.cos(a) * Math.cos(e) * 190, Math.sin(e) * 190, Math.sin(a) * Math.cos(e) * 190); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }));
    stars.renderOrder = -8; scene.add(stars);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: TEX.cloud, transparent: true, fog: false, depthWrite: false, opacity: 0.85 }));
      m.userData = { a: i / 9 * Math.PI * 2 + sr(), R: 120 + sr() * 50, y: 45 + sr() * 30 };
      m.renderOrder = -7; scene.add(m); clouds.push(m);
    }
    hemi = new THREE.HemisphereLight(0xcfe4ff, 0x5a6a3a, 0.55); scene.add(hemi);
    dirLight = new THREE.DirectionalLight(0xffffff, 0.9); scene.add(dirLight); scene.add(dirLight.target);
    plazaLight = new THREE.PointLight(0xffc070, 0, 20, 2); plazaLight.position.set(32, 4, 4); scene.add(plazaLight);
    scene.fog = new THREE.Fog(0xbfe0f5, 30, 88);
  }

  // 시간대별 하늘 색
  const SKY_KEYS = [
    [0, 0x050818, 0x141a3a, 0x5a6aa8, 0.22, 0x2a3364, 0.35],
    [300, 0x0a1030, 0x2a2a58, 0x6070b0, 0.2, 0x303a6a, 0.35],
    [360, 0x6a8fd0, 0xf2b48a, 0xffc890, 0.65, 0x9a90a8, 0.5],
    [450, 0x4f8fe8, 0xbfe0f5, 0xfff4e0, 1.0, 0xbcc8dc, 0.6],
    [960, 0x4f8fe8, 0xbfe0f5, 0xfff4e0, 1.0, 0xbcc8dc, 0.6],
    [1080, 0x5a78c0, 0xf2a46a, 0xffb070, 0.8, 0xb09a9a, 0.52],
    [1170, 0x2a2f68, 0x8a5a8a, 0xc08090, 0.4, 0x5a5a88, 0.45],
    [1260, 0x0a0f2a, 0x1f2550, 0x6070b0, 0.25, 0x2c3566, 0.38],
    [1560, 0x050818, 0x141a3a, 0x5a6aa8, 0.22, 0x2a3364, 0.35],
  ];
  const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c4 = new THREE.Color();
  const sky_ = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), amb: new THREE.Color(), sunI: 1, ambI: 0.5, night: 0 };
  function skyAt(t, weather) {
    const tt = ((t % 1440) + 1440) % 1440;
    let a = SKY_KEYS[0], b = SKY_KEYS[1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) if (tt >= SKY_KEYS[i][0] && tt <= SKY_KEYS[i + 1][0]) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
    const k = (tt - a[0]) / Math.max(1, b[0] - a[0]);
    sky_.top.setHex(a[1]).lerp(_c1.setHex(b[1]), k);
    sky_.hor.setHex(a[2]).lerp(_c1.setHex(b[2]), k);
    sky_.sun.setHex(a[3]).lerp(_c1.setHex(b[3]), k);
    sky_.sunI = lerp(a[4], b[4], k);
    sky_.amb.setHex(a[5]).lerp(_c1.setHex(b[5]), k);
    sky_.ambI = lerp(a[6], b[6], k);
    if (weather === 'rain' || weather === 'snow') {
      const grey = weather === 'snow' ? 0xc8d0dc : 0x8a929c;
      const lum = sky_.top.r * 0.3 + sky_.top.g * 0.6 + sky_.top.b * 0.1;
      sky_.top.lerp(_c1.setHex(grey).multiplyScalar(lum * 1.4 + 0.1), 0.75);
      sky_.hor.lerp(_c1.setHex(grey).multiplyScalar(Math.min(1, lum * 1.3 + 0.2)), 0.7);
      sky_.sunI *= 0.5; sky_.ambI *= 1.05;
    }
    sky_.night = 1 - smooth(300, 420, tt) + smooth(1110, 1260, tt);
    sky_.night = clamp(sky_.night, 0, 1);
    return sky_;
  }

  function updateSky(time, weather, camPos) {
    const s = skyAt(time, weather);
    const pos = sky.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 200;
      const k = clamp(y * 2.2, 0, 1);
      _c2.copy(s.hor).lerp(s.top, Math.pow(k, 0.7));
      if (y < 0) _c2.copy(s.hor).multiplyScalar(0.85);
      skyColors[i * 3] = _c2.r; skyColors[i * 3 + 1] = _c2.g; skyColors[i * 3 + 2] = _c2.b;
    }
    sky.geometry.attributes.color.needsUpdate = true;
    sky.position.copy(camPos);
    stars.position.copy(camPos);
    stars.material.opacity = weather === 'sun' ? s.night * 0.9 : s.night * 0.2;
    scene.fog.color.copy(s.hor);
    const rainy = weather !== 'sun';
    scene.fog.near = rainy ? 18 : 30; scene.fog.far = rainy ? 62 : 88;
    mountains.material.color.copy(_c3.copy(s.hor).lerp(_c4.setRGB(1, 1, 1), 0.25)).multiplyScalar(0.55 + 0.45 * (1 - s.night));
    mountains.material.color.lerp(s.hor, rainy ? 0.6 : 0.25);
    // 해와 달
    const day = clamp((time - 330) / (1170 - 330), 0, 1);
    const sa = day * Math.PI;
    const sd = new THREE.Vector3(Math.cos(sa), Math.sin(sa) * 0.85 + 0.08, -0.35).normalize();
    const nt = ((time - 1110 + 1440) % 1440) / (1440 - 780);
    const ma = clamp(nt, 0, 1) * Math.PI;
    const md = new THREE.Vector3(Math.cos(ma), Math.sin(ma) * 0.7 + 0.1, 0.4).normalize();
    sun.position.copy(camPos).addScaledVector(sd, 180); sun.lookAt(camPos);
    moon.position.copy(camPos).addScaledVector(md, 180); moon.lookAt(camPos);
    sun.material.opacity = rainy ? 0 : 1 - s.night; moon.material.opacity = rainy ? 0 : s.night;
    sun.material.color.copy(s.sun).lerp(_c3.setHex(0xffffff), 0.4);
    const L = s.night > 0.5 ? md : sd;
    dirLight.position.set(camPos.x + L.x * 60, L.y * 60, camPos.z + L.z * 60);
    dirLight.target.position.set(camPos.x, 0, camPos.z);
    dirLight.color.copy(s.sun); dirLight.intensity = s.sunI;
    hemi.color.copy(s.amb).lerp(s.top, 0.3); hemi.groundColor.copy(s.amb).multiplyScalar(0.55); hemi.intensity = s.ambI + 0.15;
    for (const c of clouds) {
      const u = c.userData; u.a += 0.00004;
      c.position.set(camPos.x + Math.cos(u.a) * u.R, u.y, camPos.z + Math.sin(u.a) * u.R); c.lookAt(camPos);
      c.material.color.copy(s.hor).lerp(_c3.setHex(0xffffff), 0.55 * (1 - s.night)).multiplyScalar(rainy ? 0.75 : 1);
      c.material.opacity = rainy ? 0.95 : 0.8;
    }
    const glow = s.night;
    MAT.window.emissive.setRGB(1.0 * glow, 0.78 * glow, 0.42 * glow);
    MAT.lamp.emissive.setRGB(1.0 * glow, 0.85 * glow, 0.5 * glow);
    plazaLight.intensity = glow * 1.6;
    return s;
  }

  // ---------- 날씨 입자 ----------
  let rainMesh, snowMesh;
  const RAIN_N = 420;
  function buildWeather() {
    const rp = new Float32Array(RAIN_N * 6);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    rainMesh = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaabbd8, transparent: true, opacity: 0.55 }));
    rainMesh.frustumCulled = false; rainMesh.visible = false; scene.add(rainMesh);
    const sp = new Float32Array(RAIN_N * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    snowMesh = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.9 }));
    snowMesh.frustumCulled = false; snowMesh.visible = false; scene.add(snowMesh);
    rainMesh.userData.d = []; for (let i = 0; i < RAIN_N; i++) rainMesh.userData.d.push([rnd() * 40 - 20, rnd() * 16, rnd() * 40 - 20, rnd()]);
  }
  function updateWeather(dt, weather, cp) {
    rainMesh.visible = weather === 'rain'; snowMesh.visible = weather === 'snow';
    if (weather === 'sun') return;
    const d = rainMesh.userData.d;
    const rp = rainMesh.geometry.attributes.position.array, sp = snowMesh.geometry.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) {
      const p = d[i];
      if (weather === 'rain') { p[1] -= dt * 22; } else { p[1] -= dt * 2.2; p[0] += Math.sin(p[3] * 30 + p[1]) * dt * 0.6; }
      if (p[1] < -1) { p[1] += 16; p[0] = rnd() * 40 - 20; p[2] = rnd() * 40 - 20; }
      const x = cp.x + p[0], y = cp.y - 6 + p[1], z = cp.z + p[2];
      if (weather === 'rain') { rp.set([x, y, z, x + 0.05, y + 0.6, z], i * 6); } else { sp[i * 3] = x; sp[i * 3 + 1] = y; sp[i * 3 + 2] = z; }
    }
    rainMesh.geometry.attributes.position.needsUpdate = true;
    snowMesh.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- 입자 효과 ----------
  const PART_N = 260;
  let parts, partData = [];
  function buildParticles() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PART_N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PART_N * 3), 3));
    parts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.14, vertexColors: true }));
    parts.frustumCulled = false; scene.add(parts);
    for (let i = 0; i < PART_N; i++) partData.push({ life: 0 });
  }
  let partIdx = 0;
  function burst(x, y, z, color, n = 8, spd = 2.5, up = 3, life = 0.6, grav = 9) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const p = partData[partIdx]; partIdx = (partIdx + 1) % PART_N;
      const a = Math.random() * Math.PI * 2, s = spd * (0.4 + Math.random() * 0.6);
      Object.assign(p, { x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.6), grav, r: c.r, g: c.g, b: c.b });
    }
  }
  function updateParticles(dt) {
    const pa = parts.geometry.attributes.position.array, ca = parts.geometry.attributes.color.array;
    for (let i = 0; i < PART_N; i++) {
      const p = partData[i];
      if (p.life > 0) {
        p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        pa[i * 3] = p.x; pa[i * 3 + 1] = p.y; pa[i * 3 + 2] = p.z;
        ca[i * 3] = p.r; ca[i * 3 + 1] = p.g; ca[i * 3 + 2] = p.b;
      } else { pa[i * 3 + 1] = -999; }
    }
    parts.geometry.attributes.position.needsUpdate = true;
    parts.geometry.attributes.color.needsUpdate = true;
  }

  // ---------- 모델: 자연물 ----------
  const OAK_LEAF = [[[0x7cc850, 0x68b844], [0x8ad458, 0x72c04a]], [[0x3f9a3a, 0x4fa842], [0x46a03c, 0x358a34]], [[0xe08a2a, 0xd8562a], [0xe8b83a, 0xc8702a]], null];
  function treeModel(type, s, v) { return meshFromGeoms(treeGeoms(type, s, v)); }
  function treeGeoms(type, s, v) {
    return cachedGeoms(`tree_${type}_${s}_${v}`, (b) => {
      if (type === 'oak') {
        b.add(cylG(0.22, 0.36, 2.5, 6), 0x7a5232, M(0, 1.25, 0), 'leaf');
        b.add(cylG(0.07, 0.12, 1.1, 5), 0x7a5232, M(0.38, 2.2, 0, 0, 0, -0.7), 'leaf');
        b.add(cylG(0.07, 0.12, 1.0, 5), 0x7a5232, M(-0.32, 2.3, 0.1, 0.2, 0, 0.7), 'leaf');
        if (s === 3) {
          b.add(cylG(0.04, 0.07, 1.0, 4), 0x6a4a32, M(0.1, 2.9, -0.3, -0.6, 0, 0.2), 'leaf');
          b.add(cylG(0.04, 0.07, 0.9, 4), 0x6a4a32, M(0.75, 2.9, 0.1, 0, 0, -0.4), 'leaf');
          b.add(sphG(0.3, 6, 3), 0xf4f8fa, M(0, 2.55, 0, 0, 0, 0, 1, 0.35, 1));
        } else {
          const [c1, c2] = OAK_LEAF[s][v];
          b.add(icoG(1.45, 1), c1, M(0, 3.25, 0), 'leaf', 0.12);
          b.add(icoG(1.1, 1), c2, M(0.85, 2.75, 0.3), 'leaf', 0.12);
          b.add(icoG(1.05, 1), c2, M(-0.8, 2.85, -0.35), 'leaf', 0.12);
          b.add(icoG(0.9, 1), c1, M(0.1, 4.0, 0.25), 'leaf', 0.12);
          if (s === 0 && v === 1) for (let i = 0; i < 8; i++) { const a = i * 0.8; b.add(icoG(0.16, 0), 0xf8c0d8, M(Math.cos(a) * 1.3, 3 + Math.sin(i * 2.3) * 0.7, Math.sin(a) * 1.3)); }
          if (s === 1 && v === 1) for (let i = 0; i < 5; i++) { const a = i * 1.3; b.add(sphG(0.14, 5, 4), 0xe8402a, M(Math.cos(a) * 1.25, 2.7 + Math.sin(i * 1.7) * 0.6, Math.sin(a) * 1.25)); }
        }
      } else {
        b.add(cylG(0.17, 0.26, 1.6, 6), 0x6a4a2e, M(0, 0.8, 0), 'leaf');
        const cs = v ? [0x2f6f3f, 0x3a7f45] : [0x2a6038, 0x356f40];
        b.add(coneG(1.6, 1.9, 7), cs[0], M(0, 2.0, 0), 'leaf', 0.1);
        b.add(coneG(1.25, 1.7, 7), cs[1], M(0, 3.0, 0, 0, 0.4, 0), 'leaf', 0.1);
        b.add(coneG(0.85, 1.5, 7), cs[0], M(0, 3.95, 0, 0, 0.8, 0), 'leaf', 0.1);
        if (s === 3) {
          b.add(coneG(1.2, 0.6, 7), 0xf2f6f8, M(0, 2.65, 0), 'vc', 0.04);
          b.add(coneG(0.9, 0.55, 7), 0xf2f6f8, M(0, 3.6, 0, 0, 0.4, 0), 'vc', 0.04);
          b.add(coneG(0.55, 0.6, 7), 0xf2f6f8, M(0, 4.45, 0, 0, 0.8, 0), 'vc', 0.04);
        }
      }
    });
  }
  function rockModel(kind) {
    return cachedModel('rock_' + kind, (b) => {
      const R = ROCKS[kind];
      const big = kind === 'boulder';
      const r = big ? 1.3 : 0.55;
      b.add(dodG(r), R.tint, M(0, r * 0.55, 0, 0.3, 0.7, 0.1, 1.15, 0.8, 1), 'stone', 0.18);
      if (big) b.add(dodG(0.8), R.tint, M(0.9, 0.5, 0.5, 1, 0.2, 0), 'stone', 0.18);
      if (R.spot) for (let i = 0; i < 6; i++) { const a = i * 1.1; b.add(octG(0.12), R.spot, M(Math.cos(a) * r * 0.85, r * 0.45 + (i % 3) * 0.15, Math.sin(a) * r * 0.85, i, i * 2, 0), 'stone', 0.05); }
    });
  }
  function debrisModel(type, s) {
    return cachedModel(`debris_${type}_${type === 'weed' ? s : 0}`, (b) => {
      if (type === 'weed') {
        const col = [0x7cc84e, 0x62b444, 0xb0a048, 0x9a9a8a][s];
        for (let i = 0; i < 6; i++) { const a = i * 1.05; b.add(coneG(0.07, 0.55, 3), col, M(Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4)); }
      } else if (type === 'twig') {
        b.add(cylG(0.05, 0.06, 0.9, 5), 0x7a5232, M(0, 0.07, 0, 0, 0.4, Math.PI / 2), 'bark');
        b.add(cylG(0.03, 0.04, 0.45, 4), 0x7a5232, M(0.15, 0.1, 0.15, 0, -0.6, Math.PI / 2 - 0.2), 'bark');
      } else if (type === 'pebble') {
        b.add(dodG(0.3), 0x9a968c, M(0, 0.16, 0, 0.3, 0.5, 0, 1.2, 0.7, 1), 'stone', 0.18);
      } else if (type === 'stump') {
        b.add(cylG(0.48, 0.58, 0.55, 8), 0x7a5232, M(0, 0.27, 0), 'bark');
        b.add(cylG(0.46, 0.46, 0.04, 8), 0xe8c088, M(0, 0.56, 0), 'bark', 0.02);
        b.add(cylG(0.1, 0.18, 0.5, 4), 0x7a5232, M(0.55, 0.12, 0, 0, 0, 1.2), 'bark');
      }
    });
  }
  function forageModel(id) {
    const m = itemModel(id);
    const g = new THREE.Group(); g.add(m); m.scale.setScalar(1.25);
    return g;
  }

  // ---------- 물체 등록 ----------
  function addObject(o) {
    o.gone = false; o.maxHp = o.hp;
    objects.push(o);
    o.mesh = makeObjMesh(o);
    place(o.mesh, o.x, o.z, o.ry || 0);
    if (o.scale) o.mesh.scale.setScalar(o.scale);
    o.mesh.updateMatrixWorld(true);
    return o;
  }
  function makeObjMesh(o) {
    if (o.type === 'tree') return treeModel(o.kind, season, o.v);
    if (o.type === 'rock') return rockModel(o.kind);
    if (o.type === 'forage') return forageModel(o.kind);
    return debrisModel(o.type, season);
  }
  function refreshObjMesh(o) {
    const old = o.mesh;
    o.mesh = makeObjMesh(o);
    o.mesh.position.copy(old.position); o.mesh.rotation.copy(old.rotation); o.mesh.scale.copy(old.scale);
    o.mesh.visible = !o.gone;
    scene.remove(old); scene.add(o.mesh); o.mesh.updateMatrixWorld(true);
  }
  function setGone(o, g) { o.gone = g; o.mesh.visible = !g; }

  function farFrom(x, z, list, d) { for (const p of list) if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d) return false; return true; }
  function nearBuilding(x, z, m) { for (const b of boxes) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return true; return false; }

  function scatter() {
    const placed = [];
    let id = 0;
    const ok = (x, z, minD, opts = {}) => {
      const h = height(x, z);
      if (h < -0.08 || h > 1.5) return false;
      if (Math.abs(z - riverZ(x)) < 7.5 || Math.hypot(x - POND.x, z - POND.z) < 10.5) return false;
      if (pathDist(x, z) < (opts.path || 2.6)) return false;
      if (nearBuilding(x, z, opts.bm || 2.5)) return false;
      if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 2) return false;
      if (!farFrom(x, z, placed, minD)) return false;
      return true;
    };
    // 숲의 나무
    for (let i = 0; i < 2600 && placed.length < 170; i++) {
      const x = -54 + rnd() * 108, z = -56 + rnd() * 34;
      if (rectDist(x, z, QUARRY) < 3.5) continue;
      if (Math.hypot(x - POND.x, z - POND.z) < 10.5) continue;
      if (!ok(x, z, 3.2)) continue;
      const kind = rnd() < 0.45 ? 'pine' : 'oak';
      placed.push(addObject({ id: 't' + id++, type: 'tree', kind, v: rnd() < 0.5 ? 0 : 1, x, z, r: 0.45, hp: 6, solid: true, respawn: 7, ry: rnd() * 6, scale: 0.85 + rnd() * 0.35 }));
    }
    // 들판과 마을 둘레
    for (let i = 0; i < 1400 && placed.length < 215; i++) {
      const x = -54 + rnd() * 108, z = -22 + rnd() * 54;
      const reg = region(x, z);
      if (reg === 'farm' && rectDist(x, z, { x0: TILL.x0 - 1, x1: TILL.x1 + 1, z0: -22, z1: TILL.z1 + 1 }) < 1) continue;
      if (inRect(x, z, VILLAGE) && rectDist(x, z, { x0: 12, x1: 52, z0: -20, z1: 20 }) < 0.5) continue;
      if (reg === 'farm' && z < -9) continue;
      if (!ok(x, z, 4.5)) continue;
      placed.push(addObject({ id: 't' + id++, type: 'tree', kind: rnd() < 0.3 ? 'pine' : 'oak', v: rnd() < 0.5 ? 0 : 1, x, z, r: 0.45, hp: 6, solid: true, respawn: 7, ry: rnd() * 6, scale: 0.85 + rnd() * 0.35 }));
    }
    // 가장자리 장식 나무 (상호작용 없음)
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2;
      const x = clamp(Math.cos(a) * 80, -62, 62) + (rnd() - 0.5) * 8, z = clamp(Math.sin(a) * 80, -64, 54) + (rnd() - 0.5) * 8;
      const ed = rectDist(x, z, BOUNDS);
      if (ed < 1.5 || ed > 9) continue;
      if (!farFrom(x, z, decoTrees, 3.4)) continue;
      decoTrees.push({ type: rnd() < 0.6 ? 'pine' : 'oak', v: rnd() < 0.5 ? 0 : 1, x, z, y: height(x, z), ry: rnd() * 6, s: 1 + rnd() * 0.5 });
      if (decoTrees.length >= 230) break;
    }
    // 바위
    let rocks = 0;
    for (let i = 0; i < 1500 && rocks < 26; i++) {
      const x = -50 + rnd() * 100, z = -55 + rnd() * 32;
      if (rectDist(x, z, QUARRY) < 3.5 || Math.hypot(x - POND.x, z - POND.z) < 10.5) continue;
      if (!ok(x, z, 2.2)) continue;
      const kind = rnd() < 0.25 ? 'copper' : 'stone';
      placed.push(addObject({ id: 'r' + id++, type: 'rock', kind, x, z, r: 0.55, hp: ROCKS[kind].hp, solid: true, respawn: 4, ry: rnd() * 6 }));
      rocks++;
    }
    rocks = 0;
    for (let i = 0; i < 1500 && rocks < 34; i++) {
      const x = QUARRY.x0 + 1.5 + rnd() * (QUARRY.x1 - QUARRY.x0 - 3), z = QUARRY.z0 + 1.5 + rnd() * (QUARRY.z1 - QUARRY.z0 - 3);
      if (!farFrom(x, z, placed, 2.1) || pathDist(x, z) < 1.5) continue;
      const q = rnd();
      const kind = q < 0.18 ? 'stone' : q < 0.48 ? 'copper' : q < 0.8 ? 'iron' : q < 0.95 ? 'gold' : 'crystal';
      placed.push(addObject({ id: 'q' + id++, type: 'rock', kind, x, z, r: 0.55, hp: ROCKS[kind].hp, solid: true, respawn: 2, ry: rnd() * 6 }));
      rocks++;
    }
    addObject({ id: 'boulder', type: 'rock', kind: 'boulder', x: QUARRY.x0 - 1.2, z: (QGATE.z0 + QGATE.z1) / 2, r: 1.7, hp: ROCKS.boulder.hp, solid: true, respawn: 0, ry: 0.4 });
    // 농장 잔해
    const fr = mulberry32(4242);
    const clear = { x0: -37, x1: -23, z0: -5, z1: 6 };
    const farmPlaced = [];
    const kinds = [['weed', 46], ['twig', 24], ['pebble', 24], ['stump', 6]];
    for (const [type, n] of kinds) {
      let c = 0;
      for (let i = 0; i < 2000 && c < n; i++) {
        const tx = Math.floor(TILL.x0 + fr() * (TILL.x1 - TILL.x0)), tz = Math.floor(TILL.z0 + fr() * (TILL.z1 - TILL.z0));
        const x = tx + 0.5, z = tz + 0.5;
        if (inRect(x, z, clear) || Math.abs(x + 30) < 1.5) continue;
        if (!farFrom(x, z, farmPlaced, type === 'stump' ? 2.5 : 1.05)) continue;
        const hp = { weed: 1, twig: 1, pebble: 1, stump: 4 }[type];
        farmPlaced.push(addObject({ id: 'f' + id++, type, x, z, tx, tz, r: type === 'stump' ? 0.6 : 0.32, hp, solid: true, respawn: 0, ry: fr() * 6 }));
        c++;
      }
    }
    // 풀포기 위치
    const tr = mulberry32(3);
    for (let i = 0; i < 9000 && tuftPts.length < 1700; i++) {
      const x = -54 + tr() * 108, z = -56 + tr() * 102;
      const h = height(x, z);
      if (h < -0.1 || h > 1.6) continue;
      if (Math.abs(z - riverZ(x)) < 6.2 || Math.hypot(x - POND.x, z - POND.z) < 9.2) continue;
      if (pathDist(x, z) < 1.8 || nearBuilding(x, z, 0.6)) continue;
      if (inRect(x, z, { x0: TILL.x0, x1: TILL.x1, z0: TILL.z0, z1: TILL.z1 })) continue;
      if (inRect(x, z, QUARRY) || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r) continue;
      tuftPts.push({ x, z, y: h });
    }
  }
  const decoTrees = [];
  let decoMesh = null;

  // ---------- 건물 ----------
  function house(b, o) {
    const { w, d, h } = o;
    b.add(boxG(w + 0.3, 0.45, d + 0.3, 0.5), 0x8a8478, M(0, 0.22, 0), 'stone');
    b.add(boxG(w, h, d, 0.6), o.wall, M(0, h / 2 + 0.45, 0), o.wallMat || 'wood');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(boxG(0.24, h, 0.24, 0.6), o.trim, M(sx * w / 2, h / 2 + 0.45, sz * d / 2), 'wood');
    b.add(boxG(w + 0.1, 0.22, d + 0.1, 0.6), o.trim, M(0, h + 0.45, 0), 'wood');
    b.add(roofG(w + 0.9, d + 1.1, o.roofH || 2, 0.6), o.roof, M(0, h + 0.5, 0), 'roof');
    const dx = o.doorX || 0;
    b.add(boxG(1.15, 2.05, 0.14), 0x5a3a22, M(dx, 1.47, d / 2 + 0.05), 'wood');
    b.add(boxG(1.4, 0.18, 0.2), o.trim, M(dx, 2.55, d / 2 + 0.08), 'wood');
    b.add(boxG(0.1, 0.1, 0.08), 0xf2d24a, M(dx + 0.38, 1.4, d / 2 + 0.14));
    b.add(boxG(1.8, 0.25, 0.8, 0.6), 0x9a948a, M(dx, 0.12, d / 2 + 0.55), 'stone');
    for (const wx of o.windows || []) {
      b.add(boxG(0.95, 0.85, 0.1), 0xffffff, M(wx, h * 0.55 + 0.45, d / 2 + 0.03), 'window');
      b.add(boxG(1.15, 0.12, 0.16), o.trim, M(wx, h * 0.55 + 0.45 - 0.48, d / 2 + 0.08), 'wood');
      b.add(boxG(0.08, 0.85, 0.12), o.trim, M(wx, h * 0.55 + 0.45, d / 2 + 0.07), 'wood');
    }
    if (o.chimney) b.add(boxG(0.7, 1.8, 0.7, 0.6), 0x8a7a6a, M(o.chimney, h + 1.6, -d * 0.15), 'stone');
  }
  function sign(b, x, z, ry, col = 0x9a6a3a) {
    b.add(boxG(0.14, 1.2, 0.14), 0x6a4a2a, M(x, 0.6, z), 'wood');
    b.add(boxG(1.2, 0.6, 0.08), col, M(x, 1.15, z, 0, ry, 0), 'wood');
  }
  function lamp(b, x, z) {
    b.add(cylG(0.07, 0.1, 2.5, 6), 0x2f2f36, M(x, 1.25, z));
    b.add(boxG(0.36, 0.42, 0.36), 0xfff0c0, M(x, 2.65, z), 'lamp');
    b.add(coneG(0.32, 0.25, 4), 0x2f2f36, M(x, 3.0, z, 0, Math.PI / 4, 0));
    circles.push({ x, z, r: 0.18 });
  }
  function fence(b, x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2));
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) { const t = i / n; b.add(boxG(0.18, 1.0, 0.18), 0x8a6a42, M(lerp(x0, x1, t), 0.5, lerp(z0, z1, t)), 'wood'); }
    for (const y of [0.45, 0.8]) b.add(boxG(0.08, 0.1, L, 0.6), 0xa07a4a, M((x0 + x1) / 2, y, (z0 + z1) / 2, 0, ang, 0), 'wood');
    const pad = 0.15;
    boxes.push({ x0: Math.min(x0, x1) - pad, x1: Math.max(x0, x1) + pad, z0: Math.min(z0, z1) - pad, z1: Math.max(z0, z1) + pad });
  }
  function bench(b, x, z, ry) {
    const m = (dx, dy, dz) => M(x + Math.cos(ry) * dx + Math.sin(ry) * dz, dy, z - Math.sin(ry) * dx + Math.cos(ry) * dz, 0, ry, 0);
    b.add(boxG(1.8, 0.1, 0.5), 0xa07a4a, m(0, 0.5, 0), 'wood');
    b.add(boxG(1.8, 0.4, 0.08), 0xa07a4a, m(0, 0.85, -0.24), 'wood');
    for (const sx of [-0.75, 0.75]) b.add(boxG(0.1, 0.5, 0.45), 0x5a4a3a, m(sx, 0.25, 0));
  }

  function buildTown() {
    const sb = new Builder();   // 정적인 것들을 한데 모음
    // 농가
    const fh = new Builder();
    house(fh, { w: 8, d: 6, h: 3, wall: 0xd8b888, trim: 0x8a5a32, roof: 0xb4483a, roofH: 2.3, windows: [-2.6, 2.6], chimney: 2.4 });
    place(fh.build(), -30, -14); addBox(-30, -14, 8.4, 6.4);
    spots.push({ id: 'bed', x: -30, z: -10.2, r: 1.3, label: '잠자기', target: false });
    // 출하 상자
    sb.add(boxG(1.5, 0.8, 1.0, 0.8), 0x9a6a3a, M(-25, 0.4, -10.25), 'wood');
    sb.add(boxG(1.6, 0.14, 1.1, 0.8), 0x7a4a2a, M(-25, 0.87, -10.35, -0.08, 0, 0), 'wood');
    sb.add(boxG(0.3, 0.06, 0.06), 0xd8c050, M(-25, 0.7, -9.72));
    addBox(-25, -10.25, 1.6, 1.1);
    spots.push({ id: 'bin', x: -25, z: -9.4, r: 1.2, label: '출하' });
    // 허수아비
    sb.add(boxG(0.12, 1.8, 0.12), 0x7a5a3a, M(-19, 0.9, 10), 'wood');
    sb.add(boxG(1.4, 0.1, 0.1), 0x7a5a3a, M(-19, 1.4, 10), 'wood');
    sb.add(boxG(0.6, 0.7, 0.3), 0x6a8acf, M(-19, 1.3, 10));
    sb.add(sphG(0.25, 6, 5), 0xe8d8a0, M(-19, 1.9, 10));
    sb.add(cylG(0.45, 0.45, 0.04, 8), 0xe2c05e, M(-19, 2.08, 10));
    sb.add(cylG(0.2, 0.24, 0.2, 8), 0xe2c05e, M(-19, 2.18, 10));
    circles.push({ x: -19, z: 10, r: 0.3 });
    // 농장 울타리 (동쪽 문, 남쪽 문)
    fence(sb, -10, -22, -10, -9.2); fence(sb, -10, -4.8, -10, 27);
    fence(sb, -10, 27, -27.8, 27); fence(sb, -32.2, 27, -51, 27);
    sign(sb, -8.6, -10, Math.PI / 2);
    spots.push({ id: 'sign_farm', x: -8.6, z: -10, r: 1.2, label: '읽기', target: true, text: () => [`${S.farm}`] });
    circles.push({ x: -8.6, z: -10, r: 0.25 });
    // 부두
    for (let z = 31.6; z < 38.5; z += 0.7) sb.add(boxG(2.2, 0.12, 0.62, 0.8), 0xa07a4a, M(-30, 0.12, z + 0.3), 'wood');
    for (const z of [32, 35, 38]) for (const x of [-31.05, -28.95]) sb.add(cylG(0.1, 0.1, 1.6, 6), 0x6a4a2a, M(x, -0.4, z), 'bark');

    // 마을 길 표지판
    sign(sb, 8, -2.6, 0);
    spots.push({ id: 'sign_village', x: 8, z: -2.6, r: 1.2, label: '읽기', target: true, text: () => ['→ 바람골 마을\n← 농장　↑ 북쪽 숲　↓ 남쪽 강'] });
    circles.push({ x: 8, z: -2.6, r: 0.25 });
    sign(sb, 2, -22, 0);
    spots.push({ id: 'sign_forest', x: 2, z: -22, r: 1.2, label: '읽기', target: true, text: () => ['북쪽 숲\n밤이 되면 슬라임이 나타나니 조심하세요.\n↖ 숲속 연못　↗ 채석장'] });
    circles.push({ x: 2, z: -22, r: 0.25 });
    sign(sb, 27.8, -50.6, Math.PI / 2);
    spots.push({ id: 'sign_quarry', x: 27.8, z: -50.6, r: 1.2, label: '읽기', target: true, text: () => ['채석장\n큰 바위가 길을 막고 있다. 구리 곡괭이 이상이 있어야 부술 수 있을 것 같다.'] });
    circles.push({ x: 27.8, z: -50.6, r: 0.25 });

    // 잡화점
    const shop = new Builder();
    house(shop, { w: 8, d: 6, h: 3.2, wall: 0xf0e6d0, wallMat: 'stone', trim: 0x4a7a4a, roof: 0x4f8f5a, roofH: 2, windows: [-2.7, 2.7] });
    for (let i = 0; i < 8; i++) shop.add(boxG(1, 0.08, 1.6), i % 2 ? 0xf4f0e0 : 0x4f9a5a, M(-3.5 + i, 3.0, 3.85, -0.35, 0, 0));
    shop.add(boxG(3.2, 1.0, 0.8, 0.8), 0xa07a4a, M(0, 0.5, 4.4), 'wood');
    shop.add(boxG(3.4, 0.1, 0.95, 0.8), 0x7a5a3a, M(0, 1.04, 4.4), 'wood');
    for (const [x, col] of [[-1.1, 0xe8322f], [0, 0xf4efe4], [1.1, 0xf08a24]]) {
      shop.add(boxG(0.7, 0.3, 0.5, 0.8), 0x8a6a42, M(x, 1.25, 4.4), 'wood');
      for (let k = 0; k < 4; k++) shop.add(sphG(0.1, 5, 4), col, M(x - 0.18 + (k % 2) * 0.36, 1.45, 4.3 + Math.floor(k / 2) * 0.2));
    }
    shop.add(boxG(2.6, 0.7, 0.1), 0x6a4a2a, M(0, 3.6, 3.35), 'wood');
    place(shop.build(), 22, -13);
    addBox(22, -13, 8.4, 6.4); addBox(22, -8.6, 3.4, 0.9);
    spots.push({ id: 'shop', x: 22, z: -7.6, r: 1.4, label: '말하기' });
    // 대장간
    const sm = new Builder();
    house(sm, { w: 8, d: 6, h: 3.4, wall: 0x9a948a, wallMat: 'stone', trim: 0x4a3a2a, roof: 0x4a4a52, roofH: 1.8, windows: [2.8], doorX: -2.4, chimney: -2.5 });
    sm.add(boxG(8.6, 0.15, 2.4, 0.6), 0x5a4a3a, M(0, 3.2, 4.1, 0.15, 0, 0), 'wood');
    for (const x of [-3.9, 3.9]) sm.add(boxG(0.2, 3.1, 0.2), 0x5a4a3a, M(x, 1.55, 5.2), 'wood');
    sm.add(boxG(0.9, 0.6, 0.5), 0x3a3a40, M(0, 0.9, 4.6));
    sm.add(boxG(0.5, 0.6, 0.4), 0x2a2a30, M(0, 0.3, 4.6));
    sm.add(coneG(0.25, 0.4, 4), 0x3a3a40, M(-0.6, 1.0, 4.6, 0, 0, Math.PI / 2));
    sm.add(boxG(1.4, 1.1, 1.0, 0.6), 0x6a5a4a, M(2.6, 0.55, 3.7), 'stone');
    sm.add(boxG(1.0, 0.25, 0.7), 0xff8a2a, M(2.6, 1.15, 3.7), 'glow');
    place(sm.build(), 43, -13);
    addBox(43, -13, 8.4, 6.4); addBox(43, -8.4, 1.0, 0.6); addBox(45.6, -9.3, 1.5, 1.1);
    circles.push({ x: 39.1, z: -7.8, r: 0.2 }, { x: 46.9, z: -7.8, r: 0.2 });
    spots.push({ id: 'smith', x: 43, z: -7.6, r: 1.3, label: '말하기' });
    // 주민 집
    const h1 = new Builder();
    house(h1, { w: 6, d: 5, h: 2.8, wall: 0xe8d0b0, trim: 0x6a4a3a, roof: 0x5a6a9a, roofH: 1.9, windows: [-1.8, 1.8], chimney: -1.5 });
    place(h1.build(), 20, 15, Math.PI); addBox(20, 15, 6.4, 5.4);
    const h2 = new Builder();
    house(h2, { w: 6, d: 5, h: 2.8, wall: 0xd8e0c8, trim: 0x4a6a6a, roof: 0x3f8a8a, roofH: 1.9, windows: [-1.8, 1.8], chimney: 1.6 });
    place(h2.build(), 44, 15, Math.PI); addBox(44, 15, 6.4, 5.4);
    spots.push({ id: 'door_dodam', x: 20, z: 11.6, r: 1.1, label: '두드리기' });
    spots.push({ id: 'door_hanui', x: 44, z: 11.6, r: 1.1, label: '두드리기' });
    // 게시판
    sb.add(boxG(0.16, 2.0, 0.16), 0x6a4a2a, M(15.9, 1.0, -3.2), 'wood');
    sb.add(boxG(0.16, 2.0, 0.16), 0x6a4a2a, M(18.1, 1.0, -3.2), 'wood');
    sb.add(boxG(2.4, 1.3, 0.12, 0.8), 0x9a6a3a, M(17, 1.45, -3.2), 'wood');
    sb.add(roofG(2.8, 0.8, 0.35, 0.8), 0x7a4a3a, M(17, 2.15, -3.2), 'roof');
    for (const [x, y] of [[16.4, 1.6], [17.3, 1.35], [17.6, 1.75]]) sb.add(boxG(0.5, 0.42, 0.02), 0xf4ecd8, M(x, y, -3.12, 0, 0, (x - 17) * 0.3));
    addBox(17, -3.2, 2.5, 0.3);
    spots.push({ id: 'board', x: 17, z: -2.4, r: 1.3, label: '읽기', target: true });
    // 광장: 벤치와 가로등
    bench(sb, 28, 5.2, Math.PI); bench(sb, 36, 5.2, Math.PI);
    addBox(28, 5.2, 1.9, 0.6); addBox(36, 5.2, 1.9, 0.6);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39; const x = 32 + Math.cos(a) * 9.6, z = Math.sin(a) * 9.6; if (pathDist(x, z) > 1.3) lamp(sb, x, z); }
    for (const [x, z] of [[-20, -8.8], [-4, -1.6], [6, -2.4], [14, 1.8]]) lamp(sb, x, z);
    // 꽃밭
    for (const [cx, cz] of [[25.5, 10.5], [37.3, 10.5], [13, -6]]) {
      sb.add(boxG(2.2, 0.18, 2.2, 0.8), 0x7a5a3a, M(cx + 0.6, 0.09, cz + 0.6), 'wood');
      sb.add(boxG(2.0, 0.06, 2.0), 0x5a3a24, M(cx + 0.6, 0.19, cz + 0.6));
      for (let i = 0; i < 9; i++) {
        const x = cx + (i % 3) * 0.6, z = cz + Math.floor(i / 3) * 0.6;
        sb.add(icoG(0.17, 0), 0x4f9a35, M(x, 0.3, z, i, i, 0));
        sb.add(icoG(0.08, 0), [0xf04a6a, 0xf8d04a, 0xffffff, 0xb07af0][i % 4], M(x + 0.05, 0.46, z - 0.03), 'vc', 0.02);
      }
    }
    // 종탑 제단
    sb.add(boxG(1.6, 0.9, 1.0, 0.8), 0x9a948a, M(32, 0.45, 2.8), 'stone');
    sb.add(cylG(0.55, 0.45, 0.25, 8), 0x7a7268, M(32, 1.02, 2.8), 'stone');
    addBox(32, 2.8, 1.7, 1.1);
    spots.push({ id: 'altar', x: 32, z: 3.8, r: 1.3, label: '바치기', target: true });
    buildTower();
    addBox(32, -1, 3.8, 3.8);
    const sm2 = sb.build(); scene.add(sm2); sm2.matrixAutoUpdate = false;
  }

  function buildTower() {
    const P = [];
    const stage = (n, fn) => { const b = new Builder(); fn(b); const m = b.build(); place(m, 32, -1); P.push({ n, m }); };
    const stoneC = 0xb0a898;
    stage(-1, (b) => { // 언제나: 아랫부분
      b.add(boxG(3.6, 4.2, 3.6, 0.5), stoneC, M(0, 2.1, 0), 'stone');
      b.add(boxG(4.0, 0.5, 4.0, 0.5), 0x8a8478, M(0, 0.25, 0), 'stone');
      b.add(boxG(1.0, 1.8, 0.1), 0x4a3a2a, M(0, 1.15, 1.82), 'wood');
    });
    stage(0, (b) => { // 무너진 윗부분
      for (const [x, z, h] of [[-1.4, -1.4, 1.6], [1.4, -1.4, 0.9], [-1.4, 1.4, 0.6], [0.2, -1.5, 1.1], [1.5, 0.4, 0.4]]) b.add(boxG(0.8, h, 0.8, 0.5), stoneC, M(x, 4.2 + h / 2, z), 'stone');
      for (let i = 0; i < 6; i++) b.add(dodG(0.35), 0x9a948a, M(-2.6 + i * 0.4, 0.2, 2.0 + (i % 2) * 0.5, i, i, 0), 'stone');
    });
    stage(1, (b) => { // 비계
      for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) b.add(boxG(0.14, 8.5, 0.14), 0xa07a4a, M(x, 4.25, z), 'wood');
      for (const y of [3, 6]) for (const [x, z, ry] of [[0, -2.1, 0], [0, 2.1, 0], [-2.1, 0, Math.PI / 2], [2.1, 0, Math.PI / 2]]) b.add(boxG(4.3, 0.12, 0.12), 0xa07a4a, M(x, y, z, 0, ry, 0), 'wood');
    });
    stage(2, (b) => { b.add(boxG(3.5, 2.8, 3.5, 0.5), stoneC, M(0, 5.6, 0), 'stone'); b.add(boxG(3.9, 0.3, 3.9, 0.5), 0x8a8478, M(0, 7.1, 0), 'stone'); });
    stage(3, (b) => { for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.add(boxG(0.45, 2.2, 0.45, 0.5), stoneC, M(x, 8.35, z), 'stone'); });
    stage(4, (b) => { b.add(coneG(3.2, 2.6, 4), 0x3f6aa8, M(0, 10.75, 0, 0, Math.PI / 4, 0), 'roof'); b.add(boxG(3.9, 0.3, 3.9, 0.5), 0x8a8478, M(0, 9.5, 0), 'stone'); });
    stage(5, (b) => {
      b.add(cylG(0.25, 0.85, 1.2, 10), 0xd8a848, M(0, 8.4, 0));
      b.add(sphG(0.3, 8, 5), 0xd8a848, M(0, 9.0, 0));
      b.add(sphG(0.14, 6, 4), 0x8a6a2a, M(0, 7.75, 0));
    });
    stage(6, (b) => {
      b.add(cylG(0.03, 0.03, 1.4, 4), 0x3a3a3a, M(0, 12.6, 0));
      b.add(boxG(0.9, 0.5, 0.04), 0xe8402a, M(0.47, 13.0, 0));
      for (const [x, z, ry] of [[0, 1.81, 0], [0, -1.81, 0], [1.81, 0, Math.PI / 2], [-1.81, 0, Math.PI / 2]]) b.add(boxG(0.8, 1.2, 0.06), 0xffffff, M(x, 5.6, z, 0, ry, 0), 'window');
      for (let i = 0; i < 4; i++) b.add(boxG(0.5, 1.6, 0.04), [0xe8402a, 0x3f6aa8, 0xf2c94c, 0x4f9a5a][i], M(-1.3 + i * 0.86, 6.6, 1.83));
    });
    towerParts = P;
  }
  function setTowerStage(n) {
    for (const p of towerParts) {
      if (p.n === -1) p.m.visible = true;
      else if (p.n === 0) p.m.visible = n === 0;
      else if (p.n === 1) p.m.visible = n >= 1 && n < 6;
      else p.m.visible = n >= p.n;
    }
  }

  // ---------- 밭 흙 ----------
  function rebuildSoil(tiles) {
    if (soilMesh) { scene.remove(soilMesh); soilMesh.geometry.dispose(); }
    const P = [], N = [], U = [], C = [];
    const dry = new THREE.Color(0xa8784a), wet = new THREE.Color(0x5e3e26);
    const r = mulberry32(11);
    for (const key in tiles) {
      const t = tiles[key]; if (!t.till) continue;
      const [i, j] = key.split(',').map(Number);
      const y = height(i + 0.5, j + 0.5) + 0.035;
      const c = (t.wet ? wet : dry).clone().multiplyScalar(0.94 + r() * 0.1);
      const q = [[i + 0.04, j + 0.04, 0, 0], [i + 0.96, j + 0.04, 1, 0], [i + 0.96, j + 0.96, 1, 1], [i + 0.04, j + 0.96, 0, 1]];
      for (const k of [0, 2, 1, 0, 3, 2]) { P.push(q[k][0], y, q[k][1]); N.push(0, 1, 0); U.push(q[k][2], q[k][3]); C.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    soilMesh = new THREE.Mesh(g, MAT.soil); soilMesh.matrixAutoUpdate = false;
    scene.add(soilMesh);
  }

  // 미니맵 그림
  let mapCanvas = null;
  function renderMapImage() {
    const S2 = 220; // 픽셀
    const c = document.createElement('canvas'); c.width = c.height = S2;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S2, S2);
    const col = new THREE.Color();
    for (let py = 0; py < S2; py++) for (let px = 0; px < S2; px++) {
      const x = -60 + px / S2 * 120, z = -62 + py / S2 * 112;
      const h = height(x, z);
      if (h < WATER_Y) col.setHex(0x3f7fb8).multiplyScalar(0.9 + (h + 1.6) * 0.1);
      else groundColor(x, z, h, season, col);
      if (h > 1.75) col.multiplyScalar(0.75);
      const k = (py * S2 + px) * 4;
      img.data[k] = col.r * 255; img.data[k + 1] = col.g * 255; img.data[k + 2] = col.b * 255; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const toPx = (x, z) => [(x + 60) / 120 * S2, (z + 62) / 112 * S2];
    ctx.fillStyle = 'rgba(60,40,30,.85)';
    for (const b of boxes) { if ((b.x1 - b.x0) < 1.5 && (b.z1 - b.z0) < 1.5) continue; if ((b.x1 - b.x0) < 0.6 || (b.z1 - b.z0) < 0.6) continue; const [a1, b1] = toPx(b.x0, b.z0), [a2, b2] = toPx(b.x1, b.z1); ctx.fillRect(a1, b1, a2 - a1, b2 - b1); }
    mapCanvas = c;
    mapCanvas.toPx = toPx;
    return c;
  }

  function setSeason(s) {
    season = s;
    colorTerrain();
    buildTufts();
    for (const o of objects) if (o.type === 'tree' || o.type === 'weed') refreshObjMesh(o);
    // 장식 나무도 계절 옷을 갈아입힘 (한 메시로 합침)
    if (decoMesh) { scene.remove(decoMesh); decoMesh.traverse((o) => o.geometry && o.geometry.dispose()); }
    decoMesh = mergeInstances(decoTrees.map((d) => ({ geoms: treeGeoms(d.type, s, d.v), m: M(d.x, d.y, d.z, 0, d.ry, 0, d.s) })));
    decoMesh.matrixAutoUpdate = false; scene.add(decoMesh);
    renderMapImage();
  }

  function build(sc) {
    scene = sc;
    buildSky();
    buildTerrain();
    buildTown();
    scatter();
    buildWeather();
    buildParticles();
    setSeason(0);
    setTowerStage(0);
  }

  let waterT = 0;
  function update(dt, time, weather, camPos) {
    waterT += dt;
    MAT.water.map.offset.set(waterT * 0.02, waterT * 0.013);
    updateSky(time, weather, camPos);
    updateWeather(dt, weather, camPos);
    updateParticles(dt);
  }

  return {
    build, update, height, groundY, isWater, waterKind, walkable, tillable, region, REGION_NAME, riverZ, pathDist,
    objects, boxes, circles, spots, burst, setSeason, rebuildSoil, setTowerStage, setGone, refreshObjMesh,
    addObject, forageModel, skyAt, FARM, TILL, VILLAGE, QUARRY, POND, PLAZA, BOUNDS,
    get scene() { return scene; }, get season() { return season; }, get map() { return mapCanvas; },
  };
})();
