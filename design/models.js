// design/models.js — ゼンマイ・キャリー コード版モデル（台車コロ車・ロボのネジまる・仕掛け・足場・背景）
// Blender 版（design/blender/make_models.py）と同じ寸法・配色。GLB に差し替えても戻り値の形は同じ。
//
// 座標：x 右・y 上・z 手前（1 = 約1m）。コースの部品は世界座標でそのまま置く（object を動かさなくてよい）。
// 軽量化：静的な部品は「頂点カラー付きの1メッシュ」にまとめる（1部品 = 1〜3ドローコール）。
//         テクスチャはすべて canvas 生成で 512px 以下。マテリアルは MATERIALS を共有する。
//         girder（フェルトのレーン）は createGirderBatch() で全部を2ドローコールにできる。bolt は createBoltBatch() で1ドローコール。
//
// partState（ゲーム本体の取り決め）：{ t, offset:{x,y}, angle, open, press, shake, fallen, active, collected }
//   update(dt) を partState なしで呼ぶと、プレビュー用に自分で動く（デモ動作）。

import { getSkin } from './skins.js?v=20261216c';
import { feltCanvas, feltOverlay, FELT, FELT_NATURE } from '../ui/felt.js?v=20261216c';   // UI と共通のフェルト＋縫い目（canvas 生成）


// ---------------- パレット（Blender 版と同じ色） ----------------
export const PALETTE = {
  brass: '#c9a04a', brassLight: '#e8c877', brassDark: '#8a6a2a',
  copper: '#b0643a', copperDark: '#7a4024',
  iron: '#3d434a', ironDark: '#25292e',
  wood: '#b07a42', woodDark: '#6e4826',
  cream: '#f3e7c8', enamel: '#ece6d4',
  paint: '#2f9a96', paintDark: '#1f6a6a',
  face: '#14232a', lcd: '#5ff5da',
  lamp: '#ffc56b', danger: '#e2502f', dangerDark: '#8e2a1a',
  gold: '#ffcf3a', goldDark: '#c08a12',
  rubber: '#2b2725', bp: '#1d4a52', bpDeep: '#12303a',
};
const C = PALETTE;

// 当たり判定・配置に使う寸法（game 側と共有）
// 台車：四角い箱（幅×高さ×奥行き、中心 y=bodyCY、角丸 bodyR）＋左右の車輪。顔は箱の正面中央
export const CART_DIMS = { wheelR: 0.32, wheelBase: 1.1, wheelY: -0.15, bedTop: 0.07, bedLen: 1.36, height: 1.62,
  // 頭上の車輪（四角い見た目・接地は円 r=wheelR のまま）。バネとアームは見た目だけで当たり判定なし
  topWheelY: 0.95, topWheelR: 0.32, topWheelBase: 1.1, topWheelSide: 0.27 };
export const PART_DIMS = {
  girderThick: 0.3, depth: 0.6, launcherJump: 0.4, gateWidth: 0.36, gateExtra: 0.2,
  hammerHeadR: 0.45, rotorHubRatio: 0.25, pickupR: 0.6,
};
// 推奨の背景色・霧（game 側で scene.background / scene.fog に使える）
export const SCENE_COLORS = { background: '#0d2229', fog: '#12303a', fogNear: 26, fogFar: 70 };

// 共有マテリアル。最初に createXxx を呼んだ時に中身が入る（initModels(THREE) で先に作ってもよい）
export const MATERIALS = {};

// =====================================================================
// 共通キット（THREE ごとに1回だけ作る）
// =====================================================================
let K = null;
export function initModels(THREE) {
  if (K && K.THREE === THREE) return K;
  const T = THREE;
  const G = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl6: new T.CylinderGeometry(1, 1, 1, 6),
    cyl8: new T.CylinderGeometry(1, 1, 1, 8),
    cyl12: new T.CylinderGeometry(1, 1, 1, 12),
    cyl16: new T.CylinderGeometry(1, 1, 1, 16),
    sph: new T.SphereGeometry(1, 12, 8),
    sphHi: new T.SphereGeometry(1, 18, 12),
    plane: new T.PlaneGeometry(1, 1),
  };
  G.endGear = gearGeo(T, 0.2, 0.155, 8, 0.0, 0.06);
  G.hubGear = gearGeo(T, 1.0, 0.84, 12, 0.0, 1, 0);
  G.bigGear = gearGeo(T, 1.0, 0.9, 24, 0.12, 1, 6);
  G.midGear = gearGeo(T, 1.0, 0.88, 16, 0.14, 1, 5);
  G.spikeGear = spikeGeo(T, 1.0, 0.72, 10, 0.16);
  G.spring = springGeo(T);

  const tex = {
    halo: haloTexture(T),
    dust: dotTexture(T),
    belt: beltTexture(T),
    blueprint: blueprintTexture(T),
    sky: skyTexture(T),
    badgeA: badgeTexture(T, 'A', C.paint),
    badgeB: badgeTexture(T, 'B', C.copper),
  };
  const std = (o) => new T.MeshStandardMaterial({ metalness: 0.3, roughness: 0.55, ...o });
  const mats = {
    vc: std({ vertexColors: true }),                                   // まとめた静的メッシュ全般
    vcMatte: new T.MeshLambertMaterial({ vertexColors: true }),        // 背景（安い）
    glow: new T.MeshBasicMaterial({ vertexColors: true }),             // 光る部品（ランプ・液晶）まとめ
    lcd: new T.MeshBasicMaterial({ color: C.lcd }),
    lamp: new T.MeshBasicMaterial({ color: C.lamp }),
    danger: new T.MeshBasicMaterial({ color: '#ff6a3d' }),
    gold: std({ color: C.gold, metalness: 0.55, roughness: 0.3, emissive: '#5a3a00', emissiveIntensity: 0.6 }),
    halo: new T.MeshBasicMaterial({ map: tex.halo, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: C.lamp }),
    haloTeal: new T.MeshBasicMaterial({ map: tex.halo, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#7ff0e0' }),
    dust: new T.PointsMaterial({ map: tex.dust, size: 0.12, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#ffe2a8', opacity: 0.55 }),
    wind: new T.PointsMaterial({ map: tex.dust, size: 0.22, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#c8fff4', opacity: 0.8 }),
    wall: new T.MeshBasicMaterial({ map: tex.blueprint, vertexColors: true }),
    sky: new T.MeshBasicMaterial({ map: tex.sky, depthWrite: false, fog: false }),
    badgeA: new T.MeshBasicMaterial({ map: tex.badgeA, transparent: true }),
    badgeB: new T.MeshBasicMaterial({ map: tex.badgeB, transparent: true }),
    belt: std({ map: tex.belt, metalness: 0.1, roughness: 0.8 }),
    steel: std({ color: '#cfd6da', metalness: 0.7, roughness: 0.25 }),
  };
  // フェルトのレーン用マテリアル（種類ごとに上面と側面の2枚。Lambert で軽く）。テクスチャは 256px 幅
  K_felt = {};
  const bgCv = document.createElement('canvas'); bgCv.width = bgCv.height = 256;
  { const g = bgCv.getContext('2d'); g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, 256, 256); g.drawImage(feltOverlay(256), 0, 0); }   // つなぎ目の出ない繊維だけのタイル
  const bgTex = new T.CanvasTexture(bgCv);
  bgTex.wrapS = bgTex.wrapT = T.RepeatWrapping; bgTex.colorSpace = T.SRGBColorSpace; bgTex.anisotropy = 2;
  for (const [kind, [topK, sideK]] of Object.entries(LANE_KINDS)) {
    const mk = (spec, w, h, opts) => {
      const t = new T.CanvasTexture(feltCanvas({ base: (FELT[spec] || FELT_EXTRA[spec]).base, stitch: (FELT[spec] || FELT_EXTRA[spec]).stitch, w, h, ...opts }));
      t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return new T.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.32 });   // 少し自己発光させて、暗い背景でも縫い目がはっきり見える
    };
    K_felt[kind] = {
      top: mk(topK, 256, 104, { border: true, inset: 9, seam: 'h', seed: 3 + kind.length }),
      side: mk(sideK, 256, 80, { border: true, inset: 9, seam: null, seed: 21 + kind.length }),
    };
  }
  mats.feltTop = K_felt.girder.top; mats.feltSide = K_felt.girder.side;
  { // 台車の箱（青緑のフェルト）と顔のパーツ
    const t = new T.CanvasTexture(feltCanvas({ base: '#3aa6a0', stitch: '#f7eed9', w: 256, h: 256, border: true, inset: 16, seed: 31 }));
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    mats.feltCart = new T.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.3 });
    mats.faceWhite = new T.MeshBasicMaterial({ color: '#fff8e6' });
    mats.faceDark = new T.MeshBasicMaterial({ color: '#2b2238' });
    mats.faceCheek = new T.MeshBasicMaterial({ color: '#f09a96', transparent: true, opacity: 0.8 });
    mats.faceThread = new T.MeshBasicMaterial({ color: '#2b2238' });
  }
  { // 危険物（ハンマーの頭）用の赤いフェルト
    const t = new T.CanvasTexture(feltCanvas({ base: '#c8452e', stitch: '#f7eed9', w: 256, h: 256, border: true, inset: 14, seed: 77 }));
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    mats.feltHazard = new T.MeshLambertMaterial({ map: t });
  }
  for (const k of Object.keys(MATERIALS)) delete MATERIALS[k];
  Object.assign(MATERIALS, mats);
  K = { THREE: T, G, tex, mat: mats, bgTex };
  return K;
}

// 頂点カラー付きジオメトリをまとめるビルダー
function builder(T) {
  const list = [];
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), p = new T.Vector3();
  const col = new T.Color();
  let frame = null;
  const api = {
    frame(mat) { frame = mat; return api; },
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
      if (frame) m.premultiply(frame);
      g.applyMatrix4(m);
      col.set(color);
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new T.BufferAttribute(c, 3));
      list.push(g);
      return api;
    },
    // (x1,y1)→(x2,y2) の角材（太さ t、奥行き d）
    beam(x1, y1, x2, y2, z, t, d, color) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      return api.add(K.G.box, color, (x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, Math.atan2(y2 - y1, x2 - x1), len, t, d);
    },
    // z 向きの円柱（円盤）
    disc(geo, color, x, y, z, r, len) { return api.add(geo, color, x, y, z, Math.PI / 2, 0, 0, r, len, r); },
    build() {
      let n = 0;
      for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3);
      let o = 0;
      for (const g of list) {
        pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); colr.set(g.attributes.color.array, o);
        o += g.attributes.position.count * 3;
        g.dispose();
      }
      const out = new T.BufferGeometry();
      out.setAttribute('position', new T.BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.BufferAttribute(nor, 3));
      out.setAttribute('color', new T.BufferAttribute(colr, 3));
      out.computeBoundingSphere();
      list.length = 0;
      return out;
    },
    mesh(material) { const me = new T.Mesh(api.build(), material || K.mat.vc); return me; },
  };
  return api;
}

// ---------------- 形のジェネレーター ----------------
function gearGeo(T, rOut, rRoot, teeth, hole, depth, spokes = 0) {
  const s = new T.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [[rRoot, a], [rOut, a + step * 0.16], [rOut, a + step * 0.42], [rRoot, a + step * 0.58]];
    pts.forEach(([r, ang], j) => {
      const x = r * Math.cos(ang), y = r * Math.sin(ang);
      if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
  }
  s.closePath();
  if (hole > 0) { const h = new T.Path(); h.absarc(0, 0, hole * rOut, 0, Math.PI * 2, true); s.holes.push(h); }
  if (spokes > 0) {
    const ri = rOut * 0.3, ro = rRoot * 0.78, gap = 0.22;
    for (let k = 0; k < spokes; k++) {
      const a1 = (k / spokes) * Math.PI * 2 + gap, a2 = ((k + 1) / spokes) * Math.PI * 2 - gap;
      const h = new T.Path();
      h.moveTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
      h.absarc(0, 0, ro, a1, a2, false);
      h.lineTo(Math.cos(a2) * ri, Math.sin(a2) * ri);
      h.absarc(0, 0, ri, a2, a1, true);
      s.holes.push(h);
    }
  }
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 });
  g.translate(0, 0, -depth / 2);
  g.deleteAttribute('uv');
  return g;
}
function spikeGeo(T, rOut, rIn, n, hole) {
  const s = new T.Shape();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = a + Math.PI / n;
    const p1 = [Math.cos(a - Math.PI / n * 0.55) * rIn, Math.sin(a - Math.PI / n * 0.55) * rIn];
    if (i === 0) s.moveTo(...p1); else s.lineTo(...p1);
    s.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    s.lineTo(Math.cos(a + Math.PI / n * 0.55) * rIn, Math.sin(a + Math.PI / n * 0.55) * rIn);
    s.lineTo(Math.cos(b) * rIn * 0.96, Math.sin(b) * rIn * 0.96);
  }
  s.closePath();
  const h = new T.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h);
  const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -0.5);
  g.deleteAttribute('uv');
  return g;
}
function springGeo(T) {
  class Helix extends T.Curve {
    getPoint(t, out = new T.Vector3()) { const a = t * Math.PI * 2 * 5; return out.set(Math.cos(a) * 0.5, t, Math.sin(a) * 0.5); }
  }
  const g = new T.TubeGeometry(new Helix(), 70, 0.06, 5, false);
  g.deleteAttribute('uv');
  return g; // 半径0.5・高さ1。scale で大きさを合わせる
}

// ---------------- canvas テクスチャ（すべて 512px 以下） ----------------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(T, c, { repeat = false, srgb = true } = {}) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
function haloTexture(T) {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return toTex(T, c);
}
function dotTexture(T) {
  const [c, g] = canvas(32, 32);
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return toTex(T, c);
}
function beltTexture(T) {
  // 1タイル = 0.5m。矢印は +u（x1→x2）向き
  const [c, g] = canvas(128, 64);
  g.fillStyle = '#4a3326'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#5a3f2e';
  for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 8, 64);
  g.fillStyle = '#f7eed9';
  g.beginPath(); g.moveTo(40, 14); g.lineTo(80, 32); g.lineTo(40, 50); g.lineTo(52, 32); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 60, 128, 4);
  return toTex(T, c, { repeat: true });
}
function blueprintTexture(T) {
  // 設計図の壁。1タイル = 12m。白線は控えめにして台車と仕掛けが目立つようにする
  const S = 512, [c, g] = canvas(S, S);
  g.fillStyle = '#1b4650'; g.fillRect(0, 0, S, S);
  // 紙のむら
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rnd() < 0.5 ? '10,30,36' : '40,90,98'},0.18)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(220,245,240,0.06)'; g.lineWidth = 1;
  for (let i = 0; i <= S; i += 16) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, S); g.stroke(); g.beginPath(); g.moveTo(0, i + 0.5); g.lineTo(S, i + 0.5); g.stroke(); }
  g.strokeStyle = 'rgba(220,245,240,0.12)';
  for (let i = 0; i <= S; i += 128) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, S); g.stroke(); g.beginPath(); g.moveTo(0, i + 0.5); g.lineTo(S, i + 0.5); g.stroke(); }
  g.strokeStyle = 'rgba(235,250,245,0.28)'; g.lineWidth = 1.5;
  const gear = (cx, cy, r, n) => {
    g.beginPath();
    for (let i = 0; i <= n * 4; i++) {
      const a = (i / (n * 4)) * Math.PI * 2, rr = (i % 4 < 2) ? r : r * 0.86;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.25, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - r * 1.2, cy); g.lineTo(cx + r * 1.2, cy); g.moveTo(cx, cy - r * 1.2); g.lineTo(cx, cy + r * 1.2);
    g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
  };
  gear(120, 140, 70, 14); gear(214, 196, 36, 9); gear(380, 360, 90, 18); gear(110, 400, 44, 10);
  // 寸法線と文字のような線
  g.lineWidth = 1;
  const dim = (x1, y1, x2, y2) => {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    for (const [x, y] of [[x1, y1], [x2, y2]]) { g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.stroke(); }
  };
  dim(40, 250, 200, 250); dim(290, 250, 290, 480); dim(300, 60, 480, 60);
  g.fillStyle = 'rgba(235,250,245,0.22)';
  for (let k = 0; k < 6; k++) for (let j = 0; j < 9; j++) g.fillRect(300 + j * 20, 90 + k * 14, 12 + ((j * 7 + k * 3) % 5) * 2, 3);
  g.beginPath(); g.arc(380, 360, 140, -0.4, 0.9); g.stroke();
  return toTex(T, c, { repeat: true });
}
function skyTexture(T) {
  // 窓の外の夜空（カメラに付いて動く＝とても遠くに見える）。月は中央上
  const [c, g] = canvas(512, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#0a1630'); gr.addColorStop(0.6, '#163a58'); gr.addColorStop(1, '#2a5a6a');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(255,250,230,${0.3 + rnd() * 0.7})`;
    const s = rnd() < 0.9 ? 1 : 2; g.fillRect(rnd() * 512, rnd() * 200, s, s);
  }
  const mx = 300, my = 70;
  const mg = g.createRadialGradient(mx, my, 10, mx, my, 70);
  mg.addColorStop(0, 'rgba(255,236,190,0.5)'); mg.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = mg; g.fillRect(mx - 70, my - 70, 140, 140);
  g.fillStyle = '#fff1cc'; g.beginPath(); g.arc(mx, my, 24, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(200,180,140,0.45)';
  for (const [dx, dy, r] of [[-8, -5, 5], [6, 8, 4], [9, -9, 3], [-4, 11, 2.5]]) { g.beginPath(); g.arc(mx + dx, my + dy, r, 0, Math.PI * 2); g.fill(); }
  return toTex(T, c);
}
function badgeTexture(T, letter, color) {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#5a3a1c'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.brassLight; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(32, 32, 23, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff8e6'; g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(letter, 32, 34);
  return toTex(T, c);
}
function textTexture(T, text, w = 512, h = 256) {
  const [c, g] = canvas(w, h);
  g.drawImage(feltCanvas({ base: FELT.cream.base, stitch: FELT.cream.stitch, w, h, border: true, inset: 16, seed: 9 }), 0, 0);   // 縫い目つきのクリーム色フェルト
  g.fillStyle = '#3a2414'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = String(text).split('\n');
  const size = lines.length > 2 ? 40 : 48;
  g.font = `bold ${size}px "Hiragino Maru Gothic ProN", "Yu Gothic", system-ui, sans-serif`;
  lines.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.25, w - 40));
  return toTex(T, c);
}

const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// =====================================================================
// フェルトのレーン（足場）。上面が y=0、x 方向に長さ L、奥行き 0.6、厚み 0.3（下側）。
// 断面は角を丸めた詰め物の形。上面（地の色＋中央と縁の縫い目）と側面（別の色＋へりの縫い目）の2メッシュ。
// 縫い目・繊維は canvas のテクスチャ（1.6m ごとに繰り返し＝縫い合わせたパネルのつなぎ目に見える）。
// =====================================================================
const DOOR_COLORS = ['#e2502f', '#2f9a96', '#f2c443', '#7a5ab0'];
const LANE_KINDS = {   // [上面, 側面]（色は ui/felt.js の FELT と同じ）
  girder: ['rust', 'mustard'],     // ふつうの足場：上面（走る面）はさび色、正面は辛子色
  lift: ['mustard', 'cream'],      // 動く足場（リフト）：クリーム色の正面で見分ける
  seesaw: ['cream', 'rust'],       // シーソー
  crumble: ['brown', 'rust'],      // 崩れる足場（古い茶色のフェルト）
  launcher: ['mustard', 'rust'],   // バネ板
  belt: ['brown', 'brown'],        // ベルトコンベアの本体
  gate: ['rust', 'rust'],          // 門
  shuttle: ['cream', 'teal'],      // シャトル（横に動くリフト）：クリーム色の上面とこん色の正面
  buoy: ['rust', 'cream'],         // ブイ（沈む浮き足場）
  ice: ['ice', 'iceDeep'],         // 氷の足場
  turntable: ['mustard', 'brown'], // ターンテーブル
  ferry: ['cream', 'brown'],       // v5 自動往復の足場
  door: ['rust', 'brown'],         // v5 扉
  ablift: ['teal', 'cream'],       // v6 ABリフト
  magnet: ['teal', 'brown'],       // v6 磁石レール
  wheel: ['cream', 'rust'],        // v8 観覧車のゴンドラ
};
const FELT_EXTRA = { ice: { base: '#cdeaf2', stitch: '#ffffff' }, iceDeep: { base: '#8fc4d8', stitch: '#f2fbff' } };
let K_felt = {};
const LANE = { H: 0.42, ZF: 0.3, ZB: -0.3, R: 0.1, N: 4, TILE_U: 1.6 };   // 見た目の厚みは 0.42（当たり判定の厚み 0.3 より下に少し出す）
let _laneProf = null;
function laneProfiles() {
  if (_laneProf) return _laneProf;
  const { H, ZF, ZB, R, N } = LANE;
  const top = [[ZB, 0], [ZF - R, 0]];
  for (let i = 1; i <= N; i++) { const a = (Math.PI / 2) * (1 - i / N); top.push([ZF - R + Math.cos(a) * R, -R + Math.sin(a) * R]); }
  const side = [[ZF, -R], [ZF, -(H - R)]];
  for (let i = 1; i <= N; i++) { const a = -(Math.PI / 2) * (i / N); side.push([ZF - R + Math.cos(a) * R, -(H - R) + Math.sin(a) * R]); }
  const outline = [...top, ...side.slice(0), [ZB, -H]];
  _laneProf = { top, side, outline };
  return _laneProf;
}
function profGeo(T, pts, L) {
  const n = pts.length, pos = [], nor = [], uv = [], idx = [];
  const s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = s[n - 1];
  const segN = [];
  for (let i = 0; i < n - 1; i++) { const tz = pts[i + 1][0] - pts[i][0], ty = pts[i + 1][1] - pts[i][1], l = Math.hypot(tz, ty) || 1; segN.push([-ty / l, tz / l]); }  // [ny, nz] ← (z,y) の接線を90度回す
  for (let i = 0; i < n; i++) {
    const a = segN[Math.max(0, i - 1)], b = segN[Math.min(n - 2, i)];
    let ny = a[0] + b[0], nz = a[1] + b[1]; const l = Math.hypot(ny, nz) || 1; ny /= l; nz /= l;
    for (const x of [0, L]) { pos.push(x, pts[i][1], pts[i][0]); nor.push(0, ny, nz); uv.push(x / LANE.TILE_U, s[i] / tot); }
  }
  for (let i = 0; i < n - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  return { pos, nor, uv, idx };
}
function capGeo(T, outline, L) {
  const pos = [], nor = [], uv = [], idx = [];
  const n = outline.length;
  for (const [x, nx] of [[0, -1], [L, 1]]) {
    const base = pos.length / 3;
    for (const [z, y] of outline) { pos.push(x, y, z); nor.push(nx, 0, 0); uv.push(0.03, 0.5); }
    for (let i = 1; i < n - 1; i++) { if (nx < 0) idx.push(base, base + i, base + i + 1); else idx.push(base, base + i + 1, base + i); }
  }
  return { pos, nor, uv, idx };
}
function toGeo(T, parts) {
  let off = 0; const pos = [], nor = [], uv = [], idx = [];
  for (const p of parts) { pos.push(...p.pos); nor.push(...p.nor); uv.push(...p.uv); for (const i of p.idx) idx.push(i + off); off += p.pos.length / 3; }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const _laneCache = new Map();
function laneGeos(T, L) {
  const key = L.toFixed(2);
  if (_laneCache.has(key)) return _laneCache.get(key);
  const P = laneProfiles();
  const r = { top: toGeo(T, [profGeo(T, P.top, L)]), side: toGeo(T, [profGeo(T, P.side, L), capGeo(T, P.outline, L)]) };
  _laneCache.set(key, r);
  return r;
}
// 箱（UV をメートル単位にして、フェルトの縫い目が箱の大きさに関係なく同じ間隔で出る）
function feltBoxGeo(T, w, h, d) {
  const g = new T.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    let a, b;
    if (ax > 0.5) { a = p.getZ(i); b = p.getY(i); } else if (ay > 0.5) { a = p.getX(i); b = p.getZ(i); } else { a = p.getX(i); b = p.getY(i); }
    uv.setXY(i, a / LANE.TILE_U + 0.5, b / 0.5 + 0.5);
  }
  return g;
}
// 1枚のレーン（Group：上面メッシュ＋側面メッシュ）。ローカル原点＝左端の上面
function laneGroup(T, kind, L) {
  const geos = laneGeos(T, L), m = K_felt[kind] || K_felt.girder;
  const g = new T.Group();
  g.add(new T.Mesh(geos.top, m.top), new T.Mesh(geos.side, m.side));
  return g;
}
// 複数の線分を1つにまとめる（2ドローコール）。frames: [{m: Matrix4, L}]
function laneBatch(T, kind, frames) {
  const tops = [], sides = [];
  const v = new T.Vector3(), nm = new T.Matrix3();
  for (const f of frames) {
    const geos = laneGeos(T, f.L);
    for (const [src, out] of [[geos.top, tops], [geos.side, sides]]) {
      const g = src.clone().applyMatrix4(f.m);
      out.push(g);
    }
  }
  const merge = (list) => {
    let n = 0, ni = 0; for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni);
    let o = 0, oi = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
      for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + o;
      o += g.attributes.position.count; oi += g.index.count; g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.setIndex(new T.BufferAttribute(idx, 1)); out.computeBoundingSphere();
    return out;
  };
  const m = K_felt[kind] || K_felt.girder, grp = new T.Group();
  if (tops.length) grp.add(new T.Mesh(merge(tops), m.top), new T.Mesh(merge(sides), m.side));
  return grp;
}

