// design/modules.js — 海のコース（c11〜c20）を組み立てる部品（モジュール）。courses_w2.js が使う。
// モジュールは「左から来た床の続き」から始まるローカル座標（始点 (0,0)）の仕掛けのまとまりで、
// 終点は (len, dy)（次のモジュールの始点の床がここに続く）。どれも自動操縦で通過確認ずみ（tools/sim/scripts_w2.mjs に bot）。
// 並べ方：buildCourse(id, name, [['springUp', {h:3.1}], ['shuttleHop'], ...], { sign:'…', par:{…} })
import { arc, G, W, lift, spring, seesaw, belt, crumble, hammer, cp, goal, sign, bolt, gold, bolts, shuttle, buoy, current, fan, bounce, ferry, ablift, magnet, tiltzone, geyser, lava } from './course_kit.js?v=20261216c';

const fl = (x1, y1, x2, y2, n = 0) => [G(x1, y1, x2, y2), ...(n ? bolts(x1, y1, x2, y2, n) : [])];


// ===== v7 塔（ジグザグ）と ジェットコースター =====
// zig：幅 T のなかを右→左→右…と折り返しながら、1段 H ずつ上る塔。risers は各段の上り口（段数 n=risers.length は偶数。出口は右上）
//  上り口の種類：ferry(自動の昇降台) / lift(A) / ablift(A+B) / spring(B) / bounce / wind(送風口) / bubble(泡の海流)。上り口は奇数段が右端・偶数段が左端
const RISER_W = { geyser: 2.6, ferry: 3.4, lift: 3.4, ablift: 3.2, spring: 2.2, bounce: 2.4, wind: 4.2, bubble: 4.2 };
export function zigGeom({ risers = ['lift', 'spring'], H = 4, T = 16 } = {}) {
  const n = risers.length, st = [];
  let entry = 0;
  for (let s = 0; s <= n; s++) {
    const right = s % 2 === 0, y = s * H, g = { s, right, y, entry };
    if (s < n) {
      const kind = risers[s], w = RISER_W[kind], xo = right ? T : 0, xi = right ? T - w : w;
      Object.assign(g, { kind, w, xo, xi, xc: right ? T - w / 2 : w / 2, far: kind === 'geyser' ? xo : xi });
      // 次の段の入り口：lift/ablift は内側の端、spring/bounce は内側へ 0.2、wind/bubble は風の柱へ 0.9 かぶせる
      const ins = right ? -1 : 1;   // 内側の向き
      g.nextEntry = kind === 'lift' || kind === 'ablift' || kind === 'ferry' || kind === 'geyser' ? xi : kind === 'wind' || kind === 'bubble' ? xi - ins * 0.9 : xi + ins * 0.2;
      // 風の柱では上の床が柱にかぶる（0.9）ぶん、いまの段の終わりは内側の端のまま
    } else g.far = T;
    st.push(g); entry = g.nextEntry ?? 0;
  }
  return st;
}

