// design/courses_w5.js — ワールド5「工房」c41〜c50（world:5, theme:'workshop'）
// w3_builder.js の部品をつないで作る。新ギミック：piston（c41）・plate+door（c44）・flipbelt（c46）。c50 は全ギミック（空の bounce・ferry も）の腕試し。
// 自動操縦（傾きの遅れ条件）：node tools/sim/play.mjs c41 ※ CF=tools/sim/courses_w5.mjs を付ける（courses.js に入るまで）。
// プレスは period≥4・duty≤0.4（安全な時間が約2秒）。踏み板→扉は 板の端から 扉まで1.2〜2.2m（扉は離れて1.2秒で閉まる）。
import { Builder } from './w3_builder.js';

const B = (id, name) => new Builder(id, name, { world: 5, theme: 'workshop' });
const built = [];
const done = (b, par) => { built.push({ b, course: b.build(par) }); };

// ---- c41 プレスの廊下（piston 初登場）----
{
  const b = B('c41', 'プレスの廊下');
  b.flat(14, { say: '工房の奥へようこそ\n天井のプレスに気をつけて' })
    .slope(14, 2.4)
    .flat(6, { cp: true })
    .say('プレスは震えたあと\nドンと下りてくる！', 1)
    .pistonRun(1)
    .flat(6)
    .springRise(3.0)
    .flat(8)
    .pistonRun(2, { gap: 8 })
    .flat(6, { cp: true })
    .liftUp(4)
    .flat(8)
    .slope(12, -1.8)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .pistonRun(2, { gap: 8, period: 4, duty: 0.4 })
    .flat(6, { cp: true })
    .crumbles(4)
    .flat(8)
    .fanRise(4)
    .flat(8)
    .pistonRun(3, { gap: 7.5 })
    .flat(8)
    .finish();
  done(b, { gold: 145, silver: 220 });
}

// ---- c42 歯車のぼりの塔 ----
{
  const b = B('c42', '歯車のぼりの塔');
  b.flat(12)
    .springRise(3.2)
    .flat(6)
    .pistonRun(1)
    .flat(5)
    .liftUp(5)
    .flat(6)
    .hammerRun({ ph: 0.5 })
    .flat(5, { cp: true })
    .springRise(3.4)
    .flat(6)
    .pistonRun(2, { gap: 7 })
    .flat(5)
    .liftUp(4)
    .flat(6, { cp: true })
    .fanRise(5)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .hammerRun({ period: 4.2, ph: 0.4 })
    .flat(5, { cp: true })
    .springRise(3.0)
    .flat(6)
    .pistonRun(2, { gap: 7, period: 4, duty: 0.4 })
    .flat(6)
    .slope(12, -2)
    .flat(8)
    .finish();
  done(b, { gold: 143, silver: 218 });
}

// ---- c43 油ひきの廊下 ----
{
  const b = B('c43', '油ひきの廊下');
  b.flat(12)
    .belt(12, 1.8)
    .flat(6)
    .pistonRun(1)
    .flat(8, { cp: true })
    .iceRun(14)
    .flat(8)
    .gustGate(6)
    .flat(6)
    .springRise(3.5)
    .flat(8, { cp: true })
    .belt(12, -1.8)
    .pistonRun(2, { gap: 7.5 })
    .flat(6)
    .liftUp(5)
    .flat(8)
    .iceRun(14, 1.2)
    .flat(6, { cp: true })
    .hammerRun({ ph: 0.5 })
    .flat(6)
    .goldNook()
    .flat(6)
    .fanRise(5)
    .flat(8, { cp: true })
    .pistonRun(2, { gap: 7, period: 4, duty: 0.4 })
    .flat(8)
    .finish();
  done(b, { gold: 153, silver: 234 });
}

// ---- c44 ひみつの扉（plate+door 初登場）----
{
  const b = B('c44', 'ひみつの扉');
  b.flat(14, { say: '板にのると扉が開く\n離れると閉まるよ！' })
    .slope(12, 2)
    .flat(6)
    .plateDoor({ gap: 1.2 })
    .flat(6, { cp: true })
    .springRise(3)
    .flat(8)
    .plateDoor({ gap: 1.5 })
    .flat(6)
    .liftUp(4)
    .flat(8)
    .pistonRun(1)
    .flat(6, { cp: true })
    .plateDoor({ gap: 1.8, pw: 1.8 })
    .flat(6)
    .goldNook()
    .flat(6)
    .crumbles(4)
    .flat(8, { cp: true })
    .fanRise(4)
    .flat(8)
    .plateDoor({ gap: 2.2, pw: 1.6 })
    .pistonRun(2, { gap: 7 })
    .flat(8)
    .finish();
  done(b, { gold: 125, silver: 190 });
}

// ---- c45 からくり二重扉 ----
{
  const b = B('c45', 'からくり二重扉');
  b.flat(12)
    .plateDoor({ gap: 1.5 })
    .flat(4)
    .plateDoor({ gap: 1.5, pw: 1.8 })
    .flat(6, { cp: true })
    .springRise(3.4)
    .flat(8)
    .hammerRun({ ph: 0.5 })
    .flat(4)
    .plateDoor({ gap: 1.8 })
    .flat(6)
    .shuttleGap(12, 2)
    .flat(8, { cp: true })
    .pistonRun(2, { gap: 8 })
    .flat(4)
    .plateDoor({ gap: 2.0, pw: 1.6 })
    .flat(6)
    .liftUp(5)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .gustGate(6)
    .flat(5, { cp: true })
    .plateDoor({ gap: 1.5 })
    .flat(6)
    .fanRise(5)
    .flat(8)
    .finish();
  done(b, { gold: 149, silver: 227 });
}

