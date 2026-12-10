// 仕掛けの実行時データ（当たり判定・危険物・動き・partState）
import { stepAngular } from './physics.js?v=20261210d';

const TAU = Math.PI * 2;
const seg = (ax, ay, bx, by, owner, extra = {}) => ({ kind: 'seg', ax, ay, bx, by, r: 0, owner, ...extra });
// 厚み0.3の足場：上面が (x1,y1)-(x2,y2)、下面は進行方向の右手側へ0.3。中心線を0.15ずらした半径0.15のカプセルで表す。
// 上の車輪と下の車輪の間（隙間約0.46）に足場をはさむ「上下の車輪ではさんだ走行」ができる。
const SLAB_T = 0.3;
function slab(x1, y1, x2, y2, owner, extra = {}) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const ox = dy / L * SLAB_T / 2, oy = -dx / L * SLAB_T / 2;   // 右手側（下側）へ
  const col = seg(x1 + ox, y1 + oy, x2 + ox, y2 + oy, owner, { r: SLAB_T / 2, ...extra });
  col.ox = ox; col.oy = oy;
  return col;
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
        const held = part.key === 'B' ? ctx.b : ctx.a;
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
        const pressed = (part.key === 'A' ? ctx.a : ctx.b);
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
        const held = part.key === 'B' ? ctx.b : ctx.a;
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
