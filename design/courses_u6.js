// design/courses_u6.js — 裏ステージ u6「砂嵐の遺跡」（world:6, ura:true, needGold:5, theme:'desert_storm'）
// A と B を同時に押しながら傾ける新ギミック（ablift：ABリフト、magnet：磁石レールの壁のぼり）を中心に、プレス・ベルト・扉・ハンマー・突風も混ぜた高難度の1本。
// 自動操縦（傾きの遅れ条件）：CF=tools/sim/courses_w5.mjs node tools/sim/play.mjs u6
import { Builder } from './w3_builder.js';

const b = new Builder('u6', '砂嵐の遺跡', { world: 6, theme: 'desert_storm' });
b.flat(10, { say: 'AとBを同時におしながら\n傾けると動く仕掛けだ！' })
  .abliftHop(12)
  .flat(5, { cp: true })
  .say('磁石のレールは\nAB両おしで壁も走れる', 1)
  .magnetClimb(7)
  .flat(6)
  .pistonRun(1, { period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .abliftHop(14, 3)
  .flat(5)
  .flipbeltRun(10, { period: 5, speed: 2 })
  .flat(5, { cp: true })
  .magnetClimb(8)
  .flat(5)
  .hammerRun({ period: 4.2, ph: 0.5 })
  .flat(5, { cp: true })
  .plateDoor({ gap: 2.0, pw: 1.6 })
  .abliftHop(12, 2)
  .flat(5, { cp: true })
  .gustGate(6)
  .flat(5)
  .magnetClimb(9)
  .flat(5, { cp: true })
  .goldNook()
  .flat(5, { cp: true })
  .abliftHop(16, 4)
  .flat(6, { cp: true })
  .pistonRun(2, { gap: 7, period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .magnetClimb(7)
  .flat(5, { cp: true })
  .magnetClimb(8)
  .flat(5)
  .finish();

export const COURSES_U6 = [{ ...b.build({ gold: 190, silver: 290 }), ura: true, needGold: 5 }];
export const PLAN_U6 = { u6: b.plan };