// =====================================================================
// トラス足場（上面が y=0、u 方向に長さ L、厚み0.3は下側、奥行き0.6）
// =====================================================================
function addTruss(b, L, o = {}) {
  const { G } = K;
  const top = o.top || C.brass, web = o.web || C.copper, deck = o.deck || C.brassDark;
  const zs = 0.26, by = -0.27;
  for (const z of [-zs, zs]) b.add(G.box, top, L / 2, -0.055, z, 0, 0, 0, L, 0.11, 0.09);
  b.add(G.box, deck, L / 2, -0.04, 0, 0, 0, 0, L, 0.06, 0.44);
  if (L > 0.35) for (const z of [-zs, zs]) b.add(G.box, web, L / 2, by, z, 0, 0, 0, L - 0.2, 0.07, 0.07);
  const n = Math.max(1, Math.round(L / 0.6)), bay = L / n;
  for (let i = 0; i < n; i++) {
    const xa = i * bay, xb = (i + 0.5) * bay, xc = (i + 1) * bay;
    if (L > 0.35) for (const z of [-zs, zs]) {
      b.beam(xa + 0.05, -0.1, xb, by, z, 0.05, 0.05, web);
      b.beam(xb, by, xc - 0.05, -0.1, z, 0.05, 0.05, web);
    }
    if (o.rivets !== false) b.disc(G.cyl6, C.brassLight, xa + bay * 0.5, -0.055, zs + 0.05, 0.03, 0.02);
    if (i % 2 === 0 && L > 0.35) b.add(G.box, C.ironDark, xb, by, 0, 0, 0, 0, 0.05, 0.05, zs * 2);
  }
  if (o.ends !== false) {
    for (const x of [0, L]) {
      b.add(G.endGear, C.copper, x, -0.15, zs + 0.07);
      b.disc(G.cyl12, C.brassLight, x, -0.15, zs + 0.11, 0.07, 0.04);
    }
  }
}
function segFrame(T, x1, y1, x2, y2) {
  // 厚みは進行方向 (x1,y1)→(x2,y2) の右手側につく（物理と同じ）。右向きなら下。左向きの線（ジェットコースターのレール）は上
  if (x2 === x1 && y2 < y1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
  const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1);
  const m = new T.Matrix4().makeRotationZ(a).setPosition(x1, y1, 0);
  return { m, L, a, x1, y1 };
}
// 急な足場（約53°以上）の上端は、本体 parts.js の slab() と同じ規則で、丸い端の分（r*|uy|、r=厚み/2）だけ縮める。
// 縮めないと壁の上端が床の上面より上に出て、角に出っ張りが見える（c1 x=48.3 など）
const GIRDER_R = 0.15;
function trimSteep(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  if (Math.abs(uy) > 0.8) {
    if (uy > 0) { x2 -= ux * GIRDER_R * uy; y2 -= uy * GIRDER_R * uy; } else { x1 += ux * GIRDER_R * -uy; y1 += uy * GIRDER_R * -uy; }
  }
  return [x1, y1, x2, y2];
}
function addBadge(group, key, x, y, z, size = 0.42) {
  const T = K.THREE;
  const me = new T.Mesh(K.G.plane, key === 'B' ? K.mat.badgeB : K.mat.badgeA);
  me.scale.set(size, size, 1); me.position.set(x, y, z);
  group.add(me);
  return me;
}

// girder を全部まとめて1メッシュ（1ドローコール）にする。createPart の girder と見た目は同じ
export function createGirderBatch(THREE, parts) {
  initModels(THREE);
  const frames = [];
  for (const p of parts) {
    if (p.type !== 'girder') continue;
    if (p.x1 === p.x2) { // 縦の壁も同じフェルトの柱として横向きの帯で描く（見た目は壁）
      const lo = Math.min(p.y1, p.y2), hi = Math.max(p.y1, p.y2) - GIRDER_R;
      const m = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(p.x1 + 0.15, lo, 0);
      frames.push({ m, L: Math.max(0.05, hi - lo) });
      continue;
    }
    const f = segFrame(THREE, ...trimSteep(p.x1, p.y1, p.x2, p.y2));
    frames.push({ m: f.m, L: f.L });
  }
  const g = laneBatch(THREE, 'girder', frames);
  g.name = 'Girders';
  return { object: g };
}

// =====================================================================
// 台車「コロ車」＋ロボ「ネジまる」
// 原点 = 車体中心。+X 進行右、手前 +Z。wheelL/wheelR の position が車輪の中心（game が rotation.z を書く）
// =====================================================================
// skin：スキン（skins.js の要素か id）。省略で既定。色は車の組み立ての間だけ PALETTE を差し替えて頂点色に焼き込む
export function createCart(THREE, skin) {
  const sk = typeof skin === 'string' ? getSkin(skin) : (skin || getSkin('default'));
  const map = sk.colors ? skinMap(sk.colors) : {};
  const saved = { ...C };
  try { Object.assign(C, map); return createCartInner(THREE, {}); } finally { Object.assign(C, saved); }
}
// skin.colors = {body, cream, rim, head, belly}（0xRRGGBB）→ PALETTE の差し替え表
function skinMap(c) {
  const hx = (n) => '#' + (typeof n === 'number' ? n.toString(16).padStart(6, '0') : String(n).replace('#', ''));
  const mix = (n, t, k) => { const v = parseInt(hx(n).slice(1), 16); const o = [16, 8, 0].map((s) => { const x = (v >> s) & 255; return Math.round(x + (t - x) * k); }); return '#' + o.map((x) => x.toString(16).padStart(2, '0')).join(''); };
  const m = {};
  if (c.body != null) { m.wood = hx(c.body); m.woodDark = mix(c.body, 0, 0.22); m.copper = mix(c.body, 0, 0.12); }
  if (c.rim != null) { m.brass = hx(c.rim); m.brassLight = mix(c.rim, 255, 0.45); m.brassDark = mix(c.rim, 0, 0.25); }
  if (c.cream != null) m.cream = hx(c.cream);
  if (c.head != null) m.enamel = hx(c.head);
  if (c.belly != null) { m.paint = hx(c.belly); m.paintDark = mix(c.belly, 0, 0.12); }
  return m;
}
function createCartInner(THREE, opts = {}) {
  const T = THREE; initModels(T);
  const { G, mat } = K;
  const root = new T.Group(); root.name = 'KoroCart';

  // --- 荷台 ---
  let b = builder(T);
  b.add(G.box, C.wood, 0, 0.015, 0, 0, 0, 0, 1.3, 0.11, 0.6);
  for (const z of [-0.15, 0, 0.15]) b.add(G.box, C.woodDark, 0, 0.071, z, 0, 0, 0, 1.28, 0.012, 0.014);
  for (const z of [-0.315, 0.315]) b.add(G.box, C.brass, 0, 0.0, z, 0, 0, 0, 1.36, 0.08, 0.05);
  for (const x of [-0.68, 0.68]) b.add(G.box, C.copper, x, 0.0, 0, 0, 0, 0, 0.07, 0.13, 0.7);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) b.disc(G.cyl6, C.brassLight, x, 0.0, 0.345, 0.028, 0.02);
  for (const x of [-0.55, 0.55]) b.add(G.box, C.iron, x, -0.08, 0, 0, 0, 0, 0.12, 0.1, 0.62);
  b.add(G.box, C.ironDark, 0, -0.07, 0, 0, 0, 0, 0.9, 0.05, 0.08);
  // 前のランプ台
  b.disc(G.cyl12, C.brass, 0.74, 0.1, 0.2, 0.075, 0.1);
  b.add(G.box, C.brassDark, 0.71, 0.04, 0.2, 0, 0, 0, 0.05, 0.1, 0.05);
  const bed = b.mesh(); bed.name = 'bed'; root.add(bed);
  const lamp = new T.Mesh(G.cyl12, mat.lamp);
  lamp.scale.set(0.055, 0.02, 0.055); lamp.rotation.z = Math.PI / 2; lamp.position.set(0.79, 0.1, 0.2);
  root.add(lamp);

  // --- 手すり（ネジまるがつかまる棒） ---
  b = builder(T);
  for (const x of [-0.34, 0.34]) b.add(G.cyl8, C.brass, x, 0.27, 0.22, 0, 0, 0, 0.028, 0.42, 0.028);
  b.add(G.cyl8, C.brass, 0, 0.48, 0.22, 0, 0, Math.PI / 2, 0.03, 0.74, 0.03);
  for (const x of [-0.24, 0.24]) b.add(G.cyl8, C.copper, x, 0.48, 0.22, 0, 0, Math.PI / 2, 0.042, 0.14, 0.042);
  for (const x of [-0.34, 0.34]) b.add(G.sph, C.brassLight, x, 0.48, 0.22, 0, 0, 0, 0.045, 0.045, 0.045);
  const handle = b.mesh(); handle.name = 'handle'; root.add(handle);

  // --- 車輪（奥と手前の2枚を車軸でつないだ1組 × 2） ---
  b = builder(T);
  b.add(G.cyl8, C.ironDark, 0, 0, 0, Math.PI / 2, 0, 0, 0.04, 0.8, 0.04);
  for (const z of [-0.37, 0.37]) {
    b.add(new T.TorusGeometry(0.27, 0.05, 6, 20), C.rubber, 0, 0, z);
    b.add(new T.TorusGeometry(0.215, 0.025, 5, 20), C.brass, 0, 0, z);
    for (let k = 0; k < 3; k++) b.add(G.box, C.brass, 0, 0, z, 0, 0, (k * Math.PI) / 3, 0.43, 0.035, 0.03);
    b.disc(G.cyl12, C.brassLight, 0, 0, z, 0.065, 0.08);
    b.disc(G.cyl6, C.copper, 0, 0, z + Math.sign(z) * 0.05, 0.035, 0.04);
  }
  const wheelGeo = b.build();
  const mkWheel = (x, name) => {
    const g = new T.Group(); g.name = name; g.position.set(x, CART_DIMS.wheelY, 0);
    g.add(new T.Mesh(wheelGeo, mat.vc)); root.add(g); return g;
  };
  const wheelL = mkWheel(-CART_DIMS.wheelBase / 2, 'wheelL');
  const wheelR = mkWheel(CART_DIMS.wheelBase / 2, 'wheelR');

  // --- 頭上の四角い車輪 2つ＋アーム＋バネ（見た目のみ。上下逆でもそのまま走れる対称な作り） ---
  const rrShape = (h, r, hole) => {
    const sh = new T.Shape(), p = (hh, rr, path) => {
      path.moveTo(-hh + rr, -hh); path.lineTo(hh - rr, -hh); path.quadraticCurveTo(hh, -hh, hh, -hh + rr);
      path.lineTo(hh, hh - rr); path.quadraticCurveTo(hh, hh, hh - rr, hh); path.lineTo(-hh + rr, hh);
      path.quadraticCurveTo(-hh, hh, -hh, hh - rr); path.lineTo(-hh, -hh + rr); path.quadraticCurveTo(-hh, -hh, -hh + rr, -hh);
    };
    p(h, r, sh);
    if (hole) { const ph = new T.Path(); p(hole.h, hole.r, ph); sh.holes.push(ph); }
    return sh;
  };
  const extr = (sh, d) => { const g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -d / 2); return g; };
  const SQ = CART_DIMS.topWheelSide;
  b = builder(T);
  b.add(G.cyl8, C.ironDark, 0, 0, 0, Math.PI / 2, 0, 0, 0.04, 0.8, 0.04);
  const rimG = extr(rrShape(SQ, 0.1, { h: SQ - 0.07, r: 0.04 }), 0.1);
  const plateG = extr(rrShape(SQ - 0.07, 0.04, { h: SQ - 0.1, r: 0.02 }), 0.07);
  for (const z of [-0.37, 0.37]) {
    b.add(rimG, C.rubber, 0, 0, z);
    b.add(plateG, C.brass, 0, 0, z);
    for (let k = 0; k < 2; k++) b.add(G.box, C.brass, 0, 0, z, 0, 0, Math.PI / 4 + k * Math.PI / 2, 0.5, 0.035, 0.03);
    b.disc(G.cyl12, C.brassLight, 0, 0, z, 0.065, 0.08);
    b.disc(G.cyl6, C.copper, 0, 0, z + Math.sign(z) * 0.05, 0.035, 0.04);
  }
  const topWheelGeo = wheelGeo;   // 上の車輪も下と同じ丸い車輪
  const TY = CART_DIMS.topWheelY, TB = CART_DIMS.topWheelBase / 2, WY = CART_DIMS.wheelY;
  const mkTop = (x, name) => {
    const g = new T.Group(); g.name = name; g.position.set(x, TY, 0);
    g.add(new T.Mesh(topWheelGeo, mat.vc)); root.add(g); return g;
  };
  const wheelTopL = mkTop(-TB, 'wheelTopL'), wheelTopR = mkTop(TB, 'wheelTopR');
  // アーム＋コイルバネ：荷台の外側（z=±0.46）で下の車軸と上の車軸をつなぐ。足場は |z|<0.3 なので間を素通りできる
  b = builder(T);
  const ARM_Z = 0.46, y0 = WY + 0.12, y1 = TY - 0.12, cy0 = y0 + 0.14, cy1 = y1 - 0.12;
  for (const x of [-TB, TB]) for (const z of [-ARM_Z, ARM_Z]) {
    b.add(G.box, C.ironDark, x, WY, z * 0.97, 0, 0, 0, 0.12, 0.12, 0.08);                       // 下の留め具
    b.add(G.cyl8, C.brass, x, (y0 + cy0) / 2, z, 0, 0, 0, 0.034, cy0 - y0, 0.034);              // 下のロッド
    b.add(G.cyl8, C.brass, x, (cy1 + y1) / 2, z, 0, 0, 0, 0.034, y1 - cy1, 0.034);              // 上のロッド
    const pts = [], turns = 4;
    for (let i = 0; i <= turns * 14; i++) { const t = i / (turns * 14), a = t * turns * Math.PI * 2; pts.push(new T.Vector3(x + Math.cos(a) * 0.075, cy0 + (cy1 - cy0) * t, z + Math.sin(a) * 0.075)); }
    b.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), turns * 14, 0.02, 5, false), C.copper, 0, 0, 0);
    b.add(G.cyl8, C.brassLight, x, y1 + 0.12, z, Math.PI / 2, 0, 0, 0.07, 0.06, 0.07);          // 上のハブ
    b.add(G.sph, C.brassLight, x, y0 - 0.0, z, 0, 0, 0, 0.05, 0.05, 0.05);
  }
  const arms = b.mesh(); arms.name = 'springArms'; root.add(arms);

  // --- ネジまる ---
  const rider = new T.Group(); rider.name = 'Nejimaru';
  rider.position.set(0, CART_DIMS.bedTop, -0.06);
  root.add(rider);
  const R = buildNejimaru(T);
  rider.add(R.root);

  // GLB 差し替え（Blender＋Mixamo で作った nejimaru.glb を GLTFLoader で読んだもの）
  let glb = null;
  if (opts.riderGLTF) glb = attachRiderGLB(T, rider, R, opts.riderGLTF);

  // --- 壊れた時に飛ぶネジ（ふだんは非表示） ---
  const screws = [];
  b = builder(T);
  b.add(G.cyl6, C.brassLight, 0, 0.03, 0, 0, 0, 0, 0.06, 0.04, 0.06);
  b.add(G.cyl6, C.brass, 0, -0.04, 0, 0, 0, 0, 0.025, 0.11, 0.025);
  const screwGeo = b.build();
  for (let i = 0; i < 6; i++) { const s = new T.Mesh(screwGeo, mat.vc); s.visible = false; root.add(s); screws.push(s); }

  const pieces = [bed, lamp, handle, wheelL, wheelR, wheelTopL, wheelTopR, arms, R.legs, R.torso, R.head, R.armL, R.armR, R.key];
  const saved = pieces.map((p) => ({ p, parent: p.parent, pos: p.position.clone(), quat: p.quaternion.clone() }));
  let broken = false, bt = 0;
  const debris = [];
  const gLocal = new T.Vector3(), qInv = new T.Quaternion();

  let time = 0, lean = 0, blinkT = 2.5, cheerT = 0;
  const st = { tilt: 0, speed: 0, airborne: false, state: 'idle' };

  function update(dt, s = st) {
    time += dt;
    if (broken) {
      bt += dt;
      qInv.copy(root.quaternion).invert();
      gLocal.set(0, -12, 0).applyQuaternion(qInv);
      for (const d of debris) {
        d.v.addScaledVector(gLocal, dt);
        d.o.position.addScaledVector(d.v, dt);
        d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt;
      }
      return;
    }
    const state = s.state || 'idle', tilt = s.tilt || 0, sp = s.speed || 0;
    // 傾きと逆に体を倒してバランスを取る
    const leanT = state === 'panic' ? Math.sin(time * 22) * 0.12 : -tilt * 0.22 - Math.max(-0.3, Math.min(0.3, sp * 0.02));
    lean = damp(lean, leanT, 8, dt);
    rider.rotation.z = lean;
    // 背中のゼンマイ：速いほど速く回る
    R.key.rotation.z -= dt * (1.2 + Math.abs(sp) * 1.6 + (state === 'cheer' ? 6 : 0));

    if (glb) { glb.update(dt, state, tilt); return; }

    const P = R;
    let hipY = 0.2, headRX = 0, headRZ = 0, headRY = 0.35, armX = -1.35, armZ = 0.12, eyeS = 1, eyeY = 1, bulb = C.lamp;
    if (state === 'idle') {
      hipY += Math.sin(time * 2.6) * 0.008; headRZ = Math.sin(time * 1.1) * 0.06; headRY = 0.35 + Math.sin(time * 0.7) * 0.15;
    } else if (state === 'roll') {
      hipY += Math.abs(Math.sin(time * (6 + Math.abs(sp) * 2))) * 0.012; headRY = 0.35 * Math.sign(sp || 1) + 0.1;
    } else if (state === 'air') {
      hipY += 0.03; armX = -1.9; armZ = 0.5; eyeS = 1.3; headRX = -0.15; bulb = '#fff2b0';
    } else if (state === 'cheer') {
      cheerT += dt;
      hipY += Math.abs(Math.sin(time * 9)) * 0.07; armX = -0.2; armZ = 2.6 + Math.sin(time * 9) * 0.25; eyeY = 0.3; headRY = 0;
      bulb = (Math.floor(time * 6) % 2) ? C.gold : '#ffffff';
    } else if (state === 'panic') {
      headRZ = Math.sin(time * 30) * 0.12; headRY = Math.sin(time * 7) * 0.5; armX = -2.4 + Math.sin(time * 25) * 0.6;
      armZ = 0.9 + Math.sin(time * 19) * 0.4; eyeS = 1.5; bulb = (Math.floor(time * 10) % 2) ? C.danger : '#ffd0c0';
    }
    // まばたき
    blinkT -= dt;
    if (blinkT < 0) { if (blinkT < -0.12) blinkT = 2 + Math.random() * 3; else if (state !== 'cheer') eyeY = 0.12; }
    P.hips.position.y = damp(P.hips.position.y, hipY, 14, dt);
    P.head.rotation.x = damp(P.head.rotation.x, headRX, 10, dt);
    P.head.rotation.y = damp(P.head.rotation.y, headRY, 6, dt);
    P.head.rotation.z = damp(P.head.rotation.z, headRZ, 10, dt);
    P.armL.rotation.x = damp(P.armL.rotation.x, armX, 12, dt); P.armR.rotation.x = P.armL.rotation.x;
    P.armL.rotation.z = damp(P.armL.rotation.z, -armZ, 12, dt); P.armR.rotation.z = -P.armL.rotation.z;
    for (const e of P.eyes) { e.scale.x = damp(e.scale.x, eyeS, 16, dt); e.scale.y = damp(e.scale.y, eyeS * eyeY, 22, dt); }
    P.bulb.material.color.set(bulb);
    P.antenna.rotation.z = Math.sin(time * 5) * 0.06 - lean * 0.6 - (s.airborne ? 0.2 : 0);
  }

  function breakApart() {
    if (broken) return;
    broken = true; bt = 0; debris.length = 0;
    root.updateMatrixWorld(true);
    for (const p of pieces) {
      root.attach(p);
      const dir = Math.sign(p.position.x || (Math.random() - 0.5));
      debris.push({
        o: p,
        v: new T.Vector3(dir * (1.2 + Math.random() * 2.6), 3 + Math.random() * 3.5, (Math.random() - 0.3) * 2.5),
        w: new T.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14),
      });
    }
    for (const sc of screws) {
      sc.visible = true; sc.position.set((Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.3);
      debris.push({ o: sc, v: new T.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 4, (Math.random() - 0.2) * 3), w: new T.Vector3(9, 7, 11) });
    }
  }
  function reset() {
    broken = false; debris.length = 0;
    for (const s of saved) { s.parent.add(s.p); s.p.position.copy(s.pos); s.p.quaternion.copy(s.quat); }
    for (const sc of screws) sc.visible = false;
    lean = 0; cheerT = 0;
  }

  return { object: root, wheelL, wheelR, wheelTopL, wheelTopR, rider, update, breakApart, reset, get broken() { return broken; } };
}

// ネジまる本体（立ち姿。足元 y=0、正面 +Z、身長 約1.05）
function buildNejimaru(T) {
  const { G, mat } = K;
  const root = new T.Group();
  // 脚（荷台に立つ）
  let b = builder(T);
  for (const x of [-0.085, 0.085]) {
    b.add(G.cyl8, C.iron, x, 0.11, 0, 0, 0, 0, 0.045, 0.2, 0.045);
    b.add(G.sph, C.brass, x, 0.2, 0, 0, 0, 0, 0.055, 0.055, 0.055);
    b.add(G.box, C.brass, x, 0.03, 0.03, 0, 0, 0, 0.11, 0.06, 0.18);
    b.add(G.box, C.copper, x, 0.005, 0.03, 0, 0, 0, 0.12, 0.015, 0.19);
  }
  const legs = b.mesh(); legs.name = 'legs'; root.add(legs);

  const hips = new T.Group(); hips.position.y = 0.2; root.add(hips);
  // 胴：青緑の缶。真鍮のベルトと胸のメーター
  b = builder(T);
  b.add(new T.CylinderGeometry(0.15, 0.175, 0.32, 16), C.paint, 0, 0.16, 0);
  b.add(new T.SphereGeometry(0.175, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), C.paintDark, 0, 0.0, 0);
  b.add(new T.TorusGeometry(0.172, 0.022, 5, 18), C.brass, 0, 0.03, 0, Math.PI / 2, 0, 0);
  b.add(new T.TorusGeometry(0.152, 0.018, 5, 18), C.brass, 0, 0.31, 0, Math.PI / 2, 0, 0);
  b.disc(G.cyl16, C.cream, 0, 0.17, 0.155, 0.075, 0.03);
  b.add(new T.TorusGeometry(0.075, 0.012, 4, 16), C.brassDark, 0, 0.17, 0.17);
  b.add(G.box, C.danger, 0.015, 0.19, 0.175, 0, 0, -0.7, 0.012, 0.06, 0.008);
  for (const x of [-0.19, 0.19]) b.add(G.sph, C.brass, x, 0.27, 0, 0, 0, 0, 0.055, 0.055, 0.055);
  b.add(G.cyl8, C.iron, 0, 0.35, 0, 0, 0, 0, 0.05, 0.07, 0.05);
  // 背中のゼンマイ受け
  b.disc(G.cyl12, C.copper, 0, 0.17, -0.16, 0.06, 0.04);
  const torso = b.mesh(); torso.name = 'torso'; hips.add(torso);

  // 腕（肩が支点、下向きに伸びる）
  const mkArm = (x) => {
    const g = new T.Group(); g.position.set(x, 0.27, 0);
    const bb = builder(T);
    bb.add(G.cyl8, C.brassDark, 0, -0.12, 0, 0, 0, 0, 0.032, 0.22, 0.032);
    bb.add(G.sph, C.copper, 0, -0.26, 0, 0, 0, 0, 0.058, 0.058, 0.058);
    g.add(bb.mesh()); hips.add(g); return g;
  };
  const armL = mkArm(-0.2), armR = mkArm(0.2);
  armL.name = 'armL'; armR.name = 'armR';

  // ゼンマイ（背中、z 軸まわりに回る）
  const key = new T.Group(); key.name = 'key'; key.position.set(0, 0.17, -0.17); hips.add(key);
  b = builder(T);
  b.add(G.cyl8, C.brassDark, 0, 0, -0.06, Math.PI / 2, 0, 0, 0.025, 0.14, 0.025);
  for (const x of [-0.1, 0.1]) {
    b.disc(G.cyl16, C.brass, x, 0, -0.15, 0.085, 0.035);
    b.disc(G.cyl12, C.brassDark, x, 0, -0.15, 0.035, 0.045);
  }
  b.add(G.box, C.brass, 0, 0, -0.15, 0, 0, 0, 0.14, 0.05, 0.035);
  key.add(b.mesh());

  // 頭：白いエナメルの丸頭に暗い顔パネル、液晶の目、アンテナ1本
  const head = new T.Group(); head.name = 'head'; head.position.y = 0.37; hips.add(head);
  b = builder(T);
  b.add(G.sphHi, C.enamel, 0, 0.2, 0, 0, 0, 0, 0.22, 0.21, 0.21);
  b.add(new T.SphereGeometry(0.224, 18, 10, Math.PI / 2 - 0.82, 1.64, Math.PI / 2 - 0.5, 0.92), C.face, 0, 0.2, 0, 0, Math.PI, 0);
  b.add(new T.TorusGeometry(0.218, 0.016, 5, 24), C.brass, 0, 0.2, 0, Math.PI / 2, 0, 0);
  for (const x of [-0.225, 0.225]) {
    b.add(G.cyl12, C.copper, x, 0.2, 0, 0, 0, Math.PI / 2, 0.06, 0.05, 0.06);
    b.add(G.cyl6, C.brassLight, x * 1.13, 0.2, 0, 0, 0, Math.PI / 2, 0.03, 0.03, 0.03);
  }
  const headMesh = b.mesh(); head.add(headMesh);
  const eyes = [];
  for (const x of [-0.07, 0.07]) {
    const e = new T.Mesh(G.box, mat.lcd);
    e.geometry = G.box; e.scale.set(0.05, 0.075, 0.02);
    const eg = new T.Group(); eg.position.set(x, 0.215, 0.205); eg.add(e); head.add(eg);
    eyes.push(eg);
  }
  const mouth = new T.Mesh(G.box, mat.lcd); mouth.scale.set(0.06, 0.012, 0.01); mouth.position.set(0, 0.13, 0.21); head.add(mouth);
  const antenna = new T.Group(); antenna.position.set(0.04, 0.4, 0); head.add(antenna);
  b = builder(T);
  b.add(G.cyl6, C.ironDark, 0, 0.1, 0, 0, 0, 0, 0.012, 0.2, 0.012);
  b.add(G.cyl8, C.brass, 0, 0.0, 0, 0, 0, 0, 0.035, 0.03, 0.035);
  antenna.add(b.mesh());
  const bulb = new T.Mesh(G.sph, new T.MeshBasicMaterial({ color: C.lamp }));
  bulb.scale.setScalar(0.045); bulb.position.y = 0.22; antenna.add(bulb);
  const bulbHalo = new T.Mesh(G.plane, K.mat.halo); bulbHalo.scale.setScalar(0.3); bulbHalo.position.y = 0.22; antenna.add(bulbHalo);

  armL.rotation.x = armR.rotation.x = -1.35;
  return { root, hips, legs, torso, head, armL, armR, key, eyes, bulb, antenna };
}

