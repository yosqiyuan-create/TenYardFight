'use strict';
const $ = id => document.getElementById(id);
const YD = 24, FW = 336, GOAL = 100 * YD, VIEW = 208, W = 256;   // 1ヤード=24ドット
const LEVELS = [
  {name: '高校',         spd: .68, shed: [2.6, 5.0], react: .55, cover: 42, cut: .25, lead: .15, lunge: .30, td: 5000},
  {name: 'カレッジ',     spd: .73, shed: [2.3, 4.6], react: .46, cover: 38, cut: .32, lead: .25, lunge: .40, td: 6000},
  {name: 'プロ',         spd: .77, shed: [2.1, 4.2], react: .40, cover: 34, cut: .40, lead: .35, lunge: .50, td: 7000},
  {name: 'プレーオフ',   spd: .79, shed: [1.9, 3.9], react: .34, cover: 30, cut: .47, lead: .42, lunge: .60, td: 8000},
  {name: 'スーパーボウル', spd: .81, shed: [1.8, 3.6], react: .30, cover: 27, cut: .54, lead: .50, lunge: .70, td: 10000}
];
const RUN = 76, FIRST = [1000, 500, 300, 100];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const inp = {x: 0, y: 0};
const G = {state: 'title', t: 0, level: 0, loop: 0, score: 0, hi: 0, los: 30, target: 40, downs: 4, men: [], msg: '', sub: '', camX: 0, camY: 0};
try { G.hi = +localStorage.getItem('tyf-hi') || 0; } catch (e) {}
const LV = () => LEVELS[G.level];
const defSpeed = () => RUN * Math.min(.99, LV().spd + G.loop * .03);

/* ---------- 進行 ---------- */
function newGame() { Object.assign(G, {level: 0, loop: 0, score: 0}); startDrive(); }
function startDrive() { G.los = 30; G.target = 40; G.downs = 4; setPlay(); }
function addScore(n) {
  G.score = Math.min(999999, G.score + n);
  if (G.score > G.hi) { G.hi = G.score; try { localStorage.setItem('tyf-hi', G.hi); } catch (e) {} }
}
function man(team, role, x, y, pose) {
  return {team, role, x, y, vx: 0, vy: 0, ph: Math.random() * 4, view: team === 'off' ? 'up' : 'down', flip: false,
    pose, hold: 0, block: null, cool: 0, down: 0, dive: 0, wait: 0, ox: x};
}
function setPlay() {
  const L = G.los * YD, C = clamp(FW / 2 + (Math.random() < .5 ? -1 : 1) * rand(0, 30), 120, FW - 120), side = Math.random() < .5 ? -1 : 1;
  const m = G.men = [];
  for (let i = -2; i <= 2; i++) m.push(man('off', 'OL', C + i * 25, L - 7, 'stance'));
  G.center = m[2];
  G.qb = man('off', 'QB', C, L - 44, 'stand'); m.push(G.qb);
  m.push(man('off', 'RB', C - side * 32, L - 62, 'ready'), man('off', 'RB', C - side * 74, L - 62, 'ready'));
  G.wr = man('off', 'WR', C + side * 84, L - 26, 'stand'); G.wr.dir = -side; m.push(G.wr);
  for (let i = -2; i <= 2; i++) m.push(man('def', 'DL', C + i * 25 + rand(-3, 3), L + 9, 'stance'));
  m.push(man('def', 'LB', C - rand(26, 50), L + rand(52, 66), 'ready'), man('def', 'LB', C + rand(26, 50), L + rand(52, 66), 'ready'));
  m.push(man('def', 'S', C - rand(48, 80), L + rand(120, 145), 'ready'), man('def', 'S', C + rand(48, 80), L + rand(120, 145), 'ready'));
  G.ball = {mode: 'ground', x: C, y: L, z: 0};
  G.carrier = null; G.thrown = false; G.tackler = null; G.sub = '';
  G.state = 'set'; G.t = 0; G.nextHut = .75; G.msg = '';
  G.camY = L - 20; G.camX = clamp(C - VIEW / 2, -12, FW + 12 - VIEW);
  Snd.play('whistle', .5);
}
function snap() {
  if (G.state !== 'set' || G.t < .35) return;
  G.state = 'live'; G.t = 0;
  Snd.play('hike', .95); Snd.play('snap', .8);
  G.ball = {mode: 'snap', x: G.center.x, y: G.center.y, z: 3, t: 0};
  const L = LV(), ol = G.men.filter(p => p.role === 'OL'), dl = G.men.filter(p => p.role === 'DL');
  dl.forEach((d, i) => engage(ol[i], d, rand(...L.shed)));
  G.men.forEach(p => { if (p.team === 'def') p.wait = L.react * rand(.7, 1.3); });
  G.wr.route = {cut: rand(70, 120), dir: G.wr.x < FW / 2 ? 1 : -1, kind: Math.random() < .5 ? 'in' : 'go'};
}
function engage(o, d, t) { o.block = d; d.block = {by: o, t}; Snd.play('block', .5); }
function release(d) { if (!d.block) return; const o = d.block.by; o.block = null; o.cool = 1.1; d.block = null; d.cool = 1.3; }

