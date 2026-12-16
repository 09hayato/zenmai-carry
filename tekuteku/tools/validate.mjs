// コースの到達可能性チェック。使い方: node tools/validate.mjs
import { COURSES } from '../courses.js';
const BLOCK = new Set(['tree', 'pine', 'rocks', 'crate']);
for (const c of COURSES) {
  const H = c.map.length, W = c.map[0].length;
  const lvl = (x, z) => (x < 0 || z < 0 || x >= W || z >= H || c.map[z][x] === '.') ? null : +c.map[z][x];
  const at = (t) => c.items.filter(i => i.t === t);
  const blocked = new Set(c.decor.filter(d => BLOCK.has(d.t)).map(d => d.x + ',' + d.z));
  const lock = at('L')[0];
  const bridges = new Set(at('r').map(i => i.x + ',' + i.z));
  const liftCells = new Map();
  for (const l of c.lifts) for (const p of [l.a, l.b]) liftCells.set(p[0] + ',' + p[1], l.level);
  const levelOf = (x, z, st) => {
    const k = x + ',' + z;
    if (blocked.has(k)) return null;
    if (k === (lock && lock.x + ',' + lock.z) && !st.door) return null;
    if (bridges.has(k) && !st.bridge) return null;
    if (liftCells.has(k)) return liftCells.get(k);
    return lvl(x, z);
  };
  const flood = (sx, sz, st) => {
    const seen = new Map(); const q = [[sx, sz]]; seen.set(sx + ',' + sz, 1);
    while (q.length) {
      const [x, z] = q.pop(); const l = levelOf(x, z, st);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, nl = levelOf(nx, nz, st);
        if (nl === null || seen.has(nx + ',' + nz)) continue;
        if (nl - l > 1) continue;
        seen.set(nx + ',' + nz, 1); q.push([nx, nz]);
      }
    }
    return seen;
  };
  const S = at('S')[0], G = at('G')[0], K = at('K')[0], B = at('B')[0];
  const has = (r, p) => r.has(p.x + ',' + p.z);
  const stage0 = flood(S.x, S.z, { door: false, bridge: false });
  const stage1 = flood(S.x, S.z, { door: false, bridge: !!B && has(stage0, B) });
  const stage2 = flood(S.x, S.z, { door: !K || has(stage1, K), bridge: true });
  const report = [];
  if (K) report.push('key ' + has(stage1, K));
  if (B) report.push('button ' + has(stage0, B));
  report.push('goal ' + has(stage2, G));
  for (const g of at('c')) report.push(`gem(${g.x},${g.z}) ${has(stage2, g)}`);
  // 詰み: 到達できる全マスからゴールに戻れるか
  let stuck = 0;
  for (const k of stage2.keys()) { const [x, z] = k.split(',').map(Number);
    if (!has(flood(x, z, { door: true, bridge: true }), G)) stuck++; }
  report.push('stuck-cells ' + stuck);
  console.log(c.id, report.join(' | '));
}
