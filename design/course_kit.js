// design/course_kit.js — コースを書くための小さな関数（出力はただのオブジェクト）。courses*.js が import する
// 書式は courses.js 冒頭のコメントと spec.md 8章・11章を参照
export const G = (x1, y1, x2, y2) => ({ type: 'girder', x1, y1, x2, y2 });
export const W = (x, y1, y2) => ({ type: 'girder', x1: x, y1, x2: x, y2 });            // 縦の壁
export const lift = (x1, y1, x2, y2, dx, dy, speed = 1.5) => ({ type: 'lift', x1, y1, x2, y2, dx, dy, speed, key: 'A' });
export const spring = (x, y, w = 1.4, power = 8.5) => ({ type: 'launcher', x, y, w, power, key: 'B' });
export const seesaw = (x, y, len, maxAngle = 0.28) => ({ type: 'seesaw', x, y, len, maxAngle });
export const rotor = (x, y, r, arms, speed) => ({ type: 'rotor', x, y, r, arms, speed });
export const belt = (x1, y1, x2, y2, speed) => ({ type: 'conveyor', x1, y1, x2, y2, speed });
export const fan = (x, y, w, h, fx, fy) => ({ type: 'fan', x, y, w, h, fx, fy });
export const crumble = (x1, y1, x2, y2) => ({ type: 'crumble', x1, y1, x2, y2 });
export const gate = (x, y, h = 2.4) => ({ type: 'gate', x, y, h, key: 'A' });
export const hammer = (x, y, len, amp, period) => ({ type: 'hammer', x, y, len, amp, period });
export const spikes = (x, y, r) => ({ type: 'spikes', x, y, r });
export const cp = (x, y) => ({ type: 'checkpoint', x, y });
export const goal = (x, y) => ({ type: 'goal', x, y });
export const sign = (x, y, text) => ({ type: 'sign', x, y, text });
export const bolt = (x, y) => ({ type: 'bolt', x, y });
export const gold = (x, y) => ({ type: 'goldgear', x, y });
// 床 (x1,y1)-(x2,y2) の上 0.9 に n 個のボルトを並べる
export const bolts = (x1, y1, x2, y2, n) => Array.from({ length: n }, (_, i) => {
  const k = n === 1 ? 0.5 : i / (n - 1);
  return bolt(+(x1 + (x2 - x1) * k).toFixed(2), +(y1 + (y2 - y1) * k + 0.9).toFixed(2));
});


// 円弧のレール（中心 (cx,cy)、半径 r、角度 a0→a1 度）。step 度きざみの線分。レールの向きは進行方向（厚みは進行方向の右手側）
export const arc = (cx, cy, r, a0, a1, step = 5) => {
  const n = Math.max(2, Math.round(Math.abs(a1 - a0) / Math.abs(step))), out = [];
  for (let i = 0; i < n; i++) {
    const t0 = (a0 + (a1 - a0) * i / n) * Math.PI / 180, t1 = (a0 + (a1 - a0) * (i + 1) / n) * Math.PI / 180;
    out.push(G(+(cx + r * Math.cos(t0)).toFixed(3), +(cy + r * Math.sin(t0)).toFixed(3), +(cx + r * Math.cos(t1)).toFixed(3), +(cy + r * Math.sin(t1)).toFixed(3)));
  }
  return out;
};

// ---- 新ギミック（v3）。物理はゲーム本体が実装。書式は spec.md 11.2 ----
// shuttle：レール (x1,y1)→(x2,y2) の上を足場（幅 w）が動く。A を押している間だけ。端で次の押下は逆向き
export const shuttle = (x1, y1, x2, y2, w = 3.2, speed = 1.2) => ({ type: 'shuttle', x1, y1, x2, y2, w, speed, key: 'A' });
// buoy：波に合わせて揺れる浮き台。乗ると sink だけ沈む
export const buoy = (x, y, w = 3, sink = 0.8, bob = 0.25, period = 3.2) => ({ type: 'buoy', x, y, w, sink, bob, period });
// current：横向きの流れ（fan と同じ矩形）
export const current = (x, y, w, h, fx, fy = 0) => ({ type: 'current', x, y, w, h, fx, fy });
// ice：凍った足場（girder と同じ向き・厚み、摩擦ほぼ0）
export const ice = (x1, y1, x2, y2) => ({ type: 'ice', x1, y1, x2, y2 });
// gust：周期的に ON/OFF する風。矩形の中で ON の間だけ加速度 (fx,fy)。ON の約1秒前から旗がはためく
export const gust = (x, y, w, h, fx, fy = 0, period = 6, duty = 0.4, phase = 0) => ({ type: 'gust', x, y, w, h, fx, fy, period, duty, phase });
// turntable：回転橋。中心 (x,y)、長さ len、B を押している間 speed 度/秒で回る
export const turntable = (x, y, len, speed = 30) => ({ type: 'turntable', x, y, len, speed, key: 'B' });