// Mixamo のアニメ（idle / lean_left / lean_right / cheer / panic）付き GLB を差し替える
function attachRiderGLB(T, rider, R, gltf) {
  R.root.visible = false;
  const scene = gltf.scene;
  rider.add(scene);
  const mixer = new T.AnimationMixer(scene);
  const act = {};
  for (const clip of gltf.animations || []) { act[clip.name] = mixer.clipAction(clip); act[clip.name].play(); act[clip.name].setEffectiveWeight(0); }
  const w = {};
  return {
    update(dt, state, tilt) {
      const target = { idle: 0, lean_left: 0, lean_right: 0, cheer: 0, panic: 0 };
      if (state === 'cheer') target.cheer = 1;
      else if (state === 'panic') target.panic = 1;
      else { const l = Math.min(1, Math.abs(tilt) * 1.2); target[tilt < 0 ? 'lean_right' : 'lean_left'] = l; target.idle = 1 - l; }
      for (const k in target) {
        if (!act[k]) continue;
        w[k] = damp(w[k] || 0, target[k], 8, dt);
        act[k].setEffectiveWeight(w[k]);
      }
      mixer.update(dt);
    },
  };
}



// =====================================================================
// コースの部品
// =====================================================================
export function createPart(THREE, part) {
  const T = THREE; initModels(T);
  const f = BUILDERS[part.type];
  if (!f) { const g = new T.Group(); g.name = part.type; return { object: g }; }
  const r = f(T, part);
  r.object.name = r.object.name || part.type;
  r.object.userData.part = part;
  return r;
}

