// design/courses_w8.js — ワールド8「遊園地」c71〜c80（world:8, theme:'carnival'）
// w3_builder.js の部品をつないで作る。c74＝塔、c78＝ジェットコースター、c80＝腕試し。新ギミック wheel（観覧車、c71 から）・cannon（大砲、c75 から）。
import { Builder } from './w3_builder.js';

const B = (id, name) => new Builder(id, name, { world: 8, theme: 'carnival' });
const built = [];
const done = (b, par) => { built.push({ b, course: b.build(par) }); };

// ---- c71 まわるゴンドラ（観覧車 wheel 初登場）----
{
  const b = B('c71', 'まわるゴンドラ');
  b.flat(14, { say: '遊園地へようこそ！\nゴンドラに乗りかえて上へ' })
    .slope(14, 2.4)
    .flat(6, { cp: true })
    .springRise(3.2)
    .flat(8)
    .wheelRise()
    .flat(6, { cp: true })
    .liftUp(4)
    .flat(8)
    .belt(10, 1.8)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .wheelRise({ phase: 0.4 })
    .flat(6, { cp: true })
    .crumbles(4)
    .flat(8)
    .fanRise(4)
    .flat(8)
    .finish();
  done(b, { gold: 128, silver: 196 });
}
// ---- c72 ふわふわトランポリン ----
{
  const b = B('c72', 'ふわふわトランポリン');
  b.flat(12)
    .bounceRise(5.5)
    .flat(14, { cp: true })
    .hammerRun({ ph: 0.5 })
    .flat(6)
    .springRise(3.4)
    .flat(8)
    .iceRun(12)
    .flat(6, { cp: true })
    .liftUp(5)
    .flat(8)
    .goldNook()
    .flat(6, { cp: true })
    .bounceRise(6.0)
    .flat(8)
    .gustGate(6)
    .flat(6, { cp: true })
    .cannonHop(-3)
    .flat(6)
    .fanRise(5)
    .flat(8)
    .finish();
  done(b, { gold: 119, silver: 181 });
}
// ---- c73 メリーゴーラウンド ----
{
  const b = B('c73', 'メリーゴーラウンド');
  b.flat(12)
    .rotorSweep()
    .flat(6, { cp: true })
    .flipbeltRun(12)
    .flat(6)
    .springRise(3.4)
    .flat(8)
    .plateDoor({ gap: 1.5 })
    .flat(6, { cp: true })
    .shuttleGap(12, 2)
    .flat(8)
    .goldNook()
    .flat(6, { cp: true })
    .pistonRun(1)
    .flat(6, { cp: true })
    .wheelRise({ phase: 0.3 })
    .flat(6)
    .liftUp(5)
    .flat(8)
    .finish();
  done(b, { gold: 130, silver: 198 });
}
// ---- c74 びっくりタワー（塔：折り返しながら約25m上へ）----
{
  const b = B('c74', 'びっくりタワー');
  b.flat(12, { say: '塔をのぼろう！\n折り返しながら上へ' })
    .iceRun(10)
    .flat(5, { cp: true })
    .springTurn(3.4)
    .flat(5)
    .goldNook()
    .flat(5, { cp: true })
    .liftTurn(6)
    .flat(4)
    .gustGate(6)
    .flat(5, { cp: true })
    .springTurn(3.6)
    .flat(8)
    .hammerRun({ ph: 0.5 })
    .flat(4, { cp: true })
    .liftTurn(5)
    .flat(4)
    .iceRun(8)
    .flat(4)
    .gustGate(6)
    .flat(5, { cp: true })
    .springTurn(3.2)
    .flat(5)
    .iceRun(8)
    .flat(4, { cp: true })
    .fanRise(4)
    .flat(6)
    .finish();
  done(b, { gold: 102, silver: 155 });
}
// ---- c75 ドキドキ大砲（大砲 cannon 初登場）----
{
  const b = B('c75', 'ドキドキ大砲');
  b.flat(12)
    .bounceRise(5.5)
    .flat(8, { cp: true })
    .springRise(3.4)
    .flat(14)
    .hammerRun({ period: 4.2, ph: 0.5 })
    .flat(6, { cp: true })
    .cannonHop(-3)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .gustGate(6)
    .flat(6)
    .liftUp(5)
    .flat(8)
    .cannonHop(2, { angle: 65, power: 15 })
    .flat(6, { cp: true })
    .springRise(3.6)
    .flat(8)
    .finish();
  done(b, { gold: 111, silver: 170 });
}
// ---- c76 おばけやしき ----
{
  const b = B('c76', 'おばけやしき');
  b.flat(12)
    .plateDoor({ gap: 1.5 })
    .flat(6, { cp: true })
    .pistonRun(1)
    .flat(6)
    .springRise(3.4)
    .flat(8)
    .plateDoor({ gap: 1.8, pw: 1.8 })
    .flat(6, { cp: true })
    .iceRun(12)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .flipbeltRun(12, { period: 5 })
    .flat(6)
    .liftUp(5)
    .flat(8)
    .pistonRun(2, { gap: 8 })
    .flat(8, { cp: true })
    .wheelRise({ phase: 0.2 })
    .flat(6)
    .finish();
  done(b, { gold: 125, silver: 191 });
}
// ---- c77 くるくるコーヒーカップ ----
{
  const b = B('c77', 'くるくるコーヒーカップ');
  b.flat(12)
    .turntableRise(1.4, 10)
    .flat(6, { cp: true })
    .shuttleGap(14, 2.5)
    .flat(6)
    .springRise(3.6)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .turntableRise(1.8, 10)
    .flat(14, { cp: true })
    .hammerRun({ period: 4.4, ph: 0.55 })
    .flat(6)
    .fanRise(5.5)
    .flat(8, { cp: true })
    .cannonHop(-4)
    .flat(6)
    .finish();
  done(b, { gold: 108, silver: 165 });
}
// ---- c78 サーカス・コースター（ジェットコースター：2つ）----
{
  const b = B('c78', 'サーカス・コースター');
  b.flat(14, { say: 'ジェットコースターだ！\n大きく傾けて加速' })
    .iceRun(10)
    .flat(6, { cp: true })
    .coasterRun({ gold: true })
    .flat(6, { cp: true })
    .gustGate(6)
    .flat(5)
    .liftUp(4.5)
    .flat(6)
    .springRise(3.4)
    .flat(8, { cp: true })
    .coasterRun({ k: 5, L: 22 })
    .flat(6, { cp: true })
    .crumbles(4)
    .flat(5)
    .fanRise(5)
    .flat(8)
    .finish();
  done(b, { gold: 120, silver: 184 });
}
// ---- c79 ピエロのわたり ----
{
  const b = B('c79', 'ピエロのわたり');
  b.flat(12)
    .bounceRise(5.5)
    .flat(8, { cp: true })
    .flipbeltRun(12)
    .flat(6)
    .pistonRun(1)
    .flat(6, { cp: true })
    .cannonHop(-3)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .plateDoor({ gap: 1.8 })
    .flat(6)
    .springRise(3.4)
    .flat(14)
    .hammerRun({ ph: 0.5 })
    .flat(6, { cp: true })
    .wheelRise({ phase: 0.2 })
    .flat(6, { cp: true })
    .cannonHop(2, { angle: 65, power: 15 })
    .flat(6)
    .finish();
  done(b, { gold: 148, silver: 226 });
}
// ---- c80 大遊園地（腕試し）：ここまでの全ギミック。通常コースの約2倍 ----
{
  const b = B('c80', '大遊園地');
  b.flat(12, { say: '最後の腕試し！\n遊園地の全部が出てくるよ' })
    .slope(14, 2)
    .pistonRun(1)
    .flat(6, { cp: true })
    .springRise(3.2)
    .flat(6)
    .crumbles(5)
    .flat(6)
    .plateDoor({ gap: 1.5 })
    .flat(6)
    .flipbeltRun(12)
    .flat(6, { cp: true })
    .bounceRise(5.5)
    .flat(6)
    .liftUp(4.5)
    .flat(24)
    .springTurn(3.4)
    .flat(16, { cp: true })
    .liftTurn(5)
    .flat(20, { cp: true })
    .hammerRun({ ph: 0.5 })
    .flat(6, { cp: true })
    .ferryGap(12, 2, { speed: 1.4 })
    .flat(6, { cp: true })
    .fanRise(5)
    .flat(6)
    .gustGate(6)
    .flat(6, { cp: true })
    .iceRun(14, 1.2)
    .flat(5)
    .goldNook()
    .flat(6, { cp: true })
    .bounceRise(6.0)
    .flat(8, { cp: true })
    .wheelRise({ phase: 0.6 })
    .flat(6, { cp: true })
    .cannonHop(-3)
    .flat(6, { cp: true })
    .coasterRun({ k: 3 })
    .flat(8, { cp: true })
    .springRise(3.4)
    .flat(6, { cp: true })
    .fanRise(5.5)
    .flat(6)
    .finish();
  done(b, { gold: 269, silver: 411 });
}

export const COURSES_W8 = built.map((o) => o.course);
export const PLAN_W8 = Object.fromEntries(built.map((o) => [o.b.id, o.b.plan]));
