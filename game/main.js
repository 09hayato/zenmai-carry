// ゼンマイ・キャリー ゲーム本体
// startGame({ canvas, ui, models, courses, THREE }) → { handlers, debug }
import { createCartBody, cartOrigin, stepCart, hitsHazard, circleWorld, unstick, breakExempt, BREAK_SPEED } from './physics.js?v=20261216c';
import { createRuntime } from './parts.js?v=20261216c';
import { createInput } from './input.js?v=20261216c';
import { createSfx } from './sfx.js?v=20261216c';
import { zonesOf, baseMax, targetMax, slewMax, physAngle } from './tiltzone.js?v=20261216c';
import { save } from './save.js?v=20261216c';

const STEP = 1 / 120;
const G = 9.8;
const DEFAULT_MAX_TILT = 26;            // 度。画面（世界・カメラ）が傾いて見える最大角。course.maxTilt で変えられる
const PHYS_GAIN = 1.3;                  // 実際の重力の傾きは見た目の角度のこの倍（最大約34°＝5.4m/s²）。見た目より車がよく動くように
const BREAK_TIME = 1.2;
const ROTATING = new Set(['seesaw', 'rotor', 'hammer', 'spikes', 'turntable']);
const CHUNK_W = 40;        // girder をまとめる幅(m)
const ACT_X = 60, ACT_Y = 50; // この距離より遠い仕掛けは更新・描画しない

