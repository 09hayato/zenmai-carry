// localStorage 保存（キーは zenmai.v1.*）。使えない環境でも落ちないよう try/catch
const P = 'zenmai.v1.';
const get = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const set = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { /* 保存不可 */ } };
const RANK = { gold: 3, silver: 2, bronze: 1 };

export const save = {
  best: () => get('best', {}),
  unlocked: () => get('unlocked', ['c1']),
  settings: () => get('settings', null),
  setSettings: (s) => set('settings', s),
  // 記録を更新。新記録なら true
  record(id, r) {
    const all = get('best', {});
    const o = all[id];
    let newBest = false;
    if (!o) { all[id] = { time: r.time, score: r.score, medal: r.medal, bolts: r.bolts || 0, medalV: 2, ...(r.gear ? { gear: true } : {}) }; newBest = true; }
    else {
      if ((r.bolts || 0) > (o.bolts || 0)) o.bolts = r.bolts;
      if (r.gear) o.gear = true;   // 黄金の歯車を取ったことがある
      if (r.time < o.time) { o.time = r.time; newBest = true; }
      if (r.score > o.score) { o.score = r.score; newBest = true; }
      // メダルは集めた数で決まる（medalV:2 が新ルール）。旧データのメダルは高いほうを保持するが medalV が無いので金の数には入らない
      const rn = RANK[r.medal] || 0, ro = RANK[o.medal] || 0;
      if (rn > ro) { o.medal = r.medal; o.medalV = 2; } else if (rn === ro) o.medalV = 2;
    }
    set('best', all);
    return newBest;
  },
  // 途中経過（続きから用）。{ courseId, cp, cps, collected, goldgear, breaks, elapsed, savedAt }
  progress: () => get('progress', null),
  setProgress: (p) => set('progress', p),
  clearProgress: () => { try { localStorage.removeItem(P + 'progress'); } catch (e) { /* 無視 */ } },
  // スキン：{ owned:['default',...], equipped:'default', spent:n }
  skins() { const s = get('skins', null) || {}; return { owned: Array.isArray(s.owned) && s.owned.includes('default') ? s.owned : ['default', ...(s.owned || [])], equipped: s.equipped || 'default', spent: s.spent || 0 }; },
  setSkins: (s) => set('skins', s),
  unlock(id) { const u = get('unlocked', ['c1']); if (!u.includes(id)) { u.push(id); set('unlocked', u); } },
};
