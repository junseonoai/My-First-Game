/* 바람골 농장 — 그래픽: N64풍 저해상도 렌더러, 텍스처, 로우폴리 모델 */
'use strict';

// ---------- 공용 수학 ----------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let gfxRand = mulberry32(7);

// 값 노이즈
const NOISE_PERM = (() => { const r = mulberry32(1234); const p = []; for (let i = 0; i < 512; i++) p.push(r()); return p; })();
function hash2(ix, iz) { return NOISE_PERM[((ix * 73856093) ^ (iz * 19349663)) & 511]; }
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz) * 2 - 1;
}

function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

// ---------- 지오메트리 ----------
function boxG(w, h, d, uvs = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const f = Math.floor(i / 4);
    uv.setXY(i, uv.getX(i) * dims[f][0] * uvs, uv.getY(i) * dims[f][1] * uvs);
  }
  return g;
}
const cylG = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const coneG = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const sphG = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const icoG = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const dodG = (r) => new THREE.DodecahedronGeometry(r, 0);
const octG = (r) => new THREE.OctahedronGeometry(r, 0);

function roofG(w, d, h, uvs = 1) {
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  const sl = Math.hypot(d / 2, h) * uvs;
  const P = [], U = [];
  const quad = (a, b, c, e, ua, ub, uc, ue) => { P.push(...a, ...b, ...c, ...a, ...c, ...e); U.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ue); };
  const W = w * uvs;
  quad([x0, 0, z1], [x1, 0, z1], [x1, h, 0], [x0, h, 0], [0, 0], [W, 0], [W, sl], [0, sl]);
  quad([x1, 0, z0], [x0, 0, z0], [x0, h, 0], [x1, h, 0], [0, 0], [W, 0], [W, sl], [0, sl]);
  P.push(x1, 0, z1, x1, 0, z0, x1, h, 0); U.push(0, 0, d * uvs, 0, d * uvs / 2, h * uvs);
  P.push(x0, 0, z0, x0, 0, z1, x0, h, 0); U.push(0, 0, d * uvs, 0, d * uvs / 2, h * uvs);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  return g;
}

// ---------- 텍스처 (회색조, 버텍스 컬러로 물들임) ----------
function makeTex(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const r = mulberry32(size * 31 + (opts.seed || 0));
  draw(ctx, size, r);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function speckle(ctx, s, r, base, n, lo, hi, sz = 1) {
  ctx.fillStyle = `rgb(${base},${base},${base})`; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(lo + r() * (hi - lo));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), sz, sz);
  }
}
// 투명한 부분의 색을 살려 두는 텍스처 (밉맵이 검게 번지지 않도록)
function alphaTex(size, draw, bleed = 230) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size, mulberry32(size * 17));
  const src = ctx.getImageData(0, 0, size, size).data;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, d = ((size - 1 - y) * size + x) * 4;
    const a = src[s + 3];
    data[d] = a ? src[s] : bleed; data[d + 1] = a ? src[s + 1] : bleed; data[d + 2] = a ? src[s + 2] : bleed; data[d + 3] = a;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}
const TEX = {};
function buildTextures() {
  TEX.grass = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 236, 220, 190, 255);
    for (let i = 0; i < 40; i++) { const x = r() * s, y = r() * s; c.fillStyle = 'rgba(150,150,150,.55)'; c.fillRect(x, y, 1, 2 + r() * 2); }
  });
  TEX.planks = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 225, 120, 195, 245);
    c.fillStyle = 'rgb(120,120,120)';
    for (let y = 0; y < s; y += 8) { c.fillRect(0, y, s, 1); const off = (y / 8) % 2 ? 11 : 25; c.fillRect(off, y, 1, 8); }
    c.fillStyle = 'rgba(160,160,160,.5)';
    for (let i = 0; i < 18; i++) c.fillRect(r() * s, Math.floor(r() * 4) * 8 + 3, 4 + r() * 6, 1);
  });
  TEX.stone = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 210, 260, 170, 245);
    c.fillStyle = 'rgb(110,110,110)';
    for (let y = 0; y < s; y += 8) { c.fillRect(0, y, s, 1); for (let x = ((y / 8) % 2) * 6; x < s; x += 12) c.fillRect(x, y, 1, 8); }
  });
  TEX.roof = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 225, 140, 190, 250);
    for (let y = 0; y < s; y += 6) {
      c.fillStyle = 'rgb(130,130,130)'; c.fillRect(0, y + 5, s, 1);
      for (let x = ((y / 6) % 2) * 4; x < s; x += 8) { c.fillStyle = 'rgb(160,160,160)'; c.fillRect(x, y, 1, 6); }
    }
  });
  TEX.soil = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 215, 260, 150, 255);
    c.fillStyle = 'rgba(90,90,90,.7)';
    for (let x = 3; x < s; x += 8) c.fillRect(x, 0, 2, s);
  });
  TEX.leaf = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 225, 120, 150, 255, 2);
    for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(r() * s, r() * s, 2, 1); }
  });
  TEX.bark = makeTex(32, (c, s, r) => {
    speckle(c, s, r, 215, 100, 160, 240);
    c.fillStyle = 'rgba(100,100,100,.8)';
    for (let i = 0; i < 9; i++) { const x = r() * s; c.fillRect(x, 0, 1, s); }
  });
  TEX.water = makeTex(64, (c, s, r) => {
    c.fillStyle = 'rgb(200,200,200)'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const x = r() * s, y = r() * s, w = 6 + r() * 12;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 2, x + w, y); c.stroke();
    }
  });
  TEX.tuft = alphaTex(64, (c, s, r) => {
    c.clearRect(0, 0, s, s);
    // 왼쪽 절반: 풀잎
    for (let i = 0; i < 9; i++) {
      const x = 3 + r() * 26, h = 14 + r() * 16, lean = (r() - 0.5) * 8;
      c.strokeStyle = `rgb(${200 + r() * 55 | 0},${200 + r() * 55 | 0},${200 + r() * 55 | 0})`;
      c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, s); c.quadraticCurveTo(x + lean * 0.4, s - h * 0.6, x + lean, s - h); c.stroke();
    }
    // 오른쪽 절반: 꽃
    c.strokeStyle = 'rgb(120,170,90)'; c.lineWidth = 2;
    for (const [x, h] of [[40, 22], [50, 28], [58, 18]]) {
      c.beginPath(); c.moveTo(x, s); c.lineTo(x, s - h); c.stroke();
      c.fillStyle = '#fff'; for (let a = 0; a < 5; a++) { c.beginPath(); c.arc(x + Math.cos(a * 1.26) * 3, s - h + Math.sin(a * 1.26) * 3, 2.4, 0, 7); c.fill(); }
      c.fillStyle = 'rgb(255,220,120)'; c.beginPath(); c.arc(x, s - h, 1.6, 0, 7); c.fill();
    }
  });
  TEX.blob = makeTex(32, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.6, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
  TEX.cloud = alphaTex(64, (c, s, r) => {
    c.clearRect(0, 0, s, s);
    for (let i = 0; i < 9; i++) {
      const x = 12 + r() * 40, y = 26 + r() * 14, rad = 8 + r() * 10;
      const g = c.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
    }
  }, 255);
}