const canPass = () => G.state === 'live' && G.carrier === G.qb && !G.thrown && G.qb.y <= G.los * YD + 2;
const wrOpen = () => G.wr.y > G.los * YD + 26 && nearestDef(G.wr) > 25;
function nearestDef(p) { let m = 999; for (const d of G.men) if (d.team === 'def' && !d.block && d.down <= 0) m = Math.min(m, dist(d, p)); return m; }

function throwBall() {
  if (!canPass()) return;
  G.thrown = true;
  const q = G.qb, w = G.wr; G.carrier = null; q.vx = q.vy = 0;
  q.pose = 'throw'; q.hold = .5; q.view = 'side'; q.flip = w.x < q.x;
  // 走りこむ先へ投げる
  let T = .5, tx = w.x, ty = w.y;
  for (let i = 0; i < 4; i++) {
    tx = clamp(w.x + w.vx * T, 14, FW - 14); ty = Math.min(w.y + w.vy * T, GOAL + 8 * YD);
    T = clamp(Math.hypot(tx - q.x, ty - q.y) / 205, .4, 1.5);
  }
  G.ball = {mode: 'aim', t: 0, x: q.x, y: q.y, z: 20, x1: tx, y1: ty, T};
}
function endPlay(kind) {
  if (G.state !== 'live') return;
  G.state = 'dead'; G.t = 0; G.kind = kind; G.settled = false;
  const c = G.carrier;
  G.spot = kind === 'miss' ? G.los : clamp(c.y / YD, 1, 99.5);
  if (kind === 'td') {
    G.state = 'td'; addScore(LV().td); G.msg = 'タッチダウン!'; G.sub = '+' + LV().td;
    G.men.forEach(p => { if (p.block && p.team === 'def') release(p); });
    G.men.forEach(p => { p.vx = p.vy = 0; if (p.team === 'off') { p.pose = 'cheer'; p.view = 'down'; } else { p.pose = 'ready'; p.view = 'down'; } });
    Snd.play('whistle', .5); Snd.play('touchdown', .9);
    return;
  }
  if (kind === 'tackle') Snd.play('tackle'); else if (kind === 'miss') Snd.play('miss');
}
function settle() {                          // 笛のあと、進んだ距離を決める
  G.settled = true; Snd.play('whistleEnd', .6);
  const gain = Math.round(G.spot - G.los);
  if (G.spot >= G.target - .001) {
    addScore(FIRST[4 - G.downs]); G.msg = 'ファーストダウン'; G.sub = gain + 'ヤード前進'; Snd.play('first', .8);
    G.los = G.spot; G.target = Math.min(100, G.los + 10); G.downs = 4; return;
  }
  G.msg = G.kind === 'miss' ? 'パス失敗' : gain > 0 ? gain + 'ヤード前進' : gain < 0 ? -gain + 'ヤード後退' : '前進なし';
  G.sub = ''; G.los = G.spot; G.downs--;
}
function gameOver() { G.state = 'over'; G.t = 0; G.msg = 'ゲームオーバー'; G.sub = G.score + '点'; Snd.play('over', .8); }

