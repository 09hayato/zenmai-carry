// てくてく箱庭：ジャンプできないキャラで小さな箱庭を歩き回るゲーム本体
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COURSES } from './courses.js';

const $ = (id) => document.getElementById(id);
const STEP = 0.55;      // 登れる段差（半ブロック=0.5まで）
const R = 0.25;         // キャラの半径
const SPEED = 2.3;
const MODELS = ['block-grass', 'block-grass-low', 'block-snow', 'block-snow-low', 'tree', 'tree-pine', 'tree-snow',
  'tree-pine-snow', 'rocks', 'flowers', 'grass', 'sign', 'crate', 'jewel', 'key', 'lock', 'flag', 'star',
  'button-round', 'block-moving', 'spike-block', 'platform-fortified'];
const BLOCKING = new Set(['tree', 'pine', 'rocks', 'crate']);
const THEME = {
  grass: { block: 'block-grass', low: 'block-grass-low', tree: 'tree', pine: 'tree-pine' },
  snow: { block: 'block-snow', low: 'block-snow-low', tree: 'tree-snow', pine: 'tree-pine-snow' },
};

// ---------- three 基本 ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c4d8, 1.55));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
sun.position.set(-4, 9, 5);
scene.add(sun);

// ---------- 読み込み ----------
const models = {};
const matCache = new Map();
function toLambert(m) {
  if (!matCache.has(m)) matCache.set(m, new THREE.MeshLambertMaterial({ map: m.map, side: THREE.DoubleSide }));
  return matCache.get(m);
}
async function loadModels() {
  const loader = new GLTFLoader();
  await Promise.all(MODELS.map((n) => new Promise((res, rej) => loader.load(`assets/models/${n}.glb`, (g) => {
    g.scene.traverse((o) => { if (o.isMesh) o.material = toLambert(o.material); });
    g.scene.updateMatrixWorld(true);
    models[n] = g.scene; res();
  }, undefined, rej))));
}

// ---------- 仮キャラ（どんぐり隊員）。のちに Blender + Mixamo の本番モデルへ差し替える ----------
function makeHero() {
  const g = new THREE.Group();
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), lam(0xffe9c4));
  body.scale.set(1, 1.1, 1); body.position.y = 0.3; g.add(body);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.235, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xa0652d));
  cap.position.y = 0.37; g.add(cap);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.09, 6), lam(0x6b3f18));
  stem.position.y = 0.62; g.add(stem);
  const eyeM = lam(0x2b2118);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeM);
    e.position.set(sx * 0.07, 0.31, 0.18); g.add(e);
  }
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.1), lam(0x4fae6a));
  pack.position.set(0, 0.28, -0.2); g.add(pack);
  const feet = [];
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lam(0x7a4a1e));
    f.scale.set(1, 0.7, 1.4); f.position.set(sx * 0.1, 0.05, 0.02); g.add(f); feet.push(f);
  }
  g.userData.feet = feet; g.userData.body = body;
  const root = new THREE.Group(); root.add(g); root.userData.inner = g;
  return root;
}
const hero = makeHero();
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
blob.rotation.x = -Math.PI / 2;

// ---------- 音（WebAudio の短いビープ。ファイル不要） ----------
let actx = null;
function beep(f = 660, d = 0.12, type = 'triangle', vol = 0.12, f2) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, actx.currentTime);
    if (f2) o.frequency.linearRampToValueAtTime(f2, actx.currentTime + d);
    g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + d);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
  } catch (e) { /* 音が出なくても遊べる */ }
}

// ---------- セーブ ----------
const SAVE_KEY = 'tekuteku_v1';
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } })();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 保存できない環境 */ } };

// ---------- コース構築 ----------
let C = null; // 現在のコース状態
function disposeCourse() {
  if (!C) return;
  scene.remove(C.group);
  C.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  C = null;
}

