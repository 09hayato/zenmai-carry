// design/courses_u3.js — 高山の裏ステージ u3「吹雪の夜」（world:3, ura:true, needGold:5, theme:'mountain_night'）
// w3_builder.js の部品でつくる。通常コースより少し長く、ギミックの間（つなぎの床）を短くして密度を上げた高難度。
// 自動操縦テスト用の手順は PLAN_U3（tools/sim/scripts_u3.mjs が読む）。
import { Builder } from './w3_builder.js';

const b = new Builder('u3', '吹雪の夜', { world: 3, theme: 'mountain_night' });
b.flat(10, { say: '吹雪の夜の山…\n氷と風と回る橋が待っている' })
  .iceRun(8, 1)
  .gustGate(7, { fx: 8 })
  .hammerRun({ ph: 0.5 })
  .flat(3, { cp: true })
  .crumbles(6)
  .springRise(3.4)
  .flat(4)
  .goldNook()
  .flat(3, { cp: true })
  .shuttleGap(14, 3)
  .flat(4)
  .hammerRun({ period: 4.4, ph: 0.55 })
  .flat(22)                       // 塔：折り返しながら上へ（バネ → リフト）
  .springTurn(3.4)
  .flat(14, { cp: true })
  .liftTurn(5)
  .flat(18)
  .fanRise(5)
  .flat(4, { cp: true })
  .turntableRise(1.8, 10)
  .flat(6)
  .coasterRun({ k: 3 })           // ジェットコースター（傾き最大90°の区間）
  .flat(4, { cp: true })
  .iceRun(10, 1.6)
  .springRise(3.4)
  .flat(4)
  .finish();

export const PLAN_U3 = { u3: b.plan };
export const COURSES_U3 = [{ ...b.build({ gold: 173, silver: 264 }), ura: true, needGold: 5 }];
