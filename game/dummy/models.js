// 動作確認用のダミーモデル（プリミティブ）。本番は design/models.js
const M = {};
export const MATERIALS = M;
function mats(THREE) {
  if (M.brass) return M;
  M.brass = new THREE.MeshStandardMaterial({ color: 0xc9a04a, metalness: 0.6, roughness: 0.4 });
  M.copper = new THREE.MeshStandardMaterial({ color: 0xb0643a, metalness: 0.5, roughness: 0.5 });
  M.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 });
  M.robot = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.5 });
  M.danger = new THREE.MeshStandardMaterial({ color: 0xc23b2b, metalness: 0.3, roughness: 0.5 });
  M.green = new THREE.MeshStandardMaterial({ color: 0x3fbf8a, emissive: 0x0c3a28 });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xffd04a, metalness: 0.8, roughness: 0.25, emissive: 0x332200 });
  M.blue = new THREE.MeshStandardMaterial({ color: 0x4a90c9, transparent: true, opacity: 0.25 });
  M.lamp = new THREE.MeshBasicMaterial({ color: 0xffc56b });
  return M;
}
function beam(THREE, x1, y1, x2, y2, mat, th = 0.3, depth = 0.6) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  const m = new THREE.Mesh(new THREE.BoxGeometry(L, th, depth), mat);
  const a = Math.atan2(y2 - y1, x2 - x1);
  m.position.set((x1 + x2) / 2 + Math.sin(a) * th / 2, (y1 + y2) / 2 - Math.cos(a) * th / 2, 0);
  m.rotation.z = a;
  return m;
}

export function createCart(THREE) {
  mats(THREE);
  const object = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 0.8), M.wood); deck.position.y = 0.05;
  const mkWheel = (x, y, name) => {
    const w = new THREE.Group(); w.name = name; w.position.set(x, y, 0);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 16), M.brass); c.rotation.x = Math.PI / 2; c.position.z = 0.45;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.14), M.copper); spoke.position.z = 0.5;
    w.add(c, spoke); return w;
  };
  const wheelL = mkWheel(-0.55, -0.15, 'wheelL'), wheelR = mkWheel(0.55, -0.15, 'wheelR');
  const wheelTL = mkWheel(-0.55, 1.6, 'wheelTL'), wheelTR = mkWheel(0.55, 1.6, 'wheelTR');
  // バネ（見た目だけ。当たり判定なし）
  const mkSpring = (x) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), M.copper); m.position.set(x, 0.75, 0.45); return m; };
  const rider = new THREE.Group(); rider.position.y = 0.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), M.robot); head.position.y = 0.6;
  const bodyM = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.4, 12), M.robot); bodyM.position.y = 0.2;
  const key = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12), M.brass); key.position.set(0, 0.25, -0.3);
  rider.add(head, bodyM, key);
  object.add(deck, wheelL, wheelR, wheelTL, wheelTR, mkSpring(-0.55), mkSpring(0.55), rider);
  const pieces = [deck, wheelL, wheelR, wheelTL, wheelTR, rider];
  const home = pieces.map(p => ({ p: p.position.clone(), r: p.rotation.clone() }));
  let broken = false; const vel = [];
  return {
    object, wheelL, wheelR, wheelTL, wheelTR, wheelTopL: wheelTL, wheelTopR: wheelTR, rider,
    update(dt, s) {
      if (broken) {
        pieces.forEach((p, i) => { const v = vel[i]; v.y -= 9.8 * dt; p.position.addScaledVector(v, dt); p.rotation.z += v.w * dt; });
        return;
      }
      rider.rotation.z = -s.tilt * 0.25;
      key.rotation.z += dt * (s.state === 'roll' ? 6 : 1);
    },
    breakApart() {
      broken = true; vel.length = 0;
      pieces.forEach(() => { const v = new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 2); v.w = (Math.random() - 0.5) * 12; vel.push(v); });
    },
    reset() { broken = false; pieces.forEach((p, i) => { p.position.copy(home[i].p); p.rotation.copy(home[i].r); }); },
  };
}

