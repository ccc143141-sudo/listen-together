// 让画面动起来：九扇窗叠着换，小 Claude 跟着拍子动，点它就随机做一个动作。海边那扇的画法在 scene.js，另外八扇在 nine.js，共用的在 paint.js。
const Stage = (() => {
const HOP = .62, CROSS = .95, FADE = .20;          // 蹲一下换姿势、换窗、轻轻接回去，各用几秒
// 三种大小：整张（上面窗、下面面板）、只有窗、缩成一条。view 是画面从哪里取：[左, 上, 一个像素等于图上几个]
const FORMS = { full: { size: [800, 784], foot: 0 }, scene: { size: [800, 960], foot: 1 }, mini: { size: [520, 400], foot: 0 } };
const rest = matchMedia('(prefers-reduced-motion: reduce)'), R = (a, b) => a + Math.random() * (b - a), smooth = k => k * k * (3 - 2 * k), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), any = a => a[Math.random() * a.length | 0];

// ---- 小 Claude 会做的 ----
// 一直循环的：一圈几格、几拍（或几秒），眨眼在一圈的哪里（多出来的 6 格）。near：一圈凑到差不多这么长，拍子快就多数几拍
const LOOPS = {
  listen: { n: 48, beats: 2, blink: .42 }, happy: { n: 48, beats: 2 }, quiet: { n: 40, beats: 4, blink: .60 }, calm: { n: 36, beats: 4 }, sweet: { n: 48, beats: 4 }, dj: { n: 48, beats: 4, least: 1.5 }, robe: { n: 48, near: 5.4, blink: .62 },
  focus: { n: 36, secs: 4.4, blink: .30 }, tired: { n: 36, secs: 5, blink: .55 }, down: { n: 36, secs: 4.6, blink: .40 }, tense: { n: 36, secs: 8 }, off: { n: 24, secs: 5.2 },
  sad: { n: 66, secs: 7.2, when: [[0, 0], [6, 1.6], [20, 2.5], [40, 4.3], [54, 5.3], [62, 6.3], [66, 7.2]] },            // 掉一颗眼泪，拿纸巾擦一擦。when：第几格在第几秒，有的地方慢，有的地方快
};
// 点一下才做的：几秒，哪一秒可以多停一会儿 [从哪, 最多几秒]，哪一小段可以多来几遍 [从哪, 到哪, 最多几遍]
const ACTS = {
  tilt: { secs: 2.2, hold: [[1.27, .7]] }, cup: { secs: 2.8, hold: [[1.88, 1.1]] }, jump: { secs: 1.6, twice: .3 }, away: { secs: 3.2, hold: [[1.90, 1.7]] }, sit: { secs: 3, more: [1.0, 2.2, 2] },
  peek: { secs: 2.6, hold: [[.72, .8], [1.55, .6]] }, step: { secs: 2.4, beat: true, twice: .3 }, stretch: { secs: 2.9, hold: [[1.55, .7]] }, doze: { secs: 2.8, hold: [[1.22, .6]] },
};
const EIGHT = ['tilt', 'cup', 'jump', 'away', 'sit', 'peek', 'step', 'stretch'], WEAR = { dj: 'glasses', robe: 'robe', sad: 'box' };          // 做动作的时候也戴着、穿着；伤感的歌，桌上那盒纸巾一直在
function frameAt(m, k) { if (!m.when) return k * m.n; const t = k * m.secs, i = Math.max(1, m.when.findIndex(w => w[1] > t)), [a, b] = [m.when[i - 1], m.when[i]]; return a[0] + (b[0] - a[0]) * (t - a[1]) / (b[1] - a[1]); }

// 换姿势：先蹲一下，蹲到底的那一格换好，再弹起来。给出 [换到几成, 身高]
function hop(k) { const t = k * HOP; if (rest.matches) return [k, 1]; if (t < .13) return [0, 1 - .15 * smooth(t / .13)]; const u = (t - .13) / (HOP - .13); return [1, 1 - .15 * Math.exp(-3.2 * u) * Math.cos(6.6 * u) * (1 - u ** 4)]; }

// 一圈里走到哪了，慢慢追上拍子，不会突然跳一下
function step(S, m, dt, now) {
  const beat = now.playing ? 60 / (now.bpm || 72) : 1.6; let beats = m.beats; if (m.near) { beats = 2; while (beats < 32 && beat * beats * 1.42 < m.near) beats *= 2; } if (m.least) while (beat * beats < m.least) beats *= 2;
  const len = beats ? beats * beat : m.secs; S.phase += dt / len;
  if (beats && now.playing && now.bpm) { const part = 1 / beats, e = ((Date.now() - now.beatAt) / 1000 / len - S.phase) % part; S.phase += (((e + part * 1.5) % part) - part / 2) * (1 - Math.exp(-dt / .9)); }
  S.phase = ((S.phase % 1) + 1) % 1;
}

// ---- 花瓣：从枝上落下来，多数在窗外，偶尔有一片飘进屋、落在桌上 ----
function Petals(o) {                               // o：从哪落 x、y，能不能进屋 guest，多大 size，落得勤不勤 often
  const list = Array.from({ length: 10 }, () => null); let due = 3;
  return { list, fall(out, dt, time, wind, loud, light) {
    due -= dt * (.35 + 1.1 * wind + 1.2 * loud * wind) * o.often;
    if (due < 0) { due = R(2.5, 6); const i = list.indexOf(null); if (i >= 0) list[i] = { x: R(...o.x), y: R(...o.y), size: R(...o.size), frame: R(0, 64), speed: R(9, 20) * (Math.random() < .5 ? -1 : 1), sway: R(0, 6), slow: R(.8, 1.25), age: 0, guest: Math.random() < o.guest }; }
    list.forEach((p, i) => {
      if (!p) { out.pl[i * 4 + 3] = 0; return; }
      p.age += dt;
      if (!p.landed) {
        p.x += (-(12 + 62 * wind + 26 * loud * wind) * (o.dir || 1) + 20 * Math.sin(time * 1.3 * p.slow + p.sway)) * dt * (p.inside ? .8 : 1);
        p.y += (30 + 9 * Math.sin(time * 2.1 * p.slow + p.sway * 2)) * p.slow * dt;
        p.frame = (p.frame + p.speed * dt + 64) % 64;
        if (p.guest && !p.inside && p.x > 262 && p.x < 520 && p.y > 330 && p.y < 520) { p.inside = 1; p.floor = R(720, 756); }
        if (p.inside) { p.size += (21 - p.size) * dt * .25; if (p.y > p.floor) p.landed = time; }
      }
      const gone = p.landed ? 1 - Math.min(1, Math.max(0, (time - p.landed - 16) / 4)) : p.inside ? 1 : 1 - Math.min(1, Math.max(0, (p.y - 640) / 40));
      if (gone <= 0 || p.x < 60 || p.x > 760) { list[i] = null; out.pl[i * 4 + 3] = 0; return; }
      out.pt.set([p.x, p.y, p.size * (p.landed ? .8 : 1), p.frame], i * 4);
      out.pl.set([...light(p), p.inside ? 1 : 0, Math.min(1, p.age / .5) * gone], i * 4);
    });
  } };
}
const FALL = {
  sea: { x: [470, 770], y: [120, 300], size: [12.5, 16.5], guest: .3, often: 1 }, rose: { x: [470, 700], y: [110, 250], size: [13, 18], guest: .45, often: .9 }, moon: { x: [130, 330], y: [120, 250], size: [9, 12], guest: 0, often: .7, dir: -1 },
  lilac: { x: [120, 480], y: [120, 330], size: [6, 9], guest: 0, often: .6, dir: -1 }, rain: { x: [470, 640], y: [150, 260], size: [15, 20], guest: 0, often: .15 }, summer: { x: [300, 560], y: [120, 220], size: [11, 15], guest: .4, often: .35 },
};

// ---- 海边的天色跟着状态变 ----
const LIGHT = {
  base: { night: 0, rain: 0, glow: 1, moon: 0, calm: 0, lamp: 1.16, dayK: 1.12, warm: 0, EV: .68, branchK: 1.7, wind: .3, skyTint: [1, 1, 1] },
  off: { lamp: 0, night: .14, glow: .9, dayK: 2.1, EV: .94, branchK: 1.05, skyTint: [.90, .96, 1.06], wind: .15 },
  focus: { night: .24, glow: .9, dayK: .95, lamp: 1.26, wind: .2, branchK: 1.45 },
  happy: { glow: 1.3, lamp: 1.24, wind: .95 },
  calm: { night: .10, glow: 1.1, calm: .7, wind: .2, lamp: 1.08 },
  tired: { night: .48, glow: .7, moon: 1, calm: .5, dayK: .86, lamp: .98, warm: .30, EV: .78, branchK: 1.0, skyTint: [.80, .92, 1.12], wind: .12 },
  down: { rain: 1, night: .12, glow: .5, dayK: .92, lamp: 1.14, branchK: 1.2, skyTint: [.86, .97, 1.04], wind: .55 },
  tense: { night: .28, glow: .8, dayK: .90, lamp: 1.10, calm: .35, branchK: 1.25, wind: .15, skyTint: [.90, .96, 1.05] },
};
const ease = (v, to, dt, tau) => v + (to - v) * (dt < 0 ? 1 : 1 - Math.exp(-dt / tau));                        // dt 是负的：一步到位
function shine(r, dt, now) {                                                                               // 天色慢慢变，灯是一下亮、一下灭的
  const s = r.st, dark = now.mood === 'off';
  if (r.name === 'sea') { const goal = { ...LIGHT.base, ...LIGHT[now.mood] }; for (const k in goal) if (k === 'skyTint') s.skyTint = s.skyTint.map((v, i) => ease(v, goal.skyTint[i], dt, 1.5)); else s[k] = ease(s[k], goal[k], dt, k === 'lamp' ? dark ? .07 : goal.lamp > s.lamp && s.lamp < .3 ? .16 : .5 : dark && (k === 'dayK' || k === 'EV') ? .7 : 1.5); return; }
  const k = r.k, o = dark ? r.look.off || {} : {}; s.on = ease(s.on, dark ? 0 : 1, dt, dark ? .07 : s.on < .3 ? .16 : .5); s.EV = ease(s.EV, k.EV + (dark ? r.look.off ? 0 : .30 : 0), dt, .7); s.wind = ease(s.wind, r.look.wind * (dark ? .6 : 1), dt, 1.5);
  s.W = ease(s.W, o.W ?? k.W * (dark ? 1.9 : 1), dt, .7); s.F = ease(s.F, o.F ?? k.F, dt, .7); s.S = ease(s.S, o.S ?? k.S * (dark ? 2.1 : 1), dt, .7); s.dusk = ease(s.dusk, o.dusk ?? 0, dt, .7); s.amp = ease(s.amp, now.loud, dt, .12); s.prog = now.prog;
}

return (box, hooks = {}) => {
  const now = { time: 20, mood: 'off', playing: false, bpm: 0, beatAt: 0, loud: 0, prog: 0 };
  let canvas, g, rooms = {}, views = [], form = 'full', want = 'off', asked = '', last = 0, dead = 0, clips = new Map(), hearts = [], heartsDue = 0, fx = null, pokes = [], recent = [], era = 0; const cold = new Set();
  const look = name => name === 'sea' ? { fig: [0, 0, 0], lamp: [83, 512] } : Nine.LOOK[name], side = name => look(name).fig[2], top = () => views.at(-1);

  // ---- 动作的图：用到才装，太久没用的扔掉 ----
  function clip(name) {
    let c = clips.get(name); if (c) { clips.delete(name); clips.set(name, c); return c; }
    c = { name, S: null }; c.ready = Paint.clip(g, name).then(S => { c.S = S; return S; }); c.ready.catch(() => clips.delete(name)); clips.set(name, c);
    const used = new Set(casts().flatMap(w => [w.A?.move, w.B?.move, w.loop?.move, w.pre?.name])); for (const [k, v] of clips) { if (clips.size <= 6) break; if (v.S && !used.has(k)) { Paint.free(g, v.S); clips.delete(k); } } return c;
  }
  const casts = () => [...new Set(views.map(v => v.who))], play = name => { const c = clips.get(name); return c?.S && Object.assign({}, c.S, { phase: 0, t: 0, fk: [0, 0, 0], wink: 0, blinkAt: now.time + 2 }); };
  // 这扇窗里，同一个意思用哪一段
  function map(room, w = want) {
    if (room === 'pond' && !WEAR[w]) { if (w === 'off') return 'tense'; if (w === 'tired' || w === 'down') return 'quiet'; }
    if (w === 'sad' && room === 'pond') return 'sad-bare';                                                   // 纸船上放不下纸巾盒
    if (w === 'calm') return now.time % 84 < 17 ? 'calm' : 'quiet';                                          // 多半对着你，隔一会儿才转过去看窗外
    if (room === 'moon' && w === 'tired') return 'quiet';                                                   // 桌上已经有一杯茶了
    return w === 'robe' && side(room) ? 'robe-robem' : LOOPS[w] ? w : 'listen';                              // 左右翻过来的窗，衣襟要反着叠，翻过来才对
  }
  const base = move => move.split('-')[0], dressed = (act, room) => { const w = WEAR[want]; return act === 'doze' || w === 'box' && room === 'pond' ? act : w ? `${act}-${w}${w === 'robe' && side(room) ? 'm' : ''}` : act; };

  // ---- 一个小 Claude ----
  function Cast(room, loop) { return { room, loop, act: null, pre: null, A: loop, B: null, mixK: 0, sq: 1, k: -1, how: null, done: null, nudge: -1, again: false, ft: new Float32Array(32), fl: new Float32Array(16), fx: null, busy: '' }; }
  function to(w, S, how, done) { w.B = S; w.k = 0; w.how = how; w.done = done; }                            // 换成另一段：how 是蹲一下换，还是轻轻接上
  // 下一个动作先想好、装好，点的时候马上能做。看歌、看它刚做过什么、看你点得多勤，剩下的靠随机
  function choose() {
    const t = Date.now(), often = pokes.filter(p => t - p < 9000).length, fast = now.playing && now.bpm > 104, slow = !now.playing || now.bpm && now.bpm < 82; if (want === 'off' && top()?.name !== 'pond') return 'doze';
    const w = { tilt: 1.1, cup: slow ? 1.5 : 1, jump: fast ? 1.5 : .9, away: often > 3 ? 2.4 : .8, sit: slow ? 1.3 : .7, peek: often > 3 ? 2.2 : 1, step: now.playing ? fast ? 2.2 : 1.2 : .3, stretch: now.playing ? .8 : 1.6 };
    if (want === 'off') return any(['peek', 'tilt']); if (WEAR[want] === 'robe') w.jump *= .5;
    recent.slice(-3).forEach((a, i, r) => { w[a] *= i === r.length - 1 ? 0 : .25; }); let x = Math.random() * EIGHT.reduce((s, a) => s + w[a], 0); return EIGHT.find(a => (x -= w[a]) < 0) || 'tilt';
  }
  function plan(w, one) { const fit = w.pre && w.pre.wear === WEAR[want] + '' && w.pre.off === (want === 'off'); if (fit && !one) return; const act = one || choose(), name = dressed(act, w.room), c = clip(name); w.pre = { act, name, wear: WEAR[want] + '', off: want === 'off', c }; c.ready.catch(() => { if (w.pre?.c === c) w.pre = null; }); }
  function perform(w) {                                                                                       // 开始做：快慢、停多久、来几遍，每次都不一样
    const p = w.pre, a = ACTS[p.act], S = play(p.name); if (!S) return false; w.pre = null; w.again = false; recent.push(p.act); if (recent.length > 6) recent.shift(); w.nudge = -1;
    S.name = p.act; S.speed = R(.88, 1.14); S.wait = (a.hold || []).map(([at, max]) => ({ at, left: Math.random() < .25 ? 0 : R(.1, 1) ** 1.4 * max })); S.more = a.more ? Math.random() * (a.more[2] + 1) | 0 : 0; S.twice = Math.random() < (a.twice || 0);
    if (a.beat && now.playing && now.bpm) { const beat = 60 / now.bpm, until = .13 + .87, next = beat - ((Date.now() - now.beatAt) / 1000 % beat); let best = 1, off = 9; for (let i = 0; i < 6; i++) { const v = .87 / Math.max(.2, next + i * beat - .13); if (v > .72 && v < 1.4 && Math.abs(Math.log(v)) < off) { off = Math.abs(Math.log(v)); best = v; } } S.speed = best; }                                                                                              // 踩拍子：第一脚正好落在拍上
    w.act = S; to(w, S, 'hop'); if (want === 'sweet') burst(w, 4); setTimeout(() => plan(w), 30); hooks.act?.(p.act); return true;
  }
  function poke(one) {                                                                                          // 点到它：先缩一下，再做动作
    const w = top()?.who; if (!w) return; pokes.push(Date.now()); if (pokes.length > 12) pokes.shift(); plan(w, one); w.nudge = 0; w.again = true;
  }
  function act(w, dt) {                                                                                       // 每一格走一步
    const L = w.loop, lm = LOOPS[base(L.move)]; step(L, lm, dt, now);
    { const f = rest.matches ? 0 : frameAt(lm, L.phase), a = Math.floor(f) % lm.n, b = lm.blink ? Math.floor(lm.blink * lm.n) : -99;                                    // 眨眼：走到那几格时换成闭着眼的
      if (lm.blink) { if (!L.wink && now.time > L.blinkAt && a >= b - 7 && a < b) L.wink = 1; if (L.wink && (a >= b + 6 || a < b - 7)) { L.wink = 0; L.blinkAt = now.time + R(2.5, 7); } }
      const of = i => L.wink && i >= b && i < b + 6 ? lm.n + i - b : i; L.fk = [of(a), of((a + 1) % lm.n), f - Math.floor(f)]; }
    let breath = 1;
    for (const S of new Set([w.act, w.A, w.B])) if (S && S !== L && ACTS[S.name]) {
      const a = ACTS[S.name], h = S.wait.find(h => h.left > 0 && S.t >= h.at); if (h) { h.left -= dt; S.idle = (S.idle || 0) + dt; } else S.t += dt * S.speed; if (S.idle) breath = 1 + .007 * Math.sin(S.idle * 3.1);
      if (S.more && S.t > a.more[1]) { S.t = a.more[0]; S.more--; } const f = clamp(S.t / a.secs) * (S.m.n - 1), i = Math.min(S.m.n - 2, Math.floor(f)); S.fk = [i, i + 1, S.name === 'away' ? clamp((f - i - .34) / .32) : f - i];          // 转身转得快，两格差得远：少混一点，免得重影
    }
    if (w.k >= 0) {                                                                                           // 正在换
      const len = w.how === 'hop' ? HOP : FADE; w.k = Math.min(1, w.k + Math.min(dt, .05) / len); [w.mixK, w.sq] = w.how === 'hop' ? hop(w.k) : [smooth(w.k), 1];
      if (w.mixK >= 1 && w.B) { w.A = w.B; w.B = null; w.mixK = 0; } if (w.k >= 1) { w.k = -1; w.sq = 1; w.mixK = 0; const d = w.done; w.done = null; d?.(); }
    } else { w.sq = breath; const wanted = map(w.room);
      if (w.act && w.act.t >= ACTS[w.act.name].secs) { const S = w.act; if (S.twice) { S.twice = false; S.t = 0; } else { w.act = null; const next = w.loop; to(w, next, ['listen', 'happy', 'sweet', 'dj', 'robe'].includes(base(next.move)) ? 'fade' : 'hop'); } }              // 做完了，接回去听歌
      else if (w.again && w.pre?.c.S && (!w.act || w.act.t > ACTS[w.act.name].secs * .42)) perform(w);
      else if (!w.act && L.move !== wanted && w.busy !== wanted) { w.busy = wanted; clip(wanted).ready.then(() => { w.busy = ''; if (map(w.room) !== wanted || w.act || w.k >= 0) return; const S = play(wanted), m = LOOPS[base(wanted)]; if (!S) return; if (m.beats && m.beats === lm.beats) S.phase = w.loop.phase; w.loop = S; to(w, S, 'hop'); plan(w); }).catch(e => { console.error('这段动作没装上', wanted, e); setTimeout(() => { w.busy = ''; }, 5000); }); }
    }
    if (w.nudge >= 0) { w.nudge += dt; const u = w.nudge; if (w.how !== 'hop' || w.k < 0) w.sq *= 1 - .075 * Math.exp(-7 * u) * Math.sin(Math.min(u / .06, 1) * 1.571) * Math.cos(15 * Math.max(0, u - .06)); if (u > .7) w.nudge = -1; }
  }

  // ---- 甜甜的歌，冒爱心 ----
  function heart(w, wide = 62) {
    const i = hearts.findIndex(h => !h); if (hearts.length >= 8 && i < 0) return; const q = look(w.room).fig, x = 512 + R(-wide, wide), h = { x: (q[2] ? 800 - x : x) + q[0], y: 596 + q[1] + R(-14, 16), size: R(24, 42), frame: R(0, 64), spin: R(9, 17) * any([-1, 1]), up: R(30, 50), sway: R(0, 6.3), wide: R(5, 13), age: 0, life: R(2.1, 3.2) }; if (i < 0) hearts.push(h); else hearts[i] = h;
  }
  const burst = (w, n) => { for (let i = 0; i < n; i++) setTimeout(() => heart(w, 74), 130 + i * 90); };
  function float(w, dt) {
    if (want === 'sweet' && now.mood !== 'off') { if (!fx) { fx = true; Paint.texture(g, 'hearts.webp', true).then(t => { fx = t; }).catch(() => {}); } heartsDue -= dt * (now.playing ? .75 + .9 * now.loud : .3); if (heartsDue < 0) { heartsDue = R(.7, 1.5); heart(w); } }
    w.fx = fx && fx !== true ? fx : null; w.fl.fill(0); if (!w.fx || rest.matches) return;
    hearts.forEach((h, i) => { if (!h) return; h.age += dt; const u = h.age / h.life; if (u >= 1) { hearts[i] = null; return; } h.y -= h.up * dt * (1.25 - .6 * u); h.frame = (h.frame + h.spin * dt + 64) % 64; const pop = u < .10 ? 1.18 * smooth(u / .10) : u < .18 ? 1.18 - .18 * smooth((u - .10) / .08) : 1;
      w.ft.set([h.x + h.wide * Math.sin(h.age * 2.1 + h.sway), h.y, h.size * pop, h.frame], i * 4); w.fl.set([1, smooth(clamp((1 - u) / .35))], i * 2); });
  }

  // ---- 窗 ----
  function room(name) { const r = rooms[name] ??= Object.assign(name === 'sea' ? Scene(g) : Nine(g, name), { petals: FALL[name] && Petals(FALL[name]), used: 0 }); r.used = performance.now(); return r; }
  function tidy(keep) { const live = new Set([...views.map(v => v.name), ...keep]), old = Object.values(rooms).filter(r => r.loaded && !live.has(r.name)).sort((a, b) => a.used - b.used); while (old.length > 2) { const r = old.shift(); r.free(); r.loaded = false; } }
  async function get(name) { const r = room(name), first = !r.loaded; await r.load(); r.loaded = true; if (first) cold.add(r); return r; }
  async function go(name) {                                                                                   // 换窗：新的一扇在后面备好，再化出来。连着按就直接去最后按的那扇
    asked = name; if (top()?.name === name) return; const mine = era;
    try {
      const r = await get(name); if (asked !== name || mine !== era || top()?.name === name) return;
      const was = top(); let loop = map(name), who = was?.who; if (!who || (who.loop.move !== loop && map(was.name) !== loop)) { if (!await clip(loop).ready.then(() => 1, () => 0)) await clip(loop = 'listen').ready; if (asked !== name || mine !== era || top()?.name === name) return; who = Cast(name, play(loop)); if (was) who.loop.phase = was.who.loop.phase; }
      who.room = name; shine(r, -1, now); views.push({ name, r, who, k: views.length ? 0 : 1 }); box.classList.add('up'); paint(0); hooks.shown?.(name); setTimeout(() => plan(who), views.length > 1 ? 400 : 60);
    } catch (e) { if (mine !== era) return; console.error('这扇窗没开起来', name, e); if (!views.length && name !== 'sea') go('sea'); }
  }
  async function ready(name) { if (!name || rooms[name]?.loaded || !g) return; const mine = era; try { await get(name); if (mine === era) tidy([name]); } catch (e) { console.warn('没能先备好', name, e); } }

  function warm(r) {                                                                                          // 新窗第一次画会顿一下：提前在角上画一个点，让显卡把画法备好，紧接着就被这一格的画面盖住
    if (views.some(v => v.r === r)) return; shine(r, -1, now); r.st.view = view(r.name); g.enable(g.SCISSOR_TEST); g.scissor(0, 0, 1, 1); for (const k of [.5, 1]) r.draw(now.time, 0, top().who, k); g.disable(g.SCISSOR_TEST); r.stale?.();
  }
  function paint(dt) {
    if (!views.length) return; for (const r of cold) { cold.delete(r); warm(r); break; } const f = FORMS[form]; for (const w of casts()) { act(w, dt); } float(top().who, dt); for (const w of casts()) if (w !== top().who) w.fl.fill(0);
    for (const v of views) { const s = v.r.st; s.view = view(v.name); s.footK = f.foot; shine(v.r, dt, now); if (v.r.petals && !rest.matches) v.r.petals.fall(v.r, Math.min(dt, .1), now.time, s.wind, now.loud, v.name === 'sea' ? p => [(p.inside ? .62 : 1) * (.2 + .8 * s.dayK), p.inside ? 1.5 * Math.exp(-Math.hypot(p.x - 83, p.y - 512) / 240) * s.lamp : 0] : p => [p.inside ? .75 : 1, p.inside ? .55 * s.on : .12 * s.on]);
      v.r.draw(now.time, rest.matches ? 0 : dt, v.who, v.k < 1 ? smooth(v.k) : 1); }
    if (views.length > 1) { for (const v of views.slice(1)) v.k = Math.min(1, v.k + Math.min(dt, .06) / (rest.matches ? .1 : CROSS)); const i = views.findLastIndex(v => v.k >= 1); if (i > 0) { views = views.slice(i); tidy([]); } }
  }
  function view(name) { if (form === 'full') return [0, 52, 1]; if (form === 'scene') return [0, 0, 1]; const q = look(name).fig; return [(q[2] ? 288 : 512) + q[0] - 161, 532 + q[1], .60]; }
  function frame(ms) { requestAnimationFrame(frame); if (ms - last < 30) return; const dt = Math.min(1, (ms - last) / 1000); last = ms; now.time += rest.matches ? 0 : dt; if (g && !g.isContextLost()) paint(dt); }
  function open() {
    canvas?.remove(); canvas = document.createElement('canvas'); canvas.className = 'view'; canvas.keep = box.keep; [canvas.width, canvas.height] = FORMS[form].size; cold.clear(); g = Paint.open(canvas); if (!g) { console.error('没有 WebGL2'); return; } rooms = {}; views = []; clips = new Map(); fx = null; hearts = []; era++; box.append(canvas);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (Date.now() - dead < 4000) return; dead = Date.now(); const name = asked; setTimeout(() => { open(); asked = ''; go(name); }, 600); });           // 显卡偶尔会清空画面（比如睡眠醒来），重新画上
  }
  open(); requestAnimationFrame(frame);

  return {
    go, ready, poke, get name() { return top()?.name; },
    form(name) { form = name; [canvas.width, canvas.height] = FORMS[form].size; if (g && !g.isContextLost()) paint(0); },
    // 小 Claude 和灯在画面里的位置（占整块画布的几成），给点击用
    spots(name = top()?.name) { const [vx, vy, z] = view(name), [w, h] = FORMS[form].size, q = look(name), box = ([x, y, a, b]) => [(x - vx) / z / w, (y - vy) / z / h, a / z / w, b / z / h], x = (q.fig[2] ? 288 : 512) + q.fig[0]; return { me: box([x - 92, 562 + q.fig[1], 184, 148]), lamp: box(LAMP[name]) }; },
    pose(name) { if (want === name) return; want = name; const w = top()?.who; if (w) plan(w); }, env(name) { now.mood = name; }, play(on) { now.playing = on; }, beat(tempo, at) { now.bpm = tempo; now.beatAt = at || now.beatAt; }, level(v) { now.loud = v; }, prog(v) { now.prog = v; },
    get canvas() { return canvas; }, now, get views() { return views; }, get clips() { return clips; }, get rooms() { return rooms; }, get state() { const v = top(), w = v?.who; return { want, form, asked, name: v?.name, views: views.map(v => v.name + ':' + v.k.toFixed(2)), ...now, loop: w?.loop.move, act: w?.act?.move, pre: w?.pre?.name, k: w?.k, recent: [...recent] }; },
  };
};
})();
// 灯的点击范围 [左, 上, 宽, 高]
const LAMP = { sea: [28, 452, 112, 260], snow: [622, 392, 150, 250], rose: [620, 350, 156, 330], rain: [560, 400, 190, 300], moon: [600, 338, 194, 330], lilac: [596, 480, 176, 200], summer: [30, 410, 140, 290], space: [630, 450, 140, 230], pond: [566, 480, 100, 130] };
