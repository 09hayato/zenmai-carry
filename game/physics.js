// ゼンマイ・キャリー 自作2D物理（x右, y上, 1単位=1m）
// 台車 = 1つの剛体に複数の円（車輪2つ・車体・角・ネジまる）を付けたもの。
// 地形・仕掛けは collider（線分カプセル seg / 円 circle）。動く collider は owner.velAt で速度を返す。
// seesaw のように角運動する collider は owner.ang = { cx, cy, I, w } を持ち、衝突の反作用で回る。

export const BREAK_SPEED = 7.5;
export const WHEEL_R = 0.32;

const SLOP = 0.01;

export function createCartBody(opts = {}) {
  // 荷台＋下の車輪2つ＋頭上の車輪2つ（車体とバネでつながるが、バネ・アーム・ネジまるに当たり判定はない）。
  // 足場や障害物は上の車輪と荷台の間を通り抜けられる。上の車輪も下と同じく摩擦で駆動し、逆さのとき上の車輪が地面になる。
  // 剛体の重心（b.x, b.y）は下の車輪と上の車輪のほぼ中間（モデル原点から上へ comY）。円の座標は重心基準。
  const wx = opts.wheelX ?? 0.55, wy = opts.wheelY ?? -0.15, wr = opts.wheelR ?? WHEEL_R;
  const tx = opts.topX ?? 0.55, ty = opts.topY ?? 0.95, tr = opts.topR ?? WHEEL_R;
  const com = opts.comY ?? (wy + ty) / 2;
  return {
    x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, comY: com,
    m: 1, I: 0.55,
    // 当たり判定の円（ローカル座標）。wheel=true は転がる（接線摩擦ほぼ無し）
    circles: [
      { lx: -wx, ly: wy - com, r: wr, wheel: true, id: 'wl' },
      { lx: wx, ly: wy - com, r: wr, wheel: true, id: 'wr' },
      { lx: -tx, ly: ty - com, r: tr, wheel: true, top: true, id: 'tl' },
      { lx: tx, ly: ty - com, r: tr, wheel: true, top: true, id: 'tr' },
      // 荷台と角の円の上端は +0.10 以下（下の車輪の上端 +0.17 より低く）。レールの下面に下の車輪が当たる状態を妨げない
      { lx: 0, ly: -0.05 - com, r: 0.1, id: 'deck' },
      { lx: -0.72, ly: 0.0 - com, r: 0.1, id: 'cl' },
      { lx: 0.72, ly: 0.0 - com, r: 0.1, id: 'cr' },
    ],
    spinL: 0, spinR: 0, spinTL: 0, spinTR: 0,
    grounded: false, groundTime: 0, airTime: 0,
  };
}

// モデル原点（台車の原点）の世界座標
export function cartOrigin(b) {
  const cs = Math.cos(b.a), sn = Math.sin(b.a);
  return { x: b.x + sn * b.comY, y: b.y - cs * b.comY };
}

export function circleWorld(b, c) {
  const cs = Math.cos(b.a), sn = Math.sin(b.a);
  const rx = c.lx * cs - c.ly * sn, ry = c.lx * sn + c.ly * cs;
  return { x: b.x + rx, y: b.y + ry, rx, ry };
}

function closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy || 1e-9;
  let t = ((px - ax) * dx + (py - ay) * dy) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return { x: ax + dx * t, y: ay + dy * t, t };
}