// ---------- 재질 ----------
const MAT = {};
function buildMaterials() {
  const L = (o) => new THREE.MeshLambertMaterial(o);
  MAT.vc = L({ vertexColors: true });
  MAT.wood = L({ vertexColors: true, map: TEX.planks });
  MAT.stone = L({ vertexColors: true, map: TEX.stone });
  MAT.roof = L({ vertexColors: true, map: TEX.roof });
  MAT.leaf = L({ vertexColors: true, map: TEX.leaf });
  MAT.bark = L({ vertexColors: true, map: TEX.bark });
  MAT.terrain = L({ vertexColors: true, map: TEX.grass });
  MAT.soil = L({ vertexColors: true, map: TEX.soil });
  MAT.window = L({ color: 0x5b6f86, emissive: 0x000000 });
  MAT.lamp = L({ color: 0xfff0c0, emissive: 0x000000 });
  MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  MAT.tuft = L({ vertexColors: true, map: TEX.tuft, alphaTest: 0.5 });
  MAT.water = L({ color: 0x3f7fb8, map: TEX.water, transparent: true, opacity: 0.78, depthWrite: false });
  MAT.blob = new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, opacity: 0.38, depthWrite: false });
  MAT.slime = L({ vertexColors: true, transparent: true, opacity: 0.88 });
}

// ---------- 병합 빌더 (재질별로 한 메시) ----------
class Builder {
  constructor() { this.b = {}; }
  add(geom, color, m, mat = 'vc', jitter = 0.08) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (m) g.applyMatrix4(m);
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const bk = this.b[mat] || (this.b[mat] = { p: [], n: [], u: [], c: [] });
    const col = new THREE.Color(color);
    let j = 1;
    for (let i = 0; i < pos.count; i++) {
      if (i % 3 === 0) j = 1 + (gfxRand() - 0.5) * jitter;
      bk.p.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      bk.n.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (uv) bk.u.push(uv.getX(i), uv.getY(i)); else bk.u.push(0, 0);
      bk.c.push(Math.min(1, col.r * j), Math.min(1, col.g * j), Math.min(1, col.b * j));
    }
    return this;
  }
  geoms() {
    const out = {};
    for (const [k, v] of Object.entries(this.b)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(v.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(v.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(v.c, 3));
      g.computeBoundingSphere();
      out[k] = g;
    }
    return out;
  }
  build() { return meshFromGeoms(this.geoms()); }
}
function meshFromGeoms(gs) {
  const keys = Object.keys(gs);
  if (keys.length === 1) return new THREE.Mesh(gs[keys[0]], MAT[keys[0]]);
  const grp = new THREE.Group();
  for (const k of keys) grp.add(new THREE.Mesh(gs[k], MAT[k]));
  return grp;
}
// 같은 모델을 여러 번 쓰기 위한 캐시
const GEO_CACHE = {};
function cachedGeoms(key, fn) {
  if (!GEO_CACHE[key]) { const b = new Builder(); fn(b); GEO_CACHE[key] = b.geoms(); }
  return GEO_CACHE[key];
}
function cachedModel(key, fn) { return meshFromGeoms(cachedGeoms(key, fn)); }
// 여러 개의 같은 모델을 한 메시로 합치기 (그리기 호출 줄이기)
function mergeInstances(list) {
  const buckets = {};
  const v = new THREE.Vector3();
  for (const { geoms, m } of list) {
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (const [k, g] of Object.entries(geoms)) {
      const bk = buckets[k] || (buckets[k] = { p: [], n: [], u: [], c: [] });
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m); bk.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); bk.n.push(v.x, v.y, v.z);
        bk.u.push(U.getX(i), U.getY(i)); bk.c.push(C.getX(i), C.getY(i), C.getZ(i));
      }
    }
  }
  const out = {};
  for (const [k, b] of Object.entries(buckets)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    g.computeBoundingSphere();
    out[k] = g;
  }
  return meshFromGeoms(out);
}

