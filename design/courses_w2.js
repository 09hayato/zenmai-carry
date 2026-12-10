// design/courses_w2.js — ワールド2「海」c11〜c20。modules.js の部品を並べて作る（各部品は tools/sim で単体通過確認ずみ）
// c11 からシャトル、c15 からブイと海流。c20 は世界2の腕試し。
import { buildCourse } from './modules.js?v=20261210g';

const S = (id, name, seq, o) => buildCourse(id, name, seq, { theme: 'sea', world: 2, ...o });

export const COURSES_W2 = [
  S('c11', 'はじめての渡し舟', [
    ['valley'], ['shuttleHop'], ['springUp'], ['valley', { len: 18 }], ['crumbleRun'], ['shuttleHop', { span: 8 }], ['seesaws'], ['liftUp'], ['road', { len: 10 }],
  ], { goldAt: 1, signText: 'A を押している間\nシャトルが動くよ\n乗って運ばれよう', par: { gold: 90, silver: 130 } }),
  S('c12', '波止場のクレーン', [
    ['liftUp', { dy: 4.2 }], ['road', { len: 8 }], ['shuttleDiag'], ['belt'], ['hammerBridge'], ['springUp', { h: 4, power: 9.7 }], ['shuttleHop', { span: 7 }], ['fanUp'], ['seesaws'], ['crumbleRun'], ['valley'],
  ], { goldAt: 4, par: { gold: 100, silver: 140 } }),
  S('c13', '潮風のつり橋', [
    ['crumbleRun'], ['seesaws'], ['shuttleHop', { span: 8 }], ['hammerBridge'], ['belt'], ['crumbleRun'], ['shuttleDiag', { span: 8, rise: 3 }], ['seesaws'], ['springUp'], ['valley'],
  ], { goldAt: 2, par: { gold: 105, silver: 145 } }),
  S('c14', '灯台への階段', [
    ['springUp'], ['liftUp'], ['fanUp'], ['shuttleDiag', { rise: 3 }], ['springUp', { h: 4, power: 9.7 }], ['liftUp', { dy: 4.2 }], ['road', { len: 8 }], ['shuttleDiag', { span: 8, rise: 3 }], ['road', { len: 8 }], ['fanUp'], ['springUp'], ['road', { len: 8 }],
  ], { goldAt: 2, par: { gold: 100, silver: 140 } }),
  S('c15', '浮き桟橋', [
    ['valley'], ['buoyRow'], ['currentHead'], ['springUp'], ['buoyRow', { n: 5 }], ['currentTail'], ['shuttleHop'], ['seesaws'], ['hammerBridge'], ['road', { len: 8 }],
  ], { goldAt: 1, signText: 'ブイは乗ると少し沈む\n止まらずにわたろう\n海流は傾けて逆らおう', par: { gold: 105, silver: 145 } }),
  S('c16', 'うずしお', [
    ['currentHead', { fx: -4.2 }], ['crumbleRun'], ['buoyRow'], ['bubbleUp'], ['hammerBridge'], ['buoyRow', { n: 3 }], ['currentTail'], ['belt'], ['seesaws'], ['shuttleHop'],
  ], { goldAt: 3, par: { gold: 100, silver: 140 } }),
  S('c17', '難破船の甲板', [
    ['hammerBridge'], ['belt'], ['shuttleDiag'], ['crumbleRun'], ['hammerBridge', { period: 4.4 }], ['springUp', { h: 4, power: 9.7 }], ['seesaws'], ['buoyRow'], ['currentHead'], ['shuttleHop'],
  ], { goldAt: 5, par: { gold: 110, silver: 150 } }),
  S('c18', 'サンゴの迷路', [
    ['bubbleUp'], ['shuttleDiag', { rise: 3 }], ['currentHead'], ['liftUp'], ['buoyRow'], ['springUp'], ['bubbleUp'], ['shuttleDiag', { span: 8, rise: 3 }], ['hammerBridge'], ['seesaws'],
  ], { goldAt: 0, par: { gold: 105, silver: 145 } }),
  S('c19', '海峡の大橋', [
    ['shuttleHop', { span: 10 }], ['buoyRow', { n: 6 }], ['currentHead', { fx: -4.2, len: 30 }], ['hammerBridge'], ['seesaws'], ['crumbleRun'], ['bubbleUp'], ['shuttleHop'], ['springUp'], ['buoyRow'],
  ], { goldAt: 0, par: { gold: 115, silver: 160 } }),
  S('c20', '竜宮城の大試練', [
    ['valley'], ['shuttleHop'], ['springUp'], ['liftUp'], ['crumbleRun'], ['hammerBridge'], ['belt'], ['fanUp'],
    ['seesaws'], ['shuttleDiag', { rise: 3 }], ['buoyRow', { n: 5 }], ['currentHead', { fx: -4.2 }], ['bubbleUp'], ['springUp', { h: 4, power: 9.7 }],
    ['shuttleHop', { span: 8 }], ['crumbleRun'], ['hammerBridge', { period: 4.4 }], ['liftUp', { dy: 4.2 }], ['buoyRow', { n: 4 }], ['currentTail'],
    ['shuttleDiag', { span: 8, rise: 3 }], ['seesaws'], ['belt'], ['valley'],
    ['hammerBridge'], ['currentHead', { fx: -4.2 }], ['fanUp'], ['shuttleHop', { span: 8 }], ['buoyRow', { n: 6 }], ['springUp', { h: 4, power: 9.7 }], ['crumbleRun'], ['seesaws'], ['bubbleUp'], ['shuttleDiag', { rise: 3 }], ['belt'], ['valley'],
  ], { goldAt: 10, par: { gold: 330, silver: 480 } }),
];