const BUILDERS = {
  girder(T, p) {
    if (p.x1 === p.x2) {
      const lo = Math.min(p.y1, p.y2), hi = Math.max(p.y1, p.y2) - GIRDER_R;
      const g = laneGroup(T, 'girder', Math.max(0.05, hi - lo)); g.rotation.z = Math.PI / 2; g.position.set(p.x1 + 0.15, lo, 0);
      return { object: g };
    }
    const fr = segFrame(T, ...trimSteep(p.x1, p.y1, p.x2, p.y2));
    const g = laneGroup(T, 'girder', fr.L); g.position.set(fr.x1, fr.y1, 0); g.rotation.z = fr.a;
    return { object: g };
  },

  lift(T, p) {
    const { G, mat } = K;
    const g = new T.Group();
    const dx = p.dx || 0, dy = p.dy || 0, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    const cx = (p.x1 + p.x2) / 2, cy = (p.y1 + p.y2) / 2;
    // 動く足場：クリーム色のフェルト（ふつうの足場と色で見分ける）。A のバッジ付き
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    let b;
    const plat = new T.Group();
    const lane = laneGroup(T, 'lift', fr.L); lane.position.set(fr.x1, fr.y1, 0); lane.rotation.z = fr.a;
    plat.add(lane);
    addBadge(plat, p.key || 'A', cx, cy - 0.15 + 0.0, 0.36, 0.34);
    g.add(plat);
    // ピストン（出発位置の手前0.7から足場の中心まで伸びる）
    const ax = cx - ux * 0.9, ay = cy - uy * 0.9 - (Math.abs(uy) > 0.5 ? 0.25 : 0);
    b = builder(T);
    b.add(G.cyl12, C.ironDark, 0, -0.35, 0, 0, 0, 0, 0.17, 0.7, 0.17);
    b.add(new T.TorusGeometry(0.17, 0.03, 4, 12), C.brass, 0, -0.02, 0, Math.PI / 2, 0, 0);
    b.add(G.box, C.iron, 0, -0.7, 0, 0, 0, 0, 0.5, 0.08, 0.5);
    const base = b.mesh();
    base.position.set(ax, ay, -0.05); base.rotation.z = Math.atan2(uy, ux) - Math.PI / 2;
    g.add(base);
    const rod = new T.Mesh(G.cyl8, mat.steel);
    g.add(rod);
    // 動く範囲を示すレール（奥）
    b = builder(T);
    for (const s of [-1, 1]) {
      const ox = -uy * s * 0.6, oy = ux * s * 0.6;
      b.beam(cx + ox - ux * 0.3, cy + oy - uy * 0.3, cx + ox + dx + ux * 0.3, cy + oy + dy + uy * 0.3, -0.45, 0.08, 0.08, C.ironDark);
      b.disc(G.cyl8, C.brass, cx + ox + dx + ux * 0.3, cy + oy + dy + uy * 0.3, -0.4, 0.07, 0.06);
    }
    g.add(b.mesh());
    const v = new T.Vector3();
    let t = 0;
    const setRod = (ox, oy) => {
      const ex = cx + ox, ey = cy + oy - 0.25;
      const len = Math.max(0.05, Math.hypot(ex - ax, ey - ay));
      rod.position.set((ax + ex) / 2, (ay + ey) / 2, -0.05);
      rod.scale.set(0.07, len, 0.07);
      rod.rotation.z = Math.atan2(ey - ay, ex - ax) - Math.PI / 2;
    };
    setRod(0, 0);
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let o = ps && ps.offset;
        if (!o) { const k = 0.5 - 0.5 * Math.cos(t * 0.9); o = v.set(dx * k, dy * k, 0); }
        plat.position.set(o.x, o.y, 0);
        setRod(o.x, o.y);
      },
    };
  },

  // ---- v3 新ギミック ----
  shuttle(T, p) {
    const { G } = K;
    const g = new T.Group();
    const w = p.w || 2.4, dx = p.x2 - p.x1, dy = p.y2 - p.y1, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    // レール（奥）と端のストッパー、進行方向の矢印
    let b = builder(T);
    b.beam(p.x1 - ux * 0.3, p.y1 - uy * 0.3 - 0.12, p.x2 + ux * 0.3, p.y2 + uy * 0.3 - 0.12, -0.42, 0.1, 0.1, C.ironDark);
    b.beam(p.x1 - ux * 0.3, p.y1 - uy * 0.3 - 0.4, p.x2 + ux * 0.3, p.y2 + uy * 0.3 - 0.4, -0.42, 0.06, 0.06, C.ironDark);
    for (const [ex, ey] of [[p.x1, p.y1], [p.x2, p.y2]]) {
      b.add(G.box, C.brass, ex - ux * 0.35, ey - uy * 0.35 - 0.26, -0.4, 0, 0, 0, 0.14, 0.62, 0.2);
    }
    const na = Math.max(2, Math.floor(dl / 1.6));
    for (let i = 0; i < na; i++) {
      const k = (i + 0.5) / na, cx = p.x1 + dx * k, cy = p.y1 + dy * k - 0.26;
      b.beam(cx - ux * 0.16 - uy * 0.12, cy - uy * 0.16 + ux * 0.12, cx + ux * 0.1, cy + uy * 0.1, -0.36, 0.05, 0.02, C.gold);
      b.beam(cx - ux * 0.16 + uy * 0.12, cy - uy * 0.16 - ux * 0.12, cx + ux * 0.1, cy + uy * 0.1, -0.36, 0.05, 0.02, C.gold);
    }
    g.add(b.mesh());
    // 足場（台）
    const plat = new T.Group(); g.add(plat);
    const lane = laneGroup(T, 'shuttle', w); lane.position.x = -w / 2; plat.add(lane);
    b = builder(T);
    b.add(G.box, C.ironDark, 0, -0.34, -0.05, 0, 0, 0, w * 0.5, 0.12, 0.3);
    for (const sx of [-1, 1]) b.disc(G.cyl12, C.brass, sx * w * 0.36, -0.15, 0.31, 0.1, 0.04);
    plat.add(b.mesh());
    addBadge(plat, p.key || 'A', 0, -0.15, 0.34, 0.3);
    const arrow = new T.Group(); arrow.position.set(0, 0.0, 0.31);
    b = builder(T);
    b.beam(-0.2, 0.06, 0.12, 0.06, 0.0, 0.05, 0.02, C.gold); b.beam(0.02, 0.0, 0.14, 0.06, 0.0, 0.05, 0.02, C.gold); b.beam(0.02, 0.12, 0.14, 0.06, 0.0, 0.05, 0.02, C.gold);
    arrow.add(b.mesh()); plat.add(arrow);
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let ox, oy, dir = 1;
        if (ps && ps.offset) { ox = ps.offset.x; oy = ps.offset.y; if (ps.dir != null) dir = ps.dir || 1; }
        else { const k = 0.5 - 0.5 * Math.cos(t * 0.5); ox = dx * k; oy = dy * k; dir = Math.sin(t * 0.5) >= 0 ? 1 : -1; }
        plat.position.set(p.x1 + ox, p.y1 + oy, 0);
        arrow.scale.x = dir >= 0 ? 1 : -1;
      },
    };
  },

  buoy(T, p) {
    const { G } = K;
    const w = p.w || 3, g = new T.Group(); g.position.set(p.x, p.y, 0);
    const body = new T.Group(); g.add(body);
    const lane = laneGroup(T, 'buoy', w); lane.position.x = -w / 2; body.add(lane);
    // 浮き（赤白のしま）を板の下に2つ
    const b = builder(T);
    for (const sx of [-1, 1]) {
      const cx = sx * w * 0.32;
      b.disc(G.cyl16, C.cream || C.brassLight, cx, -0.62, 0.0, 0.3, 0.5);
      b.disc(G.cyl16, C.copper, cx, -0.55, 0.0, 0.305, 0.12);
      b.disc(G.cyl16, C.copper, cx, -0.72, 0.0, 0.305, 0.1);
      b.beam(cx, -0.3, cx, -0.4, 0.0, 0.05, 0.05, C.ironDark);
    }
    body.add(b.mesh());
    // 水面の輪（足場が沈むと広がる）
    let t = 0; const bob = p.bob != null ? p.bob : 0.25, per = p.period || 3.2;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const y = ps && ps.offset ? ps.offset.y : Math.sin((t / per) * Math.PI * 2) * bob - (ps && ps.press ? ps.press * 0.4 : 0);
        body.position.y = y;
        body.rotation.z = Math.sin(t * 1.3) * 0.015;
      },
    };
  },

  current(T, p) {
    const { mat } = K;
    const g = new T.Group();
    const fx = p.fx || 0, fy = p.fy || 0, horiz = Math.abs(fx) >= Math.abs(fy);
    const x0 = p.x - p.w / 2, y0 = p.y;
    // 水の帯（うすい青のフェルト）
    const sheet = new T.Mesh(K.G.plane, new T.MeshBasicMaterial({ color: '#7fc4dc', transparent: true, opacity: 0.16, depthWrite: false }));
    sheet.scale.set(p.w, p.h, 1); sheet.position.set(p.x, p.y + p.h / 2, -0.35); g.add(sheet);
    if (!K.bubbleMat) K.bubbleMat = new T.PointsMaterial({ map: mat.wind.map, size: 0.3, transparent: true, depthWrite: false, color: '#e6fbff', opacity: 0.9 });
    const N = Math.min(70, Math.max(18, Math.round(p.w * p.h * 3.2)));
    const pos = new Float32Array(N * 3), rnd = Array.from({ length: N }, () => Math.random());
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const pts = new T.Points(geo, K.bubbleMat); pts.frustumCulled = false; g.add(pts);
    const fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
    let t = 0;
    const place = () => {
      for (let i = 0; i < N; i++) {
        const ph = (rnd[i] + t * 0.35) % 1, side = (rnd[i] * 7.31) % 1;
        let x, y;
        if (horiz) { x = ux > 0 ? x0 + ph * p.w : x0 + p.w - ph * p.w; y = y0 + side * p.h + Math.sin(t * 2 + i) * 0.08; }
        else { y = uy > 0 ? y0 + ph * p.h : y0 + p.h - ph * p.h; x = x0 + side * p.w + Math.sin(t * 2 + i) * 0.08; }
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = ((rnd[i] * 13.7) % 1) * 0.8 - 0.4;
      }
      geo.attributes.position.needsUpdate = true;
    };
    place();
    return { object: g, update(dt) { t += dt; place(); } };
  },

  ice(T, p) {
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    const g = new T.Group();
    const lane = laneGroup(T, 'ice', fr.L); lane.position.set(fr.x1, fr.y1, 0); lane.rotation.z = fr.a; g.add(lane);
    // 氷のきらきら（白い菱形の縫い取り）
    const b = builder(T);
    const n = Math.max(1, Math.floor(fr.L / 1.8));
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, cx = fr.x1 + Math.cos(fr.a) * fr.L * k, cy = fr.y1 + Math.sin(fr.a) * fr.L * k + 0.02;
      b.beam(cx - 0.12, cy + 0.01, cx, cy + 0.14, 0.31, 0.03, 0.01, new T.Color('#ffffff'));
      b.beam(cx, cy + 0.14, cx + 0.12, cy + 0.01, 0.31, 0.03, 0.01, new T.Color('#ffffff'));
    }
    g.add(b.mesh());
    return { object: g };
  },

  gust(T, p) {
    const { G, mat } = K;
    const g = new T.Group();
    const fx = p.fx || 0, fy = p.fy || 0, horiz = Math.abs(fx) >= Math.abs(fy);
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, y0 = p.y, y1 = p.y + p.h;
    // 吹き出し口（小さめの穴あき箱）と、その上に立つ吹き流し（鳴ったら風が来る合図）
    const vent = new T.Group(); g.add(vent);
    let len;
    if (horiz) { len = p.h; vent.position.set(fx > 0 ? x0 : x1, (y0 + y1) / 2, 0); vent.rotation.z = fx > 0 ? -Math.PI / 2 : Math.PI / 2; }
    else { len = p.w; vent.position.set(p.x, fy > 0 ? y0 : y1, 0); vent.rotation.z = fy > 0 ? 0 : Math.PI; }
    let b = builder(T);
    b.add(G.box, C.iron, 0, -0.16, 0, 0, 0, 0, len, 0.32, 0.5);
    for (let x = -len / 2 + 0.2; x < len / 2 - 0.1; x += 0.3) b.add(G.box, C.ironDark, x, -0.02, 0.01, 0, 0, 0, 0.1, 0.05, 0.5);
    for (const sx of [-1, 1]) b.add(G.box, C.copper, sx * (len / 2 + 0.02), -0.16, 0, 0, 0, 0, 0.08, 0.34, 0.54);
    vent.add(b.mesh());
    // 吹き流し：口のそばの支柱
    const flag = new T.Group();
    const px = horiz ? (fx > 0 ? x0 - 0.5 : x1 + 0.5) : x0 - 0.5, py = horiz ? y0 : (fy > 0 ? y0 : y1 - 1.4);
    const pole = builder(T); pole.beam(0, 0, 0, 1.4, 0.0, 0.06, 0.06, C.ironDark);
    flag.add(pole.mesh()); flag.position.set(px, py, 0.1);
    const cloth = new T.Mesh(G.plane, new T.MeshLambertMaterial({ color: '#c9573f', side: T.DoubleSide, emissive: '#c9573f', emissiveIntensity: 0.3 }));
    cloth.scale.set(0.8, 0.34, 1); cloth.position.set(0.4, 1.22, 0.02); flag.add(cloth); g.add(flag);
    // 風の筋（ON の間だけ）
    const N = Math.min(60, Math.max(16, Math.round(p.w * p.h * 3)));
    const pos = new Float32Array(N * 3), rnd = Array.from({ length: N }, () => Math.random());
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const pts = new T.Points(geo, mat.wind); pts.frustumCulled = false; g.add(pts);
    const fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
    let t = 0, ph0 = p.phase || 0;
    const place = () => {
      for (let i = 0; i < N; i++) {
        const ph = (rnd[i] + t * 0.9) % 1, side = (rnd[i] * 7.31) % 1;
        let x, y;
        if (horiz) { x = ux > 0 ? x0 + ph * p.w : x1 - ph * p.w; y = y0 + side * p.h; }
        else { y = uy > 0 ? y0 + ph * p.h : y1 - ph * p.h; x = x0 + side * p.w; }
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = ((rnd[i] * 13.7) % 1) * 0.8 - 0.4;
      }
      geo.attributes.position.needsUpdate = true;
    };
    const dirX = horiz ? Math.sign(fx) || 1 : 1;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let warn, on;
        if (ps && (ps.warn != null || ps.on != null)) { warn = ps.warn || 0; on = !!ps.on; }
        else { const per = p.period || 6, k = ((t + ph0) % per) / per, duty = p.duty || 0.4; on = k > 1 - duty; warn = !on && k > 1 - duty - 0.25 ? 1 : 0; }
        const amp = on ? 1 : warn ? 0.6 : 0.08;
        flag.rotation.z = 0;
        cloth.rotation.z = dirX * (-0.25 - 0.9 * amp * (0.5 + 0.5 * Math.sin(t * (on ? 14 : 8))));
        cloth.position.x = 0.4 * dirX; cloth.scale.x = 0.8 - 0.25 * amp;
        pts.visible = on; if (on) place();
      },
    };
  },

  turntable(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const len = p.len || 4;
    // 支柱と台座（奥）
    let b = builder(T);
    b.beam(0, -0.3, 0, -1.4, -0.3, 0.2, 0.2, C.ironDark);
    b.add(G.box, C.iron, 0, -1.45, -0.3, 0, 0, 0, 0.9, 0.12, 0.5);
    g.add(b.mesh());
    const spin = new T.Group(); g.add(spin);
    const lane = laneGroup(T, 'turntable', len); lane.position.x = -len / 2; spin.add(lane);
    b = builder(T);
    b.disc(G.hubGear, C.brass, 0, -0.15, 0.34, 0.26, 0.08);
    b.disc(G.cyl8, C.copper, 0, -0.15, 0.4, 0.09, 0.05);
    for (const sx of [-1, 1]) b.disc(G.cyl12, C.gold, sx * (len / 2 - 0.2), -0.15, 0.32, 0.07, 0.04);
    spin.add(b.mesh());
    addBadge(spin, p.key || 'B', len / 2 - 0.6, -0.15, 0.34, 0.26);
    let t = 0;
    return {
      object: g,
      update(dt, ps) { t += dt; spin.rotation.z = ps && ps.angle != null ? ps.angle : t * ((p.speed || 30) * Math.PI / 180); },
    };
  },


  // ---- v5 新ギミック ----
  // 雲のトランポリン：乗ると自動で跳ね上げる。(x,y)=雲の上面の中心。st.press（0〜1）で潰れる
  bounce(T, p) {
    const { G } = K;
    const w = Math.max(2.2, p.w || 2.4), g = new T.Group(); g.position.set(p.x, p.y, 0);
    const body = new T.Group(); g.add(body);
    const b = builder(T);
    const wh = '#ffe0e8', sh = '#ffc2d2', pk = '#e9879f';
    b.add(G.box, wh, 0, -0.16, 0, 0, 0, 0, w + 0.1, 0.32, 0.5);                       // 平らな上面（フェルトの雲）
    for (const [dx, dy, r, c] of [[-0.42, -0.34, 0.34, wh], [0, -0.42, 0.42, sh], [0.42, -0.34, 0.34, wh], [-0.75, -0.2, 0.22, wh], [0.75, -0.2, 0.22, wh]]) b.disc(G.cyl16, c, dx * w / 2.4, dy, 0.0, r, 0.5);
    // 縫い目のかざりと上向きの矢印
    for (let k = 0; k < 2; k++) {
      b.beam(-0.18, -0.36 + k * 0.16, 0, -0.26 + k * 0.16, 0.34, 0.05, 0.02, pk);
      b.beam(0, -0.26 + k * 0.16, 0.18, -0.36 + k * 0.16, 0.34, 0.05, 0.02, pk);
    }
    for (let i = -2; i <= 2; i++) b.disc(G.cyl6, '#c9d6e2', i * w * 0.18, -0.12, 0.34, 0.025, 0.02);
    body.add(b.mesh());
    let t = Math.random() * 6;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const press = ps && ps.press != null ? ps.press : Math.max(0, Math.sin(t * 2.6)) ** 6;
        body.scale.set(1 + 0.12 * press, 1 - 0.35 * press, 1);
        body.position.y = Math.sin(t * 1.1) * 0.03 - 0.0;
      },
    };
  },

  // 自動往復の足場：端で止まって、ふたたび動く。プロペラつき
  ferry(T, p) {
    const { G } = K;
    const g = new T.Group();
    const w = p.w || 2.4, dx = p.x2 - p.x1, dy = p.y2 - p.y1, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    let b = builder(T);
    b.beam(p.x1 - ux * 0.3, p.y1 - uy * 0.3 - 0.12, p.x2 + ux * 0.3, p.y2 + uy * 0.3 - 0.12, -0.42, 0.06, 0.06, C.brassDark);
    for (const [ex, ey] of [[p.x1, p.y1], [p.x2, p.y2]]) b.add(G.box, C.brass, ex - ux * 0.35, ey - uy * 0.35 - 0.26, -0.4, 0, 0, 0, 0.14, 0.5, 0.2);
    g.add(b.mesh());
    const plat = new T.Group(); g.add(plat);
    const lane = laneGroup(T, 'ferry', w); lane.position.x = -w / 2; plat.add(lane);
    b = builder(T);
    b.add(G.box, C.brassDark, 0, -0.34, -0.05, 0, 0, 0, w * 0.5, 0.1, 0.3);
    plat.add(b.mesh());
    const props = [];
    for (const sx of [-1, 1]) {
      const pg = new T.Group(); pg.position.set(sx * (w / 2 + 0.28), -0.22, 0);
      const pb = builder(T);
      pb.disc(G.cyl8, C.brass, 0, 0, 0, 0.07, 0.1);
      pb.add(G.box, C.brassLight, 0, 0, 0.0, 0, 0, 0, 0.5, 0.07, 0.04);
      pb.add(G.box, C.brassLight, 0, 0, 0.0, 0, 0, Math.PI / 2, 0.5, 0.07, 0.04);
      pg.add(pb.mesh()); plat.add(pg); props.push(pg);
    }
    let t = Math.random() * 6;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let ox, oy;
        if (ps && ps.offset) { ox = ps.offset.x; oy = ps.offset.y; }
        else { const k = 0.5 - 0.5 * Math.cos(t * 0.5); ox = dx * k; oy = dy * k; }
        plat.position.set(p.x1 + ox, p.y1 + oy, 0);
        for (const pg of props) pg.rotation.z += dt * 9;
      },
    };
  },

  // プレス：天井から周期的に下りる。(x,y)=上端、len=下りる長さ。st.ext（0=上,1=下）、st.warn（予告の震え）
  piston(T, p) {
    const { G } = K;
    const w = p.w || 1.6, len = p.len || 3, g = new T.Group(); g.position.set(p.x, p.y, 0);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, 0.62, -0.05, 0, 0, 0, w + 0.7, 0.62, 0.8);          // 取り付け箱
    for (const sx of [-1, 1]) b.disc(G.cyl12, C.brass, sx * (w / 2 + 0.2), 0.62, 0.36, 0.1, 0.05);
    b.add(G.box, C.iron, 0, 0.3, -0.05, 0, 0, 0, w * 0.5, 0.14, 0.5);
    g.add(b.mesh());
    const rod = new T.Mesh(G.cyl8, K.mat.steel); g.add(rod);
    // ヘッド（黄と黒のしま＝あぶない）
    const head = new T.Group(); g.add(head);
    b = builder(T);
    b.add(G.box, C.iron, 0, 0.3, 0, 0, 0, 0, w, 0.6, 0.62);
    const n = Math.max(3, Math.round(w / 0.28));
    for (let i = 0; i < n; i++) b.add(G.box, i % 2 ? C.ironDark : C.gold, -w / 2 + (i + 0.5) * (w / n), 0.1, 0.32, 0, 0, 0, w / n * 0.95, 0.18, 0.02);
    for (let i = 0; i < 3; i++) b.add(G.cone4 || G.box, C.danger, -w * 0.3 + i * w * 0.3, -0.02, 0.0, 0, 0, 0, 0.14, 0.1, 0.14);
    head.add(b.mesh());
    let t = Math.random() * 6;
    const place = (ext, warn) => {
      const dy = -len * ext + (warn ? Math.sin(t * 70) * 0.035 : 0), hy = dy;
      head.position.set(warn ? Math.sin(t * 55) * 0.04 : 0, hy, 0);
      const top = 0.5, bot = hy + 0.45;
      rod.scale.set(0.12, Math.max(0.05, top - bot), 0.12); rod.position.set(0, (top + bot) / 2, -0.05);
    };
    place(0, 0);
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let ext, warn;
        if (ps && ps.ext != null) { ext = ps.ext; warn = ps.warn || 0; }
        else { const k = (t / (p.period || 3)) % 1; warn = k > 0.55 && k < 0.65 ? 1 : 0; ext = k > 0.65 && k < 0.65 + (p.duty || 0.35) ? 1 : 0; }
        place(ext, warn > 0.01 ? 1 : 0);
      },
    };
  },

  // 踏み板：乗ると扉が開く。id ごとに色が違う
  plate(T, p) {
    const { G } = K;
    const w = p.w || 1.6, col = DOOR_COLORS[hashStr(String(p.id || 'a')) % DOOR_COLORS.length], g = new T.Group(); g.position.set(p.x, p.y, 0);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, -0.2, 0, 0, 0, 0, w + 0.24, 0.24, 0.66);
    g.add(b.mesh());
    const top = new T.Group(); g.add(top);
    b = builder(T);
    b.add(G.box, col, 0, -0.04, 0, 0, 0, 0, w - 0.1, 0.16, 0.56);
    b.add(G.box, C.cream, 0, 0.05, 0.0, 0, 0, 0, w - 0.5, 0.04, 0.4);
    top.add(b.mesh());
    return { object: g, update(dt, ps) { top.position.y = ps && ps.pressed ? -0.07 : 0.0; } };
  },

  // 扉：対応する踏み板に乗っている間だけ上にスライドして開く。(x,y)=下端の中心
  door(T, p) {
    const { G } = K;
    const h = p.h || 3, w = p.w || 0.5, col = DOOR_COLORS[hashStr(String(p.id || 'a')) % DOOR_COLORS.length], g = new T.Group(); g.position.set(p.x, p.y, 0);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, h + 0.15, 0, 0, 0, 0, w + 0.5, 0.3, 0.7);        // 上の枠（扉がしまわれる）
    g.add(b.mesh());
    const slab = new T.Group(); g.add(slab);
    const lane = laneGroup(T, 'door', h); lane.rotation.z = Math.PI / 2; lane.position.set(w / 2 - 0.02, 0, 0); slab.add(lane);
    b = builder(T);
    b.disc(G.cyl16, col, 0, h * 0.5, 0.33, 0.2, 0.05);
    b.disc(G.cyl16, C.cream, 0, h * 0.5, 0.36, 0.1, 0.03);
    for (let i = 0; i < 3; i++) b.add(G.box, C.brass, 0, h * (0.2 + i * 0.3), 0.32, 0, 0, 0, w * 0.9, 0.06, 0.03);
    slab.add(b.mesh());
    return { object: g, update(dt, ps) { slab.position.y = (ps && ps.open != null ? ps.open : 0) * (h + 0.1); } };
  },

  // 向きが変わるベルト：反転の0.5秒前にランプが赤く点滅
  flipbelt(T, p) {
    const { G, mat } = K;
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    const flip = fr.x1 !== p.x1 || fr.y1 !== p.y1;
    const base = Math.sign(p.speed || 1) * (flip ? -1 : 1);
    const g = new T.Group();
    const body = laneGroup(T, 'belt', fr.L); body.position.set(fr.x1 + Math.sin(fr.a) * 0.1, fr.y1 - Math.cos(fr.a) * 0.1, 0); body.rotation.z = fr.a; g.add(body);
    let b = builder(T).frame(fr.m);
    for (const x of [0.1, fr.L - 0.1]) { b.disc(G.cyl12, C.iron, x, -0.12, 0, 0.13, 0.62); b.disc(G.hubGear, C.brass, x, -0.12, 0.33, 0.12, 0.05); }
    g.add(b.mesh());
    const tex = K.tex.belt.clone(); tex.needsUpdate = true; tex.repeat.set(fr.L / 0.5, 1);
    const belt = new T.Mesh(G.box, mat.belt.clone()); belt.material.map = tex;
    belt.scale.set(fr.L - 0.05, 0.06, 0.52);
    belt.position.set(fr.x1 + Math.cos(fr.a) * fr.L / 2 - Math.sin(fr.a) * -0.03, fr.y1 + Math.sin(fr.a) * fr.L / 2 + Math.cos(fr.a) * -0.03, 0);
    belt.rotation.z = fr.a; g.add(belt);
    // ランプ（向きの矢印つき）
    const lampMat = new T.MeshBasicMaterial({ color: '#ffcf3a' });
    const lamp = new T.Mesh(G.cyl12, lampMat); lamp.rotation.x = Math.PI / 2;
    lamp.scale.set(0.12, 0.06, 0.12); lamp.position.set(fr.x1 + Math.cos(fr.a) * fr.L / 2 - Math.sin(fr.a) * -0.4, fr.y1 + Math.sin(fr.a) * fr.L / 2 + Math.cos(fr.a) * -0.4, 0.33); g.add(lamp);
    const sp = Math.abs(p.speed || 1), per = p.period || 4;
    let t = Math.random() * 3, dirNow = base;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let dir, warn;
        if (ps && ps.dir != null) { dir = ps.dir * (flip ? -1 : 1) * Math.sign(1); warn = ps.warn; }
        else { const k = (t % (per * 2)) < per ? 1 : -1; dir = base * k; warn = (t % per) > per - 0.5; }
        dirNow = dir >= 0 ? 1 : -1;
        tex.repeat.x = Math.abs(tex.repeat.x) * dirNow / (Math.sign(tex.repeat.x) || 1);
        tex.offset.x -= (sp * dt * dirNow) / 0.5;
        lampMat.color.set(warn ? (Math.sin(t * 40) > 0 ? '#ff4a2a' : '#7a2a1a') : dirNow > 0 ? '#ffcf3a' : '#7fd7ff');
      },
    };
  },

  // ---- v6 AB同時押しのギミック ----
  // ABリフト：A と B を両方押している間だけ終点へ進む。足場に A と B の札
  ablift(T, p) {
    const { G } = K;
    const g = new T.Group();
    const w = p.w || 2.4, dx = p.x2 - p.x1, dy = p.y2 - p.y1, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    let b = builder(T);
    b.beam(p.x1 - ux * 0.3, p.y1 - uy * 0.3 - 0.12, p.x2 + ux * 0.3, p.y2 + uy * 0.3 - 0.12, -0.42, 0.1, 0.1, C.ironDark);
    b.beam(p.x1 - ux * 0.3, p.y1 - uy * 0.3 - 0.4, p.x2 + ux * 0.3, p.y2 + uy * 0.3 - 0.4, -0.42, 0.06, 0.06, C.ironDark);
    for (const [ex, ey] of [[p.x1, p.y1], [p.x2, p.y2]]) b.add(G.box, C.copper, ex - ux * 0.35, ey - uy * 0.35 - 0.26, -0.4, 0, 0, 0, 0.14, 0.62, 0.2);
    const na = Math.max(2, Math.floor(dl / 1.6));
    for (let i = 0; i < na; i++) {                                   // 進行方向の矢印を2色（A=青緑、B=赤茶）で
      const k = (i + 0.5) / na, cx = p.x1 + dx * k, cy = p.y1 + dy * k - 0.26;
      for (const s of [-1, 1]) b.beam(cx - ux * 0.16 - uy * 0.12 * s, cy - uy * 0.16 + ux * 0.12 * s, cx + ux * 0.1, cy + uy * 0.1, -0.36, 0.05, 0.02, i % 2 ? C.copper : C.paint);
    }
    g.add(b.mesh());
    const plat = new T.Group(); g.add(plat);
    const lane = laneGroup(T, 'ablift', w); lane.position.x = -w / 2; plat.add(lane);
    b = builder(T);
    b.add(G.box, C.ironDark, 0, -0.34, -0.05, 0, 0, 0, w * 0.5, 0.12, 0.3);
    for (const sx of [-1, 1]) b.disc(G.cyl12, C.brass, sx * w * 0.42, -0.15, 0.31, 0.08, 0.04);
    plat.add(b.mesh());
    addBadge(plat, 'A', -0.3, -0.15, 0.34, 0.3); addBadge(plat, 'B', 0.3, -0.15, 0.34, 0.3);
    const lamp = new T.Mesh(G.cyl12, new T.MeshBasicMaterial({ color: '#7fd7ff' })); lamp.rotation.x = Math.PI / 2; lamp.scale.set(0.09, 0.05, 0.09); lamp.position.set(0, -0.15, 0.36); plat.add(lamp);
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let ox, oy;
        if (ps && ps.offset) { ox = ps.offset.x; oy = ps.offset.y; }
        else { const k = 0.5 - 0.5 * Math.cos(t * 0.5); ox = dx * k; oy = dy * k; }
        plat.position.set(p.x1 + ox, p.y1 + oy, 0);
        lamp.material.color.set(ps && ps.press ? '#ffe36a' : '#7fd7ff');
      },
    };
  },

  // 磁石レール：A+B を両方押している間、車輪が吸いつく。N 極と S 極のしま、押している間は青く光る
  magnet(T, p) {
    const { G } = K;
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    const g = new T.Group();
    const lane = laneGroup(T, 'magnet', fr.L); lane.position.set(fr.x1, fr.y1, 0); lane.rotation.z = fr.a; g.add(lane);
    let b = builder(T).frame(fr.m);
    const n = Math.max(1, Math.floor(fr.L / 1.1));
    for (let i = 0; i < n; i++) {                                    // しま（赤と銀）と U 字磁石のマーク
      const x = (i + 0.5) * fr.L / n, w = fr.L / n * 0.8;
      b.add(G.box, i % 2 ? '#d85a4a' : '#c9d3dc', x, 0.0, 0.31, 0, 0, 0, w, 0.12, 0.02);
      if (i % 3 === 1) { b.beam(x - 0.14, -0.3, x - 0.14, -0.14, 0.32, 0.06, 0.02, '#d85a4a'); b.beam(x + 0.14, -0.3, x + 0.14, -0.14, 0.32, 0.06, 0.02, '#c9d3dc'); b.beam(x - 0.14, -0.3, x + 0.14, -0.3, 0.32, 0.06, 0.02, C.ironDark); }
    }
    g.add(b.mesh());
    const glowMat = new T.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: 0, depthWrite: false });
    const glow = new T.Mesh(G.box, glowMat); glow.scale.set(fr.L + 0.1, 0.22, 0.2);
    glow.position.set(fr.x1 + Math.cos(fr.a) * fr.L / 2 - Math.sin(fr.a) * 0.08, fr.y1 + Math.sin(fr.a) * fr.L / 2 + Math.cos(fr.a) * 0.08, 0.2); glow.rotation.z = fr.a; g.add(glow);
    let t = 0;
    return { object: g, update(dt, ps) { t += dt; const on = ps && ps.active; glowMat.opacity += (((on ? 0.55 + 0.25 * Math.sin(t * 14) : 0.0) - glowMat.opacity) * Math.min(1, dt * 12)); } };
  },


  // ---- v8 火山・遊園地のギミック ----
  // 間欠泉：床の穴。予告（warn 0→1）で湯気と震え、噴出（erupt）で白い水柱。(x,y)=口の中心（床の上面）
  geyser(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const w = p.w || 1.8, h = p.h || 7;
    let b = builder(T);
    b.add(G.box, '#4a3a3e', 0, -0.05, 0.05, 0, 0, 0, w + 0.9, 0.34, 0.8);               // 岩の縁
    b.add(G.box, '#6a5658', -w / 2 - 0.4, 0.1, 0.1, 0, 0, 0.5, 0.5, 0.3, 0.7); b.add(G.box, '#6a5658', w / 2 + 0.4, 0.1, 0.1, 0, 0, -0.5, 0.5, 0.3, 0.7);
    b.add(G.box, '#ff7a2a', 0, 0.02, 0.3, 0, 0, 0, w * 0.8, 0.08, 0.2);                 // 口のなかの赤い光
    g.add(b.mesh());
    const colMat = new T.MeshBasicMaterial({ color: '#fff4e8', transparent: true, opacity: 0, depthWrite: false });
    const col = new T.Mesh(G.box, colMat); col.visible = false; g.add(col);
    const puffM = new T.MeshBasicMaterial({ color: '#f4eae0', transparent: true, opacity: 0.8, depthWrite: false });
    const puffs = []; for (let i = 0; i < 9; i++) { const m = new T.Mesh(G.cyl12, puffM); m.rotation.x = Math.PI / 2; m.visible = false; g.add(m); puffs.push(m); }
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const warn = ps ? ps.warn || 0 : (t % 6) > 5.2 ? 1 : 0, erupt = ps ? ps.erupt || 0 : (t % 6) > 4 && (t % 6) < 5.5 ? 1 : 0;
        g.position.x = p.x + (warn > 0 ? Math.sin(t * 60) * 0.03 : 0);
        col.visible = erupt > 0;
        if (erupt > 0) { const hh = Math.min(h, 6 + h * 0.3); col.scale.set(w * (0.8 + 0.1 * Math.sin(t * 30)), hh, 0.35); col.position.set(0, hh / 2, 0.15); colMat.opacity = 0.55 + 0.15 * Math.sin(t * 25); }
        puffs.forEach((m, i) => {
          const on = erupt > 0 || warn > 0, k = ((t * (erupt ? 1.6 : 0.9) + i / puffs.length) % 1);
          m.visible = on;
          if (on) { const r = (erupt ? 0.5 : 0.25) * (0.6 + k); m.position.set(Math.sin(i * 2.1 + t) * w * 0.35, 0.2 + k * (erupt ? h * 0.9 : 1.6), 0.3); m.scale.set(r, 0.2, r); puffM.opacity = 0.75; }
        });
      },
    };
  },

  // 溶岩の海：x1〜x2 の下の面。表面（ps.level）がゆっくり上下。表面のフェルトの縫い目と泡
  lava(T, p) {
    const { G } = K;
    const g = new T.Group();
    const x1 = Math.min(p.x1, p.x2), x2 = Math.max(p.x1, p.x2), wd = x2 - x1, cx = (x1 + x2) / 2;
    const bodyM = new T.MeshBasicMaterial({ color: '#e8541f' }), topM = new T.MeshBasicMaterial({ color: '#ff9a3a' }), hotM = new T.MeshBasicMaterial({ color: '#ffd070' });
    const body = new T.Mesh(G.box, bodyM); body.scale.set(wd, 12, 1.4); g.add(body);
    const top = new T.Mesh(G.box, topM); top.scale.set(wd, 0.5, 1.5); g.add(top);
    const bs = []; const nb = Math.max(4, Math.floor(wd / 2.2));
    for (let i = 0; i < nb; i++) { const m = new T.Mesh(G.cyl12, hotM); m.rotation.x = Math.PI / 2; g.add(m); bs.push({ m, ph: i * 1.7, x: x1 + (i + 0.5) * wd / nb }); }
    const sw = []; for (let i = 0; i < nb; i++) { const m = new T.Mesh(G.box, hotM); m.scale.set(1.2, 0.07, 0.05); g.add(m); sw.push({ m, x: x1 + (i + 0.5) * wd / nb }); }
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const lv = ps && ps.level != null ? ps.level : p.y + (p.amp ?? 1.5) * Math.sin(t * 6.283 / (p.period || 12));
        body.position.set(cx, lv - 6, 0); top.position.set(cx, lv - 0.2, 0.05);
        bs.forEach((o, i) => { const k = (t * 0.5 + o.ph) % 2; const r = k < 1 ? 0.28 * k : 0; o.m.visible = r > 0.02; o.m.position.set(o.x + Math.sin(o.ph) * 0.5, lv + 0.02 + 0.2 * k, 0.7); o.m.scale.set(r, 0.1, r); });
        sw.forEach((o, i) => { o.m.position.set(o.x + Math.sin(t * 0.8 + i) * 0.4, lv - 0.38, 0.76); });
      },
    };
  },

  // 観覧車：回る輪と、いつも水平なゴンドラ（足場）。ゴンドラの位置は ps.gondolas[i]={x,y}（上面の中心）
  wheel(T, p) {
    const { G } = K;
    const g = new T.Group();
    const r = p.r || 6, n = p.n || 6, w = p.w || 2.4, om = (p.speed ?? 12) * Math.PI / 180;
    const PALW = ['#ef6f8a', '#ffd35a', '#5fc4d8', '#8fd36a', '#b58cf0', '#ff9a4a'];
    // 支え（A 字の脚）
    let b = builder(T);
    b.beam(p.x - 2.2, p.y - r - 2.2, p.x, p.y, -0.7, 0.18, 0.16, '#8a78b0'); b.beam(p.x + 2.2, p.y - r - 2.2, p.x, p.y, -0.7, 0.18, 0.16, '#8a78b0');
    b.disc(G.cyl12, '#ffd35a', p.x, p.y, -0.6, 0.5, 0.3);
    g.add(b.mesh());
    // 回る輪（リムと 6 本のスポーク。電飾）
    const rim = new T.Group(); rim.position.set(p.x, p.y, -0.55); g.add(rim);
    b = builder(T);
    const seg = 28;
    for (let i = 0; i < seg; i++) { const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2; b.beam(Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r, 0, 0.14, 0.14, '#e8e0f0'); if (i % 2) b.disc(G.cyl8, PALW[i % 6], Math.cos(a0) * r, Math.sin(a0) * r, 0.12, 0.13, 0.1); }
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; b.beam(0, 0, Math.cos(a) * r, Math.sin(a) * r, -0.05, 0.1, 0.1, '#c8b8e0'); }
    rim.add(b.mesh());
    // ゴンドラ（足場＋吊り下げのキャビン）
    const cabs = [];
    for (let i = 0; i < n; i++) {
      const cg = new T.Group();
      const lane = laneGroup(T, 'wheel', w); lane.position.x = -w / 2; cg.add(lane);
      const cb = builder(T);
      cb.add(G.box, PALW[i % 6], 0, -0.62, 0, 0, 0, 0, w * 0.9, 0.55, 0.5);
      cb.add(G.box, '#fff2e0', 0, -0.95, 0, 0, 0, 0, w * 0.95, 0.1, 0.52);
      for (const sx of [-1, 1]) cb.add(G.box, '#c8b8e0', sx * w * 0.42, -0.2, 0, 0, 0, 0, 0.06, 0.4, 0.06);
      cg.add(cb.mesh()); g.add(cg); cabs.push(cg);
    }
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const ph = (p.phase || 0) * Math.PI * 2;
        rim.rotation.z = ps && ps.angle != null ? ps.angle + ph : om * t + ph;
        for (let i = 0; i < n; i++) {
          const q = ps && ps.gondolas && ps.gondolas[i] ? ps.gondolas[i] : (() => { const th = ph + i * Math.PI * 2 / n + om * t; return { x: p.x + r * Math.cos(th), y: p.y + r * Math.sin(th) }; })();
          cabs[i].position.set(q.x, q.y, 0);
        }
      },
    };
  },

  // 大砲：床に据えた砲身。台車が入ると捕まり（st.loaded）、発射（st.fire）で炎。(x,y)=砲口の床の上面。angle=向き（度）
  cannon(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const ang = (p.angle ?? 60) * Math.PI / 180;
    let b = builder(T);
    b.add(G.box, '#6a5a70', 0, 0.05, 0, 0, 0, 0, 2.2, 0.3, 1.0);                          // 台
    for (const sx of [-1, 1]) b.disc(G.cyl12, '#3a3a48', sx * 0.8, 0.45, 0.52, 0.42, 0.14);  // 車輪
    g.add(b.mesh());
    const bar = new T.Group(); bar.position.set(0, 0.95, 0); bar.rotation.z = ang; g.add(bar);
    const bb2 = builder(T);
    bb2.add(G.box, '#b0243a', 0.7, 0, 0, 0, 0, 0, 2.4, 1.0, 0.8);
    bb2.add(G.box, '#ffd35a', 1.85, 0, 0, 0, 0, 0, 0.3, 1.14, 0.9); bb2.add(G.box, '#ffd35a', -0.3, 0, 0, 0, 0, 0, 0.26, 1.1, 0.88);
    bb2.add(G.box, '#fff2e0', 0.9, 0, 0.42, 0, 0, 0, 0.3, 0.9, 0.02);
    bar.add(bb2.mesh());
    const flashM = new T.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0, depthWrite: false });
    const flash = new T.Mesh(G.cyl12, flashM); flash.rotation.x = Math.PI / 2; flash.position.set(2.2, 0, 0.2); bar.add(flash);
    const lampM = new T.MeshBasicMaterial({ color: '#7fd7ff' }); const lamp = new T.Mesh(G.cyl12, lampM); lamp.rotation.x = Math.PI / 2; lamp.scale.set(0.12, 0.05, 0.12); lamp.position.set(0.6, 0.62, 0.42); bar.add(lamp);
    addBadge(g, 'B', 0, 1.9, 0.5, 0.45);
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const fire = ps ? ps.fire || 0 : 0;
        flashM.opacity = Math.min(1, fire * 1.3); flash.scale.set(0.9 * fire + 0.01, 0.1, 0.9 * fire + 0.01);
        lampM.color.set(ps && ps.loaded ? '#ffe36a' : '#7fd7ff');
        g.position.y = p.y + (ps && ps.loaded ? Math.sin(t * 40) * 0.015 : 0);
        bar.scale.x = 1 - fire * 0.12;
      },
    };
  },

  launcher(T, p) {
    const { G, mat } = K;
    const w = p.w || 1.2, g = new T.Group();
    g.position.set(p.x, p.y, 0);
    let b = builder(T);
    // 箱（板の下に吊り下がる）
    b.add(G.box, C.iron, 0, -0.42, 0, 0, 0, 0, w + 0.1, 0.5, 0.62);
    b.add(G.box, C.ironDark, 0, -0.19, 0, 0, 0, 0, w + 0.18, 0.06, 0.66);
    for (const s of [-1, 1]) b.add(G.box, C.brass, s * (w / 2 + 0.06), -0.42, 0, 0, 0, 0, 0.06, 0.56, 0.66);
    // 上向きの矢印（手前）
    for (let k = 0; k < 2; k++) {
      b.beam(-0.16, -0.58 + k * 0.17, 0, -0.48 + k * 0.17, 0.32, 0.05, 0.02, C.gold);
      b.beam(0, -0.48 + k * 0.17, 0.16, -0.58 + k * 0.17, 0.32, 0.05, 0.02, C.gold);
    }
    g.add(b.mesh());
    addBadge(g, p.key || 'B', w / 2 - 0.12, -0.42, 0.34, 0.3);
    // バネ（板とつながって伸びる）
    const spring = new T.Mesh(G.spring, mat.vc);
    const sb = builder(T); sb.add(G.spring, C.brassLight); spring.geometry = sb.build();
    spring.position.set(0, -0.62, 0); spring.scale.set(0.5, 0.5, 0.5);
    g.add(spring);
    // 板（辛子色のフェルト）
    const plate = laneGroup(T, 'launcher', w - 0.04); plate.children[0].position.x = plate.children[1].position.x = -(w - 0.04) / 2; plate.scale.y = 0.45; g.add(plate);

    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let y;
        if (ps && ps.offset) y = ps.offset.y;
        else if (ps && ps.press != null) y = ps.press * PART_DIMS.launcherJump;
        else { const k = (t % 2.2); y = k < 0.12 ? (k / 0.12) * 0.4 : Math.max(0, 0.4 - (k - 0.12) * 0.6); }
        plate.position.y = y;
        spring.scale.y = 0.5 + y;
      },
    };
  },

  seesaw(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    let b = builder(T);
    // 支柱（奥）
    for (const s of [-1, 1]) b.beam(s * 0.55, -1.3, 0, -0.18, -0.38, 0.1, 0.1, C.copper);
    b.add(G.box, C.ironDark, 0, -1.33, -0.38, 0, 0, 0, 1.4, 0.08, 0.3);
    b.disc(G.cyl12, C.ironDark, 0, -0.18, 0, 0.07, 0.9);
    g.add(b.mesh());
    // 板（さび色のフェルト）
    const plank = new T.Group(); g.add(plank);
    const lane = laneGroup(T, 'seesaw', p.len); lane.position.x = -p.len / 2; plank.add(lane);
    b = builder(T);
    b.disc(G.hubGear, C.brass, 0, -0.18, 0.36, 0.2, 0.08);
    b.disc(G.cyl12, C.copper, 0, -0.18, 0.41, 0.07, 0.04);
    for (const s of [-1, 1]) b.add(G.box, C.gold, s * (p.len / 2 - 0.2), -0.13, 0.33, 0, 0, 0, 0.25, 0.06, 0.02);
    plank.add(b.mesh());
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        plank.rotation.z = ps && ps.angle != null ? ps.angle : Math.sin(t * 0.8) * (p.maxAngle || 0.3);
      },
    };
  },

  rotor(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const spin = new T.Group(); g.add(spin);
    const r = p.r, n = p.arms || 3, hub = r * PART_DIMS.rotorHubRatio;
    let b = builder(T);
    // 奥の大歯車（飾り。一緒に回る）
    b.add(G.bigGear, C.copperDark, 0, 0, -0.55, 0, 0, 0, r * 1.02, r * 1.02, 0.12);
    // 腕（中心線が当たり判定の線分。上下に0.15ずつの太さ）
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = new T.Matrix4().makeRotationZ(a);
      b.frame(m);
      b.add(G.box, C.brass, (hub + r) / 2, 0, 0, 0, 0, 0, r - hub, 0.3, 0.5);
      b.add(G.box, C.brassDark, (hub + r) / 2, 0, 0, 0, 0, 0, r - hub - 0.1, 0.18, 0.56);
      for (let x = hub + 0.3; x < r - 0.1; x += 0.45) b.disc(G.cyl6, C.brassLight, x, 0, 0.29, 0.035, 0.02);
      b.disc(G.cyl12, C.copper, r, 0, 0, 0.15, 0.56);
      b.disc(G.cyl12, C.gold, r, 0, 0.29, 0.08, 0.02);
    }
    b.frame(null);
    b.disc(G.hubGear, C.brass, 0, 0, 0, hub, 0.62);
    b.disc(G.cyl16, C.copper, 0, 0, 0.32, hub * 0.55, 0.04);
    b.disc(G.cyl8, C.ironDark, 0, 0, 0.34, hub * 0.2, 0.04);
    spin.add(b.mesh());
    // 軸受け（奥の壁へ）
    b = builder(T);
    b.disc(G.cyl12, C.ironDark, 0, 0, -0.9, 0.18, 0.7);
    g.add(b.mesh());
    let t = 0;
    return {
      object: g,
      update(dt, ps) { t += dt; spin.rotation.z = ps && ps.angle != null ? ps.angle : t * (p.speed || 0.4); },
    };
  },

  conveyor(T, p) {
    const { G, mat } = K;
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    const flip = fr.x1 !== p.x1 || fr.y1 !== p.y1; // 線分を入れ替えたら向きも反転
    const dir = Math.sign(p.speed || 1) * (flip ? -1 : 1);
    const g = new T.Group();
    const body = laneGroup(T, 'belt', fr.L); body.position.set(fr.x1 + Math.sin(fr.a) * 0.1, fr.y1 - Math.cos(fr.a) * 0.1, 0); body.rotation.z = fr.a; g.add(body);
    let b = builder(T).frame(fr.m);
    for (const x of [0.1, fr.L - 0.1]) { b.disc(G.cyl12, C.iron, x, -0.12, 0, 0.13, 0.62); b.disc(G.hubGear, C.brass, x, -0.12, 0.33, 0.12, 0.05); }
    g.add(b.mesh());
    const tex = K.tex.belt.clone(); tex.needsUpdate = true;
    tex.repeat.set((fr.L / 0.5) * dir, 1);
    const belt = new T.Mesh(G.box, mat.belt.clone()); belt.material.map = tex;
    belt.scale.set(fr.L - 0.05, 0.06, 0.52);
    belt.position.set(fr.x1 + Math.cos(fr.a) * fr.L / 2 - Math.sin(fr.a) * -0.03, fr.y1 + Math.sin(fr.a) * fr.L / 2 + Math.cos(fr.a) * -0.03, 0);
    belt.rotation.z = fr.a;
    g.add(belt);
    const sp = Math.abs(p.speed || 1);
    return { object: g, update(dt) { tex.offset.x -= (sp * dt) / 0.5; } };
  },

  fan(T, p) {
    const { G, mat } = K;
    const g = new T.Group();
    const fx = p.fx || 0, fy = p.fy || 0, horiz = Math.abs(fx) > Math.abs(fy);
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, y0 = p.y, y1 = p.y + p.h;
    // 吹き出し口：力の向きと反対側の辺に置く
    const vent = new T.Group(); g.add(vent);
    let len, ang;
    if (horiz) { len = p.h; ang = Math.PI / 2; vent.position.set(fx > 0 ? x0 : x1, (y0 + y1) / 2, 0); vent.rotation.z = fx > 0 ? -Math.PI / 2 : Math.PI / 2; }
    else { len = p.w; ang = 0; vent.position.set(p.x, fy > 0 ? y0 : y1, 0); vent.rotation.z = fy > 0 ? 0 : Math.PI; }
    let b = builder(T);
    b.add(G.box, C.iron, 0, -0.2, 0, 0, 0, 0, len, 0.4, 0.66);
    b.add(G.box, C.copper, 0, -0.01, 0, 0, 0, 0, len + 0.1, 0.06, 0.7);
    for (let x = -len / 2 + 0.15; x < len / 2 - 0.1; x += 0.22) b.add(G.box, C.brass, x, 0.02, 0, 0, 0, 0, 0.06, 0.05, 0.64);
    for (const s of [-1, 1]) b.add(G.box, C.ironDark, s * (len / 2 + 0.02), -0.2, 0, 0, 0, 0, 0.08, 0.42, 0.7);
    b.disc(G.cyl16, C.ironDark, 0, -0.2, 0.33, 0.17, 0.02);
    vent.add(b.mesh());
    const blades = new T.Group(); blades.position.set(0, -0.2, 0.35); vent.add(blades);
    b = builder(T);
    for (let k = 0; k < 4; k++) b.add(G.box, C.brassLight, 0, 0, 0, 0, 0.35, (k * Math.PI) / 2, 0.3, 0.07, 0.02);
    b.disc(G.cyl8, C.copper, 0, 0, 0.01, 0.05, 0.03);
    blades.add(b.mesh());
    // 風の粒
    const N = Math.min(60, Math.max(16, Math.round(p.w * p.h * 3)));
    const pos = new Float32Array(N * 3), rnd = Array.from({ length: N }, () => Math.random());
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const pts = new T.Points(geo, mat.wind); pts.frustumCulled = false; g.add(pts);
    const fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
    let t = 0;
    const place = () => {
      for (let i = 0; i < N; i++) {
        const ph = (rnd[i] + t * 0.6) % 1, side = ((rnd[i] * 7.31) % 1);
        let x, y;
        if (horiz) { x = ux > 0 ? x0 + ph * p.w : x1 - ph * p.w; y = y0 + side * p.h; }
        else { y = uy > 0 ? y0 + ph * p.h : y1 - ph * p.h; x = x0 + side * p.w; }
        pos[i * 3] = x + Math.sin(t * 3 + i) * 0.05; pos[i * 3 + 1] = y; pos[i * 3 + 2] = ((rnd[i] * 13.7) % 1) * 0.8 - 0.4;
      }
      geo.attributes.position.needsUpdate = true;
    };
    place();
    return {
      object: g,
      update(dt, ps) {
        const on = !(ps && ps.active === false);
        if (on) { t += dt; blades.rotation.z += dt * 14; place(); }
        pts.visible = on;
      },
    };
  },

  crumble(T, p) {
    const { G } = K;
    const fr = segFrame(T, p.x1, p.y1, p.x2, p.y2);
    const g = new T.Group();
    const moving = new T.Group(); g.add(moving);
    // 板を数枚に分けて、ひびの入った古い木の足場に見せる
    const n = Math.max(2, Math.round(fr.L / 0.9)), w = fr.L / n;
    const boards = [];
    for (let i = 0; i < n; i++) {
      const m = laneGroup(T, 'crumble', w - 0.05); m.position.x = -(w - 0.05) / 2;
      const holder = new T.Group();
      holder.position.set(fr.x1 + Math.cos(fr.a) * (w * (i + 0.5)), fr.y1 + Math.sin(fr.a) * (w * (i + 0.5)), 0);
      holder.rotation.z = fr.a;
      holder.add(m); moving.add(holder); boards.push(holder);
    }
    // 支えの金具（落ちない）
    const b = builder(T).frame(fr.m);
    for (const x of [0, fr.L]) { b.add(G.box, C.iron, x, -0.12, -0.32, 0, 0, 0, 0.14, 0.3, 0.1); b.add(G.endGear, C.copper, x, -0.12, -0.26); }
    b.frame(null); g.add(b.mesh());
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let shake = 0, off = null, fallen = false;
        if (ps) { shake = ps.shake || 0; off = ps.offset; fallen = !!ps.fallen; }
        else { const k = t % 5.5; shake = k < 0.8 ? k / 0.8 : 0; fallen = k >= 0.8 && k < 4.8; off = fallen ? { x: 0, y: -Math.min(12, 0.5 * 12 * (k - 0.8) ** 2) } : null; }
        moving.position.set(off ? off.x : 0, off ? off.y : 0, 0);
        boards.forEach((h, i) => {
          h.children[0].position.y = Math.sin(t * 40 + i * 2) * 0.03 * shake;
          h.children[0].rotation.z = fallen ? (i % 2 ? 0.25 : -0.2) * Math.min(1, -(off ? off.y : 0) / 2) : Math.sin(t * 33 + i) * 0.03 * shake;
        });
        moving.visible = !(fallen && off && off.y < -14);
      },
    };
  },

  gate(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const h = p.h || 2.4, W = PART_DIMS.gateWidth;
    let b = builder(T);
    // レール（奥と手前）
    for (const z of [-0.36, 0.36]) {
      for (const s of [-1, 1]) b.add(G.box, C.iron, s * (W / 2 + 0.06), h + 0.15, z, 0, 0, 0, 0.06, h * 2 + 0.6, 0.06);
      b.add(G.box, C.brass, 0, h * 2 + 0.45, z, 0, 0, 0, W + 0.3, 0.1, 0.08);
    }
    b.disc(G.hubGear, C.brass, 0, h * 2 + 0.55, 0.4, 0.22, 0.06);
    g.add(b.mesh());
    addBadge(g, p.key || 'A', 0, h * 2 + 0.55, 0.45, 0.34);
    // 扉（さび色のフェルト。縫い目が横にならぶ）
    const door = new T.Group(); g.add(door);
    const slab = new T.Mesh(feltBoxGeo(T, W, h, 0.6), K_felt.gate.side); slab.position.y = h / 2; door.add(slab);
    b = builder(T);
    for (let k = 0; k < 4; k++) b.add(G.box, k % 2 ? C.gold : C.ironDark, 0, 0.08 + k * 0.08, 0.31, 0, 0, 0, W - 0.02, 0.08, 0.02);
    b.disc(G.hubGear, C.brassLight, 0, h * 0.6, 0.32, 0.15, 0.04);
    door.add(b.mesh());

    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        let y;
        if (ps && ps.offset) y = ps.offset.y;
        else if (ps && ps.open != null) y = ps.open * (h + PART_DIMS.gateExtra);
        else y = (0.5 - 0.5 * Math.cos(t * 0.9)) * (h + PART_DIMS.gateExtra);
        door.position.y = y;
      },
    };
  },

  hammer(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, 0.25, -0.35, 0, 0, 0, 0.7, 0.7, 0.1);
    b.disc(G.cyl12, C.iron, 0, 0, -0.1, 0.16, 0.5);
    g.add(b.mesh());
    const arm = new T.Group(); g.add(arm);
    const L = p.len, R = PART_DIMS.hammerHeadR;
    b = builder(T);
    b.disc(G.hubGear, C.brass, 0, 0, 0.12, 0.22, 0.1);
    b.add(G.box, C.iron, 0, -L / 2, 0.12, 0, 0, 0, 0.14, L, 0.1);
    b.add(G.box, C.ironDark, 0, -L / 2, 0.12, 0, 0, 0, 0.06, L - 0.3, 0.12);
    // 頭：赤い鉄の重り（危険）。黒い帯と金のリベット
    for (const z of [-0.25, 0.25]) b.disc(G.cyl16, C.ironDark, 0, -L, z, R + 0.02, 0.08);
    b.disc(G.cyl16, C.dangerDark, 0, -L, 0.36, R * 0.6, 0.02);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.disc(G.cyl6, C.gold, Math.cos(a) * R * 0.78, -L + Math.sin(a) * R * 0.78, 0.36, 0.04, 0.02); }
    arm.add(b.mesh());
    const head = new T.Mesh(G.cyl16, K.mat.feltHazard); head.scale.set(R, 0.7, R); head.rotation.x = Math.PI / 2; head.position.set(0, -L, 0); arm.add(head);   // 赤いフェルトの重り
    const eye = new T.Mesh(G.sph, K.mat.danger); eye.scale.setScalar(0.1); eye.position.set(0, -L, 0.38); arm.add(eye);
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        arm.rotation.z = ps && ps.angle != null ? ps.angle : (p.amp || 1) * Math.sin((2 * Math.PI * t) / (p.period || 3));
      },
    };
  },

  spikes(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const spin = new T.Group(); g.add(spin);
    const b = builder(T);
    b.add(G.spikeGear, C.iron, 0, 0, 0, 0, 0, 0, p.r, p.r, 0.5);
    b.add(G.spikeGear, C.danger, 0, 0, 0, 0, 0, Math.PI / 10, p.r * 0.82, p.r * 0.82, 0.56);
    b.disc(G.cyl12, C.ironDark, 0, 0, 0, p.r * 0.3, 0.62);
    spin.add(b.mesh());
    const core = new T.Mesh(G.sph, K.mat.danger); core.scale.set(p.r * 0.16, p.r * 0.16, 0.05); core.position.z = 0.32; spin.add(core);
    let t = 0;
    return { object: g, update(dt) { t += dt; spin.rotation.z = -t * 1.6; } };
  },

  checkpoint(T, p) {
    const { G, mat } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, -0.55);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, 0.06, 0, 0, 0, 0, 0.7, 0.12, 0.4);
    b.add(G.cyl12, C.brass, 0, 0.8, 0, 0, 0, 0, 0.07, 1.4, 0.07);
    b.add(G.cyl12, C.copper, 0, 0.18, 0, 0, 0, 0, 0.14, 0.14, 0.14);
    b.disc(G.cyl16, C.brassDark, 0, 1.6, 0, 0.32, 0.12);
    b.disc(G.cyl16, C.face, 0, 1.6, 0.06, 0.24, 0.02);
    g.add(b.mesh());
    // ランプの輪（通過すると暖色に灯る）
    const ringMat = new T.MeshBasicMaterial({ color: '#2b5a5a' });
    const ring = new T.Mesh(new T.TorusGeometry(0.27, 0.035, 5, 20), ringMat); ring.position.set(0, 1.6, 0.08); g.add(ring);
    const halo = new T.Mesh(G.plane, mat.halo); halo.scale.setScalar(1.6); halo.position.set(0, 1.6, 0.1); halo.visible = false; g.add(halo);
    // 大きなゼンマイ
    const key = new T.Group(); key.position.set(0, 1.6, 0.12); g.add(key);
    b = builder(T);
    b.add(G.box, C.brass, 0, 0, 0, 0, 0, 0, 0.1, 0.1, 0.06);
    for (const x of [-0.13, 0.13]) { b.disc(G.cyl16, C.brassLight, x, 0, 0, 0.11, 0.05); b.disc(G.cyl12, C.brassDark, x, 0, 0.01, 0.045, 0.06); }
    key.add(b.mesh());
    let t = 0, spinV = 0.6, was = false;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const on = ps ? !!ps.active : (t % 6) > 3;
        if (on && !was) spinV = 14;
        was = on;
        spinV = damp(spinV, on ? 1.5 : 0.4, 1.5, dt);
        key.rotation.z -= spinV * dt;
        ringMat.color.set(on ? C.lamp : '#2b5a5a');
        halo.visible = on; if (on) halo.scale.setScalar(1.5 + Math.sin(t * 4) * 0.1);
      },
    };
  },

  goal(T, p) {
    const { G, mat } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, -0.45);
    let b = builder(T);
    b.add(G.box, C.ironDark, 0, 0.08, 0, 0, 0, 0, 0.8, 0.16, 0.5);
    b.add(G.cyl12, C.brass, 0, 1.75, 0, 0, 0, 0, 0.06, 3.4, 0.06);
    for (let y = 0.4; y < 3.3; y += 0.7) b.add(new T.TorusGeometry(0.075, 0.02, 4, 10), C.copper, 0, y, 0, Math.PI / 2, 0, 0);
    b.add(G.sph, C.brassLight, 0, 3.5, 0, 0, 0, 0, 0.1, 0.1, 0.1);
    g.add(b.mesh());
    const top = new T.Group(); top.position.set(0, 3.62, 0); g.add(top);
    b = builder(T); b.disc(G.hubGear, C.gold, 0, 0, 0, 0.16, 0.05); top.add(b.mesh());
    // 旗（布を頂点で波打たせる）
    const [c, x] = canvas(256, 160);
    x.drawImage(feltCanvas({ base: FELT.cream.base, stitch: FELT.cream.stitch, w: 256, h: 160, border: false, seed: 5 }), 0, 0);
    x.fillStyle = C.paint; x.fillRect(0, 0, 256, 18); x.fillRect(0, 142, 256, 18);
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? C.brass : C.copper; x.fillRect(i * 16, 18, 16, 6); x.fillRect(i * 16 + 8, 136, 16, 6); }
    x.save(); x.translate(80, 80); x.fillStyle = C.brass;
    x.beginPath();
    for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, r = (i % 4 < 2) ? 42 : 34; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.fill(); x.fillStyle = C.cream; x.beginPath(); x.arc(0, 0, 14, 0, Math.PI * 2); x.fill(); x.restore();
    x.fillStyle = '#3a2414'; x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ゴール', 182, 82);
    const flagTex = toTex(T, c);
    const fgeo = new T.PlaneGeometry(1.5, 0.94, 10, 3); fgeo.translate(0.75 + 0.06, 0, 0);
    const base = fgeo.attributes.position.array.slice();
    const flagMat = new T.MeshLambertMaterial({ map: flagTex, side: T.DoubleSide });
    const flag = new T.Mesh(fgeo, flagMat); flag.position.set(0, 2.9, 0); g.add(flag);
    const halo = new T.Mesh(G.plane, mat.halo); halo.scale.setScalar(2.6); halo.position.set(0.8, 2.9, -0.1); halo.visible = false; g.add(halo);
    let t = 0;
    return {
      object: g,
      update(dt, ps) {
        t += dt;
        const reached = !!(ps && (ps.active || ps.collected));
        const pa = fgeo.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          const bx = base[i * 3], k = (bx - 0.06) / 1.5;
          pa.array[i * 3 + 2] = Math.sin(t * (reached ? 9 : 4) - bx * 3) * 0.12 * k;
          pa.array[i * 3 + 1] = base[i * 3 + 1] - k * k * 0.05;
        }
        pa.needsUpdate = true;
        top.rotation.z += dt * (reached ? 8 : 1);
        halo.visible = reached;
      },
    };
  },

  bolt(T, p) {
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const m = new T.Mesh(boltGeo(T), K.mat.gold); g.add(m);
    return collectible(g, m, 1);
  },

  goldgear(T, p) {
    const { G, mat } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, 0);
    const b = builder(T);
    b.add(G.midGear, C.gold, 0, 0, 0, 0, 0, 0, 0.42, 0.42, 0.12);
    b.disc(G.cyl12, C.goldDark, 0, 0, 0, 0.12, 0.16);
    const m = new T.Mesh(b.build(), mat.gold); g.add(m);
    const gem = new T.Mesh(G.sph, mat.lcd); gem.scale.set(0.08, 0.08, 0.05); gem.position.z = 0.08; m.add(gem);
    const halo = new T.Mesh(G.plane, mat.halo); halo.scale.setScalar(1.8); halo.position.z = -0.1; g.add(halo);
    return collectible(g, m, 0.6, halo);
  },

  sign(T, p) {
    const { G } = K;
    const g = new T.Group(); g.position.set(p.x, p.y, -0.6);
    const b = builder(T);
    b.add(G.box, C.woodDark, 0, 0.9, 0, 0, 0, 0, 0.1, 1.8, 0.1);
    for (const [x, y] of [[-0.98, 1.66], [0.98, 1.66], [-0.98, 2.64], [0.98, 2.64]]) b.disc(G.cyl6, C.brassLight, x, y, 0.0, 0.035, 0.03);
    g.add(b.mesh());
    const back = new T.Mesh(feltBoxGeo(T, 2.1, 1.08, 0.06), K_felt.gate.side); back.position.set(0, 2.15, -0.04); g.add(back);
    const board = new T.Mesh(G.plane, new T.MeshBasicMaterial({ map: textTexture(T, p.text || '') }));
    board.scale.set(1.96, 0.98, 1); board.position.set(0, 2.15, 0.0); g.add(board);
    return { object: g };
  },
};

