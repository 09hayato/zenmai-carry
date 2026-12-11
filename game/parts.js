// 仕掛けの実行時データ（当たり判定・危険物・動き・partState）
import { stepAngular } from './physics.js?v=20261211d';

const TAU = Math.PI * 2;
const seg = (ax, ay, bx, by, owner, extra = {}) => ({ kind: 'seg', ax, ay, bx, by, r: 0, owner, ...extra });
// 厚み0.3の足場：上面が (x1,y1)-(x2,y2)、下面は進行方向の右手側へ0.3。中心線を0.15ずらした半径0.15のカプセルで表す。
// 上の車輪と下の車輪の間（隙間約0.46）に足場をはさむ「上下の車輪ではさんだ走行」ができる。
const SLAB_T = 0.3;
function slab(x1, y1, x2, y2, owner, extra = {}) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const ox = dy / L * SLAB_T / 2, oy = -dx / L * SLAB_T / 2;   // 右手側（下側）へ
  // 急な足場（壁）の上端は、丸い端が面の端より r だけ上に出て床の角に段（こぶ）を作るので、上端を r*|uy| だけ縮めて面の端に合わせる
  const r = SLAB_T / 2, ux = dx / L, uy = dy / L;
  let sx1 = x1, sy1 = y1, sx2 = x2, sy2 = y2;
  if (!extra.noTrim && Math.abs(uy) > 0.8) {
    if (uy > 0) { sx2 -= ux * r * uy; sy2 -= uy * r * uy; } else { sx1 += ux * r * -uy; sy1 += uy * r * -uy; }
  }
  const col = seg(sx1 + ox, sy1 + oy, sx2 + ox, sy2 + oy, owner, { r, ...extra });
  col.ox = ox; col.oy = oy; col.slab = { x1, y1, x2, y2, ux, uy, L };
  return col;
}

// key を使う仕掛け：台車が近い（x±14m, y±8m）ときだけ A/B の押下を受け付ける（遠くの仕掛けが連動しないように）
const SIG = {};   // plate→door の信号（ctx.sig が無い場合の共有）
const KEY_NX = 14, KEY_NY = 8;
let comboAt = -1;   // 直近で ablift/magnet の近くにいた時刻（両押し中は単独の A/B 仕掛けを止める）
function comboHeld(rt, part, ctx) {
  const on = ctx.a && ctx.b;
  const near = nearPart(rt, part, ctx);
  rt.comboNear = near;
  if (near) comboAt = ctx.time;
  return on && near;
}
function nearPart(rt, part, ctx) {
  if (!ctx.cart || typeof ctx.cart.x !== 'number') return true;
  let b = rt.bb;
  if (!b) {
    const xs = [part.x, part.x1, part.x2].filter(v => v != null), ys = [part.y, part.y1, part.y2].filter(v => v != null);
    b = { x0: Math.min(...xs) - 3, x1: Math.max(...xs) + 3, y0: Math.min(...ys) - 3, y1: Math.max(...ys) + 3 };
  }
  const cx = ctx.cart.x, cy = ctx.cart.y;
  return cx >= b.x0 - KEY_NX && cx <= b.x1 + KEY_NX && cy >= b.y0 - KEY_NY && cy <= b.y1 + KEY_NY;
}
function keyHeld(rt, part, ctx, def) {
  if (ctx.a && ctx.b) { const d = ctx.time - comboAt; if (d >= 0 && d < 0.05) return false; }
  const on = (part.key || def) === 'B' ? ctx.b : ctx.a;
  if (!on) return false;
  if (!ctx.cart || typeof ctx.cart.x !== 'number') return true;
  let b = rt.bb;
  if (!b) {
    const xs = [part.x, part.x1, part.x2].filter(v => v != null), ys = [part.y, part.y1, part.y2].filter(v => v != null);
    const px = (part.len || part.w || 0) + (part.dx || 0), py = (part.h || 0) + (part.dy || 0);
    b = { x0: Math.min(...xs) - Math.abs(px), x1: Math.max(...xs) + Math.abs(px), y0: Math.min(...ys) - 3, y1: Math.max(...ys) + Math.abs(py) + 3 };
  }
  const cx = ctx.cart.x, cy = ctx.cart.y;
  const x0 = b.x0 ?? b.minX ?? b.l, x1 = b.x1 ?? b.maxX ?? b.r, y0 = b.y0 ?? b.minY ?? b.b, y1 = b.y1 ?? b.maxY ?? b.t;
  if (x0 == null || x1 == null || y0 == null || y1 == null) return true;
  return cx >= x0 - KEY_NX && cx <= x1 + KEY_NX && cy >= y0 - KEY_NY && cy <= y1 + KEY_NY;
}
const circ = (x, y, r, owner, extra = {}) => ({ kind: 'circle', x, y, r, owner, ...extra });

