// フェルト（縫い目あり）の共通テクスチャ。UI とコースのレーン（design）で見た目をそろえるための共有ファイル。
// すべて canvas 生成、画像ファイル不要。512px 以下。
//   FELT        … 色の決め（フェルト地の色と縫い糸の色）
//   feltOverlay(size=192) … 繊維の細かい粒だけの透明タイル（CSSで地色の上に重ねる／3Dの map に使える）
//   feltCanvas({base, stitch, w=256, h=256, border=true, seam=null}) … 地色＋繊維＋縫い目の完成テクスチャ
//     border: 周囲から inset だけ内側に点線の縫い目 / seam: 'h' で中央に横の縫い目（足場の長辺用）
export const FELT = {
  cream:  { base: '#efe0bf', stitch: '#8a5a36' },   // パネル
  mustard:{ base: '#d8b45c', stitch: '#6b4428' },   // ボタン・足場の上面
  rust:   { base: '#b86a40', stitch: '#f7eed9' },   // B ボタン・足場の側面
  teal:   { base: '#2a5a62', stitch: '#efe0bf' },   // 背景・暗いフェルト
  brown:  { base: '#6b4428', stitch: '#f3d98e' },
};

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// 繊維の粒（折り返して描くので並べても継ぎ目が出ない）
function fibers(ctx, w, h, n, seed, light, dark) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI, len = 1.5 + r() * 4;
    ctx.strokeStyle = r() < 0.5 ? light : dark; ctx.lineWidth = 0.6 + r() * 0.5;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const px = x + ox, py = y + oy;
      if (px < -6 || px > w + 6 || py < -6 || py > h + 6) continue;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); ctx.stroke();
    }
  }
}

export function feltOverlay(size = 192) {
  const c = mk(size, size), g = c.getContext('2d');
  fibers(g, size, size, size * size / 14, 7, 'rgba(255,255,255,.22)', 'rgba(60,30,10,.16)');
  return c;
}

function stitchLine(g, x1, y1, x2, y2, dash, gap, col, wd) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  g.lineCap = 'round';
  for (let t = 0; t < L; t += dash + gap) {
    const e = Math.min(L, t + dash);
    // 糸の影（へこみ）→ 糸
    g.strokeStyle = 'rgba(30,15,6,.35)'; g.lineWidth = wd + 1;
    g.beginPath(); g.moveTo(x1 + ux * t, y1 + uy * t + 1); g.lineTo(x1 + ux * e, y1 + uy * e + 1); g.stroke();
    g.strokeStyle = col; g.lineWidth = wd;
    g.beginPath(); g.moveTo(x1 + ux * t, y1 + uy * t); g.lineTo(x1 + ux * e, y1 + uy * e); g.stroke();
  }
}

