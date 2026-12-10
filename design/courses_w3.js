// design/courses_w3.js — ワールド3「高山」c21〜c30（world:3, theme:'mountain'）
// c21〜c30 は w3_builder.js の部品（flat・slope・iceRun・gustGate・springRise・liftUp・fanRise・shuttleGap・turntableRise など）をつないで作る。
// すべて tools/sim の自動操縦（node tools/sim/play.mjs c21 など）でクリア確認済み。通常コースは約100〜120秒、c30 は約340秒（約5.7分）。
// 自動操縦テスト用の手順 PLAN_W3 も同じ部品から作られる（tools/sim/scripts_w3.mjs が読む）。
// 注意：A/B で動く「もどらない仕掛け」（shuttle・turntable）は、同じキーの別の仕掛けから 16m 以上はなしてある（ビルダーの guard。node tools/sim/check_w3.mjs で確認）。
// w3_builder.js のセグメントをつないで作る。PLAN_W3 は自動操縦テスト用の手順（tools/sim/scripts_w3.mjs が読む）
import { Builder } from './w3_builder.js';

const B = (id, name) => new Builder(id, name);
const built = [];
const done = (b, par) => { built.push({ b, course: b.build(par) }); };


// ---- c21 雪原の入口（ice と gust が初登場）----
{
  const b = B('c21', '雪原の入口');
  b.flat(14, { say: '雪の山へようこそ\nまずは坂をのぼろう' })
    .slope(16, 2.6)
    .flat(8, { cp: true })
    .say('凍った床はすべる！\n逆に傾けて止めよう', 1)
    .iceRun(16)
    .flat(8)
    .springRise(3.0)
    .flat(10)
    .slope(14, -1.8)
    .say('旗がはためいたら\n突風が来る合図！', 0.5)
    .gustGate(6)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .liftUp(4)
    .flat(10)
    .iceRun(14, 1.2)
    .flat(8)
    .crumbles(4)
    .flat(10)
    .fanRise(4)
    .flat(10, { cp: true })
    .slope(18, 3)
    .gustGate(7)
    .flat(8)
    .springRise(3.5)
    .flat(8)
    .iceRun(12)
    .flat(10)
    .slope(14, 2)
    .flat(8)
    .finish();
  done(b, { gold: 110, silver: 165 });
}

// ---- c22 氷の滑り台（凍った床の坂）----
{
  const b = B('c22', '氷の滑り台');
  b.flat(12)
    .iceRun(14)
    .flat(6)
    .iceRun(18, 2.6)
    .flat(8, { cp: true })
    .hammerRun()
    .flat(6)
    .iceRun(12)
    .springRise(3.2)
    .flat(10)
    .belt(10, 1.6)
    .flat(8)
    .iceRun(16, 3)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .liftUp(4.5)
    .flat(8)
    .iceRun(14)
    .flat(6)
    .crumbles(5)
    .flat(8)
    .slope(16, -1.6)
    .iceRun(14, 2)
    .springRise(3.6)
    .flat(10, { cp: true })
    .fanRise(4.5)
    .flat(10)
    .iceRun(18, 1.8)
    .flat(10)
    .finish();
  done(b, { gold: 110, silver: 170 });
}

// ---- c23 風の吊り橋（突風と崩れる橋）----
{
  const b = B('c23', '風の吊り橋');
  b.flat(12)
    .gustGate(8)
    .flat(6)
    .crumbles(6)
    .flat(8, { cp: true })
    .slope(14, 2.2)
    .gustGate(7, { phase: 0.3 })
    .flat(6)
    .seesaw(7, 0.15)
    .flat(8)
    .springRise(3.3)
    .flat(8)
    .gustGate(6, { fx: 8 })
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .fanRise(5)
    .flat(8)
    .crumbles(5)
    .flat(6)
    .gustGate(9, { period: 7 })
    .flat(8)
    .liftUp(4)
    .flat(8, { cp: true })
    .iceRun(12, 1.4)
    .flat(8)
    .gustGate(7, { phase: 0.6 })
    .slope(14, 2.4)
    .flat(8)
    .springRise(3.6)
    .flat(10)
    .finish();
  done(b, { gold: 120, silver: 180 });
}