// ---------- 렌더러 + N64 후처리 ----------
const GFX = {
  renderer: null, rt: null, lowW: 320, lowH: 240,
  settings: { hires: false, dither: true },
  init(canvas) {
    buildTextures();
    buildMaterials();
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.autoClear = true;
    this.renderer = r;
    this.rt = new THREE.WebGLRenderTarget(320, 240, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat });
    this.postMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: this.rt.texture }, dither: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float dither; varying vec2 vUv;
        float b2(vec2 p){ return mod(2.0*p.x + 3.0*p.y, 4.0); }
        float bayer(vec2 p){ vec2 q = mod(p, 4.0); return 4.0*b2(mod(q,2.0)) + b2(floor(q/2.0)); }
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float t = (bayer(floor(gl_FragCoord.xy)) + 0.5) / 16.0 - 0.5;
          vec3 q = floor(clamp(c + t * dither / 31.0, 0.0, 1.0) * 31.0 + 0.5) / 31.0;
          gl_FragColor = vec4(mix(c, q, dither), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.postScene = new THREE.Scene();
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat));
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.resize();
  },
  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const target = this.settings.hires ? 640 * 400 : 384 * 236;
    const k = Math.min(1, Math.sqrt(target / (w * h)));
    this.lowW = Math.max(160, Math.round(w * k));
    this.lowH = Math.max(120, Math.round(h * k));
    this.renderer.setSize(this.lowW, this.lowH, false);
    this.rt.setSize(this.lowW, this.lowH);
    this.aspect = w / h;
  },
  render(scene, cam) {
    const r = this.renderer;
    this.postMat.uniforms.dither.value = this.settings.dither ? 1 : 0;
    r.setRenderTarget(this.rt);
    r.render(scene, cam);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
  },
};

// ---------- 캐릭터 ----------
// look: { skin, shirt, pants, hair, hat:'straw'|null, apron, beard, ponytail, scarf, height, wide }
function makeCharacter(look) {
  const L = Object.assign({ skin: 0xf0c49a, shirt: 0xe9e2cf, pants: 0x3b5aa6, hair: 0x4a2c1a, boots: 0x4a2f20, height: 1, wide: 1 }, look);
  const root = new THREE.Group();
  const pivot = new THREE.Group(); pivot.position.y = 0.8; root.add(pivot);
  const body = new THREE.Group(); body.position.y = -0.8; pivot.add(body);
  const W = L.wide;

  const torso = new Builder();
  torso.add(boxG(0.56 * W, 0.34, 0.34), L.pants, M(0, 0.79, 0));               // 허리
  torso.add(boxG(0.54 * W, 0.34, 0.32), L.shirt, M(0, 1.08, 0));               // 가슴
  if (L.overalls) {
    torso.add(boxG(0.4 * W, 0.26, 0.05), L.pants, M(0, 1.02, 0.17));
    torso.add(boxG(0.08, 0.2, 0.05), L.pants, M(-0.17 * W, 1.18, 0.17));
    torso.add(boxG(0.08, 0.2, 0.05), L.pants, M(0.17 * W, 1.18, 0.17));
    torso.add(boxG(0.05, 0.05, 0.03), 0xf2d24a, M(-0.17 * W, 1.12, 0.2));
    torso.add(boxG(0.05, 0.05, 0.03), 0xf2d24a, M(0.17 * W, 1.12, 0.2));
  }
  if (L.apron) torso.add(boxG(0.46 * W, 0.62, 0.04), L.apron, M(0, 0.9, 0.18));
  if (L.scarf) torso.add(boxG(0.5, 0.1, 0.36), L.scarf, M(0, 1.26, 0)).add(boxG(0.12, 0.2, 0.05), L.scarf, M(0.12, 1.15, 0.19, 0, 0, 0.3));
  body.add(torso.build());

  const head = new THREE.Group(); head.position.y = 1.27; body.add(head);
  const hb = new Builder();
  hb.add(boxG(0.44, 0.42, 0.42), L.skin, M(0, 0.22, 0));
  hb.add(boxG(0.46, 0.14, 0.44), L.hair, M(0, 0.4, -0.01));
  hb.add(boxG(0.46, 0.3, 0.1), L.hair, M(0, 0.28, -0.18));
  hb.add(boxG(0.06, 0.08, 0.02), 0x1a1a22, M(-0.1, 0.24, 0.21), 'vc', 0);
  hb.add(boxG(0.06, 0.08, 0.02), 0x1a1a22, M(0.1, 0.24, 0.21), 'vc', 0);
  hb.add(boxG(0.07, 0.07, 0.06), new THREE.Color(L.skin).multiplyScalar(0.9).getHex(), M(0, 0.15, 0.22));
  if (L.beard) hb.add(boxG(0.42, 0.16, 0.12), L.hair === 0x2a2220 ? 0x3a2a22 : 0xe8e4dc, M(0, 0.04, 0.17));
  if (L.ponytail) hb.add(boxG(0.14, 0.32, 0.12), L.hair, M(0, 0.2, -0.27, 0.3));
  if (L.hat === 'straw') {
    hb.add(cylG(0.52, 0.52, 0.04, 10), 0xe7c96a, M(0, 0.42, 0));
    hb.add(cylG(0.25, 0.28, 0.2, 10), 0xe2c05e, M(0, 0.54, 0));
    hb.add(cylG(0.285, 0.285, 0.06, 10), 0xc8402e, M(0, 0.47, 0));
  }
  head.add(hb.build());

  function limb(w, h, d, col, endCol, endH) {
    const g = new THREE.Group();
    const b = new Builder();
    b.add(boxG(w, h, d), col, M(0, -h / 2, 0));
    if (endCol) b.add(boxG(w * 1.05, endH, d * 1.1), endCol, M(0, -h + endH / 2 - 0.02, endCol === L.boots ? 0.02 : 0));
    g.add(b.build());
    return g;
  }
  const armL = limb(0.15, 0.5, 0.17, L.shirt, L.skin, 0.12); armL.position.set(0.36 * W, 1.22, 0); body.add(armL);
  const armR = limb(0.15, 0.5, 0.17, L.shirt, L.skin, 0.12); armR.position.set(-0.36 * W, 1.22, 0); body.add(armR);
  const legL = limb(0.2, 0.62, 0.22, L.pants, L.boots, 0.16); legL.position.set(-0.14 * W, 0.64, 0); body.add(legL);
  const legR = limb(0.2, 0.62, 0.22, L.pants, L.boots, 0.16); legR.position.set(0.14 * W, 0.64, 0); body.add(legR);
  const hand = new THREE.Group(); hand.position.set(0, -0.5, 0); armR.add(hand);
  const back = new THREE.Group(); back.position.set(0, 1.0, -0.2); body.add(back);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.blob);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; shadow.scale.setScalar(0.95 * W);
  root.add(shadow);
  root.scale.setScalar(L.height);
  return { root, pivot, body, head, armL, armR, legL, legR, hand, back, shadow };
}