/* ---------- 1/60秒ごとの動き ---------- */
function moveTo(p, tx, ty, sp, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 1.5) { p.vx = p.vy = 0; return d; }
  const s = Math.min(sp, d / dt); p.vx = dx / d * s; p.vy = dy / d * s; return d;
}
function step(dt) {
  G.t += dt;
  const st = G.state;
  if (st === 'title' || st === 'over') return;
  if (st === 'set') {
    const w = G.wr, lo = Math.max(20, G.center.x - 92), hi = Math.min(FW - 20, G.center.x + 92);
    if (w.x < lo) w.dir = 1; if (w.x > hi) w.dir = -1;
    w.vx = w.dir * 34; w.vy = 0; w.pose = 'run'; advance(w, dt);
    if (G.t > G.nextHut) { Snd.play('hut', .8); G.nextHut += 1.15; }
    return;
  }
  if (st === 'td') {
    if (G.t > 3.4 && G.level === LEVELS.length - 1 && G.msg !== '優勝!') { G.msg = '優勝!'; G.sub = 'スーパーボウル制覇'; Snd.play('touchdown', .8); }
    const end = G.level === LEVELS.length - 1 ? 7.2 : 3.6;
    if (G.t > end) {
      if (++G.level >= LEVELS.length) { G.level = 0; G.loop++; }
      G.state = 'next'; G.t = 0; G.msg = LV().name; G.sub = '次の相手';
    }
    return;
  }
  if (st === 'next') { if (G.t > 1.9) startDrive(); return; }
  if (st === 'dead') {
    if (!G.settled && G.t > .55) settle();
    for (const p of G.men) { p.vx *= .9; p.vy *= .9; if (p.pose !== 'lie' && p.pose !== 'fall') { if (Math.hypot(p.vx, p.vy) < 9) { p.vx = p.vy = 0; if (p.down <= 0) p.pose = 'stand'; } } advance(p, dt); }
    if (G.t > .22 && G.carrier && G.kind === 'tackle') { G.carrier.pose = 'lie'; if (G.tackler) G.tackler.pose = 'lie'; }
    if (G.t > 2.05) { if (G.downs <= 0) gameOver(); else setPlay(); }
    return;
  }
  live(dt);
}
function live(dt) {
  const L = LV(), b = G.ball, sp = defSpeed(), LY = G.los * YD, q = G.qb;
  b.t = (b.t || 0) + dt;
  // ボール
  if (b.mode === 'snap') {
    const u = Math.min(1, b.t / .2), c = G.center; b.x = c.x + (q.x - c.x) * u; b.y = c.y + (q.y - c.y) * u; b.z = 6 + 8 * u;
    if (u >= 1) { b.mode = 'held'; G.carrier = q; }
  } else if (b.mode === 'aim' && b.t > .16) {
    Object.assign(b, {mode: 'fly', t: 0, x0: q.x, y0: q.y + 4}); Snd.play('pass', .9);
  } else if (b.mode === 'fly') {
    const u = Math.min(1, b.t / b.T); b.x = b.x0 + (b.x1 - b.x0) * u; b.y = b.y0 + (b.y1 - b.y0) * u;
    b.z = 20 + Math.sin(u * Math.PI) * (18 + b.T * 26);
    if (u >= 1) {
      const w = G.wr, near = nearestDef({x: b.x1, y: b.y1});
      const ok = dist(w, {x: b.x1, y: b.y1}) < 13 && !(near < 15 && Math.random() < L.cut);
      if (ok) {
        b.mode = 'held'; G.carrier = w; w.pose = 'catch'; w.hold = .16; addScore(1000); Snd.play('catch');
        G.men.forEach(p => { if (p.team === 'def') p.wait = Math.max(p.wait, L.react * .6); });
      } else { b.mode = 'loose'; b.vx = rand(-30, 30); b.t = 0; G.carrier = null; endPlay('miss'); return; }
    }
  }
  const c = G.carrier;
  for (const p of G.men) {
    p.cool -= dt; p.wait -= dt; if (p.hold > 0) p.hold -= dt;
    if (p.down > 0) { p.down -= dt; p.vx = p.vy = 0; if (p.down <= 0) p.pose = 'stand'; continue; }
    if (p === c) {
      const n = Math.hypot(inp.x, inp.y) || 1, s = RUN * (p.role === 'WR' ? 1.03 : 1);
      p.vx = inp.x / n * s; p.vy = inp.y / n * s; if (p.hold <= 0) p.pose = 'carry'; continue;
    }
    if (p.team === 'off') offense(p, c, dt, LY); else defense(p, c, dt, sp, L, LY);
  }
  // 重なりすぎない
  const ds = G.men.filter(p => p.team === 'def' && !p.block && p.down <= 0 && p.dive <= 0);
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const d = dist(ds[i], ds[j]); if (d > 0 && d < 13) { const k = (13 - d) * 2.4 / d; const ax = (ds[i].x - ds[j].x) * k, ay = (ds[i].y - ds[j].y) * k; ds[i].vx += ax; ds[i].vy += ay; ds[j].vx -= ax; ds[j].vy -= ay; }
  }
  for (const p of G.men) advance(p, dt, p === c);
  if (!c) return;
  if (b.mode === 'held') { b.x = c.x; b.y = c.y; }
  if (c.y >= GOAL) return endPlay('td');
  for (const d of G.men) {
    if (d.team !== 'def' || d.down > 0) continue;
    if (Math.hypot(d.x - c.x, (d.y - c.y) * .85) < (d.dive > 0 ? 12.5 : d.block ? 8.5 : 9.5)) {
      G.tackler = d; if (d.block) release(d);
      d.pose = 'fall'; d.vx = c.vx * .4; d.vy = c.vy * .4; c.pose = 'fall'; c.vx *= .5; c.vy *= .5; d.view = 'side'; d.flip = d.x > c.x; c.view = 'side'; c.flip = d.flip;
      return endPlay('tackle');
    }
  }
  if (c.x < 7 || c.x > FW - 7) return endPlay('out');
}
function offense(p, c, dt, LY) {
  if (p.hold > 0) { p.vx = p.vy = 0; return; }
  if (p.role === 'WR' && (!c || c === G.qb)) {
    const b = G.ball;
    if (b.mode === 'fly' || b.mode === 'aim') {
      const left = b.mode === 'fly' ? b.T - b.t : b.T + .16 - b.t;
      const d = moveTo(p, b.x1, b.y1, 104, dt);
      p.pose = left < .3 && d < 20 ? 'catch' : 'run'; return;
    }
    const r = p.route, depth = p.y - LY;
    if (depth > 165 || p.y > GOAL + 5 * YD) { if (p.x < 40) r.dir = 1; if (p.x > FW - 40) r.dir = -1; p.vx = r.dir * 52; p.vy = 0; }
    else if (depth > r.cut && r.kind === 'in') { p.vx = r.dir * 52; p.vy = 46; if (p.x > FW - 36) r.dir = -1; if (p.x < 36) r.dir = 1; }
    else { p.vx = 0; p.vy = 74; }
    p.pose = wrOpen() && canPass() ? 'wave' : 'run'; return;
  }
  if (p.role === 'QB') { p.vx = p.vy = 0; p.pose = 'stand'; return; }
  if (p.block) {                             // 相手と味方の間に体を入れて押さえる
    const d = p.block, t = c || G.ball, n = Math.max(1, dist(t, d));
    moveTo(p, d.x + (t.x - d.x) / n * 11, d.y + (t.y - d.y) / n * 11, 95, dt); p.pose = 'block'; return;
  }
  const t = c || G.ball; let best = null, bd = p.role === 'OL' ? 42 : 95;
  if (p.cool <= 0) for (const d of G.men) if (d.team === 'def' && !d.block && d.cool <= 0 && d.down <= 0) {
    const k = dist(p, d); if (k < bd && dist(d, t) < 130) { bd = k; best = d; }
  }
  p.pose = 'run';
  if (best) { if (bd < 13) engage(p, best, rand(...LV().shed) * .45); else moveTo(p, best.x, best.y, 72, dt); }
  else if (c && (c.y > LY - 8 || p.role === 'RB')) moveTo(p, c.x + (p.ox - c.x) * .3, c.y + 26, 66, dt);
  else { p.vx = p.vy = 0; p.pose = 'ready'; }
}
function defense(p, c, dt, sp, L, LY) {
  const b = G.ball, t = c || G.qb;
  if (p.block) {
    p.block.t -= dt; if (p.block.t <= 0) { release(p); return; }
    moveTo(p, p.x + (t.x - p.x) * .25, t.y, 5 + 11 * L.spd, dt); p.pose = 'grab'; return;
  }
  if (p.dive > 0) { p.dive -= dt; if (p.dive <= 0) { p.down = .85; p.pose = 'lie'; } return; }
  if (p.wait > 0) { p.vx = p.vy = 0; p.pose = 'ready'; return; }
  p.pose = 'run';
  if (p.role === 'S' && G.wr !== c && (b.mode === 'aim' || b.mode === 'fly')) { moveTo(p, b.x1, b.y1, sp * 1.02, dt); return; }
  if (p.role === 'S' && (!c || (c === G.qb && c.y < LY + 6))) {   // パスを警戒
    const ss = G.men.filter(q => q.role === 'S').sort((a, z) => dist(a, G.wr) - dist(z, G.wr));
    if (ss[0] === p) moveTo(p, G.wr.x - Math.sign(G.wr.x - p.x) * L.cover * .5, G.wr.y + L.cover, sp, dt);
    else moveTo(p, FW / 2 + (p.ox - FW / 2) * .5, LY + 110, sp * .6, dt);
    if (!p.vx && !p.vy) p.pose = 'ready';
    return;
  }
  const d = dist(p, t), T = Math.min(.9, d / sp) * L.lead;
  moveTo(p, t.x + (t.vx || 0) * T, t.y + (t.vy || 0) * T, sp, dt);
  if (c && d < 25 && d > 13 && p.cool <= 0 && Math.random() < L.lunge * dt * 5) {
    const n = Math.max(1, Math.hypot(p.vx, p.vy)); p.vx = p.vx / n * RUN * 1.5; p.vy = p.vy / n * RUN * 1.5; p.dive = .26; p.pose = 'dive'; p.cool = 1.5;
  }
}
function advance(p, dt, isCarrier) {
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (!isCarrier) p.x = clamp(p.x, 4, FW - 4);
  const v = Math.hypot(p.vx, p.vy);
  if (v > 4) {
    const old = Math.floor(p.ph); p.ph += v * dt / 8.5;       // 進んだ距離で足を運ぶ
    if (isCarrier && Math.floor(p.ph) !== old && Math.floor(p.ph) % 2 === 0) Snd.play(Math.floor(p.ph) % 4 ? 'step1' : 'step0', .75);
    if (p.block) p.view = p.team === 'off' ? 'up' : 'down';
    else if (p.pose !== 'fall' && p.pose !== 'throw') { if (Math.abs(p.vy) >= Math.abs(p.vx) * .9) p.view = p.vy > 0 ? 'up' : 'down'; else { p.view = 'side'; p.flip = p.vx < 0; } }
  } else if (p.pose === 'ready' || p.pose === 'stand' || p.pose === 'carry') p.view = p.team === 'off' ? 'up' : 'down';
}

