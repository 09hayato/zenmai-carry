// 入力：キーボード・ジャイロ（DeviceOrientation）・UIのタッチ（ui.input）をまとめる
const DEAD_DEG = 5;      // ジャイロ：±5°は水平とみなす（超えた分から立ち上げる）

export function createInput(ui, getSettings) {
  const keys = new Set();
  const inp = {
    tilt: 0,            // なめらか後（-1..1）。1.0 = コースの maxTilt（度）
    keyTilt: 0, maxTiltDeg: 26,
    rawTilt: 0,
    a: false, b: false,
    pausePressed: false, retryPressed: false,
    gyro: { supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window, active: false, permission: 'unknown', value: null, base: null, lastEvent: 0 },
    override: null,     // テスト用
  };

  const onKey = (e, down) => {
    const k = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) e.preventDefault();
    if (down) {
      if (!keys.has(k)) {
        if (k === 'Escape' || k === 'KeyP') inp.pausePressed = true;
        if (k === 'KeyR') inp.retryPressed = true;
      }
      keys.add(k);
    } else keys.delete(k);
  };
  window.addEventListener('keydown', e => onKey(e, true));
  window.addEventListener('keyup', e => onKey(e, false));
  window.addEventListener('blur', () => keys.clear());

  // 画面の向き（0, 90, 180, 270）
  const screenAngle = () => {
    // UI が画面を CSS で90°回している間（画面の向き「横固定」）は、その向きの横持ちとして扱う
    const rot = ui ? (ui.rotation ?? (ui.rotated ? 90 : 0)) : 0;
    if (rot === 90) return 90;
    if (rot === -90 || rot === 270) return 270;
    const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
    return ((a % 360) + 360) % 360;
  };
  const onOrient = (e) => {
    if (e.gamma == null && e.beta == null) return;
    const ang = screenAngle();
    let v;
    if (ang === 90) v = e.beta;            // 横持ち（左に回した）
    else if (ang === 270) v = -e.beta;     // 横持ち（右に回した）
    else if (ang === 180) v = -e.gamma;
    else v = e.gamma;                      // 縦持ち
    if (v == null || Number.isNaN(v)) return;
    inp.gyro.value = v;
    inp.gyro.lastEvent = performance.now();
    if (inp.gyro.base == null) inp.gyro.base = v;
    inp.gyro.active = true;
  };
  let listening = false;
  const listen = () => {
    if (listening) return;
    listening = true;
    window.addEventListener('deviceorientation', onOrient);
    // 一部の Android は deviceorientation が null のままで absolute 側だけ値が来る
    window.addEventListener('deviceorientationabsolute', onOrient);
  };
  // 向きが変わったら基準を取り直す
  const recenterOnRotate = () => { inp.gyro.base = null; };
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', recenterOnRotate);
  window.addEventListener('orientationchange', recenterOnRotate);

  // iOS 13+ は requestPermission をユーザー操作の中で呼ぶ必要がある
  inp.needsPermission = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  inp.requestGyro = () => {
    if (!inp.gyro.supported) { inp.gyro.permission = 'unsupported'; inp.gyro.reason = 'no-api'; return Promise.resolve(false); }
    inp.gyro.reason = null;
    if (inp.needsPermission()) {
      let p;
      // 許可ダイアログはユーザー操作の中で同期的に呼ぶ（間に await を挟まない）
      try { p = DeviceOrientationEvent.requestPermission(); } catch (e) { inp.gyro.permission = 'blocked'; inp.gyro.reason = 'blocked'; return Promise.resolve(false); }
      return Promise.resolve(p).then(r => {
        inp.gyro.permission = r;
        if (r === 'granted') { listen(); return waitForEvents(); }
        inp.gyro.reason = 'denied';
        return false;
      }).catch((e) => {
        // NotAllowedError は「ダイアログが出せない」（埋め込み枠の制限・操作の文脈切れ）であって、ユーザーの拒否ではない
        const blocked = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        inp.gyro.permission = blocked ? 'blocked' : 'denied'; inp.gyro.reason = blocked ? 'blocked' : 'denied'; return false;
      });
    }
    listen();
    inp.gyro.permission = 'granted';
    return waitForEvents();
  };
  // 実際にイベントが来るか（PCは来ないことが多い）
  const waitForEvents = () => new Promise(res => {
    const t0 = performance.now();
    const check = () => {
      if (inp.gyro.lastEvent > t0 - 50 && inp.gyro.value != null) return res(true);
      if (performance.now() - t0 > 2000) { inp.gyro.reason = inp.gyro.reason || 'no-events'; return res(false); }
      setTimeout(check, 100);
    };
    check();
  });
  // 聞くだけなら許可は要らない（iOS は許可されるまでイベントが来ないだけ）。Android 等は最初から使える
  if (inp.gyro.supported) listen();

  inp.recenter = () => { inp.gyro.base = inp.gyro.value; };

  inp.update = (dt) => {
    if (inp.frozen) {   // ポーズ中：傾きは固定（キー押下だけ読む）
      const uiF = (ui && ui.input) || {};
      inp.a = false; inp.b = false; return;
    }
    const s = getSettings() || {};
    let target = 0;
    const maxTiltDeg = inp.maxTiltDeg || 26;
    const rotNow = ui ? (ui.rotation ?? (ui.rotated ? 90 : 0)) : 0;
    if (rotNow !== inp.lastRot) { inp.lastRot = rotNow; inp.gyro.base = null; }
    const kl = keys.has('ArrowLeft') || keys.has('KeyA');
    const kr = keys.has('ArrowRight') || keys.has('KeyD');
    const control = s.control || 'auto';
    const uiIn = (ui && ui.input) || {};
    if (inp.override != null) target = inp.override;
    else if (kl || kr) {
      const dir = (kr ? 1 : 0) - (kl ? 1 : 0);
      if ((inp.peakTiltDeg || maxTiltDeg) > 30) {
        // 大きく傾けるコース：押している間なめらかに増える（約110°/秒）。反対を押すと速く戻る
        const rate = 110 / maxTiltDeg;
        const back = Math.sign(inp.keyTilt) !== dir && inp.keyTilt !== 0 ? 2.5 : 1;
        inp.keyTilt = Math.max(-1, Math.min(1, inp.keyTilt + dir * rate * back * dt));
        target = inp.keyTilt;
      } else { target = dir; inp.keyTilt = dir; }
    }
    else if (control !== 'swipe' && inp.gyro.active && inp.gyro.value != null && performance.now() - inp.gyro.lastEvent < 1000) {
      let d = inp.gyro.value - (inp.gyro.base ?? inp.gyro.value);
      if (Math.abs(d) < DEAD_DEG) d = 0; else d -= Math.sign(d) * DEAD_DEG;
      const sens = s.gyroSensitivity ?? 1;
      // 端末の傾き角がそのまま画面の傾き角になる（最大角に達するまで）
      // 不感帯を引いた角度が最大傾きの約85%に達したら最大（端末を傾けすぎなくても最大傾きになる）
      target = Math.max(-1, Math.min(1, d / Math.max(15, maxTiltDeg * 0.85) * sens)) * (s.gyroInvert ? -1 : 1);
      if (Math.abs(uiIn.tilt || 0) > 0.05) target = uiIn.tilt;
    } else target = uiIn.tilt || 0;
    if (!(kl || kr) && inp.override == null && (inp.peakTiltDeg || maxTiltDeg) > 30) inp.keyTilt += (0 - inp.keyTilt) * Math.min(1, dt * 6);
    else if (!(kl || kr)) inp.keyTilt = 0;
    target = Math.max(-1, Math.min(1, target));
    inp.rawTilt = target;
    // 酔い対策：追従を遅く（指数平滑＋角速度の上限）。tiltSmooth 0=なめらか 1=ふつう 2=すばやい
    const mode = [0, 1, 2].includes(s.tiltSmooth) ? s.tiltSmooth : 0;
    const tau = [0.4, 0.22, 0.1][mode], rateDeg = [35, 60, 110][mode], visExtra = [0.15, 0.1, 0.05][mode];
    const maxStep = rateDeg / maxTiltDeg * dt;
    const follow = (cur, tgt, t) => {
      const want = (tgt - cur) * (1 - Math.exp(-dt / t));
      return cur + Math.max(-maxStep, Math.min(maxStep, want));
    };
    inp.tilt = follow(inp.tilt, target, tau);
    inp.visTilt = follow(inp.visTilt ?? inp.tilt, inp.tilt, visExtra);
    inp.a = keys.has('KeyZ') || keys.has('KeyJ') || keys.has('ArrowUp') || !!uiIn.a || !!inp.forceA;
    inp.b = keys.has('KeyX') || keys.has('KeyK') || keys.has('Space') || !!uiIn.b || !!inp.forceB;
  };
  inp.consume = () => { const r = { pause: inp.pausePressed, retry: inp.retryPressed }; inp.pausePressed = inp.retryPressed = false; return r; };
  inp.clearKeys = () => keys.clear();
  return inp;
}