function buildCourse(def) {
  disposeCourse();
  const th = THEME[def.theme];
  const H = def.map.length, W = def.map[0].length;
  const group = new THREE.Group(); scene.add(group);
  const cells = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = def.map[z][x];
    cells.push({ h: ch === '.' ? -Infinity : +ch * 0.5, hidden: false, blocked: false });
  }
  const cellAt = (x, z) => (x < 0 || z < 0 || x >= W || z >= H) ? null : cells[z * W + x];
  const topOf = (x, z) => { const c = cellAt(x, z); return c ? c.h : -Infinity; };
  const st = { def, W, H, group, cells, cellAt, topOf, gems: 0, gemTotal: 0, hasKey: false, btnOn: false, done: false,
    time: 0, things: [], bridges: [], lifts: [], enemies: [], lock: null, button: null, goal: null, start: null };

  // 設置物をまとめて InstancedMesh にする（描画呼び出しを最小に）
  const buckets = {};
  const place = (name, x, y, z, ry = 0, s = 1) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
    (buckets[name] = buckets[name] || []).push(m);
  };
  const isBridge = new Set(def.items.filter((i) => i.t === 'r').map((i) => i.x + ',' + i.z));
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const h = cells[z * W + x].h;
    if (h === -Infinity || isBridge.has(x + ',' + z)) continue;
    const n = Math.round(h * 2), full = Math.floor(n / 2);
    const lowest = Math.min(topOf(x + 1, z), topOf(x - 1, z), topOf(x, z + 1), topOf(x, z - 1));
    for (let i = 0; i < full; i++) {            // 外から見える段だけ置く
      if (i === full - 1 && n % 2 === 0 || lowest < i + 1) place(th.block, x, i, z, 0);
    }
    if (n % 2) place(th.low, x, full, z, 0);
  }
  const rnd = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const d of def.decor) {
    const name = th[d.t] || d.t;
    place(name, d.x, topOf(d.x, d.z), d.z, rnd(d.x, d.z) * Math.PI * 2, d.t === 'tree' || d.t === 'pine' ? 1 : 1.3);
    if (BLOCKING.has(d.t)) cellAt(d.x, d.z).blocked = true;
  }
  for (const [name, mats] of Object.entries(buckets)) {
    models[name].traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
      im.frustumCulled = false; group.add(im);
    });
  }

  // 動くもの・仕掛け
  const add = (name, s = 1) => { const o = models[name].clone(true); o.scale.setScalar(s); group.add(o); return o; };
  for (const it of def.items) {
    const y = topOf(it.x, it.z);
    if (it.t === 'S') st.start = { x: it.x, z: it.z, y };
    else if (it.t === 'G') {
      const flag = add('flag', 1.6); flag.position.set(it.x, y, it.z);
      const star = add('star', 1.5); star.position.set(it.x, y + 1.6, it.z);
      st.goal = { x: it.x, z: it.z, y, star };
    } else if (it.t === 'c') {
      const o = add('jewel', 1.6); o.position.set(it.x, y + 0.35, it.z);
      st.things.push({ kind: 'gem', o, x: it.x, z: it.z, y, taken: false }); st.gemTotal++;
    } else if (it.t === 'K') {
      const o = add('key', 1.8); o.position.set(it.x, y + 0.4, it.z);
      st.things.push({ kind: 'key', o, x: it.x, z: it.z, y, taken: false });
    } else if (it.t === 'L') {
      const o = add('lock', 2.4); o.position.set(it.x, y, it.z);
      cellAt(it.x, it.z).blocked = true; st.lock = { o, x: it.x, z: it.z, y, open: 0 };
    } else if (it.t === 'B') {
      const o = add('button-round', 1.4); o.position.set(it.x, y, it.z);
      st.button = { o, x: it.x, z: it.z, y, on: false };
    } else if (it.t === 'r') {
      const c = cellAt(it.x, it.z); c.hidden = true;
      const o = add('platform-fortified', 1.0); o.position.set(it.x, c.h - 0.21, it.z); o.scale.set(1, 0.01, 1); o.visible = false;
      st.bridges.push({ o, x: it.x, z: it.z, y: c.h, t: 0, cell: c });
    }
  }
  for (const l of def.lifts) {
    const o = add('block-moving', 1); group.add(o);
    st.lifts.push({ o, a: l.a, b: l.b, top: l.level * 0.5, period: l.period, x: l.a[0], z: l.a[1], dx: 0, dz: 0 });
  }
  for (const e of def.enemies) {
    const o = add('spike-block', 1);
    st.enemies.push({ o, a: e.a, b: e.b, y: e.level * 0.5, speed: e.speed, p: 0, dir: 1, x: e.a[0], z: e.a[1],
      len: Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) });
  }
  st.center = new THREE.Vector3((W - 1) / 2, 1, (H - 1) / 2);
  st.size = Math.max(W, H);
  C = st;
  group.add(hero, blob);
  return st;
}