export function feltCanvas({ base = FELT.mustard.base, stitch = FELT.mustard.stitch, w = 256, h = 256, border = true, inset = 12, seam = null, seed = 3 } = {}) {
  const c = mk(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // ムラ（低い周波数）
  const r = rng(seed);
  for (let i = 0; i < 40; i++) {
    const x = r() * w, y = r() * h, rad = 20 + r() * 50;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const l = r() < 0.5; gr.addColorStop(0, l ? 'rgba(255,255,255,.07)' : 'rgba(40,20,5,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  fibers(g, w, h, w * h / 10, seed + 11, 'rgba(255,255,255,.3)', 'rgba(60,30,10,.24)');
  const dash = Math.max(5, w / 40), gap = dash * 0.7, wd = Math.max(2, w / 110);
  if (border) {
    const a = inset, b = w - inset, d = h - inset;
    stitchLine(g, a, a, b, a, dash, gap, stitch, wd); stitchLine(g, b, a, b, d, dash, gap, stitch, wd);
    stitchLine(g, b, d, a, d, dash, gap, stitch, wd); stitchLine(g, a, d, a, a, dash, gap, stitch, wd);
  }
  if (seam === 'h') stitchLine(g, 0, h / 2, w, h / 2, dash, gap, stitch, wd);
  return c;
}

// three.js 用：CanvasTexture を返す（sRGB・繰り返し）。THREE を渡す。
export function feltTexture(THREE, opts = {}) {
  const t = new THREE.CanvasTexture(feltCanvas(opts));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

// ---------------------------------------------------------------
// 自然のフェルト風景（空・太陽・雲・重なる丘・丸い木・花）。UI の背景や 3D 背景の板に使える。
//   feltScene({w=1280, h=720, seed=5}) → canvas
export const FELT_NATURE = {
  sky: '#8fc4c8', sun: '#f2c443', cloud: '#f7eed9',
  hills: ['#6f9a5a', '#58864f', '#437143', '#2f5a3a'], trunk: '#8a5a36', leaf: ['#4f8a4a', '#6fa65a', '#3d7a48'], flower: ['#e8a0a8', '#f2c443', '#f7eed9'],
};
// path(g, i) は図形の輪郭を作る関数。i は縫い目用に内側へ寄せる量。
function shape(g, path, base, stitch, seed, { stitchEdge = true, fiber = 1 } = {}) {
  g.save(); g.fillStyle = base; path(g, 0); g.fill();
  g.save(); path(g, 0); g.clip();
  const r = rng(seed), b = g.canvas;
  g.lineWidth = 0.7;
  for (let i = 0; i < 2600 * fiber; i++) {
    const x = r() * b.width, y = r() * b.height, a = r() * Math.PI, l = 2 + r() * 4;
    g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(30,20,5,.14)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.restore();
  g.save(); path(g, 0); g.lineWidth = 3; g.strokeStyle = 'rgba(20,30,10,.35)'; g.stroke(); g.restore();
  if (stitchEdge) {
    g.save(); g.setLineDash([9, 6]); g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = stitch; path(g, 6); g.stroke(); g.restore();
  }
  g.restore();
}
export const FELT_THEMES = {
  forest:   { sky: '#8fc4c8', ground: '#6f9a5a' },
  sea:      { sky: '#a9dde4', ground: '#e8d4a0' },
  mountain: { sky: '#b9c6e6', ground: '#f4f6fb' },
  sky:      { sky: '#a9d4f0', ground: '#f7eed9' },
  workshop: { sky: '#4a3228', ground: '#b0643a' },
  desert:   { sky: '#f4c58a', ground: '#e8c47a' },
  desert_storm: { sky: '#8a5a3a', ground: '#a8723c' },
  volcano: { sky: '#e08a5a', ground: '#4a3030' },
  volcano_night: { sky: '#2a1014', ground: '#3a1a18' },
  carnival: { sky: '#8fd0f0', ground: '#f4a8c8' },
  carnival_night: { sky: '#1a1440', ground: '#4a2a70' },
};
// theme: 'forest'（既定）| 'sea' | 'mountain'
export function feltScene({ w = 1280, h = 720, seed = 5, theme = 'forest' } = {}) {
  if (theme === 'sky') return sceneSky(w, h, seed);
  if (theme === 'workshop') return sceneWorkshop(w, h, seed);
  if (theme === 'volcano' || theme === 'volcano_night') return sceneVolcano(w, h, seed, theme === 'volcano_night');
  if (theme === 'carnival' || theme === 'carnival_night') return sceneCarnival(w, h, seed, theme === 'carnival_night');
  if (theme === 'desert') return sceneDesert(w, h, seed, false);
  if (theme === 'desert_storm') return sceneDesert(w, h, seed, true);
  if (theme === 'sea') return sceneSea(w, h, seed);
  if (theme === 'mountain') return sceneMountain(w, h, seed);
  return sceneForest(w, h, seed);
}
function skyAndSun(g, w, h, sky, sunCol, seed, sunX = 0.82) {
  const R = v => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, sky, 'rgba(0,0,0,0)', seed, { stitchEdge: false, fiber: 2.5 });
  const sx = w * sunX, sy = R(150);
  shape(g, (q, i) => { q.beginPath(); q.arc(sx, sy, R(62) - i, 0, 7); }, sunCol, '#a07814', seed + 1);
  shape(g, (q) => { q.beginPath(); q.arc(sx, sy, R(36), 0, 7); }, '#f8dd7a', '#a07814', seed + 2, { stitchEdge: false });
}
function cloudAt(g, cx, cy, s, R, seed, col = '#f7eed9') {
  shape(g, (q, i) => { q.beginPath(); q.arc(cx, cy, R(34 * s) - i, 0, 7); q.moveTo(cx + R(70 * s) - i, cy + R(6)); q.arc(cx + R(40 * s), cy + R(6), R(30 * s) - i, 0, 7); q.moveTo(cx - R(10 * s), cy + R(14)); q.arc(cx - R(38 * s), cy + R(14), R(28 * s) - i, 0, 7); q.rect(cx - R(60 * s) + i, cy + R(8), R(120 * s) - i * 2, R(26 * s) - i); }, col, '#b0b8bc', seed, { fiber: 0.3 });
}
// 海：波の層、ヨット、砂浜、貝
function sceneSea(w, h, seed) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  skyAndSun(g, w, h, '#a9dde4', '#f2c443', seed, 0.18);
  for (const [cx, cy, s] of [[w * 0.45, R(110), 1], [w * 0.75, R(190), 0.7], [w * 0.1, R(230), 0.6]]) cloudAt(g, cx, cy, s, R, seed + 3 + (cx | 0));
  const waves = ['#6bbcc6', '#4fa3b4', '#3a8ea4', '#2c7690'], y = [R(400), R(470), R(540), R(600)];
  waves.forEach((col, k) => {
    const amp = R(16 + k * 3), fr = 5 + k * 1.7, ph = r() * 6;
    const edge = x => y[k] + Math.sin(x / w * Math.PI * fr + ph) * amp;
    shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 8) q.lineTo(x, edge(x) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, col, '#e6f6f4', seed + 10 + k);
    if (k === 0 || k === 2) { // ヨット
      const bx = w * (k === 0 ? 0.62 : 0.3), by = edge(bx) + R(6), s = R(k === 0 ? 40 : 54);
      shape(g, (q) => { q.beginPath(); q.moveTo(bx - s * 0.7, by); q.lineTo(bx + s * 0.7, by); q.lineTo(bx + s * 0.45, by + s * 0.28); q.lineTo(bx - s * 0.45, by + s * 0.28); q.closePath(); }, '#b86a40', '#f7eed9', seed + 30 + k, { fiber: 0.2 });
      shape(g, (q, i) => { q.beginPath(); q.moveTo(bx - s * 0.05, by - s * 1.2 + i); q.lineTo(bx + s * 0.6 - i, by - s * 0.1); q.lineTo(bx - s * 0.05, by - s * 0.1); q.closePath(); }, '#f7eed9', '#c8b890', seed + 31 + k, { fiber: 0.2 });
      shape(g, (q, i) => { q.beginPath(); q.moveTo(bx - s * 0.15, by - s * 1.0 + i); q.lineTo(bx - s * 0.6 + i, by - s * 0.1); q.lineTo(bx - s * 0.15, by - s * 0.1); q.closePath(); }, '#f2c443', '#a07814', seed + 32 + k, { fiber: 0.2 });
    }
  });
  // 手前の砂浜と貝・ヒトデ
  const ey = x => R(655) + Math.sin(x / w * Math.PI * 2.2 + 1) * R(14);
  shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 10) q.lineTo(x, ey(x) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, '#e8d4a0', '#a07814', seed + 20);
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.4 + r() * 0.4) / 9 * w, yy = R(675) + r() * R(30), s = R(10 + r() * 7);
    if (i % 3 === 0) shape(g, (q) => { q.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? s * 0.45 : s; q.lineTo(x + Math.cos(a) * rr, yy + Math.sin(a) * rr); } q.closePath(); }, '#e8836a', 'rgba(0,0,0,0)', seed + 50 + i, { stitchEdge: false, fiber: 0.05 });
    else shape(g, (q) => { q.beginPath(); q.arc(x, yy, s, Math.PI, 0); q.closePath(); }, i % 3 === 1 ? '#f6c6c0' : '#f7eed9', 'rgba(0,0,0,0)', seed + 50 + i, { stitchEdge: false, fiber: 0.05 });
  }
  return c;
}
// 高山：重なる雪山（雪の帽子）、針葉樹、雪原
function sceneMountain(w, h, seed) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  skyAndSun(g, w, h, '#b9c6e6', '#f6e7b0', seed, 0.78);
  for (const [cx, cy, s] of [[w * 0.2, R(110), 0.9], [w * 0.5, R(70), 0.7]]) cloudAt(g, cx, cy, s, R, seed + 3 + (cx | 0), '#fffaf0');
  const layers = [['#8a9ccc', R(300), R(260), 5], ['#6a7fb8', R(370), R(240), 4], ['#4f639c', R(450), R(210), 3]];
  layers.forEach(([col, base, hgt, n], k) => {
    for (let t = 0; t < n; t++) {
      const px = (t + 0.5 + (r() - 0.5) * 0.5) / n * w, pw = w / n * 0.85, py = base - hgt * (0.7 + r() * 0.3);
      shape(g, (q, i) => { q.beginPath(); q.moveTo(px - pw * 0.6 + i, h + 10); q.lineTo(px - pw * 0.6 + i, base + R(220)); q.lineTo(px, py + i); q.lineTo(px + pw * 0.6 - i, base + R(220)); q.lineTo(px + pw * 0.6 - i, h + 10); q.closePath(); }, col, '#dbe4f8', seed + 10 + k * 7 + t);
      // 雪の帽子
      const capH = (base + R(220) - py) * 0.28, capW = pw * 0.6 * (capH / (base + R(220) - py)) ;
      shape(g, (q, i) => { q.beginPath(); q.moveTo(px, py + i + 2); q.lineTo(px + capW + i * 0.2, py + capH); q.lineTo(px + capW * 0.4, py + capH * 0.8); q.lineTo(px, py + capH * 1.1); q.lineTo(px - capW * 0.4, py + capH * 0.8); q.lineTo(px - capW - i * 0.2, py + capH); q.closePath(); }, '#fffaf0', '#9fb0d8', seed + 40 + k * 9 + t, { fiber: 0.3 });
    }
  });
  // 雪原と針葉樹
  const gy = x => R(560) + Math.sin(x / w * Math.PI * 1.6 + 2) * R(30);
  shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 10) q.lineTo(x, gy(x) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, '#f4f6fb', '#8fa0cc', seed + 60);
  for (let t = 0; t < 9; t++) {
    const x = (t + 0.3 + r() * 0.4) / 9 * w, base = gy(x) + R(14), s = R(46 + r() * 30);
    shape(g, (q) => { q.beginPath(); q.rect(x - s * 0.06, base - s * 0.2, s * 0.12, s * 0.2); }, '#6b4428', '#d8b45c', seed + t, { stitchEdge: false, fiber: 0.1 });
    for (let k = 0; k < 3; k++) {
      const ty = base - s * (0.2 + k * 0.32), tw = s * (0.5 - k * 0.12);
      shape(g, (q, i) => { q.beginPath(); q.moveTo(x, ty - s * 0.5 + i); q.lineTo(x + tw - i, ty); q.lineTo(x - tw + i, ty); q.closePath(); }, k === 2 ? '#2f5a46' : '#3d7058', '#bcd8c8', seed + 80 + t * 3 + k, { fiber: 0.3, stitchEdge: k !== 1 });
    }
  }
  // 手前の雪玉
  for (let i = 0; i < 10; i++) { const x = r() * w, y = R(650) + r() * R(60), s = R(8 + r() * 10); shape(g, (q) => { q.beginPath(); q.arc(x, y, s, 0, 7); }, '#fffaf0', 'rgba(0,0,0,0)', seed + 100 + i, { stitchEdge: false, fiber: 0.05 }); }
  return c;
}
function sceneForest(w, h, seed) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), N = FELT_NATURE;
  const R = (v) => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, N.sky, 'rgba(0,0,0,0)', seed, { stitchEdge: false, fiber: 2.5 });
  const sx = w * 0.82, sy = R(150);
  shape(g, (q, i) => { q.beginPath(); q.arc(sx, sy, R(62) - i, 0, 7); }, N.sun, '#a07814', seed + 1);
  shape(g, (q) => { q.beginPath(); q.arc(sx, sy, R(36), 0, 7); }, '#f8dd7a', '#a07814', seed + 2, { stitchEdge: false });
  for (const [cx, cy, s] of [[w * 0.18, R(120), 1], [w * 0.5, R(80), 0.8], [w * 0.66, R(190), 0.65]]) {
    shape(g, (q, i) => { q.beginPath(); q.arc(cx, cy, R(34 * s) - i, 0, 7); q.moveTo(cx + R(70 * s) - i, cy + R(6)); q.arc(cx + R(40 * s), cy + R(6), R(30 * s) - i, 0, 7); q.moveTo(cx - R(10 * s), cy + R(14)); q.arc(cx - R(38 * s), cy + R(14), R(28 * s) - i, 0, 7); q.rect(cx - R(60 * s) + i, cy + R(8), R(120 * s) - i * 2, R(26 * s) - i); }, N.cloud, '#b0b8bc', seed + 3 + (cx | 0), { fiber: 0.3 });
  }
  const hillY = [R(430), R(500), R(570), R(640)];
  N.hills.forEach((col, k) => {
    const y0 = hillY[k], amp = R(46 - k * 7), ph = r() * 6, fr = 1.4 + k * 0.5;
    const edge = (x) => y0 + Math.sin(x / w * Math.PI * fr + ph) * amp;
    shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 12) q.lineTo(x, edge(x) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, col, k < 2 ? '#d8e8a8' : '#bcd890', seed + 10 + k);
    const n = 4 + k;
    for (let t = 0; t < n; t++) {
      const x = (t + 0.3 + r() * 0.4) / n * w, base = edge(x) + R(10), s = R(34 + (3 - k) * 4 + r() * 14);
      shape(g, (q) => { q.beginPath(); q.rect(x - s * 0.12, base - s * 0.9, s * 0.24, s * 0.9); }, N.trunk, '#d8b45c', seed + t, { stitchEdge: false, fiber: 0.2 });
      shape(g, (q, i) => { q.beginPath(); q.arc(x, base - s * 1.25, s * 0.7 - i, 0, 7); q.moveTo(x - s * 0.45 + s * 0.5 - i, base - s * 0.95); q.arc(x - s * 0.45, base - s * 0.95, s * 0.5 - i, 0, 7); q.moveTo(x + s * 0.45 + s * 0.5 - i, base - s * 0.95); q.arc(x + s * 0.45, base - s * 0.95, s * 0.5 - i, 0, 7); }, N.leaf[(t + k) % 3], '#d8e8a8', seed + 40 + t + k * 7, { fiber: 0.5 });
    }
  });
  for (let i = 0; i < 14; i++) {
    const x = r() * w, y = R(630) + r() * R(80), s = R(8 + r() * 6);
    shape(g, (q) => { q.beginPath(); q.arc(x, y, s, 0, 7); }, N.flower[i % 3], 'rgba(0,0,0,0)', seed + 80 + i, { stitchEdge: false, fiber: 0.05 });
    g.fillStyle = '#f2c443'; g.beginPath(); g.arc(x, y, s * 0.35, 0, 7); g.fill();
  }
  return c;
}

