'use strict';
// 音はすべて計算で作る。音のファイルは使わない。
const SR = 22050;
const Snd = (() => {
  let ctx = null, master = null, buf = null, noTone = false;
  const sq = p => (p % 1) < .5 ? 1 : -1;
  const make = (sec, fn) => { const a = new Float32Array(Math.ceil(sec * SR)); for (let i = 0; i < a.length; i++) a[i] = fn(i / SR, i); return a; };
  const env = (t, a, d) => t < a ? t / a : Math.exp(-(t - a) / d);
  const lp = (arr, hz) => { const k = 1 - Math.exp(-2 * Math.PI * hz / SR); let y = 0; for (let i = 0; i < arr.length; i++) arr[i] = y += k * (arr[i] - y); return arr; };
  const rnd = () => Math.random() * 2 - 1;

  // 古いゲーム機の音声合成のような荒さを付ける
  const crush = a => { let h = 0; for (let i = 0; i < a.length; i++) { if (i % 3 === 0) h = Math.round(a[i] * 24) / 24; a[i] = h; } return lp(a, 3600); };
  const norm = (a, v) => { let m = 1e-6; for (const x of a) m = Math.max(m, Math.abs(x)); for (let i = 0; i < a.length; i++) a[i] *= v / m; return a; };

  // 声：のどの振動を3つの共鳴に通す。parts=[長さ, 種類, 共鳴の始め, 共鳴の終わり, 強さ]
  function voice(parts, f0, f1) {
    const total = parts.reduce((s, p) => s + p[0], 0), out = new Float32Array(Math.ceil(total * SR));
    const z = [[0, 0], [0, 0], [0, 0]]; let n = 0, ph = 0;
    for (const [len, kind, A, B, amp] of parts) {
      const N = Math.floor(len * SR);
      for (let i = 0; i < N && n < out.length; i++, n++) {
        const u = i / N, T = n / out.length, f = f0 + (f1 - f0) * T;
        ph = (ph + f * (1 + .012 * Math.sin(n / SR * 40)) / SR) % 1;
        let src = 0;
        if (kind === 'v') src = (ph < .6 ? Math.sin(Math.PI * ph / .6) * (1 - ph) : -.45) + rnd() * .10;
        if (kind === 'h') src = rnd() * .55;
        if (kind === 'b') src = rnd() * Math.exp(-u * 4);
        const edge = Math.min(1, i / (.006 * SR), (N - i) / (.012 * SR));
        let y = 0;
        if (kind !== '-') for (let k = 0; k < 3; k++) {
          const F = A[k] + (B[k] - A[k]) * u, bw = [90, 120, 190][k], r = Math.exp(-Math.PI * bw / SR);
          const v = src * (1 - r) + 2 * r * Math.cos(2 * Math.PI * F / SR) * z[k][0] - r * r * z[k][1];
          z[k][1] = z[k][0]; z[k][0] = v; y += v * [1, .8, .45][k];
        }
        out[n] = y * amp * edge;
      }
    }
    norm(out, 1); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 3);   // 小さい音も聞こえるようにそろえる
    return norm(crush(out), .85);
  }
  const UH = [660, 1200, 2450], AH = [760, 1250, 2500], EE = [360, 2100, 2700];
  const tune = (notes, step, vol) => {
    const len = notes.reduce((m, n) => Math.max(m, n[0] + n[1]), 0) * step + .15;
    return make(len, t => {
      let s = 0;
      for (const [at, dur, hz, v = 1] of notes) { const u = t - at * step; if (u >= 0 && u < dur * step) s += sq(u * hz) * v * Math.min(1, (dur * step - u) / .02) * (.55 + .45 * Math.exp(-u / .12)); }
      return s * vol;
    });
  };
  const N = m => 440 * Math.pow(2, (m - 69) / 12);

  function build() {
    const whistle = d => make(d, t => {
      const e = Math.min(1, t / .012, Math.max(0, d - t) / .03), trill = Math.sin(2 * Math.PI * 38 * t);
      return e * (.6 + .4 * trill) * (.62 * Math.sin(2 * Math.PI * 2350 * t + 1.6 * trill) + .3 * Math.sin(2 * Math.PI * 2790 * t) + rnd() * .1) * .55;
    });
    const step = f => norm(lp(make(.055, t => env(t, .001, .011) * (rnd() * .8 + sq(t * f) * .5)), 2600), .5);
    const td = [];
    [[0, 1, 67], [1, 1, 72], [2, 1, 76], [3, 3, 79], [6, 1, 76], [7, 5, 79], [12, 1, 77], [13, 1, 79], [14, 2, 81], [16, 1, 79], [17, 7, 84]]
      .forEach(([a, d, m]) => { td.push([a, d, N(m), .5]); td.push([a, d, N(m - 12), .22]); });
    const fan = tune(td, .105, .5);
    const roar = lp(make(3.4, t => rnd() * Math.min(1, t / .35) * Math.min(1, (3.4 - t) / 1.6) * (.75 + .25 * Math.sin(t * 9 + Math.sin(t * 23)))), 1500);
    for (let i = 0; i < roar.length; i++) roar[i] = roar[i] * .75 + (fan[i] || 0);
    return {
      whistle: whistle(.42), whistleEnd: whistle(.75),
      step0: step(118), step1: step(92),
      tackle: norm(lp(make(.42, t => env(t, .002, .075) * rnd() + env(t, .002, .11) * Math.sin(2 * Math.PI * (150 * t - 120 * t * t)) * .9
        + (t > .13 ? env(t - .13, .002, .05) * rnd() * .6 : 0)), 1500), .95),
      block: norm(lp(make(.11, t => env(t, .001, .025) * rnd()), 1100), .3),
      snap: norm(lp(make(.07, t => env(t, .001, .02) * (rnd() + sq(t * 190))), 2000), .4),
      pass: norm(make(.5, t => { const f = 520 + 900 * Math.sin(Math.min(1, t / .5) * Math.PI * .8); return Math.sin(Math.PI * Math.min(1, t / .5)) * (sq(t * f * .75) * .35 + rnd() * .3); }), .4),
      catch: norm(make(.15, t => env(t, .001, .02) * rnd() * .7 + env(t, .001, .05) * sq(t * (300 + t * 3200)) * .6), .6),
      miss: norm(make(.34, t => env(t, .004, .16) * sq(t * (240 - 260 * t))), .3),
      first: tune([[0, 1, N(72), .5], [1, 1, N(76), .5], [2, 1, N(79), .5], [3, 3, N(84), .5]], .09, .55),
      over: tune([[0, 2, N(67), .5], [2, 2, N(64), .5], [4, 2, N(60), .5], [6, 2, N(59), .5], [8, 6, N(55), .5], [8, 6, N(43), .3]], .13, .55),
      touchdown: norm(roar, .85),
      hut: voice([[.045, 'h', UH, UH, .5], [.15, 'v', UH, [600, 1350, 2500], 1], [.035, '-', UH, UH, 0], [.035, 'b', [1800, 2900, 3500], [1800, 2900, 3500], .5]], 168, 128),
      hike: voice([[.05, 'h', AH, AH, .5], [.15, 'v', AH, AH, 1], [.12, 'v', AH, EE, .95], [.04, '-', EE, EE, 0], [.05, 'b', [1500, 2100, 2800], [1500, 2100, 2800], .7]], 190, 138)
    };
  }
  const raw = build();

  function unlock() {
    if (noTone) return;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { noTone = true; return; }
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = .8; master.connect(ctx.destination);
      buf = {};
      for (const k in raw) { const b = ctx.createBuffer(1, raw[k].length, SR); b.getChannelData(0).set(raw[k]); buf[k] = b; }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  const log = [];
  function play(name, vol = 1, rate = 1) {
    log.push(name); if (log.length > 60) log.shift();
    if (!ctx) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g); g.connect(master); s.start();
  }
  const quiet = off => { if (ctx) (off ? ctx.suspend() : ctx.resume()).catch(() => {}); };
  return {unlock, play, quiet, raw, log, get state() { return ctx ? ctx.state : 'none'; }};
})();