// collider と点(半径 r)の接触。戻り値 { nx, ny, pen, cx, cy } or null
export function contactPoint(col, px, py, r) {
  let cx, cy, rr, cT = -1;
  if (col.kind === 'seg') {
    const c = closestOnSeg(px, py, col.ax, col.ay, col.bx, col.by);
    cx = c.x; cy = c.y; rr = col.r || 0; cT = c.t;
  } else {
    cx = col.x; cy = col.y; rr = col.r;
  }
  let dx = px - cx, dy = py - cy;
  const d2 = dx * dx + dy * dy, R = r + rr;
  if (d2 >= R * R) return null;
  // 継ぎ目・段差の角で車輪が後ろ向きに押し返されないよう、端点の接触で面の法線に近いときは面の法線を使う。
  // ただし折れ角の大きい角（床の端と壁など）や自由端では、面を延長した見えない壁になってしまうので、本物の丸い端を使う（col.capA/capB=false）
  if (col.kind === 'seg' && ((cT === 0 && col.capA !== false) || (cT === 1 && col.capB !== false))) {
    let fx = -(col.by - col.ay), fy = col.bx - col.ax;
    const fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
    const side = dx * fx + dy * fy;
    if (side < 0) { fx = -fx; fy = -fy; }
    const d = Math.sqrt(d2) || 1e-6;
    if ((dx * fx + dy * fy) / d > 0.5) {           // 60°以内
      const h = Math.abs(side);
      const pen = R - h;
      if (pen <= 0) return null;
      return { nx: fx, ny: fy, pen, cx: cx + fx * rr, cy: cy + fy * rr };
    }
  }
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    // 中心が線上：線分の左法線（上面側）へ押し出す
    if (col.kind === 'seg') { dx = -(col.by - col.ay); dy = col.bx - col.ax; } else { dx = 0; dy = 1; }
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; d = 0;
  } else { dx /= d; dy /= d; }
  // 接点は collider の表面
  return { nx: dx, ny: dy, pen: R - d, cx: cx + dx * rr, cy: cy + dy * rr };
}

function colAABBHit(col, x, y, R) {
  if (col.kind === 'seg') {
    const m = R + (col.r || 0);
    return !(x + m < Math.min(col.ax, col.bx) || x - m > Math.max(col.ax, col.bx) ||
             y + m < Math.min(col.ay, col.by) || y - m > Math.max(col.ay, col.by));
  }
  const m = R + col.r;
  return Math.abs(x - col.x) < m && Math.abs(y - col.y) < m;
}

function surfVel(col, x, y) {
  const o = col.owner;
  if (o && o.velAt) return o.velAt(x, y, col);
  return ZERO;
}
const ZERO = { x: 0, y: 0 };