export function coasterGeom({ legs = 3, L = 30, waves = 2, SL = 36 } = {}) {
  const x0 = 9, xr = legs === 1 ? x0 + 4 + 16 * waves + 8 : x0 + L;
  return { x0, xr, xe: xr + SL, len: xr + SL + 22 };
}
export const MODS = {
  // ゆるい谷（ボルトを拾いながら転がる）
  valley: ({ d = 1.2, len = 22, n = 5 } = {}) => {
    const a = len * 0.3, b = len * 0.7;
    return { len, dy: 0, parts: [G(0, 0, a, -d), G(a, -d, b, -d), G(b, -d, len, 0), ...bolts(a * 0.4, -d * 0.4, b, -d, n)] };
  },
  // 平らな道（ボルトだけ）
  road: ({ len = 12, n = 4 } = {}) => ({ len, dy: 0, parts: fl(0, 0, len, 0, n) }),
  // リフト（A を押している間だけ上がる）
  liftUp: ({ dy = 3.8, speed = 1.6 } = {}) => ({
    len: 12.25, dy,
    parts: [lift(0, 0, 4.2, 0, 0, dy, speed), W(4.35, 0, 1.2), bolt(2.1, 1.8), bolt(2.1, dy - 0.8),
      G(4.25, dy, 12.25, dy), ...bolts(6, dy, 11.5, dy, 3)],
  }),
  // バネ板（B）で高い段へ。power は段 h にくらべて余裕をもたせる（傾きの追従が遅くても壁を越えられる）
  springUp: ({ h = 3.1, power = h > 3.5 ? 10.6 : 9.7 } = {}) => ({
    len: 18.2, dy: h,
    parts: [G(0, 0, 8, 0), ...bolts(1.5, 0, 7, 0, 3), spring(9.1, 0, 2.2, power), W(10.2, 0, h), bolt(9.1, 2.0), bolt(9.9, h + 0.6),
      G(10.2, h, 18.2, h), ...bolts(12, h, 17, h, 3)],
  }),
  // 送風口で段の上へ（c2 と同じ形）
  fanUp: () => ({
    len: 14.4, dy: 3.4,
    parts: [G(0, 0, 8.3, 0), W(8.3, 0, 3.4), fan(6.1, 0, 4.2, 5.4, 0, 11.5), ...bolts(1.5, 0, 5, 0, 2), bolt(6.1, 2.2), bolt(6.1, 4.0),
      G(7.4, 3.4, 14.4, 3.4), ...bolts(9, 3.4, 13.5, 3.4, 2)],
  }),
  // 泡の海流エレベーター（上向きの海流で段の上へ）
  bubbleUp: () => ({
    len: 14.4, dy: 3.4,
    parts: [G(0, 0, 8.3, 0), W(8.3, 0, 3.4), current(6.1, 0, 4.2, 5.4, 0, 11.5), ...bolts(1.5, 0, 5, 0, 2), bolt(6.1, 2.2), bolt(6.1, 4.0),
      G(7.4, 3.4, 14.4, 3.4), ...bolts(9, 3.4, 13.5, 3.4, 2)],
  }),
  // シーソー2連（少し下る）
  seesaws: () => ({
    len: 20, dy: -0.9,
    parts: [seesaw(3.1, 0, 6, 0.18), G(6.15, -0.54, 6.85, -0.54), seesaw(9.95, -0.54, 6, 0.18), G(13, -1.08, 14.6, -0.9), G(14.6, -0.9, 20, -0.9),
      bolt(3.1, 1.1), bolt(9.95, 0.6), ...bolts(15.5, -0.9, 19, -0.9, 2)],
  }),
  // 逆向きのコンベア
  belt: ({ speed = -1.8 } = {}) => ({
    len: 14, dy: 0,
    parts: [belt(0, 0, 8, 0, speed), G(8, 0, 14, 0), ...bolts(1, 0, 7, 0, 3), ...bolts(9, 0, 13, 0, 2)],
  }),
  // 崩れる板の橋（止まると落ちる）
  crumbleRun: () => ({
    len: 14, dy: 0,
    parts: [G(0, 0, 4, 0), crumble(4, 0, 5.2, 0), crumble(5.2, 0, 6.4, 0), crumble(6.4, 0, 7.6, 0), crumble(7.6, 0, 8.8, 0), G(8.8, 0, 14, 0),
      ...bolts(5, 0, 8, 0, 2), ...bolts(10, 0, 13, 0, 2)],
  }),
  // 振り子ハンマーの下をタイミングよく
  hammerBridge: ({ period = 4.0, amp = 1.35 } = {}) => ({
    len: 16, dy: 0,
    parts: [G(0, 0, 16, 0), hammer(8, 4.7, 3, amp, period), ...bolts(2, 0, 5, 0, 2), ...bolts(11, 0, 15, 0, 3)],
  }),
  // シャトル（A を押している間、横へゆっくり動く足場）で水路をわたる
  shuttleHop: ({ span = 6 } = {}) => ({
    len: 6.2 + span + 1.2 + 8, dy: 0,
    parts: [G(0, 0, 5.2, 0), shuttle(6.2, 0, 6.2 + span, 0, 2.4, 1.2), G(6.2 + span + 1.2, 0, 6.2 + span + 9.2, 0),
      bolt(6.2 + span / 2, 1.4), ...bolts(6.2 + span + 3, 0, 6.2 + span + 8, 0, 3)],
  }),
  // 斜めに上がるシャトル（右上へ）
  shuttleDiag: ({ span = 6, rise = 2 } = {}) => ({
    len: 4 + span + 1.2 + 8, dy: rise,
    parts: [G(0, 0, 3.0, 0), shuttle(4, 0, 4 + span, rise, 2.4, 1.2), G(4 + span + 1.2, rise, 4 + span + 9.2, rise),
      bolt(4 + span / 2, rise / 2 + 1.4), ...bolts(4 + span + 3, rise, 4 + span + 8, rise, 3)],
  }),
  // 波に揺れる浮き台をつなぐ
  buoyRow: ({ n = 4, bob = 0.1, sink = 0.2 } = {}) => {
    const parts = [G(0, 0, 1.6, 0)];
    for (let i = 0; i < n; i++) parts.push({ ...buoy(+(3.1 + 3.6 * i).toFixed(2), 0, 3, sink, bob, 3.4), phase: 0 }, bolt(+(3.1 + 3.6 * i).toFixed(2), 1.3));
    const e = 1.6 + 3.6 * n - 0.3;
    parts.push(G(+e.toFixed(2), -0.3, +(e + 1.2).toFixed(2), 0), G(+(e + 1.2).toFixed(2), 0, +(e + 6).toFixed(2), 0), ...bolts(e + 2, 0, e + 5, 0, 2));
    return { len: +(e + 6).toFixed(2), dy: 0, parts };
  },
  // 向かい潮の中を進む（逆に傾け続ける）
  currentHead: ({ fx = -3.2, len = 24 } = {}) => ({
    len, dy: 0,
    parts: [G(0, 0, len, 0), current(len / 2, 0, len - 10, 2.4, fx, 0), ...bolts(3, 0, len - 3, 0, 6)],
  }),
  // 追い潮（勢いがつくので、止まる位置に注意）→ 短い橋の先の壁で受ける
  currentTail: ({ fx = 3.2, len = 24 } = {}) => ({
    len, dy: 0,
    parts: [G(0, 0, len, 0), current(len / 2, 0, len - 10, 2.4, fx, 0), ...bolts(3, 0, len - 3, 0, 6)],
  }),

  // ===== 裏ステージ用の「詰め込み」部品（床を短く、ギミックを重ねる）=====
  // ベルトの上に振り子ハンマー
  hbelt: ({ period = 4.0, amp = 1.35, speed = -1.6 } = {}) => ({
    len: 14, dy: 0,
    parts: [G(0, 0, 3, 0), belt(3, 0, 11, 0, speed), G(11, 0, 14, 0), hammer(7, 4.7, 3, amp, period), ...bolts(1, 0, 2.5, 0, 1), ...bolts(4, 0, 10, 0, 3), bolt(12.5, 0)],
  }),
  // 崩れる足場の上に振り子ハンマー
  hcrumble: ({ period = 4.0, amp = 1.35 } = {}) => ({
    len: 13.5, dy: 0,
    parts: [G(0, 0, 3, 0), crumble(3, 0, 4.2, 0), crumble(4.2, 0, 5.4, 0), crumble(5.4, 0, 6.6, 0), crumble(6.6, 0, 7.8, 0), G(7.8, 0, 13.5, 0),
      hammer(5.4, 4.7, 3, amp, period), ...bolts(4, 0, 7.5, 0, 2), ...bolts(9.5, 0, 12.5, 0, 2)],
  }),
  // ハンマーの下をくぐってバネ板へ
  hspring: ({ h = 3.1, power = h > 3.5 ? 10.6 : 9.7, period = 4.0, amp = 1.35 } = {}) => ({
    len: 19.2, dy: h,
    parts: [G(0, 0, 12, 0), hammer(7.8, 4.7, 3, amp, period), spring(12.1, 0, 2.2, power), W(13.2, 0, h), bolt(12.1, 2.0), bolt(12.9, h + 0.6),
      G(13.2, h, 19.2, h), ...bolts(1, 0, 5, 0, 2), ...bolts(15, h, 18.5, h, 2)],
  }),
  // シーソーから崩れる足場へ
  scrumble: () => ({
    len: 14.3, dy: -0.54,
    parts: [G(0, 0, 1.2, 0), seesaw(3.1, 0, 6, 0.18), G(6.15, -0.54, 6.85, -0.54), crumble(6.85, -0.54, 8.05, -0.54), crumble(8.05, -0.54, 9.25, -0.54), crumble(9.25, -0.54, 10.45, -0.54),
      G(10.45, -0.54, 14.3, -0.54), bolt(3.1, 1.1), ...bolts(7, -0.54, 10, -0.54, 2), ...bolts(11.5, -0.54, 13.8, -0.54, 2)],
  }),
  // リフトで上がった先にハンマー
  liftHammer: ({ dy = 3.8, speed = 1.6, period = 4.0, amp = 1.35 } = {}) => ({
    len: 12.25, dy,
    parts: [lift(0, 0, 4.2, 0, 0, dy, speed), W(4.35, 0, 1.2), bolt(2.1, 1.8), bolt(2.1, dy - 0.8), G(4.25, dy, 12.25, dy),
      hammer(8.2, dy + 4.7, 3, amp, period), ...bolts(5, dy, 7, dy, 1), ...bolts(10, dy, 11.5, dy, 2)],
  }),
  // 送風口で上がった先がベルト
  fanBelt: ({ speed = -1.6 } = {}) => ({
    len: 14.4, dy: 3.4,
    parts: [G(0, 0, 6.3, 0), W(6.3, 0, 3.4), fan(4.1, 0, 4.2, 5.4, 0, 11.5), bolt(4.1, 2.2), bolt(4.1, 4.0), bolt(1.5, 0),
      belt(5.4, 3.4, 10.4, 3.4, speed), G(10.4, 3.4, 14.4, 3.4), ...bolts(6, 3.4, 10, 3.4, 2), bolt(12, 3.4)],
  }),
  // シャトルを降りたら崩れる足場
  shuttleCrumble: ({ span = 6 } = {}) => {
    const e = 6.2 + span + 1.2;
    return { len: e + 9, dy: 0,
      parts: [G(0, 0, 5.2, 0), shuttle(6.2, 0, 6.2 + span, 0, 2.4, 1.2), crumble(e, 0, e + 1.2, 0), crumble(e + 1.2, 0, e + 2.4, 0), crumble(e + 2.4, 0, e + 3.6, 0), crumble(e + 3.6, 0, e + 4.8, 0),
        G(e + 4.8, 0, e + 9, 0), bolt(6.2 + span / 2, 1.4), ...bolts(e + 1, 0, e + 4, 0, 2), bolt(e + 6.5, 0)] };
  },
  // シャトルを降りたら浮き台
  shuttleBuoy: ({ span = 6, n = 2 } = {}) => {
    const e = 6.2 + span + 1.2, parts = [G(0, 0, 5.2, 0), shuttle(6.2, 0, 6.2 + span, 0, 2.4, 1.2), bolt(6.2 + span / 2, 1.4)];
    for (let i = 0; i < n; i++) { const x = +(e + 1.5 + 3.6 * i).toFixed(2); parts.push({ ...buoy(x, 0, 3, 0.2, 0.1, 3.4), phase: 0 }, bolt(x, 1.3)); }
    const f = +(e + 3.6 * n).toFixed(2);
    parts.push(G(f - 0.3, -0.3, f + 0.9, 0), G(f + 0.9, 0, f + 5.9, 0), ...bolts(f + 2, 0, f + 5, 0, 2));
    return { len: +(f + 5.9).toFixed(2), dy: 0, parts };
  },
  // 浮き台の上にハンマー
  buoyHammer: ({ period = 4.0, amp = 1.35 } = {}) => {
    const parts = [G(0, 0, 1.6, 0)];
    for (let i = 0; i < 3; i++) parts.push({ ...buoy(+(3.1 + 3.6 * i).toFixed(2), 0, 3, 0.2, 0.1, 3.4), phase: 0 }, bolt(+(3.1 + 3.6 * i).toFixed(2), 1.3));
    parts.push(hammer(6.7, 4.7, 3, amp, period), G(10.4, -0.3, 11.6, 0), G(11.6, 0, 15.6, 0), ...bolts(12.5, 0, 15, 0, 2));
    return { len: 15.6, dy: 0, parts };
  },
  // 向かい潮の中の浮き台
  currentBuoy: ({ fx = -2.6, n = 3 } = {}) => {
    const parts = [G(0, 0, 1.6, 0)];
    for (let i = 0; i < n; i++) parts.push({ ...buoy(+(3.1 + 3.6 * i).toFixed(2), 0, 3, 0.2, 0.1, 3.4), phase: 0 }, bolt(+(3.1 + 3.6 * i).toFixed(2), 1.3));
    const e = 1.6 + 3.6 * n - 0.3;
    parts.push(current(+((1.6 + e + 0.5) / 2).toFixed(2), 0, +(e - 1.1).toFixed(2), 2.4, fx, 0), G(+e.toFixed(2), -0.3, +(e + 1.2).toFixed(2), 0), G(+(e + 1.2).toFixed(2), 0, +(e + 5).toFixed(2), 0), bolt(+(e + 3).toFixed(2), 0));
    return { len: +(e + 5).toFixed(2), dy: 0, parts };
  },

  // ===== v5 空（c31〜c40）の部品 =====
  // 雲のトランポリンで段の上へ（B ボタン不要。助走をつけて乗ると自動で跳ねる）
  bounceUp: ({ h = 3.1, power = h > 3.5 ? 16.5 : 14.5 } = {}) => ({
    len: 15.4, dy: h,
    parts: [G(0, 0, 8, 0), bounce(7.4, 0, 2.4, power), W(8.7, 0, h), bolt(7.4, 2.4), bolt(8.0, h + 0.8), G(8.7, h, 15.4, h), ...bolts(1, 0, 5, 0, 2), ...bolts(10.5, h, 14.5, h, 2)],
  }),
  // 雲の階段：跳ねながら上へ（n 個、段差 rise）
  cloudStairs: ({ n = 3, rise = 3, gap = 5 } = {}) => {
    const power = +(Math.sqrt(20 * (rise + 1.3)) / 0.63).toFixed(2), parts = [G(0, 0, 4, 0)];   // 雲が与える初速は power の約0.63倍
    for (let i = 0; i < n; i++) { const x = 5.5 + gap * i, y = rise * i; parts.push(bounce(+x.toFixed(2), +y.toFixed(2), 2.4, power), bolt(+(x + 2.5).toFixed(2), +(y + rise + 1.2).toFixed(2))); }
    const xe = 5.5 + gap * n, ye = rise * n;
    parts.push(G(+(xe - 1.0).toFixed(2), ye, +(xe + 6).toFixed(2), ye), ...bolts(xe + 1, ye, xe + 5, ye, 2), ...bolts(0.5, 0, 3.5, 0, 2));
    return { len: +(xe + 6).toFixed(2), dy: ye, parts };
  },
  // 自動で往復する足場で谷をわたる（ボタンなし。端で止まるときに乗りうつる）
  ferryHop: ({ span = 6 } = {}) => ({
    len: 6.2 + span + 1.2 + 8, dy: 0,
    parts: [G(0, 0, 5.2, 0), ferry(6.2, 0, 6.2 + span, 0, 2.4, 1.0, 1.0), G(6.2 + span + 1.2, 0, 6.2 + span + 9.2, 0),
      bolt(6.2 + span / 2, 1.4), ...bolts(6.2 + span + 3, 0, 6.2 + span + 8, 0, 3), ...bolts(1, 0, 4.5, 0, 2)],
  }),
  // 斜めに上がる自動往復足場
  ferryDiag: ({ span = 6, rise = 2.5 } = {}) => ({
    len: 7 + span + 1.2 + 8, dy: rise,
    parts: [G(0, 0, 6.4, 0), ferry(7, 0, 7 + span, rise, 2.4, 1.0, 1.0), G(7 + span + 1.2, rise, 7 + span + 9.2, rise),
      bolt(7 + span / 2, rise / 2 + 1.4), ...bolts(7 + span + 3, rise, 7 + span + 8, rise, 3), ...bolts(0.5, 0, 5, 0, 2)],
  }),
  // ハンマーの下をくぐって雲のトランポリンへ
  hbounce: ({ h = 3.1, power = h > 3.5 ? 16.5 : 14.5, period = 4.0, amp = 1.35 } = {}) => ({
    len: 19.4, dy: h,
    parts: [G(0, 0, 12, 0), hammer(7.4, 4.7, 3, amp, period), bounce(11.4, 0, 2.4, power), W(12.7, 0, h), bolt(11.4, 2.4), bolt(12.0, h + 0.8), G(12.7, h, 19.4, h), ...bolts(1, 0, 5, 0, 2), ...bolts(14.5, h, 18.5, h, 2)],
  }),
  // 自動往復の足場を降りたら崩れる足場
  ferryCrumble: ({ span = 6 } = {}) => {
    const e = 6.2 + span + 1.2;
    return { len: e + 9, dy: 0,
      parts: [G(0, 0, 5.2, 0), ferry(6.2, 0, 6.2 + span, 0, 2.4, 1.0, 1.0), crumble(e, 0, e + 1.2, 0), crumble(e + 1.2, 0, e + 2.4, 0), crumble(e + 2.4, 0, e + 3.6, 0), crumble(e + 3.6, 0, e + 4.8, 0),
        G(e + 4.8, 0, e + 9, 0), bolt(6.2 + span / 2, 1.4), ...bolts(e + 1, 0, e + 4, 0, 2), bolt(e + 6.5, 0)] };
  },

  // ===== v7 塔 =====
  zig: (o = {}) => {
    const { risers = ['lift', 'spring'], H = 4, T = 16 } = o, n = risers.length;
    if (n % 2) throw new Error('zig: risers は偶数');
    const sp = H > 3.5 ? 10.6 : 9.7, bp = H > 3.5 ? 16.5 : 14.5, parts = [];
    const f2 = (v) => +v.toFixed(3);
    for (const g of zigGeom(o)) {
      const { y, right, entry, far } = g, lo = Math.min(entry, far), hi = Math.max(entry, far);
      if (hi - lo > 0.3) parts.push(G(f2(lo), y, f2(hi), y));
      const mid = (lo + hi) / 2, nb = hi - lo > 6 ? 3 : 2;
      if (hi - lo > 3) parts.push(...bolts(f2(lo + 1), y, f2(hi - 1), y, nb));
      if (g.s >= risers.length) continue;
      const { kind, xo, xi, xc, w } = g, o2 = right ? 0.15 : -0.15;
      if (kind === 'lift') parts.push(lift(f2(Math.min(xi, xo)), y, f2(Math.max(xi, xo)), y, 0, H, 1.6), W(f2(xo + o2), y, f2(y + H + 1.6)));
      else if (kind === 'geyser') parts.push(geyser(f2(xo + (right ? -1.3 : 1.3)), y, 1.8, H + 4, 7, (g.s % 3) / 3, 12.8, 1.6), W(f2(xo), y, f2(y + H + 0.2)), bolt(f2(xo + (right ? -1.3 : 1.3)), y + 2.2));
      else if (kind === 'ferry') parts.push(ferry(f2(xc), y, f2(xc), y + H, w, 1.2, 2.5), W(f2(xo + o2), y, f2(y + H + 1.6)));
      else if (kind === 'ablift') parts.push(ablift(f2(xc), y, f2(xc), y + H, w, 1.2), W(f2(xo + o2), y, f2(y + H + 1.6)));
      else if (kind === 'spring') parts.push(spring(f2(xc), y, w, sp), W(f2(xo), y, f2(y + H + 0.2)), bolt(f2(xc), y + 2.0));
      else if (kind === 'bounce') parts.push(bounce(f2(xc), y, w, bp), W(f2(xo), y, f2(y + H + 1.6)), bolt(f2(xc), y + 2.4));
      else if (kind === 'wind') parts.push(fan(f2(xc), y, w, H + 1.8, 0, 11.5), W(f2(xo), y, f2(y + H)), bolt(f2(xc), y + 2.2), bolt(f2(xc), y + 4.0));
      else if (kind === 'bubble') parts.push(current(f2(xc), y, w, H + 1.8, 0, 11.5), W(f2(xo), y, f2(y + H)), bolt(f2(xc), y + 2.2), bolt(f2(xc), y + 4.0));
    }
    return { len: T, dy: n * H, parts };
  },

  // ===== v7 ジェットコースター（c8 と同じ作り：上下の車輪のあいだにレールを通す。区間だけ傾き 90°）=====
  // legs=3：右へ → ヘアピン（さかさ）→ 左へ → ヘアピン → 右へ → 長い下り。legs=1：波うつレール（waves 回の山と谷）→ 下り。
  // 入口の床で 6m 以上助走（tiltzone の前 6m でなめらかに傾きの最大角が上がる）。出口の床 22m でブレーキ
  coaster: ({ legs = 3, L = 30, waves = 2, amp = 3, SL = 36 } = {}) => {
    const { x0, xr, xe } = coasterGeom({ legs, L, waves, SL }), R = 3, y1 = 1.1, parts = [G(0, 0, 14, 0), ...bolts(2, 0, 7, 0, 2)];
    const rail = [G(x0, 1.0, x0 + 4, y1)];
    const bo = [];
    const hy = (k) => +(y1 + k * R - 0.6).toFixed(2);      // 車の中心（レールの 0.6 下）
    if (legs === 3) {
      rail.push(G(x0 + 4, y1, xr, y1), ...arc(xr, y1 + R, R, -90, 90),
        G(xr, y1 + 2 * R, x0, y1 + 2 * R), ...arc(x0, y1 + 3 * R, R, 270, 90, -5),
        G(x0, y1 + 4 * R, xr, y1 + 4 * R), G(xr, y1 + 4 * R, xr + SL, y1));
      for (let x = x0 + 8; x <= xr - 4; x += 7) bo.push(bolt(x, 0.8));
      for (let x = xr - 4; x >= x0 + 4; x -= 7) bo.push(bolt(x, +(y1 + 2 * R + 0.4).toFixed(2)));
      for (let x = x0 + 4; x <= xr - 4; x += 7) bo.push(bolt(x, hy(4)));
    } else {
      // 波うつレール：なめらかな山と谷（なみ長 16m、高さ amp）を waves 回。（ループは、レールが自分の車体をつらぬくので置かない）
      let x = x0 + 4;
      for (let i = 0; i < waves; i++) {
        const n = 16;
        for (let k = 0; k < n; k++) {
          const xa = x + k, xb = x + k + 1, ya = y1 + amp * (1 - Math.cos(2 * Math.PI * k / n)) / 2, yb = y1 + amp * (1 - Math.cos(2 * Math.PI * (k + 1) / n)) / 2;
          rail.push(G(+xa.toFixed(3), +ya.toFixed(3), +xb.toFixed(3), +yb.toFixed(3)));
        }
        bo.push(bolt(x + 8, +(y1 + amp - 0.6).toFixed(2)), bolt(x + 3, +(y1 + amp * 0.15 - 0.4).toFixed(2)));
        x += n;
      }
      if (xr > x) rail.push(G(x, y1, xr, y1));
      for (let bx = x + 6; bx < xr - 2; bx += 7) bo.push(bolt(bx, 0.8));
      rail.push(G(Math.max(x, xr), y1, Math.max(x, xr) + SL, y1));
    }
    parts.push(...rail, ...bo, G(xe - 3, 0, xe + 22, 0), tiltzone(x0, xe, 90));
    return { len: xe + 22, dy: 0, parts, _coaster: { x0, xe } };
  },

  // ===== v8 火山（c61〜c70）=====
  // 間欠泉で段の上へ：噴き出し口の上で噴出を待ち、吹き上げられて右の段へ。P=噴出の周期、power は段の高さ H にあわせる
  geyserUp: ({ H = 4, period = 7, power = 9.8 + (-1.28 + Math.sqrt(1.64 + 0.5224 * (H + 1))) / 0.2612 } = {}) => ({
    len: 15.4, dy: H,
    parts: [G(0, 0, 9, 0), geyser(6.4, 0, 1.8, H + 4, period, 0, power, 1.6), W(8.3, 0, H + 0.2), G(8.3, H, 15.4, H), ...bolts(1.5, 0, 5, 0, 2), bolt(6.4, H * 0.55), ...bolts(10.5, H, 14.5, H, 2)],
  }),
  // 溶岩の上の床：溶岩の海が周期的に床の高さまで上がってくる。引いた間に走りぬける（lv=海面の中心、amp=振れ幅）
  lavaRun: ({ len = 12, period = 11, amp = 1.2, base = -0.2 } = {}) => ({
    len: len + 8, dy: 0,
    parts: [G(0, 0, 4, 0), G(4, 0, len + 4, 0), lava(7, len + 1, base, amp, period, 0), G(len + 4, 0, len + 8, 0), ...bolts(6, 0, len + 2, 0, 3)],
  }),
  // 溶岩の上の崩れる足場：渡るうちに足場が落ち、海面が上下する
  lavaCrumble: ({ n = 4, period = 11, amp = 1.2, base = -0.2 } = {}) => ({
    len: 5 + n * 1.2 + 5, dy: 0,
    parts: [G(0, 0, 5, 0), ...Array.from({ length: n }, (_, i) => crumble(5 + i * 1.2, 0, 5 + (i + 1) * 1.2, 0)), G(5 + n * 1.2, 0, 10 + n * 1.2, 0), lava(7, 3 + n * 1.2, base, amp, period, 0), ...bolts(1, 0, 4, 0, 2), ...bolts(5.6, 0, 4.4 + n * 1.2, 0, 2)],
  }),

  // ===== v6 砂漠（c51〜c60）：A+B を同時に押すギミック =====
  // ABリフトで谷をわたる（A と B を両方押している間だけ進む。片方を離すと始点へ戻る）
  abHop: ({ span = 6 } = {}) => ({
    len: 7.2 + span + 1.2 + 8, dy: 0,
    parts: [G(0, 0, 6.2, 0), ablift(7.2, 0, 7.2 + span, 0, 2.4, 1.2), G(7.2 + span + 1.2, 0, 7.2 + span + 9.2, 0),
      bolt(7.2 + span / 2, 1.4), ...bolts(7.2 + span + 3, 0, 7.2 + span + 8, 0, 3), ...bolts(1, 0, 5, 0, 2)],
  }),
  // 斜めに上がる ABリフト
  abDiag: ({ span = 6, rise = 3 } = {}) => ({
    len: 7 + span + 1.2 + 8, dy: rise,
    parts: [G(0, 0, 6.4, 0), ablift(7, 0, 7 + span, rise, 2.4, 1.2), G(7 + span + 1.2, rise, 7 + span + 9.2, rise),
      bolt(7 + span / 2, rise / 2 + 1.4), ...bolts(7 + span + 3, rise, 7 + span + 8, rise, 3), ...bolts(0.5, 0, 5, 0, 2)],
  }),

  // 磁石レールで壁をのぼる（A+B を押している間だけ吸いつく）。床 → 内側の円弧 → 壁 → 外側の円弧 → 上の床
  magnetWall: ({ H = 2 } = {}) => {
    const mg = (segs) => segs.map((g) => magnet(g.x1, g.y1, g.x2, g.y2));
    return { len: 17, dy: 6 + H,
      parts: [G(0, 0, 4, 0), ...mg(arc(4, 3, 3, -90, 0, 10)), magnet(7, 3, 7, 3 + H), ...mg(arc(10, 3 + H, 3, 180, 90, -10)), G(10, 6 + H, 17, 6 + H),
        bolt(2, 0.9), bolt(5.2, 1.0), bolt(6.2, 2.2), bolt(7.9, 3 + H / 2 + 0.2), bolt(9.0, 4 + H + 0.8), ...bolts(11.5, 6 + H, 16, 6 + H, 2)] };
  },
};