// ---------- 当たり判定 ----------
const COR = [[R, R], [R, -R], [-R, R], [-R, -R]];
function sample(px, pz) {
  const cx = Math.round(px), cz = Math.round(pz);
  const c = C.cellAt(cx, cz);
  let h = -Infinity;
  if (c && !c.hidden) h = c.blocked ? Infinity : c.h;
  if (h !== Infinity) for (const l of C.lifts) {
    if (Math.abs(px - l.x) <= 0.5 && Math.abs(pz - l.z) <= 0.5) h = Math.max(h, l.top);
  }
  return h;
}
const P = { x: 0, y: 0, z: 0, vy: 0, face: 0, lift: null, walk: 0, grounded: true };
function groundAt(x, z, y) {
  let g = -Infinity, lift = null;
  for (const [dx, dz] of COR) {
    const h = sample(x + dx, z + dz);
    if (h <= y + STEP && h > g) g = h;
  }
  for (const l of C.lifts) {
    if (Math.abs(x - l.x) <= 0.5 + R * 0.5 && Math.abs(z - l.z) <= 0.5 + R * 0.5 && Math.abs(l.top - g) < 1e-6) lift = l;
  }
  return { g, lift };
}
const canStand = (x, z, y) => COR.every(([dx, dz]) => sample(x + dx, z + dz) <= y + STEP);

function respawn() {
  P.x = C.start.x; P.z = C.start.z; P.y = C.start.y; P.vy = 0; P.lift = null;
}

// ---------- 入力 ----------
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
const cam = { yaw: 0.6, pitch: 0.95, zoom: 1.0, tyaw: 0.6 };
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const drag = new Map();
let pinch0 = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const left = e.pointerType === 'touch' && e.clientX < innerWidth * 0.5 && stick.id === null;
  drag.set(e.pointerId, { x: e.clientX, y: e.clientY, stick: left });
  if (left) {
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
    const s = $('stick'); s.style.display = 'block'; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
    s.firstElementChild.style.transform = 'translate(0,0)';
  }
  const others = [...drag.values()].filter((d) => !d.stick);
  if (others.length === 2) pinch0 = Math.hypot(others[0].x - others[1].x, others[0].y - others[1].y);
});
canvas.addEventListener('pointermove', (e) => {
  const d = drag.get(e.pointerId); if (!d) return;
  if (d.stick) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const len = Math.hypot(dx, dy), max = 50;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    stick.x = dx / max; stick.y = dy / max;
    $('stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
  } else {
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    const others = [...drag.values()].filter((o) => !o.stick);
    if (others.length === 2) {
      const dist = Math.hypot(others[0].x - others[1].x, others[0].y - others[1].y);
      cam.zoom = Math.min(1.5, Math.max(0.45, cam.zoom * pinch0 / dist)); pinch0 = dist;
    } else {
      cam.yaw -= dx * 0.008; cam.tyaw = cam.yaw;
      cam.pitch = Math.min(1.3, Math.max(0.55, cam.pitch + dy * 0.005));
    }
  }
});
const endPtr = (e) => {
  const d = drag.get(e.pointerId); if (!d) return;
  if (d.stick) { stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; }
  drag.delete(e.pointerId);
};
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', (e) => { cam.zoom = Math.min(1.5, Math.max(0.45, cam.zoom * (1 + e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });
$('bL').onclick = () => { cam.tyaw += Math.PI / 4; };
$('bR').onclick = () => { cam.tyaw -= Math.PI / 4; };

