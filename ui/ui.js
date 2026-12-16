// ゼンマイ・キャリー UI  v1.0
// 使い方: const ui = initUI(root, handlers, opts)
//   root     : UI を入れる要素（position:relative か全画面の要素）
//   handlers : { onStart(courseId), onResume(), onRetry(), onRestartCourse(), onQuit(),
//                onSettings(settings), onRequestGyro(), onRecenter(), onPause() }
//              参照のまま持ち、呼ぶ時に読む（startGame の戻り値を後から Object.assign してよい）。
//              onRequestGyro はボタン押下の中で同期的に呼ぶので、iOS の requestPermission はそこで呼べる。
//              戻り値に 'granted'|'denied'|'unsupported'（または その Promise）を返すと表示に反映する。
//              handler が無い時は UI が自分で requestPermission を呼ぶ。
//   opts     : { solo:bool（3D背景なしでタイトル等を設計図背景で描く）, lockPage:bool=true（スクロール・ズーム抑止）,
//                title, version }
// 画面: 'title'|'select'|'hud'|'pause'|'result'|'settings'|'help'
//   画面内のボタンは UI が自分で画面を切り替えてから handler を呼ぶ（例：コースを押す→'hud' にして onStart）。
//   キー（Esc/P/R など）はゲーム側が受けて showScreen を呼ぶ。UI は設定・遊び方の Esc（戻る）だけ扱う。
// ui.input = { tilt:-1..1, a:bool, b:bool } … タッチ（スワイプ／長押し傾き・A/B ボタン）を UI が書き込む。

import { feltOverlay, feltScene } from './felt.js';

const WORLDS = {
  1: { name: '森', theme: 'forest', col: '#6f9a5a' },
  2: { name: '海', theme: 'sea', col: '#3a8ea4' },
  3: { name: '高山', theme: 'mountain', col: '#5568a0' },
  4: { name: '空', theme: 'sky', col: '#5aa8d8' },
  5: { name: '工房', theme: 'workshop', col: '#b0643a' },
  6: { name: '砂漠', theme: 'desert', col: '#d29a4a' },
  7: { name: '火山', theme: 'volcano', col: '#c2452d' },
  8: { name: '遊園地', theme: 'carnival', col: '#d8508a' },
  9: { name: 'ワールド9', theme: 'forest', col: '#6f9a5a' },
  10: { name: 'ワールド10', theme: 'forest', col: '#6f9a5a' },
};

const SAVE_KEY = 'zenmai.v1.settings';
const DEFAULT_SETTINGS = { sound: 0.8, shadows: false, gyroSensitivity: 1, gyroInvert: false, control: 'auto', autoFullscreen: true, orientation: 'auto', tiltSmooth: 0 };
const DEFAULT_DESC = {
  c1: '傾きとリフト、バネをおぼえる最初の部屋。',
  c2: 'ベルト、シーソー、送風口、崩れる足場。',
  c3: '回る歯車と振り子ハンマー。すべての仕掛けが待つ。',
};

