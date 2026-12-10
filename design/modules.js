// design/modules.js — 海のコース（c11〜c20）を組み立てる部品（モジュール）。courses_w2.js が使う。
// モジュールは「左から来た床の続き」から始まるローカル座標（始点 (0,0)）の仕掛けのまとまりで、
// 終点は (len, dy)（次のモジュールの始点の床がここに続く）。どれも自動操縦で通過確認ずみ（tools/sim/scripts_w2.mjs に bot）。
// 並べ方：buildCourse(id, name, [['springUp', {h:3.1}], ['shuttleHop'], ...], { sign:'…', par:{…} })
import { G, W, lift, spring, seesaw, belt, crumble, hammer, cp, goal, sign, bolt, gold, bolts, shuttle, buoy, current, fan } from './course_kit.js?v=20261210g';

const fl = (x1, y1, x2, y2, n = 0) => [G(x1, y1, x2, y2), ...(n ? bolts(x1, y1, x2, y2, n) : [])];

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
  // バネ板（B）で高い段へ。h=3.1 は標準、power=9.7 なら h=4.0
  springUp: ({ h = 3.1, power = 8.5 } = {}) => ({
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
    parts: [G(0, 0, 5, 0), shuttle(6.2, 0, 6.2 + span, 0, 2.4, 1.2), G(6.2 + span + 1.2, 0, 6.2 + span + 9.2, 0),
      bolt(6.2 + span / 2, 1.4), ...bolts(6.2 + span + 3, 0, 6.2 + span + 8, 0, 3)],
  }),
  // 斜めに上がるシャトル（右上へ）
  shuttleDiag: ({ span = 6, rise = 2 } = {}) => ({
    len: 4 + span + 1.2 + 8, dy: rise,
    parts: [G(0, 0, 2.8, 0), shuttle(4, 0, 4 + span, rise, 2.4, 1.2), G(4 + span + 1.2, rise, 4 + span + 9.2, rise),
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