// 天井ぞいのボルト：天井の線 (x1,y1)-(x2,y2) にぶら下がる車の中心の高さ（線-1.9）に n 個
export const cb = (x1, y1, x2, y2, n) => Array.from({ length: n }, (_, i) => {
  const k = n === 1 ? 0.5 : i / (n - 1);
  return bolt(+(x1 + (x2 - x1) * k).toFixed(2), +(y1 + (y2 - y1) * k - 1.9).toFixed(2));
});

// ---- v5 新ギミック（書式は spec.md 13.2。物理はゲーム本体）----
// bounce：雲のトランポリン。(x,y)=上面の中心。乗ると自動で上に跳ねる（w≥2.2、power=上向き初速 m/s）
export const bounce = (x, y, w = 2.4, power = 11) => ({ type: 'bounce', x, y, w, power });
// ferry：自動往復の足場。上面の中心が (x1,y1)→(x2,y2) を speed m/s で往復、端で pause 秒止まる
export const ferry = (x1, y1, x2, y2, w = 2.4, speed = 1.0, pause = 1.0) => ({ type: 'ferry', x1, y1, x2, y2, w, speed, pause });
// piston：天井から下りるプレス。(x,y)=上端、len=下りる長さ。period 秒ごとに duty の割合だけ下りる（0.6秒前から予告）
export const piston = (x, y, len, w = 1.6, period = 4, duty = 0.4, phase = 0) => ({ type: 'piston', x, y, len, w, period, duty, phase });
// plate / door：同じ id の踏み板に台車が乗っている間だけ扉が開く。plate は上面の中心、door は下端の中心（上へスライド）
export const plate = (x, y, id, w = 1.6) => ({ type: 'plate', x, y, w, id });
export const door = (x, y, id, h = 3, w = 0.5) => ({ type: 'door', x, y, h, w, id });
// flipbelt：period 秒ごとに向きが反転するベルト（反転の0.5秒前に予告）
export const flipbelt = (x1, y1, x2, y2, speed = 1.8, period = 4, phase = 0) => ({ type: 'flipbelt', x1, y1, x2, y2, speed, period, phase });

// ---- v6 AB同時押し（書式は spec.md 14.4/14.5）----
// ablift：A と B を両方押している間だけ (x1,y1)→(x2,y2) へ（speed m/s）。片方でも離すと始点へ戻る
export const ablift = (x1, y1, x2, y2, w = 2.4, speed = 1.2) => ({ type: 'ablift', x1, y1, x2, y2, w, speed });
// magnet：A+B を両方押している間、車輪が吸いつく足場。girder と同じ線分（上面、厚みは進行方向の右手側）
export const magnet = (x1, y1, x2, y2) => ({ type: 'magnet', x1, y1, x2, y2 });
// ---- v7 傾きの最大角の区間（書式は spec.md 15.1）。x が x1〜x2 の間だけ maxTilt、前後6mでなめらかに変わる。見た目なし
export const tiltzone = (x1, x2, maxTilt = 90) => ({ type: 'tiltzone', x1, x2, maxTilt });
// ---- v8 火山・遊園地（書式は spec.md 16.2）----
// geyser：(x,y)=口の中心（床の上面）。period 秒ごとに予告 0.8 秒→噴出 dur 秒。h=噴きあがる高さ、power=上向きの加速度
export const geyser = (x, y, w = 1.8, h = 7, period = 6, phase = 0, power = 18, dur = 1.5) => ({ type: 'geyser', x, y, w, h, power, period, dur, phase });
// lava：x1〜x2 の表面（y を中心に amp、period 秒で上下）より下が危険
export const lava = (x1, x2, y, amp = 1.5, period = 12, phase = 0) => ({ type: 'lava', x1, x2, y, amp, period, phase });
// wheel：観覧車。中心 (x,y)、半径 r、ゴンドラ n 個（常に水平な足場、幅 w）、speed=度/秒（正＝反時計回り）
export const wheel = (x, y, r = 6, n = 6, speed = 12, phase = 0, w = 2.4) => ({ type: 'wheel', x, y, r, n, w, speed, phase });
// cannon：(x,y)=砲口の床の上面。台車が入ると止まり B で発射。angle=度（水平から反時計回り）、power=初速
export const cannon = (x, y, angle = 60, power = 14) => ({ type: 'cannon', x, y, angle, power, key: 'B' });