export function initUI(root, handlers = {}, opts = {}) {
  const H = handlers;
  const call = (name, ...a) => { try { return H[name]?.(...a); } catch (e) { console.error(`[ui] ${name}`, e); } };

  // ---------- 設定 ----------
  const settings = { ...DEFAULT_SETTINGS };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch {}
  sanitize(settings);
  const saveSettings = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(settings)); } catch {} };

  // ---------- DOM ----------
  const el = document.createElement('div');
  el.className = 'zc-root';
  el.innerHTML = TEMPLATE(opts.title || 'ゼンマイ・キャリー', opts.version || '');
  try { el.style.setProperty('--zc-fiber', `url(${feltOverlay(192).toDataURL()})`); } catch {}
  root.appendChild(el);
  const $ = s => el.querySelector(s);
  const $$ = s => [...el.querySelectorAll(s)];
  // 自然のフェルト背景（solo 時。3D 背景がある時は薄いベールだけ）
  if (opts.solo) {
    try { el.style.setProperty('--zc-scene', `url(${feltScene({ w: 1280, h: 720 }).toDataURL('image/jpeg', 0.82)})`); } catch {}
    $$('[data-s=title],[data-s=select]').forEach(s => s.classList.add('zc-nature'));
  } else $$('[data-s=title],[data-s=select]').forEach(s => s.classList.add('zc-veil'));

  // ---------- 入力（タッチ） ----------
  const input = { tilt: 0, a: false, b: false };
  let touchMode = isTouchDevice();
  let touchForced = null; // setTouchVisible で上書き
  let gyroState = 'unknown'; // 'granted'|'denied'|'unsupported'|'unknown'
  const applyTouchClass = () => el.classList.toggle('touch', touchForced ?? touchMode);
  applyTouchClass();
  window.addEventListener('touchstart', () => { if (!touchMode) { touchMode = true; applyTouchClass(); refreshGyroUI(); } }, { passive: true, once: true });

  // ---------- 画面切替 ----------
  let current = null, backTo = 'title';
  const INGAME = ['hud', 'pause'];
  function showScreen(name, so = {}) {
    if (name === 'settings' || name === 'help') {
      if (current !== 'settings' && current !== 'help') backTo = current || 'title';
    }
    current = name;
    for (const s of $$('.zc-screen')) s.classList.toggle('on', s.dataset.s === name);
    // ポーズ・結果・設定・遊び方は HUD の上に重ねる
    const overHud = ['pause', 'result'].includes(name) || ((name === 'settings' || name === 'help') && INGAME.includes(backTo));
    $('[data-s=hud]').classList.toggle('on', name === 'hud' || overHud);
    el.classList.toggle('ingame', name === 'hud' || overHud);
    updatePad();
    if (name !== 'hud') resetInput();
    if (name === 'hud' && padEnabled()) flashHint();
    if (name === 'settings') renderSettings();
    if (name === 'skins') renderSkins();
    { const pr = $('[data-k=preason]'); if (pr) pr.hidden = !(name === 'pause' && so.reason === 'away'); }
    if (name === 'pause') $('[data-k=pstat]').textContent = `${fmtTime(hudState.time)} ・ ボルト ${hudState.bolts}/${hudState.boltsTotal} ・ こわれた ${hudState.breaks}回`;
    const first = el.querySelector(`.zc-screen.on[data-s="${name}"] .zc-btn:not([disabled])`);
    if (first && !(touchForced ?? touchMode)) first.focus({ preventScroll: true });
  }
  const go = (screen, handler, ...a) => { showScreen(screen); if (handler) return call(handler, ...a); };

  // クリック（data-act）
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || !el.contains(b)) return;
    const act = b.dataset.act;
    switch (act) {
      case 'play': go('select'); break;
      case 'skins': go('skins'); break;
      case 'buy': buySkin(b.dataset.id); break;
      case 'equip': call('onEquipSkin', b.dataset.id); toast('そうびしました'); break;
      case 'world': {
        const w = +b.dataset.w;
        if (!worldUnlocked(w)) { toast('前のワールドのコースをクリアすると遊べます'); break; }
        curWorld = w; renderWorlds(); break;
      }
      case 'continue': if (resume) { if (resume.courseId != null) lastCourse = resume.courseId; go('hud', 'onContinue'); } break;
      case 'help': go('help'); break;
      case 'settings': go('settings'); break;
      case 'back': go(backTo); break;
      case 'toTitle': go('title'); break;
      case 'pause': go('pause', 'onPause'); break;
      case 'fs': toggleFullscreen(); break;
      case 'resume': go('hud', 'onResume'); break;
      case 'retry': go('hud', 'onRetry'); break;
      case 'restart': go('hud', 'onRestartCourse'); break;
      case 'quit': go('select', 'onQuit'); break;
      case 'recenter': call('onRecenter'); toast('いまの持ち方を「水平」にしました'); break;
      case 'gyro': requestGyro(); break;
      case 'next': {
        const nx = nextCourse();
        if (!nx) break;
        if (nx.unlocked === false) { toast('次のコースはまだ遊べません'); break; }
        lastCourse = nx.id; go('hud', 'onStart', nx.id); break;
      }
      case 'rotok': el.classList.add('rot-ok'); break;
      case 'course': {
        const c = courses.find(c => c.id === b.dataset.id);
        if (!c) break;
        if (!c.unlocked) {
          b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
          toast(c.ura ? `金メダル ${c.goldCount ?? 0}/${c.needGold ?? 5}（ボルトとはぐるまを全部集めたコース）で遊べます` : '前のコースをクリアすると遊べます'); break;
        }
        lastCourse = c.id; go('hud', 'onStart', c.id); break;
      }
    }
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && current === 'skins') { e.preventDefault(); e.stopPropagation(); if (confirmEl.classList.contains('on')) confirmEl.classList.remove('on'); else go('title'); return; }
    if (e.key === 'Escape' && (current === 'settings' || current === 'help')) { e.preventDefault(); e.stopPropagation(); go(backTo); }
  }, true);

  // ---------- つづきから ----------
  let resume = null;
  function setResume(r) {
    resume = r && typeof r === 'object' ? r : null;
    const box = $('.zc-cont'); box.hidden = !resume;
    $('[data-k=playbtn]').classList.toggle('sub', !!resume);
    if (resume) $('[data-k=resume]').textContent = `${resume.courseName ?? ''}　${fmtTime(resume.time)}　ボルト ${resume.bolts ?? 0}`;
  }

  // ---------- コース選択 ----------
  let courses = [], lastCourse = null, resultCourse = null;
  // 次のコース：リザルトで確定したコースの次を、その時点の courses から探す
  let resultNext; // undefined=courseId から決める / null=次なし / id=指定
  const nextCourse = () => {
    if (resultNext !== undefined) return resultNext === null ? null : courses.find(c => c.id === resultNext) || null;
    const i = courses.findIndex(c => c.id === (resultCourse ?? lastCourse));
    return i >= 0 ? courses[i + 1] || null : null;
  };
  function refreshNext() {
    const b = $('[data-s=result] [data-act=next]'); if (!b) return;
    const nx = nextCourse(); b.hidden = !nx; b.disabled = !!nx && nx.unlocked === false;
    const cur = courses.find(c => c.id === (resultCourse ?? lastCourse));
    const newWorld = nx && cur && worldOf(nx) !== worldOf(cur);
    b.firstChild.textContent = newWorld ? `次のワールドへ（${(opts.worlds?.[worldOf(nx)] || WORLDS[worldOf(nx)] || {}).name || worldOf(nx)}）` : '次のコース';
    // 次が無い（最終コース）なら「コース選択」を主ボタンに
    const q = $('[data-s=result] [data-act=quit]'); if (q) q.classList.toggle('sub', !!nx);
  }
  let curWorld = null;
  const worldOf = c => c.world ?? 1;
  const isSpecial = (c, i) => !c.ura && c.special === true || /^c[1-9]\d*0$/.test(c.id) || (c.special == null && (i + 1) % 10 === 0 && courses.length >= 10);
  const worldNums = () => [...new Set(courses.map(worldOf))].sort((a, b) => a - b);
  const worldUnlocked = w => courses.some(c => worldOf(c) === w && c.unlocked);
  const sceneCache = {};
  function applyWorldScene() {
    if (!opts.solo) return;
    const th = (opts.worlds?.[curWorld] || WORLDS[curWorld] || WORLDS[1]).theme;
    try { sceneCache[th] ||= `url(${feltScene({ w: 1280, h: 720, theme: th }).toDataURL('image/jpeg', 0.82)})`; $('[data-s=select]').style.setProperty('--zc-scene-sel', sceneCache[th]); } catch {}
  }
  function setCourses(list) {
    courses = (list || []).map(c => ({ ...c }));
    queueMicrotask(refreshNext);
    const ws = worldNums();
    if (!ws.length) { $('.zc-tabs').innerHTML = ''; $('.zc-cards').innerHTML = ''; return; }
    if (curWorld == null || !ws.includes(curWorld) || !worldUnlocked(curWorld)) {
      // 既定：最後に遊んだコース、なければ解放済みで一番先のワールド
      const last = courses.find(c => c.id === lastCourse);
      curWorld = last ? worldOf(last) : [...ws].reverse().find(worldUnlocked) ?? ws[0];
    }
    renderWorlds();
  }
  function renderWorlds() {
    const ws = worldNums(), W = w => opts.worlds?.[w] || WORLDS[w] || { name: `ワールド${w}`, theme: 'forest', col: '#6f9a5a' };
    $('.zc-tabs').innerHTML = ws.map(w => {
      const un = worldUnlocked(w), got = courses.filter(c => worldOf(c) === w);
      const norm = got.filter(c => !c.ura), done = norm.filter(c => c.best && c.best.time != null).length;
      return `<button class="zc-tab ${w === curWorld ? 'on' : ''} ${un ? '' : 'locked'}" data-act="world" data-w="${w}" style="--wc:${W(w).col}">${un ? '' : `<span class="lk">${ICON.lock}</span>`}<span class="wn">${w}</span><span class="wt">${esc(W(w).name)}</span><span class="wp">${un ? `${done}/${norm.length}` : ''}</span></button>`;
    }).join('');
    { const tb = $('.zc-tabs'), cen = () => { const on = tb.querySelector('.zc-tab.on'); if (on && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - tb.clientWidth / 2 - (on.offsetParent === tb ? 0 : tb.offsetLeft); }; cen(); requestAnimationFrame(cen); setTimeout(cen, 300); }
    el.dataset.world = curWorld; $('[data-s=select]').dataset.world = curWorld;
    applyWorldScene();
    $('.zc-cards').innerHTML = courses.map((c, i) => ({ c, i })).filter(({ c }) => worldOf(c) === curWorld).map(({ c, i }) => {
      const b = c.best || {}, sp = isSpecial(c, i);
      const best = b.time != null
        ? `<div class="m">${medalSVG(b.medal)}</div><div><b>${fmtTime(b.time)}</b></div>`
        : `<div class="m none">${medalSVG(null)}</div><div class="none">--</div>`;
      const ura = !!c.ura;
      return `<button class="zc-card ${c.unlocked ? '' : 'locked'} ${sp ? 'special' : ''} ${ura ? 'ura' : ''}" data-w="${curWorld}" data-act="course" data-id="${esc(c.id)}" aria-label="${esc(c.name)}">
        <div class="art">${ura ? uraArt(curWorld) : miniArt(curWorld, i, sp)}<div class="num">${ura ? ICON.moon : i + 1}</div>${sp ? `<div class="rib">${ICON.star}腕試し</div>` : ''}${ura ? `<div class="rib ura">${ICON.moon}裏</div>` : ''}</div>
        <div class="body"><div class="name">${esc(c.name)}</div><div class="best">${best}</div>${got(c)}</div>
        <div class="lock">${ICON.lock}${ura ? `<span class="gold">${medalSVG('gold')}<b>${c.goldCount ?? 0}/${c.needGold ?? 5}</b></span>` : '<span>前のコースをクリアで解放</span>'}</div></button>`;
    }).join('');
  }

  // 集めた数（ボルト 取った最大数/総数、黄金の歯車 取ったか）
  function got(c) {
    if (c.boltsTotal == null) return '';
    const n = Math.min((c.best && c.best.bolts) || 0, c.boltsTotal), all = c.boltsTotal > 0 && n >= c.boltsTotal;
    return `<div class="got"><span class="gb ${all ? 'full' : ''}" title="ボルト">${ICON.bolt}<b>${n}</b><small>/${c.boltsTotal}</small></span>`
      + (c.hasGear ? `<span class="gg ${c.gearGot ? 'on' : ''}" title="黄金の歯車${c.gearGot ? '（取得済み）' : '（まだ）'}">${ICON.goldgear}<b>${c.gearGot ? '1' : '0'}</b><small>/1</small></span>` : '') + '</div>';
  }

  // ---------- HUD ----------
  const hudState = { time: 0, bolts: 0, boltsTotal: 0, breaks: 0, goldgear: false, tilt: null };
  const hTime = $('[data-k=time]'), hBolts = $('[data-k=bolts]'), hBreaks = $('[data-k=breaks]'), hGG = $('.zc-gg'), needle = $('.zc-tilt .needle');
  let shown = {};
  function setHUD(h = {}) {
    Object.assign(hudState, h);
    const t = fmtTime(hudState.time);
    if (shown.t !== t) hTime.textContent = shown.t = t;
    const b = `${hudState.bolts}<small>/${hudState.boltsTotal}</small>`;
    if (shown.b !== b) { if (shown.bn != null && hudState.bolts > shown.bn) bump(hBolts.parentElement); hBolts.innerHTML = shown.b = b; shown.bn = hudState.bolts; }
    if (shown.k !== hudState.breaks) { if (shown.k != null && hudState.breaks > shown.k) bump(hBreaks.parentElement); hBreaks.textContent = shown.k = hudState.breaks; }
    if (shown.g !== !!hudState.goldgear) { shown.g = !!hudState.goldgear; hGG.classList.toggle('got', shown.g); }
  }
  function bump(p) { p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  // 傾きメーターは毎フレーム更新（hud.tilt が無ければ ui.input.tilt）
  let lastNeedle = null;
  (function loop() {
    const t = hudState.tilt ?? input.tilt;
    const deg = Math.max(-1, Math.min(1, t || 0)) * 60;
    if (current === 'hud' && Math.abs(deg - (lastNeedle ?? 999)) > 0.3) { needle.setAttribute('transform', `rotate(${deg.toFixed(1)} 85 80)`); lastNeedle = deg; }
    requestAnimationFrame(loop);
  })();

  // ---------- トースト・演出 ----------
  let toastTimer = 0;
  function toast(text, ms = 1800) {
    const t = $('.zc-toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
  }
  function flash(kind = 'break') { const f = $('.zc-flash'); f.className = 'zc-flash'; void f.offsetWidth; f.classList.add(kind); }
  function countdown(n = 3) {
    const box = $('.zc-count');
    return new Promise(res => {
      let i = n;
      const step = () => {
        box.innerHTML = `<span>${i > 0 ? i : 'スタート!'}</span>`;
        if (i <= 0) { setTimeout(() => { box.innerHTML = ''; }, 800); res(); return; }
        i--; setTimeout(step, 700);
      };
      step();
    });
  }

  // ---------- 結果（メダル演出） ----------
  let resultTimers = [];
  function showResult(r = {}) {
    resultTimers.forEach(clearTimeout); resultTimers = [];
    const medal = r.medal || null;
    if (r.courseId != null) lastCourse = r.courseId;
    resultCourse = lastCourse; resultNext = r.nextId;
    const nx = nextCourse();
    const p = $('[data-s=result] .zc-panel');
    p.innerHTML = `
      <h2>ゴール！</h2>
      <div class="zc-medal">
        <div class="rays">${raysSVG(medal)}</div>
        <div class="disc">${medalSVG(medal)}</div>
        <div class="zc-sparks">${Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, d = 80 + (i % 3) * 16; return `<i style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;animation-delay:${(0.75 + (i % 4) * 0.04).toFixed(2)}s"></i>`; }).join('')}</div>
        <div class="label">${{ gold: '金のゼンマイ', silver: '銀のゼンマイ', bronze: '銅のゼンマイ' }[medal] || '完走'}</div>
        <div class="why">${{ gold: r.hasGear === false ? 'ボルト全部' : 'ボルトとはぐるま全部', silver: 'ボルト全部', bronze: 'クリア' }[medal] || ''}</div>
      </div>
      <div class="zc-rows">
        <div class="zc-row"><span class="ic">${ICON.clock}</span>タイム<span class="v">${fmtTime(r.time)}</span></div>
        <div class="zc-row"><span class="ic">${ICON.bolt}</span>ボルト<span class="v">${r.bolts ?? r.boltsGained ?? 0}<small style="font-size:14px;opacity:.6"> / ${r.boltsTotal ?? 0}</small></span></div>
        <div class="zc-row"><span class="ic">${ICON.crack}</span>こわれた回数${(r.breaks ?? 0) === 0 ? '<span class="tag">ノーミス</span>' : ''}<span class="v">${r.breaks ?? 0}</span></div>
        ${r.hasGear === false ? '' : `<div class="zc-row"><span class="ic">${ICON.goldgear}</span>黄金の歯車<span class="v">${r.goldgear ? 'あり' : 'なし'}</span></div>`}
        ${r.par && r.par.gold != null ? `<div class="zc-par">めやすタイム　金 ${fmtTime(r.par.gold)}　銀 ${fmtTime(r.par.silver)}</div>` : ''}
        <div class="zc-row total">合計<span class="v" data-k="score">0</span><small style="font-weight:900;margin-left:2px">点</small></div>
      </div>
      <div class="zc-newbest">${r.newBest ? '新記録！' : ''}</div>
      <div class="zc-btns row">
        <button class="zc-btn ${nx ? "" : "sub"}" data-act="restart">${ICON.redo}もう一度</button>
        <button class="zc-btn" data-act="next" ${nx ? '' : 'hidden'} ${nx && nx.unlocked === false ? 'disabled' : ''}>次のコース${ICON.arrow}</button>
        <button class="zc-btn ${nx ? 'sub' : ''}" data-act="quit">コース選択</button>
      </div>
      <div class="zc-skip">タップで早送り</div>`;
    showScreen('result'); refreshNext();
    const rows = [...p.querySelectorAll('.zc-row')];
    const scoreEl = p.querySelector('[data-k=score]');
    const total = r.score ?? 0;
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      resultTimers.forEach(clearTimeout);
      rows.forEach(x => x.classList.add('on'));
      scoreEl.textContent = total.toLocaleString();
      p.querySelector('.zc-medal').classList.add('show');
      if (r.newBest) p.querySelector('.zc-newbest').classList.add('on');
      p.querySelector('.zc-btns').classList.add('on');
      p.querySelector('.zc-skip').style.visibility = 'hidden';
      const first = p.querySelector('.zc-btns .zc-btn:not([disabled])');
      if (first && !(touchForced ?? touchMode)) first.focus({ preventScroll: true });
    };
    rows.forEach((x, i) => resultTimers.push(setTimeout(() => x.classList.add('on'), 450 + i * 280)));
    // 合計のカウントアップ
    const t0 = 450 + rows.length * 280;
    resultTimers.push(setTimeout(() => {
      const start = performance.now(), dur = 700;
      const tick = now => {
        if (done) return;
        const k = Math.min(1, (now - start) / dur);
        scoreEl.textContent = Math.round(total * (1 - Math.pow(1 - k, 3))).toLocaleString();
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, t0 - 280));
    resultTimers.push(setTimeout(() => { if (done) return; p.querySelector('.zc-medal').classList.add('show'); }, t0 + 300));
    resultTimers.push(setTimeout(finish, t0 + 1600));
    p.onpointerdown = e => { if (!e.target.closest('.zc-btn')) finish(); };
  }

  // ---------- 設定 ----------
  function renderSettings() {
    const box = $('.zc-set');
    const seg = (key, opts2) => `<div class="zc-seg" data-seg="${key}">${opts2.map(([v, l]) => `<button data-v="${v}" class="${settings[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const segN = (key, o) => `<div class="zc-seg" data-seg="${key}" data-num="1">${o.map(([v, l]) => `<button data-v="${v}" class="${+settings[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const range = (key, min, max, step, fmt) => `<div class="zc-range"><input type="range" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${settings[key]}"><output>${fmt(settings[key])}</output></div>`;
    const tog = key => `<button class="zc-tog ${settings[key] ? 'on' : ''}" data-tog="${key}" aria-pressed="${settings[key]}"></button>`;
    box.innerHTML = `
      <div class="sec">音と映像</div>
      <label>音量</label>${range('sound', 0, 1, 0.05, v => Math.round(v * 100) + '%')}
      <label>影<small>オンにするときれい。重いときはオフ</small></label>${tog('shadows')}
      <label>画面の向き<small>横固定：縦持ちでも画面を横向きにします（端末のロックが効かない時は、画面を回転して表示）</small></label>${seg('orientation', [['auto', '自動'], ['landscape', '横固定']])}
      <label>自動で全画面<small>ゲーム中に最初に画面をさわると全画面にします</small></label>${tog('autoFullscreen')}
      <label>全画面にする</label><button class="zc-btn small sub" data-act="fs">${ICON.fs}全画面の切り替え</button>
      <div class="sec" style="font-weight:700;letter-spacing:0;color:var(--zc-brown2);border:0;line-height:1.6">iPhone の Safari では全画面にできません。共有ボタン →「ホーム画面に追加」から開くと、上のバーのない全画面で遊べます。</div>
      <div class="sec">傾きの操作</div>
      <label>操作のしかた<small>自動＝センサーが使えればセンサー、だめならスワイプ</small></label>${seg('control', [['auto', '自動'], ['gyro', 'センサー'], ['swipe', 'スワイプ']])}
      <label>センサーの感度<small>±5°くらいは水平とみなします</small></label>${range('gyroSensitivity', 0.5, 2, 0.1, v => '×' + (+v).toFixed(1))}
      <label>傾きの追従<small>画面が傾くはやさです。酔いやすい人は「なめらか」がおすすめです</small></label>${segN('tiltSmooth', [[0, 'なめらか'], [1, 'ふつう'], [2, 'すばやい']])}
      <label>左右を反対にする</label>${tog('gyroInvert')}
      <label>傾きセンサー<small class="zc-gyro-status" data-k="gyrost2"></small></label>
      <div class="zc-btns row" style="justify-content:flex-end;gap:8px">
        <button class="zc-btn small" data-act="gyro" data-k="gyrobtn2">センサーを許可</button>
        <button class="zc-btn small sub" data-act="recenter">基準リセット</button>
      </div>`;
    for (const r of box.querySelectorAll('input[type=range]')) {
      const paint = () => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
      paint();
      r.addEventListener('input', () => {
        const k = r.dataset.range; settings[k] = +r.value; paint();
        r.nextElementSibling.textContent = k === 'sound' ? Math.round(settings[k] * 100) + '%' : '×' + settings[k].toFixed(1);
        changed();
      });
    }
    refreshGyroUI();
  }
  el.querySelector('.zc-set').addEventListener('click', e => {
    const t = e.target.closest('[data-tog]');
    if (t) { const k = t.dataset.tog; settings[k] = !settings[k]; t.classList.toggle('on', settings[k]); t.setAttribute('aria-pressed', settings[k]); changed(); return; }
    const sb = e.target.closest('[data-seg] button');
    if (sb) { const k = sb.parentElement.dataset.seg; settings[k] = sb.parentElement.dataset.num ? +sb.dataset.v : sb.dataset.v; sb.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === sb)); changed(); updatePad(); if (k === 'orientation') applyOrientation(true); }
  });
  function changed() { sanitize(settings); saveSettings(); call('onSettings', { ...settings }); }

  // ---------- ジャイロ ----------
  const needsPermission = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  const hasOrientation = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  function requestGyro() {
    let r;
    if (typeof H.onRequestGyro === 'function') {
      r = call('onRequestGyro'); // ボタン押下の中で同期的に呼ぶ（iOS の許可ダイアログ用）
    } else if (needsPermission) {
      r = DeviceOrientationEvent.requestPermission().catch(() => 'denied');
    } else {
      r = hasOrientation ? 'granted' : 'unsupported';
    }
    Promise.resolve(r).then(s => { if (typeof s === 'string') setGyroStatus(s, true); });
    // 何も返らない・何も起きない状態を作らない：1.5秒たっても状態が変わらなければ理由を出す
    setTimeout(() => { if (gyroState === 'unknown') setGyroStatus('unsupported', true); }, 1500);
  }
  const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
  const reasonFor = s => {
    const frame = inFrame ? 'この表示枠ではセンサーが使えません。' : (s === 'denied' ? 'センサーの許可が出ませんでした。' : 'この端末・ブラウザではセンサーが使えません。');
    return frame + '画面を指でなぞって傾けてください。ジャイロで遊ぶにはゲームをブラウザで直接開いてください。';
  };
  // 許可は通ったがセンサーが無反応（枠が遮断など）なら、2.5秒でスワイプ傾きに自動で切り替える
  let gyroWatch = 0, gyroSeen = false;
  const onOri = e => { if (e.beta != null || e.gamma != null) { gyroSeen = true; clearTimeout(gyroWatch); window.removeEventListener('deviceorientation', onOri); } };
  function watchGyro() {
    gyroSeen = false; clearTimeout(gyroWatch);
    window.addEventListener('deviceorientation', onOri);
    gyroWatch = setTimeout(() => { window.removeEventListener('deviceorientation', onOri); if (!gyroSeen && gyroState === 'granted') setGyroStatus('unsupported'); }, 2500);
  }
  let gyroReason = '';
  function setGyroStatus(s, fromButton = false) {
    gyroState = s; gyroReason = (s === 'denied' || s === 'unsupported') ? reasonFor(s) : '';
    if (s === 'granted') watchGyro(); else clearTimeout(gyroWatch);
    refreshGyroUI(); updatePad();
    if (s === 'granted') toast('傾きセンサーで遊べます');
    else if (gyroReason) toast(gyroReason, 7000);
  }
  function refreshGyroUI() {
    const txt = { granted: 'オン（使えます）', denied: '許可されませんでした', unsupported: 'この端末では使えません', unknown: needsPermission ? 'まだ許可していません' : '自動で使います' }[gyroState];
    const note = gyroReason ? '\n' + gyroReason : '';
    const cls = gyroState === 'granted' ? 'ok' : (gyroState === 'denied' || gyroState === 'unsupported') ? 'ng' : '';
    for (const k of ['gyrost', 'gyrost2']) { const n = $(`[data-k=${k}]`); if (n) { n.textContent = (k === 'gyrost' ? '傾きセンサー：' : '') + txt + note; n.className = (k === 'gyrost' ? 'zc-gyro-note ' : 'zc-gyro-status ') + cls; } }
    const showTitleBtn = (touchForced ?? touchMode) && gyroState !== 'granted';
    $('[data-k=gyrobtn]').style.display = showTitleBtn ? '' : 'none';
    $('[data-k=gyrost]').style.display = (touchForced ?? touchMode) ? '' : 'none';
    const b2 = $('[data-k=gyrobtn2]'); if (b2) b2.disabled = gyroState === 'granted';
  }

  // ---------- スキン ----------
  let wallet = { bolts: 0, skins: [] };
  const confirmEl = $('.zc-confirm');
  function setWallet(w = {}) { wallet = { bolts: w.bolts ?? 0, skins: w.skins || [] }; if (current === 'skins') renderSkins(); }
  let pendingBuy = null;
  function chainsSVG() {
    // 斜め2本の鎖（フェルトの輪＋縫い目）。viewBox 100x130 を伸縮して使う
    const link = (x, y, rot, k) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})"><ellipse rx="${k ? 6 : 4}" ry="${k ? 3.4 : 5.4}" fill="#9aa6b8" stroke="#3f2616" stroke-width="1.8"/><ellipse rx="${k ? 3.4 : 1.6}" ry="${k ? 1.4 : 3}" fill="#4a566e" opacity=".55"/></g>`;
    let s = '';
    for (const [x1, y1, x2, y2] of [[4, 6, 96, 124], [96, 6, 4, 124]]) {
      const n = 14, ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      for (let i = 0; i <= n; i++) s += link(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, ang + (i % 2 ? 90 : 0), i % 2);
    }
    return `<svg class="chains" viewBox="0 0 100 130" preserveAspectRatio="none">${s}</svg>`;
  }
  function renderSkins() {
    $('[data-k=wbolts]').textContent = wallet.bolts.toLocaleString();
    $('.zc-skinlist').innerHTML = wallet.skins.map(s => {
      const lockedNow = !s.owned, anim = pendingBuy === s.id && s.owned;
      const need = Math.max(0, (s.price || 0) - wallet.bolts), can = need === 0;
      return `<div class="zc-skin ${s.equipped ? 'on' : ''} ${lockedNow ? 'locked' : ''} ${anim ? 'unchain' : ''}">
        <div class="pv">${skinSVG(s.colors)}${lockedNow || anim ? `<div class="zc-chains">${chainsSVG()}<div class="klock">${ICON.lock}</div></div>` : ''}</div><div class="sn">${esc(s.name)}</div>
        ${lockedNow ? `<div class="cost"><span class="ic">${ICON.bolt}</span><b>${s.price}</b>ボルトでこうかん</div><div class="need">${can ? '　' : `あと ${need} ボルト`}</div>` : '<div class="cost own">もっている</div><div class="need">　</div>'}
        ${s.equipped ? '<div class="zc-badge">そうび中</div>'
          : s.owned ? `<button class="zc-btn small" data-act="equip" data-id="${esc(s.id)}">そうび</button>`
          : `<button class="zc-btn small ${can ? '' : 'sub'}" data-act="buy" data-id="${esc(s.id)}" aria-disabled="${!can}">こうかんする</button>`}</div>`;
    }).join('') || '<div class="zc-empty">スキンはまだありません</div>';
  }
  function askConfirm(msg, yes) {
    return new Promise(res => {
      $('[data-k=cmsg]').textContent = msg; $('[data-act=cyes]').textContent = yes; confirmEl.classList.add('on');
      const done = v => { confirmEl.classList.remove('on'); confirmEl.removeEventListener('click', h); res(v); };
      const h = e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'cyes') done(true); else if (a === 'cno' || e.target === confirmEl) done(false); };
      confirmEl.addEventListener('click', h);
    });
  }
  async function buySkin(id) {
    const s = wallet.skins.find(x => x.id === id); if (!s || s.owned) return;
    if (wallet.bolts < s.price) { toast(`あと ${s.price - wallet.bolts} ボルト足りません`); return; }
    if (!(await askConfirm(`「${s.name}」を ${s.price} ボルトでこうかんしますか？`, 'こうかんする'))) return;
    pendingBuy = id; setTimeout(() => { pendingBuy = null; if (current === 'skins') renderSkins(); }, 1100);
    const r = await Promise.resolve(call('onBuySkin', id));
    if (r !== 'ok') pendingBuy = null;
    if (r === 'ok') toast(`「${s.name}」をこうかんした！`);
    else if (r === 'poor') toast('ボルトが足りません');
    else if (r === 'owned') toast('もう持っています');
  }

  // ---------- 全画面 ----------
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsSupported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  function toggleFullscreen(auto = false) {
    const de = document.documentElement;
    if (typeof H.onFullscreen === 'function') { // ゲーム側に任せる。'ok'|'unsupported'（Promise 可）
      Promise.resolve(call('onFullscreen')).then(s => { if (s === 'unsupported' && !auto) fsFail(); }).catch(() => { if (!auto) fsFail(); });
      return;
    }
    try {
      if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      if (!fsSupported) throw new Error('unsupported');
      const p = (de.requestFullscreen || de.webkitRequestFullscreen).call(de);
      if (p && p.catch) p.catch(() => { if (!auto) fsFail(); });
    } catch { if (!auto) fsFail(); }
  }
  const fsFail = () => toast('この画面ではフルスクリーンにできません。ブラウザのメニューから「ホーム画面に追加」か、ページ自体をブラウザで開いてください', 7000);
  const fsSync = () => el.classList.toggle('is-fs', !!fsEl());
  document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
  // HUD で最初にタッチした時に一度だけ全画面を試す（設定で切れる）
  let fsTried = false;
  el.addEventListener('pointerdown', e => {
    if (fsTried || current !== 'hud' || !settings.autoFullscreen || e.pointerType === 'mouse' || fsEl()) return;
    fsTried = true; toggleFullscreen(true);
  }, true);

  // 実際の表示高さ（回転中も UI 自身の寸法で測る）で「低い画面」クラスを付ける
  const fitShort = () => { const h = el.clientHeight, w = el.clientWidth; el.classList.toggle('zc-short', h > 0 && h <= 520); el.classList.toggle('zc-narrow', w > 0 && w <= 560); };
  try { new ResizeObserver(fitShort).observe(el); } catch { addEventListener('resize', fitShort); }
  fitShort();

  // ---------- 画面の向き（横固定） ----------
  // 横固定：まず screen.orientation.lock('landscape')（全画面中の Android などで有効）を試し、
  // それでも縦の画面なら、回転対象（opts.rotateTarget か root）を90°回して横レイアウトにする。
  const rotTarget = opts.rotateTarget || root;
  let rotated = false, rotSaved = null;
  function setRotated(on) {
    if (on === rotated) return;
    rotated = on; el.classList.toggle('zc-rot', on);
    document.documentElement.classList.toggle('zc-rotated', on);
    if (on) {
      rotSaved = rotTarget.style.cssText;
      rotTarget.style.cssText += `;position:fixed;left:${innerWidth}px;top:0;width:${innerHeight}px;height:${innerWidth}px;transform-origin:0 0;transform:rotate(90deg);overflow:hidden;`;
    } else if (rotSaved != null) { rotTarget.style.cssText = rotSaved; rotSaved = null; }
    call('onRotate', rotated);
  }
  async function applyOrientation(userAction = false) {
    const want = settings.orientation === 'landscape';
    if (!want) { try { screen.orientation?.unlock?.(); } catch {} setRotated(false); return; }
    const portrait = (() => { const t = rotated ? [innerHeight, innerWidth] : [innerWidth, innerHeight]; return t[1] > t[0]; })();
    if (!portrait) { setRotated(false); return; }
    try { await screen.orientation.lock('landscape'); setRotated(false); return; } catch {}
    if (touchMode || touchForced) setRotated(true);
  }
  // 回転中は innerWidth/Height が縦のままなので、回転対象のサイズを実寸に合わせ直す
  const refit = () => {
    if (rotated) { if (innerWidth > innerHeight) setRotated(false); else { rotTarget.style.left = innerWidth + 'px'; rotTarget.style.width = innerHeight + 'px'; rotTarget.style.height = innerWidth + 'px'; } }
    else if (settings.orientation === 'landscape') applyOrientation();
  };
  addEventListener('resize', refit); addEventListener('orientationchange', () => setTimeout(refit, 200));
  // ポインタ座標を（回転があれば戻して）UI のローカル座標にする
  const rotPt = e => {
    if (rotated) return { x: e.clientY, y: innerWidth - e.clientX };
    const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function setButtonLabels(l = {}) {
    if (l.a != null) $('.zc-tbtn.a span').textContent = l.a;
    if (l.b != null) $('.zc-tbtn.b span').textContent = l.b;
  }
  // AB同時押しの仕掛けの近く：A・Bを両方光らせ「A+B」を出す（ゲームは近づいたら true、離れたら false）
  function setCombo(on) {
    on = !!on;
    el.querySelector('.zc-combo').classList.toggle('on', on);
    $$('.zc-tbtn').forEach(b => b.classList.toggle('combo', on));
  }

  // ---------- タッチ操作（A/B・スワイプ傾き） ----------
  const pad = $('.zc-pad'), ring = $('.zc-pad .ring'), knob = ring.querySelector('i');
  const padEnabled = () => (touchForced ?? touchMode) && current === 'hud' &&
    (settings.control === 'swipe' || gyroState === 'denied' || gyroState === 'unsupported' || (settings.control === 'auto' && gyroState !== 'granted'));
  function updatePad() {
    $('.zc-touch').classList.toggle('on', current === 'hud');
    pad.style.display = padEnabled() ? '' : 'none';
  }
  let hintTimer = 0, hintShown = 0;
  function flashHint() {
    if (hintShown >= 2) return; hintShown++;
    pad.classList.add('showhint'); clearTimeout(hintTimer); hintTimer = setTimeout(() => pad.classList.remove('showhint'), 3500);
  }
  let tp = null; // { id, x0, y0, side, mode:'wait'|'hold'|'drag', timer }
  const unit = () => Math.max(60, Math.min(el.clientWidth, el.clientHeight) * 0.2);
  pad.addEventListener('pointerdown', e => {
    if (tp) return;
    e.preventDefault();
    try { pad.setPointerCapture(e.pointerId); } catch {}
    const p = rotPt(e);
    tp = { id: e.pointerId, x0: p.x, y0: p.y, side: p.x < el.clientWidth / 2 ? -1 : 1, mode: 'wait' };
    tp.timer = setTimeout(() => { if (tp && tp.mode === 'wait') { tp.mode = 'hold'; input.tilt = tp.side; } }, 140);
    ring.style.left = (p.x - pad.offsetLeft) + 'px'; ring.style.top = (p.y - pad.offsetTop) + 'px'; ring.classList.add('on');
    knob.style.transform = '';
    pad.classList.remove('showhint');
  });
  pad.addEventListener('pointermove', e => {
    if (!tp || e.pointerId !== tp.id) return;
    const dx = rotPt(e).x - tp.x0;
    if (tp.mode !== 'drag' && Math.abs(dx) > 10) { tp.mode = 'drag'; clearTimeout(tp.timer); }
    if (tp.mode === 'drag') {
      input.tilt = Math.max(-1, Math.min(1, dx / unit()));
      knob.style.transform = `translateX(${(input.tilt * 30).toFixed(0)}px)`;
    }
  });
  const padUp = e => {
    if (!tp || e.pointerId !== tp.id) return;
    clearTimeout(tp.timer); tp = null; input.tilt = 0; ring.classList.remove('on');
  };
  pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp); pad.addEventListener('lostpointercapture', padUp);
  for (const btn of $$('.zc-tbtn')) {
    const k = btn.dataset.key; const ids = new Set();
    const set = () => { input[k] = ids.size > 0; btn.classList.toggle('down', input[k]); };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); ids.add(e.pointerId); try { btn.setPointerCapture(e.pointerId); } catch {} set(); try { navigator.vibrate?.(8); } catch {} });
    const up = e => { ids.delete(e.pointerId); set(); };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  }
  function resetInput() { input.tilt = 0; input.a = false; input.b = false; tp = null; ring.classList.remove('on'); $$('.zc-tbtn').forEach(b => b.classList.remove('down')); }
  window.addEventListener('blur', resetInput);

  // ---------- スクロール・ズーム・長押しメニューの抑止 ----------
  if (opts.lockPage !== false) {
    const scrollable = t => t.closest?.('.zc-panel, .zc-cards, input[type=range]');
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !scrollable(e.target)) e.preventDefault(); }, { passive: false });
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
    document.addEventListener('contextmenu', e => e.preventDefault());
    let lastTouchEnd = 0;
    document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTouchEnd < 320 && !e.target.closest?.('input')) e.preventDefault(); lastTouchEnd = now; }, { passive: false });
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overscrollBehavior = 'none';
  }

  // ---------- 公開 ----------
  setCourses([]);
  refreshGyroUI();
  if (settings.orientation === 'landscape') setTimeout(() => applyOrientation(), 0);
  showScreen('title');
  return {
    el, input,
    showScreen,
    get screen() { return current; },
    setCourses, setHUD, showResult, toast, flash, countdown, setResume, setButtonLabels, setCombo, setWallet,
    get rotated() { return rotated; },
    setTouchVisible(v) { touchForced = v == null ? null : !!v; applyTouchClass(); refreshGyroUI(); updatePad(); },
    getSettings: () => ({ ...settings }),
    setGyroStatus,
    get gyroStatus() { return gyroState; },
  };
}