function poseCharacter(ch, st, t) {
  // st: { mode, walk (0..1 speed), phase, act (0..1) }
  const s = Math.sin(st.phase), c = Math.cos(st.phase);
  const w = st.walk;
  ch.pivot.rotation.set(0, 0, 0);
  ch.body.position.y = -0.8 + Math.abs(c) * 0.06 * w + Math.sin(t * 2.2) * 0.012 * (1 - w);
  ch.legL.rotation.x = s * 0.8 * w; ch.legR.rotation.x = -s * 0.8 * w;
  ch.armL.rotation.set(-s * 0.7 * w, 0, 0.06);
  ch.armR.rotation.set(s * 0.7 * w, 0, -0.06);
  ch.head.rotation.set(0, 0, 0);
  ch.body.rotation.set(0, 0, 0);
  const a = st.act;
  switch (st.mode) {
    case 'swing': { // 위에서 아래로 내려치기
      const k = a < 0.35 ? a / 0.35 : 1;
      const back = a < 0.35 ? smooth(0, 1, k) : 1 - smooth(0.35, 1, a) * 0.0;
      const th = a < 0.35 ? lerp(0.2, -2.7, back) : lerp(-2.7, -0.5, smooth(0.35, 0.6, a));
      ch.armR.rotation.x = th; ch.armL.rotation.x = th * 0.9;
      ch.armR.rotation.z = 0.25; ch.armL.rotation.z = -0.25;
      ch.body.rotation.x = a > 0.4 ? 0.18 * (1 - smooth(0.6, 1, a)) : 0;
      break;
    }
    case 'slash': { // 검 휘두르기
      const th = a < 0.25 ? lerp(0, -2.4, a / 0.25) : lerp(-2.4, -0.6, smooth(0.25, 0.55, a));
      ch.armR.rotation.x = th; ch.armR.rotation.z = a < 0.25 ? 0.5 : lerp(0.5, -0.6, smooth(0.25, 0.55, a));
      ch.body.rotation.y = a < 0.25 ? -0.3 : lerp(-0.3, 0.45, smooth(0.25, 0.55, a));
      break;
    }
    case 'pour': {
      ch.armR.rotation.x = -1.25; ch.armL.rotation.x = -1.1; ch.armL.rotation.z = -0.35;
      ch.body.rotation.x = 0.12;
      break;
    }
    case 'cast': {
      const th = a < 0.4 ? lerp(-0.5, -2.9, a / 0.4) : lerp(-2.9, -1.2, smooth(0.4, 0.7, a));
      ch.armR.rotation.x = th; ch.armL.rotation.x = th * 0.8;
      break;
    }
    case 'fish': {
      ch.armR.rotation.x = -1.2 + Math.sin(t * 1.5) * 0.04; ch.armL.rotation.x = -1.0; ch.armL.rotation.z = -0.3;
      break;
    }
    case 'reel': {
      ch.armR.rotation.x = -1.6 + Math.sin(t * 18) * 0.12; ch.armL.rotation.x = -1.3; ch.armL.rotation.z = -0.3;
      ch.body.rotation.x = -0.12;
      break;
    }
    case 'raise': {
      ch.armR.rotation.set(-2.95, 0, 0.25); ch.armL.rotation.set(-2.95, 0, -0.25);
      ch.legL.rotation.x = 0; ch.legR.rotation.x = 0;
      break;
    }
    case 'roll': {
      ch.pivot.rotation.x = a * Math.PI * 2;
      ch.legL.rotation.x = -1.4; ch.legR.rotation.x = -1.4; ch.armL.rotation.x = -1.2; ch.armR.rotation.x = -1.2;
      ch.body.position.y = -0.8 - Math.sin(a * Math.PI) * 0.25;
      break;
    }
    case 'pluck': {
      const k = Math.sin(Math.min(1, a) * Math.PI);
      ch.body.rotation.x = 0.55 * k; ch.armR.rotation.x = -1.1 * k; ch.armL.rotation.x = -0.9 * k;
      ch.legL.rotation.x = -0.35 * k; ch.legR.rotation.x = -0.35 * k;
      ch.body.position.y = -0.8 - 0.12 * k;
      break;
    }
    case 'hurt': {
      ch.body.rotation.x = -0.35; ch.armL.rotation.x = -0.8; ch.armR.rotation.x = -0.8;
      break;
    }
    case 'eat': {
      ch.armR.rotation.x = -2.0 + Math.sin(t * 14) * 0.2; ch.head.rotation.x = -0.1;
      break;
    }
    case 'sit': {
      ch.legL.rotation.x = -1.5; ch.legR.rotation.x = -1.5; ch.body.position.y = -1.18;
      ch.armL.rotation.x = -0.4; ch.armR.rotation.x = -0.4;
      break;
    }
    case 'wave': {
      ch.armR.rotation.set(-2.6, 0, -0.2 + Math.sin(t * 10) * 0.3);
      break;
    }
  }
}