// 空：夕焼けから青空の帯、虹、浮かぶ島、気球、大きな雲、鳥
function sceneSky(w, h, seed) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, '#9fcdf0', 'rgba(0,0,0,0)', seed + 99, { stitchEdge: false, fiber: 2 });
  const bands = [['#9fcdf0', 0], ['#cfe3f2', 0.28], ['#f8dcb8', 0.5], ['#f4b996', 0.68]];
  bands.forEach(([col, p], k) => {
    const y0 = h * p, amp = R(12), ph = r() * 6;
    shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 12) q.lineTo(x, y0 + Math.sin(x / w * Math.PI * 3 + ph) * amp + i); q.lineTo(w + 10, h + 10); q.closePath(); }, col, '#fffaf0', seed + k, { stitchEdge: k > 0, fiber: 1.2 });
  });
  // 虹（太い帯を弧で）
  ['#e8836a', '#f2c443', '#8fc88a', '#6fa8d8', '#a98fd0'].forEach((col, k) => {
    shape(g, (q, i) => { q.beginPath(); q.arc(w * 0.72, R(560), R(300 - k * 22) - 0 - i * 0, Math.PI, 0); q.arc(w * 0.72, R(560), R(280 - k * 22), 0, Math.PI, true); q.closePath(); }, col, 'rgba(0,0,0,0)', seed + 20 + k, { stitchEdge: false, fiber: 0.4 });
  });
  // 浮かぶ島
  const island = (x, y, s, sd) => {
    shape(g, (q) => { q.beginPath(); q.moveTo(x - s, y); q.lineTo(x + s, y); q.lineTo(x + s * 0.5, y + s * 0.7); q.lineTo(x, y + s * 1.1); q.lineTo(x - s * 0.5, y + s * 0.7); q.closePath(); }, '#8a5a36', '#d8b45c', sd, { fiber: 0.3 });
    shape(g, (q, i) => { q.beginPath(); q.moveTo(x - s - R(4), y + R(4)); q.quadraticCurveTo(x, y - s * 0.55, x + s + R(4), y + R(4)); q.closePath(); }, '#6fa65a', '#d8e8a8', sd + 1, { fiber: 0.3 });
    shape(g, (q) => { q.beginPath(); q.arc(x - s * 0.3, y - s * 0.42, s * 0.22, 0, 7); }, '#3d7a48', '#bcd890', sd + 2, { stitchEdge: false, fiber: 0.1 });
  };
  island(w * 0.18, R(300), R(80), seed + 40); island(w * 0.46, R(250), R(52), seed + 44); island(w * 0.86, R(330), R(66), seed + 48);
  // 気球
  const balloon = (x, y, s, sd) => {
    ['#e8836a', '#f7eed9', '#e8836a'].forEach((col, k) => shape(g, (q) => { q.beginPath(); q.ellipse(x + (k - 1) * s * 0.34, y, s * (k === 1 ? 0.4 : 0.34), s * 0.9, 0, 0, 7); }, col, '#f7eed9', sd + k, { stitchEdge: k === 1, fiber: 0.15 }));
    shape(g, (q) => { q.beginPath(); q.rect(x - s * 0.2, y + s * 1.15, s * 0.4, s * 0.3); }, '#8a5a36', '#d8b45c', sd + 9, { stitchEdge: false, fiber: 0.05 });
    g.strokeStyle = '#3f2616'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - s * 0.3, y + s * 0.8); g.lineTo(x - s * 0.2, y + s * 1.15); g.moveTo(x + s * 0.3, y + s * 0.8); g.lineTo(x + s * 0.2, y + s * 1.15); g.stroke();
  };
  balloon(w * 0.3, R(160), R(46), seed + 60); balloon(w * 0.64, R(120), R(34), seed + 66);
  // 大きな雲（手前）
  [[w * 0.1, R(610), 2.4], [w * 0.4, R(650), 2.9], [w * 0.7, R(620), 2.5], [w * 0.95, R(660), 2.8], [w * 0.55, R(210), 1.2], [w * 0.05, R(150), 1.1]].forEach(([cx, cy, s], i) => cloudAt(g, cx, cy, s, R, seed + 80 + i));
  // 鳥
  g.strokeStyle = '#3f2616'; g.lineWidth = 2.5; g.lineCap = 'round';
  [[w * 0.5, R(110)], [w * 0.54, R(130)], [w * 0.8, R(80)]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x - 10, y); g.quadraticCurveTo(x - 5, y - 8, x, y); g.quadraticCurveTo(x + 5, y - 8, x + 10, y); g.stroke(); });
  return c;
}
// 歯車の輪郭（台形の歯）
function gearP(q, cx, cy, ro, ri, n, hole = 0) {
  q.beginPath();
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, d = Math.PI / n;
    [[ri, a - d * 0.62], [ro, a - d * 0.36], [ro, a + d * 0.36], [ri, a + d * 0.62]].forEach(([rr, t]) => q.lineTo(cx + rr * Math.cos(t), cy + rr * Math.sin(t)));
  }
  q.closePath();
  if (hole) { q.moveTo(cx + hole, cy); q.arc(cx, cy, hole, 0, Math.PI * 2, true); }
}
// 工房：暖色の壁、真鍮の大歯車、銅のパイプ、時計の文字盤、吊りランプ、振り子
function sceneWorkshop(w, h, seed) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, '#4a3228', 'rgba(0,0,0,0)', seed, { stitchEdge: false, fiber: 2.5 });
  // 壁の板（縦の継ぎ目）
  for (let x = 0; x < w; x += R(120)) { g.strokeStyle = 'rgba(20,10,5,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.setLineDash([8, 6]); g.strokeStyle = 'rgba(230,200,150,.28)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, 0); g.lineTo(x + 8, h); g.stroke(); g.setLineDash([]); }
  // 銅のパイプ
  const pipe = (x1, y1, x2, y2, wd, sd) => shape(g, (q) => { q.beginPath(); q.rect(Math.min(x1, x2) - wd / 2, Math.min(y1, y2) - wd / 2, Math.abs(x2 - x1) + wd, Math.abs(y2 - y1) + wd); }, '#b0643a', '#f0c8a0', sd, { fiber: 0.5 });
  pipe(0, R(90), w * 0.55, R(90), R(26), seed + 3); pipe(w * 0.55, R(90), w * 0.55, R(300), R(26), seed + 4); pipe(w * 0.8, R(420), w, R(420), R(22), seed + 5); pipe(w * 0.8, R(420), w * 0.8, h, R(22), seed + 6);
  // 大歯車
  [[w * 0.12, R(430), 150, '#c9a04a'], [w * 0.3, R(560), 90, '#b08a3a'], [w * 0.88, R(180), 120, '#d8b45c'], [w * 0.62, R(640), 110, '#c9a04a']].forEach(([cx, cy, rr, col], i) => {
    const ro = R(rr), ri = ro * 0.86, n = Math.round(rr / 7);
    shape(g, (q, k) => gearP(q, cx, cy, ro - k, ri - k, n, ro * 0.18), col, '#fff0c0', seed + 10 + i, { fiber: 0.6 });
    shape(g, (q) => { q.beginPath(); q.arc(cx, cy, ro * 0.42, 0, 7); q.moveTo(cx + ro * 0.2, cy); q.arc(cx, cy, ro * 0.2, 0, 7, true); }, '#9a7a30', '#f0d890', seed + 30 + i, { stitchEdge: false, fiber: 0.3 });
  });
  // 時計の文字盤
  const kx = w * 0.46, ky = R(300), kr = R(110);
  shape(g, (q, i) => { q.beginPath(); q.arc(kx, ky, kr - i, 0, 7); }, '#efe0bf', '#8a5a36', seed + 50);
  g.lineCap = 'round';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.strokeStyle = '#3f2616'; g.lineWidth = k % 3 === 0 ? 5 : 2.5; g.beginPath(); g.moveTo(kx + Math.cos(a) * kr * 0.78, ky + Math.sin(a) * kr * 0.78); g.lineTo(kx + Math.cos(a) * kr * 0.9, ky + Math.sin(a) * kr * 0.9); g.stroke(); }
  g.strokeStyle = '#3f2616'; g.lineWidth = 6; g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + kr * 0.45, ky - kr * 0.25); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx - kr * 0.1, ky - kr * 0.65); g.stroke();
  // 振り子
  g.strokeStyle = '#3f2616'; g.lineWidth = 3; g.beginPath(); g.moveTo(kx, ky + kr); g.lineTo(kx - R(20), ky + kr + R(190)); g.stroke();
  shape(g, (q) => { q.beginPath(); q.arc(kx - R(20), ky + kr + R(205), R(26), 0, 7); }, '#d8b45c', '#6b4428', seed + 52);
  // 吊りランプ（光のにじみつき）
  [[w * 0.2, R(150)], [w * 0.74, R(190)]].forEach(([x, y], i) => {
    const gr = g.createRadialGradient(x, y + R(40), 0, x, y + R(40), R(210)); gr.addColorStop(0, 'rgba(255,200,110,.55)'); gr.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gr; g.fillRect(x - R(220), y - R(170), R(440), R(440));
    g.strokeStyle = '#2a1a10'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke();
    shape(g, (q) => { q.beginPath(); q.moveTo(x - R(36), y + R(30)); q.lineTo(x - R(16), y); q.lineTo(x + R(16), y); q.lineTo(x + R(36), y + R(30)); q.closePath(); }, '#6b4428', '#f3d98e', seed + 60 + i, { fiber: 0.2 });
    shape(g, (q) => { q.beginPath(); q.arc(x, y + R(32), R(14), 0, 7); }, '#ffc56b', 'rgba(0,0,0,0)', seed + 62 + i, { stitchEdge: false, fiber: 0.05 });
  });
  // 床（作業台）
  shape(g, (q, i) => { q.beginPath(); q.rect(-4, R(670) + i, w + 8, h); }, '#6b4428', '#d8b45c', seed + 70, { fiber: 1 });
  return c;
}