/* ---------- 描画 ---------- */
const cv = $('cv'), out = cv.getContext('2d'), lo = document.createElement('canvas'), g = lo.getContext('2d');
let H = 300, K = 4;
function resize() {
  const r = $('stage').getBoundingClientRect(); if (!r.width || !r.height) return;
  H = Math.round(W * r.height / r.width); K = clamp(Math.ceil(r.width * (window.devicePixelRatio || 1) / W), 2, 6);
  lo.width = W; lo.height = H; cv.width = W * K; cv.height = H * K; out.imageSmoothingEnabled = false;
}
const sx = x => Math.round(x - G.camX), sy = y => Math.round(H * .70 - (y - G.camY));
const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif';

const logo = (() => {                        // 50ヤードのヘルメット
  const c = document.createElement('canvas'); c.width = 96; c.height = 96; const x = c.getContext('2d');
  const inside = (i, j, rx, ry) => ((i - 52) / rx) ** 2 + ((j - 44) / ry) ** 2 < 1;
  for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) {
    if (!inside(i, j, 40, 42)) continue;
    const face = i < 34 && j > 44, neck = j > 74; if (face || neck) continue;
    let k = null;
    if (!inside(i, j, 38, 40)) k = '#000058'; else if (!inside(i, j, 31, 33)) k = '#f8a0f8'; else if (!inside(i, j, 23, 25)) k = '#000058';
    if (Math.hypot(i - 54, j - 52) < 6) k = '#f8a0f8';
    if (k) { x.fillStyle = k; x.fillRect(i, j, 1, 1); }
  }
  for (const [y0, y1] of [[54, 60], [66, 74]]) for (let i = 4; i < 42; i++) { const y = Math.round(y1 + (y0 - y1) * (i / 42)); x.fillStyle = '#f8a0f8'; x.fillRect(i, y - 1, 2, 5); x.fillStyle = '#000058'; x.fillRect(i, y, 2, 3); }
  x.fillStyle = '#f8a0f8'; x.fillRect(4, 58, 4, 18);
  return c;
})();