// ======================================================================
// 補助
// ======================================================================
function sanitize(s) {
  s.sound = clamp(+s.sound, 0, 1, DEFAULT_SETTINGS.sound);
  s.gyroSensitivity = clamp(+s.gyroSensitivity, 0.5, 2, 1);
  s.tiltSmooth = [0, 1, 2].includes(+s.tiltSmooth) ? +s.tiltSmooth : 0;
  if (!['auto', 'landscape'].includes(s.orientation)) s.orientation = 'auto';
  s.shadows = !!s.shadows; s.gyroInvert = !!s.gyroInvert; s.autoFullscreen = s.autoFullscreen !== false;
  if (!['auto', 'gyro', 'swipe'].includes(s.control)) s.control = 'auto';
  for (const k of Object.keys(s)) if (!(k in DEFAULT_SETTINGS)) delete s[k];
}
function clamp(v, a, b, d) { return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }
function isTouchDevice() {
  try { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches; } catch { return false; }
}
export function fmtTime(sec) {
  if (sec == null || !Number.isFinite(sec)) return '--:--.--';
  const cs = Math.floor(Math.max(0, sec) * 100);
  const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100;
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// 歯車の輪郭（台形の歯）
function gearPath(cx, cy, ro, ri, n, hole = 0) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, w = Math.PI / n;
    const pts = [[ri, a - w * 0.62], [ro, a - w * 0.36], [ro, a + w * 0.36], [ri, a + w * 0.62]];
    for (const [r, t] of pts) d += (d ? 'L' : 'M') + (cx + r * Math.cos(t)).toFixed(2) + ',' + (cy + r * Math.sin(t)).toFixed(2);
    const t2 = a + w * 1.38;
    d += `A${ri},${ri} 0 0 1 ${(cx + ri * Math.cos(t2)).toFixed(2)},${(cy + ri * Math.sin(t2)).toFixed(2)}`;
  }
  d += 'Z';
  if (hole) d += `M${cx + hole},${cy}A${hole},${hole} 0 1 0 ${cx - hole},${cy}A${hole},${hole} 0 1 0 ${cx + hole},${cy}Z`;
  return d;
}
// ゼンマイの巻き鍵（中心 0,0、横幅およそ 2）
// ゼンマイの巻き鍵（中心 0,0、横幅およそ 2）：左に蝶の羽のような2枚のつまみ、右へ軸
function keyG(fill, stroke, sw, hole) {
  return `<g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round">
    <path d="M-0.55,-0.1 L0.78,-0.1 L0.78,0.1 L-0.55,0.1Z"/>
    <rect x="0.56" y="-0.2" width="0.14" height="0.4" rx="0.03"/>
    <path d="M-0.5,-0.14 C-0.48,-0.62 -0.95,-1.02 -1.14,-0.66 C-1.3,-0.34 -1.0,-0.1 -0.62,-0.06Z"/>
    <path d="M-0.5,0.14 C-0.48,0.62 -0.95,1.02 -1.14,0.66 C-1.3,0.34 -1.0,0.1 -0.62,0.06Z"/>
    <circle cx="-0.56" cy="0" r="0.17"/></g>
    ${hole ? `<g fill="${hole}"><ellipse cx="-0.86" cy="-0.5" rx="0.1" ry="0.14" transform="rotate(-35 -0.86 -0.5)"/><ellipse cx="-0.86" cy="0.5" rx="0.1" ry="0.14" transform="rotate(35 -0.86 0.5)"/></g>` : ''}`;
}
const MEDAL_COL = {
  gold: ['#fff4bf', '#f2c443', '#a07814', '#5a3f0a'],
  silver: ['#ffffff', '#cfd8de', '#7b868e', '#3c4448'],
  bronze: ['#f9d2b0', '#c27a45', '#7a4220', '#40200c'],
  none: ['#f1e6cf', '#c9b78f', '#8c7a55', '#5a4a30'],
};
function medalSVG(kind) {
  const [hi, mid, lo, ink] = MEDAL_COL[kind] || MEDAL_COL.none;
  const id = 'm' + Math.random().toString(36).slice(2, 8);
  return `<svg viewBox="0 0 100 100"><defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient></defs>
    <path d="${gearPath(50, 50, 48, 42, 20)}" fill="url(#${id})" stroke="${ink}" stroke-width="2.5"/>
    <circle cx="50" cy="50" r="33" fill="none" stroke="${ink}" stroke-width="2" opacity=".55"/>
    <circle cx="50" cy="50" r="30" fill="${mid}" opacity=".35"/>
    <g transform="translate(52 50) rotate(-30) scale(22)" opacity="${kind ? .9 : .45}">${keyG(kind ? ink : lo, 'none', 0, mid)}</g>
    ${kind ? '' : `<text x="50" y="86" text-anchor="middle" font-size="11" font-weight="900" fill="${ink}" opacity=".6">？</text>`}
    <ellipse cx="38" cy="30" rx="14" ry="6" fill="#fff" opacity=".35" transform="rotate(-30 38 30)"/></svg>`;
}
function raysSVG(kind) {
  const c = { gold: '#ffd76e', silver: '#e8f0f4', bronze: '#f0a874' }[kind] || '#e8dcbc';
  let r = '';
  for (let i = 0; i < 16; i++) r += `<path d="M50,50 L${(50 + 50 * Math.cos((i - .18) / 16 * Math.PI * 2)).toFixed(1)},${(50 + 50 * Math.sin((i - .18) / 16 * Math.PI * 2)).toFixed(1)} L${(50 + 50 * Math.cos((i + .18) / 16 * Math.PI * 2)).toFixed(1)},${(50 + 50 * Math.sin((i + .18) / 16 * Math.PI * 2)).toFixed(1)}Z"/>`;
  return `<svg viewBox="0 0 100 100"><defs><radialGradient id="rg"><stop offset=".3" stop-color="${c}" stop-opacity=".9"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><g fill="url(#rg)">${r}</g></svg>`;
}
function courseArt(i) {
  const bg = ['#1d4a52', '#23414a', '#1a3340'][i % 3];
  const gearC = ['#c9a04a', '#b0643a', '#d8b45c'][i % 3];
  const grid = `<pattern id="cg${i}" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="rgba(255,255,255,.12)" stroke-width=".7"/></pattern>`;
  // 足場（トラス）
  const truss = (x1, y1, x2, y2, col) => {
    let s = `<g stroke="${col}" stroke-width="2.2" fill="none"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line x1="${x1}" y1="${y1 + 7}" x2="${x2}" y2="${y2 + 7}"/>`;
    const n = 8;
    for (let k = 0; k < n; k++) {
      const ax = x1 + (x2 - x1) * k / n, ay = y1 + (y2 - y1) * k / n, bx = x1 + (x2 - x1) * (k + 1) / n, by = y1 + (y2 - y1) * (k + 1) / n;
      s += `<line x1="${ax.toFixed(1)}" y1="${(k % 2 ? ay : ay + 7).toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(k % 2 ? by + 7 : by).toFixed(1)}" stroke-width="1.3"/>`;
    }
    return s + '</g>';
  };
  const cart = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-13" y="-10" width="26" height="7" rx="2" fill="#8a5a36" stroke="#3f2616" stroke-width="1.5"/><circle cx="-8" cy="-1" r="4.5" fill="#c9a04a" stroke="#3f2616" stroke-width="1.5"/><circle cx="8" cy="-1" r="4.5" fill="#c9a04a" stroke="#3f2616" stroke-width="1.5"/><circle cx="0" cy="-17" r="6" fill="#efe0bf" stroke="#3f2616" stroke-width="1.5"/><circle cx="-2" cy="-17" r="1" fill="#3f2616"/><circle cx="2" cy="-17" r="1" fill="#3f2616"/><line x1="0" y1="-23" x2="0" y2="-28" stroke="#3f2616" stroke-width="1.3"/><circle cx="0" cy="-29" r="1.6" fill="#ffc56b"/></g>`;
  const scenes = [
    `<path d="${gearPath(230, 30, 34, 28, 14, 8)}" fill="none" stroke="${gearC}" stroke-width="2" opacity=".55"/>${truss(20, 70, 150, 62, '#c9a04a')}${truss(150, 82, 260, 88, '#c9a04a')}<rect x="168" y="70" width="40" height="5" fill="#b0643a" stroke="#3f2616" stroke-width="1"/>${cart(80, 66, -4)}`,
    `<g stroke="#b0643a" stroke-width="7" fill="none" opacity=".6"><path d="M-5,25 H90 Q110,25 110,45 V110"/><path d="M200,-5 V30 Q200,45 215,45 H280"/></g>${truss(10, 60, 120, 70, '#c9a04a')}<g transform="translate(185 66)"><line x1="-45" y1="0" x2="45" y2="-8" stroke="#c9a04a" stroke-width="4"/><circle r="5" fill="#b0643a" stroke="#3f2616" stroke-width="1.5"/></g>${cart(60, 66, 5)}`,
    `<circle cx="210" cy="50" r="42" fill="#efe0bf" opacity=".14" stroke="${gearC}" stroke-width="2"/><g stroke="${gearC}" stroke-width="3" opacity=".7"><line x1="210" y1="50" x2="210" y2="18"/><line x1="210" y1="50" x2="232" y2="62"/></g><path d="${gearPath(120, 82, 30, 25, 12, 6)}" fill="none" stroke="#c9a04a" stroke-width="2"/><g stroke="#8e6a24" stroke-width="2"><line x1="60" y1="0" x2="80" y2="48"/></g><circle cx="80" cy="52" r="9" fill="#b0643a" stroke="#3f2616" stroke-width="1.5"/>${truss(0, 78, 70, 74, '#c9a04a')}${cart(36, 74, -3)}`,
  ];
  return `<svg viewBox="0 0 270 110" preserveAspectRatio="xMidYMid slice"><defs>${grid}</defs><rect width="270" height="110" fill="${bg}"/><rect width="270" height="110" fill="url(#cg${i})"/><circle cx="40" cy="22" r="22" fill="#ffc56b" opacity=".18"/>${scenes[i % 3]}</svg>`;
}