export async function startGame({ canvas, ui, models, courses, skins: skinsMod, THREE }) {
  const NORMAL = Array.isArray(courses) ? courses : (courses.COURSES || courses.default || []);
  const URA = (!Array.isArray(courses) && courses.COURSES_URA) || [];
  URA.forEach(c => { c.ura = true; });
  const COURSES = [...NORMAL, ...URA.filter(u => !NORMAL.some(n => n.id === u.id))];
  // スキン（車とネジまるの見た目）。colors はデザイン側 createCart(THREE, skin) が使う
  let SKINS = [{ id: 'default', name: 'ふつう', price: 0, colors: null }];
  try {
    const sm = skinsMod || await import('../design/skins.js');
    const list = Array.isArray(sm) ? sm : (sm.SKINS || sm.default || []);
    if (list.length) SKINS = list;
  } catch (e) { console.warn('skins.js を読めませんでした', e); }


  // ---- 描画 ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x12303a);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
  camera.position.set(0, 2, 16);
  // 照明：デザインの createLights があればそれを使う（key を影の光源にする）
  let hemi, sun;
  const L = models.createLights ? safe(() => models.createLights(THREE)) : {};
  if (L.object && L.key) { scene.add(L.object); sun = L.key; hemi = L.hemi; }
  else {
    hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a1a, 1.1);
    sun = new THREE.DirectionalLight(0xffd9a0, 1.6);
    sun.position.set(-6, 12, 10);
  }
  const sunOff = sun.position.clone();
  // コースの theme（forest_night など）でライトの色・強さを切り替える。theme なしなら既定に戻る
  function applyLightTheme(theme) {
    if (!models.createLights) return;
    const N = safe(() => models.createLights(THREE, theme));
    if (!N || !N.key) return;
    if (hemi && N.hemi) { hemi.color.copy(N.hemi.color); hemi.groundColor.copy(N.hemi.groundColor); hemi.intensity = N.hemi.intensity; }
    sun.color.copy(N.key.color); sun.intensity = N.key.intensity;
    if (L.rim && N.rim) { L.rim.color.copy(N.rim.color); L.rim.intensity = N.rim.intensity; }
    // デザイン側が theme の分岐を持たない場合の保険（既定の色のままなら sky / workshop の色にする）
    const isDefault = N.hemi && N.hemi.color.getHexString() === 'bfe8e6';
    const T = { volcano: { h: ['#ffc09a', '#3a1a10', 1.4], k: ['#ffa060', 1.9] }, volcano_night: { h: ['#b05a40', '#200a08', 0.9], k: ['#ff6a3a', 1.2], r: ['#ff4a2a', 0.7] }, carnival: { h: ['#ffe6f0', '#6a4a60', 1.7], k: ['#fff0c8', 2.1] }, carnival_night: { h: ['#7a70c8', '#1c1430', 1.0], k: ['#d8c8ff', 1.3], r: ['#ff80c0', 0.8] }, sky: { h: ['#cfe9ff', '#8fb4d8', 1.8], k: ['#fff3d6', 2.1] }, workshop: { h: ['#ffd9a8', '#3a2616', 1.1], k: ['#ffb870', 1.6] }, desert: { h: ['#ffe2b8', '#6a4a2a', 1.7], k: ['#ffd49a', 2.1] }, desert_storm: { h: ['#d9a46a', '#3a2412', 1.0], k: ['#e8a860', 1.2], r: ['#ff9a5a', 0.5] }, sky_night: { h: ['#9fb2e8', '#2c2a3a', 1.15], k: ['#d8e0ff', 1.5] }, workshop_dark: { h: ['#c98a5a', '#1f1410', 0.85], k: ['#ff9a50', 1.1], r: ['#ff6a4a', 0.55] } }[theme];
    if (T && isDefault && hemi) {
      hemi.color.set(T.h[0]); hemi.groundColor.set(T.h[1]); hemi.intensity = T.h[2];
      sun.color.set(T.k[0]); sun.intensity = T.k[1];
      if (T.r && L.rim) { L.rim.color.set(T.r[0]); L.rim.intensity = T.r[1]; }
    }
  }
  if (models.SCENE_COLORS) {
    const sc = models.SCENE_COLORS;
    if (sc.background) scene.background = new THREE.Color(sc.background);
    if (sc.fog) scene.fog = new THREE.Fog(sc.fog, sc.fogNear ?? 26, sc.fogFar ?? 70);
  }
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 50 });
  if (!L.object) scene.add(hemi, sun);
  scene.add(sun.target);

  // 画面サイズの追従。スマホはアドレスバーの出入り・全画面・向き変更でサイズが遅れて確定するので、
  // イベントだけに頼らず毎フレーム「表示サイズ」と「描画バッファの比」を照合して合わなければ直す。
  let lastW = 0, lastH = 0, lastDpr = 0;
  const resize = () => {
    // 表示サイズは CSS の回転（画面の向き固定）に影響されない layout 寸法（clientWidth/Height）を使う
    const w = Math.max(1, canvas.clientWidth || window.innerWidth), h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    lastW = w; lastH = h; lastDpr = window.devicePixelRatio || 1;
    if (renderer.getPixelRatio() !== dpr * pixelScale) renderer.setPixelRatio(dpr * pixelScale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  let pixelScale = 1;
  const checkSize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w !== lastW || h !== lastH || (window.devicePixelRatio || 1) !== lastDpr) return resize();
    // 描画バッファやカメラの縦横比が表示とずれていたら（横に伸びて見える原因）直す
    if (w && h && (Math.abs(canvas.width / canvas.height - w / h) > 0.02 || Math.abs(camera.aspect - w / h) > 0.01)) resize();
  };
  const resizeLater = () => { resize(); setTimeout(resize, 150); setTimeout(resize, 500); setTimeout(resize, 1200); };
  window.addEventListener('resize', resizeLater);
  window.addEventListener('orientationchange', resizeLater);
  document.addEventListener('fullscreenchange', resizeLater);
  document.addEventListener('webkitfullscreenchange', resizeLater);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeLater);
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(canvas);
  resize();

  // ---- 設定 ----
  const DEFAULTS = { sound: 0.8, shadows: false, gyroSensitivity: 1, gyroInvert: false, control: 'auto', orientation: 'auto', tiltSmooth: 0 };
  let settings = { ...DEFAULTS, ...(save.settings() || {}), ...safe(() => ui.getSettings && ui.getSettings()) };
  const sfx = createSfx();
  const applySettings = () => {
    const vol = typeof settings.sound === 'boolean' ? (settings.sound ? 0.8 : 0) : (settings.sound ?? 0.8);
    sfx.setVolume(vol);
    renderer.shadowMap.enabled = !!settings.shadows;
    sun.castShadow = !!settings.shadows;
    const sh = !!settings.shadows;
    for (const root of [cartVis && cartVis.object, G_ && G_.courseGroup]) {
      if (root) root.traverse(o => { if (o.isMesh) { o.castShadow = sh; o.receiveShadow = sh; } });
    }
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  };
  const input = createInput(ui, () => settings);
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  let gyroReported = false;

  // ---- 台車 ----
  const skinOf = (id) => SKINS.find(s => s.id === id) || SKINS[0];
  let cartVis = models.createCart(THREE, skinOf(save.skins().equipped));
  scene.add(cartVis.object);
  const wl = cartVis.wheelL && cartVis.wheelL.position;
  const wtl = (cartVis.wheelTopL || cartVis.wheelTL) && (cartVis.wheelTopL || cartVis.wheelTL).position;
  const body = createCartBody({
    ...(wl ? { wheelX: Math.abs(wl.x) || 0.55, wheelY: wl.y } : {}),
    ...(wtl ? { topX: Math.abs(wtl.x) || 0.55, topY: wtl.y } : {}),
  });

  // ---- 状態 ----
  const G_ = {
    course: null, runtimes: [], colliders: [], hazards: [], parts: [], courseGroup: null, bg: null,
    state: 'menu', // menu | play | broken | clear | paused
    time: 0, simTime: 0, bolts: 0, boltsTotal: 0, breaks: 0, goldgear: false,
    respawn: { x: 0, y: 0 }, cpIndex: -1, stateTimer: 0, grace: 0,
    gravAngle: 0, signNear: new Set(), lastImpact: 0, air: 0,
    camX: 0, camY: 0, camLook: 0, hudT: 0, pausedFrom: null, maxTilt: DEFAULT_MAX_TILT * Math.PI / 180, maxTiltDeg: DEFAULT_MAX_TILT,
  };

  applySettings();

  function safe(f) { try { return f() || {}; } catch (e) { return {}; } }

  function disposeCourse() {
    if (G_.courseGroup) {
      scene.remove(G_.courseGroup);
      G_.courseGroup.traverse(o => {
        if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.();
      });
    }
    if (G_.bg) scene.remove(G_.bg.object);
    G_.courseGroup = null; G_.bg = null;
  }

  function buildCourse(course) {
    disposeCourse();
    G_.course = course;
    const group = new THREE.Group();
    G_.runtimes = []; G_.colliders = []; G_.hazards = []; G_.parts = [];
    // まとめ描画（1ドローコール）があれば girder と bolt はそちらで描く
    // girder は x の範囲ごとに分けて1メッシュずつ作る（長いコースで画面外の分を描画しないため）
    let girderBatch = {};
    if (models.createGirderBatch) {
      const chunks = new Map();
      for (const part of course.parts) {
        if (part.type !== 'girder') continue;
        const k = Math.floor((part.x1 + part.x2) / 2 / CHUNK_W);
        if (!chunks.has(k)) chunks.set(k, []);
        chunks.get(k).push(part);
      }
      for (const list of chunks.values()) {
        const b = safe(() => models.createGirderBatch(THREE, list));
        if (b && b.object) { group.add(b.object); girderBatch = b; }
      }
    }
    const boltBatch = models.createBoltBatch ? safe(() => models.createBoltBatch(THREE, course.parts)) : {};
    if (boltBatch.object) group.add(boltBatch.object);
    G_.boltBatch = boltBatch.object ? boltBatch : null;
    let boltIdx = 0;
    for (const part of course.parts) {
      const rt = createRuntime(part);
      rt.bb = partBounds(part); rt.active = true;
      G_.runtimes.push(rt);
      G_.colliders.push(...rt.colliders);
      G_.hazards.push(...rt.hazards);
      let vis = null;
      if (part.type === 'bolt' && G_.boltBatch) rt.batchIndex = boltIdx++;
      const batched = (part.type === 'girder' && girderBatch.object) || (part.type === 'bolt' && G_.boltBatch);
      if (!batched && part.type !== 'tiltzone') { try { vis = models.createPart(THREE, part); } catch (e) { console.warn('createPart 失敗', part.type, e); } }
      const wrap = new THREE.Group();
      let inner = null;
      if (vis && vis.object) {
        inner = vis.object;
        if (!vis.update && ROTATING.has(part.type)) {
          // update が無い回転系：軸 (x,y) を中心に回す
          wrap.position.set(part.x, part.y, 0);
          inner.position.x -= part.x; inner.position.y -= part.y;
        }
        wrap.add(inner);
        group.add(wrap);
      }
      G_.parts.push({ rt, vis, wrap, hideT: -1, gone: false });
    }
    G_.boltsTotal = course.parts.filter(p => p.type === 'bolt').length;
    G_.courseGroup = group;
    scene.add(group);
    try { G_.bg = models.createBackground(THREE, course); if (G_.bg && G_.bg.object) scene.add(G_.bg.object); } catch (e) { console.warn('createBackground 失敗', e); G_.bg = null; }
    applySettings();
  }

  function placeCart(x, y) {
    Object.assign(body, { x, y: y + 0.47 + 0.08 + body.comY, a: 0, vx: 0, vy: 0, w: 0, spinRate: 0, spinRateT: 0 });
    G_.grace = 0.4;
    G_.air = 0;
  }

  // ---- 途中経過の保存と続きから ----
  function snapshot() {
    const cps = [], collected = [];
    G_.runtimes.forEach((rt, i) => {
      if (rt.type === 'checkpoint' && rt.state.active) cps.push(i);
      if ((rt.type === 'bolt' || rt.type === 'goldgear') && rt.state.collected) collected.push(i);
    });
    return { courseId: G_.course.id, cp: G_.cpIndex, cps, collected, goldgear: G_.goldgear, breaks: G_.breaks, elapsed: Math.round(G_.time * 100) / 100, savedAt: Date.now() };
  }
  function saveProgress() {
    if (!G_.course || !['play', 'broken', 'paused', 'ready'].includes(G_.state)) return;
    save.setProgress(snapshot());
    updateResumeUI();
  }
  function validProgress(p) {
    if (!p || !p.courseId) return null;
    const c = COURSES.find(c => c.id === p.courseId);
    if (!c) return null;
    const n = c.parts.length;
    const okIdx = (i, types) => Number.isInteger(i) && i >= 0 && i < n && types.includes(c.parts[i].type);
    if (p.cp >= 0 && !okIdx(p.cp, ['checkpoint'])) return null;
    if (!(p.cps || []).every(i => okIdx(i, ['checkpoint'])) || !(p.collected || []).every(i => okIdx(i, ['bolt', 'goldgear']))) return null;
    return c;
  }
  function updateResumeUI() {
    if (!ui.setResume) return;
    const p = save.progress(), c = validProgress(p);
    if (!c) return ui.setResume(null);
    const bolts = (p.collected || []).filter(i => c.parts[i].type === 'bolt').length;
    ui.setResume({ courseId: c.id, courseName: c.name, time: p.elapsed || 0, bolts });
  }
  function applyProgress(p) {
    for (const i of p.cps || []) G_.runtimes[i].state.active = true;
    for (const i of p.collected || []) {
      const rt = G_.runtimes[i], pt = G_.parts[i];
      rt.state.collected = true;
      if (rt.type === 'bolt') { G_.bolts++; if (rt.batchIndex != null) G_.boltBatch.collect(rt.batchIndex); else { pt.gone = true; } }
      else { G_.goldgear = true; pt.gone = true; }
    }
    G_.goldgear = G_.goldgear || !!p.goldgear;
    G_.breaks = p.breaks || 0; G_.time = p.elapsed || 0; G_.cpIndex = p.cp ?? -1;
    if (p.cp >= 0) { const cp = G_.course.parts[p.cp]; G_.respawn = { x: cp.x, y: cp.y }; }
  }

  function startCourse(id, resume) {
    const course = COURSES.find(c => c.id === id) || COURSES[0];
    if (!course) return;
    buildCourse(course);
    applyLightTheme(course.theme);
    G_.sig = {};
    if (G_.combo) { G_.combo = false; ui.setCombo && ui.setCombo(false); }
    G_.time = 0; G_.simTime = 0; G_.bolts = 0; G_.breaks = 0; G_.goldgear = false; G_.cpIndex = -1;
    G_.respawn = { x: course.spawn.x, y: course.spawn.y };
    G_.signNear.clear();
    if (resume && validProgress(resume) === course) applyProgress(resume);
    placeCart(G_.respawn.x, G_.respawn.y);
    safe(() => cartVis.reset());
    { const og = cartOrigin(body); G_.camX = og.x; G_.camY = og.y + 1; } G_.camLook = 0;
    // ボタン名をコースの仕掛けに合わせる
    if (ui.setButtonLabels) {
      const has = (t) => course.parts.some(p => p.type === t);
      const A = [has('lift') && 'リフト', has('gate') && '門', has('shuttle') && '左右へ'].filter(Boolean);
      const B = [has('launcher') && 'バネ', has('turntable') && '回転', has('cannon') && '発射'].filter(Boolean);
      ui.setButtonLabels({ a: A.length ? A.join('・') : 'リフト・門', b: B.length ? B.join('・') : 'バネ' });
    }
    G_.zones = zonesOf(course);
    G_.peakTilt = Math.max(baseMax(course), ...G_.zones.map(z => z.max));
    G_.maxTiltDeg = baseMax(course);
    G_.maxTilt = G_.maxTiltDeg * Math.PI / 180;
    input.maxTiltDeg = G_.maxTiltDeg; input.peakTiltDeg = G_.peakTilt; input.keyTilt = 0;
    updateTiltMax(0, true);
    input.tilt = 0; input.visTilt = 0; input.gyro.base = null; // 開始時の姿勢を基準に
    G_.state = 'play';
    ui.showScreen('hud');
    updateHUD(true);
    ui.toast && ui.toast(resume ? course.name + '　続きから' : course.name);
    if (ui.countdown) {
      G_.state = 'ready';
      const token = G_.startToken = {};
      Promise.resolve(ui.countdown(3)).then(() => { if (G_.startToken === token && G_.state === 'ready') G_.state = 'play'; });
    }
  }

  function respawn() {
    for (const p of G_.parts) if (p.rt.type === 'crumble' || p.rt.type === 'launcher' || p.rt.type === 'cannon') p.rt.reset();
    placeCart(G_.respawn.x, G_.respawn.y);
    body.cannonFlight = false;
    updateTiltMax(0, true);
    safe(() => cartVis.reset());
    G_.state = 'play';
    sfx.play('respawn');
  }

  function breakCart(reason) {
    if (G_.state !== 'play') return;
    G_.state = 'broken'; G_.stateTimer = BREAK_TIME;
    G_.breaks++;
    G_.lastBreak = reason;
    safe(() => cartVis.breakApart());
    ui.flash && ui.flash('break');
    sfx.play('break');
    sfx.setRoll(0, false);
    updateHUD(true);
  }

  function finishCourse() {
    G_.state = 'clear'; G_.stateTimer = 1.4;
    save.clearProgress();
    sfx.play('goal');
    sfx.setRoll(0, false);
  }

  function showResult() {
    const c = G_.course;
    const t = Math.round(G_.time * 100) / 100;
    const par = c.par || { gold: 90, silver: 120 };
    // メダルは集めた数で決まる：金＝ボルト全部＋黄金の歯車（歯車が無いコースはボルト全部）、銀＝ボルト全部、銅＝それ以外
    const hasGear = c.parts.some(p => p.type === 'goldgear');
    const allBolts = G_.bolts >= G_.boltsTotal;
    const medal = allBolts && (!hasGear || G_.goldgear) ? 'gold' : allBolts ? 'silver' : 'bronze';
    const timeBonus = Math.max(0, Math.round((par.silver - t) * 5));
    const score = G_.bolts * 10 + (G_.goldgear ? 200 : 0) + (G_.breaks === 0 ? 300 : 0) + timeBonus;
    const newBest = save.record(c.id, { time: t, score, medal, bolts: G_.bolts, gear: !!G_.goldgear });
    const idx = NORMAL.indexOf(c);
    G_.state = 'menu';
    const r = { courseId: c.id, nextId: c.ura ? null : ((NORMAL[idx + 1] || {}).id || null), time: t, bolts: G_.bolts, boltsTotal: G_.boltsTotal, breaks: G_.breaks, goldgear: G_.goldgear, hasGear, score, medal, newBest, timeBonus, boltsGained: G_.bolts, boltsMax: (save.best()[c.id] || {}).bolts || G_.bolts };
    G_.lastResult = r;
    pushCourses(); pushWallet();
    updateResumeUI();
    ui.showResult(r);
    ui.showScreen('result');
  }

  function pushCourses() {
    // 解放は best から計算する：最初のコース、または1つ前のコースをクリア済み（旧セーブの unlocked 一覧も有効）
    const best = save.best(), un = save.unlocked();
    const gold = {};
    NORMAL.forEach(c => { if (best[c.id] && best[c.id].medal === 'gold' && best[c.id].medalV === 2) gold[c.world ?? 1] = (gold[c.world ?? 1] || 0) + 1; });
    ui.setCourses(COURSES.map((c) => {
      const w = c.world ?? 1;
      let unlocked;
      if (c.ura) unlocked = (gold[w] || 0) >= (c.needGold ?? 5);
      else { const i = NORMAL.indexOf(c); unlocked = i === 0 || !!best[NORMAL[i - 1].id] || un.includes(c.id); }
      return {
        id: c.id, name: c.name, world: w, theme: c.theme || null, desc: c.desc, unlocked, best: best[c.id] || null,
        // 集めた数の表示用：ボルト総数・黄金の歯車の有無・取ったことがあるか（旧データは金メダルなら取得済み）
        boltsTotal: c.parts.filter(p => p.type === 'bolt').length, hasGear: c.parts.some(p => p.type === 'goldgear'),
        gearGot: !!(best[c.id] && (best[c.id].gear || (best[c.id].medal === 'gold' && best[c.id].medalV === 2))),
        ...(c.ura ? { ura: true, needGold: c.needGold ?? 5, goldCount: gold[w] || 0 } : {}),
      };
    }));
    pushWallet();
  }

  // ---- ボルトとスキン ----
  function wallet() {
    const best = save.best(), sk = save.skins();
    let total = 0; for (const k in best) total += best[k].bolts || 0;
    return { bolts: Math.max(0, total - sk.spent), sk };
  }
  function pushWallet() {
    if (!ui.setWallet) return;
    const { bolts, sk } = wallet();
    ui.setWallet({ bolts, skins: SKINS.map(s => ({ id: s.id, name: s.name, price: s.price, colors: s.colors, owned: sk.owned.includes(s.id), equipped: sk.equipped === s.id })) });
  }
  function applySkin() {
    const old = cartVis;
    scene.remove(old.object);
    cartVis = models.createCart(THREE, skinOf(save.skins().equipped));
    scene.add(cartVis.object);
    safe(() => cartVis.reset());
  }

  function updateHUD(force) {
    if (!force && G_.hudT > 0) return;
    G_.hudT = 0.1;
    ui.setHUD({ time: G_.time, bolts: G_.bolts, boltsTotal: G_.boltsTotal, breaks: G_.breaks, goldgear: G_.goldgear });
  }

  function pause(reason) {
    if (G_.state !== 'play' && G_.state !== 'broken' && G_.state !== 'ready') return;
    G_.pausedFrom = G_.state; G_.state = 'paused'; input.frozen = true;
    saveProgress();
    sfx.setRoll(0, false);
    ui.showScreen('pause', reason ? { reason } : undefined);
  }
  function resume() {
    if (G_.state !== 'paused') return;
    G_.state = (G_.pausedFrom === 'ready' ? 'play' : G_.pausedFrom) || 'play';
    input.frozen = false; input.tilt = 0; input.visTilt = 0; input.keyTilt = 0; input.clearKeys();
    ui.showScreen('hud');
  }

  // ---- 画面外の仕掛けを止める・当たり判定を近くだけにする（長いコース対策）----
  function partBounds(p) {
    const xs = [], ys = [];
    for (const k of ['x', 'x1', 'x2']) if (typeof p[k] === 'number') xs.push(p[k]);
    for (const k of ['y', 'y1', 'y2']) if (typeof p[k] === 'number') ys.push(p[k]);
    const ext = Math.max(p.len || 0, p.r || 0, p.h || 0, p.w || 0, Math.hypot(p.dx || 0, p.dy || 0), 4);
    return { x0: Math.min(...xs) - ext, x1: Math.max(...xs) + ext, y0: Math.min(...ys) - ext, y1: Math.max(...ys) + ext };
  }
  const near = { colliders: [], hazards: [] };
  function refreshNear() {
    if (!G_.course) return;
    const o = cartOrigin(body), x = o.x, y = o.y + 0.4;
    for (const rt of G_.runtimes) {
      const b = rt.bb;
      rt.active = !(x < b.x0 - ACT_X || x > b.x1 + ACT_X || y < b.y0 - ACT_Y || y > b.y1 + ACT_Y);
    }
    const R = 9;
    near.colliders.length = 0; near.hazards.length = 0;
    const inBox = (c, m) => {
      if (c.kind === 'seg') {
        const r = (c.r || 0) + m;
        return !(Math.max(c.ax, c.bx) + r < x - 0 || Math.min(c.ax, c.bx) - r > x + 0 || Math.max(c.ay, c.by) + r < y || Math.min(c.ay, c.by) - r > y);
      }
      return Math.abs(c.x - x) < c.r + m && Math.abs(c.y - y) < c.r + m;
    };
    for (const rt of G_.runtimes) {
      if (!rt.active) continue;
      for (const c of rt.colliders) if (inBox(c, R)) near.colliders.push(c);
      for (const h of rt.hazards) if (inBox(h, R + 3)) near.hazards.push(h);
    }
  }

  // 区間（tiltzone）に合わせて傾きの最大角をなめらかに変える。snap=true で即座に
  function updateTiltMax(dt, snap) {
    if (!G_.course || !G_.zones) return;
    const t = targetMax(G_.course, G_.zones, body.x);
    G_.maxTiltDeg = snap || !G_.zones.length ? t : slewMax(G_.maxTiltDeg, t, dt);
    G_.maxTilt = G_.maxTiltDeg * Math.PI / 180;
    input.maxTiltDeg = G_.maxTiltDeg;
  }

  // ---- 1ステップの物理と判定 ----
  function simStep(dt) {
    G_.simTime += dt;
    const ctx = { a: input.a, b: input.b, time: G_.simTime, sfx, cart: body, sig: G_.sig };
    for (const rt of G_.runtimes) if (rt.active) rt.update(dt, ctx);
    if (ui.setCombo) {
      const c = G_.runtimes.some(r => (r.type === 'ablift' || r.type === 'magnet') && r.active && r.comboNear);
      if (c !== G_.combo) { G_.combo = c; ui.setCombo(c); }
    }
    if (G_.state !== 'play') return;

    G_.time += dt;
    G_.grace -= dt;
    updateTiltMax(dt, false);
    const ang = physAngle(input.tilt, G_.maxTiltDeg);
    G_.gravAngle = ang;
    const og0 = cartOrigin(body);
    const world = { colliders: near.colliders, gx: G * Math.sin(ang), gy: -G * Math.cos(ang), ax: 0, ay: 0 };
    if (input.a && input.b) {
      const mc = near.colliders.filter(c => c.magnet);
      if (mc.length && G_.runtimes.some(r => r.type === 'magnet' && r.active && r.state.active)) world.mag = { cols: mc, tilt: input.tilt };
    }
    for (const rt of G_.runtimes) {
      if (!rt.force || !rt.active) continue;
      const f = rt.force(og0.x, og0.y);
      if (f) { world.ax += f.x; world.ay += f.y; }
    }
    const wasAir = !body.grounded;
    const r = stepCart(body, world, dt);
    G_.lastImpact = r.impact;
    if (unstick(body, r, input.tilt, dt)) sfx.play('spring');
    const exempt = breakExempt(body, dt);

    // 崩れる足場：車輪が乗ったら作動
    for (const col of r.wheelCols) if (col.owner && col.owner.touch) col.owner.touch(ctx);
    if (body.grounded) { if (wasAir && G_.air > 0.15) sfx.play('land', r.impact); G_.air = 0; } else G_.air += dt;

    const og1 = cartOrigin(body);
    // 破損判定
    if (G_.grace <= 0) {
      if (r.impact > BREAK_SPEED && !exempt) return breakCart('impact');
      if (r.bodyHit) {
        const ux = -Math.sin(body.a), uy = Math.cos(body.a);
        const gl = Math.hypot(world.gx, world.gy);
        const dot = (ux * -world.gx + uy * -world.gy) / gl;
        const lean = Math.acos(Math.max(-1, Math.min(1, dot)));
        if (lean > 110 * Math.PI / 180) return breakCart('flip');
        // 荷台が横倒しのまま車輪も着かず動けない状態は壊れた扱い（車輪が接地している間は適用しない）
        if (lean > 70 * Math.PI / 180 && !body.grounded) { G_.flipT = (G_.flipT || 0) + dt; if (G_.flipT > 0.6) return breakCart('flip'); } else G_.flipT = 0;
      } else G_.flipT = 0;
    }
    if (hitsHazard(body, near.hazards)) return breakCart('hazard');
    if (og1.y < (G_.course.killY ?? -10)) return breakCart('fall');

    // 取得物・チェックポイント・ゴール・看板
    for (const p of G_.parts) {
      const rt = p.rt;
      if (!rt.trigger || !rt.active) continue;
      const hit = rt.trigger(og1.x, og1.y);
      switch (rt.type) {
        case 'bolt':
          if (hit) {
            rt.state.collected = true; G_.bolts++; sfx.play('bolt'); updateHUD(true);
            if (rt.batchIndex != null) G_.boltBatch.collect(rt.batchIndex); else p.hideT = 0.35;
          }
          break;
        case 'goldgear':
          if (hit) { rt.state.collected = true; G_.goldgear = true; sfx.play('gold'); p.hideT = 0.35; ui.toast && ui.toast('黄金の歯車を見つけた！'); }
          break;
        case 'checkpoint': {
          const i = G_.runtimes.indexOf(rt);
          if (hit && !rt.state.active) {
            rt.state.active = true; G_.respawn = { x: rt.part.x, y: rt.part.y }; G_.cpIndex = i;
            sfx.play('checkpoint'); ui.toast && ui.toast('チェックポイント'); ui.flash && ui.flash('check');
            saveProgress();
          }
          break;
        }
        case 'goal':
          if (hit) return finishCourse();
          break;
        case 'sign': {
          if (hit && !G_.signNear.has(rt)) { G_.signNear.add(rt); ui.toast && ui.toast(rt.part.text); }
          if (!hit) G_.signNear.delete(rt);
          break;
        }
      }
    }
  }

  // ---- 見た目の更新 ----
  function render(dt) {
    // 台車
    const o = cartVis.object;
    const org = cartOrigin(body);
    o.position.set(org.x, org.y, 0);
    o.rotation.z = body.a;
    if (cartVis.wheelL) cartVis.wheelL.rotation.z = body.spinL;
    if (cartVis.wheelR) cartVis.wheelR.rotation.z = body.spinR;
    const wTL = cartVis.wheelTopL || cartVis.wheelTL, wTR = cartVis.wheelTopR || cartVis.wheelTR;
    if (wTL) wTL.rotation.z = body.spinTL;
    if (wTR) wTR.rotation.z = body.spinTR;
    const speed = Math.hypot(body.vx, body.vy);
    const st = G_.state === 'broken' ? 'panic' : G_.state === 'clear' ? 'cheer' : !body.grounded ? 'air' : speed > 0.3 ? 'roll' : 'idle';
    safe(() => cartVis.update(dt, { tilt: input.tilt, speed, airborne: !body.grounded, state: st }));
    if (G_.state === 'play') sfx.setRoll(speed, body.grounded);

    // 仕掛け
    for (const p of G_.parts) {
      const s = p.rt.state;
      if (!p.rt.active) { p.wrap.visible = false; continue; }
      if (p.vis && p.vis.update) { safe(() => p.vis.update(dt, s)); }
      else if (p.vis) {
        if (ROTATING.has(p.rt.type)) p.wrap.rotation.z = s.angle;
        else p.wrap.position.set(s.offset.x, s.offset.y, 0);
      }
      if (p.hideT > 0) { p.hideT -= dt; if (p.hideT <= 0) p.gone = true; }
      p.wrap.visible = !p.gone && p.rt.active;
    }

    // カメラ：先読み追従＋重力と同じだけロール
    const look = Math.max(-3, Math.min(3, body.vx * 0.45));
    G_.camLook += (look - G_.camLook) * (1 - Math.exp(-dt * 2));
    const tx = org.x + G_.camLook, ty = org.y + 1.2 + Math.max(-1.5, Math.min(1.5, body.vy * 0.12));
    const k = 1 - Math.exp(-dt * 5);
    G_.camX += (tx - G_.camX) * k; G_.camY += (ty - G_.camY) * k;
    const dist = camera.aspect < 1 ? 15 / Math.pow(camera.aspect, 0.75) : 15;
    camera.position.set(G_.camX, G_.camY + 0.8, dist);
    camera.rotation.set(-0.05, 0, (input.visTilt ?? input.tilt) * G_.maxTilt);
    sun.position.set(G_.camX + sunOff.x, G_.camY + sunOff.y, sunOff.z);
    sun.target.position.set(G_.camX, G_.camY, 0);
    if (G_.boltBatch) safe(() => G_.boltBatch.update(dt));
    if (G_.bg && G_.bg.update) safe(() => G_.bg.update(dt, camera));

    renderer.render(scene, camera);
  }

  // ---- ループ ----
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    checkSize();
    input.update(dt);
    // 許可不要の端末でセンサーが届いたら UI に伝える（スワイプ用パッドを隠す）
    if (!gyroReported && input.gyro.active && ui.setGyroStatus) { gyroReported = true; ui.setGyroStatus('granted'); }
    // いったん届いたセンサーが2.5秒以上止まったら（枠の制限など）スワイプ傾きに切り替える
    if (input.gyro.active && !G_.gyroLost && G_.state === 'play' && performance.now() - input.gyro.lastEvent > 2500 && ui.setGyroStatus) {
      G_.gyroLost = true; ui.setGyroStatus('unsupported');
    } else if (G_.gyroLost && performance.now() - input.gyro.lastEvent < 500) { G_.gyroLost = false; ui.setGyroStatus && ui.setGyroStatus('granted'); }
    if (G_.state === 'play' || G_.state === 'ready') ui.setHUD({ tilt: input.tilt });
    const ev = input.consume();
    if (ev.pause) { if (G_.state === 'paused') resume(); else pause(); }
    if (ev.retry && (G_.state === 'play' || G_.state === 'paused')) { ui.showScreen('hud'); G_.state = 'play'; respawn(); }

    if (G_.state !== 'paused' && G_.state !== 'menu') {
      acc += dt;
      let n = 0;
      refreshNear();
      while (acc >= STEP && n < 8) { simStep(STEP); acc -= STEP; n++; }
      if (n === 8) acc = 0;
      if (G_.state === 'broken') { G_.stateTimer -= dt; if (G_.stateTimer <= 0) respawn(); }
      if (G_.state === 'clear') { G_.stateTimer -= dt; if (G_.stateTimer <= 0) showResult(); }
      G_.hudT -= dt;
      if (G_.state === 'play') updateHUD(false);
    } else acc = 0;
    render(G_.state === 'paused' ? 0 : dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 画面の向き「横固定」：Android 等では screen.orientation.lock を試す。使えない（iPhone など）ときは UI が CSS で90°回転する
  function applyOrientationLock() {
    const so = screen.orientation;
    if (!so) return;
    try {
      if (settings.orientation === 'landscape' && so.lock) {
        Promise.resolve(so.lock('landscape')).then(() => ui.setNativeLandscape && ui.setNativeLandscape(true)).catch(() => ui.setNativeLandscape && ui.setNativeLandscape(false));
      } else if (so.unlock) { so.unlock(); ui.setNativeLandscape && ui.setNativeLandscape(false); }
    } catch (e) { ui.setNativeLandscape && ui.setNativeLandscape(false); }
  }

  function enterFullscreen() {
    const el = document.documentElement;
    const f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!f) return 'unsupported';
    try {
      const r = f.call(el, { navigationUI: 'hide' });
      Promise.resolve(r).then(() => applyOrientationLock()).catch(() => {});
      return 'ok';
    } catch (e) { return 'unsupported'; }
  }
  function exitFullscreen() {
    try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* 無視 */ }
    return 'ok';
  }

  // ---- UI から呼ばれるもの ----
  const handlers = {
    onStart: (id) => { sfx.unlock(); if (isTouch) enterFullscreen(); applyOrientationLock(); startCourse(id); },
    // 全画面（ユーザー操作の中で呼ぶ）。'ok' | 'unsupported'。iPhone の Safari は API が無いので 'unsupported'
    onFullscreen: () => (document.fullscreenElement || document.webkitFullscreenElement) ? exitFullscreen() : enterFullscreen(),
    onResume: () => resume(),
    onRetry: () => { if (!G_.course) return; ui.showScreen('hud'); G_.state = 'play'; respawn(); },
    onRestartCourse: () => { if (G_.course) startCourse(G_.course.id); },
    onQuit: () => { saveProgress(); G_.state = 'menu'; sfx.setRoll(0, false); pushCourses(); updateResumeUI(); ui.showScreen('select'); },
    // 続きから：保存した途中経過のチェックポイントから再開（UI が先に 'hud' に切り替えて呼ぶ）
    onContinue: () => {
      const p = save.progress();
      if (!validProgress(p)) { save.clearProgress(); updateResumeUI(); ui.toast && ui.toast('続きのデータが見つかりません'); ui.showScreen('select'); return; }
      sfx.unlock(); if (isTouch) enterFullscreen();
      startCourse(p.courseId, p);
    },
    onSettings: (s) => { const o = settings.orientation; settings = { ...settings, ...s }; save.setSettings(settings); applySettings(); if (settings.orientation !== o) applyOrientationLock(); },
    // ボタン押下の中で同期的に呼ぶこと（iOS の許可ダイアログ）
    // 戻り値は 'granted'|'denied'|'unsupported' の Promise（UI が表示とスワイプ切替に使う）
    onRequestGyro: () => {
      sfx.unlock();
      return input.requestGyro().then(ok => {
        gyroReported = true;
        if (ok) return 'granted';
        const why = input.gyro.reason;
        const msg = {
          denied: '傾きセンサーが許可されませんでした。スワイプで傾けます（Safariの設定→サイトの設定→モーションと方向、で許可できます）',
          blocked: 'この画面の中では許可ダイアログを出せません。スワイプで傾けます。ブラウザで直接開くとセンサーが使えることがあります',
          'no-events': 'センサーの値が届きません（埋め込み枠が遮断している可能性）。スワイプで傾けます',
          'no-api': 'この端末・ブラウザは傾きセンサーに対応していません。スワイプで傾けます',
        }[why];
        if (msg && ui.toast) ui.toast(msg, 5000);
        G_.gyroReason = why;
        return why === 'denied' ? 'denied' : 'unsupported';
      });
    },
    onRecenter: () => { input.recenter(); },
    onPause: () => pause(),
    onBuySkin: (id) => {
      const s = SKINS.find(s => s.id === id); if (!s) return 'owned';
      const { bolts, sk } = wallet();
      if (sk.owned.includes(id)) return 'owned';
      if (bolts < s.price) return 'poor';
      sk.owned.push(id); sk.spent += s.price; save.setSkins(sk); pushWallet(); return 'ok';
    },
    onEquipSkin: (id) => {
      const sk = save.skins(); if (!sk.owned.includes(id)) return 'poor';
      sk.equipped = id; save.setSkins(sk); applySkin(); pushWallet(); return 'ok';
    },
    // UI が画面を90°回した／戻した（画面の向き「横固定」）
    onRotate: () => { input.gyro.base = null; resizeLater(); },
  };

  pushCourses();
  updateResumeUI();
  // タブを閉じる・隠す時に保存。隠れたらポーズする
  const onHide = () => { saveProgress(); };
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { onHide(); pause('away'); } });
  window.addEventListener('pagehide', () => pause('away'));
  window.addEventListener('blur', () => pause('away'));
  ui.showScreen('title');

  const debug = {
    G: G_, body, input, renderer, scene, camAspect: () => camera.aspect.toFixed(3),
    setTilt: (v) => { input.override = v; },
    press: (a, b) => { input.forceA = a; input.forceB = b; },
    teleport: (x, y) => placeCart(x, y),
    step: (n = 1) => { for (let i = 0; i < n; i++) simStep(STEP); },
  };
  return { handlers, debug };
}