let _boltGeo = null;
function boltGeo(T) {
  if (_boltGeo) return _boltGeo;
  const { G } = K, b = builder(T);
  b.add(G.cyl6, C.gold, 0, 0, 0, Math.PI / 2, 0, Math.PI / 6, 0.2, 0.1, 0.2);
  b.add(G.cyl12, C.goldDark, 0, 0, -0.07, Math.PI / 2, 0, 0, 0.24, 0.025, 0.24);
  b.add(G.cyl8, C.gold, 0, 0, -0.17, Math.PI / 2, 0, 0, 0.075, 0.2, 0.075);
  b.add(G.box, C.goldDark, 0, 0, 0.051, 0, 0, 0, 0.2, 0.035, 0.01);
  _boltGeo = b.build();
  return _boltGeo;
}
function collectible(g, m, spinRate, halo) {
  let t = Math.random() * 6, got = 0;
  const y0 = 0;
  return {
    object: g,
    update(dt, ps) {
      t += dt;
      const taken = !!(ps && ps.collected);
      got = taken ? Math.min(1, got + dt * 4) : 0;
      m.rotation.y = t * 2.2 * spinRate + got * 12;
      m.position.y = y0 + Math.sin(t * 2.4) * 0.07 + got * 0.8;
      const s = 1 - got; m.scale.setScalar(Math.max(0.001, s * (1 + got * 0.6)));
      if (halo) { halo.visible = !taken; halo.scale.setScalar(1.6 + Math.sin(t * 3) * 0.15); }
      g.visible = got < 1;
    },
  };
}

