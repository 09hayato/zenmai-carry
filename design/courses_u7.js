// design/courses_u7.js — 裏ステージ u7「夜の噴火口」（world:7, ura:true, needGold:5, theme:'volcano_night'）
// 間欠泉・溶岩の海に、ハンマー付きの詰め込み部品・AB同時押しの仕掛け・塔・ジェットコースターを重ねた高難度の1本。
// 自動操縦：node tools/sim/play.mjs u7（bot は scripts_w2x.mjs の S.u7）。溶岩は下の道に20m届くので、背の高い部品のあとは road をはさむ。
import { buildCourse } from './modules.js?v=20261216c';

export const COURSES_U7 = [
  buildCourse('u7', '夜の噴火口', [
    ['hbelt'], ['geyserUp'], ['hcrumble'], ['lavaRun'], ['abHop'], ['liftHammer'],
    ['zig', { risers: ['geyser', 'lift', 'spring', 'lift'] }], ['road', { len: 14 }], ['lavaCrumble'],
    ['coaster', { legs: 1, waves: 3, amp: 5 }], ['geyserUp', { H: 3 }], ['hcrumble'], ['magnetWall'], ['hspring'],
  ], { theme: 'volcano_night', world: 7, goldAt: 7, par: { gold: 220, silver: 330 }, extra: { ura: true, needGold: 5 } }),
];