// ---------- 도구 / 아이템 모델 ----------
function toolModel(id, lvl = 0) {
  return cachedModel(`tool_${id}_${lvl}`, (b) => {
    const metal = TOOL_COLORS[lvl];
    const wood = 0x8a5a32;
    if (id === 'hoe') {
      b.add(cylG(0.035, 0.035, 0.95, 5), wood, M(0, -0.45, 0));
      b.add(boxG(0.22, 0.05, 0.26), metal, M(0, -0.9, 0.11));
    } else if (id === 'axe') {
      b.add(cylG(0.035, 0.04, 0.8, 5), wood, M(0, -0.38, 0));
      b.add(boxG(0.06, 0.22, 0.28), metal, M(0, -0.72, 0.1));
      b.add(boxG(0.03, 0.26, 0.06), new THREE.Color(metal).multiplyScalar(1.15).getHex(), M(0, -0.72, 0.25));
    } else if (id === 'pick') {
      b.add(cylG(0.035, 0.04, 0.85, 5), wood, M(0, -0.4, 0));
      b.add(boxG(0.06, 0.07, 0.62), metal, M(0, -0.8, 0, 0.12, 0, 0));
      b.add(coneG(0.05, 0.14, 4), metal, M(0, -0.83, 0.36, Math.PI / 2, 0, 0));
      b.add(coneG(0.05, 0.14, 4), metal, M(0, -0.77, -0.36, -Math.PI / 2, 0, 0));
    } else if (id === 'can') {
      b.add(cylG(0.17, 0.2, 0.3, 8), metal, M(0, -0.12, 0.1));
      b.add(cylG(0.03, 0.05, 0.36, 5), metal, M(0, -0.08, 0.36, 1.0, 0, 0));
      b.add(boxG(0.04, 0.2, 0.18), new THREE.Color(metal).multiplyScalar(0.8).getHex(), M(0, 0.05, -0.05));
    } else if (id === 'sword') {
      b.add(boxG(0.07, 0.9, 0.025), lvl ? metal : 0xc9c9c9, M(0, -0.62, 0));
      b.add(coneG(0.05, 0.12, 4), lvl ? metal : 0xc9c9c9, M(0, -1.12, 0, Math.PI, 0, 0));
      b.add(boxG(0.3, 0.05, 0.08), 0x6a4a2a, M(0, -0.15, 0));
      b.add(cylG(0.035, 0.035, 0.2, 5), 0x3a2a1a, M(0, -0.04, 0));
    } else if (id === 'rod') {
      b.add(cylG(0.015, 0.03, 1.6, 5), lvl ? metal : 0xa86b3a, M(0, -0.75, 0));
      b.add(cylG(0.06, 0.06, 0.06, 8), 0x333333, M(0.04, -0.15, 0, 0, 0, Math.PI / 2));
    }
  });
}

function produceGeom(b, key, m = new THREE.Matrix4(), s = 1) {
  const c = CROPS[key];
  const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => m.clone().multiply(M(x * s, y * s, z * s, rx, ry, rz, sx * s, sy * s, sz * s));
  const leaf = 0x4f9a35;
  switch (key) {
    case 'turnip':
      b.add(sphG(0.2, 8, 6), c.c1, at(0, 0.18, 0, 0, 0, 0, 1, 0.9, 1));
      b.add(sphG(0.17, 8, 4), c.c2, at(0, 0.24, 0, 0, 0, 0, 1, 0.6, 1));
      b.add(coneG(0.03, 0.1, 4), c.c1, at(0, 0.0, 0, Math.PI, 0, 0));
      for (let i = 0; i < 3; i++) b.add(boxG(0.07, 0.25, 0.02), leaf, at(Math.cos(i * 2.1) * 0.05, 0.45, Math.sin(i * 2.1) * 0.05, Math.sin(i * 2.1) * 0.4, 0, Math.cos(i * 2.1) * 0.4));
      break;
    case 'potato':
      b.add(sphG(0.17, 7, 5), c.c1, at(0, 0.15, 0, 0, 0, 0.3, 1.3, 0.9, 1));
      b.add(sphG(0.03, 4, 3), c.c2, at(0.1, 0.22, 0.12));
      b.add(sphG(0.03, 4, 3), c.c2, at(-0.12, 0.12, 0.13));
      break;
    case 'strawberry':
      b.add(coneG(0.15, 0.28, 7), c.c1, at(0, 0.14, 0, Math.PI, 0, 0));
      b.add(cylG(0.13, 0.15, 0.04, 7), 0x3f8f2f, at(0, 0.29, 0));
      break;
    case 'cabbage':
      b.add(icoG(0.25, 1), c.c1, at(0, 0.24, 0));
      for (let i = 0; i < 5; i++) b.add(sphG(0.18, 6, 4), c.c2, at(Math.cos(i * 1.26) * 0.16, 0.16, Math.sin(i * 1.26) * 0.16, 0, i, 0, 1, 0.5, 1.2));
      break;
    case 'tomato':
      b.add(sphG(0.18, 8, 6), c.c1, at(0, 0.17, 0, 0, 0, 0, 1, 0.85, 1));
      b.add(cylG(0.08, 0.1, 0.03, 5), c.c2, at(0, 0.32, 0));
      break;
    case 'corn':
      b.add(cylG(0.08, 0.1, 0.42, 7), c.c1, at(0, 0.24, 0));
      b.add(coneG(0.11, 0.4, 5), c.c2, at(0.05, 0.2, 0, 0, 0, -0.25));
      b.add(coneG(0.11, 0.4, 5), c.c2, at(-0.05, 0.2, 0, 0, 0, 0.25));
      break;
    case 'melon':
      b.add(sphG(0.3, 10, 7), c.c1, at(0, 0.27, 0, 0, 0, 0, 1.15, 0.95, 1));
      for (let i = 0; i < 5; i++) b.add(boxG(0.04, 0.5, 0.62), c.c2, at(0, 0.27, 0, 0, i * 0.63, 0, 1.15, 1.1, 1.02));
      break;
    case 'pepper':
      b.add(coneG(0.07, 0.34, 6), c.c1, at(0, 0.17, 0, Math.PI, 0, 0.2));
      b.add(cylG(0.02, 0.03, 0.08, 4), c.c2, at(-0.03, 0.36, 0));
      break;
    case 'pumpkin':
      for (let i = 0; i < 6; i++) b.add(sphG(0.2, 7, 6), c.c1, at(Math.cos(i * 1.047) * 0.11, 0.2, Math.sin(i * 1.047) * 0.11, 0, -i * 1.047, 0, 0.8, 0.95, 1.1));
      b.add(cylG(0.03, 0.05, 0.14, 5), c.c2, at(0, 0.42, 0, 0.2, 0, 0));
      break;
    case 'eggplant':
      b.add(sphG(0.13, 8, 6), c.c1, at(0, 0.2, 0, 0, 0, 0.2, 0.9, 1.6, 0.9));
      b.add(cylG(0.07, 0.09, 0.06, 5), c.c2, at(-0.04, 0.41, 0, 0, 0, 0.2));
      break;
    case 'yam':
      b.add(sphG(0.14, 7, 5), c.c1, at(0, 0.13, 0, 0, 0, 0.5, 1.6, 0.8, 0.9));
      b.add(coneG(0.04, 0.12, 4), c.c1, at(0.25, 0.2, 0, 0, 0, -1.0));
      break;
  }
}