// ---- c24 凍る登山道（氷＋ハンマー＋上り）----
{
  const b = B('c24', '凍る登山道');
  b.flat(10)
    .slope(16, 2.8)
    .hammerRun({ ph: 0.5 })
    .flat(6, { cp: true })
    .iceRun(12, 1.2)
    .liftUp(5)
    .flat(8)
    .iceRun(16)
    .hammerRun({ period: 4.4, ph: 0.6 })
    .flat(6)
    .fanRise(5)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .iceRun(14, 2.4)
    .springRise(3.4)
    .flat(8)
    .belt(10, 2)
    .flat(8)
    .crumbles(5)
    .flat(8, { cp: true })
    .gustGate(7)
    .iceRun(12)
    .hammerRun({ ph: 0.4 })
    .flat(6)
    .liftUp(4.5)
    .flat(8)
    .iceRun(14, 1.6)
    .springRise(3.6)
    .flat(10)
    .finish();
  done(b, { gold: 115, silver: 175 });
}

// ---- c25 ロープウェイ駅（横移動リフトで谷をわたる）----
{
  const b = B('c25', 'ロープウェイ駅');
  b.flat(10)
    .shuttleGap(12, 0)
    .flat(8, { cp: true })
    .belt(10, 1.8)
    .flat(6)
    .shuttleGap(14, 3)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .springRise(3.5)
    .flat(8)
    .iceRun(12)
    .flat(6)
    .shuttleGap(16, 3.5)
    .flat(8, { cp: true })
    .gustGate(6)
    .flat(6)
    .fanRise(4.5)
    .flat(6)
    .liftUp(4.5)
    .flat(8, { cp: true })
    .shuttleGap(14, 3)
    .flat(8)
    .finish();
  done(b, { gold: 115, silver: 175 });
}

// ---- c26 回る橋の谷（turntable が初登場）----
{
  const b = B('c26', '回る橋の谷');
  b.flat(14, { say: 'B を押している間\n橋がゆっくり回る' })
    .turntableRise(1.4, 10)
    .flat(10, { cp: true })
    .slope(14, 2)
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(8)
    .iceRun(12)
    .flat(6)
    .springRise(3.4)
    .flat(8, { cp: true })
    .goldNook()
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(8)
    .gustGate(6)
    .flat(6)
    .liftUp(4)
    .flat(8, { cp: true })
    .crumbles(4)
    .flat(8)
    .turntableRise(1.4, 10)
    .flat(8)
    .hammerRun()
    .flat(6)
    .shuttleGap(12, 0)
    .flat(8, { cp: true })
    .fanRise(4)
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(10)
    .finish();
  done(b, { gold: 120, silver: 185 });
}

// ---- c27 雪崩の斜面（ice の坂・突風・回る橋）----
{
  const b = B('c27', '雪崩の斜面');
  b.flat(10)
    .iceRun(20, 3.4)
    .flat(8, { cp: true })
    .gustGate(7, { fx: 8 })
    .iceRun(16, 2.6)
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(8)
    .crumbles(5)
    .flat(6, { cp: true })
    .goldNook()
    .flat(6)
    .seesaw(7, 0.15)
    .flat(6)
    .iceRun(14, 2)
    .springRise(3.6)
    .flat(8)
    .shuttleGap(14, 3)
    .flat(8, { cp: true })
    .hammerRun({ ph: 0.45 })
    .flat(6)
    .iceRun(18, 3)
    .flat(8)
    .turntableRise(1.4, 10)
    .flat(8)
    .gustGate(8, { phase: 0.5 })
    .flat(8, { cp: true })
    .liftUp(5)
    .flat(8)
    .fanRise(5)
    .flat(10)
    .finish();
  done(b, { gold: 125, silver: 190 });
}

// ---- c28 氷河クレバス（谷わたりが多い）----
{
  const b = B('c28', '氷河クレバス');
  b.flat(10)
    .shuttleGap(14, 2)
    .flat(6)
    .crumbles(6)
    .flat(6, { cp: true })
    .turntableRise(1.4, 10)
    .iceRun(12)
    .springRise(3.6)
    .flat(8)
    .flat(6, { cp: true })
    .goldNook()
    .flat(6)
    .gustGate(7)
    .flat(6)
    .hammerRun({ ph: 0.5 })
    .flat(6)
    .liftUp(5)
    .flat(8, { cp: true })
    .iceRun(14, 2.2)
    .seesaw(6, 0.18)
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(8)
    .shuttleGap(14, 3.2)
    .flat(8, { cp: true })
    .crumbles(5)
    .flat(6)
    .fanRise(5.5)
    .flat(8)
    .springRise(3.6)
    .flat(10)
    .finish();
  done(b, { gold: 125, silver: 190 });
}

