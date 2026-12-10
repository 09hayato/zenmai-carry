// ゼンマイ・キャリー 自作2D物理（x右, y上, 1単位=1m）
// 台車 = 1つの剛体に複数の円（車輪2つ・車体・角・ネジまる）を付けたもの。
// 地形・仕掛けは collider（線分カプセル seg / 円 circle）。動く collider は owner.velAt で速度を返す。
// seesaw のように角運動する collider は owner.ang = { cx, cy, I, w } を持ち、衝突の反作用で回る。

export const BREAK_SPEED = 7.5;
export const WHEEL_R = 0.32;

const SLOP = 0.01;

export function createCartBody(opts = {}) {
  // 車体は幅1.0×高さ1.0の角丸の箱（x ±0.5、y -0.35〜0.65、箱の中心は台車中心の0.15上）。
  // 四隅・辺の中央・中心に半径0.12の円を置いて箱の形にする。車輪は下の左右（models の wheelL/R の位置）。
  const wx = opts.wheelX ?? 0.55, wy = opts.wheelY ?? -0.15, wr = opts.wheelR ?? WHEEL_R;
  const rr = 0.12, ex = 0.5 - rr, y0 = -0.35 + rr, y1 = 0.65 - rr, ym = (y0 + y1) / 2;
  return {
    x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0,
    m: 1, I: 0.32,
    // 当たり判定の円（ローカル座標）。wheel=true は転がる（接線摩擦ほぼ無し）
    circles: [
      { lx: -wx, ly: wy, r: wr, wheel: true, id: 'wl' },
      { lx: wx, ly: wy, r: wr, wheel: true, id: 'wr' },
      { lx: -ex, ly: y0, r: rr, id: 'bl' }, { lx: ex, ly: y0, r: rr, id: 'br' }, { lx: 0, ly: y0, r: rr, id: 'bc' },
      { lx: -ex, ly: ym, r: rr, id: 'ml' }, { lx: ex, ly: ym, r: rr, id: 'mr' }, { lx: 0, ly: ym, r: rr + 0.05, id: 'mc' },
      { lx: -ex, ly: y1, r: rr, id: 'top' }, { lx: ex, ly: y1, r: rr, id: 'top' }, { lx: 0, ly: y1, r: rr, id: 'top' },
    ],
    spinL: 0, spinR: 0,
    grounded: false, groundTime: 0, airTime: 0,
  };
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
  // 継ぎ目・段差の角で車輪が後ろ向きに押し返されないよう、端点の接触で面の法線に近いときは面の法線を使う
  if (col.kind === 'seg' && (cT === 0 || cT === 1)) {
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
      let mu = k.c.wheel ? (k.col.grip ?? 0.015) : k.c.id === 'top' ? 0.5 : 0.12;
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
    const damp = Math.exp(-0.25 * dt);
    // 相対速度の接線成分だけ減衰させたいが簡略化として全体に軽くかける（面の速度は保つ）
    const k0 = contacts.find(k => k.c.wheel && k.pen >= -0.005);
    const sv = surfVel(k0.col, k0.px, k0.py);
    b.vx = sv.x + (b.vx - sv.x) * damp;
    b.vy = sv.y + (b.vy - sv.y) * damp;
    tangential /= wheelGround;
  }
  b.grounded = wheelGround > 0;
  // 空中ではネジまるが姿勢を立て直す（ゆるい復元力＋回転の減衰）。縁からゆっくり落ちて一回転するのを防ぐ
  const wheelsOn = new Set(contacts.filter(k => k.c.wheel && k.pen >= -0.005).map(k => k.c.id)).size;
  const bodyOn = contacts.some(k => k.c.id === 'top' && k.pen >= -0.005);
  if (wheelsOn < 2 && !bodyOn) {
    const target = Math.atan2(world.gx, -world.gy);
    let d = b.a - target;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const K = (b.airRight ?? 7) * (wheelsOn ? 0.8 : 1), C = b.airDamp ?? 3.5;
    b.w += (-K * Math.sin(d) - C * b.w) * dt;
  }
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

  // 車輪の回転（見た目）
  const roll = (b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a));
  if (b.grounded) { b.spinRate = -tangential / b.circles[0].r; }
  else { b.spinRate = (b.spinRate || 0) * Math.exp(-0.5 * dt); }
  b.spinL += b.spinRate * dt; b.spinR = b.spinL;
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