function moveInput() {
  let ix = stick.x, iy = -stick.y;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  if (keys.KeyW || keys.ArrowUp) iy += 1;
  if (keys.KeyS || keys.ArrowDown) iy -= 1;
  if (keys.KeyQ) cam.tyaw += 0.04;
  if (keys.KeyE) cam.tyaw -= 0.04;
  const len = Math.hypot(ix, iy);
  if (len < 0.12) return [0, 0];
  if (len > 1) { ix /= len; iy /= len; }
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  // 画面の上 = カメラの向こう側
  return [ix * c - iy * s, -ix * s - iy * c];
}

// ---------- 進行 ----------
let mode = 'load'; // load/title/select/play/pause/clear
let courseIdx = 0;
function toast(t, ms = 1600) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); }
function hudUpdate() {
  $('hudL').textContent = `◆ ${C.gems}/${C.gemTotal}` + (C.hasKey ? '  🔑' : '');
}
function hint(t) { $('hint').textContent = t; }
function show(id) { for (const o of document.querySelectorAll('.ov')) o.classList.toggle('on', o.id === id); $('hud').classList.toggle('on', id === null); $('hint').classList.toggle('on', id === null); }
function fade(fn) { const f = $('fade'); f.style.opacity = 1; setTimeout(() => { fn(); f.style.opacity = 0; }, 260); }