// ---- c29 吹雪の尾根（全部入りの手前）----
{
  const b = B('c29', '吹雪の尾根');
  b.flat(10)
    .gustGate(8, { fx: 8 })
    .iceRun(14, 2)
    .hammerRun({ ph: 0.55 })
    .flat(6, { cp: true })
    .turntableRise(1.4, 10)
    .flat(6)
    .crumbles(5)
    .flat(6, { cp: true })
    .goldNook()
    .flat(6)
    .hammerRun({ period: 4.4, ph: 0.6 })
    .flat(6)
    .liftUp(5.5)
    .flat(6)
    .iceRun(16, 2.6)
    .gustGate(7, { phase: 0.4 })
    .flat(6)
    .springRise(3.6)
    .flat(8, { cp: true })
    .turntableRise(1.4, 10)
    .flat(6)
    .fanRise(5.5)
    .flat(8, { cp: true })
    .shuttleGap(16, 3.5)
    .flat(6)
    .springRise(3.6)
    .flat(10)
    .finish();
  done(b, { gold: 120, silver: 185 });
}

// ---- c30 山頂への道（腕試し）：ここまでの全ギミックを使う長いコース ----
{
  const b = B('c30', '山頂への道');
  // 1) ふもと：ここまでの基本（リフト・バネ・風・崩れる橋・ベルト・シーソー・門）
  b.flat(12, { say: '最後の腕試し！\nここまでの全部が出てくるよ' })
    .slope(14, 2)
    .flat(6, { cp: true })
    .springRise(3)
    .flat(6)
    .crumbles(5)
    .flat(6)
    .belt(10, 1.8)
    .flat(6)
    .seesaw(7, 0.15)
    .flat(6)
    .fanRise(4)
    .flat(8, { cp: true })
    .hammerRun({ ph: 0.5 })
    .flat(6)
    .liftUp(4.5)
    .flat(8)
    .gateRun()
    .flat(6)
    .rotorSweep()
    .flat(6, { cp: true })
    // 2) 海の部：横移動リフト・浮き台・海流
    .shuttleGap(14, 2)
    .flat(8)
    .buoyRun(3)
    .flat(8)
    .currentRun(12)
    .flat(8, { cp: true })
    .buoyRun(2)
    .flat(6)
    .springRise(3.4)
    .flat(8)
    .currentRun(10)
    .flat(8, { cp: true })
    // 3) 山の部：氷・突風・回る橋
    .iceRun(16, 2)
    .flat(6)
    .gustGate(7)
    .flat(6)
    .turntableRise(1.4, 10)
    .flat(8, { cp: true })
    .iceRun(14, 2.2)
    .springRise(3.4)
    .flat(8)
    .turntableRise(2.0, 10)
    .flat(8)
    .gustGate(8, { fx: 8, phase: 0.5 })
    .flat(8, { cp: true })
    // 4) 組み合わせ
    .crumbles(6)
    .flat(6)
    .hammerRun({ period: 4.4, ph: 0.55 })
    .flat(6)
    .fanRise(5)
    .flat(8)
    .shuttleGap(14, 3)
    .flat(8, { cp: true })
    .liftUp(5)
    .flat(6)
    .iceRun(16, 2.6)
    .gustGate(7, { phase: 0.3 })
    .flat(8, { cp: true })
    .buoyRun(3)
    .flat(6)
    .turntableRise(2.2, 12)
    .flat(8)
    .rotorSweep()
    .flat(6, { cp: true })
    // 5) 山頂へ
    .springRise(3.6)
    .flat(8)
    .iceRun(16, 3)
    .flat(6)
    .crumbles(5)
    .flat(6)
    .gustGate(9, { period: 7, phase: 0.2 })
    .flat(8, { cp: true })
    .fanRise(6)
    .flat(8)
    .hammerRun({ ph: 0.45 })
    .flat(6)
    .shuttleGap(16, 3.5)
    .flat(8)
    .turntableRise(2.4, 12)
    .flat(8, { cp: true })
    .liftUp(5.5)
    .flat(6)
    .iceRun(14, 2)
    .springRise(3.6)
    .flat(10)
    .finish();
  done(b, { gold: 325, silver: 495 });
}

export const COURSES_W3 = built.map((o) => o.course);
export const PLAN_W3 = Object.fromEntries(built.map((o) => [o.b.id, o.b.plan]));
