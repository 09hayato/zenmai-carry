// design/courses_w4.js — ワールド4「空」c31〜c40。modules.js の部品を並べて作る（bot は tools/sim/scripts_w2*.mjs）
// c31 で雲のトランポリン（bounce）、c34 で自動往復足場（ferry）が初登場。c40 は世界4の腕試し（通常の約2倍）。
// bounce は B ボタン不要：助走をつけて乗ると自動で跳ねる（bounceUp の h=3.1 / 4.4）。ferry は端に戻ってきて止まったときに乗りうつる。
import { buildCourse } from './modules.js?v=20261211d';

const S = (id, name, seq, o) => buildCourse(id, name, seq, { theme: 'sky', world: 4, ...o });

export const COURSES_W4 = [
  S('c31', '雲のトランポリン', [
    ['valley'], ['bounceUp'], ['road', { len: 10 }], ['crumbleRun'], ['bounceUp'], ['seesaws'], ['hammerBridge'], ['springUp'], ['belt'], ['bounceUp', { h: 4.4 }], ['road', { len: 8 }],
  ], { goldAt: 4, signText: '雲に乗ると\n自動で跳ねるよ\n助走をつけて！', par: { gold: 80, silver: 120 } }),
  S('c32', '気球の谷', [
    ['fanUp'], ['bounceUp'], ['hammerBridge'], ['crumbleRun'], ['bounceUp', { h: 4.4 }], ['liftUp'], ['belt'], ['seesaws'], ['springUp'], ['bounceUp'], ['valley'],
  ], { goldAt: 4, par: { gold: 95, silver: 145 } }),
  S('c33', '風車の丘', [
    ['liftUp'], ['bounceUp'], ['hbelt'], ['bounceUp'], ['scrumble'], ['fanUp'], ['hspring'], ['bounceUp', { h: 4.4 }], ['crumbleRun'], ['road', { len: 8 }],
  ], { goldAt: 6, par: { gold: 90, silver: 135 } }),
  S('c34', '雲の塔', [
    ['road', { len: 4 }], ['zig', { risers: ['lift', 'spring', 'wind', 'lift', 'wind', 'spring', 'lift', 'wind'], T: 18 }],
  ], { goldAt: 1, signText: '雲の塔をのぼろう\n雲の風で\n上へ吹き上げられよう', par: { gold: 110, silver: 165 } }),
  S('c35', '浮島めぐり', [
    ['ferryDiag'], ['bounceUp'], ['ferryHop'], ['hammerBridge'], ['springUp'], ['ferryDiag', { span: 8, rise: 3 }], ['bounceUp', { h: 4.4 }], ['crumbleRun'], ['fanUp'], ['road', { len: 8 }],
  ], { goldAt: 5, par: { gold: 120, silver: 180 } }),
  S('c36', '飛行船の甲板', [
    ['hbounce'], ['ferryHop'], ['hcrumble'], ['bounceUp'], ['ferryCrumble'], ['scrumble'], ['liftUp'], ['hbelt'], ['bounceUp'], ['ferryDiag', { span: 8, rise: 3 }],
  ], { goldAt: 2, par: { gold: 125, silver: 190 } }),
  S('c37', '虹のかけ橋', [
    ['bounceUp', { h: 4.4 }], ['ferryDiag'], ['hspring'], ['bounceUp'], ['hbelt'], ['ferryHop', { span: 8 }], ['fanBelt'], ['bounceUp'], ['ferryCrumble'], ['springUp'],
  ], { goldAt: 3, par: { gold: 140, silver: 215 } }),
  S('c38', '雷雲ジェットコースター', [
    ['bounceUp'], ['ferryHop'], ['coaster', {}], ['hbounce'], ['ferryDiag'], ['coaster', { legs: 1, waves: 3, amp: 5 }], ['bounceUp', { h: 4.4 }], ['crumbleRun'],
  ], { goldAt: 3, signText: '横に大きく傾けて加速！\nレールをはさんで走る', par: { gold: 120, silver: 180 } }),
  S('c39', '星への階段', [
    ['bounceUp'], ['ferryCrumble'], ['hbounce'], ['hbelt'], ['ferryDiag', { span: 8, rise: 3 }], ['bounceUp', { h: 4.4 }], ['liftHammer'], ['hcrumble'], ['ferryHop', { span: 8 }], ['fanBelt'], ['bounceUp'],
  ], { goldAt: 5, par: { gold: 140, silver: 210 } }),
  S('c40', '雲上の大試練', [
    ['valley'], ['bounceUp'], ['ferryHop'], ['springUp'], ['hammerBridge'], ['zig', { risers: ['lift', 'spring', 'wind', 'lift'] }],
    ['shuttleHop'], ['ferryDiag'], ['bounceUp', { h: 4.4 }], ['coaster', {}], ['hbounce'], ['hcrumble'], ['ferryCrumble'], ['liftHammer'], ['hspring'],
    ['bounceUp'], ['ferryDiag', { span: 8, rise: 3 }], ['valley'],
  ], { goldAt: 13, par: { gold: 235, silver: 360 } }),
];