function drawField() {
  g.fillStyle = '#009400'; g.fillRect(0, 0, VIEW, H);
  const top = G.camY + H * .7, bot = G.camY - H * .3;
  const zone = (a, z) => { const y0 = sy(z), y1 = sy(a); g.fillStyle = '#c80000'; g.fillRect(sx(0), y0, FW, y1 - y0); g.fillStyle = '#e83030'; for (let i = 0; i < FW; i += 24) g.fillRect(sx(i), y0, 12, y1 - y0); };
  if (top > GOAL) zone(GOAL, GOAL + 10 * YD);
  if (bot < 0) zone(-10 * YD, 0);
  g.drawImage(logo, sx(FW / 2 - 48), sy(50 * YD) - 48);
  g.fillStyle = '#fff';
  for (let y = Math.max(0, Math.floor(bot / YD)); y <= Math.min(100, Math.ceil(top / YD)); y++) {
    const Y = sy(y * YD);
    if (y % 5) { for (const hx of [40, 168, 280]) g.fillRect(sx(hx), Y, 16, 1); }
    else if (y === 0 || y === 100) g.fillRect(sx(0), Y - 1, FW, 3);
    else {
      g.fillRect(sx(0), Y, FW, 1);
      for (const nx of [24, 136, 248]) { const n = String(y > 50 ? 100 - y : y), w = n.length * 8; g.fillStyle = '#009400'; g.fillRect(sx(nx) - 1, Y - 3, w + 1, 7); digits(g, n, sx(nx), Y - 3, '#fff'); g.fillStyle = '#fff'; }
    }
  }
  if (G.state !== 'title' && G.target < 100) { g.fillStyle = '#f8f000'; for (let i = 0; i < FW; i += 8) g.fillRect(sx(i), sy(G.target * YD), 4, 1); }
  // サイドライン
  g.fillStyle = '#006400'; g.fillRect(0, 0, Math.max(0, sx(0) - 2), H); const r = sx(FW) + 2; if (r < VIEW) g.fillRect(r, 0, VIEW - r, H);
  g.fillStyle = '#fff'; g.fillRect(sx(0) - 2, 0, 3, H); g.fillRect(sx(FW) - 1, 0, 3, H);
}
function drawBall(x, y, big) {
  g.fillStyle = '#e00000'; g.fillRect(x - 2, y - 1, 5, 3); g.fillRect(x - 3, y, 7, 1); g.fillStyle = '#f8d800'; g.fillRect(x - 1, y - 1, 1, 3); g.fillRect(x + 1, y - 1, 1, 3);
  if (big) { g.fillStyle = '#e00000'; g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = '#f8d800'; g.fillRect(x - 1, y - 2, 1, 5); g.fillRect(x + 1, y - 2, 1, 5); }
}
function drawMan(p) {
  let pose = p.pose, f = 0, view = p.view, flip = view === 'side' && p.flip;
  const moving = Math.hypot(p.vx, p.vy) > 4;
  if (pose === 'run' || pose === 'carry' || pose === 'block') f = moving ? Math.floor(p.ph) & 3 : 1;
  if ((pose === 'run' || pose === 'carry') && !moving) pose = 'stand';
  if (pose === 'wave') { f = Math.floor(G.t * 7) & 1; if (view === 'side') view = 'up'; flip = false; }
  if (pose === 'cheer') { f = 0; }
  if (pose === 'throw') pose = p.hold > .34 ? 'throw0' : p.hold > .18 ? 'throw1' : 'throw2';
  if (pose === 'fall') { view = 'side'; pose = 'grab'; }
  if (pose === 'grab' && view !== 'side') pose = 'block';
  if (pose === 'block' && view === 'side') pose = 'grab';
  if (pose === 'lie') { view = 'up'; flip = p.flip; }
  if (pose === 'dive' && view === 'side') { pose = 'fly'; view = 'up'; }
  if (view === 'side' && (pose === 'ready' || pose === 'stance')) view = p.team === 'off' ? 'up' : 'down';
  const pal = p.team === 'def' ? 'def' : p === G.carrier || p.role === 'QB' ? 'run' : 'off';
  const jump = p.pose === 'cheer' ? Math.round(Math.abs(Math.sin(G.t * 7 + p.ox)) * 5) : 0;
  const X = sx(p.x), Y = sy(p.y);
  if (X < -20 || X > VIEW + 20 || Y < -8 || Y > H + 40) return;
  g.drawImage(figure(pal, view, pose, f, flip), X - GX, Y - GY - jump);
  if (p === G.carrier && G.ball.mode === 'held') {
    if (view === 'side') drawBall(X + (flip ? -5 : 5), Y - 15 - jump); else drawBall(X + (view === 'up' ? 6 : 5), Y - 14 - jump);
    if (p.pose === 'cheer') drawBall(X + 6, Y - 34 - jump);
  }
}
function drawPanel() {
  g.fillStyle = '#000'; g.fillRect(VIEW, 0, W - VIEW, H);
  g.fillStyle = '#fff'; g.fillRect(VIEW + 2, 3, 44, 1); g.fillRect(VIEW + 2, 23, 44, 1); g.fillRect(VIEW + 1, 4, 1, 19); g.fillRect(VIEW + 46, 4, 1, 19);
  digits(g, G.downs, VIEW + 23, 31, '#f8f000', 2);
  const togo = String(clamp(Math.ceil(G.target - liveSpot() - .001), 0, 99));
  digits(g, togo, VIEW + 49 - togo.length * 16, 53, '#f8f000', 2);
  const y0 = 82, h = clamp(H - 82 - 56, 60, 220), Y = yd => Math.round(y0 + 9 + (100 - yd) / 100 * (h - 10));
  g.fillStyle = '#fff'; g.fillRect(VIEW + 6, y0 - 1, 24, h + 2); g.fillStyle = '#000'; g.fillRect(VIEW + 7, y0, 22, h);
  g.fillStyle = '#f80000'; g.fillRect(VIEW + 7, y0, 22, 9);
  g.fillStyle = '#fff'; for (let y = 0; y <= 100; y += 10) g.fillRect(VIEW + 6, Y(y), 24, 1);
  for (const y of [10, 30, 50, 70, 90]) digits(g, y > 50 ? 100 - y : y, VIEW + 32, Y(y) - 3, '#fff');
  g.fillStyle = '#f80000'; g.fillRect(VIEW + 6, Y(G.target), 24, 1);
  g.fillStyle = '#f8d800'; g.fillRect(VIEW + 16, Y(clamp(liveSpot(), 0, 100)) - 1, 5, 2);
  digits(g, String(G.score).padStart(6, '0'), VIEW, H - 32, '#00f0f0');
  digits(g, String(G.hi).padStart(6, '0'), VIEW, H - 10, '#f80000');
}
const liveSpot = () => (G.state === 'live' || (G.state === 'dead' && !G.settled)) && G.carrier ? G.carrier.y / YD : G.los;
function text(s, x, y, size, col, align = 'left', edge = 0, max) {
  out.font = `800 ${size * K}px ${FONT}`; out.textAlign = align; out.textBaseline = 'middle';
  if (edge) { out.lineJoin = 'round'; out.lineWidth = edge * K; out.strokeStyle = '#000'; out.strokeText(s, x * K, y * K, max && max * K); }
  out.fillStyle = col; out.fillText(s, x * K, y * K, max && max * K);
}
function render() {
  if (G.state === 'live' || G.state === 'dead' || G.state === 'td') {
    const b = G.ball, f = G.carrier && b.mode !== 'fly' ? G.carrier : b;
    const ty = b.mode === 'fly' ? b.y : Math.max(f.y, G.los * YD - 24), tx = clamp(f.x - VIEW / 2, -12, FW + 12 - VIEW);
    G.camY += (ty - G.camY) * .14; G.camX += (tx - G.camX) * .12;
  }
  drawField();
  const m = G.men.slice().sort((a, b) => (b.y + (b === G.carrier ? -3 : 0)) - (a.y + (a === G.carrier ? -3 : 0)));
  for (const p of m) drawMan(p);
  const b = G.ball;
  if (b && G.state !== 'title') {
    if (b.mode === 'fly' || b.mode === 'snap') {
      const X = sx(b.x), Y = sy(b.y); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(X - 2, Y, 5, 2); drawBall(X, Y - Math.round(b.z), b.mode === 'fly' && b.z > 34);
    } else if (b.mode === 'ground') drawBall(sx(b.x), sy(b.y) - 2);
    else if (b.mode === 'loose') { const t = Math.min(G.t, .7); drawBall(sx(b.x + b.vx * t), sy(b.y) - Math.round(Math.abs(Math.cos(t * 9)) * 12 * (1 - t))); }
    if (b.mode === 'fly') { const X = sx(b.x1), Y = sy(b.y1); g.fillStyle = '#f8f000'; g.fillRect(X - 6, Y, 4, 1); g.fillRect(X + 3, Y, 4, 1); g.fillRect(X, Y - 4, 1, 3); g.fillRect(X, Y + 2, 1, 3); }
  }
  drawPanel();
  out.drawImage(lo, 0, 0, W * K, H * K);
  const n = LV().name, two = n === 'スーパーボウル';
  if (two) { text('スーパー', VIEW + 24, 9.5, 8, '#f82020', 'center'); text('ボウル', VIEW + 24, 18, 8, '#f82020', 'center'); }
  else text(n, VIEW + 24, 14, n.length > 4 ? 8 : 10, '#f82020', 'center', 0, 41);
  text('残り', VIEW + 1, 38, 7.5, '#fff'); text('回', VIEW + 42, 40, 7, '#fff', 'center');
  text('あと', VIEW + 1, 60, 7.5, '#fff'); text('ヤード', VIEW + 34, 74, 7, '#fff', 'center');
  text('得点', VIEW + 1, H - 39, 8, '#00f0f0'); text('最高', VIEW + 1, H - 17, 8, '#f82020');
  if (G.state === 'title') { text('10ヤード', VIEW / 2, H * .24, 36, '#f8f000', 'center', 6, 196); text('ファイト', VIEW / 2, H * .39, 36, '#fff', 'center', 6, 196); }
  else if (G.msg) {
    const y = H * (G.state === 'over' ? .3 : .22), small = G.state === 'next';
    if (small) text(G.sub, VIEW / 2, y - 24, 13, '#fff', 'center', 4, 200);
    text(G.msg, VIEW / 2, y, 25, G.state === 'td' || small ? '#f8f000' : '#fff', 'center', 6, 200);
    if (!small && G.sub) text(G.sub, VIEW / 2, y + 24, 14, '#f8f000', 'center', 4, 200);
  }
}