function itemModel(id) {
  if (TOOLS[id]) return toolModel(id, 0);
  const it = ITEMS[id];
  return cachedModel('item_' + id, (b) => {
    if (it.kind === 'crop') { produceGeom(b, id); return; }
    switch (it.model) {
      case 'seed':
        b.add(sphG(0.2, 8, 6), 0xd9c08a, M(0, 0.17, 0, 0, 0, 0, 1, 0.9, 1));
        b.add(cylG(0.06, 0.1, 0.1, 6), 0xd9c08a, M(0, 0.36, 0));
        b.add(cylG(0.1, 0.1, 0.04, 6), 0x8a4a2a, M(0, 0.32, 0));
        b.add(sphG(0.09, 6, 4), it.tint, M(0, 0.2, 0.15, 0, 0, 0, 1, 1, 0.4));
        break;
      case 'fish':
        b.add(sphG(0.2, 8, 6), it.tint, M(0, 0.2, 0, 0, 0, 0, 0.45, 0.85, 1.6));
        b.add(coneG(0.16, 0.22, 4), it.tint2, M(0, 0.2, -0.38, -Math.PI / 2, 0, 0, 0.4, 1, 1));
        b.add(boxG(0.02, 0.12, 0.2), it.tint2, M(0, 0.4, 0.02));
        b.add(boxG(0.02, 0.04, 0.04), 0x111111, M(0.09, 0.24, 0.22), 'vc', 0);
        b.add(boxG(0.02, 0.04, 0.04), 0x111111, M(-0.09, 0.24, 0.22), 'vc', 0);
        break;
      case 'ore':
        b.add(dodG(0.22), id === 'stone' ? 0x9a9a92 : 0x7f7a72, M(0, 0.2, 0, 0.3, 0.5, 0, 1, 0.8, 1));
        if (id !== 'stone') for (let i = 0; i < 4; i++) b.add(octG(0.07), it.tint, M(Math.cos(i * 1.6) * 0.17, 0.22 + (i % 2) * 0.08, Math.sin(i * 1.6) * 0.17, i, i, 0));
        break;
      case 'crystal':
        b.add(coneG(0.1, 0.42, 5), 0xb48af2, M(0, 0.25, 0));
        b.add(coneG(0.07, 0.3, 5), 0xd2b8ff, M(0.12, 0.18, 0.04, 0, 0, -0.5));
        b.add(coneG(0.07, 0.28, 5), 0x9a6ae0, M(-0.11, 0.16, -0.03, 0, 0, 0.5));
        break;
      case 'leek':
        for (let i = 0; i < 3; i++) b.add(cylG(0.03, 0.04, 0.5, 5), 0x5fb04a, M((i - 1) * 0.05, 0.32, 0, 0, 0, (i - 1) * 0.15));
        b.add(sphG(0.08, 6, 4), 0xf2f0e2, M(0, 0.08, 0));
        break;
      case 'flower':
        b.add(cylG(0.02, 0.02, 0.4, 4), 0x4f9a35, M(0, 0.2, 0));
        for (let i = 0; i < 6; i++) b.add(sphG(0.07, 5, 4), it.tint, M(Math.cos(i * 1.05) * 0.1, 0.42, Math.sin(i * 1.05) * 0.1, 0, 0, 0, 1, 0.5, 1));
        b.add(sphG(0.06, 5, 4), 0xf7d34a, M(0, 0.44, 0));
        break;
      case 'berry':
        for (let i = 0; i < 5; i++) b.add(sphG(0.08, 6, 4), 0xd8304a, M(Math.cos(i * 1.26) * 0.1, 0.12 + (i % 2) * 0.08, Math.sin(i * 1.26) * 0.1));
        b.add(boxG(0.18, 0.02, 0.1), 0x3f8f2f, M(0, 0.26, 0));
        break;
      case 'mushroom':
        b.add(cylG(0.06, 0.08, 0.2, 6), 0xf2e8d2, M(0, 0.1, 0));
        b.add(sphG(0.2, 8, 4), 0xb4532f, M(0, 0.2, 0, 0, 0, 0, 1, 0.55, 1));
        b.add(sphG(0.03, 4, 3), 0xf8f0e0, M(0.08, 0.3, 0.05));
        b.add(sphG(0.03, 4, 3), 0xf8f0e0, M(-0.07, 0.29, -0.06));
        break;
      case 'chestnut':
        b.add(sphG(0.16, 7, 5), 0x7a4a2a, M(0, 0.15, 0, 0, 0, 0, 1, 0.9, 0.8));
        b.add(coneG(0.05, 0.1, 5), 0x5a3420, M(0, 0.33, 0));
        b.add(sphG(0.12, 6, 3), 0xd8c08a, M(0, 0.06, 0, 0, 0, 0, 1, 0.4, 0.75));
        break;
      case 'root':
        b.add(coneG(0.13, 0.4, 6), 0xa86a4a, M(0, 0.2, 0, Math.PI, 0, 0));
        b.add(boxG(0.06, 0.18, 0.02), 0x5f8f4a, M(0, 0.48, 0));
        break;
      case 'holly':
        b.add(boxG(0.28, 0.02, 0.12), 0x2f6f2f, M(-0.08, 0.2, 0, 0, 0.4, 0));
        b.add(boxG(0.28, 0.02, 0.12), 0x2f6f2f, M(0.08, 0.2, 0, 0, -0.4, 0));
        for (let i = 0; i < 3; i++) b.add(sphG(0.05, 5, 4), 0xd8202a, M((i - 1) * 0.05, 0.25, 0.05));
        break;
      case 'wood':
        b.add(cylG(0.12, 0.12, 0.5, 7), 0x9a6a3a, M(0, 0.12, 0, 0, 0, Math.PI / 2), 'bark');
        b.add(cylG(0.11, 0.11, 0.52, 7), 0xd8b07a, M(0, 0.12, 0, 0, 0, Math.PI / 2), 'vc', 0);
        b.add(cylG(0.1, 0.1, 0.45, 7), 0x8a5a32, M(0, 0.3, 0.05, 0, 0.5, Math.PI / 2), 'bark');
        break;
      case 'fiber':
        for (let i = 0; i < 5; i++) b.add(boxG(0.03, 0.45, 0.02), 0x7fae4a, M((i - 2) * 0.05, 0.22, 0, 0, 0, (i - 2) * 0.12));
        b.add(boxG(0.2, 0.05, 0.05), 0xc8a85a, M(0, 0.18, 0));
        break;
      case 'jelly':
        b.add(sphG(0.2, 8, 6), 0x7fe07a, M(0, 0.15, 0, 0, 0, 0, 1, 0.7, 1));
        b.add(sphG(0.06, 5, 4), 0xe8ffe0, M(0.07, 0.24, 0.08));
        break;
      case 'bread':
        b.add(sphG(0.22, 8, 5), 0xd8964a, M(0, 0.14, 0, 0, 0, 0, 1.4, 0.7, 0.9));
        for (let i = 0; i < 3; i++) b.add(boxG(0.03, 0.02, 0.2), 0xf2d29a, M((i - 1) * 0.12, 0.28, 0, 0, 0, 0.3));
        break;
      case 'riceball':
        b.add(coneG(0.22, 0.34, 3), 0xf8f6ee, M(0, 0.17, 0, 0, 0.5, 0));
        b.add(boxG(0.22, 0.12, 0.2), 0x1f2a1f, M(0, 0.06, 0.04, 0, 0.5, 0));
        break;
      case 'sprinkler':
        b.add(cylG(0.12, 0.16, 0.12, 8), 0x7a7a7a, M(0, 0.06, 0));
        b.add(cylG(0.04, 0.04, 0.22, 6), it.tint, M(0, 0.22, 0));
        b.add(boxG(0.36, 0.04, 0.05), it.tint, M(0, 0.33, 0));
        b.add(sphG(0.05, 5, 4), 0x5ab0e8, M(0, 0.38, 0));
        break;
      default:
        b.add(boxG(0.3, 0.3, 0.3), 0xff00ff, M(0, 0.15, 0));
    }
  });
}

