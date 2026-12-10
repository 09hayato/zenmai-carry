// design/courses_u5.js — 裏ステージ u5「停電の工房」（world:5, ura:true, needGold:5, theme:'workshop_dark'）
// プレス・踏み板と扉・向きが変わるベルトを中心に、それまでの仕掛けも混ぜた高密度・高難度の1本。足場は短く、チェックポイントは約25〜30秒ごと。
// 自動操縦（傾きの遅れ条件）：CF=tools/sim/courses_w5.mjs node tools/sim/play.mjs u5
import { Builder } from './w3_builder.js';

const b = new Builder('u5', '停電の工房', { world: 5, theme: 'workshop_dark' });
b.flat(10, { say: '停電だ！暗い工房を\nプレスの音をたよりに進もう' })
  .pistonRun(2, { gap: 7, period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .plateDoor({ gap: 2.0, pw: 1.6 })
  .flipbeltRun(10, { period: 5, speed: 2 })
  .flat(5)
  .springRise(3.4)
  .flat(7)
  .pistonRun(1, { period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .plateDoor({ gap: 2.2, pw: 1.6 })
  .flat(5)
  .liftUp(5)
  .flat(5)
  .flipbeltRun(12, { period: 5, speed: 2, phase: 0.25 })
  .flat(5, { cp: true })
  .hammerRun({ period: 4.2, ph: 0.5 })
  .flat(5)
  .plateDoor({ gap: 2.0, pw: 1.6 })
  .flat(5, { cp: true })
  .goldNook()
  .flat(5, { cp: true })
  .fanRise(5.5)
  .flat(5)
  .flipbeltRun(10, { period: 5, speed: 2 })
  .flat(5, { cp: true })
  .pistonRun(2, { gap: 7, period: 4, duty: 0.4 })
  .flat(5)
  .plateDoor({ gap: 2.2, pw: 1.6 })
  .flat(5, { cp: true })
  .springRise(3.6)
  .flat(5)
  .flipbeltRun(12, { period: 5, speed: 2 })
  .flat(5)
  .gustGate(6)
  .flat(5)
  .finish();

export const COURSES_U5 = [{ ...b.build({ gold: 180, silver: 274 }), ura: true, needGold: 5 }];
export const PLAN_U5 = { u5: b.plan };
