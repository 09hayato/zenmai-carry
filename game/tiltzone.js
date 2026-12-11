// 傾きの最大角（度）の決め方。コース既定 course.maxTilt（既定26）と、区間 {type:'tiltzone', x1, x2, maxTilt}。
// 区間の前後 RAMP_X m でなめらかに（smoothstep）変わり、さらに変化の速さを SLEW_DEG °/秒 に制限する。
// ゲーム本体（main.js）と tools/sim/sim.mjs が同じ関数を使う。
export const DEFAULT_MAX_TILT = 26;
export const PHYS_GAIN = 1.3;       // 重力の傾き＝見た目の角度×この倍（最大角が大きいほど1に近づく）
export const RAMP_X = 6, SLEW_DEG = 40;
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export function zonesOf(course) {
  return (course.parts || []).filter(p => p.type === 'tiltzone').map(p => ({ x1: Math.min(p.x1, p.x2), x2: Math.max(p.x1, p.x2), max: p.maxTilt ?? 90 }));
}
export function baseMax(course) { return course.maxTilt ?? DEFAULT_MAX_TILT; }
// 台車の x での目標の最大角（度）
export function targetMax(course, zones, x) {
  const base = baseMax(course);
  let t = base;
  for (const z of zones) {
    const w = x < z.x1 ? smooth(1 - (z.x1 - x) / RAMP_X) : x > z.x2 ? smooth(1 - (x - z.x2) / RAMP_X) : 1;
    if (w > 0) t = Math.max(t, base + (z.max - base) * w);
  }
  return t;
}
export function slewMax(cur, target, dt) {
  const d = target - cur, m = SLEW_DEG * dt;
  return cur + Math.max(-m, Math.min(m, d));
}
// 見た目の最大角が 26° 以下なら重力は×1.3、34° 以上なら×1、間はなめらかにつなぐ
export function gainFor(deg) { return PHYS_GAIN + (1 - PHYS_GAIN) * smooth((deg - DEFAULT_MAX_TILT) / 8); }
export const physAngle = (tilt, deg) => tilt * deg * Math.PI / 180 * gainFor(deg);