// 밭 작물 모델 (단계별)
function cropModel(key, stage, dead) {
  return cachedModel(`crop_${key}_${stage}_${dead ? 1 : 0}`, (b) => {
    const c = CROPS[key];
    const leaf = dead ? 0x8a7a4a : 0x4fa83a, leaf2 = dead ? 0x7a6a3a : 0x3f8f2f;
    if (stage === 0) { // 씨앗
      b.add(sphG(0.06, 5, 3), 0x6a4a2a, M(-0.08, 0.04, 0.05)); b.add(sphG(0.05, 5, 3), 0x6a4a2a, M(0.07, 0.04, -0.06));
      return;
    }
    if (stage === 1) {
      b.add(boxG(0.03, 0.18, 0.03), leaf, M(0, 0.09, 0));
      b.add(boxG(0.14, 0.02, 0.07), leaf, M(0.06, 0.18, 0, 0, 0, 0.4));
      b.add(boxG(0.14, 0.02, 0.07), leaf, M(-0.06, 0.18, 0, 0, 0, -0.4));
      return;
    }
    const tall = ['tomato', 'corn', 'pepper', 'eggplant'].includes(key);
    const h = tall ? (stage === 2 ? 0.55 : 1.0) : (stage === 2 ? 0.3 : 0.42);
    if (key === 'corn') {
      b.add(cylG(0.04, 0.06, h * 1.5, 5), leaf, M(0, h * 0.75, 0));
      for (let i = 0; i < 4; i++) b.add(boxG(0.08, 0.5 * h, 0.02), leaf2, M(Math.cos(i * 1.6) * 0.1, h * (0.4 + i * 0.2), Math.sin(i * 1.6) * 0.1, Math.sin(i * 1.6) * 0.6, 0, Math.cos(i * 1.6) * 0.6));
    } else if (tall) {
      b.add(cylG(0.02, 0.02, h * 1.15, 4), 0xa8885a, M(0.12, h * 0.55, 0));
      b.add(icoG(0.25 * h + 0.08, 0), leaf, M(0, h * 0.55, 0, 0, 0, 0, 1, 1.4, 1));
      b.add(icoG(0.2 * h + 0.06, 0), leaf2, M(0.05, h * 0.9, 0.04));
    } else if (key === 'melon' || key === 'pumpkin') {
      for (let i = 0; i < 4; i++) b.add(boxG(0.22, 0.03, 0.18), leaf, M(Math.cos(i * 1.57) * 0.2, 0.12, Math.sin(i * 1.57) * 0.2, 0, i * 1.57, 0.2));
      b.add(cylG(0.02, 0.02, 0.5, 4), leaf2, M(0, 0.06, 0, 0, 0.7, Math.PI / 2));
    } else {
      for (let i = 0; i < 5; i++) b.add(boxG(0.1, h, 0.03), i % 2 ? leaf : leaf2, M(Math.cos(i * 1.26) * 0.06, h * 0.5, Math.sin(i * 1.26) * 0.06, Math.sin(i * 1.26) * 0.45, 0, Math.cos(i * 1.26) * 0.45));
    }
    if (stage === 4 && !dead) { // 다 자람: 열매
      const P = (x, y, z, s = 1) => produceGeom(b, key, M(x, y, z), s);
      switch (key) {
        case 'turnip': P(0, -0.1, 0, 1); break;
        case 'potato': P(0.1, -0.08, 0.08, 0.8); P(-0.12, -0.08, -0.05, 0.7); break;
        case 'strawberry': P(0.15, 0.05, 0.1, 0.6); P(-0.12, 0.08, -0.08, 0.55); P(0.02, 0.1, -0.16, 0.5); break;
        case 'cabbage': P(0, 0, 0, 1.1); break;
        case 'tomato': P(0.15, 0.55, 0.12, 0.55); P(-0.12, 0.75, 0.05, 0.5); P(0.02, 0.4, -0.16, 0.5); break;
        case 'corn': P(0.1, 0.6, 0.05, 0.7); P(-0.08, 0.8, -0.05, 0.6); break;
        case 'melon': P(0, 0, 0, 1.1); break;
        case 'pepper': P(0.14, 0.4, 0.1, 0.6); P(-0.12, 0.55, 0.05, 0.55); P(0, 0.7, -0.12, 0.5); break;
        case 'pumpkin': P(0, 0, 0, 1.25); break;
        case 'eggplant': P(0.15, 0.3, 0.1, 0.75); P(-0.13, 0.45, -0.05, 0.7); break;
        case 'yam': P(0.08, -0.06, 0.1, 0.75); P(-0.1, -0.06, -0.08, 0.7); break;
      }
    }
  });
}