// 1ステップ。world = { colliders, gx, gy, ax, ay(追加加速度) }
// 戻り値 { impact, impactCol, bodyHit, contacts }
export function stepCart(b, world, dt) {
  const res = { impact: 0, impactCol: null, bodyHit: false, contacts: [], wheelCols: [] };
  // 1) 速度に重力
  b.vx += (world.gx + (world.ax || 0)) * dt;
  b.vy += (world.gy + (world.ay || 0)) * dt;
  b.w *= Math.exp(-0.4 * dt);
  // 磁石レール（A+B 同時押し中）：触れている車輪をレールに吸い付け、重力を打ち消し、傾きでレールに沿って走らせる
  if (world.mag && world.mag.cols.length) {
    let nx = 0, ny = 0, cnt = 0, dxs = 0, dys = 0, bx = 0, by = 0, bc = 0, tx2 = 0, ty2 = 0, tc = 0;
    for (const c of b.circles) {
      if (!c.wheel) continue;
      const p = circleWorld(b, c);
      for (const col of world.mag.cols) {
        if (!colAABBHit(col, p.x, p.y, c.r + 0.45)) continue;
        const k = contactPoint(col, p.x, p.y, c.r + 0.45);
        if (k) {
          let ux = -k.ny, uy = k.nx;
          if (ux < 0) { ux = -ux; uy = -uy; }
          if (Math.abs(ux) < 0.3 && uy < 0) { ux = -ux; uy = -uy; }
          dxs += ux; dys += uy;
          nx += k.nx; ny += k.ny; cnt++; if (c.top) { tx2 += k.nx; ty2 += k.ny; tc++; } else { bx += k.nx; by += k.ny; bc++; } break;
        }
      }
    }
    if (cnt) {
      const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;     // レール面から車輪へ向かう法線
      const tx = dxs / cnt, ty = dys / cnt;
      const D = 7, P = 6, tilt = world.mag.tilt || 0;
      b.vx += (-(world.gx + (world.ax || 0)) - nx * P + tx * D * tilt) * dt;
      b.vy += (-(world.gy + (world.ay || 0)) - ny * P + ty * D * tilt) * dt;
      b.magnet = true;
      // 車輪の側をレール面に向ける（壁・天井の角を曲がれるように）。下の車輪が触れていれば上向きをレール法線へ、上の車輪だけなら下向きを法線へ
      const gx2 = bc ? bx : -tx2, gy2 = bc ? by : -ty2;
      const target = Math.atan2(-gx2, gy2);
      let d = b.a - target; d = Math.atan2(Math.sin(d), Math.cos(d));
      b.w += (-30 * Math.sin(d) - 7 * b.w) * dt;
    } else b.magnet = false;
  } else b.magnet = false;

  // 2) 接触の検出
  const contacts = [];
  const cols = world.colliders;
  for (const c of b.circles) {
    const p = circleWorld(b, c);
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      if (col.off) continue;
      if (!colAABBHit(col, p.x, p.y, c.r + 0.02)) continue;
      const k = contactPoint(col, p.x, p.y, c.r + 0.02);
      if (!k) continue;
      k.pen -= 0.02;
      // 接点の剛体中心からの腕
      const rx = k.cx - b.x, ry = k.cy - b.y;
      const rn = rx * k.ny - ry * k.nx;
      let invM = 1 / b.m + (rn * rn) / b.I;
      const ang = col.owner && col.owner.ang;
      let sn = 0;
      if (ang) {
        sn = (k.cx - ang.cx) * k.ny - (k.cy - ang.cy) * k.nx;
        invM += (sn * sn) / ang.I;
      }
      contacts.push({ c, col, nx: k.nx, ny: k.ny, pen: k.pen, px: k.cx, py: k.cy, rx, ry, invM, sn, ang, jn: 0, jt: 0 });
    }
  }

  // 相対速度（台車 - 面）
  const relVel = (k) => {
    const vx = b.vx - b.w * k.ry, vy = b.vy + b.w * k.rx;
    let sx = 0, sy = 0;
    const sv = surfVel(k.col, k.px, k.py);
    sx = sv.x; sy = sv.y;
    if (k.ang) { sx += -k.ang.w * (k.py - k.ang.cy); sy += k.ang.w * (k.px - k.ang.cx); }
    return { x: vx - sx, y: vy - sy };
  };

  // 3) 衝突速度の記録（破損判定）
  for (const k of contacts) {
    if (k.pen < -0.005) continue;
    const v = relVel(k);
    const vn = v.x * k.nx + v.y * k.ny;
    if (!k.col.noBreak && -vn > res.impact) { res.impact = -vn; res.impactCol = k.col; }
    if (!k.c.wheel) res.bodyHit = true;
    res.contacts.push(k);
    if (k.c.wheel) res.wheelCols.push(k.col);
  }

  // 4) 速度の拘束（逐次インパルス）
  const applyImpulse = (k, jx, jy) => {
    b.vx += jx / b.m; b.vy += jy / b.m;
    b.w += (k.rx * jy - k.ry * jx) / b.I;
    if (k.ang) {
      const ax = k.px - k.ang.cx, ay = k.py - k.ang.cy;
      k.ang.w -= (ax * jy - ay * jx) / k.ang.I;
    }
  };
  for (let it = 0; it < 10; it++) {
    for (const k of contacts) {
      if (k.pen < -0.005) continue;
      const v = relVel(k);
      const vn = v.x * k.nx + v.y * k.ny;
      // 法線
      let dj = -vn / k.invM;
      const old = k.jn; k.jn = Math.max(0, old + dj); dj = k.jn - old;
      applyImpulse(k, k.nx * dj, k.ny * dj);
      // 接線（摩擦）
      const tx = -k.ny, ty = k.nx;
      const v2 = relVel(k);
      const vt = v2.x * tx + v2.y * ty;
      const rt = k.rx * ty - k.ry * tx;
      const invMt = 1 / b.m + (rt * rt) / b.I;
      let mu = k.c.wheel ? (k.col.grip ?? 0.015) : 0.12;
      let djt = -vt / invMt;
      const oldt = k.jt; const lim = mu * k.jn;
      k.jt = Math.max(-lim, Math.min(lim, oldt + djt)); djt = k.jt - oldt;
      applyImpulse(k, tx * djt, ty * djt);
    }
  }

  // 転がり抵抗（接地中の車輪の接線速度を少し減衰）
  let wheelGround = 0, tangential = 0;
  for (const k of contacts) {
    if (!k.c.wheel || k.pen < -0.005) continue;
    wheelGround++;
    const v = relVel(k);
    const tx = -k.ny, ty = k.nx;
    tangential += v.x * tx + v.y * ty;
  }
  if (wheelGround) {
    // 転がり抵抗：弱い速度比例の減衰＋一定の減速（足場ごとに col.damp / col.rollRes。ice は両方0）
    const k0 = contacts.find(k => k.c.wheel && k.pen >= -0.005);
    const sv = surfVel(k0.col, k0.px, k0.py);
    const damp = Math.exp(-(k0.col.damp ?? 0.1) * dt);
    let rx = (b.vx - sv.x) * damp, ry = (b.vy - sv.y) * damp;
    const rr = k0.col.rollRes ?? 0.35;
    if (rr > 0) {
      const sp = Math.hypot(rx, ry), dv = rr * dt;
      if (sp <= dv) { rx = 0; ry = 0; } else { rx -= rx / sp * dv; ry -= ry / sp * dv; }
    }
    b.vx = sv.x + rx; b.vy = sv.y + ry;
    tangential /= wheelGround;
  }
  b.grounded = wheelGround > 0;
  // 空中ではネジまるが姿勢を立て直す（ゆるい復元力＋回転の減衰）。縁からゆっくり落ちて一回転するのを防ぐ
  let bottomOn = 0, topOn = 0;
  for (const k of contacts) { if (k.pen < -0.005 || !k.c.wheel) continue; if (k.c.top) topOn++; else bottomOn++; }
  if (bottomOn + topOn === 0 || (bottomOn === 1 && topOn === 0)) {
    const target = Math.atan2(world.gx, -world.gy);
    let d = b.a - target;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // 荷台・角の円だけが床の角に乗って車輪が宙に浮いた状態（高中心）は、釣り合ってしまい動けなくなるので、強く立て直して車輪を着けさせる
    const onBody = bottomOn + topOn === 0 && contacts.some(k => k.pen >= -0.005);
    const K = (b.airRight ?? 16) * (bottomOn ? 0.8 : 1) * (onBody ? 3.5 : 1), C = b.airDamp ?? 4.5 * (onBody ? 1.6 : 1);
    b.w += (-K * Math.sin(d) - C * b.w) * dt;
  }
  // 地面に上の車輪だけが着いている間は立て直さない（逆さ走行）
  b.groundTangential = tangential;

  // 5) 位置の積分
  b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;

  // 6) 位置補正（めり込み解消、2回）
  for (let it = 0; it < 2; it++) {
    for (const c of b.circles) {
      const p = circleWorld(b, c);
      for (const col of cols) {
        if (col.off) continue;
        if (!colAABBHit(col, p.x, p.y, c.r)) continue;
        const k = contactPoint(col, p.x, p.y, c.r);
        if (!k || k.pen <= SLOP) continue;
        const rx = k.cx - b.x, ry = k.cy - b.y;
        const rn = rx * k.ny - ry * k.nx;
        const invM = 1 / b.m + (rn * rn) / b.I;
        const P = (k.pen - SLOP) * 0.8 / invM;
        b.x += k.nx * P / b.m; b.y += k.ny * P / b.m;
        b.a += rn * P / b.I * 0.5;
      }
    }
  }

  // 車輪の回転（見た目）。下の車輪と上の車輪を別々に
  const roll = (b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a));
  let tB = 0, nB = 0, tT = 0, nT = 0;
  for (const k of contacts) {
    if (!k.c.wheel || k.pen < -0.005) continue;
    const v = relVel(k), t = v.x * -k.ny + v.y * k.nx;
    if (k.c.top) { tT += t; nT++; } else { tB += t; nB++; }
  }
  const r0 = b.circles[0].r;
  if (nB) b.spinRate = -tB / nB / r0; else b.spinRate = (b.spinRate || 0) * Math.exp(-0.5 * dt);
  if (nT) b.spinRateT = -tT / nT / r0; else b.spinRateT = (b.spinRateT || 0) * Math.exp(-0.5 * dt);
  b.spinL += b.spinRate * dt; b.spinR = b.spinL;
  b.spinTL += b.spinRateT * dt; b.spinTR = b.spinTL;
  b.rollSpeed = roll;
  return res;
}