/* ---------- 操作 ---------- */
const passBtn = $('pass'), startBtn = $('start'), pad = $('pad');
let ui = '';
function syncUI() {
  const idle = G.state === 'title' || G.state === 'over';
  const s = idle ? 'idle' + G.state : G.state === 'set' ? 'set' : canPass() ? 'pass' : 'off';
  if (s === ui) return; ui = s;
  startBtn.hidden = !idle; startBtn.textContent = G.state === 'over' ? 'もう一度' : 'スタート';
  passBtn.textContent = s === 'set' ? '開始' : 'パス'; passBtn.classList.toggle('off', s === 'off' || idle);
}
function begin() { if (G.state === 'title' || (G.state === 'over' && G.t > .5)) newGame(); }
function action() { Snd.unlock(); if (G.state === 'set') snap(); else if (G.state === 'live') throwBall(); }
function setDir(x, y) {
  inp.x = x; inp.y = y; const k = pad.children;
  k[0].classList.toggle('on', y > 0); k[1].classList.toggle('on', x < 0); k[3].classList.toggle('on', x > 0); k[4].classList.toggle('on', y < 0);
}
let padId = null;
function padMove(e) {
  const r = pad.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
  if (Math.hypot(dx, dy) < r.width * .09) return setDir(0, 0);
  const a = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)); setDir(Math.round(Math.cos(a * Math.PI / 4)), Math.round(Math.sin(a * Math.PI / 4)));
}
pad.addEventListener('pointerdown', e => { e.preventDefault(); Snd.unlock(); padId = e.pointerId; try { pad.setPointerCapture(padId); } catch (_) {} padMove(e); if (G.state === 'set') snap(); });
pad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, e => { if (e.pointerId === padId) { padId = null; setDir(0, 0); } });
passBtn.addEventListener('pointerdown', e => { e.preventDefault(); passBtn.classList.add('on'); action(); });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) passBtn.addEventListener(t, () => passBtn.classList.remove('on'));
startBtn.addEventListener('click', () => { Snd.unlock(); begin(); });
for (const t of ['touchend', 'click']) document.addEventListener(t, () => Snd.unlock(), {passive: true});
for (const el of [pad, passBtn, cv]) el.addEventListener('touchstart', e => e.preventDefault(), {passive: false});
for (const t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => e.preventDefault(), {passive: false});