// ---------- 아이콘 렌더 (3D 모델을 미리 렌더한 아이콘) ----------
const ICON_CACHE = {};
let iconScene, iconCam, iconRT, iconCanvas;
function iconFor(id, lvl) {
  const key = id + (lvl != null ? '_' + lvl : '');
  if (ICON_CACHE[key]) return ICON_CACHE[key];
  const S = 64;
  if (!iconScene) {
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.AmbientLight(0xffffff, 0.62));
    const dl = new THREE.DirectionalLight(0xffffff, 0.75); dl.position.set(1, 2, 2); iconScene.add(dl);
    iconCam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    iconRT = new THREE.WebGLRenderTarget(S, S, { format: THREE.RGBAFormat });
    iconCanvas = document.createElement('canvas'); iconCanvas.width = iconCanvas.height = S;
  }
  const obj = TOOLS[id] ? toolModel(id, lvl || 0) : itemModel(id);
  const holder = new THREE.Group(); holder.add(obj);
  if (TOOLS[id]) { obj.rotation.set(0.3, 0.6, -0.75); }
  else { obj.rotation.set(0.35, 0.7, 0); if (ITEMS[id].model === 'fish') obj.rotation.set(0.2, 1.4, 0.4); }
  iconScene.add(holder);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const half = Math.max(size.x, size.y) / 2 * 1.08;
  const dist = half / Math.tan(THREE.MathUtils.degToRad(15)) + size.z / 2;
  iconCam.position.copy(center).add(new THREE.Vector3(0, 0, dist));
  iconCam.lookAt(center);
  const r = GFX.renderer;
  const prevClear = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha();
  r.setRenderTarget(iconRT);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(iconScene, iconCam);
  const buf = new Uint8Array(S * S * 4);
  r.readRenderTargetPixels(iconRT, 0, 0, S, S, buf);
  r.setRenderTarget(null);
  r.setClearColor(prevClear, prevAlpha);
  iconScene.remove(holder);
  const ctx = iconCanvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  ctx.clearRect(0, 0, S, S);
  ctx.putImageData(img, 0, 0);
  ICON_CACHE[key] = iconCanvas.toDataURL();
  return ICON_CACHE[key];
}