function startCourse(i) {
  courseIdx = i; const def = COURSES[i];
  $('sky').style.background = `linear-gradient(${def.sky[0]},${def.sky[1]})`;
  buildCourse(def); respawn();
  P.face = cam.tyaw + Math.PI;
  cam.zoom = 1.0;
  hudUpdate();
  hint(def.id === 'c1' ? 'ジャンプはできないよ。段差は半ブロックまで登れる！ ゴールの旗をめざそう' : 'カギ→ボタン→リフトで道を開こう。トゲに注意');
  mode = 'play'; show(null);
}
function unlocked(i) { return i === 0 || !!save[COURSES[i - 1].id]; }
function openSelect() {
  mode = 'select';
  const box = $('selList'); box.innerHTML = '';
  COURSES.forEach((c, i) => {
    const s = save[c.id], ok = unlocked(i);
    const d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<b>${i + 1}. ${c.name}</b><p class="sub">${s ? '◆ ' + s.gems + '/3　' + s.time.toFixed(1) + '秒' : (ok ? 'まだクリアしていない' : '前のコースをクリアで解放')}</p>`;
    const b = document.createElement('button'); b.textContent = ok ? 'あそぶ' : '🔒'; b.disabled = !ok; b.style.marginTop = '8px';
    b.onclick = () => { beep(700, 0.1); fade(() => startCourse(i)); };
    d.appendChild(b); box.appendChild(d);
  });
  show('ovSel');
}
function togglePause() {
  if (mode === 'play') { mode = 'pause'; show('ovPause'); } else if (mode === 'pause') { mode = 'play'; show(null); }
}
function clearCourse() {
  mode = 'clear'; C.done = true;
  const id = C.def.id, prev = save[id];
  const rec = { gems: Math.max(C.gems, prev ? prev.gems : 0), time: prev ? Math.min(prev.time, C.time) : C.time };
  save[id] = rec; persist();
  beep(880, 0.5, 'triangle', 0.15, 1320);
  $('clrInfo').textContent = `◆ ${C.gems}/${C.gemTotal}　タイム ${C.time.toFixed(1)}秒`;
  $('bNext').style.display = courseIdx + 1 < COURSES.length ? '' : 'none';
  setTimeout(() => { if (mode === 'clear') show('ovClear'); }, 700);
}
$('bStart').onclick = () => { beep(600); openSelect(); };
$('bResume').onclick = togglePause; $('bP').onclick = togglePause;
$('bRetry').onclick = () => fade(() => startCourse(courseIdx));
$('bAgain').onclick = () => fade(() => startCourse(courseIdx));
$('bNext').onclick = () => fade(() => startCourse(courseIdx + 1));
$('bSel').onclick = openSelect; $('bSel2').onclick = openSelect;

// ---------- 更新 ----------
function update(dt) {
  C.time += dt;
  // 動く床・トゲ
  for (const l of C.lifts) {
    const k = 0.5 - 0.5 * Math.cos(C.time * Math.PI * 2 / l.period);
    const nx = l.a[0] + (l.b[0] - l.a[0]) * k, nz = l.a[1] + (l.b[1] - l.a[1]) * k;
    l.dx = nx - l.x; l.dz = nz - l.z; l.x = nx; l.z = nz;
    l.o.position.set(nx, l.top - 0.3, nz);
  }
  for (const e of C.enemies) {
    e.p += e.dir * e.speed * dt;
    if (e.p > e.len) { e.p = e.len; e.dir = -1; } else if (e.p < 0) { e.p = 0; e.dir = 1; }
    const k = e.len ? e.p / e.len : 0;
    e.x = e.a[0] + (e.b[0] - e.a[0]) * k; e.z = e.a[1] + (e.b[1] - e.a[1]) * k;
    e.o.position.set(e.x, e.y, e.z); e.o.rotation.y += dt * 2;
    if (Math.hypot(P.x - e.x, P.z - e.z) < 0.6 && Math.abs(P.y - e.y) < 0.8) { hit(); }
  }
  if (P.lift) { P.x += P.lift.dx; P.z += P.lift.dz; }

  // 移動（壁ずり）
  const [mx, mz] = moveInput();
  if (mx || mz) {
    const sp = SPEED * dt;
    const nx = P.x + mx * sp, nz = P.z + mz * sp;
    if (canStand(nx, nz, P.y)) { P.x = nx; P.z = nz; }
    else if (canStand(nx, P.z, P.y)) P.x = nx;
    else if (canStand(P.x, nz, P.y)) P.z = nz;
    const target = Math.atan2(mx, mz);
    let d = target - P.face; d = Math.atan2(Math.sin(d), Math.cos(d));
    P.face += d * Math.min(1, dt * 14);
    P.walk += dt * 11;
  } else P.walk = 0;

  // 重力・段差
  const { g, lift } = groundAt(P.x, P.z, P.y);
  P.lift = lift;
  if (g > P.y + 1e-4 && g !== -Infinity) { P.y = Math.min(g, P.y + 10 * dt); P.vy = 0; P.grounded = true; }
  else if (P.y > g + 1e-4) {
    P.vy -= 24 * dt; P.y += P.vy * dt;
    if (P.y <= g) { P.y = g; P.vy = 0; P.grounded = true; } else P.grounded = false;
  } else { P.y = g; P.vy = 0; P.grounded = true; }
  if (P.y < -6) { beep(300, 0.3, 'sawtooth', 0.08, 120); toast('おっと！ スタートにもどるよ'); respawn(); }

  // アイテム
  for (const t of C.things) {
    if (t.taken) { t.o.scale.multiplyScalar(0.8); continue; }
    t.o.rotation.y += dt * 2.5; t.o.position.y = t.y + 0.35 + Math.sin(C.time * 3 + t.x) * 0.06;
    if (Math.hypot(P.x - t.x, P.z - t.z) < 0.5 && Math.abs(P.y - t.y) < 0.8) {
      t.taken = true;
      if (t.kind === 'gem') { C.gems++; beep(1000, 0.15, 'triangle', 0.12, 1500); toast('ジェムをゲット！'); }
      else { C.hasKey = true; beep(800, 0.2, 'square', 0.08, 1200); toast('カギをひろった！'); }
      hudUpdate();
    }
  }
  if (C.lock && C.lock.open === 0 && C.hasKey && Math.hypot(P.x - C.lock.x, P.z - C.lock.z) < 1.0) {
    C.lock.open = 1; C.cellAt(C.lock.x, C.lock.z).blocked = false; beep(500, 0.3, 'square', 0.08, 900); toast('とびらがあいた！'); C.hasKey = false; hudUpdate();
  }
  if (C.lock && C.lock.open) { C.lock.o.scale.multiplyScalar(0.85); if (C.lock.o.scale.x < 0.02) C.lock.o.visible = false; }
  if (C.button) {
    const b = C.button;
    const on = !b.on && Math.hypot(P.x - b.x, P.z - b.z) < 0.5 && Math.abs(P.y - b.y) < 0.6;
    if (on) { b.on = true; b.o.scale.y = 0.4; beep(450, 0.2, 'square', 0.08, 300); toast('どこかで橋がのびた！'); }
  }
  for (const br of C.bridges) {
    if (C.button && C.button.on && br.t < 1) {
      br.t = Math.min(1, br.t + dt * 2.2); br.o.visible = true; br.o.scale.set(1, Math.max(0.01, br.t), 1);
      if (br.t >= 0.8) br.cell.hidden = false;
    }
  }
  if (C.goal) {
    const G = C.goal; G.star.rotation.y += dt * 3; G.star.position.y = G.y + 1.6 + Math.sin(C.time * 3) * 0.08;
    if (!C.done && Math.hypot(P.x - G.x, P.z - G.z) < 0.6 && Math.abs(P.y - G.y) < 0.8) clearCourse();
  }
}
function hit() { beep(220, 0.35, 'sawtooth', 0.1, 90); toast('いたっ！ スタートにもどるよ'); respawn(); }

// ---------- 描画 ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const look = new THREE.Vector3();
function render(dt) {
  if (C) {
    cam.yaw += (cam.tyaw - cam.yaw) * Math.min(1, dt * 8);
    hero.position.set(P.x, P.y, P.z); hero.rotation.y = P.face;
    const inner = hero.userData.inner, f = inner.userData.feet;
    f[0].position.z = 0.02 + Math.sin(P.walk) * 0.09; f[1].position.z = 0.02 - Math.sin(P.walk) * 0.09;
    inner.position.y = Math.abs(Math.sin(P.walk)) * 0.03;
    blob.position.set(P.x, Math.max(0, groundAt(P.x, P.z, P.y).g) + 0.02, P.z);
    blob.visible = P.y > -5;
    const fit = C.size * 0.55 / Math.tan(THREE.MathUtils.degToRad(20)) / Math.min(1, camera.aspect) * cam.zoom;
    look.set(0, 0, 0).addScaledVector(C.center, 0.4).addScaledVector(hero.position, 0.6);
    const cp = Math.cos(cam.pitch);
    camera.position.set(look.x + Math.sin(cam.yaw) * cp * fit, look.y + Math.sin(cam.pitch) * fit, look.z + Math.cos(cam.yaw) * cp * fit);
    camera.lookAt(look);
  }
  renderer.render(scene, camera);
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (C && mode === 'play') update(dt);
  render(dt);
  requestAnimationFrame(frame);
}

// ---------- 起動 ----------
loadModels().then(() => {
  mode = 'title'; show('ovTitle');
  // 画面は暗くならない軽い背景として、タイトルでも1面を表示
  buildCourse(COURSES[0]); respawn(); cam.zoom = 1.0;
  requestAnimationFrame(frame);
}).catch((e) => { $('ovLoad').firstChild.textContent = 'よみこみに失敗しました: ' + e; });
window.__game = { P, cam, get C() { return C; }, startCourse, COURSES, update, clearCourse, get mode() { return mode; }, keys };