// bolt を全部1つの InstancedMesh で描く（1ドローコール）。collect(i) で i 番目を消す
export function createBoltBatch(THREE, parts) {
  const T = THREE; initModels(T);
  const list = parts.filter((p) => p.type === 'bolt');
  const im = new T.InstancedMesh(boltGeo(T), K.mat.gold, Math.max(1, list.length));
  im.name = 'Bolts';
  const got = new Float32Array(list.length), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), v = new T.Vector3();
  const taken = new Uint8Array(list.length);
  let t = 0;
  im.count = list.length;
  function update(dt) {
    t += dt;
    for (let i = 0; i < list.length; i++) {
      if (taken[i]) got[i] = Math.min(1, got[i] + dt * 4);
      const k = got[i], sc = k >= 1 ? 0 : (1 - k) * (1 + k * 0.6);
      m4.compose(v.set(list[i].x, list[i].y + Math.sin(t * 2.4 + i) * 0.07 + k * 0.8, 0), q.setFromEuler(e.set(0, t * 2.2 + i * 0.7 + k * 12, 0)), s.setScalar(sc));
      im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {
    object: im, parts: list, update,
    collect(i) { taken[i] = 1; },
    reset() { taken.fill(0); got.fill(0); },
  };
}

// =====================================================================
// 背景：自然（空・太陽・雲・山・丘・森・花）をフェルトの切り抜きで重ねたジオラマ。色は ui/felt.js の FELT_NATURE。
//   空と太陽はカメラに付く。山・丘・森は奥行きの違う板で、ふつうの遠近で視差が出る（縦は少しカメラに追従）。
//   各層は「頂点カラー＋共有のフェルト繊維テクスチャ」の1メッシュと、縫い目の点線の1メッシュ（LineSegments）。
//   奥から順に描くだけ（深度なし）なので、層の中の並び＝描く順。ドローコールは全部で約 25。
// update(dt, camera)：カメラの位置を渡す（未指定でもよい）
// =====================================================================
export function createBackground(THREE, course) {
  const T = THREE; initModels(T);
  const NAT = FELT_NATURE, D = 16;                    // D = ゲームのカメラ距離
  const rawTheme = course.theme || 'forest';          // 'forest'（森）| 'sea'（海）| 'mountain'（高山）。裏ステージ：'forest_night' | 'sea_storm' | 'mountain_night'
  const [theme, mood0] = rawTheme.split('_');
  const mood = theme === 'desert' && mood0 === 'storm' ? 'sand' : theme === 'volcano' && mood0 === 'night' ? 'ember' : mood0;   // 砂漠の嵐は砂色の霞（海の嵐とは別）         // mood: 'night'（夜）| 'storm'（嵐）| undefined
  const MOOD = {
    night: { top: '#0b1634', bot: '#2c3e72', sky: '#1a2a58', sun: '#f2eed0', sunY: 0.1, cloud: '#46557f' },
    storm: { top: '#27323b', bot: '#566872', sky: '#3b4953', sun: '#8d9aa2', sunY: 0.1, cloud: '#5d6a73' },
    dark: { top: '#0e0807', bot: '#2a1a12', sky: '#1a100c', sun: '#ff6a2a', sunY: 0.12, cloud: '#3a2a24' },
    ember: { top: '#1c0a0e', bot: '#6a1e14', sky: '#2e1012', sun: '#ff5a1a', sunY: 0.1, cloud: '#4a2624' },
    sand: { top: '#6f3d22', bot: '#c07c44', sky: '#94582e', sun: '#ffb468', sunY: 0.06, cloud: '#b07040' },
  }[mood] || null;
  // 色の全体調整（夜は暗い青紫へ、嵐は灰色へ）＋遠いほど霧に溶ける（夜の森は霧）
  const tintOf = !MOOD ? null : (() => {
    const FOG = { night: ['#3a4d80', [0.42, 0.5, 0.78], 0.55], dark: ['#2a1a14', [0.5, 0.38, 0.34], 0.3], sand: ['#b8803f', [0.78, 0.6, 0.44], 0.75], ember: ['#4a1812', [0.62, 0.42, 0.4], 0.4] }[mood] || ['#6d7d86', [0.62, 0.66, 0.7], 0.4];
    const fogC = new T.Color(FOG[0]), mul = FOG[1];
    return (c, depth) => {
      if (mood === 'storm' || mood === 'sand') { const g = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.r += (g - c.r) * 0.6; c.g += (g - c.g) * 0.6; c.b += (g - c.b) * 0.6; }
      c.r *= mul[0]; c.g *= mul[1]; c.b *= mul[2];
      const fog = Math.min(1, Math.max(0, -depth / 100)) * FOG[2];
      return c.lerp(fogC, fog);
    };
  })();
  const TH = MOOD || {
    forest: { top: '#74aeb5', bot: '#b4dcd6', sky: NAT.sky, sun: NAT.sun, sunY: 0.38, cloud: NAT.cloud },
    sea: { top: '#e39a86', bot: '#ffd3a0', sky: '#f0b896', sun: '#ff9f4a', sunY: 0.04, cloud: '#fbe3d2' },
    mountain: { top: '#5f95d6', bot: '#b4d0ee', sky: '#86b0e0', sun: '#ffd9a0', sunY: 0.02, cloud: '#f4f1ef' },
    sky: { top: '#4f9cf0', bot: '#bfe0fb', sky: '#8cc2f4', sun: '#ffe08a', sunY: 0.05, cloud: '#ffffff' },
    workshop: { top: '#3a2a22', bot: '#6b4a30', sky: '#4e3626', sun: '#ffcf7a', sunY: 0.12, cloud: '#8a6a54' },
    desert: { top: '#e08a50', bot: '#ffd9a0', sky: '#f0b27a', sun: '#fff0a8', sunY: 0.03, cloud: '#ffe6c8' },
    volcano: { top: '#5a2a32', bot: '#f08a4a', sky: '#b4583c', sun: '#ffd080', sunY: 0.06, cloud: '#7a5654' },
    carnival: { top: '#6aa8ea', bot: '#ffe4f2', sky: '#a4cdf2', sun: '#fff2a8', sunY: 0.12, cloud: '#ffffff' },
  }[theme] || null;
  const root = new T.Group(); root.name = 'Background';
  const bb = courseBounds(course), refY = (bb.minY + bb.maxY) / 2;
  let seed = hashStr(course.id || 'c');
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const R = (a, b) => a + (b - a) * rnd();
  const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
  const WHITE = new T.Color('#f7eed9');
  const bgMat = K.bgMat || (K.bgMat = new T.MeshBasicMaterial({ map: K.bgTex, vertexColors: true, side: T.DoubleSide, depthTest: false, depthWrite: false, fog: false }));
  const lineMat = K.bgLine || (K.bgLine = new T.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, fog: false }));
  const layers = [];
  let order = -2000;

  function Layer(depth, o = {}) {
    const s = (D - depth) / D, view = 0.63 * (D - depth);
    const tile = 3.2 * s;
    const pos = [], col = [], uv = [], lp = [], lc = [];
    const c1 = new T.Color();
    const v = (x, y, c) => { pos.push(x, y, 0); col.push(c.r, c.g, c.b); uv.push(x / tile, y / tile); };
    const C = (c) => (c.isColor ? c : c1.set(c));
    const tintOn = !!tintOf && o.tint !== false;
    const K2 = (c) => { c = C(c).clone(); return tintOn ? tintOf(c, depth) : c; };
    const L = {
      depth, s, view, group: new T.Group(), gamma: o.gamma ?? 0, pin: !!o.pin,
      halfW: 0.315 * 2.3 * (D - depth) * 1.9,
      tri(ax, ay, bx, by, cx, cy, c) { c = K2(c); v(ax, ay, c); v(bx, by, c); v(cx, cy, c); },
      fan(pts, c) { c = K2(c); for (let i = 1; i < pts.length - 1; i++) { v(pts[0][0], pts[0][1], c); v(pts[i][0], pts[i][1], c); v(pts[i + 1][0], pts[i + 1][1], c); } },
      circle(cx, cy, r, c, n = 14) { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } L.fan([[cx, cy], ...p, p[0]], c); },
      raw(cx, cy, r, c, n = 8) { c = C(c).clone(); for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; v(cx, cy, c); v(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, c); v(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, c); } },
      rect(x, y, w, h, c) { L.fan([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c); },
      ridge(xs, ys, bottom, c) { c = K2(c); for (let i = 0; i < xs.length - 1; i++) { v(xs[i], bottom, c); v(xs[i + 1], bottom, c); v(xs[i + 1], ys[i + 1], c); v(xs[i], bottom, c); v(xs[i + 1], ys[i + 1], c); v(xs[i], ys[i], c); } },
      // 点線の縫い目（pts を順にたどる）
      dash(pts, closed, c, dash = 0.5, gap = 0.36) {
        c = K2(c); dash *= s; gap *= s;
        const n = pts.length, last = closed ? n : n - 1; let on = true, rem = dash;
        for (let i = 0; i < last; i++) {
          const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n]; const len = Math.hypot(x2 - x1, y2 - y1); if (!len) continue;
          const ux = (x2 - x1) / len, uy = (y2 - y1) / len; let t = 0;
          while (t < len) {
            const step = Math.min(rem, len - t);
            if (on) { lp.push(x1 + ux * t, y1 + uy * t, 0, x1 + ux * (t + step), y1 + uy * (t + step), 0); lc.push(c.r, c.g, c.b, c.r, c.g, c.b); }
            t += step; rem -= step; if (rem <= 1e-6) { on = !on; rem = on ? dash : gap; }
          }
        }
      },
      stitchColor(c) { return C(c).clone().lerp(WHITE, 0.5); },
    };
    L.group.position.z = depth;
    layers.push(L);
    L.build = () => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const m = new T.Mesh(g, bgMat); m.frustumCulled = false; m.renderOrder = order++; L.group.add(m);
      if (lp.length) {
        const lg = new T.BufferGeometry();
        lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new T.Float32BufferAttribute(lc, 3));
        const ls = new T.LineSegments(lg, lineMat); ls.frustumCulled = false; ls.renderOrder = order++; L.group.add(ls);
      }
      root.add(L.group);
    };
    return L;
  }
  // ある奥行きで、カメラが refY にいる時に画面の高さの frac（0=下端,1=上端）に見える世界の y
  const yAt = (L, frac) => refY + (frac - 0.5) * L.view;
  const xRange = (L) => [bb.minX - L.halfW - 4, bb.maxX + L.halfW + 4];

  // ---- 空（カメラに付く）----
  const sky = Layer(-120, { pin: true, tint: false });
  { const W = 0.315 * 2.6 * (D + 120) * 2, H = 0.315 * 2.2 * (D + 120) * 1.2 * 2;
    const top = new T.Color(TH.top), bot = new T.Color(TH.bot), c = new T.Color(TH.sky);
    top.lerp(c, theme === 'forest' ? 0.25 : 0.1); bot.lerp(c, theme === 'forest' ? 0.4 : 0.1);
    const q = (x, y, cc) => sky; // 形だけ
    sky.ridge([-W, W], [H, H], -H, c);
    // 帯状にグラデーション（フェルトを重ね貼りした雰囲気）
    for (let k = 0; k < 4; k++) { const y0 = -H + (k / 4) * 2 * H, y1 = y0 + (2 * H) / 4; const cc = bot.clone().lerp(top, k / 3); sky.fan([[-W, y0], [W, y0], [W, y1], [-W, y1]], cc); }
    // 太陽（フェルトの2重の円と縫い目）
    const sx = W * (theme === 'sea' ? 0.3 : 0.42), sy = H * TH.sunY, r = (theme === 'sky' && mood === 'night') ? 17 : 12;
    sky.circle(sx, sy, r * 1.35, new T.Color(TH.sun).lerp(new T.Color(TH.sky), 0.7), 28);
    sky.circle(sx, sy, r, TH.sun, 28);
    sky.circle(sx, sy, r * 0.62, mood === 'night' ? '#fffbe0' : mood === 'storm' ? '#a9b4ba' : theme === 'forest' ? '#f8dd7a' : '#ffe9b0', 24);
    const ring = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; ring.push([sx + Math.cos(a) * r * 0.88, sy + Math.sin(a) * r * 0.88]); }
    sky.dash(ring, true, mood ? '#c9c6a0' : '#a07814', 1.6, 1.2);
    if (mood === 'night' && theme === 'sky') {              // 流れ星
      for (let i = 0; i < 4; i++) { const x = R(-W * 0.6, W * 0.6), y = R(H * 0.0, H * 0.18); sky.dash([[x, y], [x - 9, y + 3.2]], false, '#fff6d0', 3.5, 0.01); sky.circle(x, y, 0.55, '#fffbe0', 6); }
    }
    if (mood === 'night') {                              // 星（小さな菱形のフェルト）
      for (let i = 0; i < 150; i++) {
        const x = R(-W * 0.8, W * 0.8), y = R(-H * 0.1, H * 0.2), r = R(0.3, 0.75) * (rnd() < 0.15 ? 1.6 : 1), c = rnd() < 0.3 ? '#ffe9a6' : '#e9efff';
        if (Math.hypot(x - sx, y - sy) < r * 14) continue;
        sky.fan([[x, y + r], [x + r * 0.6, y], [x, y - r], [x - r * 0.6, y]], c);
      }
    }
  }
  sky.build();

  // ---- 雲（ゆっくり流れる）----
  const clouds = Layer(-100, { gamma: 0.95, tint: false });
  { const [x0, x1] = xRange(clouds);
    for (let x = x0; x < x1; x += R(34, 62)) {
      const y = yAt(clouds, R(0.66, 0.92)), s = R(0.8, 1.3) * clouds.view / 70;
      const parts = [[0, 0, 4.2], [4.6, -0.6, 3.4], [-4.4, -0.8, 3.1], [8.2, -1.4, 2.4]];
      for (const [dx, dy, r] of parts) clouds.circle(x + dx * s, y + dy * s, r * s, TH.cloud);
      clouds.rect(x - 7.2 * s, y - 3.4 * s, 17 * s, 2.6 * s, TH.cloud);
      const outline = [[x - 7.2 * s, y - 3.3 * s], [x + 9.6 * s, y - 3.3 * s]];
      clouds.dash([[x - 6 * s, y - 2.2 * s], [x + 9 * s, y - 2.2 * s]], false, '#b0b8bc', 0.9, 0.7);
    }
  }
  clouds.build();


  // ================= 海（sea）：夕方寄りの空・水平線・波の層・灯台・帆船・カモメ・砂浜と岩場 =================
  let sandLayer = null;
  const anims = [];                                        // ゆっくり動く層 { L, amp, sp, ph }
  function waveRidge(depth, frac, amp, gamma, colorHex, o = {}) {
    const L = Layer(depth, { gamma }); const [x0, x1] = xRange(L);
    const base = yAt(L, frac), A = amp * L.view, p1 = R(0, 6), f1 = R(1.2, 1.8) / L.view * 6;
    const ridgeY = (x) => base + A * (0.7 * Math.sin(x * f1 + p1) + 0.3 * Math.sin(x * f1 * 2.3 + p1 * 2));
    const xs = [], ys = [], step = Math.max(0.5, 0.04 * L.view);
    for (let x = x0; x <= x1; x += step) { xs.push(x); ys.push(ridgeY(x)); }
    const col = new T.Color(colorHex);
    L.ridge(xs, ys, base - L.view * 4.2, col);
    // 縫い目の波線（2段）と白い泡の点線
    L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, L.stitchColor(col), 0.7, 0.45);
    L.dash(xs.map((xx, i) => [xx, ys[i] - 0.13 * L.view]), false, col.clone().lerp(new T.Color('#ffffff'), 0.25), 0.5, 0.9);
    if (o.foam) for (let x = x0; x < x1; x += R(2.5, 6) * L.s) {
      const y = ridgeY(x) + 0.01 * L.view, w = R(0.5, 1.1) * L.s * 1.6;
      L.tri(x - w, y - 0.18 * L.s, x + w, y - 0.18 * L.s, x, y + 0.22 * L.s, '#f5f0e2');
    }
    if (o.anim) anims.push({ L, amp: o.anim * (mood === 'storm' ? 2.4 : 1), sp: (o.sp || 0.25) * (mood === 'storm' ? 1.7 : 1), ph: R(0, 6) });
    L.build(); return { L, ridgeY };
  }
  function buildSea() {
    // 遠い海と水平線（空の下の帯）
    waveRidge(-90, 0.40, 0.004, 0.92, '#8fb4c6');
    // 灯台のある岩の島
    { const L = Layer(-84, { gamma: 0.88 }); const [x0, x1] = xRange(L), base = yAt(L, 0.40);
      for (let x = x0 + R(10, 30); x < x1; x += R(150, 230)) {
        const w = R(5, 7) * L.s * 0.5;
        L.fan([[x - w, base - 0.3], [x - w * 0.55, base + 1.8 * L.s * 0.5], [x + w * 0.4, base + 2.4 * L.s * 0.5], [x + w, base - 0.3]], '#7d7a76');
        const tx = x + w * 0.05, th = 7 * L.s * 0.5, tw = 0.9 * L.s * 0.5, ty = base + 2 * L.s * 0.5;
        for (let k = 0; k < 4; k++) {
          const y0 = ty + (k / 4) * th, y1 = ty + ((k + 1) / 4) * th, a = tw * (1 - k * 0.1), b2 = tw * (1 - (k + 1) * 0.1);
          L.fan([[tx - a, y0], [tx + a, y0], [tx + b2, y1], [tx - b2, y1]], k % 2 ? '#f4efe2' : '#c9573f');
        }
        L.rect(tx - tw * 0.85, ty + th, tw * 1.7, 0.5 * L.s * 0.5, '#4a4a52');
        L.circle(tx, ty + th + 1.0 * L.s * 0.5, 0.65 * L.s * 0.5, '#ffe27a', 14);
        L.tri(tx - tw * 0.9, ty + th + 1.5 * L.s * 0.5, tx + tw * 0.9, ty + th + 1.5 * L.s * 0.5, tx, ty + th + 2.5 * L.s * 0.5, '#4a4a52');
      }
      L.build(); }
    waveRidge(-76, 0.37, 0.012, 0.85, '#6f9fb8', { anim: 1.2, sp: 0.2 });
    // 帆船（波の向こう側を横切るフェルトの舟）
    { const L = Layer(-66, { gamma: 0.8 }); const [x0, x1] = xRange(L), base = yAt(L, 0.33);
      anims.push({ L, amp: 2.5, sp: 0.07, ph: R(0, 6) });
      for (let x = x0 + R(0, 40); x < x1; x += R(70, 120)) {
        const u = 1.5 * L.s * 0.7, big = rnd() < 0.5;
        L.fan([[x - 2.4 * u, base + 0.5 * u], [x + 2.6 * u, base + 0.5 * u], [x + 1.9 * u, base - 0.5 * u], [x - 1.8 * u, base - 0.5 * u]], '#7a4a32');
        L.rect(x - 2.4 * u, base + 0.35 * u, 5 * u, 0.18 * u, '#d9a24a');
        L.rect(x - 0.06 * u, base + 0.5 * u, 0.12 * u, 4.2 * u, '#5b4636');
        L.tri(x + 0.2 * u, base + 0.8 * u, x + 2.2 * u, base + 0.8 * u, x + 0.2 * u, base + 4.2 * u, big ? '#f6ecd6' : '#e07a5f');
        L.tri(x - 0.2 * u, base + 0.8 * u, x - 1.8 * u, base + 0.8 * u, x - 0.2 * u, base + 3.4 * u, '#f6ecd6');
        L.tri(x, base + 4.2 * u, x + 0.9 * u, base + 4.0 * u, x, base + 3.7 * u, '#c9573f');
        L.dash([[x + 0.3 * u, base + 1.2 * u], [x + 0.3 * u, base + 3.6 * u]], false, '#c9b996', 0.3, 0.3);
      }
      L.build(); }
    waveRidge(-56, 0.31, 0.016, 0.7, '#5b93b0', { foam: true, anim: 1.6, sp: 0.28 });
    waveRidge(-40, 0.25, 0.02, 0.58, '#4b84a4', { foam: true, anim: 2.0, sp: 0.33 });
    // 砂浜の岩場と貝
    waveRidge(-26, 0.19, 0.022, 0.5, '#3f759a', { foam: true, anim: 1.4, sp: 0.4 });
    { const sand = new T.Color('#efd6a0');
      const L = Layer(-14, { gamma: 0.32 }); const [x0, x1] = xRange(L), base = yAt(L, 0.08), A = 0.05 * L.view;
      const ridgeY = (x) => base + A * (0.6 * Math.sin(x * 0.17) + 0.4 * Math.sin(x * 0.47 + 1.3));
      const xs = [], ys = []; for (let x = x0; x <= x1; x += 0.9) { xs.push(x); ys.push(ridgeY(x)); }
      L.ridge(xs, ys, base - L.view * 4.2, sand);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, '#b98a52', 0.6, 0.45);
      for (let x = x0; x < x1; x += R(3, 7)) {                    // 岩
        const y = ridgeY(x) - 0.1, r = R(0.5, 1.2) * L.s, c = pick(['#8d8a86', '#77736f', '#a19b92']);
        L.fan([[x - r * 1.3, y], [x - r * 0.7, y + r * 1.0], [x + r * 0.5, y + r * 1.2], [x + r * 1.2, y]], c);
        L.dash([[x - r * 0.9, y + r * 0.6], [x + r * 0.7, y + r * 0.7]], false, L.stitchColor(new T.Color(c)), 0.35, 0.3);
      }
      for (let x = x0; x < x1; x += R(1.6, 3.4) * L.s) {         // 貝・ヒトデ
        const y = ridgeY(x) - R(0.2, 1.0) * L.s, r = R(0.1, 0.18) * L.s;
        if (rnd() < 0.5) { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; L.tri(x, y, x + Math.cos(a - 0.3) * r * 1.8, y + Math.sin(a - 0.3) * r * 1.8, x + Math.cos(a + 0.3) * r * 1.8, y + Math.sin(a + 0.3) * r * 1.8, '#e07a5f'); } }
        else { L.circle(x, y, r, '#f6ecd6', 8); L.dash([[x - r * 0.5, y], [x + r * 0.5, y]], false, '#b98a52', 0.12, 0.1); }
      }
      L.build(); }
    // カモメ（雲の層の高さ）
    { const L = Layer(-98, { gamma: 0.95 }); const [x0, x1] = xRange(L);
      anims.push({ L, amp: 9, sp: 0.06, ph: 0 });
      for (let x = x0; x < x1; x += R(40, 80)) {
        const y = yAt(L, R(0.55, 0.85)), n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const gx = x + k * R(3, 5) * L.s * 0.45, gy = y + R(-1.5, 1.5) * L.s * 0.45, w = R(1.1, 1.6) * L.s * 0.45, t2 = 0.18 * L.s * 0.45;
          L.fan([[gx - w * 0.5, gy + 0.12 * w], [gx, gy - 0.12 * w], [gx + w * 0.5, gy + 0.12 * w], [gx, gy - 0.12 * w - t2]], '#fbf6ea');
          L.dash([[gx - w, gy + 0.3 * w], [gx - w * 0.5, gy + 0.12 * w], [gx, gy - 0.12 * w], [gx + w * 0.5, gy + 0.12 * w], [gx + w, gy + 0.3 * w]], false, '#fbf6ea', 50, 0.01);
        }
      }
      L.build(); }
  }

  // ================= 高山（mountain）：雪の連峰・雲海・氷河・針葉樹・岩肌・ロープウェイの鉄塔。寒色＋朝焼け =================
  function peaksLayer(depth, frac, hFrac, colorHex, gamma, snow, o = {}) {
    const L = Layer(depth, { gamma }); const [x0, x1] = xRange(L);
    const base = yAt(L, frac), H = hFrac * L.view, xs = [], ys = [], peaks = [];
    let x = x0, up = true;
    while (x < x1) {
      const y = up ? base + H * R(0.65, 1.2) : base + H * R(0.1, 0.3);
      xs.push(x); ys.push(y); if (up) peaks.push(xs.length - 1);
      x += R(0.12, 0.26) * L.view * (up ? 1 : 0.9); up = !up;
    }
    const col = new T.Color(colorHex), shade = col.clone().lerp(new T.Color('#2f3f66'), 0.25);
    L.ridge(xs, ys, base - L.view * 4.2, col);
    for (const i of peaks) {                                    // 影の面（右半分を少し濃く）と雪のフェルト
      if (i < 1 || i >= xs.length - 1) continue;
      const px = xs[i], py = ys[i], rx = xs[i + 1], ry = ys[i + 1], lx = xs[i - 1], ly = ys[i - 1];
      L.fan([[px, py], [rx, ry], [px + (rx - px) * 0.4, base - L.view * 0.4], [px, base - L.view * 0.4]], shade);
      const f = snow, a = [px + (lx - px) * f, py + (ly - py) * f], b = [px + (rx - px) * f, py + (ry - py) * f];
      L.fan([[px, py], [a[0], a[1]], [(a[0] + px) / 2 + (px - a[0]) * 0.1, a[1] - (py - a[1]) * 0.18], [px, a[1] - (py - a[1]) * 0.05], [(b[0] + px) / 2, b[1] - (py - b[1]) * 0.2], [b[0], b[1]]], o.snowColor || '#f6f6f2');
    }
    L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, L.stitchColor(col), 0.9, 0.7);
    L.build(); return L;
  }
  function buildMountain() {
    peaksLayer(-100, 0.46, 0.30, '#7f9ccb', 0.92, 0.26);
    peaksLayer(-88, 0.38, 0.22, '#5f7fb4', 0.86, 0.24);
    // 雲海（山すその白いふわふわ）
    { const L = Layer(-74, { gamma: 0.8 }); const [x0, x1] = xRange(L), base = yAt(L, 0.30);
      anims.push({ L, amp: 3, sp: 0.05, ph: 0 });
      L.rect(x0, base - L.view * 0.3, x1 - x0, L.view * 0.3, '#e9edf2');
      for (let x = x0; x < x1; x += R(2.5, 5) * L.s * 0.8) { const r = R(1.6, 3.2) * L.s * 0.8; L.circle(x, base + r * 0.2, r, '#f4f2f0', 14); }
      L.dash([[x0, base - 0.4], [x1, base - 0.4]], false, '#cfd5e0', 1.2, 1.6);
      L.build(); }
    // 氷河（青白い帯）
    { const L = Layer(-60, { gamma: 0.7 }); const [x0, x1] = xRange(L), base = yAt(L, 0.28), A = 0.04 * L.view;
      const ridgeY = (x) => base + A * (0.6 * Math.sin(x * 0.045) + 0.4 * Math.sin(x * 0.12 + 2));
      const xs = [], ys = []; for (let x = x0; x <= x1; x += 2) { xs.push(x); ys.push(ridgeY(x)); }
      const ice = new T.Color('#cfe8f0'); L.ridge(xs, ys, base - L.view * 4.2, ice);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, '#f9fdff', 0.8, 0.6);
      for (let x = x0; x < x1; x += R(6, 12) * L.s * 2) {        // クレバス（青い裂け目）
        const y = ridgeY(x) - R(0.5, 2) * L.s * 2; L.fan([[x, y], [x + 0.5 * L.s * 2, y - 1.8 * L.s * 2], [x + 0.9 * L.s * 2, y]], '#8fbfd2');
      }
      L.build(); }
    // ロープウェイの鉄塔とゴンドラ
    { const L = Layer(-48, { gamma: 0.62 }); const [x0, x1] = xRange(L), base = yAt(L, 0.26);
      const step = 38 * L.s * 1.8, towers = []; const tc = '#5a6270', cableY = (x, i) => 0;
      for (let x = x0 + R(0, 20); x < x1; x += step) towers.push(x);
      const hT = 9 * L.s * 1.8, wT = 1.2 * L.s * 1.8;
      for (const x of towers) {
        L.fan([[x - wT, base - 4], [x - wT * 0.35, base + hT], [x + wT * 0.35, base + hT], [x + wT, base - 4]], tc);
        L.rect(x - wT * 1.5, base + hT - 0.3 * L.s * 1.8, wT * 3, 0.45 * L.s * 1.8, '#3f4652');
        L.dash([[x - wT * 0.6, base + 0.5], [x + wT * 0.4, base + hT * 0.9]], false, '#aab2c0', 0.4, 0.3);
      }
      const pts = towers.map((x) => [x, base + hT]); L.dash(pts, false, '#2e343e', 3, 0.01);
      for (let i = 0; i < towers.length - 1; i += 2) {                   // ゴンドラ
        const gx = (towers[i] + towers[i + 1]) / 2, gy = base + hT - 0.6 * L.s * 1.8, cw = 1.1 * L.s * 1.8;
        L.dash([[gx, gy + 0.2], [gx, gy - 0.6 * L.s * 1.8]], false, '#2e343e', 3, 0.01);
        L.rect(gx - cw, gy - 2.0 * L.s * 1.8, cw * 2, 1.4 * L.s * 1.8, '#c9573f');
        L.rect(gx - cw * 0.75, gy - 1.7 * L.s * 1.8, cw * 1.5, 0.6 * L.s * 1.8, '#bfe0ee');
      }
      L.build(); }
    // 針葉樹の斜面と岩肌
    { const L = Layer(-32, { gamma: 0.5 }); const [x0, x1] = xRange(L), base = yAt(L, 0.20), A = 0.07 * L.view;
      const ridgeY = (x) => base + A * (0.6 * Math.sin(x * 0.06) + 0.4 * Math.sin(x * 0.19 + 1));
      const xs = [], ys = []; for (let x = x0; x <= x1; x += 1.2) { xs.push(x); ys.push(ridgeY(x)); }
      const rock = new T.Color('#7e7a78'); L.ridge(xs, ys, base - L.view * 4.2, rock);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, L.stitchColor(rock), 0.7, 0.5);
      for (let x = x0; x < x1; x += R(2.2, 4.4) * L.s * 1.5) {                      // 針葉樹（雪をのせたもみの木）
        const y = ridgeY(x) - 0.1, h = R(2, 3.2) * L.s * 1.6, w = h * 0.32, leaf = pick(['#3b5d57', '#46705f', '#2f5252']);
        for (let t3 = 0; t3 < 3; t3++) {
          const yb = y + h * (0.14 + t3 * 0.26), tw = w * (1 - t3 * 0.22), th = h * 0.4;
          L.tri(x - tw, yb, x + tw, yb, x, yb + th, leaf);
          L.tri(x - tw * 0.55, yb + th * 0.55, x + tw * 0.55, yb + th * 0.55, x, yb + th, '#f2f4f2');
        }
      }
      for (let x = x0; x < x1; x += R(8, 16) * L.s) {                              // 雪のかたまり
        const y = ridgeY(x) - 0.3, r = R(1, 2.2) * L.s; L.fan([[x - r, y], [x - r * 0.4, y + r * 0.7], [x + r * 0.5, y + r * 0.8], [x + r, y]], '#eef1f2');
      }
      L.build(); }
    // 手前の岩と雪
    { const L = Layer(-14, { gamma: 0.3 }); const [x0, x1] = xRange(L), base = yAt(L, 0.07), A = 0.05 * L.view;
      const ridgeY = (x) => base + A * (0.6 * Math.sin(x * 0.2) + 0.4 * Math.sin(x * 0.55 + 2));
      const xs = [], ys = []; for (let x = x0; x <= x1; x += 0.9) { xs.push(x); ys.push(ridgeY(x)); }
      const rock = new T.Color('#8c8782'); L.ridge(xs, ys, base - L.view * 4.2, rock);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, '#c9c4bc', 0.6, 0.45);
      for (let x = x0; x < x1; x += R(2, 5)) {
        const y = ridgeY(x) - 0.1, r = R(0.4, 1.0) * L.s * 1.2;
        L.fan([[x - r * 1.2, y], [x - r * 0.5, y + r * 1.0], [x + r * 0.5, y + r * 0.9], [x + r * 1.1, y]], pick(['#a29c94', '#706c68', '#b3aca3']));
        L.fan([[x - r * 0.7, y + r * 0.6], [x - r * 0.2, y + r * 1.0], [x + r * 0.5, y + r * 0.9], [x + r * 0.6, y + r * 0.55]], '#f1f3f3');
      }
      L.build(); }
  }

  // 楕円（フェルトの切り抜き）
  const ell = (L, cx, cy, rx, ry, c, n = 20) => { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } L.fan([[cx, cy], ...p, p[0]], c); };

  // ================= 空（sky）：夕焼けから青空の雲海・浮島・気球・飛行船・風車・虹・鳥。sky_night は星空と光る島 =================
  function buildSky() {
    const night = mood === 'night';
    if (!night) {                                                   // 虹（遠く、100 ごとに1本）
      const L = Layer(-104, { gamma: 0.95 }); const [x0, x1] = xRange(L), cyy = yAt(L, 0.16), r0 = 0.30 * L.view, bw = 0.022 * L.view;
      const cols = ['#f1a5a0', '#f6c48e', '#f6e28f', '#a9d79c', '#9cc6ea', '#b7a6dc'];
      for (let cx = x0 + R(10, 40); cx < x1; cx += R(1.8, 2.8) * L.view) {
        cols.forEach((c, k) => { const ra = r0 + k * bw, rb = ra + bw; for (let i = 0; i < 20; i++) { const a = Math.PI * (0.08 + 0.84 * i / 20), b2 = Math.PI * (0.08 + 0.84 * (i + 1) / 20); L.fan([[cx + Math.cos(a) * ra, cyy + Math.sin(a) * ra], [cx + Math.cos(a) * rb, cyy + Math.sin(a) * rb], [cx + Math.cos(b2) * rb, cyy + Math.sin(b2) * rb], [cx + Math.cos(b2) * ra, cyy + Math.sin(b2) * ra]], c); } });
      }
      L.build();
    }
    // 遠い雲海
    { const L = Layer(-92, { gamma: 0.9 }); const [x0, x1] = xRange(L), base = yAt(L, 0.14);
      L.rect(x0, base - L.view * 0.6, x1 - x0, L.view * 0.6, night ? '#c9b8e0' : '#ffe6d8');
      for (let x = x0; x < x1; x += R(0.05, 0.1) * L.view) { const r = R(0.04, 0.08) * L.view; L.circle(x, base + r * 0.15, r, night ? '#d9cbe8' : '#fff1e8', 14); }
      L.dash([[x0, base - 0.35 * L.s], [x1, base - 0.35 * L.s]], false, night ? '#a898c4' : '#e8c4b4', 1.2, 1.4);
      L.build(); }
    // 浮島（風車・木・滝つき）
    const glows = [];
    { const L = Layer(-80, { gamma: 0.85 }); const [x0, x1] = xRange(L), u = L.view / 40;
      anims.push({ L, amp: 1.5, sp: 0.04, ph: 0 });
      for (let x = x0 + R(0, 10); x < x1; x += R(0.6, 1.1) * L.view) {
        const y = yAt(L, R(0.3, 0.72)), w = R(3.2, 5.2) * u, h = R(2.4, 4) * u;
        L.fan([[x - w, y], [x + w, y], [x + w * 0.55, y - h * 0.5], [x + w * 0.1, y - h], [x - w * 0.2, y - h * 0.8], [x - w * 0.6, y - h * 0.45]], '#a98b69');
        L.dash([[x - w * 0.5, y - h * 0.2], [x + w * 0.4, y - h * 0.3]], false, L.stitchColor(new T.Color('#a98b69')), 0.6, 0.5);
        ell(L, x, y + 0.1, w * 1.02, 0.55 * u, '#86bd62', 18);
        if (rnd() < 0.5) {                                          // 木
          const tx = x + R(-0.5, 0.5) * w, th = R(2, 3) * u; L.rect(tx - 0.12 * u, y, 0.24 * u, th * 0.4, '#7a5a3a'); L.circle(tx, y + th * 0.65, th * 0.38, '#5f9a55', 12);
        }
        if (rnd() < 0.45) {                                         // 風車
          const mx = x - w * 0.35, mh = 4.4 * u, mw = 0.9 * u;
          L.fan([[mx - mw, y], [mx + mw, y], [mx + mw * 0.6, y + mh], [mx - mw * 0.6, y + mh]], '#efe2c8');
          L.tri(mx - mw * 0.85, y + mh, mx + mw * 0.85, y + mh, mx, y + mh + 1.2 * u, '#c9573f');
          const hy = y + mh * 0.9, a0 = R(0.2, 1.2);
          for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), bl = 3.4 * u; L.fan([[mx, hy], [mx + ca * bl - sa * 0.2 * u, hy + sa * bl + ca * 0.2 * u], [mx + ca * bl + sa * 0.5 * u, hy + sa * bl - ca * 0.5 * u], [mx + sa * 0.5 * u, hy - ca * 0.5 * u]], '#fff6e4'); }
          L.circle(mx, hy, 0.35 * u, '#8a6a3a', 8);
          glows.push([mx, y + 1.2 * u, 0.28 * u]);
        }
        if (rnd() < 0.3) L.rect(x + w * 0.5, y - h * 0.5, 0.35 * u, h * 0.5, night ? '#9fb8e8' : '#bfe3f2');   // 滝
        if (night) glows.push([x + R(-0.4, 0.4) * w, y + 0.4 * u, 0.22 * u]);
      }
      L.build(); }
    if (night && glows.length) {                                    // ほのかに光る窓（暗くしない層）
      const L = Layer(-79.9, { gamma: 0.85, tint: false }); anims.push({ L, amp: 1.5, sp: 0.04, ph: 0 });
      for (const [gx, gy, gr] of glows) { L.circle(gx, gy, gr * 3.2, '#8a7ab8', 10); L.circle(gx, gy, gr * 1.8, '#c9b476', 10); L.circle(gx, gy, gr, '#fff0a8', 8); }
      L.build();
    }
    // 鳥
    { const L = Layer(-70, { gamma: 0.78 }); const [x0, x1] = xRange(L), u = L.view / 40;
      for (let x = x0; x < x1; x += R(0.5, 1.2) * L.view) { const y = yAt(L, R(0.35, 0.85)), k = R(3, 6) | 0;
        for (let i = 0; i < k; i++) { const bx = x + i * 1.6 * u + R(-0.4, 0.4) * u, by = y + R(-1, 1) * u, a = 0.9 * u; L.dash([[bx - a, by + 0.45 * a], [bx, by], [bx + a, by + 0.45 * a]], false, night ? '#2a2f50' : '#3b4660', 0.5, 0.01); } }
      L.build(); }
    // 気球
    { const L = Layer(-62, { gamma: 0.7 }); const [x0, x1] = xRange(L), u = L.view / 40; anims.push({ L, amp: 2.5, sp: 0.07, ph: 1 });
      const pal = [['#e2502f', '#ffe9c2'], ['#2f9a96', '#f2c443'], ['#7a5ab0', '#ffd7e0'], ['#f2c443', '#c9573f']];
      for (let x = x0 + R(0, 15); x < x1; x += R(1.0, 2.0) * L.view) {
        const y = yAt(L, R(0.35, 0.8)), r = R(1.9, 2.6) * u, [c1, c2] = pick(pal);
        L.circle(x, y, r, c1, 18); ell(L, x, y, r * 0.5, r, c2, 18);
        L.fan([[x - r * 0.9, y - r * 0.35], [x + r * 0.9, y - r * 0.35], [x + r * 0.32, y - r * 1.5], [x - r * 0.32, y - r * 1.5]], c1);
        L.rect(x - r * 0.3, y - r * 1.95, r * 0.6, r * 0.4, '#8a6a3a');
        L.dash([[x - r * 0.28, y - r * 1.5], [x - r * 0.25, y - r * 1.55]], false, '#6a4a2a', 0.3, 0.01);
        L.dash(Array.from({ length: 12 }, (_, i) => { const a = Math.PI * (0.1 + 0.8 * i / 11); return [x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82]; }), false, L.stitchColor(new T.Color(c1)), 0.4, 0.3);
      }
      L.build(); }
    // 飛行船
    { const L = Layer(-54, { gamma: 0.62 }); const [x0, x1] = xRange(L), u = L.view / 40; anims.push({ L, amp: 7, sp: 0.03, ph: 0 });
      for (let x = x0 + R(10, 40); x < x1; x += R(2.2, 3.4) * L.view) {
        const y = yAt(L, R(0.5, 0.85)), rx = 5.2 * u, ry = 1.9 * u;
        ell(L, x, y, rx, ry, '#f4ead4', 26);
        L.dash(Array.from({ length: 18 }, (_, i) => { const a = Math.PI * (0.12 + 0.76 * i / 17); return [x + Math.cos(a) * rx * 0.94, y + Math.sin(a) * ry * 0.9]; }), false, '#c9b890', 0.5, 0.4);
        L.dash([[x - rx * 0.9, y], [x + rx * 0.9, y]], false, '#c9573f', 3, 0.01);
        L.tri(x - rx * 0.95, y, x - rx * 1.35, y + ry * 0.95, x - rx * 0.85, y + ry * 0.35, '#c9573f');
        L.tri(x - rx * 0.95, y, x - rx * 1.35, y - ry * 0.95, x - rx * 0.85, y - ry * 0.35, '#c9573f');
        L.rect(x - rx * 0.25, y - ry * 1.55, rx * 0.5, ry * 0.55, '#8a6a3a'); L.rect(x - rx * 0.18, y - ry * 1.45, rx * 0.36, ry * 0.25, '#bfe0ee');
        L.dash([[x - rx * 0.1, y - ry * 0.95], [x - rx * 0.1, y - ry * 1.0]], false, '#6a4a2a', 0.3, 0.01);
      }
      L.build(); }
    // 手前の雲の帯
    { const L = Layer(-40, { gamma: 0.45 }); const [x0, x1] = xRange(L), base = yAt(L, 0.09);
      L.rect(x0, base - L.view * 0.6, x1 - x0, L.view * 0.6, night ? '#cfc0e4' : '#ffffff');
      for (let x = x0; x < x1; x += R(0.05, 0.1) * L.view) { const r = R(0.04, 0.075) * L.view; L.circle(x, base + r * 0.2, r, night ? '#e2d6f0' : '#ffffff', 14); L.dash(Array.from({ length: 8 }, (_, i) => { const a = Math.PI * (0.15 + 0.7 * i / 7); return [x + Math.cos(a) * r * 0.8, base + r * 0.2 + Math.sin(a) * r * 0.8]; }), false, night ? '#b4a4d0' : '#d8dfe8', 0.5, 0.4); }
      L.build(); }
    { const L = Layer(-20, { gamma: 0.3 }); const [x0, x1] = xRange(L), base = yAt(L, 0.0);
      L.rect(x0, base - L.view * 0.6, x1 - x0, L.view * 0.6, night ? '#bcaed8' : '#f3f6fb');
      for (let x = x0; x < x1; x += R(0.05, 0.09) * L.view) { const r = R(0.035, 0.06) * L.view; L.circle(x, base + r * 0.1, r, night ? '#cdbfe4' : '#fbfdff', 12); }
      L.build(); }
  }

  // ================= 工房（workshop）：真鍮の大歯車の壁・銅のパイプ・時計の文字盤・吊りランプ・柱時計・作業台。workshop_dark は停電 =================
  function buildWorkshop() {
    const dark = mood === 'dark';
    const gear = (L, cx, cy, r, teeth, col, hole) => {
      const c = new T.Color(col), dk = c.clone().multiplyScalar(0.72), d = Math.PI / teeth;
      L.circle(cx, cy, r * 0.88, c, 24);
      for (let i = 0; i < teeth; i++) { const a = i * 2 * d; const p = (aa, rr) => [cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr]; L.fan([p(a - d * 0.55, r * 0.84), p(a - d * 0.32, r * 1.04), p(a + d * 0.32, r * 1.04), p(a + d * 0.55, r * 0.84)], c); }
      if (hole) { L.circle(cx, cy, r * 0.62, hole, 22); for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5 + 0.3; L.fan([[cx + Math.cos(a - 0.12) * r * 0.1, cy + Math.sin(a - 0.12) * r * 0.1], [cx + Math.cos(a - 0.1) * r * 0.66, cy + Math.sin(a - 0.1) * r * 0.66], [cx + Math.cos(a + 0.1) * r * 0.66, cy + Math.sin(a + 0.1) * r * 0.66], [cx + Math.cos(a + 0.12) * r * 0.1, cy + Math.sin(a + 0.12) * r * 0.1]], c); } }
      L.circle(cx, cy, r * 0.2, dk, 14); L.circle(cx, cy, r * 0.09, c, 10);
      L.dash(Array.from({ length: 28 }, (_, i) => { const a = i * 2 * Math.PI / 28; return [cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74]; }), true, L.stitchColor(c), 0.5, 0.45);
    };
    // 壁（板張り）
    { const L = Layer(-100, { gamma: 0.97 }); const [x0, x1] = xRange(L);
      L.rect(x0, yAt(L, -0.8), x1 - x0, L.view * 2.6, '#5e4230');
      for (let x = x0; x < x1; x += 0.07 * L.view) L.dash([[x, yAt(L, -0.6)], [x, yAt(L, 1.3)]], false, '#4a3324', 3, 0.01);
      for (let k = 0; k < 4; k++) { const yy = yAt(L, 0.15 + k * 0.28); L.dash([[x0, yy], [x1, yy]], false, '#775540', 1.4, 1.2); }
      L.build(); }
    // 奥の大歯車
    { const L = Layer(-92, { gamma: 0.9 }); const [x0, x1] = xRange(L);
      for (let x = x0 + R(0, 15); x < x1; x += R(0.8, 1.4) * L.view) gear(L, x, yAt(L, R(0.25, 0.8)), R(0.16, 0.3) * L.view, 14 + ((rnd() * 8) | 0), pick(['#8a6a2e', '#9a7a38', '#7c5e2a']), '#5e4230');
      L.build(); }
    // 時計の文字盤
    { const L = Layer(-84, { gamma: 0.87 }); const [x0, x1] = xRange(L);
      for (let x = x0 + R(10, 30); x < x1; x += R(1.2, 2.2) * L.view) {
        const y = yAt(L, R(0.45, 0.8)), r = R(0.1, 0.15) * L.view;
        L.circle(x, y, r * 1.12, '#8a6a2e', 24); L.circle(x, y, r, '#e9dcb8', 24);
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; L.dash([[x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78], [x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92]], false, '#4a3324', 3, 0.01); }
        const a1 = R(0, 6.28), a2 = R(0, 6.28); L.dash([[x, y], [x + Math.cos(a1) * r * 0.6, y + Math.sin(a1) * r * 0.6]], false, '#3a2a22', 3, 0.01); L.dash([[x, y], [x + Math.cos(a2) * r * 0.85, y + Math.sin(a2) * r * 0.85]], false, '#3a2a22', 3, 0.01);
        L.circle(x, y, r * 0.07, '#3a2a22', 8);
      }
      L.build(); }
    // 銅のパイプ
    { const L = Layer(-74, { gamma: 0.8 }); const [x0, x1] = xRange(L), t = 0.028 * L.view, cu = '#b0643a', cuL = '#d98a5a';
      for (const f of [0.82, 0.3]) { const y = yAt(L, f + R(-0.04, 0.04)); L.rect(x0, y - t, x1 - x0, t * 2, cu); L.rect(x0, y + t * 0.2, x1 - x0, t * 0.5, cuL);
        for (let x = x0 + R(0, 8); x < x1; x += R(0.12, 0.2) * L.view) { L.rect(x - t * 0.35, y - t * 1.25, t * 0.7, t * 2.5, '#8a4a2a'); L.circle(x, y, t * 0.25, '#e8c877', 6); } }
      for (let x = x0 + R(5, 25); x < x1; x += R(0.5, 1.0) * L.view) { const ya = yAt(L, 0.82), yb = yAt(L, 0.3); L.rect(x - t, yb, t * 2, ya - yb, cu); L.rect(x - t * 0.2, yb, t * 0.5, ya - yb, cuL); L.circle(x, ya, t * 1.3, cu, 12); L.circle(x, yb, t * 1.3, cu, 12); }
      L.build(); }
    // 手前の大歯車（作業台の上に立てかけ）
    { const L = Layer(-62, { gamma: 0.7 }); const [x0, x1] = xRange(L);
      for (let x = x0 + R(5, 25); x < x1; x += R(0.9, 1.6) * L.view) gear(L, x, yAt(L, R(0.0, 0.2)), R(0.1, 0.17) * L.view, 12, pick(['#b5883f', '#a47c3c']), '#4a3324');
      L.build(); }
    // 柱時計（振り子つき）
    { const L = Layer(-50, { gamma: 0.62 }); const [x0, x1] = xRange(L), u = L.view / 40;
      for (let x = x0 + R(10, 40); x < x1; x += R(1.5, 2.6) * L.view) {
        const y = yAt(L, 0.12), w = 1.7 * u, h = 8.5 * u;
        L.rect(x - w, y, w * 2, h, '#4a3022'); L.tri(x - w * 1.15, y + h, x + w * 1.15, y + h, x, y + h + 1.6 * u, '#3a2418');
        L.circle(x, y + h * 0.82, w * 0.72, '#e9dcb8', 18); L.dash([[x, y + h * 0.82], [x + w * 0.3, y + h * 0.98]], false, '#3a2a22', 3, 0.01); L.dash([[x, y + h * 0.82], [x - w * 0.4, y + h * 0.7]], false, '#3a2a22', 3, 0.01);
        L.rect(x - w * 0.62, y + h * 0.08, w * 1.24, h * 0.55, '#2c1c14');
        L.dash([[x, y + h * 0.6], [x + w * 0.12, y + h * 0.22]], false, '#c9a04a', 3, 0.01); L.circle(x + w * 0.12, y + h * 0.2, w * 0.3, '#c9a04a', 10);
      }
      L.build(); }
    // 吊りランプ（workshop）／非常灯（workshop_dark）
    if (!dark) {
      const L = Layer(-40, { gamma: 0.52 }); const [x0, x1] = xRange(L), u = L.view / 40;
      for (let x = x0 + R(0, 20); x < x1; x += R(0.6, 1.1) * L.view) {
        const y = yAt(L, R(0.72, 0.9)), r = 1.15 * u, top = yAt(L, 1.2);
        L.dash([[x, top], [x, y + r]], false, '#2c1c14', 3, 0.01);
        L.circle(x, y - r * 0.6, r * 3.6, '#6f4a2c', 20); L.circle(x, y - r * 0.6, r * 2.3, '#8d5f34', 20);
        L.fan([[x - r * 1.2, y], [x - r * 0.5, y + r * 1.1], [x + r * 0.5, y + r * 1.1], [x + r * 1.2, y]], '#2f2a26'); L.circle(x, y - r * 0.2, r * 0.45, '#ffe19a', 10);
      }
      L.build();
    } else {
      const L = Layer(-40, { gamma: 0.52, tint: false }); const [x0, x1] = xRange(L), u = L.view / 40;
      for (let x = x0 + R(0, 20); x < x1; x += R(0.7, 1.3) * L.view) {
        const y = yAt(L, R(0.6, 0.9)), r = 0.7 * u;
        L.circle(x, y, r * 3.6, '#3a1612', 16); L.circle(x, y, r * 2.2, '#5a1c14', 16); L.circle(x, y, r, '#ff3a22', 10); L.circle(x, y, r * 0.5, '#ffb08a', 8);
        L.rect(x - r * 1.1, y - r * 1.6, r * 2.2, r * 0.6, '#2a2220');
      }
      L.build();
      const S2 = Layer(-30, { gamma: 0.4, tint: false });                       // 火花
      for (let i = 0; i < 60; i++) { const x = R(...xRange(S2)), y = yAt(S2, R(0.0, 0.9)), r = R(0.12, 0.3) * S2.s; S2.fan([[x, y + r], [x + r * 0.6, y], [x, y - r], [x - r * 0.6, y]], pick(['#ff8a2a', '#ffc24a', '#ff5a22'])); }
      S2.build();
    }
    // 作業台と床
    { const L = Layer(-24, { gamma: 0.4 }); const [x0, x1] = xRange(L), base = yAt(L, 0.07);
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, '#3d2a1e');
      L.dash([[x0, base], [x1, base]], false, '#6a4a34', 1.5, 0.8);
      for (let x = x0 + R(0, 10); x < x1; x += R(0.12, 0.2) * L.view) L.dash([[x, base], [x - 1.2 * L.s, base - L.view * 0.5]], false, '#2c1c14', 3, 0.01);
      for (let x = x0 + R(2, 14); x < x1; x += R(0.25, 0.5) * L.view) { const w = R(0.7, 1.4) * L.s * 1.6, h = R(1.0, 1.8) * L.s * 1.6, k = rnd();
        if (k < 0.45) { L.rect(x - w, base, w * 2, h, '#7a5a3a'); L.dash([[x - w, base + h * 0.5], [x + w, base + h * 0.5]], false, '#4a3224', 3, 0.01); L.dash([[x - w, base + h * 0.2], [x + w, base + h * 0.2]], false, '#4a3224', 3, 0.01); }   // 樽
        else if (k < 0.75) { L.rect(x - w, base, w * 2, w * 1.6, '#8a6a42'); L.dash([[x - w, base], [x + w, base + w * 1.6]], false, '#5a4028', 3, 0.01); }                                                   // 木箱
        else gear(L, x, base + w * 0.7, w * 0.9, 10, '#a47c3c', '#3d2a1e'); }
      L.build(); }
  }

  // ================= 砂漠（desert）：夕日・遠い遺跡・岩山・砂丘・オアシスとヤシ・サボテン。desert_storm は砂嵐で霞む =================
  function buildDesert() {
    const storm = mood === 'sand';
    const dune = (depth, frac, amp, gamma, colorHex, o = {}) => {
      const L = Layer(depth, { gamma }); const [x0, x1] = xRange(L);
      const base = yAt(L, frac), A = amp * L.view, p1 = R(0, 6), f1 = R(0.5, 0.9) / L.view * 6, f2 = f1 * R(2.0, 2.8);
      const ridgeY = (x) => base + A * (0.7 * Math.sin(x * f1 + p1) + 0.3 * Math.sin(x * f2 + p1 * 2));
      const xs = [], ys = [], step = Math.max(0.7, 0.05 * L.view);
      for (let x = x0; x <= x1; x += step) { xs.push(x); ys.push(ridgeY(x)); }
      const col = new T.Color(colorHex);
      L.ridge(xs, ys, base - L.view * 4.2, col);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, L.stitchColor(col), 0.7, 0.5);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.11 * L.view]), false, col.clone().lerp(new T.Color('#ffffff'), 0.18), 0.5, 1.0);
      if (o.cacti) for (let x = x0 + R(0, 6); x < x1; x += R(0.4, 0.9) * L.view) {
        const y = ridgeY(x) - 0.1, h = R(1.6, 2.8) * L.s * 0.8, w = h * 0.12, gc = pick(['#5f8f4a', '#6aa04f', '#4f7f45']);
        L.rect(x - w, y, w * 2, h, gc); L.circle(x, y + h, w, gc, 8);
        for (const sd of [-1, 1]) { if (rnd() < 0.7) { const ah = h * R(0.3, 0.5), ay = y + h * R(0.3, 0.55); L.rect(x + sd * w * 2.6 - w * 0.8, ay, w * 1.6, ah, gc); L.rect(x + sd * w * (0.8) - (sd > 0 ? 0 : w * 1.8) , ay, w * 2.6, w * 1.6, gc); L.circle(x + sd * w * 2.6, ay + ah, w * 0.8, gc, 6); } }
        if (rnd() < 0.5) L.circle(x, y + h + w * 0.9, w * 0.55, '#e57a9a', 6);
      }
      L.build(); return { L, ridgeY, x0, x1 };
    };
    // 遠い遺跡（ピラミッドと柱）
    { const L = Layer(-100, { gamma: 0.96 }); const [x0, x1] = xRange(L), base = yAt(L, 0.4), u = L.view / 40, rc = '#d99a68', rd = '#c07e52';
      for (let x = x0 + R(0, 20); x < x1; x += R(0.9, 1.7) * L.view) {
        const k = rnd();
        if (k < 0.4) { const w = R(5, 8) * u, h = w * 0.8; L.tri(x - w, base, x + w, base, x, base + h, rc); L.tri(x, base, x + w, base, x, base + h, rd); L.dash([[x - w * 0.5, base + h * 0.5], [x + w * 0.5, base + h * 0.5]], false, L.stitchColor(new T.Color(rc)), 0.6, 0.5); }
        else if (k < 0.75) { for (let i = 0; i < 4; i++) { const cx = x + i * 2.2 * u, ch = R(5, 8) * u * (i === 3 ? 0.6 : 1); L.rect(cx - 0.45 * u, base, 0.9 * u, ch, rc); L.rect(cx - 0.65 * u, base + ch, 1.3 * u, 0.4 * u, rd); } L.rect(x - 0.8 * u, base + 8.4 * u, 9 * u, 0.7 * u, rc); }
        else { const w = 3 * u; L.fan([[x - w, base], [x - w, base + 6 * u], [x - w * 0.5, base + 8 * u], [x + w * 0.5, base + 8 * u], [x + w, base + 6 * u], [x + w, base]], rc); L.circle(x, base + 3 * u, 1.5 * u, '#8a5a3a', 12); L.rect(x - 1.5 * u, base, 3 * u, 3 * u, '#8a5a3a'); }
      }
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, rc);
      L.build(); }
    // 岩山（平らな頂上）
    { const L = Layer(-86, { gamma: 0.9 }); const [x0, x1] = xRange(L), base = yAt(L, 0.3), u = L.view / 40, rk = '#b8683f';
      for (let x = x0 + R(0, 15); x < x1; x += R(0.7, 1.4) * L.view) { const w = R(5, 9) * u, h = R(6, 12) * u, tw = w * R(0.55, 0.8);
        L.fan([[x - w, base - 2], [x - tw, base + h], [x + tw * 0.9, base + h], [x + w, base - 2]], rk);
        L.fan([[x - tw, base + h], [x + tw * 0.9, base + h], [x + tw * 0.9, base + h * 0.88], [x - tw, base + h * 0.9]], '#d89466');
        L.dash([[x - w * 0.7, base + h * 0.4], [x + w * 0.7, base + h * 0.4]], false, L.stitchColor(new T.Color(rk)), 0.7, 0.6); }
      L.build(); }
    dune(-76, 0.26, 0.05, 0.84, '#e4b070');
    // オアシスとヤシ
    { const L = Layer(-62, { gamma: 0.72 }); const [x0, x1] = xRange(L), base = yAt(L, 0.2), u = L.view / 40;
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, '#dba763');
      for (let x = x0 + R(0, 20); x < x1; x += R(0.9, 1.8) * L.view) {
        const pw = R(5, 8) * u; ell(L, x, base, pw, 0.9 * u, '#5ab8c0', 22); ell(L, x, base + 0.15 * u, pw * 0.7, 0.45 * u, '#8fdde0', 18); L.dash([[x - pw * 0.5, base + 0.1 * u], [x + pw * 0.5, base + 0.1 * u]], false, '#e8fafa', 0.5, 0.5);
        for (let i = 0; i < 2 + ((rnd() * 2) | 0); i++) {
          const px = x + (i - 0.5) * pw * 0.6 + R(-1, 1) * u, ph = R(6, 9) * u, lean = R(-1, 1) * u;
          L.fan([[px - 0.3 * u, base], [px - 0.25 * u + lean, base + ph], [px + 0.25 * u + lean, base + ph], [px + 0.3 * u, base]], '#8a5a3a');
          const tx = px + lean, ty = base + ph;
          for (let k = 0; k < 6; k++) { const a = Math.PI * (0.05 + 0.9 * k / 5), lx = Math.cos(a) * 3.6 * u, ly = Math.sin(a) * 2.2 * u - 1.0 * u; L.fan([[tx, ty], [tx + lx * 0.5, ty + ly * 0.5 + 0.7 * u], [tx + lx, ty + ly], [tx + lx * 0.5, ty + ly * 0.5 - 0.1 * u]], k % 2 ? '#4f8f45' : '#5fa04f'); }
          L.circle(tx, ty - 0.1 * u, 0.4 * u, '#7a5a30', 6);
        }
      }
      L.build(); }
    dune(-46, 0.14, 0.05, 0.62, '#ecbd7c', { cacti: true });
    dune(-30, 0.07, 0.045, 0.45, '#f2c88a');
    dune(-14, 0.0, 0.05, 0.28, '#e9b36e');
    if (storm) {                                                      // 吹き流れる砂（横向きの縫い目）
      const L = Layer(-8, { gamma: 0, pin: true, tint: false }); const hw = L.halfW * 0.9;
      sandLayer = L;
      for (let band = -6; band < 6; band++) for (let k = 0; k < 7; k++) { const x = R(-hw, hw), y = band * 4 + R(0, 4), len = R(1.5, 3.2) * L.s; L.dash([[x, y], [x - len, y - 0.15 * L.s]], false, pick(['#e0a060', '#f0c080', '#c88848']), 3, 0.1); }
      L.build();
    }
  }


  // ================= 火山（volcano）：黒い岩山と噴煙・赤い溶岩の川・火山灰・遠くの稲妻。volcano_night（ember）は赤黒い空 =================
  function buildVolcano() {
    const ember = mood === 'ember';
    const rock = ember ? '#2a1a1e' : '#4a3a3e', rock2 = ember ? '#3a2428' : '#5e4a4c';
    const glow = '#ff7a2a', glow2 = '#ffc050';
    // 遠い火山（噴煙つき、溶岩のすじ）
    { const L = Layer(-100, { gamma: 0.96 }); const [x0, x1] = xRange(L), base = yAt(L, 0.32), u = L.view / 40;
      for (let x = x0 + R(0, 20); x < x1; x += R(1.0, 1.7) * L.view) {
        const w = R(9, 14) * u, h = R(12, 18) * u, tw = w * 0.22;
        L.fan([[x - w, base - 2], [x - tw, base + h], [x + tw, base + h], [x + w, base - 2]], rock);
        L.tri(x, base - 2, x + w, base - 2, x + tw, base + h, rock2);
        L.fan([[x - tw, base + h], [x + tw, base + h], [x + tw * 0.6, base + h * 1.04], [x - tw * 0.6, base + h * 1.04]], glow);
        L.dash([[x, base + h], [x - w * 0.18, base + h * 0.55], [x - w * 0.12, base + h * 0.25]], false, glow2, 0.7, 0.5);
        for (let k = 0; k < 4; k++) L.circle(x + k * 1.2 * u + R(-1, 1) * u, base + h * 1.15 + k * 3.2 * u, (2.2 + k * 0.7) * u, ember ? '#4a2a2a' : '#8a6a66', 12);
      }
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, rock);
      L.build(); }
    // 遠くの稲妻（細い折れ線）
    { const L = Layer(-96, { gamma: 0.96, tint: false }); const [x0, x1] = xRange(L), top = yAt(L, 0.95), u = L.view / 40;
      for (let x = x0 + R(0, 40); x < x1; x += R(2.2, 3.6) * L.view) {
        const pts = [[x, top]]; let px = x, py = top; for (let k = 0; k < 5; k++) { px += R(-1.6, 1.6) * u; py -= R(2, 3.2) * u; pts.push([px, py]); }
        L.dash(pts, false, ember ? '#ffe9a0' : '#fff3c0', 2, 0.01);
      }
      L.build(); }
    // 岩山（ぎざぎざ）
    { const L = Layer(-82, { gamma: 0.9 }); const [x0, x1] = xRange(L), base = yAt(L, 0.24), u = L.view / 40;
      const xs = [], ys = [];
      for (let x = x0; x <= x1; x += 1.6 * u) { xs.push(x); ys.push(base + (Math.abs(((x / u) % 14) - 7) * 0.9 + 3 * Math.sin(x / u * 0.37)) * u); }
      L.ridge(xs, ys, base - L.view * 0.5, rock2);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.4 * u]), false, L.stitchColor(new T.Color(rock2)), 0.6, 0.5);
      L.build(); }
    // 溶岩の川（ゆっくり揺れる）
    { const L = Layer(-64, { gamma: 0.74 }); const [x0, x1] = xRange(L), base = yAt(L, 0.17), u = L.view / 40;
      anims.push({ L, amp: 2, sp: 0.06, ph: 0 });
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5 + 0.5 * u, rock);
      for (let x = x0 + R(0, 10); x < x1; x += R(0.7, 1.3) * L.view) {
        const w = R(8, 14) * u;
        ell(L, x, base, w, 1.1 * u, glow, 24); ell(L, x, base + 0.15 * u, w * 0.75, 0.55 * u, glow2, 20);
        L.dash([[x - w * 0.6, base + 0.1 * u], [x + w * 0.6, base + 0.1 * u]], false, '#fff0b0', 0.6, 0.5);
      }
      L.build(); }
    // 手前の黒い丘（火山灰）と岩
    for (const [depth, frac, gam, col] of [[-44, 0.1, 0.58, rock2], [-26, 0.04, 0.4, rock], [-12, -0.02, 0.26, rock2]]) {
      const L = Layer(depth, { gamma: gam }); const [x0, x1] = xRange(L), base = yAt(L, frac), A = 0.05 * L.view, p1 = R(0, 6), f = R(0.5, 0.9) / L.view * 6;
      const xs = [], ys = [], step = Math.max(0.7, 0.05 * L.view);
      for (let x = x0; x <= x1; x += step) { xs.push(x); ys.push(base + A * (0.7 * Math.sin(x * f + p1) + 0.3 * Math.sin(x * f * 2.4 + p1 * 2))); }
      const c = new T.Color(col); L.ridge(xs, ys, base - L.view * 4.2, c);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.06 * L.view]), false, L.stitchColor(c), 0.7, 0.5);
      for (let x = x0 + R(0, 6); x < x1; x += R(0.3, 0.7) * L.view) { const i = Math.min(xs.length - 1, Math.max(0, Math.round((x - x0) / step))), r = R(0.5, 1.2) * L.s; L.fan([[x - r, ys[i] - 0.1], [x - r * 0.5, ys[i] + r], [x + r * 0.6, ys[i] + r * 0.8], [x + r, ys[i] - 0.1]], c.clone().lerp(new T.Color('#000000'), 0.25)); }
      L.build();
    }
    // 降る火山灰・火の粉（カメラに付く、横にゆれる）
    { const L = Layer(-8, { gamma: 0, pin: true, tint: false }); const hw = L.halfW * 0.9; sandLayer = L;
      for (let band = -6; band < 6; band++) for (let k = 0; k < 7; k++) { const x = R(-hw, hw), y = band * 4 + R(0, 4), r = R(0.08, 0.2) * L.s; L.circle(x, y, r, rnd() < (ember ? 0.5 : 0.2) ? '#ff9a3a' : (ember ? '#7a5a56' : '#a08a86'), 5); }
      L.build(); }
  }

  // ================= 遊園地（carnival）：観覧車・メリーゴーラウンド・縞のテント・旗・電飾。carnival_night は電飾が光る =================
  function buildCarnival() {
    const night = mood === 'night';
    const PAL = ['#ef6f8a', '#ffd35a', '#5fc4d8', '#8fd36a', '#b58cf0', '#ff9a4a'];
    const bulb = (L, x, y, r, c) => { if (night) { L.raw(x, y, r * 2.4, new T.Color(c).lerp(new T.Color('#2a3a6a'), 0.6), 10); L.raw(x, y, r, new T.Color(c).lerp(new T.Color('#ffffff'), 0.35), 8); } else L.circle(x, y, r, c, 8); };
    // 遠い観覧車とテント
    { const L = Layer(-100, { gamma: 0.96 }); const [x0, x1] = xRange(L), base = yAt(L, 0.3), u = L.view / 40;
      for (let x = x0 + R(0, 20); x < x1; x += R(1.0, 1.8) * L.view) {
        if (rnd() < 0.5) {                                    // 観覧車
          const r = R(9, 12) * u, cy = base + r + 2 * u, c0 = '#e8e0f0';
          L.fan([[x - r * 0.5, base], [x, cy], [x + r * 0.5, base]], '#b8a8d0');
          const ring = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; ring.push([x + Math.cos(a) * r, cy + Math.sin(a) * r]); }
          L.dash(ring, true, night ? '#ffd35a' : '#8a78b0', 1.4, 0.6);
          for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; L.dash([[x, cy], [x + Math.cos(a) * r, cy + Math.sin(a) * r]], false, night ? '#c8b8ff' : '#a898c8', 0.9, 0.4); bulb(L, x + Math.cos(a) * r, cy + Math.sin(a) * r, 0.9 * u, PAL[i % PAL.length]); }
        } else {                                              // 縞のテント
          const w = R(7, 11) * u, h = R(6, 9) * u, n = 6;
          for (let i = 0; i < n; i++) { const xa = x - w + (2 * w) * i / n, xb = x - w + (2 * w) * (i + 1) / n; L.fan([[xa, base], [xb, base], [xb, base + h * 0.55]], i % 2 ? '#fff2e0' : PAL[(i / 2 | 0) % 3]); }
          for (let i = 0; i < n; i++) { const xa = x - w + (2 * w) * i / n, xb = x - w + (2 * w) * (i + 1) / n; L.tri(xa, base + h * 0.55, xb, base + h * 0.55, x, base + h * 1.35, i % 2 ? '#fff2e0' : PAL[(i / 2 | 0) % 3]); }
          L.rect(x - 0.15 * u, base + h * 1.3, 0.3 * u, 2.2 * u, '#8a6a50'); L.tri(x, base + h * 1.3 + 2.2 * u, x + 2 * u, base + h * 1.3 + 1.7 * u, x, base + h * 1.3 + 1.2 * u, '#ef4a5a');
        }
      }
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, '#a8d49a');
      L.build(); }
    // メリーゴーラウンドと電飾のアーチ
    { const L = Layer(-70, { gamma: 0.8 }); const [x0, x1] = xRange(L), base = yAt(L, 0.2), u = L.view / 40;
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5, '#9cd08e');
      for (let x = x0 + R(0, 18); x < x1; x += R(1.0, 1.9) * L.view) {
        const w = R(6, 8) * u;
        L.rect(x - w, base, w * 2, 0.8 * u, '#ffd35a');
        for (let i = 0; i < 5; i++) { const px = x - w * 0.8 + i * w * 0.4; L.rect(px - 0.18 * u, base + 0.8 * u, 0.36 * u, 4.2 * u, i % 2 ? '#f6e8f2' : '#ef6f8a'); if (i % 2) L.circle(px + 0.3 * u, base + 3.2 * u, 0.9 * u, PAL[i % 6], 8); }
        L.rect(x - w * 1.05, base + 5 * u, w * 2.1, 0.6 * u, '#b58cf0');
        L.tri(x - w * 1.1, base + 5.6 * u, x + w * 1.1, base + 5.6 * u, x, base + 9.5 * u, '#ef6f8a');
        for (let i = 0; i <= 6; i++) bulb(L, x - w + 2 * w * i / 6, base + 5.3 * u, 0.35 * u, PAL[i % 6]);
        L.circle(x, base + 9.8 * u, 0.6 * u, '#ffd35a', 8);
      }
      L.build(); }
    // 手前の丘・旗の連なり・街灯・風船
    for (const [depth, frac, gam, col] of [[-44, 0.1, 0.58, '#8fcc84'], [-26, 0.04, 0.4, '#7fc27a']]) {
      const L = Layer(depth, { gamma: gam }); const [x0, x1] = xRange(L), base = yAt(L, frac), A = 0.04 * L.view, p1 = R(0, 6), f = R(0.5, 0.9) / L.view * 6;
      const xs = [], ys = [], step = Math.max(0.7, 0.05 * L.view);
      for (let x = x0; x <= x1; x += step) { xs.push(x); ys.push(base + A * Math.sin(x * f + p1)); }
      const c = new T.Color(col); L.ridge(xs, ys, base - L.view * 4.2, c);
      L.dash(xs.map((xx, i) => [xx, ys[i] - 0.06 * L.view]), false, L.stitchColor(c), 0.7, 0.5);
      // 旗の連なり（2本の柱のあいだに三角旗）
      for (let x = x0 + R(0, 10); x < x1; x += R(1.2, 2.2) * L.view) {
        const i = Math.min(xs.length - 1, Math.max(0, Math.round((x - x0) / step))), y0 = ys[i], hh = 3.2 * L.s, span = 7 * L.s;
        L.rect(x - 0.08 * L.s, y0, 0.16 * L.s, hh, '#8a6a50'); L.rect(x + span - 0.08 * L.s, y0, 0.16 * L.s, hh, '#8a6a50');
        for (let k = 0; k < 8; k++) { const fx = x + span * (k + 0.5) / 8, fy = y0 + hh - 0.5 * L.s * Math.sin(Math.PI * (k + 0.5) / 8) * 0.9 - 0.2 * L.s; L.tri(fx - 0.35 * L.s, fy, fx + 0.35 * L.s, fy, fx, fy - 0.8 * L.s, PAL[k % 6]); }
      }
      L.build();
    }
    { const L = Layer(-14, { gamma: 0.3 }); const [x0, x1] = xRange(L), base = yAt(L, 0.0);
      L.rect(x0, base - L.view * 0.5, x1 - x0, L.view * 0.5 + 0.3, '#78bc6e');
      L.dash([[x0, base + 0.05 * L.view], [x1, base + 0.05 * L.view]], false, '#d8f0c8', 0.7, 0.5);
      for (let x = x0 + R(0, 6); x < x1; x += R(0.5, 1.0) * L.view) {
        if (rnd() < 0.5) { const hgt = 2.6 * L.s; L.rect(x - 0.06 * L.s, base, 0.12 * L.s, hgt, '#6a5a80'); bulb(L, x, base + hgt + 0.2 * L.s, 0.3 * L.s, '#ffe27a'); }
        else { const c = pick(PAL), r = 0.6 * L.s, by = base + R(2.2, 3.6) * L.s; L.dash([[x, base], [x + 0.1 * L.s, by - r]], false, '#e8e0d0', 0.6, 0.4); ell(L, x + 0.1 * L.s, by, r * 0.85, r, c, 12); }
      }
      L.build(); }
  }

  if (theme === 'forest' || !TH) {
  // ---- 山（山頂に雪のフェルト）----
  const mountain = (depth, frac, hFrac, colorHex, gamma) => {
    const L = Layer(depth, { gamma }); const [x0, x1] = xRange(L);
    const base = yAt(L, frac), H = hFrac * L.view, xs = [], ys = [], peaks = [];
    let x = x0, up = true;
    while (x < x1) {
      const y = up ? base + H * R(0.7, 1.15) : base + H * R(0.12, 0.35);
      xs.push(x); ys.push(y); if (up) peaks.push(xs.length - 1);
      x += R(0.16, 0.3) * L.view * (up ? 1 : 0.8); up = !up;
    }
    const bottom = base - L.view * 4.2, col = new T.Color(colorHex);
    L.ridge(xs, ys, bottom, col);
    for (const i of peaks) {
      if (i < 1 || i >= xs.length - 1) continue;
      const px = xs[i], py = ys[i], lx = xs[i - 1], ly = ys[i - 1], rx = xs[i + 1], ry = ys[i + 1];
      const f = 0.62, a = [px + (lx - px) * (1 - f), py + (ly - py) * (1 - f)], b = [px + (rx - px) * (1 - f), py + (ry - py) * (1 - f)];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (py - a[1]) * 0.25];
      L.fan([[px, py], [a[0], a[1]], [a[0] + (mid[0] - a[0]) * 0.5, a[1] - (py - a[1]) * 0.22], mid, [b[0] + (mid[0] - b[0]) * 0.5, b[1] - (py - b[1]) * 0.22], [b[0], b[1]]], NAT.cloud);
    }
    L.dash(xs.map((xx, i) => [xx, ys[i] - 0.05 * L.view]), false, L.stitchColor(col), 0.9, 0.7);
    L.build(); return L;
  };
  mountain(-92, 0.46, 0.26, '#6fa3a6', 0.92);
  mountain(-72, 0.40, 0.22, '#58919a', 0.85);

  // ---- 丘と森（奥から手前へ4層）----
  const trees = (L, ridgeY, bottomY, gap, size, leaves, stitch) => {
    const [x0, x1] = xRange(L);
    for (let x = x0 + R(0, gap); x < x1; x += R(gap * 0.6, gap * 1.5)) {
      if (rnd() < 0.12) continue;                                   // すき間
      const y = ridgeY(x) - 0.1 * L.s, h = size * R(0.8, 1.35) * L.s;
      const leaf = new T.Color(pick(leaves)), trunk = new T.Color(NAT.trunk), kind = rnd();
      if (kind < 0.5) {                                              // もみの木（3段）
        L.rect(x - 0.12 * h * 0.3, y, 0.24 * h * 0.3, h * 0.28, trunk);
        const w = h * 0.34;
        for (let t = 0; t < 3; t++) {
          const yb = y + h * (0.16 + t * 0.26), tw = w * (1 - t * 0.22), th = h * 0.42;
          L.tri(x - tw, yb, x + tw, yb, x, yb + th, leaf.clone().offsetHSL(0, 0, t * 0.012));
          if (stitch) L.dash([[x - tw * 0.72, yb + th * 0.13], [x + tw * 0.72, yb + th * 0.13]], false, L.stitchColor(leaf), 0.35, 0.28);
        }
      } else if (kind < 0.85) {                                      // 丸い木
        L.rect(x - h * 0.05, y, h * 0.1, h * 0.46, trunk);
        const r = h * 0.3; L.circle(x, y + h * 0.62, r, leaf, 14);
        if (stitch) { const ring = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; ring.push([x + Math.cos(a) * r * 0.78, y + h * 0.62 + Math.sin(a) * r * 0.78]); } L.dash(ring, true, L.stitchColor(leaf), 0.32, 0.26); }
      } else {                                                       // 茂み
        const r = h * 0.2; for (const dx of [-0.8, 0, 0.8]) L.circle(x + dx * r, y + r * (dx ? 0.7 : 1), r * (dx ? 0.8 : 1), leaf, 10);
      }
    }
  };
  const hill = (depth, frac, amp, gamma, colorHex, o = {}) => {
    const L = Layer(depth, { gamma }); const [x0, x1] = xRange(L);
    const base = yAt(L, frac), A = amp * L.view, p1 = R(0, 6), p2 = R(0, 6), f1 = R(0.7, 1.1) / L.view * 6, f2 = f1 * R(2.1, 2.9);
    const ridgeY = (x) => base + A * (0.65 * Math.sin(x * f1 + p1) + 0.35 * Math.sin(x * f2 + p2));
    const xs = [], ys = [], step = Math.max(0.7, 0.05 * L.view);
    for (let x = x0; x <= x1; x += step) { xs.push(x); ys.push(ridgeY(x)); }
    const bottom = base - L.view * 4.2, col = new T.Color(colorHex);
    L.ridge(xs, ys, bottom, col);
    if (o.trees) trees(L, ridgeY, bottom, o.gap, o.size, o.leaves || NAT.leaf, o.stitch);
    L.dash(xs.map((xx, i) => [xx, ys[i] - 0.045 * L.view]), false, L.stitchColor(col), 0.6, 0.42);
    if (o.flowers) {
      for (let x = x0; x < x1; x += R(1.2, 2.6) * L.s) {
        const y = ridgeY(x) - R(0.2, 1.4) * L.s, r = R(0.12, 0.2) * L.s, c = new T.Color(pick(NAT.flower));
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; L.circle(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, r * 0.8, c, 6); }
        L.circle(x, y, r * 0.7, '#f2c443', 6);
      }
    }
    L.build(); return L;
  };
  hill(-52, 0.34, 0.10, 0.80, NAT.hills[0], { trees: true, gap: 3.4, size: 2.3, leaves: ['#5f9a55', '#4f8a4a'], stitch: false });
  hill(-34, 0.26, 0.09, 0.62, NAT.hills[1], { trees: true, gap: 3.2, size: 2.7, leaves: NAT.leaf, stitch: true });
  hill(-22, 0.18, 0.08, 0.45, NAT.hills[2], { trees: true, gap: 3.0, size: 3.0, leaves: ['#3d7a48', '#4f8a4a'], stitch: true });
  hill(-11, 0.07, 0.07, 0.25, NAT.hills[3], { flowers: true });

  } else if (theme === 'sea') {
    buildSea();
  } else if (theme === 'sky') {
    buildSky();
  } else if (theme === 'workshop') {
    buildWorkshop();
  } else if (theme === 'desert') {
    buildDesert();
  } else if (theme === 'volcano') {
    buildVolcano();
  } else if (theme === 'carnival') {
    buildCarnival();
  } else {
    buildMountain();
  }

  // ---- 嵐の雨（斜めの縫い目の線。縦に周期 P で並べてゆっくり流す）----
  let rain = null; const RP = 4;
  if (mood === 'storm') {
    rain = Layer(-8, { pin: true, tint: false });
    const hw = rain.halfW * 0.9, rc = '#c4d3dc';
    for (let band = -6; band < 6; band++) for (let k = 0; k < 9; k++) {
      const x = R(-hw, hw), y = band * RP + R(0, RP);
      rain.dash([[x, y], [x - 0.5 * rain.s, y - 1.7 * rain.s]], false, rc, 2.2, 0.1);
    }
    rain.build();
  }

  // ---- 浮かぶ花粉（カメラの周りを漂う）----
  const DN = 60, dpos = new Float32Array(DN * 3), dseed = [];
  for (let i = 0; i < DN; i++) dseed.push([rnd() * 40 - 20, rnd() * 24 - 12, -3 + rnd() * 5, rnd()]);
  const dgeo = new T.BufferGeometry(); dgeo.setAttribute('position', new T.BufferAttribute(dpos, 3));
  const dust = new T.Points(dgeo, K.mat.dust); dust.frustumCulled = false; root.add(dust);

  let t = 0;
  function update(dt, camera) {
    t += dt;
    const cx = camera ? camera.position.x : (bb.minX + bb.maxX) / 2, cy = camera ? camera.position.y : refY;
    for (const L of layers) {
      if (L.pin) L.group.position.set(cx, cy, L.depth);
      if (L === rain) L.group.position.set(cx - ((t * 3) % 1) * 0.5, cy - ((t * 9) % RP), L.depth);
      if (L === sandLayer) L.group.position.set(cx + Math.sin(t * 1.3) * 3, cy - ((t * 2) % 4) * 0.0, L.depth);
      else {                                 // 背の高いコースで背景が画面から外れないよう、ずれ（1-γ）×高さ差 を画面の±10%に収める
        const dy = cy - refY, lag = (1 - L.gamma) * dy, m = 0.1 * L.view;
        L.group.position.y = dy - Math.max(-m, Math.min(m, lag));
      }
    }
    clouds.group.position.x = Math.sin(t * 0.03) * 10 + t * 0.0;
    for (const an of anims) an.L.group.position.x = Math.sin(t * an.sp + an.ph) * an.amp;
    for (let i = 0; i < DN; i++) {
      const d = dseed[i];
      const x = ((d[0] + t * 0.25 * (0.5 + d[3])) % 40 + 40) % 40 - 20;
      dpos[i * 3] = cx + x + Math.sin(t * 0.7 + i) * 0.3; dpos[i * 3 + 1] = cy + d[1] + Math.sin(t * 0.5 + i * 2.1) * 0.5; dpos[i * 3 + 2] = d[2];
    }
    dgeo.attributes.position.needsUpdate = true;
  }
  update(0, null);
  return { object: root, update };
}