function baseState() {
  return { t: 0, offset: { x: 0, y: 0 }, angle: 0, open: 0, press: 0, shake: 0, fallen: false, active: false, collected: false };
}

// ctx: { a, b, time, sfx, cart:{x,y}, events[] }
export function createRuntime(part) {
  const rt = { part, type: part.type, state: baseState(), colliders: [], hazards: [], update() {}, reset() {} };
  const st = rt.state;
  switch (part.type) {
    case 'girder': {
      rt.colliders.push(slab(part.x1, part.y1, part.x2, part.y2, rt));
      break;
    }
    case 'conveyor': {
      const L = Math.hypot(part.x2 - part.x1, part.y2 - part.y1) || 1;
      const tx = (part.x2 - part.x1) / L, ty = (part.y2 - part.y1) / L;
      const v = { x: tx * (part.speed || 0), y: ty * (part.speed || 0) };
      rt.velAt = () => v;
      rt.colliders.push(slab(part.x1, part.y1, part.x2, part.y2, rt, { grip: 0.3 }));
      rt.update = (dt) => { st.t += dt; st.offset.x = 0; };
      break;
    }
    case 'lift': {
      const dx = part.dx || 0, dy = part.dy || 0, L = Math.hypot(dx, dy) || 1;
      const speed = part.speed || 2;
      let u = 0; const vel = { x: 0, y: 0 };
      const col = slab(part.x1, part.y1, part.x2, part.y2, rt);
      rt.colliders.push(col);
      rt.velAt = () => vel;
      rt.update = (dt, ctx) => {
        const held = keyHeld(rt, part, ctx, 'A');
        const prev = u;
        u += (held ? 1 : -1) * speed * dt / L;
        u = Math.max(0, Math.min(1, u));
        const du = (u - prev) * L / dt;
        vel.x = dx / L * du; vel.y = dy / L * du;
        if (Math.abs(du) > 0.01 && !rt.humming) { rt.humming = true; ctx.sfx.play('lift'); }
        if (Math.abs(du) <= 0.01) rt.humming = false;
        st.offset.x = dx * u; st.offset.y = dy * u; st.press = u;
        col.ax = part.x1 + col.ox + st.offset.x; col.ay = part.y1 + col.oy + st.offset.y;
        col.bx = part.x2 + col.ox + st.offset.x; col.by = part.y2 + col.oy + st.offset.y;
      };
      rt.reset = () => { u = 0; vel.x = vel.y = 0; st.offset.x = st.offset.y = 0; };
      break;
    }
    case 'launcher': {
      const w = part.w || 1.6, power = part.power || 11, RISE = 0.4;
      let phase = 'idle', off = 0, cd = 0, hold = 0; const vel = { x: 0, y: 0 };
      const col = seg(part.x - w / 2, part.y, part.x + w / 2, part.y, rt, { noBreak: true });
      rt.colliders.push(col);
      rt.velAt = () => vel;
      let prevB = false;
      rt.update = (dt, ctx) => {
        const pressed = keyHeld(rt, part, ctx, 'B');
        cd -= dt;
        if (pressed && !prevB && cd <= 0 && phase === 'idle') { phase = 'kick'; cd = 0.6; ctx.sfx.play('spring'); }
        prevB = pressed;
        const prev = off;
        if (phase === 'kick') { off += power * dt; if (off >= RISE) { off = RISE; phase = 'hold'; hold = 0.12; } }
        else if (phase === 'hold') { hold -= dt; if (hold <= 0) phase = 'back'; }
        else if (phase === 'back') { off -= 1.6 * dt; if (off <= 0) { off = 0; phase = 'idle'; } }
        vel.y = (off - prev) / dt;
        st.offset.y = off; st.press = off / RISE;
        col.ay = col.by = part.y + off;
      };
      rt.reset = () => { phase = 'idle'; off = 0; vel.y = 0; st.offset.y = 0; st.press = 0; col.ay = col.by = part.y; };
      break;
    }
    case 'seesaw': {
      const len = part.len || 4, lim = part.maxAngle ?? 0.35, mass = 1.4;
      const ang = { cx: part.x, cy: part.y, I: mass * len * len / 12, w: 0, angle: 0, damp: 0.8 };
      rt.ang = ang;
      const col = seg(0, 0, 0, 0, rt);
      rt.colliders.push(col);
      const place = () => {
        const c = Math.cos(ang.angle) * len / 2, s = Math.sin(ang.angle) * len / 2;
        col.ax = part.x - c; col.ay = part.y - s; col.bx = part.x + c; col.by = part.y + s;
        st.angle = ang.angle;
      };
      place();
      rt.update = (dt) => {
        // 板にかかる重力（左右対称なので回転力なし）＋ゆっくり水平に戻るごく弱いばね
        ang.w += -ang.angle * 0.6 * dt;
        stepAngular(ang, dt, lim);
        place();
      };
      rt.reset = () => { ang.angle = 0; ang.w = 0; place(); };
      break;
    }
    case 'rotor': {
      const r = part.r || 2, arms = part.arms || 4, w = part.speed ?? 0.6;
      let a = 0;
      rt.velAt = (x, y) => ({ x: -w * (y - part.y), y: w * (x - part.x) });
      const armCols = [];
      for (let i = 0; i < arms; i++) { const c = seg(0, 0, 0, 0, rt); armCols.push(c); rt.colliders.push(c); }
      rt.colliders.push(circ(part.x, part.y, r * 0.25, rt));
      const place = () => {
        for (let i = 0; i < arms; i++) {
          const th = a + i * TAU / arms;
          const c = armCols[i];
          c.ax = part.x; c.ay = part.y; c.bx = part.x + Math.cos(th) * r; c.by = part.y + Math.sin(th) * r;
        }
        st.angle = a;
      };
      place();
      rt.update = (dt) => { a += w * dt; place(); };
      break;
    }
    // ---- v3 の新ギミック ----
    case 'shuttle': {
      // 横移動リフト：レール (x1,y1)→(x2,y2) の上を、足場の上面の中心が動く。押している間は終点へ、離すと始点へ戻る
      const w = part.w || 2.4, speed = part.speed || 1.2;
      const L = Math.hypot(part.x2 - part.x1, part.y2 - part.y1) || 1;
      let u = 0, dir = 1, lock = false; const vel = { x: 0, y: 0 };
      const col = slab(0, 0, 1, 0, rt, { grip: 0.25 });
      rt.colliders.push(col); rt.velAt = () => vel;
      const place = () => {
        const px = part.x1 + (part.x2 - part.x1) * u, py = part.y1 + (part.y2 - part.y1) * u;
        col.ax = px - w / 2; col.bx = px + w / 2; col.ay = col.by = py + col.oy;
        st.offset.x = px - part.x1; st.offset.y = py - part.y1; st.u = u; st.dir = dir;
      };
      place();
      rt.update = (dt, ctx) => {
        // Aを押している間は終点へ、離したら始点へ自動で戻る（同じ速さ）
        const held = keyHeld(rt, part, ctx, 'A');
        const nu = Math.max(0, Math.min(1, u + (held ? 1 : -1) * speed * dt / L));
        const moving = nu !== u;
        const du = (nu - u) / dt;
        vel.x = (part.x2 - part.x1) * du; vel.y = (part.y2 - part.y1) * du;
        if (moving && !rt.humming) { rt.humming = true; ctx.sfx.play('lift'); }
        if (!moving) rt.humming = false;
        u = nu; st.press = moving ? 1 : 0; place();
      };
      rt.reset = () => { u = 0; dir = 1; lock = false; vel.x = vel.y = 0; st.press = 0; place(); };
      break;
    }
    // ---- v6 の新ギミック（A+B 同時押し）----
    case 'ablift': {
      // A と B を両方押している間だけ終点へ、片方でも離すと始点へ戻る。上面の中心が動く
      const w = part.w || 2.4, speed = part.speed || 1.2;
      const L = Math.hypot(part.x2 - part.x1, part.y2 - part.y1) || 1;
      let u = 0; const vel = { x: 0, y: 0 };
      const col = slab(0, 0, 1, 0, rt, { grip: 0.25 });
      rt.colliders.push(col); rt.velAt = () => vel;
      const place = () => {
        const px = part.x1 + (part.x2 - part.x1) * u, py = part.y1 + (part.y2 - part.y1) * u;
        col.ax = px - w / 2; col.bx = px + w / 2; col.ay = col.by = py + col.oy;
        st.offset.x = px - part.x1; st.offset.y = py - part.y1; st.u = u;
      };
      place();
      rt.update = (dt, ctx) => {
        const held = comboHeld(rt, part, ctx);
        const nu = Math.max(0, Math.min(1, u + (held ? 1 : -1) * speed * dt / L));
        const moving = nu !== u, du = (nu - u) / dt;
        vel.x = (part.x2 - part.x1) * du; vel.y = (part.y2 - part.y1) * du;
        if (moving && !rt.humming) { rt.humming = true; ctx.sfx.play('lift'); }
        if (!moving) rt.humming = false;
        u = nu; st.press = held && moving ? 1 : 0; place();
      };
      rt.reset = () => { u = 0; vel.x = vel.y = 0; st.press = 0; place(); };
      break;
    }
    case 'magnet': {
      // 磁石レール：見た目の違う足場。A+B 両押しの間は触れている車輪が吸い付く（物理は stepCart の world.mag）
      const col = slab(part.x1, part.y1, part.x2, part.y2, rt, { magnet: true, noTrim: false });
      rt.colliders.push(col);
      rt.update = (dt, ctx) => { st.active = comboHeld(rt, part, ctx); st.t += dt; };
      rt.reset = () => { st.active = false; };
      break;
    }
    // ---- v5 の新ギミック ----
    case 'bounce': {
      // 雲のトランポリン：車輪が乗ると自動で跳ね上げる（クールダウン0.5秒）。(x,y)=上面の中心
      const w = Math.max(2.2, part.w || 2.6), power = part.power || 12, RISE = 0.4;
      let phase = 'idle', off = 0, cd = 0, hold = 0; const vel = { x: 0, y: 0 };
      const col = seg(part.x - w / 2, part.y, part.x + w / 2, part.y, rt, { noBreak: true });
      rt.colliders.push(col); rt.velAt = () => vel;
      rt.touch = (ctx) => { rt.touched = ctx.time; };
      rt.update = (dt, ctx) => {
        cd -= dt;
        const touching = rt.touched != null && ctx.time - rt.touched < 0.05;
        if (touching && cd <= 0 && phase === 'idle') { phase = 'kick'; cd = 0.5; ctx.sfx.play('spring'); }
        const prev = off;
        if (phase === 'kick') { off += power * dt; if (off >= RISE) { off = RISE; phase = 'hold'; hold = 0.12; } }
        else if (phase === 'hold') { hold -= dt; if (hold <= 0) phase = 'back'; }
        else if (phase === 'back') { off -= 1.6 * dt; if (off <= 0) { off = 0; phase = 'idle'; } }
        vel.y = (off - prev) / dt;
        st.offset.y = off; st.press = off / RISE;
        col.ay = col.by = part.y + off;
      };
      rt.reset = () => { phase = 'idle'; off = 0; cd = 0; rt.touched = null; vel.y = 0; st.offset.y = 0; st.press = 0; col.ay = col.by = part.y; };
      break;
    }
    case 'ferry': {
      // 自動往復足場：時刻の関数なので画面外に出ても位相が狂わない。端で pause 秒停止
      const w = part.w || 2.4, speed = part.speed || 1.0, pause = part.pause ?? 1.0;
      const L = Math.hypot(part.x2 - part.x1, part.y2 - part.y1) || 1;
      const T = L / speed, cyc = 2 * (T + pause); const vel = { x: 0, y: 0 };
      const col = slab(0, 0, 1, 0, rt, { grip: 0.25 });
      rt.colliders.push(col); rt.velAt = () => vel;
      const uAt = (time) => {
        const tc = (((time + (part.phase || 0) * cyc) % cyc) + cyc) % cyc;
        if (tc < T) return { u: tc / T, d: 1 };
        if (tc < T + pause) return { u: 1, d: 0 };
        if (tc < 2 * T + pause) return { u: 1 - (tc - T - pause) / T, d: -1 };
        return { u: 0, d: 0 };
      };
      const place = (u) => {
        const px = part.x1 + (part.x2 - part.x1) * u, py = part.y1 + (part.y2 - part.y1) * u;
        col.ax = px - w / 2; col.bx = px + w / 2; col.ay = col.by = py + col.oy;
        st.offset.x = px - part.x1; st.offset.y = py - part.y1; st.u = u;
      };
      rt.update = (dt, ctx) => {
        const { u, d } = uAt(ctx.time);
        vel.x = (part.x2 - part.x1) * d * speed / L; vel.y = (part.y2 - part.y1) * d * speed / L;
        st.dir = d; place(u);
      };
      rt.reset = () => { vel.x = vel.y = 0; place(uAt(0).u); };
      place(uAt(0).u);
      break;
    }
    case 'piston': {
      // 周期プレス。y=上端、len=下りたときの長さ、w=幅。下りる0.6秒前から震え（st.warn）。ext 0=上 1=下
      const w = part.w || 1.6, len = part.len || 3, period = part.period || 4, duty = part.duty ?? 0.4, WARN = 0.6, DOWN = 0.15, UP = 0.4;
      const r = w / 2;
      const h = seg(part.x, 0, part.x, 0, rt, { r });
      rt.hazards.push(h);
      const t0 = Math.max(WARN + UP, period * (1 - duty));
      const calc = (time) => {
        const tc = (((time + (part.phase || 0) * period) % period) + period) % period;
        let ext = 0, warn = 0;
        if (tc < UP && duty > 0) ext = 1 - tc / UP;
        else if (tc < t0 - WARN) ext = 0;
        else if (tc < t0) warn = (tc - (t0 - WARN)) / WARN;
        else if (tc < t0 + DOWN) ext = (tc - t0) / DOWN;
        else ext = 1;
        // tc<UP の戻りは前周期から続く（ext=1 から戻る）
        if (tc >= UP && tc < t0 - WARN) ext = 0;
        const yb = part.y - ext * len;       // 先端の下端
        h.ax = part.x; h.bx = part.x; h.ay = yb + r; h.by = yb + r + len;
        h.off = ext < 0.05;
        st.ext = ext; st.warn = warn; st.t = time; st.offset.y = -ext * len;
        return ext;
      };
      let wasDown = false;
      rt.update = (dt, ctx) => {
        const ext = calc(ctx.time);
        if (ext > 0.9 && !wasDown && Math.abs(part.x - ctx.cart.x) < 10) ctx.sfx.play('land', 4);
        wasDown = ext > 0.9;
      };
      rt.reset = () => { wasDown = false; calc(0); };
      calc(0);
      break;
    }
    case 'plate': {
      // 踏み板：車輪が乗っている間、同じ id の door が開く。(x,y)=上面の中心
      const w = part.w || 1.6, DIP = 0.12; let dip = 0;
      const col = seg(part.x - w / 2, part.y, part.x + w / 2, part.y, rt, { noBreak: true });
      rt.colliders.push(col);
      rt.touch = (ctx) => { rt.touched = ctx.time; };
      rt.update = (dt, ctx) => {
        const cb = ctx.cart;
        const over = cb && typeof cb.x === 'number' && cb.grounded && Math.abs(cb.x - part.x) < w / 2 && cb.y - part.y > -0.3 && cb.y - part.y < 1.4;
        const on = over || (rt.touched != null && ctx.time - rt.touched < 0.1);
        dip = Math.max(0, Math.min(DIP, dip + (on ? 1 : -0.5) * dt));
        col.ay = col.by = part.y - dip;
        st.pressed = on; st.press = dip / DIP; st.offset.y = -dip;
        const sig = ctx.sig || SIG;
        if (on) { if (!sig[part.id]) ctx.sfx.play('gate'); sig[part.id] = ctx.time; }
      };
      rt.reset = () => { dip = 0; rt.touched = null; st.pressed = false; st.press = 0; st.offset.y = 0; col.ay = col.by = part.y; };
      break;
    }
    case 'door': {
      // 扉：同じ id の plate が最後に踏まれてから HOLD 秒は開いたまま。上にスライド（開閉 約0.6秒）
      const h = part.h || 3, travel = h + 0.2, SPEED = travel / 0.6, HOLD = 1.2;
      let off = 0, wasOpen = false; const vel = { x: 0, y: 0 };
      const col = seg(part.x, part.y, part.x, part.y + h, rt, { r: (part.w || 0.5) / 2 });
      rt.colliders.push(col); rt.velAt = () => vel;
      rt.update = (dt, ctx) => {
        const sig = ctx.sig || SIG;
        const open = sig[part.id] != null && ctx.time - sig[part.id] < HOLD;
        const prev = off;
        off = Math.max(0, Math.min(travel, off + (open ? SPEED : -SPEED) * dt));
        vel.y = (off - prev) / dt;
        if (open && !wasOpen) ctx.sfx.play('gate');
        wasOpen = open;
        st.offset.y = off; st.open = off / travel;
        col.ay = part.y + off; col.by = part.y + h + off;
      };
      rt.reset = () => { off = 0; wasOpen = false; vel.y = 0; st.offset.y = 0; st.open = 0; col.ay = part.y; col.by = part.y + h; };
      break;
    }
    case 'flipbelt': {
      // 向きが変わるベルト：period 秒ごとに反転。反転前の0.5秒は止まる（st.warn=1）
      const L = Math.hypot(part.x2 - part.x1, part.y2 - part.y1) || 1;
      const tx = (part.x2 - part.x1) / L, ty = (part.y2 - part.y1) / L, sp = part.speed || 2, period = part.period || 6;
      const v = { x: 0, y: 0 };
      rt.velAt = () => v;
      rt.colliders.push(slab(part.x1, part.y1, part.x2, part.y2, rt, { grip: 0.3 }));
      const calc = (time) => {
        const tt = time + (part.phase || 0) * period * 2;
        const k = Math.floor(tt / period), within = tt - k * period;
        const dir = (k % 2 === 0) ? 1 : -1;
        const stop = within > period - 0.5;
        v.x = stop ? 0 : tx * sp * dir; v.y = stop ? 0 : ty * sp * dir;
        st.dir = dir; st.warn = stop ? 1 : 0; st.t = time;
      };
      rt.update = (dt, ctx) => calc(ctx.time);
      rt.reset = () => calc(0);
      calc(0);
      break;
    }
    case 'buoy': {
      // 浮き台：波で上下に揺れ、乗るとゆっくり沈む（最大 sink）。(x,y)=上面の中心
      const w = part.w || 3, bob = part.bob ?? 0.25, period = part.period || 3.2, maxSink = part.sink ?? 0.8;
      const phase = part.phase ?? (part.x * 0.7);
      let sink = 0, lastY = part.y; const vel = { x: 0, y: 0 };
      const col = slab(part.x - w / 2, part.y, part.x + w / 2, part.y, rt);
      rt.colliders.push(col); rt.velAt = () => vel;
      rt.touch = (ctx) => { rt.touched = ctx.time; };
      const place = (time) => {
        const y = part.y + bob * Math.sin(TAU * time / period + phase) - sink;
        col.ay = col.by = y + col.oy;
        st.offset.y = y - part.y; st.press = maxSink > 0 ? sink / maxSink : 0; st.t = time;
        return y;
      };
      rt.update = (dt, ctx) => {
        const riding = rt.touched != null && ctx.time - rt.touched < 0.1;
        sink = Math.max(0, Math.min(maxSink, sink + (riding ? 0.4 : -0.7) * dt));
        const y = place(ctx.time);
        vel.y = (y - lastY) / dt; lastY = y;
      };
      rt.reset = () => { sink = 0; rt.touched = null; vel.y = 0; lastY = place(0); };
      lastY = place(0);
      break;
    }
    case 'ice': {
      // 凍った足場：転がり抵抗も摩擦もなし。止まるには逆に傾ける
      rt.colliders.push(slab(part.x1, part.y1, part.x2, part.y2, rt, { grip: 0.0, damp: 0, rollRes: 0 }));
      break;
    }
    case 'current': {
      // 海流：fan と同じ矩形（(x,y)=底辺中央、y〜y+h）に加速度 (fx,fy)
      const x0 = part.x - part.w / 2, x1 = part.x + part.w / 2, y0 = part.y, y1 = part.y + part.h;
      rt.force = (x, y) => (x >= x0 && x <= x1 && y >= y0 && y <= y1) ? { x: part.fx ?? 6, y: part.fy || 0 } : null;
      rt.update = (dt) => { st.t += dt; };
      break;
    }
    case 'gust': {
      // 突風：周期 period のうち duty の間だけ ON。ON の1.5秒前から warn が0→1に上がる
      const x0 = part.x - part.w / 2, x1 = part.x + part.w / 2, y0 = part.y, y1 = part.y + part.h;
      const period = part.period || 6, duty = part.duty ?? 0.5, ph = part.phase || 0, WARN = 1.5;
      st.on = false; st.warn = 0;
      rt.force = (x, y) => (st.on && x >= x0 && x <= x1 && y >= y0 && y <= y1) ? { x: part.fx ?? 6, y: part.fy || 0 } : null;
      const calc = (time) => {
        const tc = (((time + ph * period) % period) + period) % period;
        st.on = tc < duty * period;
        st.warn = st.on ? 0 : Math.max(0, Math.min(1, (tc - (period - WARN)) / WARN));
        st.open = st.on ? 1 : 0; st.t = time;
      };
      calc(0);
      rt.update = (dt, ctx) => calc(ctx.time);
      break;
    }
    case 'turntable': {
      // 回転橋：(x,y)=支点（板の上面の中心）、長さ len。押している間 speed°/秒（既定30、反時計回り）で回る
      const len = part.len || 4, wr = (part.speed ?? 30) * Math.PI / 180;
      let a = 0, wNow = 0;
      const col = slab(0, 0, 1, 0, rt, { grip: 0.06 });
      rt.colliders.push(col);
      rt.velAt = (x, y) => ({ x: -wNow * (y - part.y), y: wNow * (x - part.x) });
      const place = () => {
        const c = Math.cos(a) * len / 2, sn = Math.sin(a) * len / 2;
        const x1 = part.x - c, y1 = part.y - sn, x2 = part.x + c, y2 = part.y + sn;
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
        col.ox = dy / L * SLAB_T / 2; col.oy = -dx / L * SLAB_T / 2;
        col.ax = x1 + col.ox; col.ay = y1 + col.oy; col.bx = x2 + col.ox; col.by = y2 + col.oy;
        st.angle = a;
      };
      place();
      rt.update = (dt, ctx) => {
        const held = keyHeld(rt, part, ctx, 'B');
        wNow = held ? wr : 0; a += wNow * dt; st.press = held ? 1 : 0; place();
        if (held && !rt.humming) { rt.humming = true; ctx.sfx.play('gate'); }
        if (!held) rt.humming = false;
      };
      rt.reset = () => { a = 0; wNow = 0; place(); };
      break;
    }
    case 'fan': {
      const x0 = part.x - part.w / 2, x1 = part.x + part.w / 2, y0 = part.y, y1 = part.y + part.h;
      rt.force = (x, y) => (x >= x0 && x <= x1 && y >= y0 && y <= y1) ? { x: part.fx || 0, y: part.fy || 0 } : null;
      rt.update = (dt) => { st.t += dt; };
      break;
    }
    case 'crumble': {
      let phase = 'idle', timer = 0, fall = 0, fallV = 0;
      const col = slab(part.x1, part.y1, part.x2, part.y2, rt);
      rt.colliders.push(col);
      rt.touch = (ctx) => { if (phase === 'idle') { phase = 'shake'; timer = 0.8; ctx.sfx.play('crack'); } };
      rt.update = (dt, ctx) => {
        if (phase === 'shake') {
          timer -= dt; st.shake = 1 - timer / 0.8;
          if (timer <= 0) { phase = 'fall'; timer = 4; col.off = true; st.fallen = true; ctx.sfx.play('crumble'); }
        } else if (phase === 'fall') {
          timer -= dt; fallV += 12 * dt; fall += fallV * dt; st.offset.y = -Math.min(fall, 30);
          if (timer <= 0) rt.reset();
        }
      };
      rt.reset = () => { phase = 'idle'; timer = 0; fall = 0; fallV = 0; col.off = false; st.fallen = false; st.shake = 0; st.offset.y = 0; };
      break;
    }
    case 'gate': {
      const h = part.h || 2.5, travel = h + 0.2, SPEED = 4;
      let off = 0; const vel = { x: 0, y: 0 };
      const col = seg(part.x, part.y, part.x, part.y + h, rt, { r: 0.12 });
      rt.colliders.push(col);
      rt.velAt = () => vel;
      let wasOpen = false;
      rt.update = (dt, ctx) => {
        const held = keyHeld(rt, part, ctx, 'A');
        const prev = off;
        off = Math.max(0, Math.min(travel, off + (held ? SPEED : -SPEED) * dt));
        vel.y = (off - prev) / dt;
        if (held && !wasOpen && off > 0) ctx.sfx.play('gate');
        wasOpen = held;
        st.offset.y = off; st.open = off / travel;
        col.ay = part.y + off; col.by = part.y + h + off;
      };
      rt.reset = () => { off = 0; vel.y = 0; st.offset.y = 0; st.open = 0; col.ay = part.y; col.by = part.y + h; };
      break;
    }
    case 'hammer': {
      const len = part.len || 3, amp = part.amp ?? 1.0, period = part.period || 2.4;
      const arm = seg(part.x, part.y, part.x, part.y - len, rt, { r: 0.08 });
      const head = circ(part.x, part.y - len, 0.45, rt);
      rt.hazards.push(arm, head);
      let lastSide = 0;
      rt.update = (dt, ctx) => {
        const phi = amp * Math.sin(TAU * ctx.time / period);
        const hx = part.x + Math.sin(phi) * len, hy = part.y - Math.cos(phi) * len;
        arm.bx = hx; arm.by = hy; head.x = hx; head.y = hy;
        st.angle = phi; st.t = ctx.time;
        const side = Math.sign(phi);
        if (side !== lastSide && Math.abs(hx - ctx.cart.x) < 8) ctx.sfx.play('whoosh');
        lastSide = side;
      };
      break;
    }
    case 'spikes': {
      rt.hazards.push(circ(part.x, part.y, part.r || 0.6, rt));
      rt.update = (dt) => { st.angle += dt * 1.5; st.t += dt; };
      break;
    }
    case 'checkpoint': {
      rt.trigger = (cx, cy) => Math.hypot(cx - part.x, cy - (part.y + 0.6)) < 1.3;
      break;
    }
    case 'goal': {
      rt.trigger = (cx, cy) => Math.abs(cx - part.x) < 1.0 && cy > part.y - 0.5 && cy < part.y + 3.2;
      break;
    }
    case 'bolt': case 'goldgear': {
      rt.trigger = (cx, cy) => !st.collected && Math.hypot(cx - part.x, cy - part.y) < 0.6 + 0.55;
      rt.update = (dt) => { st.t += dt; st.angle += dt * 2; };
      rt.reset = () => {};
      break;
    }
    case 'sign': {
      rt.trigger = (cx, cy) => Math.abs(cx - part.x) < 2.5 && Math.abs(cy - part.y) < 3;
      break;
    }
  }
  return rt;
}