// 組み立て。ローカル座標のモジュールを順に平行移動してつなぎ、最後にゴールをおく
export function buildCourse(id, name, seq, { signText, par, theme = 'sea', world = 2, spawnFloor = 6, extra = {}, endLen = 12, goldAt = -1 } = {}) {
  const parts = [W(-2, 0, 3.2), G(-2, 0, spawnFloor, 0)];
  if (signText) parts.push(sign(4.5, 0, signText));
  const seg = [], counts = {};
  let ox = spawnFloor, oy = 0, idx = 0;
  for (const [mod, opts = {}] of seq) {
    const m = MODS[mod](opts);
    if (idx === goldAt) {                                   // 金の歯車：その区間でいちばん高いボルトを置きかえる（空中のボルト＝少し冒険した場所）
      let hi = null; for (const p of m.parts) if (p.type === 'bolt' && (!hi || p.y > hi.y)) hi = p;
      if (hi) { hi.type = 'goldgear'; }
    }
    seg.push({ mod, opts, dx: ox, dy: oy, counts: { ...counts } });
    for (const p of m.parts) {
      const q = { ...p };
      for (const k of ['x', 'x1', 'x2']) if (q[k] != null) q[k] = +(q[k] + ox).toFixed(3);
      for (const k of ['y', 'y1', 'y2']) if (q[k] != null) q[k] = +(q[k] + oy).toFixed(3);
      parts.push(q); counts[q.type] = (counts[q.type] || 0) + 1;
    }
    ox = +(ox + m.len).toFixed(3); oy = +(oy + m.dy).toFixed(3);
    // 2区間ごとに中継点（谷のあとは斜面なので置かない）
    if (++idx % 2 === 0 && mod !== 'valley') { parts.push(cp(+(ox - 1.5).toFixed(2), oy)); counts.checkpoint = (counts.checkpoint || 0) + 1; }
  }
  parts.push(G(ox, oy, ox + endLen, oy), W(ox + endLen, oy, oy + 11.5), ...bolts(ox + 1, oy, ox + 5, oy, 2), goal(+(ox + endLen - 3).toFixed(2), oy));
  const minY = Math.min(...parts.flatMap((p) => [p.y, p.y1, p.y2].filter((v) => v != null)));
  return { id, name, world, theme, killY: Math.floor(minY - 8), spawn: { x: 1.5, y: 0 }, parts, _seg: seg, par, ...extra };
}