// おすすめの照明（game 側で使ってもよい）。影は既定オフ
// theme を渡すと裏ステージの明るさ（'forest_night' | 'mountain_night' は青く暗め、'sea_storm' は灰色で少し暗め）
export function createLights(THREE, theme) {
  const g = new THREE.Group(), base = String(theme || '').split('_')[0], mood = String(theme || '').split('_')[1];
  let hc = mood === 'night' ? '#9fb2e8' : mood === 'storm' ? '#b4c4cc' : '#bfe8e6', gc = mood ? '#2c2a3a' : '#5a3a22', hi = mood === 'night' ? 1.15 : mood === 'storm' ? 1.3 : 1.6;
  let kc = mood === 'night' ? '#d8e0ff' : mood === 'storm' ? '#dfe8ee' : '#ffe0b0', ki = mood === 'night' ? 1.5 : mood === 'storm' ? 1.6 : 2.0;
  if (base === 'sky' && !mood) { hc = '#cfe6ff'; gc = '#8a7a6a'; hi = 1.75; kc = '#fff0d0'; ki = 2.0; }
  if (base === 'desert') { hc = mood === 'storm' ? '#d8a878' : '#ffe2b8'; gc = '#7a4a2a'; hi = mood === 'storm' ? 1.25 : 1.7; kc = mood === 'storm' ? '#ffb070' : '#ffd8a0'; ki = mood === 'storm' ? 1.5 : 2.0; }
  if (base === 'volcano') { hc = mood === 'night' ? '#a05a50' : '#ffc090'; gc = '#3a1a14'; hi = mood === 'night' ? 1.0 : 1.5; kc = mood === 'night' ? '#ff8a5a' : '#ffb070'; ki = mood === 'night' ? 1.4 : 1.9; }
  if (base === 'carnival') { hc = mood === 'night' ? '#b0a8f0' : '#fff0f8'; gc = mood === 'night' ? '#3a3260' : '#7a6a8a'; hi = mood === 'night' ? 1.2 : 1.7; kc = mood === 'night' ? '#ffd0f0' : '#fff2d0'; ki = mood === 'night' ? 1.5 : 2.0; }
  if (base === 'workshop') { hc = mood === 'dark' ? '#7a5a4a' : '#e8c89a'; gc = '#2a1a12'; hi = mood === 'dark' ? 0.95 : 1.35; kc = mood === 'dark' ? '#ff9a5a' : '#ffd29a'; ki = mood === 'dark' ? 1.2 : 1.8; }
  const hemi = new THREE.HemisphereLight(hc, gc, hi);
  const key = new THREE.DirectionalLight(kc, ki); key.position.set(-6, 10, 12);
  const rim = new THREE.DirectionalLight('#7fd7ff', 0.8); rim.position.set(8, 4, -6);
  g.add(hemi, key, rim);
  return { object: g, key, hemi, rim };
}

// ---------------- 補助 ----------------
export function courseBounds(course) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const add = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
  for (const p of course.parts || []) {
    if (p.x1 != null) { add(p.x1, p.y1); add(p.x2, p.y2); } else if (p.x != null) add(p.x, p.y);
  }
  if (course.spawn) add(course.spawn.x, course.spawn.y);
  if (!isFinite(minX)) { minX = -10; maxX = 10; minY = -5; maxY = 5; }
  return { minX, maxX, minY, maxY };
}
function groundAt(course, x) {
  let best = -Infinity;
  for (const p of course.parts || []) {
    if (p.type !== 'girder' && p.type !== 'conveyor') continue;
    const a = Math.min(p.x1, p.x2), b = Math.max(p.x1, p.x2);
    if (x < a || x > b || a === b) continue;
    const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
    if (y > best) best = y;
  }
  return isFinite(best) ? best : 0;
}
function hashStr(s) { let h = 1; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 2147483646; return h + 1; }