function uraArt(world) {
  const col = { 1: ['#1f3b34', '#2f5a46'], 2: ['#1b2f48', '#2a4a6a'], 3: ['#1b2145', '#34407a'], 4: ['#1b2f5a', '#3a5a9a'], 5: ['#2a1a10', '#4a2a1a'], 6: ['#5a2e14', '#8a4a20'], 7: ['#2a0e0a', '#7a2410'], 8: ['#2a1450', '#6a2a8a'] }[world] || ['#1b2145', '#34407a'];
  return `<svg viewBox="0 0 150 60" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="ua${world}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient></defs>
    <rect width="150" height="60" fill="url(#ua${world})"/><circle cx="118" cy="16" r="9" fill="#f7eed9"/><circle cx="122" cy="13" r="8" fill="${col[0]}"/>
    <g fill="#f7eed9" opacity=".8"><circle cx="20" cy="12" r="1"/><circle cx="52" cy="22" r="1.2"/><circle cx="84" cy="9" r="1"/><circle cx="104" cy="30" r="1"/><circle cx="34" cy="34" r=".8"/></g>
    <path d="M0 46 Q 40 36 80 48 T 150 42" fill="none" stroke="#b9c6e6" stroke-width="5" stroke-linecap="round" opacity=".9"/><path d="M0 46 Q 40 36 80 48 T 150 42" fill="none" stroke="#3f2616" stroke-width="1.2" stroke-dasharray="4 3"/></svg>`;
}
// スキンの色見本：車（荷台と車輪）とネジまる（頭とおなか）を2色で
function cssColor(v, d) {
  if (typeof v === 'number' && Number.isFinite(v)) return '#' + (v & 0xffffff).toString(16).padStart(6, '0');
  if (typeof v === 'string' && v) return v;
  return d;
}
// colors：null（既定）| [c1,c2] | {body,cream,rim,head,belly}。色は 0xRRGGBB の数値でも '#rrggbb' でも可
function skinColors(c) {
  const D = { body: '#c9a04a', cream: '#efe0bf', rim: '#d8b45c', head: '#efe0bf', belly: '#efe0bf' };
  if (Array.isArray(c)) { const [c1, c2] = c; return { body: cssColor(c1, D.body), head: cssColor(c1, D.head), rim: cssColor(c2, D.rim), cream: cssColor(c2, D.cream), belly: cssColor(c2, D.belly) }; }
  if (c && typeof c === 'object') return { body: cssColor(c.body, D.body), cream: cssColor(c.cream, D.cream), rim: cssColor(c.rim ?? c.body, D.rim), head: cssColor(c.head ?? c.body, D.head), belly: cssColor(c.belly ?? c.cream, D.belly) };
  return D;
}
// スキンの色見本：車（荷台・車輪）とネジまる（頭・おなか）
function skinSVG(colors) {
  const k = skinColors(colors);
  return `<svg viewBox="0 0 80 60"><rect x="6" y="38" width="68" height="9" rx="3" fill="${k.body}" stroke="#3f2616" stroke-width="2"/><rect x="6" y="38" width="68" height="3" fill="${k.cream}" opacity=".7"/>
    <circle cx="22" cy="50" r="7" fill="${k.cream}" stroke="#3f2616" stroke-width="2"/><circle cx="22" cy="50" r="3" fill="${k.rim}"/><circle cx="58" cy="50" r="7" fill="${k.cream}" stroke="#3f2616" stroke-width="2"/><circle cx="58" cy="50" r="3" fill="${k.rim}"/>
    <rect x="30" y="24" width="20" height="15" rx="6" fill="${k.belly}" stroke="#3f2616" stroke-width="2"/><circle cx="40" cy="17" r="10" fill="${k.head}" stroke="#3f2616" stroke-width="2"/>
    <circle cx="36.5" cy="17" r="1.8" fill="#3f2616"/><circle cx="43.5" cy="17" r="1.8" fill="#3f2616"/><line x1="40" y1="7" x2="40" y2="2" stroke="#3f2616" stroke-width="2"/><circle cx="40" cy="2" r="2" fill="#ffc56b" stroke="#3f2616" stroke-width="1"/></svg>`;
}
function miniArt(world, i, special) {
  const bg = { 1: ['#7fae6a', '#5b8a52'], 2: ['#7fcad6', '#3a8ea4'], 3: ['#9fb0dc', '#5568a0'], 4: ['#bfe0f4', '#f4b996'], 5: ['#6b4428', '#3f2a20'], 6: ['#f2c27a', '#d29a4a'], 7: ['#e0764a', '#5a2a22'], 8: ['#f4a8c8', '#c84a8a'] }[world] || ['#7fae6a', '#5b8a52'];
  const gid = 'ma' + world + '_' + i;
  const r = ((i * 7919) % 100) / 100; // コースごとに足場の形を少し変える
  const y1 = 38 + r * 14, y2 = 48 - r * 12;
  return `<svg viewBox="0 0 150 60" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
    <rect width="150" height="60" fill="url(#${gid})"/><circle cx="${118 - r * 20}" cy="14" r="8" fill="#f2c443" opacity=".9"/>
    <path d="M0 ${y1 + 6} Q 40 ${y1 - 4} 80 ${y2 + 6} T 150 ${y2}" fill="none" stroke="#d8b45c" stroke-width="5" stroke-linecap="round"/>
    <path d="M0 ${y1 + 6} Q 40 ${y1 - 4} 80 ${y2 + 6} T 150 ${y2}" fill="none" stroke="#6b4428" stroke-width="1.4" stroke-dasharray="4 3"/>
    <g transform="translate(${30 + r * 40} ${y1 - 3})"><rect x="-8" y="-5" width="16" height="4.5" rx="1.5" fill="#8a5a36" stroke="#3f2616" stroke-width="1"/><circle cx="-5" cy="0" r="3" fill="#d8b45c" stroke="#3f2616" stroke-width="1"/><circle cx="5" cy="0" r="3" fill="#d8b45c" stroke="#3f2616" stroke-width="1"/><circle cx="0" cy="-9" r="4" fill="#efe0bf" stroke="#3f2616" stroke-width="1"/></g>
    ${special ? '<path d="M118 36 l3 -9 l5 6 l5 -6 l3 9z" fill="#f2c443" stroke="#3f2616" stroke-width="1.2"/>' : ''}</svg>`;
}
const ICON = {
  moon: `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="#f7eed9" stroke="#3f2616" stroke-width="2" stroke-linejoin="round"/></svg>`,
  star: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21l1.5-7L2 9.3l7-.8z" fill="#f2c443" stroke="#3f2616" stroke-width="2" stroke-linejoin="round"/></svg>`,
  bolt: `<svg viewBox="0 0 32 32"><path d="M16 3 27.3 9.5V22.5L16 29 4.7 22.5V9.5Z" fill="#f2c443" stroke="#3f2616" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="5.2" fill="#8e6a24" stroke="#3f2616" stroke-width="2"/><path d="M8 11 16 6.5" stroke="#fff5c8" stroke-width="2" stroke-linecap="round" opacity=".8"/></svg>`,
  clock: `<svg viewBox="0 0 32 32"><rect x="13" y="1.5" width="6" height="4" rx="1" fill="#c9a04a" stroke="#3f2616" stroke-width="2"/><circle cx="16" cy="18" r="11.5" fill="#f7eed9" stroke="#3f2616" stroke-width="2.6"/><circle cx="16" cy="18" r="8.5" fill="none" stroke="#c9a04a" stroke-width="1.6"/><path d="M16 18V11.5M16 18l4.5 2.5" stroke="#3f2616" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  crack: `<svg viewBox="0 0 32 32"><path d="${gearPath(16, 16, 14, 11, 10, 4)}" fill="#b0643a" stroke="#3f2616" stroke-width="2" fill-rule="evenodd"/><path d="M17 2 13.5 11 19 14.5 14 22 16.5 30" fill="none" stroke="#f7eed9" stroke-width="2.8" stroke-linejoin="round"/></svg>`,
  goldgear: `<svg viewBox="0 0 32 32"><path d="${gearPath(16, 16, 14.5, 11.5, 12, 0)}" fill="#f2c443" stroke="#3f2616" stroke-width="2"/><path d="M16 9.5 17.9 13.6 22.3 14 19 17 20 21.4 16 19.1 12 21.4 13 17 9.7 14 14.1 13.6Z" fill="#fff4bf" stroke="#a07814" stroke-width="1.2"/></svg>`,
  key: `<svg viewBox="-1.25 -1.25 2.5 2.5"><g transform="rotate(-20)">${keyG('#f3d98e', '#3f2616', 0.07, '#8e6a24')}</g></svg>`,
  fs: `<svg viewBox="0 0 24 24" width="22" height="22"><g class="i-in" fill="none" stroke="#3f2616" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></g><g class="i-out" fill="none" stroke="#3f2616" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></g></svg>`,
  pause: `<svg viewBox="0 0 22 22"><rect x="4" y="3" width="5" height="16" rx="1.5" fill="#3f2616"/><rect x="13" y="3" width="5" height="16" rx="1.5" fill="#3f2616"/></svg>`,
  lock: `<svg viewBox="0 0 44 44"><path d="M13 20V14a9 9 0 0 1 18 0v6" fill="none" stroke="#f7eed9" stroke-width="4"/><rect x="8" y="19" width="28" height="21" rx="4" fill="#c9a04a" stroke="#3f2616" stroke-width="3"/><circle cx="22" cy="28" r="3" fill="#3f2616"/><rect x="20.5" y="29" width="3" height="6" fill="#3f2616"/></svg>`,
  redo: `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="#3f2616" stroke-width="3" stroke-linecap="round"/><path d="M18.5 2.5v5h-5" fill="none" stroke="#3f2616" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="#3f2616" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  phone: `<svg viewBox="0 0 40 40"><rect x="12" y="4" width="16" height="32" rx="3" fill="#f7eed9" stroke="#3f2616" stroke-width="2.5"/><circle cx="20" cy="31" r="1.6" fill="#3f2616"/></svg>`,
  pc: `<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="11" rx="2" fill="none" stroke="#6b4428" stroke-width="2"/><path d="M6 11h1M10 11h1M14 11h1M18 11h1M7 14h10" stroke="#6b4428" stroke-width="2" stroke-linecap="round"/></svg>`,
  hand: `<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2.5" fill="none" stroke="#6b4428" stroke-width="2"/><path d="M9 18h6" stroke="#6b4428" stroke-width="2" stroke-linecap="round"/></svg>`,
};

