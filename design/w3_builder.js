// design/w3_builder.js — 高山コース用の「部品つなぎ」ビルダー
// 左から右（d=+1）／右から左（d=-1）へカーソルを進めながら、足場・仕掛けを置く。
// 置くと同時に、その区間を自動操縦で通るための手順（plan）も作る（tools/sim/scripts_w3.mjs が使う）。
// 各セグメントの寸法は courses.js 冒頭のコメントと、c1〜c10 で自動操縦クリア済みの形に合わせてある。
import { G, W, lift, spring, seesaw, rotor, belt, fan, crumble, gate, hammer, spikes, cp, goal, sign, bolt, gold, bolts, shuttle, ice, gust, turntable, buoy, current, bounce, ferry, piston, plate, door, flipbelt, ablift, magnet, arc, wheel, cannon } from './course_kit.js?v=20261216c';

const f2 = (v) => +v.toFixed(3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Builder {
  constructor(id, name, { world = 3, theme = 'mountain', spawnX = 1.5 } = {}) {
    this.id = id; this.name = name; this.world = world; this.theme = theme;
    this.parts = []; this.plan = []; this.tags = [];
    this.x = -2; this.y = 0; this.d = 1; this.minY = 0; this.n = {}; this.zones = [];
    this.parts.push(W(-2, 0, 3.2));
    this.spawn = { x: spawnX, y: 0 };
  }
  // ---- 基本 ----
  X(a) { return f2(this.x + this.d * a); }
  put(...ps) { this.parts.push(...ps.flat()); return this; }
  step(fn, tunable = false) { fn.tunable = tunable; fn.label = this.label; this.plan.push(fn); return this; }
  count(t) { const k = this.n[t] ?? 0; this.n[t] = k + 1; return k; }
  floor(xa, ya, xb, yb, mk = G) { // x1<x2 で書く
    this.minY = Math.min(this.minY, ya, yb);
    return xa <= xb ? this.put(mk(f2(xa), f2(ya), f2(xb), f2(yb))) : this.put(mk(f2(xb), f2(yb), f2(xa), f2(ya)));
  }
  wall(a, y1, y2) { return this.put(W(this.X(a), f2(y1), f2(y2))); }
  say(text, a = 2) { return this.put(sign(this.X(a), this.y, text)); }
  boltsAlong(xa, ya, xb, yb, n) { if (n > 0) this.put(bolts(f2(xa), f2(ya), f2(xb), f2(yb), n)); return this; }
  cpAt(a) { return this.put(cp(this.X(a), this.y)); }
  // A/B キーで動く「もどらない仕掛け」（shuttle・turntable）を、ほかの A/B 操作で動かさないための間隔。
  // 台車が仕掛けの範囲から 14m 以内にいると押下が届く（game/parts.js）。届かないよう 16m 以上あける（足りなければ床をはさむ）
  guard(key, persist, p0, p1, b0 = p0, b1 = p1) {
    const GAP = 16, s = this.d * this.x;
    let extra = 0;
    for (const z of this.zones) {
      if (z.key !== key) continue;
      if (persist) extra = Math.max(extra, GAP - ((s + b0) - z.p1));
      if (z.persist) extra = Math.max(extra, GAP - ((s + p0) - z.b1));
    }
    if (extra > 0) this.flat(Math.ceil(extra));
    const s2 = this.d * this.x;
    this.zones.push({ key, persist, p0: s2 + p0, p1: s2 + p1, b0: s2 + b0, b1: s2 + b1 });
    return this;
  }
  // ---- 地面 ----
  flat(L, o = {}) {
    const x2 = this.X(L);
    this.floor(this.x, this.y, x2, this.y);
    this.boltsAlong(this.x + this.d * 1, this.y, this.x + this.d * (L - 1), this.y, o.n ?? Math.max(0, Math.round(L / 4)));
    if (o.cp) this.cpAt(o.cp === true ? L / 2 : o.cp);
    if (o.say) this.say(o.say, o.sayAt ?? 2);
    const xm = this.X(L - 5), v = o.v ?? 3.5;
    const st = function* (e, ob) {
      const xt = st.stop ? f2(x2 - (x2 >= xm ? 1 : -1) * st.stop) : x2;
      if (st.brake && L >= 7) { yield* ob.pass(xm, v); yield* ob.pass(xt, st.brake); } else if (st.brake) yield* ob.pass(xt, st.brake); else yield* ob.pass(x2, v);
    };
    this.step(st); this.lastFlat = st;
    this.x = x2; return this;
  }
  // 止まってから動かす区間の前は床（flat）にする（坂や仕掛けの直後は速度が残っていて止まれない）
  needFlat(L = 5) { if (this.plan[this.plan.length - 1] !== this.lastFlat) this.flat(L, { n: 1 }); return this; }
  // 次の区間が「止まってから動かす」ものなら、手前の床の終わりで速度を落とす（傾きの追従が遅いので止まれない）
  brake(v = 1.6) {
    const top = this.plan[this.plan.length - 1];
    if (top && top === this.lastFlat) top.brake = v;
    return this;
  }
  slope(L, dy, o = {}) {
    const x2 = this.X(L), y2 = this.y + dy;
    this.floor(this.x, this.y, x2, y2);
    this.boltsAlong(this.x + this.d * 1, this.y + dy * 1 / L, this.x + this.d * (L - 1), this.y + dy * (L - 1) / L, o.n ?? Math.max(0, Math.round(L / 4)));
    if (o.cp) this.put(cp(this.X(L / 2), f2(this.y + dy / 2)));
    this.step(function* (e, ob) { yield* ob.pass(x2, o.v ?? 3.5); });
    this.x = x2; this.y = y2; return this;
  }
  drop(h) { this.y = f2(this.y - h); return this; }   // 次の床を h だけ低く始める（h ≤ 2.2）
  crumbles(n = 5, o = {}) {
    const x0 = this.x;
    for (let i = 0; i < n; i++) this.floor(x0 + this.d * i * 1.25, this.y, x0 + this.d * (i + 1) * 1.25, this.y, crumble);
    this.boltsAlong(x0 + this.d * 1.5, this.y, x0 + this.d * (n * 1.25 - 1.5), this.y, o.n ?? 3);
    this.x = this.X(n * 1.25); const xe = this.x;
    this.step(function* (e, ob) { yield* ob.pass(xe, 4); });
    return this;
  }
  seesaw(len = 6, ang = 0.18, o = {}) {
    const cx = this.X(len / 2 + 0.1), xe = this.X(len + 0.1);
    this.put(seesaw(cx, this.y, len, ang));
    this.put(bolt(cx, f2(this.y + 1.1)));
    this.x = this.X(len + 0.15); this.y = f2(this.y - (len / 2 * Math.sin(ang) + 0.03)); this.minY = Math.min(this.minY, this.y);
    this.step(function* (e, ob) { yield* ob.pass(xe, 3); });
    return this;
  }
  belt(L, s = 1.8, o = {}) { // s>0 向かい風（進行と逆向きに流れる）, s<0 追い風
    const x2 = this.X(L);
    this.floor(this.x, this.y, x2, this.y, (a, b, c, dd) => belt(a, b, c, dd, f2(-this.d * s)));
    this.boltsAlong(this.x + this.d * 1, this.y, this.x + this.d * (L - 1), this.y, o.n ?? 3);
    this.step(function* (e, ob) { yield* ob.pass(x2, o.v ?? 3.2); });
    this.x = x2; return this;
  }
  // ---- 上り ----
  springRise(h, o = {}) { // 床の端にバネ板（幅2.2）→ 壁 → 高い床。h は 2.5〜4.0
    this.guard('B', false, 0, 2.2);
    this.brake();
    const d = this.d, y = this.y, cx = this.X(1.1), SO = globalThis.SPR?.so ?? 0.8, power = f2(Math.sqrt(19.6 * (h + 0.7)));
    this.put(spring(cx, y, 2.2, power));
    this.wall(2.2, y, y + h - 0.15);
    this.put(bolt(cx, f2(y + 2.0)), bolt(this.X(1.9), f2(y + h + 0.6)));
    this.minY = Math.min(this.minY, y);
    const x0 = this.x, xs = this.X(SO), xend = this.X(4.2), yEnd = y + h, lateY = globalThis.SPR?.late ?? 0.9;
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(xs, 1.3, 0.45);                     // 傾きの追従が遅いので、手前でゆっくりにして止まる
      yield* ob.waitUntil(() => Math.abs(b.x - xs) < 0.35 && Math.abs(b.vx) < 0.15, xs);
      ctl.b = true; yield* ob.wait(0.1, xs); ctl.b = false;
      // 上昇の前半は傾けず、壁の角を越えてから進行方向へ傾ける
      const K = globalThis.SPR?.k ?? 1, D = globalThis.SPR?.delay ?? 0;
      for (let t = 0; t < D; t += 1 / 120) { ctl.tilt = 0; yield; }
      for (; !(b.y > yEnd + 0.2 && (b.x - x0) * d > 3.3);) { ctl.tilt = d * K; yield; }
    });
    this.x = this.X(2.2); this.y = f2(y + h); return this;
  }
  liftUp(h, o = {}) { // 幅4.2のリフト（A）。h は 2.5〜6
    this.guard('A', false, 0, 4.2);
    this.brake();
    const d = this.d, y = this.y, k = this.count('lift');
    const xa = this.X(0), xb = this.X(4.2), cx = this.X(2.1);
    this.put(lift(Math.min(xa, xb), y, Math.max(xa, xb), y, 0, h, o.speed ?? 1.6));
    this.put(W(this.X(4.35), y, f2(y + Math.min(h - 1.2, 2.4))));
    this.put(bolt(cx, f2(y + 1.6 + h / 2)));
    const x0 = this.x, xout = this.X(9);
    this.step(function* (e, ob) {
      const { ctl, b } = e, lf = e.find('lift', k);
      yield* ob.go(cx, 3, 0.25);
      ctl.a = true; yield* ob.waitUntil(() => lf.state.offset.y > h - 0.01, cx);
      yield* ob.go(xout, 3, 0.25, () => (b.x - x0) * d > 5.3); ctl.a = false;
    });
    this.x = this.X(4.25); this.y = f2(y + h); return this;
  }
  fanRise(h, o = {}) { // 風で上がる。h は 3〜7
    this.brake(globalThis.FAN?.br ?? 1.2);
    const d = this.d, y = this.y, fx = this.X(2.2), fs = this.X(globalThis.FAN?.fs ?? 1.5), top = f2(y + h);
    this.floor(this.x, y, this.X(4.3), y);
    this.wall(4.3, y, top);
    this.put(fan(fx, y, 4.2, f2(h + (globalThis.FAN?.tp ?? 1.5)), 0, 11.5));
    for (let i = 1; i * 1.8 < h; i++) this.put(bolt(fx, f2(y + i * 1.8)));
    const ss = globalThis.FAN?.ss ?? 3.0;
    this.floor(this.X(ss), top, this.X(ss + 6), top);
    this.boltsAlong(this.X(4.5), top, this.X(7.5), top, 2);
    const x0 = this.x, xend = this.X(8);
    this.step(function* (e, ob) {
      const { b } = e;
      yield* ob.go(fs, 1.0, 0.45, () => b.y > y + 0.4);
      yield* ob.waitUntil(() => b.y > top + (globalThis.FAN?.trig ?? 0.5), fs);
      yield* ob.go(xend, 3, 0.3, () => (b.x - x0) * d > 5.5);
    });
    this.x = this.X(9.4); this.y = top; return this;
  }
  // ---- 渡り ----
  shuttleGap(L, rise = 0, o = {}) { // 横移動リフト（A）。足場の幅 w。L = 隙間を含む全長
    const w0 = o.w ?? 3.2; this.guard('A', false, 0, L);   // 離すと自動で始点へ戻るので、ほかの A 操作で動いてもよい（もどらない仕掛けではない）
    this.brake();
    const d = this.d, y = this.y, w = o.w ?? 3.2, k = this.count('shuttle');
    const ra = this.X(w / 2), rb = this.X(L - w / 2);
    this.put(shuttle(ra, y, rb, f2(y + rise), w, o.speed ?? 1.2));
    this.minY = Math.min(this.minY, y);
    this.put(bolt(this.X(L / 2), f2(y + 1.4 + rise / 2)));
    const xs = f2(this.x), xend = this.X(L + 3), x0 = this.x;
    this.step(function* (e, ob) {
      const { ctl, b } = e, sh = e.find('shuttle', k), pt = sh.part;
      yield* ob.go(ra - 0.0, 1.2, 0.9);                // 足場の中央に止まる
      ctl.a = true;
      let I = 0;
      while (sh.state.u < 0.995) {                     // 足場の中心を追う（速度を合わせる）
        const cx = pt.x1 + sh.state.offset.x, vp = sh.state.press ? d * (o.speed ?? 1.2) : 0;
        const vT = vp + clamp((cx - b.x) * 2, -1, 1);
        I = clamp(I + (vT - b.vx) * (1 / 120) * 0.4, -0.6, 0.6);
        ctl.tilt = clamp((vT - b.vx) * 0.3 + I, -1, 1);
        yield;
      }
      yield* ob.go(xend, 3, 0.3, () => (b.x - x0) * d > L + 1.2); ctl.a = false;
    });
    this.x = this.X(L); this.y = f2(y + rise); return this;
  }
  turntableRise(rise, len = 8, o = {}) { // 回る板（B）。向きは進行方向に上る側（d=+1 で右端が上がる／d=-1 では左端）
    this.guard('B', true, 0, len + 0.1, len / 2 + 0.05 - Math.max(len, 4), len / 2 + 0.05 + Math.max(len, 4));
    this.brake();
    const d = this.d, y = this.y, k = this.count('turntable'), cx = this.X(len / 2 + 0.05);
    const th = Math.asin(rise / (len / 2 + 0.0)) , target = th + 0.02;
    this.put(turntable(cx, y, len, o.speed ?? 30));
    this.put(bolt(cx, f2(y + 1.5)));
    this.minY = Math.min(this.minY, y - 3);
    const x0 = this.x, xe = this.X(len + 0.1 + 4);
    this.step(function* (e, ob) {
      const { ctl, b } = e, tt = e.find('turntable', k);
      yield* ob.go(cx, 2.5, 0.25);
      ctl.b = true;
      for (;;) {
        const ang = d > 0 ? tt.state.angle : 2 * Math.PI - tt.state.angle;
        if (ang >= target && ang < Math.PI) break;
        ctl.tilt = clamp(d * ang / 0.59 + ((cx - b.x) * 1.6 - b.vx) * 0.8, -1, 1);   // 板の傾きに合わせて重力も傾けて、真ん中にとどまる
        yield;
      }
      ctl.b = false;
      yield* ob.go(xe, 3, 0.3, () => (b.x - x0) * d > len + 1.0);
    });
    this.x = this.X(len + 0.1); this.y = f2(y + rise); return this;
  }
  // ---- 仕掛け ----
  hammerRun(o = {}) { // 振り子ハンマーの下をタイミングよく抜ける。前に 3.5、後ろに 5 の床
    this.brake();
    const d = this.d, y = this.y, len = o.len ?? 3, amp = o.amp ?? 1.4, period = o.period ?? 4, base = o.ph ?? 0.5;
    const px = this.X(5), xw = this.X(1.5), xe = this.X(10);
    this.floor(this.x, y, xe, y);
    this.put(hammer(px, f2(y + 1.7 + len), len, amp, period));
    this.boltsAlong(this.X(6.5), y, this.X(9), y, 2);
    this.step(function* (e, ob, t) {
      const { b, S } = e;
      yield* ob.go(xw, 3, 0.3);
      const target = (base + t) % 1;
      yield* ob.waitUntil(() => { const q = (S.t % period) / period; return Math.abs(q - target) < 0.01; }, xw);
      yield* ob.pass(xe, 4);
    }, true);
    this.x = xe; return this;
  }
  gustGate(L = 6, o = {}) { // 向かい風。OFF の間に走り抜ける。前3＋L＋後3 の床
    this.brake();
    const d = this.d, y = this.y, period = o.period ?? 6, duty = o.duty ?? 0.4, ph = o.phase ?? 0, fxv = f2(-d * (o.fx ?? 7));
    const gx = this.X(3 + L / 2), x2 = this.X(6 + L), xs = this.X(0.6);
    this.floor(this.x, y, x2, y);
    this.put(gust(gx, y, L, 3.6, fxv, 0, period, duty, ph));
    this.boltsAlong(this.X(4.5), y, this.X(1.5 + L), y, 2);
    this.step(function* (e, ob, t) {
      const { S } = e;
      yield* ob.go(xs, 2.5, 0.3);
      const off0 = duty * period + 0.15 + t;
      yield* ob.waitUntil(() => { const tc = (((S.t + ph * period) % period) + period) % period; return tc >= off0 && tc < off0 + 0.1; }, xs);
      yield* ob.pass(x2, 4);
    }, true);
    this.x = x2; return this;
  }
  gateRun(o = {}) { // 門（A）：前に 2、門、後ろに 3
    this.guard('A', false, 1.5, 4.5);
    this.brake();
    const d = this.d, y = this.y, k = this.count('gate'), gx = this.X(3), xe = this.X(7);
    this.floor(this.x, y, xe, y);
    this.put(gate(gx, y, 2.4));
    this.boltsAlong(this.X(4.2), y, this.X(6.5), y, 2);
    this.step(function* (e, ob) {
      const { ctl, b } = e, g = e.find('gate', k), xs = d > 0 ? gx - 1.5 : gx + 1.5;
      yield* ob.go(xs, 2.5, 0.25);
      ctl.a = true; yield* ob.waitUntil(() => g.state.open > 0.95, xs);
      yield* ob.go(xe, 2.5, 0.3, () => (b.x - gx) * d > 2.2); ctl.a = false;
    });
    this.x = xe; return this;
  }
  rotorSweep(o = {}) { // 頭上を回る大きな腕（c3 と同じ形）。床は続いている
    const d = this.d, y = this.y, r = o.r ?? 4, sp = o.speed ?? 0.35, cx = this.X(10), xe = this.X(20);
    this.floor(this.x, y, xe, y);
    this.put(rotor(cx, f2(y + 4.4), r, 2, f2(sp)));
    this.boltsAlong(this.X(3), y, this.X(8), y, 2); this.put(gold(cx, f2(y + 1.5)));
    this.boltsAlong(this.X(12), y, this.X(17), y, 2);
    const xa = f2(cx - d * 5.5);
    this.step(function* (e, ob) {
      const { b } = e;
      yield* ob.go(xa, 3, 0.3);
      yield* ob.go(cx, 2, 0.4, () => (b.x - cx) * d > -0.5);
      yield* ob.go(xe, 3, 0.4, () => (b.x - cx) * d > 5.5);
    }, false);
    this.x = xe; return this;
  }
  iceRun(L, dy = 0, o = {}) {
    const x2 = this.X(L), y2 = f2(this.y + dy);
    this.floor(this.x, this.y, x2, y2, ice);
    this.boltsAlong(this.x + this.d * 1.2, this.y + dy * 1.2 / L, this.x + this.d * (L - 1.2), this.y + dy * (L - 1.2) / L, o.n ?? Math.max(1, Math.round(L / 4)));
    if (o.cp) this.put(cp(this.X(L / 2), f2(this.y + dy / 2)));
    this.step(function* (e, ob) { yield* ob.pass(x2, o.v ?? 2.6); });
    this.x = x2; this.y = y2; return this;
  }
  buoyRun(n = 2, o = {}) { // 浮き台（氷の浮島）をわたる。乗ると沈むので、台ごとに 0.35 ずつ低くしてある。台は幅3.4、台と床の間は0.3
    const w = o.w ?? 3.4, g = 0.3, y0 = this.y;
    let a = 0;
    for (let i = 0; i < n; i++) {
      this.put(buoy(this.X(a + g + w / 2), f2(y0 - 0.35 * i), w, 0.5, 0.15, 3.2 + i * 0.4));
      a += g + w;
    }
    this.put(bolt(this.X(a / 2), f2(y0 + 1.0)));
    this.y = f2(y0 - 0.35 * n); this.minY = Math.min(this.minY, this.y - 2);
    const xe = this.X(a + g);
    this.step(function* (e, ob) { yield* ob.pass(xe, 3); });
    this.x = xe; return this;
  }
  currentRun(L = 10, o = {}) { // 海流（雪解け水の流れ）：向かい風。床の上を通りぬける
    const y = this.y, x2 = this.X(L);
    this.floor(this.x, y, x2, y);
    this.put(current(this.X(L / 2), y, L - 1, 3.2, f2(-this.d * (o.fx ?? 4.2)), 0));
    this.boltsAlong(this.X(1.5), y, this.X(L - 1.5), y, o.n ?? 3);
    this.step(function* (e, ob) { yield* ob.pass(x2, 3.2); });
    this.x = x2; return this;
  }
  goldNook(o = {}) { // 寄り道：バネ板で左上の棚に跳び、黄金の歯車を取って、棚の右端からバネ板へ降りて続きへ。棚の下は台車が通れる
    this.guard('B', false, 8, 10.2);
    this.brake();
    const d = this.d, y = this.y, hs = 2.6, power = f2(Math.sqrt(19.6 * (hs + 0.7)));
    const xe = this.X(15);
    this.floor(this.x, y, this.X(8), y);
    this.put(spring(this.X(9.1), y, 2.2, power));
    this.floor(this.X(10.2), y, xe, y);
    this.floor(this.X(2.8), y + hs, this.X(7.2), y + hs);
    this.put(gold(this.X(5), f2(y + hs + 0.9)), bolt(this.X(9.1), f2(y + 2.0)), bolt(this.X(7.6), f2(y + hs + 1.4)));
    this.boltsAlong(this.X(1), y, this.X(6), y, 2);
    this.minY = Math.min(this.minY, y);
    const xs = this.X(8.7), xg = this.X(5), x0 = this.x, xp = this.X(8);
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(xs, 2.5, 0.15);
      yield* ob.waitUntil(() => Math.abs(b.x - xs) < 0.1 && Math.abs(b.vx) < 0.12, xs);
      ctl.b = true; yield* ob.wait(0.1, xs); ctl.b = false;
      yield* ob.go(xg, 3, 0.3, () => (b.x - x0) * d < 5.6 && b.y > y + hs + 0.2);
      yield* ob.go(xg, 2, 0.3);                       // 歯車
      yield* ob.go(xe, 2.5, 0.3, () => (b.x - x0) * d > 11);
    });
    this.x = xe; return this;
  }
  // ---- v5 の新ギミック ----
  // プレス。n 本を gap ごとに並べる（周期は period、下りる割合 duty。位相は本ごとにずらす）。足場の高さ＋2.7 が先端の下端（上げたとき）
  pistonRun(n = 1, o = {}) {
    this.needFlat();
    this.brake();
    const d = this.d, y = this.y, period = o.period ?? 4.5, duty = o.duty ?? 0.3, len = o.len ?? 2.4, w = o.w ?? 1.6, gap = o.gap ?? 8;
    const first = 6.5, xs = [];
    for (let i = 0; i < n; i++) xs.push(first + i * gap);
    const xe = this.X(first + (n - 1) * gap + 4.5);
    this.floor(this.x, y, xe, y);
    const ids = [];
    xs.forEach((a, i) => { ids.push(this.count('piston')); this.put(piston(this.X(a), f2(y + (o.h ?? 2.7)), len, w, period, duty, f2(((o.ph ?? 0) + i * (o.dph ?? 0.4)) % 1))); });
    xs.forEach((a, i) => { if (i < n - 1) this.boltsAlong(this.X(a + 2), y, this.X(a + gap - 2), y, 1); });
    this.boltsAlong(this.X(0.8), y, this.X(2), y, 1);
    const x0 = this.x, t0 = Math.max(1.0, period * (1 - duty)), start = o.start ?? 0.55;
    this.step(function* (e, ob, t) {
      const { S } = e;
      for (let i = 0; i < n; i++) {
        const ps = e.find('piston', ids[i]), px = ps.part.x, xw = f2(px - d * (o.wait ?? 2.4)), xo = f2(px + d * (i < n - 1 ? 1.75 : 2.5));
        yield* ob.go(xw, 2.5, 0.3);
        const q0 = start + t * (t0 - 2.2 - start);   // 戻りきった直後から走り出す
        yield* ob.waitUntil(() => { const tc = (((S.t + ps.part.phase * period) % period) + period) % period; return tc >= q0 && tc < q0 + 0.06; }, xw);
        yield* ob.pass(xo, i < n - 1 ? (o.v ?? 4) : (o.v ?? 4));
      }
    }, true);
    this.x = xe; return this;
  }
  // 踏み板と扉。板（幅 pw）に乗ると扉が開き、離れて 1.2 秒で閉まる。板の端から扉まで gap
  plateDoor(o = {}) {
    this.needFlat();
    this.brake();
    const d = this.d, y = this.y, pw = o.pw ?? 2.0, gap = o.gap ?? 1.5, dh = o.h ?? 3, k = this.count('plate'), id = `${this.id}_d${k}`;
    const pc = 3.5 + pw / 2, dx = pc + pw / 2 + gap, xe = this.X(dx + 5);
    this.floor(this.x, y, xe, y);                     // 床は途切れさせない（板の沈み0.12が段差になって台車が引っかかるため。板は床の上面に重ねる）
    this.put(plate(this.X(pc), y, id, pw));
    this.put(door(this.X(dx), y, id, dh));
    this.boltsAlong(this.X(dx + 1.5), y, this.X(dx + 4), y, 2);
    this.minY = Math.min(this.minY, y);
    const xp = this.X(pc), xt = this.X(dx + 4);
    this.step(function* (e, ob) {
      const dr = e.find('door', k);
      yield* ob.go(xp, 2.5, 0.2);
      yield* ob.waitUntil(() => dr.state.open > 0.95, xp);
      yield* ob.pass(xt, o.v ?? 3.6);
    });
    this.x = xe; return this;
  }
  // 向きが変わるベルト。L の長さ、period ごとに反転
  flipbeltRun(L = 12, o = {}) {
    const d = this.d, y = this.y, x2 = this.X(L), period = o.period ?? 6, sp = o.speed ?? 1.8;
    const xa = Math.min(this.x, x2), xb = Math.max(this.x, x2);
    this.minY = Math.min(this.minY, y);
    this.put(flipbelt(f2(xa), y, f2(xb), y, sp, period, o.phase ?? 0));
    this.boltsAlong(this.x + d * 1.5, y, this.x + d * (L - 1.5), y, o.n ?? 3);
    this.step(function* (e, ob) { yield* ob.pass(x2, o.v ?? 3.4); });
    this.x = x2; return this;
  }
  // 雲のトランポリン：乗ると自動で跳ね上がる。幅2.4、壁、高い床。h は 2.5〜4
  bounceRise(h, o = {}) { // h は 5〜6.5（バウンスは 8.5 以上で大きく跳ぶ。それより低い段はバネ板を使う）
    this.brake(1.0);
    const d = this.d, y = this.y, cx = this.X(1.2), BW = 2.4, power = f2(o.power ?? (8.5 + (h + 0.9 - 5.34) / 1.25 + (globalThis.BNC?.dp ?? 0.3)));
    this.put(bounce(cx, y, BW, power));
    this.wall(BW, y, y + h - 0.15);
    this.put(bolt(this.X(0.9), f2(y + 2.2)), bolt(this.X(1.1), f2(y + h - 0.6)));
    this.minY = Math.min(this.minY, y);
    const x0 = this.x, yEnd = y + h, so = globalThis.BNC?.so ?? 0.6, xs = this.X(so);
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(xs, 1.0, 0.3);                       // ゆっくり板に乗る（乗ると自動で跳ねる）
      const K = globalThis.BNC?.k ?? 1, D = globalThis.BNC?.delay ?? 0;
      for (let t = 0; t < D; t += 1 / 120) { ctl.tilt = 0; yield; }
      for (; !(b.y > yEnd + 0.2 && (b.x - x0) * d > BW + 1.1);) { ctl.tilt = d * K; yield; }
    });
    this.x = this.X(BW); this.y = f2(y + h); return this;
  }
  // 自動往復足場で渡る。L=全長（足場の中心の移動 = L - w）、rise=高さの差
  ferryGap(L, rise = 0, o = {}) {
    this.flat(3, { n: 0 }); { const t = this.lastFlat; t.brake = 1.2; t.stop = 2.0; }
    const d = this.d, y = this.y, w = o.w ?? 2.4, sp = o.speed ?? 1.0, k = this.count('ferry');
    const ra = this.X(w / 2 + 0.2), rb = this.X(L - w / 2 - 0.2);
    const part = { ...ferry(ra, y, rb, f2(y + rise), w, sp, o.pause ?? 1.5), phase: o.phase ?? 0 };
    this.put(part);
    this.minY = Math.min(this.minY, y);
    this.put(bolt(this.X(L / 2), f2(y + 1.4 + rise / 2)));
    const xend = this.X(L + 3), x0 = this.x, xw = f2(x0 - d * 1.5);
    this.step(function* (e, ob) {
      const { b } = e, fr = e.find('ferry', k), pt = fr.part, dir0 = Math.sign(pt.x2 - pt.x1) || d;
      yield* ob.go(xw, 2.5, 0.3);
      // 足場がこちらの端に来るのを待つ
      yield* ob.waitUntil(() => fr.state.u < 0.12 && fr.state.dir < 0, xw);   // 足場がもどってくる途中で乗りに行く（止まっている間に間に合う）
      let I = 0;
      while (fr.state.u < 0.995) {
        const cx = pt.x1 + fr.state.offset.x, vp = fr.state.dir > 0 ? dir0 * sp : fr.state.dir < 0 ? -dir0 * sp : 0;
        const lim = Math.abs(b.x - cx) > 1.3 ? 2.5 : 1;     // 乗るまでは速く、乗ったら足場の中心を追う
        const vT = vp + clamp((cx - b.x) * 2, -lim, lim);
        I = clamp(I + (vT - b.vx) * (1 / 120) * 0.4, -0.6, 0.6);
        e.ctl.tilt = clamp((vT - b.vx) * 0.3 + I, -1, 1);
        yield;
      }
      yield* ob.go(xend, 3, 0.3, () => (b.x - x0) * d > L + 1.2);
    });
    this.x = this.X(L); this.y = f2(y + rise); return this;
  }
  // ---- v6：A+B 両押しの仕掛け ----
  // ABリフト：A と B を両方押している間だけ進む。足場の上で両押しのまま傾けて中心を追う（shuttleGap と同じ形）。L=全長、rise=高さの差
  abliftHop(L, rise = 0, o = {}) {
    this.flat(3, { n: 0 }); { const t = this.lastFlat; t.brake = 1.2; t.stop = 1.5; }
    const d = this.d, y = this.y, w = o.w ?? 3.2, sp = o.speed ?? 1.2, k = this.count('ablift');
    const ra = this.X(w / 2 + 0.2), rb = this.X(L - w / 2 - 0.2);
    this.put({ ...ablift(ra, y, rb, f2(y + rise), w, sp) });
    this.minY = Math.min(this.minY, y);
    this.put(bolt(this.X(L / 2), f2(y + 1.4 + rise / 2)));
    const x0 = this.x, xend = this.X(L + 3);
    this.step(function* (e, ob) {
      const { ctl, b } = e, ab = e.find('ablift', k), pt = ab.part;
      yield* ob.go(f2(x0 + d * 0.6), 1.5, 0.3);
      ctl.a = ctl.b = true;                              // 両押しのまま足場に乗って中心を追う
      let I = 0;
      while (ab.state.u < 0.995) {
        const cx = pt.x1 + ab.state.offset.x, vp = ab.state.press ? d * sp * Math.abs(pt.x2 - pt.x1) / (Math.hypot(pt.x2 - pt.x1, pt.y2 - pt.y1) || 1) : 0;
        const lim = Math.abs(b.x - cx) > 1.3 ? 2 : 1;
        const vT = vp + clamp((cx - b.x) * 2, -lim, lim);
        I = clamp(I + (vT - b.vx) * (1 / 120) * 0.4, -0.6, 0.6);
        ctl.tilt = clamp((vT - b.vx) * 0.3 + I, -1, 1);
        yield;
      }
      yield* ob.go(xend, 3, 0.3, () => (b.x - x0) * d > L + 1.2); ctl.a = ctl.b = false;
    });
    this.x = this.X(L); this.y = f2(y + rise); return this;
  }
  // 磁石レールの壁のぼり：床 → 半径 r の弧 → 壁 → 弧 → 上の床。A+B を押しながら右へ傾けると壁を走って登る。h は 2r 以上
  magnetClimb(h, o = {}) {
    const r = o.r ?? 3, d = this.d, y = this.y;
    if (h < 2 * r) throw new Error('magnetClimb: h >= 2r');
    this.needFlat(); this.brake();
    const pts = [], N = 10, lead = 3, tail = 3;
    pts.push([0, 0], [lead, 0]);
    for (let i = 1; i <= N; i++) { const th = (Math.PI / 2) * i / N; pts.push([lead + r * Math.sin(th), r - r * Math.cos(th)]); }
    const wallTop = h - r;                                 // 壁の終わり（ここから上向きの弧）
    pts.push([lead + r, wallTop]);
    for (let i = 1; i <= N; i++) { const ph = (Math.PI / 2) * i / N; pts.push([lead + r + r - r * Math.cos(ph), wallTop + r * Math.sin(ph)]); }
    pts.push([lead + 2 * r + tail, h]);
    this.minY = Math.min(this.minY, y);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b2] = [pts[i], pts[i + 1]];
      this.put(magnet(this.X(a[0]), f2(y + a[1]), this.X(b2[0]), f2(y + b2[1])));
    }
    const xTop = lead + 2 * r + tail;
    this.put(bolt(this.X(lead + r - 1.0), f2(y + h / 2)), bolt(this.X(lead + 2 * r + 1), f2(y + h + 1.0)));
    const x0 = this.x, xe = this.X(xTop + 0.0), ytop = y + h;
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(f2(x0 + d * 1.0), 1.5, 0.3);
      ctl.a = ctl.b = true;
      const vT = o.v ?? 2.4;
      for (; !((b.x - x0) * d > lead + 2 * r + 0.5 && b.y > ytop - 0.3);) {
        const v = Math.hypot(b.vx, b.vy);
        ctl.tilt = d * clamp(0.35 + (vT - v) * 0.4, 0.1, 0.9);
        yield;
      }
      yield* ob.go(xe, 2, 0.3, () => (b.x - x0) * d > xTop - 0.6); ctl.a = ctl.b = false;
    });
    this.x = xe; this.y = f2(y + h); return this;
  }
  // ---- v7：塔（折り返して上へ）----
  // バネで折り返す：バネ板（幅2.6）→ 壁。上の床は手前側（来た向き）から始まり、ふたたび逆向きに進む。h は 2.5〜3.6
  springTurn(h, o = {}) {
    this.guard('B', false, 0, 2.6);
    this.brake();
    const d = this.d, y = this.y, PW = 2.6, cx = this.X(PW / 2), power = f2(Math.sqrt(19.6 * (h + 0.7)));
    this.put(spring(cx, y, PW, power));
    this.wall(PW, y, y + h - 0.15);
    this.put(bolt(cx, f2(y + 2.0)), bolt(this.X(-1.2), f2(y + h + 0.6)));
    this.minY = Math.min(this.minY, y);
    const x0 = this.x, xs = this.X(PW / 2 + (globalThis.SPR?.so2 ?? 0)), yEnd = y + h, xedge = this.X(-0.2);
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(xs, 1.3, 0.4);
      yield* ob.waitUntil(() => Math.abs(b.x - xs) < 0.3 && Math.abs(b.vx) < 0.15, xs);
      ctl.b = true; yield* ob.wait(0.1, xs); ctl.b = false;
      for (; !(b.y > yEnd - 0.1);) { ctl.tilt = 0; yield; }      // まっすぐ上がる
      for (; !(b.y > yEnd + 0.2 && (b.x - xedge) * d < -0.8);) { ctl.tilt = -d * (o.k ?? 1); yield; }
    });
    this.x = xedge; this.y = f2(y + h); this.d = -d; return this;
  }
  // リフトで折り返す：リフト（A、幅4.2）。上の床はリフトの手前の端から逆向きに続く。h は 4 以上
  liftTurn(h, o = {}) {
    this.guard('A', false, 0, 4.2);
    this.brake();
    const d = this.d, y = this.y, k = this.count('lift'), cx = this.X(2.1);
    const xa = this.X(0), xb = this.X(4.2);
    this.put(lift(Math.min(xa, xb), y, Math.max(xa, xb), y, 0, h, o.speed ?? 1.6));
    this.put(W(this.X(4.35), y, f2(y + h)));
    this.put(bolt(cx, f2(y + 1.6 + h / 2)));
    const x0 = this.x, xout = this.X(-6);
    this.step(function* (e, ob) {
      const { ctl, b } = e, lf = e.find('lift', k);
      yield* ob.go(cx, 3, 0.25);
      ctl.a = true; yield* ob.waitUntil(() => lf.state.offset.y > h - 0.01, cx);
      yield* ob.go(xout, 3, 0.25, () => (b.x - x0) * d < -1.2); ctl.a = false;
    });
    this.x = this.X(0); this.y = f2(y + h); this.d = -d; return this;
  }
  // ---- v7：ジェットコースター（c8 と同じ形）----
  // 床の上のレールに入り、k 段（奇数）のヘアピンで上り、長い下りで床へ戻る。傾き最大 90° の区間（tiltzone）つき。
  // 前に床 12m（助走の6mを含む）、あとに 20m の床を作る。レールの線は上の車輪の下端（床+1.1）。d=+1 のみ。
  coasterRun(o = {}) {
    this.needFlat(); this.brake(2);
    const RR = 3, k = o.k ?? 3, L = o.L ?? 33, y0 = this.y, R0 = 1.1;
    const H = 2 * RR * (k - 1), DL = Math.round(3.8 * H), x0 = this.x + 12;   // レール始点
    const xr = x0 + L, xl = x0 - 5;
    const Y = (j) => f2(y0 + R0 + 2 * RR * j);
    this.floor(this.x, y0, x0 + 8, y0);
    this.put(G(f2(x0), f2(y0 + 1.0), f2(x0 + 5), Y(0)), G(f2(x0 + 5), Y(0), f2(xr), Y(0)));
    for (let j = 0; j < k - 1; j++) {
      if (j % 2 === 0) { this.put(arc(xr, y0 + R0 + 2 * RR * j + RR, RR, -90, 90), G(xr, Y(j + 1), xl, Y(j + 1))); }
      else { this.put(arc(xl, y0 + R0 + 2 * RR * j + RR, RR, 270, 90, -5), G(xl, Y(j + 1), xr, Y(j + 1))); }
    }
    const xd = xr + DL;                                     // 下りの終わり
    this.put(G(f2(xr), Y(k - 1), f2(xd), f2(y0 + R0)));
    this.floor(xd - 3, y0, xd + 20, y0);
    this.put({ type: 'tiltzone', x1: f2(x0 - 1), x2: f2(xd + 4), maxTilt: 90 });
    // ボルト：車の中心の高さ（1段目 +0.8、さかさの段は線+0.4、上の段は線-0.6）
    const bl = [];
    for (let x = x0 + 8; x < xr - 3; x += 7) bl.push(bolt(f2(x), f2(y0 + 0.8)));
    for (let j = 1; j < k; j++) {
      const up = j % 2 === 1, yy = j === k - 1 ? Y(j) - 0.6 : Y(j) + 0.4;
      for (let i = 0; i < 4; i++) bl.push(bolt(f2(up ? xr - 3 - i * 8 : xl + 3 + i * 8), f2(yy)));
    }
    this.put(bl);
    if (o.gold) this.put(gold(f2(x0 + 18), f2(Y(1) + 0.4)));
    this.boltsAlong(xd + 2, y0, xd + 14, y0, 2);
    this.minY = Math.min(this.minY, y0);
    const V = o.v ?? 15, C = o.c ?? 0.45, xs = this.x, xend = f2(xd + 14);
    this.step(function* (e, ob) {
      const { ctl, b } = e;
      yield* ob.go(f2(x0 - 4), 2.5, 0.4);
      for (; !(b.x > xd - 1 && b.y < y0 + 3);) {
        const sgn = Math.abs(b.vx) > 1 ? Math.sign(b.vx) : 1;
        ctl.tilt = clamp((V - Math.abs(b.vx)) * 0.5, -C, C) * sgn;
        yield;
      }
      yield* ob.go(xend, 3, 0.4);
    });
    this.x = f2(xd + 20); this.y = y0; return this;
  }
  // ---- v8：観覧車・大砲 ----
  // 観覧車で上へ：ゴンドラ（水平な足場）が円を回る。足元の床（観覧車の最下点と同じ高さ）からゴンドラに乗り、右側を上って、上の床へ降りる。上がる高さは r+0.5
  wheelRise(o = {}) {
    // 右向き専用。床の最下点の高さに観覧車の最下点を合わせ、右側（上り側）で乗って運ばれ、上の床へ降りる。上がる高さ r-0.55（ゴンドラの上面は q.y より約0.39 低い）
    if (this.d < 0) throw new Error('wheelRise は右向き専用');
    this.needFlat(); this.brake(1.2);
    const d = 1, y0 = this.y, r = o.r ?? 5, n = o.n ?? 3, speed = o.speed ?? 16, ph = o.phase ?? 0, w = 2.4;
    const xcc = f2(this.x + 6.4), yc = f2(y0 + r);
    this.floor(this.x, y0, f2(xcc + 2.4), y0);
    this.put(wheel(xcc, yc, r, n, speed, ph, w));
    const yEx = f2(yc - 0.55), xEx = f2(xcc + r + 1.6);
    this.minY = Math.min(this.minY, y0 - 2);
    this.put(bolt(f2(xcc + 0.3), f2(y0 + 1.0)));            // 乗る場所で取れる位置
    this.floor(xEx, yEx, f2(xEx + 14), yEx);
    this.boltsAlong(xEx + 2, yEx, xEx + 8, yEx, 2);
    const om = speed * Math.PI / 180, TAU = Math.PI * 2, x0 = this.x, k = this.count('wheel');
    this.step(function* (e, ob) {
      const { ctl, b, S } = e, wh = e.find('wheel', k);
      const th = (i) => (((ph * TAU + i * TAU / n + om * S.t) % TAU) + TAU) % TAU;
      yield* ob.go(f2(xcc - 6.6), 2.5, 0.3);                                  // 観覧車の左の外で待つ（下りてくるゴンドラの下を通らない）
      let gi = -1;
      yield* ob.waitUntil(() => { for (let i = 0; i < n; i++) if (th(i) > 2.1 && th(i) < 2.6) { gi = i; return true; } return false; }, xcc - 6.6);
      yield* ob.go(f2(xcc + 0.3), 2.5, 0.2, () => (Math.abs(b.x - (xcc + 0.3)) < 0.25 && Math.abs(b.vx) < 0.3) || wh.state.gondolas[gi].x > xcc - 1.8);
      let I = 0;
      for (let N = 0; N < 120 * 40; N++) {
        const q = wh.state.gondolas[gi], vp = om * r * Math.abs(Math.sin(th(gi)));
        const wait = b.y < y0 + 1.1 && q.x < b.x - 0.9;                      // ゴンドラがまだ下りてくる途中：その場で待つ
        const lead = th(gi) > 5.75 ? 0.9 : 0;                                // 降りる直前は前よりに立って、傾きを前向きにしておく
        const vT = wait ? 0 : vp + clamp((q.x + lead - b.x) * 1.0, -0.8, 0.8) + (lead ? 0.6 : 0);
        I = clamp(I + (vT - b.vx) * (1 / 120) * 0.4, -0.6, 0.6);
        ctl.tilt = clamp((vT - b.vx) * 0.3 + I, -1, 1);
        if (!wait && q.y > yEx + 0.4 && (th(gi) > 5.5 || th(gi) < 1)) break;
        yield;
      }
      yield* ob.go(f2(xEx + 6), 3, 0.3, () => b.x - xEx > 3);
    });
    this.x = f2(xEx + 14); this.y = yEx; return this;
  }
  // 大砲で飛ぶ：床の端の砲口に入って B で発射、放物線で飛んで dy だけ高さが違う床へ。目安 angle 55・power 14 で水平に約 18m 飛んで 6m 落ちる
  cannonHop(dy = -3, o = {}) {
    this.guard('B', false, 0, 8);
    this.needFlat(); this.brake(1.2);
    const d = this.d, y = this.y, ang = o.angle ?? 55, p = o.power ?? 14, th = ang * Math.PI / 180;
    const vy0 = p * Math.sin(th), vx0 = p * Math.cos(th), h0 = 0.95 - 0.87 - dy;   // 砲口の高さ - 着地の高さ
    const t = (vy0 + Math.sqrt(vy0 * vy0 + 19.6 * h0)) / 9.8, dx = vx0 * t;
    const k = this.count('cannon'), lead = o.lead ?? 5;
    this.floor(this.x, y, this.X(lead), y);
    this.put(cannon(this.X(lead), y, d > 0 ? ang : 180 - ang, p));
    this.put(bolt(this.X(lead + dx / 2), f2(y + 0.95 + (vy0 * vy0) / 19.6 * 0.9)));
    const xl = lead + dx, yL = f2(y + dy);
    this.minY = Math.min(this.minY, y + Math.min(0, dy));
    this.floor(this.X(xl - 3.5), yL, this.X(xl + 6.5), yL);
    this.boltsAlong(this.X(xl + 1), yL, this.X(xl + 5), yL, 2);
    const xs = this.X(lead - 0.8), xland = this.X(xl);
    this.step(function* (e, ob) {
      const { ctl, b } = e, cn = e.find('cannon', k);
      yield* ob.go(xs, 1.2, 0.3, () => cn.state.loaded);
      yield* ob.waitUntil(() => cn.state.loaded, xs);
      yield* ob.wait(0.5, b.x);
      ctl.tilt = 0; ctl.b = true; yield* ob.wait(0.15, b.x); ctl.b = false;
      ctl.tilt = 0;
      for (let i = 0; i < 120 * 6 && !(b.vy < 0 && b.y < yL + 1.6); i++) { ctl.tilt = 0; yield; }
      yield* ob.waitUntil(() => b.y < yL + 0.7 && Math.abs(b.vy) < 0.6 && (b.x - xland) * d > -4, b.x);
      yield* ob.go(f2(xland + d * 4), 2, 0.4);
    });
    this.x = this.X(xl + 6.5); this.y = yL; return this;
  }
  // ---- 終わり ----
  finish() {
    const x2 = this.X(7);
    this.floor(this.x, this.y, x2, this.y);
    this.wall(7, this.y, this.y + 3.5);
    this.boltsAlong(this.X(1.5), this.y, this.X(4), this.y, 2);
    this.put(goal(this.X(5), this.y));
    const gx = this.X(5);
    this.step(function* (e, ob) { yield* ob.go(gx, 3, 0.3); });
    this.x = x2; return this;
  }
  build(par) {
    return {
      id: this.id, name: this.name, world: this.world, theme: this.theme,
      killY: f2(this.minY - 9), spawn: this.spawn, parts: this.parts, par,
    };
  }
}

// どの区間の手順かをログに出すため、セグメントの名前を step に付ける
for (const k of ['flat', 'slope', 'crumbles', 'seesaw', 'belt', 'springRise', 'liftUp', 'fanRise', 'shuttleGap', 'turntableRise', 'hammerRun', 'gustGate', 'gateRun', 'rotorSweep', 'iceRun', 'buoyRun', 'currentRun', 'goldNook', 'pistonRun', 'plateDoor', 'flipbeltRun', 'bounceRise', 'ferryGap', 'abliftHop', 'magnetClimb', 'springTurn', 'liftTurn', 'coasterRun', 'wheelRise', 'cannonHop', 'finish']) {
  const orig = Builder.prototype[k];
  Builder.prototype[k] = function (...a) {
    const top = !this._in;
    if (top) { this._in = true; this.label = `${k}(${a.filter((v) => typeof v === 'number').join(',')})@${this.x.toFixed(0)},${this.y.toFixed(1)}`; }
    const r = orig.apply(this, a);
    if (top) this._in = false;
    return r;
  };
}
