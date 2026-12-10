// design/courses_w4.js — ワールド4「空」c31〜c40。modules.js の部品を並べて作る（bot は tools/sim/scripts_w2*.mjs）
// c31 で雲のトランポリン（bounce）、c34 で自動往復足場（ferry）が初登場。c40 は世界4の腕試し（通常の約2倍）。
// bounce は B ボタン不要：助走をつけて乗ると自動で跳ねる（bounceUp の h=3.1 / 4.4）。ferry は端に戻ってきて止まったときに乗りうつる。
import { buildCourse } from './modules.js?v=20261210i';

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
  S('c34', '雲の渡し舟', [
    ['road', { len: 8 }], ['ferryHop'], ['bounceUp'], ['crumbleRun'], ['ferryHop', { span: 8 }], ['seesaws'], ['liftUp'], ['bounceUp'], ['belt'], ['ferryDiag'],
  ], { goldAt: 1, signText: '勝手に動く足場だよ\n戻ってきて止まったら\n乗りうつろう', par: { gold: 115, silver: 175 } }),
  S('c35', '浮島めぐり', [
    ['ferryDiag'], ['bounceUp'], ['ferryHop'], ['hammerBridge'], ['springUp'], ['ferryDiag', { span: 8, rise: 3 }], ['bounceUp', { h: 4.4 }], ['crumbleRun'], ['fanUp'], ['road', { len: 8 }],
  ], { goldAt: 5, par: { gold: 120, silver: 180 } }),
  S('c36', '飛行船の甲板', [
    ['hbounce'], ['ferryHop'], ['hcrumble'], ['bounceUp'], ['ferryCrumble'], ['scrumble'], ['liftUp'], ['hbelt'], ['bounceUp'], ['ferryDiag', { span: 8, rise: 3 }],
  ], { goldAt: 2, par: { gold: 125, silver: 190 } }),
  S('c37', '虹のかけ橋', [
    ['bounceUp', { h: 4.4 }], ['ferryDiag'], ['hspring'], ['bounceUp'], ['hbelt'], ['ferryHop', { span: 8 }], ['fanBelt'], ['bounceUp'], ['ferryCrumble'], ['springUp'],
  ], { goldAt: 3, par: { gold: 140, silver: 215 } }),
  S('c38', '雷雲の頂', [
    ['hbounce'], ['liftHammer'], ['ferryDiag'], ['bounceUp', { h: 4.4 }], ['hcrumble'], ['fanBelt'], ['ferryHop'], ['hspring'], ['bounceUp'], ['scrumble'], ['ferryDiag'],
  ], { goldAt: 4, par: { gold: 140, silver: 210 } }),
  S('c39', '星への階段', [
    ['bounceUp'], ['ferryCrumble'], ['hbounce'], ['hbelt'], ['ferryDiag', { span: 8, rise: 3 }], ['bounceUp', { h: 4.4 }], ['liftHammer'], ['hcrumble'], ['ferryHop', { span: 8 }], ['fanBelt'], ['bounceUp'],
  ], { goldAt: 5, par: { gold: 140, silver: 210 } }),
  S('c40', '雲上の大試練', [
    ['valley'], ['bounceUp'], ['ferryHop'], ['springUp'], ['liftUp'], ['hammerBridge'], ['seesaws'],
    ['shuttleHop'], ['ferryDiag'], ['bounceUp', { h: 4.4 }], ['hbounce'], ['buoyRow', { n: 4 }], ['hcrumble'], ['ferryCrumble'], ['liftHammer'], ['hbelt'], ['hspring'],
    ['fanBelt'], ['bounceUp'], ['scrumble'], ['ferryDiag', { span: 8, rise: 3 }], ['valley'],
  ], { goldAt: 13, par: { gold: 235, silver: 360 } }),
];