export function createPart(THREE, part) {
  mats(THREE);
  const g = new THREE.Group();
  const p = part;
  switch (p.type) {
    case 'girder': g.add(beam(THREE, p.x1, p.y1, p.x2, p.y2, M.brass)); break;
    case 'lift': g.add(beam(THREE, p.x1, p.y1, p.x2, p.y2, M.green)); break;
    case 'conveyor': g.add(beam(THREE, p.x1, p.y1, p.x2, p.y2, M.copper)); break;
    case 'crumble': g.add(beam(THREE, p.x1, p.y1, p.x2, p.y2, M.wood)); break;
    case 'launcher': g.add(beam(THREE, p.x - p.w / 2, p.y, p.x + p.w / 2, p.y, M.green, 0.2)); break;
    case 'seesaw': {
      g.add(beam(THREE, p.x - p.len / 2, p.y, p.x + p.len / 2, p.y, M.copper));
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 3), M.brass); tri.position.set(p.x, p.y - 0.6, 0); g.add(tri);
      break;
    }
    case 'rotor': {
      for (let i = 0; i < p.arms; i++) { const a = i * Math.PI * 2 / p.arms; g.add(beam(THREE, p.x, p.y, p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r, M.copper, 0.2)); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.25, p.r * 0.25, 0.7, 16), M.brass); hub.rotation.x = Math.PI / 2; hub.position.set(p.x, p.y, 0); g.add(hub);
      break;
    }
    case 'fan': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, 0.6), M.blue); box.position.set(p.x, p.y + p.h / 2, 0); g.add(box);
      break;
    }
    case 'gate': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, p.h, 0.7), M.copper); b.position.set(p.x, p.y + p.h / 2, 0); g.add(b);
      break;
    }
    case 'hammer': {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, p.len, 0.12), M.brass); arm.position.set(p.x, p.y - p.len / 2, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), M.danger); head.position.set(p.x, p.y - p.len, 0);
      g.add(arm, head); break;
    }
    case 'spikes': {
      const m = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.8, p.r * 0.25, 6, 10), M.danger); m.position.set(p.x, p.y, 0); g.add(m); break;
    }
    case 'shuttle': { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w || 2.4, 0.3, 0.8), M.green); m.position.set(p.x1, p.y1 - 0.15, 0); g.add(m); break; }
    case 'buoy': { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w || 3, 0.3, 0.8), M.copper); m.position.set(p.x, p.y - 0.15, 0); g.add(m); break; }
    case 'ice': g.add(beam(THREE, p.x1, p.y1, p.x2, p.y2, new THREE.MeshStandardMaterial({ color: 0xbfe8f5, roughness: 0.1 }))); break;
    case 'current': case 'gust': { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, 0.6), new THREE.MeshBasicMaterial({ color: p.type === 'gust' ? 0xffffff : 0x4ad0e0, transparent: true, opacity: 0.18 })); m.position.set(p.x, p.y + p.h / 2, 0); g.add(m); break; }
    case 'turntable': { g.add(beam(THREE, p.x - p.len / 2, p.y, p.x + p.len / 2, p.y, M.brass)); break; }
    case 'checkpoint': {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), M.brass); m.position.set(p.x, p.y + 0.6, -0.4);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), M.lamp); l.position.set(p.x, p.y + 1.3, -0.4);
      g.add(m, l); break;
    }
    case 'goal': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), M.brass); pole.position.set(p.x, p.y + 1.5, -0.3);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6), M.danger); flag.position.set(p.x + 0.5, p.y + 2.6, -0.3);
      g.add(pole, flag); break;
    }
    case 'bolt': { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 6), M.gold); m.rotation.x = Math.PI / 2; m.position.set(p.x, p.y, 0); g.add(m); break; }
    case 'goldgear': { const m = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 6, 12), M.gold); m.position.set(p.x, p.y, 0); g.add(m); break; }
    case 'sign': { const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.05), M.wood); m.position.set(p.x, p.y + 1, -0.5); g.add(m); break; }
  }
  return { object: g };
}

export function createBackground(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#163a44'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(40, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(400, 100), new THREE.MeshBasicMaterial({ map: tex }));
  plane.position.set(50, 0, -12);
  const object = new THREE.Group(); object.add(plane);
  return { object, update() {} };
}