const keys = new Set();
const keyDir = () => setDir((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0));
addEventListener('keydown', e => {
  if (e.repeat) return; if (e.key.startsWith('Arrow')) { e.preventDefault(); Snd.unlock(); keys.add(e.key); keyDir(); if (G.state === 'set') snap(); }
  if (e.key === ' ' && e.target === document.body) { e.preventDefault(); if (G.state === 'title' || G.state === 'over') { Snd.unlock(); begin(); } else action(); }
});
addEventListener('keyup', e => { if (keys.delete(e.key)) keyDir(); });

$('update').addEventListener('click', async () => {
  const b = $('update'); if (b.disabled) return; b.disabled = true; b.textContent = '更新中';
  try {
    const r = await fetch('./index.html?check=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) throw 0;
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update().catch(() => {});
    location.replace('./?v=' + Date.now());
  } catch (e) { b.textContent = '通信なし'; setTimeout(() => { b.textContent = '更新'; b.disabled = false; }, 1800); }
});

/* ---------- 開始 ---------- */
let last = 0, acc = 0, paused = false;
function frame(now) {
  requestAnimationFrame(frame);
  const d = Math.min(.1, (now - last) / 1000 || 0); last = now; if (paused) return;
  acc += d; while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
  syncUI(); render();
}
document.addEventListener('visibilitychange', () => { paused = document.hidden; keys.clear(); padId = null; setDir(0, 0); Snd.quiet(paused); });
addEventListener('resize', resize); new ResizeObserver(resize).observe($('stage'));
G.camY = 52 * YD; G.camX = FW / 2 - VIEW / 2;
resize(); requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).catch(() => {});