// 砂漠：夕日、砂丘、遠くの遺跡、岩山、オアシスとヤシ、サボテン。storm=砂嵐で霞む暗いオレンジ
function sceneDesert(w, h, seed, storm) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  const skyA = storm ? '#7a4a30' : '#f2b97c', sand = storm ? ['#8a5a34', '#7a4c2c', '#6a4026'] : ['#e8c47a', '#dfae62', '#cf9650'];
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, skyA, 'rgba(0,0,0,0)', seed + 99, { stitchEdge: false, fiber: 2 });
  shape(g, (q) => { q.beginPath(); q.rect(0, h * 0.35, w, h); }, storm ? '#a06a3e' : '#f8d9a0', 'rgba(0,0,0,0)', seed + 98, { stitchEdge: false, fiber: 1.5 });
  // 夕日
  const sx = w * 0.78, sy = R(210);
  shape(g, (q, i) => { q.beginPath(); q.arc(sx, sy, R(70) - i, 0, 7); }, storm ? '#c8864a' : '#f2a05a', storm ? '#e8b080' : '#a85a28', seed + 1);
  shape(g, (q) => { q.beginPath(); q.arc(sx, sy, R(42), 0, 7); }, storm ? '#e0a060' : '#f8dd7a', '#a07814', seed + 2, { stitchEdge: false });
  // 遠くの遺跡（ピラミッドと柱）
  const ruin = storm ? '#8a5a3c' : '#c99a62';
  shape(g, (q) => { q.beginPath(); q.moveTo(w * 0.1, R(430)); q.lineTo(w * 0.22, R(300)); q.lineTo(w * 0.34, R(430)); q.closePath(); }, ruin, '#f3d9a8', seed + 3, { fiber: 0.5 });
  shape(g, (q) => { q.beginPath(); q.moveTo(w * 0.3, R(430)); q.lineTo(w * 0.36, R(350)); q.lineTo(w * 0.42, R(430)); q.closePath(); }, ruin, '#f3d9a8', seed + 4, { fiber: 0.5 });
  for (let k = 0; k < 4; k++) { const x = w * (0.5 + k * 0.045), hh = R(60 + (k % 2) * 28); shape(g, (q) => { q.beginPath(); q.rect(x, R(430) - hh, R(18), hh); }, ruin, '#f3d9a8', seed + 6 + k, { fiber: 0.4 }); }
  shape(g, (q) => { q.beginPath(); q.rect(w * 0.49, R(366), w * 0.19, R(10)); }, ruin, '#f3d9a8', seed + 11, { fiber: 0.4 });
  // 岩山（台形のメサ）
  [[w * 0.9, R(300), R(130), R(160)], [w * 0.62, R(350), R(90), R(110)]].forEach(([x, y, ww, hh], i) => shape(g, (q) => { q.beginPath(); q.moveTo(x - ww, y + hh); q.lineTo(x - ww * 0.7, y); q.lineTo(x + ww * 0.7, y); q.lineTo(x + ww, y + hh); q.closePath(); }, storm ? '#6e3f28' : '#b8603a', '#f0b890', seed + 20 + i, { fiber: 0.6 }));
  // 砂丘
  [[R(440), sand[0], 18], [R(520), sand[1], 24], [R(610), sand[2], 30]].forEach(([y0, col, amp], k) => {
    const ph = r() * 6;
    shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 12) q.lineTo(x, y0 + Math.sin(x / w * Math.PI * 2.4 + ph) * R(amp) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, col, '#fff0c8', seed + 30 + k, { fiber: 1.2 });
  });
  // オアシス（泉とヤシ）
  const ox = w * 0.2, oy = R(585);
  shape(g, (q) => { q.beginPath(); q.ellipse(ox, oy, R(92), R(20), 0, 0, 7); }, storm ? '#4a6a6a' : '#5bb4c4', '#e8f8f8', seed + 40, { fiber: 0.3 });
  const palm = (x, y, s, sd, lean) => {
    g.strokeStyle = '#6b4428'; g.lineWidth = R(9) * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.3, y - R(80) * s, x + lean, y - R(150) * s); g.stroke();
    g.setLineDash([6, 5]); g.strokeStyle = '#e8c890'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x + 3, y); g.quadraticCurveTo(x + lean * 0.3 + 3, y - R(80) * s, x + lean + 3, y - R(150) * s); g.stroke(); g.setLineDash([]);
    const tx = x + lean, ty = y - R(150) * s;
    for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.55, L = R(80) * s; shape(g, (q) => { q.beginPath(); q.moveTo(tx, ty); q.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6 - L * 0.3, tx + Math.cos(a) * L, ty + Math.sin(a) * L + L * 0.25); q.quadraticCurveTo(tx + Math.cos(a) * L * 0.5, ty + Math.sin(a) * L * 0.5 + 4, tx, ty); q.closePath(); }, storm ? '#4a6a40' : '#4f9a52', '#cfe8a0', sd + k, { fiber: 0.15 }); }
  };
  palm(ox - R(40), oy, 1, seed + 50, R(-30)); palm(ox + R(46), oy + R(4), 0.8, seed + 60, R(36));
  // サボテン
  const cactus = (x, y, s, sd) => {
    const col = storm ? '#4a6a48' : '#5a9a58';
    shape(g, (q) => { q.beginPath(); q.roundRect(x - R(12) * s, y - R(100) * s, R(24) * s, R(100) * s, R(12) * s); }, col, '#d8f0b0', sd, { fiber: 0.2 });
    shape(g, (q) => { q.beginPath(); q.roundRect(x - R(40) * s, y - R(70) * s, R(18) * s, R(44) * s, R(9) * s); }, col, '#d8f0b0', sd + 1, { fiber: 0.2 });
    shape(g, (q) => { q.beginPath(); q.roundRect(x + R(22) * s, y - R(80) * s, R(18) * s, R(40) * s, R(9) * s); }, col, '#d8f0b0', sd + 2, { fiber: 0.2 });
  };
  cactus(w * 0.5, R(640), 1, seed + 70); cactus(w * 0.88, R(660), 1.3, seed + 74); cactus(w * 0.05, R(650), 0.8, seed + 78);
  // 雲 / 砂ぼこり
  if (storm) { g.fillStyle = 'rgba(200,140,80,.28)'; for (let k = 0; k < 5; k++) g.fillRect(0, R(120 + k * 120), w, R(70)); g.strokeStyle = 'rgba(255,220,170,.5)'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([22, 14]); for (let k = 0; k < 9; k++) { const y = R(100 + r() * 540); g.beginPath(); g.moveTo(r() * w * 0.6, y); g.quadraticCurveTo(w * 0.5, y - R(20), w * (0.7 + r() * 0.3), y + R(10)); g.stroke(); } g.setLineDash([]); }
  else { cloudAt(g, w * 0.3, R(110), 0.9, R, seed + 80, '#fff4e0'); cloudAt(g, w * 0.6, R(70), 0.7, R, seed + 83, '#fff4e0'); }
  return c;
}

