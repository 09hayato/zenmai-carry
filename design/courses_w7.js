// design/courses_w7.js — ワールド7「火山」c61〜c70。modules.js の部品を並べて作る（bot は tools/sim/scripts_w2x.mjs）
// c61 で間欠泉（geyser）、c65 で溶岩の海（lava）が初登場。c64＝塔、c68＝ジェットコースター、c70＝世界7の腕試し（通常の約2倍）。
// geyser は噴出の前に湯気と震え（0.8秒）。噴出中に口の上にいれば吹き上げられる。lava は海面が床の高さまで上がってくる時間がある（引いたあいだに渡る）。
import { buildCourse } from './modules.js?v=20261216c';

const S = (id, name, seq, o) => buildCourse(id, name, seq, { theme: 'volcano', world: 7, ...o });

export const COURSES_W7 = [
  S('c61', '間欠泉の丘', [
    ['valley'], ['geyserUp'], ['crumbleRun'], ['springUp'], ['geyserUp', { H: 3 }], ['seesaws'], ['belt'], ['road', { len: 8 }],
  ], { goldAt: 1, signText: '床の穴は間欠泉！\n湯気が出たら噴き上がる\n噴き出す時に乗って高い段へ', par: { gold: 80, silver: 125 } }),
  S('c62', '煮えたぎる小道', [
    ['valley'], ['crumbleRun'], ['geyserUp'], ['hammerBridge'], ['springUp'], ['belt'], ['geyserUp', { H: 3 }], ['seesaws'], ['road', { len: 8 }],
  ], { goldAt: 3, par: { gold: 100, silver: 150 } }),
  S('c63', '灰ふる尾根', [
    ['liftUp'], ['geyserUp'], ['hammerBridge'], ['crumbleRun'], ['springUp', { h: 4 }], ['belt'], ['fanUp'], ['geyserUp', { H: 3 }], ['seesaws'], ['road', { len: 8 }],
  ], { goldAt: 2, par: { gold: 105, silver: 155 } }),
  S('c64', '火山の塔', [
    ['road', { len: 4 }], ['zig', { risers: ['geyser', 'lift', 'spring', 'geyser', 'lift', 'wind', 'geyser', 'spring'], T: 18 }],
  ], { goldAt: 1, signText: '火山の塔をのぼろう\n間欠泉・リフト・バネ板で\n右へ左へ折り返して上へ', par: { gold: 110, silver: 165 } }),
  S('c65', '溶岩の海', [
    ['valley'], ['lavaRun'], ['springUp'], ['lavaCrumble'], ['geyserUp'], ['hammerBridge'], ['lavaRun'], ['liftUp'], ['road', { len: 8 }],
  ], { goldAt: 2, signText: '溶岩の海は床の高さまで上がる！\n引いたあいだにわたろう', par: { gold: 105, silver: 160 } }),
  S('c66', '噴煙の谷', [
    ['crumbleRun'], ['lavaRun'], ['geyserUp', { H: 3 }], ['hammerBridge'], ['lavaCrumble'], ['springUp'], ['belt'], ['geyserUp'], ['lavaRun'], ['seesaws'],
  ], { goldAt: 4, par: { gold: 120, silver: 180 } }),
  S('c67', '灼熱の橋', [
    ['hbelt'], ['lavaCrumble'], ['geyserUp'], ['liftHammer'], ['lavaRun'], ['springUp', { h: 4 }], ['hcrumble'], ['geyserUp', { H: 3 }], ['lavaRun'], ['road', { len: 8 }],
  ], { goldAt: 3, par: { gold: 125, silver: 190 } }),
  S('c68', '火山ジェットコースター', [
    ['crumbleRun'], ['geyserUp'], ['coaster', {}], ['lavaRun'], ['hammerBridge'], ['coaster', { legs: 1, waves: 3, amp: 5 }], ['springUp'],
  ], { goldAt: 2, signText: '横に大きく傾けて加速！\nレールをはさんで走る', par: { gold: 125, silver: 190 } }),
  S('c69', '噴火口のふち', [
    ['geyserUp', { H: 3 }], ['lavaRun'], ['hspring'], ['lavaCrumble'], ['hbelt'], ['geyserUp'], ['liftHammer'], ['lavaRun'], ['hcrumble'], ['springUp'],
  ], { goldAt: 5, par: { gold: 140, silver: 210 } }),
  S('c70', '火山の大試練', [
    ['valley'], ['geyserUp'], ['lavaRun'], ['springUp'], ['hammerBridge'], ['zig', { risers: ['geyser', 'lift', 'spring', 'lift'] }], ['road', { len: 14 }],
    ['lavaCrumble'], ['crumbleRun'], ['coaster', {}], ['geyserUp', { H: 3 }], ['hbelt'], ['lavaRun'], ['liftHammer'], ['hcrumble'], ['belt'], ['seesaws'], ['valley'],
  ], { goldAt: 8, par: { gold: 240, silver: 365 } }),
];
