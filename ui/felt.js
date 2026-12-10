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
};
// theme: 'forest'（既定）| 'sea' | 'mountain'
export function feltScene({ w = 1280, h = 720, seed = 5, theme = 'forest' } = {}) {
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