// 角運動する仕掛け（シーソー）の積分
export function stepAngular(ang, dt, limit) {
  ang.angle += ang.w * dt;
  ang.w *= Math.exp(-(ang.damp ?? 0.6) * dt);
  if (limit != null) {
    if (ang.angle > limit) { ang.angle = limit; if (ang.w > 0) ang.w = 0; }
    if (ang.angle < -limit) { ang.angle = -limit; if (ang.w < 0) ang.w = 0; }
  }
}

// 危険物との接触判定（hazards: collider と同形式）
export function hitsHazard(b, hazards) {
  for (const c of b.circles) {
    const p = circleWorld(b, c);
    for (const h of hazards) {
      if (h.off) continue;
      if (!colAABBHit(h, p.x, p.y, c.r)) continue;
      const k = contactPoint(h, p.x, p.y, c.r * 0.85);
      if (k) return h;
    }
  }
  return null;
}

// 詰み解消：荷台や角の円が床の角に乗ったり、車輪が角に挟まったりして、傾けても0.6秒以上動かないときに、小さく跳ねさせて外す。
// 車輪だけで直立して壁に押しつけている通常の停止には働かない。main.js と tools/sim の両方が毎ステップ呼ぶ。戻り値 true＝跳ねさせた
export function unstick(b, res, tilt, dt) {
  if (globalThis.process && process.env.NOUNSTICK) return false;
  const sp = Math.hypot(b.vx, b.vy);
  const a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
  const trapped = res.bodyHit || Math.abs(a) > 0.25;
  if (sp < 0.15 && Math.abs(tilt) > 0.3 && trapped && res.contacts.length) b.stuckT = (b.stuckT || 0) + dt;
  else b.stuckT = Math.min(0, b.stuckT || 0) + (b.stuckT < 0 ? dt : 0);
  if (b.stuckT > 0.6) {
    b.stuckT = -0.5;
    b.vy += 3.8; b.vx += Math.sign(tilt) * 1.2;
    return true;
  }
  return false;
}

// 大砲で撃たれた飛行中〜着地の直後は、衝撃で壊れない（launcher と同じ扱い）。地面に0.3秒着いたら通常に戻る。毎ステップ呼ぶ。戻り値 true＝破損判定の外
export function breakExempt(b, dt) {
  if (!b.cannonFlight) return false;
  if (b.grounded) { b.cfT = (b.cfT || 0) + dt; if (b.cfT > 0.3) { b.cannonFlight = false; b.cfT = 0; return false; } } else b.cfT = 0;
  return true;
}