// ---- c46 ぐるぐるベルト（flipbelt 初登場）----
{
  const b = B('c46', 'ぐるぐるベルト');
  b.flat(14, { say: '向きが変わるベルト！\n止まったら反対向きの合図' })
    .slope(12, 2)
    .flat(6)
    .flipbeltRun(12)
    .flat(8, { cp: true })
    .springRise(3.2)
    .flat(8)
    .flipbeltRun(14, { period: 5 })
    .flat(6)
    .pistonRun(1)
    .flat(6, { cp: true })
    .liftUp(4.5)
    .flat(8)
    .flipbeltRun(12, { phase: 0.25 })
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .hammerRun({ ph: 0.5 })
    .flat(6)
    .fanRise(4)
    .flat(8)
    .flipbeltRun(16, { period: 5, speed: 2 })
    .flat(8)
    .finish();
  done(b, { gold: 108, silver: 165 });
}

// ---- c47 ベルトの迷路 ----
{
  const b = B('c47', 'ベルトの迷路');
  b.flat(12)
    .flipbeltRun(14)
    .flat(5)
    .plateDoor({ gap: 1.5 })
    .flat(6, { cp: true })
    .flipbeltRun(12, { period: 5 })
    .pistonRun(1)
    .flat(6)
    .springRise(3.5)
    .flat(8, { cp: true })
    .iceRun(14)
    .flat(5)
    .flipbeltRun(12)
    .flat(6)
    .liftUp(5)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6, { cp: true })
    .plateDoor({ gap: 1.8 })
    .flat(5)
    .flipbeltRun(14, { period: 5, speed: 2 })
    .flat(6)
    .gustGate(6)
    .flat(6, { cp: true })
    .fanRise(5)
    .flat(8)
    .pistonRun(2, { gap: 8 })
    .flat(8)
    .finish();
  done(b, { gold: 142, silver: 216 });
}

// ---- c48 大歯車のてっぺん（回転板・シャトルも）----
{
  const b = B('c48', '大歯車のてっぺん');
  b.flat(12)
    .turntableRise(1.4, 10)
    .flat(6)
    .pistonRun(1)
    .flat(6, { cp: true })
    .shuttleGap(14, 2.5)
    .flat(6)
    .flipbeltRun(12)
    .flat(8, { cp: true })
    .springRise(3.6)
    .flat(6)
    .plateDoor({ gap: 1.5 })
    .flat(6)
    .liftUp(5)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6, { cp: true })
    .turntableRise(1.8, 10)
    .flat(6)
    .hammerRun({ period: 4.2, ph: 0.5 })
    .flat(6, { cp: true })
    .pistonRun(2, { gap: 8 })
    .flat(5)
    .fanRise(5.5)
    .flat(8)
    .finish();
  done(b, { gold: 148, silver: 226 });
}

// ---- c49 ふりこ時計の間 ----
{
  const b = B('c49', 'ふりこ時計の間');
  b.flat(12)
    .hammerRun({ ph: 0.5 })
    .pistonRun(1)
    .flat(5, { cp: true })
    .plateDoor({ gap: 1.5 })
    .hammerRun({ period: 4.4, ph: 0.55 })
    .flat(5)
    .springRise(3.4)
    .flat(6, { cp: true })
    .flipbeltRun(12, { period: 5 })
    .flat(5)
    .pistonRun(2, { gap: 7 })
    .flat(6)
    .liftUp(5)
    .flat(6, { cp: true })
    .goldNook()
    .flat(6)
    .gustGate(6)
    .flat(6, { cp: true })
    .shuttleGap(12, 2)
    .flat(6)
    .fanRise(5)
    .flat(6, { cp: true })
    .plateDoor({ gap: 2.0, pw: 1.6 })
    .pistonRun(1, { period: 4, duty: 0.4 })
    .flat(8)
    .finish();
  done(b, { gold: 159, silver: 242 });
}

// ---- c50 からくり大時計（腕試し）：ここまでの全ギミック。通常コースの約2倍 ----
{
  const b = B('c50', 'からくり大時計');
  b.flat(12, { say: '最後の腕試し！\n工房の全部が出てくるよ' })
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
    .flat(6)
    .hammerRun({ ph: 0.5 })
    .flat(6, { cp: true })
    .ferryGap(12, 2, { speed: 1.4, phase: 0.95 })
    .flat(6, { cp: true })
    .fanRise(5)
    .flat(6)
    .gustGate(6)
    .flat(6, { cp: true })
    .turntableRise(1.6, 10)
    .flat(6)
    .iceRun(14, 1.2)
    .flat(5)
    .pistonRun(1, { period: 4, duty: 0.4 })
    .flat(6, { cp: true })
    .shuttleGap(14, 2)
    .flat(6)
    .goldNook()
    .flat(6, { cp: true })
    .flipbeltRun(14, { period: 5, speed: 2 })
    .flat(5)
    .plateDoor({ gap: 1.8, pw: 1.8 })
    .flat(6)
    .buoyRun(3)
    .flat(6, { cp: true })
    .bounceRise(6.0)
    .flat(6)
    .rotorSweep()
    .flat(6, { cp: true })
    .springRise(3.4)
    .flat(6)
    .pistonRun(1, { period: 4, duty: 0.4 })
    .flat(6, { cp: true })
    .plateDoor({ gap: 2.0, pw: 1.6 })
    .flat(6)
    .fanRise(5.5)
    .flat(6)
    .finish();
  done(b, { gold: 251, silver: 384 });
}

export const COURSES_W5 = built.map((o) => o.course);
export const PLAN_W5 = Object.fromEntries(built.map((o) => [o.b.id, o.b.plan]));