function TEMPLATE(title, version) {
  const k = s => `<span class="zc-key">${s}</span>`;
  return `
  <div class="zc-screen zc-title" data-s="title">
    <div class="zc-gears">
      <svg class="g1" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 41, 18, 10)}"/><circle cx="50" cy="50" r="28"/></svg>
      <svg class="g2" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 40, 12, 12)}"/></svg>
      <svg class="g3" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 43, 26, 8)}"/><circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="20"/></svg>
      <svg class="g4" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 39, 10, 14)}"/></svg>
    </div>
    <div class="zc-logo"><div class="key">${ICON.key}</div><h1>${esc(title)}</h1><div class="sub">傾けて　運んで　こわさずに</div></div>
    <div class="zc-btns">
      <div class="zc-cont" hidden><button class="zc-btn" data-act="continue">つづきから</button><div class="zc-cont-info" data-k="resume"></div></div>
      <button class="zc-btn" data-act="play" data-k="playbtn">あそぶ</button>
      <button class="zc-btn sub" data-act="help">遊び方</button>
      <button class="zc-btn sub" data-act="skins">スキン</button>
      <button class="zc-btn sub" data-act="settings">設定</button>
    </div>
    <div class="zc-gyro-row">
      <button class="zc-btn small" data-act="gyro" data-k="gyrobtn">${ICON.phone.replace('<svg', '<svg width="26" height="26"')}傾きセンサーをオンにする</button>
      <div class="zc-gyro-note" data-k="gyrost"></div>
    </div>
    <button class="zc-iconbtn zc-fs" data-act="fs" aria-label="全画面">${ICON.fs}</button>
    ${version ? `<div class="zc-ver">${esc(version)}</div>` : ''}
  </div>

  <div class="zc-screen zc-select" data-s="select">
    <div class="zc-gears"><svg class="g3" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 43, 26, 8)}"/></svg><svg class="g4" viewBox="0 0 100 100"><path d="${gearPath(50, 50, 48, 39, 10, 14)}"/></svg></div>
    <button class="zc-btn small sub zc-back" data-act="toTitle">← タイトル</button>
    <h2 class="zc-head">コースをえらぶ</h2>
    <div class="zc-tabs"></div>
    <div class="zc-cards"></div>
  </div>

  <div class="zc-screen zc-skins zc-center" data-s="skins">
    <div class="zc-panel">
      <h2>スキン</h2>
      <div class="zc-wallet"><span class="ic">${ICON.bolt}</span><span>もっているボルト</span><b data-k="wbolts">0</b></div>
      <div class="zc-skinlist"></div>
      <div class="zc-btns row"><button class="zc-btn" data-act="toTitle">もどる</button></div>
    </div>
    <div class="zc-confirm"><div class="zc-panel"><p data-k="cmsg"></p><div class="zc-btns row"><button class="zc-btn sub" data-act="cno">やめる</button><button class="zc-btn" data-act="cyes">こうかんする</button></div></div></div>
  </div>

  <div class="zc-screen zc-hud" data-s="hud">
    <div class="top">
      <div class="left">
        <div class="zc-plate zc-time"><span class="ic">${ICON.clock}</span><span data-k="time">0:00.00</span></div>
      </div>
      <div class="right">
        <div class="zc-gg" title="黄金の歯車">${ICON.goldgear}</div>
        <div class="zc-plate"><span class="ic">${ICON.bolt}</span><span data-k="bolts">0<small>/0</small></span></div>
        <div class="zc-plate" title="こわれた回数"><span class="ic">${ICON.crack}</span><span data-k="breaks">0</span></div>
        <button class="zc-pausebtn zc-fs" data-act="fs" aria-label="全画面">${ICON.fs}</button>
        <button class="zc-pausebtn" data-act="pause" aria-label="ポーズ">${ICON.pause}</button>
      </div>
    </div>
    <svg class="zc-tilt" viewBox="0 -12 170 74">
      <path d="M15,80 A70,70 0 0 1 155,80" fill="none" stroke="rgba(63,38,22,.7)" stroke-width="14" transform="translate(0 -18)"/>
      <path d="M15,80 A70,70 0 0 1 155,80" fill="none" stroke="#efe0bf" stroke-width="9" stroke-dasharray="2 9.2" transform="translate(0 -18)"/>
      <g transform="translate(0 -18)"><g class="needle"><path d="M85,80 L82,26 L85,18 L88,26Z" fill="#c4452f" stroke="#3f2616" stroke-width="1.5"/></g>
      <circle cx="85" cy="80" r="9" fill="#c9a04a" stroke="#3f2616" stroke-width="2.5"/></g>
    </svg>
    <div class="zc-combo" aria-hidden="true"><b>A+B</b><span>同時に押しながら傾ける</span></div>
    <div class="zc-touch">
      <div class="zc-pad"><div class="ring"><i></i></div>
        <div class="hint l">◀ 左に傾く</div><div class="hint c">長押し・左右にスワイプ</div><div class="hint r">右に傾く ▶</div></div>
      <div class="zc-tbtn a" data-key="a"><div><b>A</b><span>リフト・門</span></div></div>
      <div class="zc-tbtn b" data-key="b"><div><b>B</b><span>バネ</span></div></div>
    </div>
  </div>

  <div class="zc-screen zc-pause zc-dim zc-center" data-s="pause">
    <div class="zc-panel">
      <h2>ひとやすみ</h2>
      <div class="zc-away" data-k="preason" hidden>ポーズ中（画面を離れました）</div>
      <div class="stat" data-k="pstat"></div>
      <div class="zc-btns">
        <button class="zc-btn" data-act="resume">つづける</button>
        <button class="zc-btn sub" data-act="retry">チェックポイントから再開</button>
        <button class="zc-btn sub" data-act="restart">コースの最初から</button>
        <button class="zc-btn sub zc-only-touch" data-act="recenter">傾きの基準リセット</button>
        <div class="zc-btns row" style="gap:10px">
          <button class="zc-btn small sub" data-act="fs" style="flex:1">${ICON.fs}全画面</button>
          <button class="zc-btn small sub" data-act="settings" style="flex:1">設定</button>
          <button class="zc-btn small sub" data-act="help" style="flex:1">遊び方</button>
        </div>
        <button class="zc-btn sub" data-act="quit">コース選択へ</button>
      </div>
    </div>
  </div>

  <div class="zc-screen zc-result zc-dim" data-s="result"><div class="zc-panel"></div></div>

  <div class="zc-screen zc-settings zc-dim zc-center" data-s="settings">
    <div class="zc-panel">
      <h2>設定</h2>
      <div class="zc-set"></div>
      <div class="zc-btns row"><button class="zc-btn" data-act="back">もどる</button></div>
    </div>
  </div>

  <div class="zc-screen zc-help zc-dim zc-center" data-s="help">
    <div class="zc-panel">
      <h2>遊び方</h2>
      <div class="cols">
        <div>
          <h3>${ICON.pc}パソコン</h3>
          <table>
            <tr><td>${k('←')}${k('→')} ${k('A')}${k('D')}</td><td>世界を傾ける（離すと戻る）</td></tr>
            <tr><td>${k('Z')}${k('J')}${k('↑')}</td><td>仕掛けA：リフトを上げる・門を開ける</td></tr>
            <tr><td>${k('X')}${k('K')}${k('Space')}</td><td>仕掛けB：バネで跳ね上げる</td></tr>
            <tr><td>${k('Z')}+${k('X')}</td><td>A+B同時押し：ABリフト・磁石レール</td></tr>
            <tr><td>${k('R')}</td><td>チェックポイントからやり直す</td></tr>
            <tr><td>${k('Esc')}${k('P')}</td><td>ポーズ</td></tr>
          </table>
          <h3 style="margin-top:12px">${ICON.hand}スマホ</h3>
          <table>
            <tr><td>本体を左右に傾ける</td><td>世界が傾く（タイトルでセンサーをオン）</td></tr>
            <tr><td>画面下を長押し・スワイプ</td><td>センサーが無い時の傾き</td></tr>
            <tr><td>左下 A／右下 B</td><td>仕掛けを動かす（傾けながら押せる）</td></tr>
            <tr><td>A と B を同時に</td><td>両方光る仕掛けは2本指で押しながら傾ける</td></tr>
            <tr><td>右上の丸ボタン</td><td>ポーズ・傾きの基準リセット</td></tr>
          </table>
        </div>
        <div>
          <h3>${ICON.crack.replace('<svg', '<svg width="20" height="20"')}こわれるとき</h3>
          <ul>
            <li>強くぶつかる・高い所から落ちる</li>
            <li>台車がひっくり返る</li>
            <li>ハンマー・トゲ歯車・火花にさわる</li>
            <li>コースの下へ落ちる</li>
          </ul>
          <div style="font-size:12.5px;margin-top:4px;opacity:.8">こわれても、ゼンマイ巻き台（チェックポイント）からやり直せます。</div>
          <h3 style="margin-top:12px">${ICON.bolt.replace('<svg', '<svg width="20" height="20"')}集めるもの</h3>
          <div class="zc-items">
            <div>${ICON.bolt}ボルト 10点</div>
            <div>${ICON.goldgear}黄金の歯車 200点</div>
          </div>
          <div style="font-size:12.5px;margin-top:6px;opacity:.8">ノーミスで +300点、速いほどタイムボーナス。<br>タイムで 金・銀・銅のゼンマイがもらえます。</div>
        </div>
      </div>
      <div class="goal" style="font-size:12.5px;font-weight:600;margin:12px 0 0;text-align:left;line-height:1.7">
        <b>スマホで遊ぶとき</b>　ジャイロ（本体を傾ける）で遊ぶには、このゲームをブラウザで直接開いてください。埋め込み画面ではセンサーが使えないことがあり、その場合は画面を指でなぞって傾けます。iPhone の Safari では全画面にできないので、共有ボタン →「ホーム画面に追加」から開くと、上のバーが消えて広く遊べます。</div>
      <div class="goal">ネジまるを乗せたコロ車を、こわさずにゴールの旗まで運ぼう！</div>
      <div class="zc-btns row" style="margin-top:16px"><button class="zc-btn" data-act="back">もどる</button></div>
    </div>
  </div>

  <div class="zc-rotate">${ICON.phone}<span>横持ちがおすすめです</span><button data-act="rotok" aria-label="閉じる">×</button></div>
  <div class="zc-flash"></div>
  <div class="zc-count"></div>
  <div class="zc-toast"></div>`;
}
