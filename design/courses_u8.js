// design/courses_u8.js — 裏ステージ u8「真夜中の遊園地」（world:8, ura:true, needGold:5, theme:'carnival_night'）
// 観覧車・大砲・ピストン・ベルト・扉に、A+B 同時押しの ablift・magnet、塔とジェットコースターまで詰めこんだ高難度の1本。
// 自動操縦（傾きの遅れ条件）：CF=tools/sim/courses_w5.mjs node tools/sim/play.mjs u8
import { Builder } from './w3_builder.js';

const b = new Builder('u8', '真夜中の遊園地', { world: 8, theme: 'carnival_night' });
b.flat(10, { say: '夜の遊園地は\nなんでもありだ！' })
  .wheelRise()
  .flat(6, { cp: true })
  .abliftHop(12)
  .flat(5, { cp: true })
  .cannonHop(-3)
  .flat(5)
  .pistonRun(1, { period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .magnetClimb(7)
  .flat(6)
  .goldNook()
  .flat(5, { cp: true })
  .flat(22, { cp: true })                      // 塔：折り返しながら上へ
  .springTurn(3.4)
  .flat(14, { cp: true })
  .liftTurn(5)
  .flat(18, { cp: true })
  .flat(8, { cp: true })
  .coasterRun({ k: 3 })                        // ジェットコースター（傾き最大90°）
  .flat(5, { cp: true })
  .cannonHop(2, { angle: 65, power: 15 })
  .flat(5)
  .abliftHop(14, 3)
  .flat(5, { cp: true })
  .wheelRise({ phase: 0.4 })
  .flat(6)
  .finish();

export const COURSES_U8 = [{ ...b.build({ gold: 221, silver: 337 }), ura: true, needGold: 5 }];
export const PLAN_U8 = { u8: b.plan };
