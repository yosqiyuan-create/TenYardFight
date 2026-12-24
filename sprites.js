'use strict';
// 選手の絵。関節の位置から1ドットずつ描く。絵のファイルは使わない。
const PAL = {
  off: {H:'#e00000',S:'#f8d800',K:'#d09868',J:'#4800d8',L:'#e8e8f0',P:'#e8e8e8',O:'#d80000',B:'#000',F:'#d09868'},
  run: {H:'#d800b0',S:'#f8d800',K:'#d09868',J:'#e0d800',L:'#e00000',P:'#d800b0',O:'#4800d8',B:'#000',F:'#d09868'},
  def: {H:'#000',S:'#f0f0f0',K:'#d09868',J:'#505858',L:'#3890e0',P:'#3890e0',O:'#505858',B:'#000',F:'#d09868'}
};
const SW = 36, SH = 36, GX = 18, GY = 33;   // 絵の大きさと足もとの位置
const cache = new Map();

function figure(pal, view, pose, f, flip) {
  const key = pal + view + pose + f + (flip ? 'F' : '');
  let c = cache.get(key);
  if (c) return c;
  const px = new Array(SW * SH).fill(null), P = PAL[pal];
  const dot = (x, y, k) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < SW && y < SH) px[y * SW + x] = P[k]; };
  const box = (x, y, w, h, k) => { x = Math.round(x); y = Math.round(y); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, k); };
  const seg = (x0, y0, x1, y1, k, w = 2, h = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) box(x0 + (x1 - x0) * i / n - w / 2, y0 + (y1 - y0) * i / n, w, h, k);
  };
  const X = GX, turned = pose === 'lie' || pose === 'fly';
  if (pose === 'fly') pose = 'dive';         // 横への飛びつき
  const s = [1, 0, -1, 0][f & 3];            // 足の振り
  const running = pose === 'run' || pose === 'carry';
  let post = null;

  const legsFront = (y, kind) => {           // 正面・背中向きの足
    for (const d of [-1, 1]) {
      const lift = kind === 'run' ? Math.max(0, d * s) * 6 : 0;
      const wide = kind === 'wide' ? 4.5 : kind === 'together' ? 1.6 : 2.6;
      const hx = X + d * 2, kx = X + d * wide, fx = X + d * (kind === 'wide' ? 5.5 : wide);
      const ky = 25 - lift * .55, fy = 31 - lift;
      seg(hx, y, kx, ky, 'P', 4);
      seg(kx, ky + 1, fx, fy - 1, 'O', 3);
      box(fx - (d < 0 ? 2 : 1.4), fy, 4, 2, 'B');
      if (kind === 'run' && lift && view === 'up') box(fx - 1.5, fy - 1, 3, 3, 'B');
    }
  };
  const head = (x, y) => {
    if (view === 'up') {
      box(x - 2, y, 5, 1, 'H'); box(x - 3, y + 1, 7, 4, 'H'); box(x - 2, y + 5, 5, 1, 'H'); box(x, y, 1, 5, 'S');
    } else if (view === 'down') {
      box(x - 2, y, 5, 1, 'H'); box(x - 3, y + 1, 7, 5, 'H'); box(x, y, 1, 3, 'S');
      box(x - 1, y + 4, 3, 3, 'K'); dot(x - 1, y + 4, 'B'); dot(x + 1, y + 4, 'B');
    } else {
      box(x - 2, y, 5, 1, 'H'); box(x - 3, y + 1, 7, 4, 'H'); box(x - 2, y + 5, 4, 1, 'H'); box(x - 1, y, 3, 1, 'S');
      box(x + 2, y + 3, 2, 3, 'K'); dot(x + 4, y + 4, 'B'); dot(x + 4, y + 5, 'B'); dot(x + 3, y + 5, 'B');
    }
  };
  const torso = (y, sh = 6) => {
    box(X - sh + 1, y, sh * 2, 1, 'J'); box(X - sh, y + 1, sh * 2 + 1, 3, 'J');
    box(X - sh + 1, y + 4, sh * 2 - 1, 2, 'J'); box(X - sh + 2, y + 6, sh * 2 - 3, 2, 'J');
  };
  const arm = (sx, sy, ex, ey, hx, hy) => { seg(sx, sy, ex, ey, 'L', 3, 2); seg(ex, ey + 1, hx, hy, 'K', 2, 2); };

  if (view !== 'side') {
    const up = view === 'up';
    if (pose === 'stance') {                 // 前かがみの構え
      legsFront(23, 'wide');
      box(X - 4, 19, 9, 5, 'P');
      if (up) { torso(15); arm(X - 6, 17, X - 7, 20, X - 5, 24); arm(X + 6, 17, X + 7, 20, X + 5, 24); head(X, 12); }
      else { torso(17); arm(X - 6, 19, X - 7, 22, X - 5, 28); arm(X + 6, 19, X + 7, 22, X + 5, 28); head(X, 13); }
    } else if (pose === 'ready') {           // ひざに手を置く構え
      legsFront(22, 'wide'); box(X - 4, 20, 9, 4, 'P'); torso(14);
      arm(X - 6, 16, X - 8, 19, X - 5, 23); arm(X + 6, 16, X + 8, 19, X + 5, 23); head(X, 9);
    } else if (pose === 'dive') {            // 飛びつき
      const t = up ? 1 : -1;
      arm(X - 5, 13, X - 6, 9, X - 4, 4); arm(X + 5, 13, X + 6, 9, X + 4, 4);
      legsFront(22, 'together'); box(X - 4, 19, 9, 4, 'P'); torso(12);
      if (up) head(X, 8); else { box(X - 2, 7, 5, 1, 'H'); box(X - 3, 8, 7, 5, 'H'); box(X, 7, 1, 5, 'S'); post = 'flipY'; }
    } else {
      const bob = running && (f & 1) ? -1 : 0;
      legsFront(21, running || pose === 'block' ? 'run' : pose === 'cheer' ? 'wide' : 'stand');
      box(X - 4, 19 + bob, 9, 4, 'P');
      const y = 12 + bob;
      const A = (d, k) => {
        const S0 = X + d * 6, sy = y + 2;
        if (k === 'swing') { const q = running ? -d * s : 0; arm(S0, sy, X + d * 8, sy + 3 - Math.max(0, q), X + d * (7 - Math.max(0, q) * 3), sy + 7 - q * 4); }
        if (k === 'fwd') arm(S0, sy, X + d * 8, sy - 1, X + d * 6, sy - 6 + (up ? 0 : 8));
        if (k === 'high') arm(S0, sy, X + d * 8, sy - 4, X + d * 6, sy - 11);
        if (k === 'wave') arm(S0, sy, X + d * 8, sy - 4, X + d * (f & 1 ? 10 : 6), sy - 11);
        if (k === 'tuck') { arm(S0, sy, X + d * 7, sy + 4, X + d * 4, sy + 5); }
      };
      if (up) torso(y);
      if (pose === 'block') { A(-1, 'fwd'); A(1, 'fwd'); }
      else if (pose === 'catch' || pose === 'cheer') { A(-1, 'high'); A(1, 'high'); }
      else if (pose === 'wave') { A(-1, 'swing'); A(1, 'wave'); }
      else if (pose === 'carry') { A(-1, 'swing'); A(1, 'tuck'); }
      else { A(-1, 'swing'); A(1, 'swing'); }
      if (!up) torso(y, 5);
      head(X, y - (up ? 4 : 6));
    }
  } else {
    // 右向きの横姿
    const lean = running ? 2 : pose === 'dive' || pose === 'grab' ? 3 : 0;
    const bob = running && (f & 1) ? -1 : 0;
    const leg = (q, far) => {                // q=1 前足 / -1 後ろ足 / 0 通過
      let kx, ky, fx, fy;
      if (!running) { const o = far ? -3 : 2; kx = X + o; ky = 25; fx = X + o * 1.3; fy = 31; }
      else if (q > 0) { kx = X + 5; ky = 24; fx = X + 7; fy = 30; }
      else if (q < 0) { kx = X - 2; ky = 26; fx = X - 8; fy = 27; }
      else if ((f === 1) === far) { kx = X + 4; ky = 24; fx = X - 1; fy = 27; }
      else { kx = X + 1; ky = 26; fx = X; fy = 31; }
      seg(X, 21 + bob, kx, ky, 'P', 4); seg(kx, ky + 1, fx, fy - 1, 'O', 3); box(fx - 1, fy, 5, 2, 'B');
    };
    const y = 12 + bob, S0 = X + lean - 1, sy = y + 2;
    const swing = q => arm(S0, sy, S0 + (q > 0 ? 1 : q < 0 ? -5 : -2), sy + 4, S0 + (q > 0 ? 6 : q < 0 ? -3 : 2), sy + (q > 0 ? 3 : 7));
    leg(-s, true);
    if (running) swing(s);
    else if (pose === 'catch' || pose === 'grab') arm(S0 + 2, sy, S0 + 6, sy - 1, S0 + 9, sy - 2);
    else if (pose === 'throw0') arm(S0 + 1, sy, S0 + 4, sy - 1, S0 + 7, sy - 2);
    leg(s, false);
    box(X - 3, 19 + bob, 7, 4, 'P');
    for (let j = 0; j < 8; j++) box(X - 4 + Math.round(lean * (1 - j / 8)), y + j, j < 1 ? 7 : 8 - (j > 5 ? 1 : 0), 1, 'J');
    head(X + lean, y - 6);
    if (pose === 'carry') arm(S0, sy, S0 - 1, sy + 4, S0 + 5, sy + 4);
    else if (running) swing(-s);
    else if (pose === 'throw0') arm(S0 - 1, sy, S0 - 6, sy - 2, S0 - 6, sy - 9);
    else if (pose === 'throw1') arm(S0, sy, S0 + 5, sy - 4, S0 + 9, sy - 7);
    else if (pose === 'throw2') arm(S0, sy, S0 + 5, sy + 1, S0 + 7, sy + 6);
    else if (pose === 'catch' || pose === 'grab') arm(S0, sy, S0 + 5, sy + 1, S0 + 9, sy);
    else arm(S0, sy, S0 - 2, sy + 4, S0 + 1, sy + 7);
  }

  let out = px;
  if (post === 'flipY') { out = px.map((_, i) => px[(SH - 1 - (i / SW | 0)) * SW + i % SW]); }
  if (turned) {                      // 倒れた姿は横に寝かせる
    out = new Array(SW * SH).fill(null);
    for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
      const c0 = px[j * SW + i]; if (!c0) continue;
      const nx = 37 - j, ny = i + 10;
      if (nx >= 0 && nx < SW && ny >= 0 && ny < SH) out[ny * SW + nx] = c0;
    }
  }
  c = document.createElement('canvas'); c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  for (let i = 0; i < out.length; i++) if (out[i]) { g.fillStyle = out[i]; g.fillRect(flip ? SW - 1 - i % SW : i % SW, i / SW | 0, 1, 1); }
  cache.set(key, c);
  return c;
}

// 得点とヤード表示の数字
const DIG = ['0111110,1100111,1101111,1111011,1110011,1100011,0111110','0011000,0111000,0011000,0011000,0011000,0011000,0111110',
  '0111110,1100011,0000011,0011110,0110000,1100000,1111111','0111110,1100011,0000011,0011110,0000011,1100011,0111110',
  '0001110,0011110,0110110,1100110,1111111,0000110,0000110','1111111,1100000,1111110,0000011,0000011,1100011,0111110',
  '0111110,1100000,1100000,1111110,1100011,1100011,0111110','1111111,1100011,0000110,0001100,0011000,0011000,0011000',
  '0111110,1100011,1100011,0111110,1100011,1100011,0111110','0111110,1100011,1100011,0111111,0000011,0000011,0111110'].map(d => d.split(','));
function digits(g, str, x, y, col, k = 1) {
  g.fillStyle = col;
  for (const ch of String(str)) {
    const d = DIG[+ch];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (d[j][i] === '1') g.fillRect(x + i * k, y + j * k, k, k);
    x += 8 * k;
  }
}
