// design/courses_w6.js — ワールド6「砂漠」c51〜c60。modules.js の部品を並べて作る（bot は tools/sim/scripts_w2*.mjs）
// c51 で ABリフト（A と B を同時に押す）が初登場。c55 以降は磁石レール。c60 は世界6の腕試し（通常の約2倍）。
import { buildCourse } from './modules.js?v=20261211d';

const S = (id, name, seq, o) => buildCourse(id, name, seq, { theme: 'desert', world: 6, ...o });

export const COURSES_W6 = [
  S('c51', '砂丘の入口', [
    ['valley'], ['abHop'], ['crumbleRun'], ['seesaws'], ['springUp'], ['belt'], ['abHop', { span: 8 }], ['road', { len: 8 }],
  ], { goldAt: 5, signText: 'A と B を同時に\n押している間\nリフトが進むよ', par: { gold: 80, silver: 120 } }),
  S('c52', '蜃気楼のオアシス', [
    ['hammerBridge'], ['abDiag'], ['ferryHop'], ['crumbleRun'], ['bounceUp'], ['abHop'], ['fanUp'], ['seesaws'], ['belt'], ['valley'],
  ], { goldAt: 3, par: { gold: 105, silver: 160 } }),
  S('c53', 'ラクダ街道', [
    ['liftUp'], ['abHop'], ['hbelt'], ['bounceUp', { h: 4.4 }], ['abDiag'], ['scrumble'], ['springUp'], ['hcrumble'], ['road', { len: 8 }],
  ], { goldAt: 4, par: { gold: 95, silver: 140 } }),
  S('c54', '砂漠の塔', [
    ['magnetWall'], ['zig', { risers: ['ablift', 'spring', 'ablift', 'lift', 'ablift', 'spring', 'wind', 'ablift'], T: 13 }],
  ], { endLen: 8, goldAt: 1, signText: '磁石の壁をのぼって\nABリフトの塔へ。右へ左へ\n折り返して上を目指そう', par: { gold: 120, silver: 180 } }),
  S('c55', '磁石の遺跡', [
    ['road', { len: 8 }], ['magnetWall'], ['crumbleRun'], ['seesaws'], ['magnetWall', { H: 4 }], ['hammerBridge'], ['abHop'], ['belt'], ['springUp'], ['road', { len: 8 }],
  ], { goldAt: 4, signText: 'A+B を押している間\n磁石のレールに\n吸いつくよ。傾けて進もう', par: { gold: 90, silver: 135 } }),
  S('c56', '砂漠の塔', [
    ['magnetWall'], ['ferryDiag'], ['hbounce'], ['magnetWall', { H: 3 }], ['abDiag'], ['hcrumble'], ['bounceUp'], ['liftUp'], ['belt'], ['road', { len: 8 }],
  ], { goldAt: 3, par: { gold: 110, silver: 170 } }),
  S('c57', '太陽の神殿', [
    ['abHop'], ['magnetWall'], ['hbelt'], ['abDiag'], ['hspring'], ['magnetWall', { H: 4 }], ['ferryHop'], ['scrumble'], ['crumbleRun'], ['bounceUp', { h: 4.4 }],
  ], { goldAt: 5, par: { gold: 125, silver: 190 } }),
  S('c58', '砂漠ジェットコースター', [
    ['abHop'], ['magnetWall'], ['coaster', {}], ['abDiag'], ['hcrumble'], ['coaster', { legs: 1, waves: 3, amp: 5 }], ['magnetWall', { H: 3 }],
  ], { goldAt: 2, signText: '横に大きく傾けて加速！\nレールをはさんで走る', par: { gold: 125, silver: 190 } }),
  S('c59', '王家の谷', [
    ['magnetWall', { H: 4 }], ['abHop'], ['hspring'], ['ferryCrumble'], ['abDiag'], ['magnetWall', { H: 3 }], ['hbounce'], ['hcrumble'], ['fanBelt'], ['magnetWall'],
  ], { goldAt: 6, par: { gold: 140, silver: 210 } }),
  S('c60', '砂漠の大試練', [
    ['valley'], ['abHop'], ['bounceUp'], ['magnetWall'], ['zig', { risers: ['ablift', 'spring', 'wind', 'ablift'] }], ['springUp'], ['abDiag'],
    ['coaster', { legs: 1, waves: 3, amp: 5 }], ['magnetWall', { H: 4 }], ['hbounce'], ['hcrumble'], ['abHop', { span: 8 }], ['liftHammer'],
    ['magnetWall', { H: 3 }], ['abDiag', { span: 8, rise: 4 }], ['bounceUp', { h: 4.4 }], ['valley'],
  ], { goldAt: 10, par: { gold: 250, silver: 380 } }),
];