// 火山：噴火する山、溶岩の川、黒い岩、煙。night=赤黒い空と強い溶岩の光
function sceneVolcano(w, h, seed, night) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, night ? '#2a1014' : '#e08a5a', 'rgba(0,0,0,0)', seed + 99, { stitchEdge: false, fiber: 2 });
  shape(g, (q) => { q.beginPath(); q.rect(0, h * 0.4, w, h); }, night ? '#4a1a1a' : '#f0b070', 'rgba(0,0,0,0)', seed + 98, { stitchEdge: false, fiber: 1.5 });
  // 煙
  [[w * 0.62, R(90), 1.8], [w * 0.7, R(40), 1.4], [w * 0.2, R(120), 1.1]].forEach(([cx, cy, sc], i) => cloudAt(g, cx, cy, sc, R, seed + 3 + i, night ? '#5a3a3a' : '#7a6a64'));
  // 遠い山と噴火山
  const rock = night ? ['#3a1a1a', '#2a1010', '#1a0a0a'] : ['#8a5a4a', '#6a4038', '#4a2a28'];
  shape(g, (q) => { q.beginPath(); q.moveTo(-10, R(480)); q.lineTo(w * 0.12, R(330)); q.lineTo(w * 0.3, R(480)); q.closePath(); }, rock[0], night ? '#8a4030' : '#e8b898', seed + 4, { fiber: 0.5 });
  const vx = w * 0.64, vb = R(500);
  shape(g, (q) => { q.beginPath(); q.moveTo(vx - R(300), vb); q.lineTo(vx - R(55), R(250)); q.lineTo(vx + R(55), R(250)); q.lineTo(vx + R(300), vb); q.closePath(); }, rock[1], night ? '#a05030' : '#e8b898', seed + 5, { fiber: 0.5 });
  shape(g, (q) => { q.beginPath(); q.moveTo(vx - R(55), R(250)); q.lineTo(vx - R(30), R(268)); q.lineTo(vx, R(256)); q.lineTo(vx + R(30), R(268)); q.lineTo(vx + R(55), R(250)); q.closePath(); }, '#ff7a2a', '#ffe08a', seed + 6, { fiber: 0.2 });
  // 溶岩の流れ
  shape(g, (q) => { q.beginPath(); q.moveTo(vx - R(24), R(262)); q.quadraticCurveTo(vx - R(70), R(360), vx - R(40), vb); q.lineTo(vx - R(4), vb); q.quadraticCurveTo(vx - R(30), R(360), vx - R(6), R(262)); q.closePath(); }, '#ff6a20', '#ffe08a', seed + 7, { fiber: 0.2 });
  // 噴き上がる火の粒
  g.fillStyle = night ? '#ffb060' : '#ff8a3a';
  for (let k = 0; k < 16; k++) { const x = vx + (r() - 0.5) * R(160), y = R(120 + r() * 120); g.beginPath(); g.arc(x, y, R(3 + r() * 4), 0, 7); g.fill(); }
  if (night) { const gr = g.createRadialGradient(vx, R(260), 0, vx, R(260), R(380)); gr.addColorStop(0, 'rgba(255,120,50,.5)'); gr.addColorStop(1, 'rgba(255,120,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  // 黒い岩の丘
  [[R(540), rock[1], 20], [R(620), rock[2], 26]].forEach(([y0, col, amp], k) => {
    const ph = r() * 6;
    shape(g, (q, i) => { q.beginPath(); q.moveTo(-10, h + 10); for (let x = -10; x <= w + 10; x += 12) q.lineTo(x, y0 + Math.sin(x / w * Math.PI * 2.6 + ph) * R(amp) + i); q.lineTo(w + 10, h + 10); q.closePath(); }, col, night ? '#7a3a28' : '#d8a888', seed + 10 + k, { fiber: 1.2 });
  });
  // 溶岩の川
  shape(g, (q) => { q.beginPath(); q.moveTo(-10, R(660)); q.bezierCurveTo(w * 0.3, R(630), w * 0.6, R(700), w + 10, R(650)); q.lineTo(w + 10, R(700)); q.bezierCurveTo(w * 0.6, R(745), w * 0.3, R(680), -10, R(710)); q.closePath(); }, '#ff6a20', '#ffe08a', seed + 20, { fiber: 0.2 });
  // 尖った岩
  [[w * 0.08, R(640), 1], [w * 0.4, R(660), 0.8], [w * 0.92, R(650), 1.2]].forEach(([x, y, sc], i) => shape(g, (q) => { q.beginPath(); q.moveTo(x - R(30) * sc, y); q.lineTo(x - R(8) * sc, y - R(90) * sc); q.lineTo(x + R(10) * sc, y - R(60) * sc); q.lineTo(x + R(34) * sc, y); q.closePath(); }, rock[2], night ? '#8a4a30' : '#c89878', seed + 30 + i, { fiber: 0.4 }));
  return c;
}
// 遊園地：観覧車、メリーゴーランドの屋根、風船、旗。night=夜空と電飾
function sceneCarnival(w, h, seed, night) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), R = v => v * h / 720;
  shape(g, (q) => { q.beginPath(); q.rect(0, 0, w, h); }, night ? '#1a1440' : '#8fd0f0', 'rgba(0,0,0,0)', seed + 99, { stitchEdge: false, fiber: 2 });
  shape(g, (q) => { q.beginPath(); q.rect(0, h * 0.45, w, h); }, night ? '#3a2468' : '#c8ecf8', 'rgba(0,0,0,0)', seed + 98, { stitchEdge: false, fiber: 1.5 });
  if (night) { g.fillStyle = '#fff4c0'; for (let k = 0; k < 30; k++) { g.beginPath(); g.arc(r() * w, r() * h * 0.45, R(1 + r() * 2), 0, 7); g.fill(); } }
  else { cloudAt(g, w * 0.2, R(110), 1, R, seed + 3, '#ffffff'); cloudAt(g, w * 0.7, R(80), 0.8, R, seed + 5, '#ffffff'); }
  // 観覧車
  const fx = w * 0.7, fy = R(330), fr = R(190), cols = night ? ['#ff8ad0', '#7ad0ff', '#ffe060', '#a0ff90'] : ['#e8506a', '#4a90d8', '#f2c443', '#5ab86a'];
  g.strokeStyle = night ? '#e8d8ff' : '#6b4428'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(fx - R(80), R(600)); g.lineTo(fx, fy); g.lineTo(fx + R(80), R(600)); g.stroke();
  g.beginPath(); g.arc(fx, fy, fr, 0, 7); g.stroke(); g.beginPath(); g.arc(fx, fy, fr * 0.55, 0, 7); g.stroke();
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr); g.stroke();
    const gx = fx + Math.cos(a) * fr, gy = fy + Math.sin(a) * fr; shape(g, (q) => { q.beginPath(); q.roundRect(gx - R(16), gy, R(32), R(26), R(6)); }, cols[k % 4], '#fff8e0', seed + 10 + k, { fiber: 0.2 }); }
  shape(g, (q) => { q.beginPath(); q.arc(fx, fy, R(14), 0, 7); }, '#f2c443', '#6b4428', seed + 8, { stitchEdge: false });
  // メリーゴーランドの屋根
  const mx = w * 0.22, my = R(470);
  shape(g, (q) => { q.beginPath(); q.moveTo(mx - R(130), my); q.lineTo(mx, my - R(90)); q.lineTo(mx + R(130), my); q.closePath(); }, night ? '#c84a9a' : '#e8506a', '#fff0d0', seed + 40, { fiber: 0.4 });
  shape(g, (q) => { q.beginPath(); q.rect(mx - R(130), my, R(260), R(16)); }, '#f2c443', '#6b4428', seed + 41, { fiber: 0.3 });
  [-100, -34, 34, 100].forEach((dx, i) => shape(g, (q) => { q.beginPath(); q.rect(mx + R(dx) - R(7), my + R(16), R(14), R(110)); }, night ? '#e8d8ff' : '#f7eed9', '#b08a5a', seed + 44 + i, { fiber: 0.2 }));
  // 旗のガーランド
  for (let row = 0; row < 2; row++) { const y0 = R(60 + row * 40); for (let x = 0; x < w; x += R(54)) { shape(g, (q) => { q.beginPath(); q.moveTo(x, y0 + Math.sin(x / w * 6) * R(12)); q.lineTo(x + R(40), y0 + Math.sin((x + 40) / w * 6) * R(12)); q.lineTo(x + R(20), y0 + R(36) + Math.sin((x + 20) / w * 6) * R(12)); q.closePath(); }, cols[(x / R(54) + row) % 4 | 0], '#fff8e0', seed + 60 + x, { fiber: 0.15 }); } }
  // 風船
  [[w * 0.45, R(230), '#e8506a'], [w * 0.5, R(200), '#f2c443'], [w * 0.4, R(180), '#4a90d8']].forEach(([x, y, col], i) => { g.strokeStyle = '#6b4428'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + R(40)); g.lineTo(x + R(6), y + R(150)); g.stroke(); shape(g, (q) => { q.beginPath(); q.ellipse(x, y, R(28), R(36), 0, 0, 7); }, col, '#fff8e0', seed + 80 + i, { fiber: 0.2 }); });
  // 地面（市松）
  shape(g, (q) => { q.beginPath(); q.rect(-4, R(630), w + 8, h); }, night ? '#4a2a70' : '#f4a8c8', '#fff0d0', seed + 90, { fiber: 1 });
  for (let x = 0; x < w; x += R(70)) { g.fillStyle = night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.35)'; g.fillRect(x, R(630), R(35), h); }
  return c;
}
