// WebAudio 合成の効果音（音声ファイルなし）
export function createSfx() {
  let ctx = null, master = null, noiseBuf = null, roll = null;
  let volume = 0.8;
  const ensure = () => {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  };
  // 最初のタップ／キーで再開（iOS 対策）
  const unlock = () => { const c = ensure(); if (c && c.state !== 'running') c.resume(); };
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));

  const tone = (type, f0, f1, dur, gain = 0.3, delay = 0) => {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  };
  const noise = (dur, freq, q, gain = 0.3, delay = 0, type = 'bandpass') => {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  };

  const SOUNDS = {
    bolt: () => { tone('triangle', 1320, 1320, 0.08, 0.18); tone('triangle', 1760, 1760, 0.14, 0.16, 0.06); },
    gold: () => { [880, 1108, 1320, 1760].forEach((f, i) => tone('triangle', f, f, 0.22, 0.2, i * 0.07)); },
    spring: () => { tone('square', 180, 720, 0.18, 0.12); noise(0.08, 2500, 2, 0.15); },
    lift: () => { tone('sawtooth', 70, 90, 0.35, 0.06); },
    crack: () => { noise(0.12, 1800, 4, 0.25); noise(0.1, 900, 4, 0.2, 0.15); },
    crumble: () => { noise(0.5, 300, 1, 0.35, 0, 'lowpass'); },
    gate: () => { tone('square', 110, 90, 0.12, 0.08); noise(0.15, 600, 3, 0.15); },
    whoosh: () => { noise(0.35, 700, 0.8, 0.12); },
    land: (v = 1) => { noise(0.12, 220, 1, Math.min(0.4, 0.08 * v), 0, 'lowpass'); },
    break: () => {
      noise(0.6, 400, 0.7, 0.5, 0, 'lowpass'); noise(0.3, 3000, 2, 0.25);
      for (let i = 0; i < 6; i++) tone('triangle', 600 + Math.random() * 1400, 300 + Math.random() * 300, 0.12, 0.1, 0.05 + i * 0.07);
    },
    checkpoint: () => { for (let i = 0; i < 6; i++) noise(0.03, 3500, 6, 0.2, i * 0.05); tone('triangle', 660, 990, 0.3, 0.15, 0.3); },
    goal: () => { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone('square', f, f, i === 5 ? 0.6 : 0.15, 0.1, i * 0.12)); },
    respawn: () => { tone('triangle', 440, 880, 0.25, 0.12); },
    tick: () => { tone('square', 1000, 1000, 0.04, 0.08); },
  };

  return {
    play(name, arg) { const f = SOUNDS[name]; if (f) try { f(arg); } catch (e) { /* 無視 */ } },
    unlock,
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
    // 転がる音（速度 0〜）
    setRoll(speed, grounded) {
      if (!ctx || ctx.state !== 'running') return;
      if (!roll) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
        const g = ctx.createGain(); g.gain.value = 0;
        s.connect(f).connect(g).connect(master); s.start();
        roll = { f, g };
      }
      const t = ctx.currentTime;
      const v = grounded ? Math.min(1, speed / 8) : 0;
      roll.g.gain.setTargetAtTime(v * 0.12, t, 0.05);
      roll.f.frequency.setTargetAtTime(200 + v * 900, t, 0.05);
    },
  };
}
