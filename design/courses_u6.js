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
  .abliftHop(14, 3)
  .flat(5, { cp: true })
  .magnetClimb(8)
  .flat(5, { cp: true })
  .goldNook()
  .flat(22, { cp: true })                       // 塔：折り返しながら上へ（バネ → リフト）
  .springTurn(3.4)
  .flat(14, { cp: true })
  .liftTurn(5)
  .flat(18, { cp: true })
  .pistonRun(1, { period: 4, duty: 0.4 })
  .flat(5, { cp: true })
  .coasterRun({ k: 3 })           // ジェットコースター（傾き最大90°の区間）
  .flat(5, { cp: true })
  .abliftHop(16, 4)
  .flat(6, { cp: true })
  .magnetClimb(8)
  .flat(5)
  .finish();

export const COURSES_U6 = [{ ...b.build({ gold: 172, silver: 262 }), ura: true, needGold: 5 }];
export const PLAN_U6 = { u6: b.plan };
