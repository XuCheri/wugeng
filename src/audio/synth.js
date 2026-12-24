// Web Audio 实时合成（PLAN §2.6）：不放任何音频文件。
// 音效：15 种基础民俗音效 + 22 种武器开火专属音色（含开光泛音增强）+ 瞬闪/擦弹/合契/街巷机关/爆炸/尸潮/神龛/羁绊/命签；
// 背景乐：多轨民俗编曲（古琴/琵琶拨弦 + 洞箫 + 唢呐主旋律 + 堂鼓 + 梆子），随更房、巡夜、夜主降临动态切换。
// API：createAudio() → { unlock, play, onEvents, setWatch, setBossMusic, setEndlessMusic, setEnabled, suspend, resume, setMusicMode, scoreKey, state }

import {
  renderSuona,
  renderXiao,
  renderTanggu,
  renderBangzi,
  FOLK_SCORES,
  selectFolkScoreKey,
  PENTA_COMBO_SEMITONES,
} from './folk-score.js';

const PENTA = [0, 2, 4, 7, 9];          // 宫商角徵羽
const ROOT_HZ = 146.83;                 // D3
const MAX_VOICES = 20;

// 每种音效的最短触发间隔（秒）与音量
const SFX = {
  // 15 项基础音效（保持 100% 向后兼容）
  gong:      { gap: 0.25, vol: 0.9 },
  gongSmall: { gap: 0.18, vol: 0.32 },
  woodblock: { gap: 0.05, vol: 0.55 },
  paper:     { gap: 0.07, vol: 0.28 },
  hit:       { gap: 0.035, vol: 0.32 },
  crit:      { gap: 0.06, vol: 0.42 },
  pickup:    { gap: 0.045, vol: 0.22 },
  coin:      { gap: 0.06, vol: 0.3 },
  levelup:   { gap: 0.3, vol: 0.5 },
  boss:      { gap: 1.0, vol: 0.85 },
  dawn:      { gap: 2.0, vol: 0.85 },
  hurt:      { gap: 0.15, vol: 0.5 },
  evolve:    { gap: 0.5, vol: 0.7 },
  click:     { gap: 0.04, vol: 0.4 },
  watch:     { gap: 1.0, vol: 0.6 },

  // 22 把武器独立开火音色（独立冷却键，防止多武器齐射互相吞音）
  fire_gong:          { gap: 0.055, vol: 0.36 },
  fire_lantern:       { gap: 0.055, vol: 0.28 },
  fire_talisman:      { gap: 0.04,  vol: 0.28 },
  fire_brush:         { gap: 0.05,  vol: 0.34 },
  fire_coinsword:     { gap: 0.04,  vol: 0.30 },
  fire_paperman:      { gap: 0.05,  vol: 0.26 },
  fire_firecracker:   { gap: 0.045, vol: 0.30 },
  fire_bell:          { gap: 0.045, vol: 0.30 },
  fire_compass:       { gap: 0.05,  vol: 0.30 },
  fire_soulbanner:    { gap: 0.05,  vol: 0.34 },
  fire_bronze_mirror: { gap: 0.05,  vol: 0.32 },
  fire_paperhorse:    { gap: 0.045, vol: 0.32 },
  fire_taomujian:      { gap: 0.04,  vol: 0.30 },
  fire_suohun_chain:   { gap: 0.05,  vol: 0.33 },
  fire_zhinian_kite:   { gap: 0.045, vol: 0.29 },
  fire_nuo_drum:       { gap: 0.055, vol: 0.36 },
  fire_mourning_staff: { gap: 0.05,  vol: 0.33 },
  fire_sky_lantern:    { gap: 0.05,  vol: 0.30 },
  fire_carpenter_line: { gap: 0.045, vol: 0.32 },
  fire_luopan_slip:    { gap: 0.038, vol: 0.28 },
  fire_bamboo_pole:    { gap: 0.048, vol: 0.34 },
  fire_gold_abacus:    { gap: 0.040, vol: 0.32 },

  // 局内战斗、身法、合契、街巷机关、奇遇与多人协同扩展事件音色
  dash:           { gap: 0.08,  vol: 0.44 },
  graze:          { gap: 0.06,  vol: 0.48 },
  counterBreak:   { gap: 0.08,  vol: 0.56 },
  armorBreak:     { gap: 0.09,  vol: 0.44 },
  wardBroken:     { gap: 0.14,  vol: 0.62 },
  comboTierUp:    { gap: 0.14,  vol: 0.54 },
  fusion:         { gap: 0.40,  vol: 0.86 },
  hazardBell:     { gap: 0.12,  vol: 0.58 },
  hazardBarrel:   { gap: 0.08,  vol: 0.64 },
  hazardSeal:     { gap: 0.10,  vol: 0.56 },
  explosion:      { gap: 0.045, vol: 0.48 },
  wave:           { gap: 0.12,  vol: 0.50 },
  shrineActivate: { gap: 0.10,  vol: 0.54 },
  synergyUp:      { gap: 0.10,  vol: 0.50 },
  harmonyUp:      { gap: 0.16,  vol: 0.56 },
  harmonyBurst:   { gap: 0.22,  vol: 0.42 },
  telegraph:      { gap: 0.22,  vol: 0.46 },
  blessingPick:   { gap: 0.08,  vol: 0.46 },
  warderSpawn:    { gap: 0.18,  vol: 0.62 },
  bossPhase:      { gap: 0.25,  vol: 0.68 },
  ultResonance:   { gap: 0.14,  vol: 0.48 },
  shieldBlock:    { gap: 0.05,  vol: 0.44 },
  heal:           { gap: 0.07,  vol: 0.34 },
  banish:         { gap: 0.06,  vol: 0.40 },
  allyDown:       { gap: 0.25,  vol: 0.50 },
  allyRevive:     { gap: 0.25,  vol: 0.60 },
};

/** 把 Karplus-Strong 拨弦渲染进 Float32Array（纯函数，便于预计算缓存）。 */
export function renderPluck(sampleRate, freq, seconds = 2.2, brightness = 0.5, rand = Math.random) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const period = Math.max(2, Math.round(sampleRate / freq));
  const buf = new Float32Array(period);
  // 激励：带一点低通的噪声，模拟指肉拨弦（比纯白噪更温润）
  let prev = 0;
  for (let i = 0; i < period; i++) {
    const w = rand() * 2 - 1;
    prev = prev + (w - prev) * (0.35 + brightness * 0.5);
    buf[i] = prev;
  }
  const decay = 0.996 - (freq > 400 ? 0.004 : 0);
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % period];
    const v = (a + b) * 0.5 * decay;
    buf[idx] = v;
    out[i] = a;
    idx = (idx + 1) % period;
  }
  // 起音 3ms 渐入，防爆音
  const fade = Math.min(n, Math.floor(sampleRate * 0.003));
  for (let i = 0; i < fade; i++) out[i] *= i / fade;
  return out;
}

export function createAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx = null;
  let master, sfxBus, musicBus, comp;
  let noiseBuf = null;
  let enabled = { sfx: true, music: true };
  let watch = 0;
  let musicMode = 'off';     // 'menu' | 'run' | 'off'
  let activeVoices = 0;
  const activeEntries = [];
  const lastPlay = new Map();
  const suspendReasons = new Set();
  const pluckCache = new Map();
  const suonaCache = new Map();
  const xiaoCache = new Map();
  const tangguCache = new Map();
  const bangziCache = new Map();
  let schedTimer = null;
  let nextNoteT = 0;
  let step = 0;
  let lastScoreKey = '';
  let xpComboStep = 0;
  let lastXpPickupAt = -Infinity;

  function ensureCtx() {
    if (ctx || !AC) return ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { try { ctx = new AC(); } catch { return null; } }
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.8;
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.22;
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(comp);
    comp.connect(ctx.destination);
    // 1 秒白噪声缓冲，所有噪声类音色共用
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  // ───────── 基本构件 ─────────
  function pruneVoices() {
    if (!ctx || !activeEntries.length) return;
    const now = ctx.currentTime;
    let w = 0;
    for (let i = 0; i < activeEntries.length; i++) {
      const ent = activeEntries[i];
      if (ent.done) continue;
      if (now >= ent.end) {
        ent.done = true;
        activeVoices = Math.max(0, activeVoices - 1);
      } else {
        activeEntries[w++] = ent;
      }
    }
    activeEntries.length = w;
  }

  function voiceStart(dur) {
    activeVoices++;
    const ent = { end: (ctx ? ctx.currentTime : 0) + dur + 0.04, done: false };
    activeEntries.push(ent);
    const timer = setTimeout(() => {
      if (!ent.done) {
        ent.done = true;
        activeVoices = Math.max(0, activeVoices - 1);
      }
    }, Math.max(20, (dur + 0.04) * 1000));
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  function env(g, t, a, peak, d) {
    const safePeak = Number.isFinite(peak) && peak > 0.0002 ? peak : 0.0002;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(safePeak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, freq, t, dur, peak, out, { a = 0.004, bend = 0 } = {}) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), t + dur);
    env(g, t, a, peak, dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  function noise(t, dur, peak, out, { type = 'bandpass', freq = 1000, q = 1, a = 0.003, sweepTo = 0 } = {}) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    env(g, t, a, peak, dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
    return s;
  }

  function bell(t, f0, v, out, dur) {
    const parts = [[1, 1], [2.4, 0.5], [3.0, 0.35], [4.5, 0.2], [5.9, 0.12]];
    for (const [r, a] of parts) osc('sine', f0 * r, t, dur / Math.sqrt(r), v * a * 0.4, out, { a: 0.002 });
  }

  // ───────── 音色库 ─────────
  const voices = {
    gong(t, v, out, f0 = 98) {
      const baseF = Number.isFinite(f0) && f0 > 20 ? f0 : 98;
      const partials = [[1, 1], [1.48, 0.55], [2.0, 0.4], [2.76, 0.28], [3.42, 0.18], [4.1, 0.1]];
      for (const [r, a] of partials) osc('sine', baseF * r, t, 2.8 / Math.sqrt(r), v * a * 0.5, out, { a: 0.008, bend: 0.985 });
      noise(t, 0.18, v * 0.35, out, { freq: 420, q: 1.2, sweepTo: 180 });
      return 3;
    },
    gongSmall(t, v, out) { return voices.gong(t, v, out, 196); },
    woodblock(t, v, out, f = 880) {
      const baseF = Number.isFinite(f) && f > 20 ? f : 880;
      osc('square', baseF, t, 0.06, v * 0.25, out, { a: 0.001, bend: 0.9 });
      noise(t, 0.04, v * 0.5, out, { freq: baseF * 1.1, q: 9 });
      osc('sine', baseF * 0.5, t, 0.08, v * 0.3, out, { a: 0.001 });
      return 0.12;
    },
    paper(t, v, out) {
      noise(t, 0.09, v * 0.6, out, { type: 'highpass', freq: 2400, q: 0.7 });
      noise(t + 0.04, 0.12, v * 0.4, out, { freq: 3800, q: 2, sweepTo: 2200 });
      return 0.2;
    },
    hit(t, v, out, crit = false) {
      noise(t, crit ? 0.07 : 0.045, v * 0.8, out, { type: 'lowpass', freq: crit ? 2600 : 1400, q: 0.8 });
      osc('sine', crit ? 180 : 140, t, crit ? 0.12 : 0.07, v * 0.6, out, { a: 0.001, bend: 0.45 });
      return 0.15;
    },
    crit(t, v, out) { return voices.hit(t, v, out, true); },
    pickup(t, v, out, comboArg) {
      if (typeof comboArg === 'number' && Number.isFinite(comboArg)) {
        const idx = Math.max(0, Math.min(PENTA_COMBO_SEMITONES.length - 1, Math.floor(comboArg)));
        const semi = PENTA_COMBO_SEMITONES[idx];
        const f0 = 587.33 * Math.pow(2, semi / 12);
        osc('sine', f0, t, 0.065, v * 0.9, out, { a: 0.001, bend: 1.04 });
        if (idx >= 3) osc('triangle', f0 * 1.5, t + 0.008, 0.055, v * 0.42, out, { a: 0.001 });
        return 0.075;
      }
      const f = 1318.5 + Math.random() * 220;
      osc('sine', f, t, 0.05, v, out, { a: 0.001, bend: 1.18 });
      return 0.06;
    },
    coin(t, v, out) {
      osc('triangle', 2200, t, 0.08, v * 0.6, out, { a: 0.001 });
      osc('sine', 3300, t + 0.03, 0.12, v * 0.4, out, { a: 0.001 });
      return 0.18;
    },
    levelup(t, v, out) {
      const notes = [0, 4, 7, 12];
      notes.forEach((s, i) => bell(t + i * 0.07, ROOT_HZ * 4 * Math.pow(2, s / 12), v * 0.45, out, 1.1));
      return 1.5;
    },
    boss(t, v, out) {
      [0, 0.38, 0.56].forEach((dt, i) => {
        osc('sine', 72, t + dt, 0.5, v * (i === 0 ? 0.9 : 0.7), out, { a: 0.002, bend: 0.55 });
        noise(t + dt, 0.12, v * 0.35, out, { type: 'lowpass', freq: 380, q: 0.7 });
      });
      return 1.2;
    },
    dawn(t, v, out) {
      bell(t, 220, v * 0.7, out, 4.5);
      voices.gong(t + 0.6, v * 0.6, out, 147);
      bell(t + 1.4, 330, v * 0.45, out, 3.5);
      return 5;
    },
    hurt(t, v, out) {
      osc('triangle', 110, t, 0.18, v * 0.6, out, { a: 0.002, bend: 0.6 });
      noise(t, 0.08, v * 0.3, out, { type: 'lowpass', freq: 600 });
      return 0.25;
    },
    evolve(t, v, out) {
      voices.levelup(t, v * 0.8, out);
      voices.gong(t + 0.25, v * 0.7, out, 131);
      return 3;
    },
    click(t, v, out) { return voices.woodblock(t, v * 0.7, out, 1100); },
    watch(t, v, out, n = 1) {
      // 传统打更报时节奏（一慢接紧拍梆子 + 沉浑铜锣收尾）
      const k = Number.isFinite(n) ? Math.max(1, Math.min(5, Math.floor(n))) : 1;
      let cursor = 0;
      voices.woodblock(t, v * 0.95, out, 740);
      cursor += k === 1 ? 0.30 : 0.36;
      for (let i = 1; i < k; i++) {
        voices.woodblock(t + cursor, v * 0.85, out, 820 + (i % 2) * 50);
        cursor += 0.19;
      }
      voices.gong(t + cursor + 0.08, v * 0.72, out, 108 + (k - 1) * 4);
      return cursor + 3.0;
    },

    // ───────── 12 把武器专属开火合成音色 ─────────
    fire_gong(t, v, out, evo = false) {
      const f0 = evo ? 147 : 196;
      osc('sine', f0, t, 0.18, v * 0.7, out, { a: 0.004, bend: 0.98 });
      osc('sine', f0 * 1.48, t, 0.15, v * 0.45, out, { a: 0.004 });
      if (evo) osc('triangle', f0 * 2.76, t, 0.16, v * 0.35, out, { a: 0.003 });
      noise(t, 0.08, v * 0.32, out, { freq: 440, q: 1.4, sweepTo: 200 });
      return 0.18;
    },
    fire_lantern(t, v, out, evo = false) {
      osc('triangle', evo ? 392 : 330, t, 0.11, v * 0.55, out, { a: 0.006, bend: 1.35 });
      noise(t, 0.10, v * 0.45, out, { freq: 720, q: 2.2, sweepTo: 1500 });
      if (evo) osc('sine', 784, t + 0.02, 0.10, v * 0.35, out, { a: 0.004 });
      return 0.13;
    },
    fire_talisman(t, v, out, evo = false) {
      noise(t, 0.06, v * 0.55, out, { type: 'highpass', freq: 2600, q: 0.9 });
      osc('sine', evo ? 1174 : 940, t, 0.08, v * 0.45, out, { a: 0.002, bend: 1.45 });
      if (evo) osc('triangle', 1760, t + 0.015, 0.07, v * 0.35, out, { a: 0.001, bend: 0.65 });
      return 0.10;
    },
    fire_brush(t, v, out, evo = false) {
      noise(t, 0.12, v * 0.65, out, { freq: 920, q: 1.1, sweepTo: 340 });
      osc('sine', evo ? 165 : 210, t, 0.12, v * 0.55, out, { a: 0.003, bend: 0.5 });
      if (evo) noise(t + 0.03, 0.09, v * 0.4, out, { freq: 1850, q: 2.5, sweepTo: 900 });
      return 0.14;
    },
    fire_coinsword(t, v, out, evo = false) {
      osc('triangle', 1960, t, 0.09, v * 0.55, out, { a: 0.001, bend: 0.96 });
      osc('sine', 2940, t + 0.012, 0.09, v * 0.45, out, { a: 0.001 });
      if (evo) osc('sine', 3920, t + 0.024, 0.08, v * 0.35, out, { a: 0.001 });
      return 0.12;
    },
    fire_paperman(t, v, out, evo = false) {
      noise(t, 0.08, v * 0.55, out, { freq: 3100, q: 1.8, sweepTo: 1800 });
      osc('square', evo ? 520 : 640, t, 0.05, v * 0.25, out, { a: 0.001, bend: 0.85 });
      if (evo) osc('triangle', 440, t + 0.02, 0.08, v * 0.35, out, { a: 0.002, bend: 1.2 });
      return 0.11;
    },
    fire_firecracker(t, v, out, evo = false) {
      noise(t, 0.05, v * 0.55, out, { type: 'highpass', freq: 3400, q: 1.2 });
      osc('triangle', 580, t, 0.07, v * 0.5, out, { a: 0.001, bend: 0.38 });
      if (evo) osc('triangle', 720, t + 0.03, 0.06, v * 0.42, out, { a: 0.001, bend: 0.42 });
      return 0.11;
    },
    fire_bell(t, v, out, evo = false) {
      bell(t, 1174.66, v * 0.65, out, 0.15);
      if (evo) bell(t + 0.03, 1760, v * 0.45, out, 0.14);
      return 0.16;
    },
    fire_compass(t, v, out, evo = false) {
      osc('sine', 293.66, t, 0.14, v * 0.5, out, { a: 0.004, bend: 1.08 });
      osc('triangle', 1318.5, t, 0.05, v * 0.42, out, { a: 0.001 });
      if (evo) osc('sine', 880, t + 0.02, 0.12, v * 0.38, out, { a: 0.003 });
      return 0.15;
    },
    fire_soulbanner(t, v, out, evo = false) {
      noise(t, 0.13, v * 0.65, out, { freq: 520, q: 1.7, sweepTo: 210 });
      osc('triangle', evo ? 131 : 165, t, 0.13, v * 0.5, out, { a: 0.005, bend: 0.68 });
      if (evo) osc('sine', 2350, t + 0.02, 0.06, v * 0.28, out, { a: 0.001 });
      return 0.15;
    },
    fire_bronze_mirror(t, v, out, evo = false) {
      osc('sine', 784, t, 0.14, v * 0.5, out, { a: 0.003 });
      osc('sine', 1174.66, t + 0.01, 0.13, v * 0.4, out, { a: 0.003 });
      noise(t, 0.09, v * 0.28, out, { freq: 2800, q: 3.5, sweepTo: 3600 });
      if (evo) osc('triangle', 1568, t + 0.02, 0.12, v * 0.38, out, { a: 0.002 });
      return 0.16;
    },
    fire_paperhorse(t, v, out, evo = false) {
      osc('square', 520, t, 0.04, v * 0.3, out, { a: 0.001, bend: 0.85 });
      osc('square', 650, t + 0.038, 0.04, v * 0.3, out, { a: 0.001, bend: 0.85 });
      noise(t, 0.09, v * 0.45, out, { freq: 1700, q: 1.6, sweepTo: 950 });
      if (evo) osc('sine', 120, t, 0.11, v * 0.5, out, { a: 0.002, bend: 0.55 });
      return 0.13;
    },
    fire_taomujian(t, v, out, evo = false) {
      noise(t, 0.06, v * 0.42, out, { type: 'bandpass', freq: 2400, q: 2.2, sweepTo: 4200 });
      osc('triangle', 1318.5, t, 0.09, v * 0.52, out, { a: 0.002, bend: 1.28 });
      if (evo) {
        osc('sine', 1975.5, t + 0.014, 0.09, v * 0.38, out, { a: 0.002 });
        osc('sine', 2637, t + 0.028, 0.08, v * 0.30, out, { a: 0.002 });
      }
      return 0.12;
    },
    fire_suohun_chain(t, v, out, evo = false) {
      noise(t, 0.07, v * 0.52, out, { type: 'highpass', freq: 3100, q: 1.4 });
      osc('square', 880, t, 0.05, v * 0.28, out, { a: 0.001, bend: 0.72 });
      osc('triangle', evo ? 147 : 185, t + 0.01, 0.11, v * 0.48, out, { a: 0.003, bend: 0.62 });
      if (evo) {
        osc('sine', 1480, t + 0.02, 0.08, v * 0.35, out, { a: 0.002, bend: 0.85 });
      }
      return 0.14;
    },
    fire_zhinian_kite(t, v, out, evo = false) {
      noise(t, 0.08, v * 0.48, out, { freq: 1950, q: 1.8, sweepTo: 1100 });
      osc('sawtooth', 740, t, 0.07, v * 0.32, out, { a: 0.003, bend: 0.76 });
      if (evo) {
        osc('triangle', 1108.7, t + 0.018, 0.09, v * 0.40, out, { a: 0.002, bend: 1.32 });
        osc('sine', 1480, t + 0.03, 0.07, v * 0.28, out, { a: 0.002 });
      }
      return 0.13;
    },
    fire_nuo_drum(t, v, out, evo = false) {
      osc('sine', evo ? 98 : 110, t, 0.16, v * 0.75, out, { a: 0.002, bend: 0.58 });
      osc('triangle', 165, t, 0.11, v * 0.48, out, { a: 0.002, bend: 0.72 });
      noise(t, 0.07, v * 0.36, out, { type: 'lowpass', freq: 520, q: 1.1, sweepTo: 210 });
      if (evo) {
        osc('square', 784, t + 0.01, 0.045, v * 0.28, out, { a: 0.001, bend: 0.88 });
        osc('sine', 293.66, t + 0.02, 0.13, v * 0.38, out, { a: 0.003 });
      }
      return 0.17;
    },
    fire_mourning_staff(t, v, out, evo = false) {
      noise(t, 0.09, v * 0.48, out, { freq: 1150, q: 1.3, sweepTo: 620 });
      osc('triangle', evo ? 293.66 : 329.63, t, 0.10, v * 0.42, out, { a: 0.003, bend: 0.74 });
      if (evo) osc('sine', 587.33, t + 0.015, 0.09, v * 0.34, out, { a: 0.002 });
      return 0.12;
    },
    fire_sky_lantern(t, v, out, evo = false) {
      noise(t, 0.08, v * 0.38, out, { freq: 1450, q: 1.5, sweepTo: 2200 });
      osc('sine', 523.25, t, 0.11, v * 0.44, out, { a: 0.004, bend: 1.18 });
      if (evo) osc('triangle', 1046.5, t + 0.02, 0.09, v * 0.32, out, { a: 0.002 });
      return 0.13;
    },
    fire_carpenter_line(t, v, out, evo = false) {
      osc('triangle', evo ? 440 : 392, t, 0.09, v * 0.52, out, { a: 0.001, bend: 0.86 });
      noise(t, 0.05, v * 0.38, out, { type: 'bandpass', freq: 2600, q: 2.4 });
      if (evo) osc('sine', 880, t + 0.014, 0.08, v * 0.34, out, { a: 0.002 });
      return 0.11;
    },
    fire_luopan_slip(t, v, out, evo = false) {
      noise(t, 0.045, v * 0.36, out, { type: 'highpass', freq: 3200, q: 1.6 });
      osc('triangle', 1567.98, t, 0.07, v * 0.44, out, { a: 0.001, bend: 1.22 });
      if (evo) osc('sine', 2349.32, t + 0.016, 0.07, v * 0.30, out, { a: 0.002 });
      return 0.10;
    },
    fire_bamboo_pole(t, v, out, evo = false) {
      noise(t, 0.09, v * 0.50, out, { freq: 920, q: 1.4, sweepTo: 480 });
      osc('triangle', evo ? 261.63 : 293.66, t, 0.11, v * 0.46, out, { a: 0.002, bend: 0.72 });
      if (evo) osc('sine', 523.25, t + 0.02, 0.10, v * 0.36, out, { a: 0.002 });
      return 0.13;
    },
    fire_gold_abacus(t, v, out, evo = false) {
      voices.woodblock(t, v * 0.48, out, 1320);
      bell(t + 0.015, evo ? 1567.98 : 1318.51, v * 0.52, out, 0.12);
      if (evo) bell(t + 0.038, 2093.0, v * 0.38, out, 0.11);
      return 0.14;
    },

    // ───────── 爆炸 / 尸潮 / 神龛 / 羁绊 / 命签 / 协同救援 等局内事件音色 ─────────
    explosion(t, v, out, evo = false) {
      osc('sine', evo ? 128 : 108, t, 0.17, v * 0.85, out, { a: 0.002, bend: 0.34 });
      noise(t, 0.16, v * 0.75, out, { type: 'lowpass', freq: evo ? 1350 : 920, q: 0.9, sweepTo: 200 });
      if (evo) {
        noise(t + 0.03, 0.08, v * 0.5, out, { type: 'highpass', freq: 2800, q: 1.4 });
        osc('triangle', 420, t + 0.02, 0.09, v * 0.35, out, { a: 0.001, bend: 0.45 });
      }
      return 0.19;
    },
    wave(t, v, out) {
      // 阴风号角 + 双击梆子示警
      osc('sawtooth', 196, t, 0.22, v * 0.38, out, { a: 0.015, bend: 1.18 });
      noise(t, 0.20, v * 0.35, out, { freq: 460, q: 2.2, sweepTo: 280 });
      voices.woodblock(t + 0.02, v * 0.65, out, 820);
      voices.woodblock(t + 0.11, v * 0.75, out, 920);
      return 0.25;
    },
    shrineActivate(t, v, out) {
      // 香案古磬双音 + 符纸清风
      bell(t, 587.33, v * 0.65, out, 0.22);
      bell(t + 0.05, 880, v * 0.55, out, 0.20);
      noise(t, 0.09, v * 0.28, out, { type: 'highpass', freq: 2400, q: 0.8 });
      return 0.26;
    },
    synergyUp(t, v, out, tier = 2) {
      const notes = tier >= 4 ? [0, 4, 7, 12] : [0, 4, 7];
      notes.forEach((s, i) => bell(t + i * 0.04, ROOT_HZ * 4 * Math.pow(2, s / 12), v * 0.45, out, 0.18));
      return 0.24;
    },
    harmonyUp(t, v, out) {
      // 四门相生：玉磬双叠和鸣 + 脆梆落印
      voices.woodblock(t, v * 0.55, out, 1080);
      [0, 7, 12, 16].forEach((s, i) => bell(t + 0.02 + i * 0.045, ROOT_HZ * 4 * Math.pow(2, s / 12), v * 0.48, out, 0.26));
      return 0.34;
    },
    harmonyBurst(t, v, out) {
      // 雷火相济暴击震波：清脆雷火星火
      noise(t, 0.055, v * 0.48, out, { type: 'bandpass', freq: 2600, q: 1.6, sweepTo: 1100 });
      bell(t + 0.01, 1318.51, v * 0.42, out, 0.16);
      return 0.18;
    },
    armorBreak(t, v, out) {
      // 纸甲碎裂：撕纸脆裂 + 破壳梆击
      noise(t, 0.08, v * 0.58, out, { type: 'highpass', freq: 2400, q: 1.2, sweepTo: 4200 });
      voices.woodblock(t + 0.015, v * 0.62, out, 1260);
      osc('triangle', 520, t, 0.07, v * 0.38, out, { a: 0.001, bend: 0.58 });
      return 0.12;
    },
    telegraph(t, v, out, kind = 'charge') {
      if (kind === 'boss') {
        voices.gong(t, v * 0.52, out, 146.83);
        voices.woodblock(t + 0.03, v * 0.68, out, 980);
        voices.woodblock(t + 0.10, v * 0.72, out, 1180);
        return 0.24;
      }
      if (kind === 'fuse') {
        noise(t, 0.06, v * 0.48, out, { type: 'highpass', freq: 3400, q: 1.8 });
        voices.woodblock(t + 0.02, v * 0.60, out, 1440);
        return 0.12;
      }
      // archer / charge：急促紧弦告警
      osc('triangle', 740, t, 0.08, v * 0.38, out, { a: 0.002, bend: 1.24 });
      voices.woodblock(t + 0.02, v * 0.52, out, 1120);
      return 0.12;
    },
    blessingPick(t, v, out, tier = 'auspicious') {
      voices.woodblock(t, v * 0.6, out, 980);
      voices.woodblock(t + 0.045, v * 0.65, out, 1140);
      osc('sine', tier === 'cursed' ? 220 : 880, t + 0.06, 0.13, v * 0.48, out, { a: 0.003, bend: tier === 'cursed' ? 0.78 : 1.12 });
      return 0.20;
    },
    warderSpawn(t, v, out) {
      osc('sine', 84, t, 0.22, v * 0.85, out, { a: 0.003, bend: 0.52 });
      osc('sawtooth', 440, t + 0.04, 0.18, v * 0.35, out, { a: 0.008, bend: 1.15 });
      return 0.25;
    },
    shieldBlock(t, v, out) {
      osc('triangle', 660, t, 0.10, v * 0.55, out, { a: 0.001, bend: 0.65 });
      noise(t, 0.07, v * 0.42, out, { type: 'highpass', freq: 2400, q: 2.2 });
      bell(t + 0.015, 1318.51, v * 0.45, out, 0.20);
      return 0.22;
    },
    bossPhase(t, v, out, phase = 2) {
      playCachedBuf(tangguBuffer(true), t, v * 0.62, out);
      voices.woodblock(t + 0.02, v * 0.72, out, 980);
      voices.woodblock(t + 0.09, v * 0.78, out, 1180);
      playCachedBuf(suonaBuffer(phase >= 3 ? 26 : 24, 0.32), t + 0.04, v * 0.55, out);
      voices.gong(t + 0.12, v * 0.55, out, phase >= 3 ? 131 : 147);
      return 0.55;
    },
    ultResonance(t, v, out, school = 'zhenhun') {
      if (school === 'daofa') {
        [7, 12, 19].forEach((s, i) => bell(t + 0.04 + i * 0.04, ROOT_HZ * 4 * Math.pow(2, s / 12), v * 0.45, out, 0.22));
      } else if (school === 'zhizha') {
        voices.woodblock(t + 0.03, v * 0.65, out, 1120);
        voices.woodblock(t + 0.08, v * 0.70, out, 1280);
        noise(t + 0.04, 0.08, v * 0.40, out, { type: 'highpass', freq: 2500, q: 1.2 });
      } else if (school === 'yangyan') {
        noise(t + 0.02, 0.12, v * 0.48, out, { freq: 760, q: 1.8, sweepTo: 1680 });
        bell(t + 0.04, 880, v * 0.45, out, 0.26);
      } else {
        voices.gong(t + 0.03, v * 0.55, out, 165);
        bell(t + 0.05, 1174.66, v * 0.45, out, 0.25);
      }
      return 0.30;
    },
    heal(t, v, out) {
      osc('sine', 587.33, t, 0.09, v * 0.45, out, { a: 0.004 });
      osc('sine', 880, t + 0.045, 0.11, v * 0.45, out, { a: 0.004 });
      return 0.16;
    },
    banish(t, v, out) {
      noise(t, 0.07, v * 0.55, out, { type: 'highpass', freq: 2700, q: 0.9 });
      osc('sine', 160, t + 0.02, 0.09, v * 0.5, out, { a: 0.001, bend: 0.5 });
      return 0.13;
    },
    allyDown(t, v, out) {
      osc('triangle', 165, t, 0.22, v * 0.65, out, { a: 0.003, bend: 0.58 });
      noise(t, 0.10, v * 0.32, out, { type: 'lowpass', freq: 540, q: 0.9 });
      return 0.24;
    },
    allyRevive(t, v, out) {
      [440, 587.33, 880].forEach((f, i) => bell(t + i * 0.045, f, v * 0.5, out, 0.24));
      return 0.34;
    },
    dash(t, v, out) {
      // 踏罡步瞬闪：急促裂帛风声 + 罡风上升滑音
      noise(t, 0.085, v * 0.62, out, { type: 'bandpass', freq: 1450, q: 1.5, sweepTo: 3200 });
      osc('triangle', 320, t, 0.09, v * 0.45, out, { a: 0.002, bend: 1.65 });
      return 0.11;
    },
    graze(t, v, out) {
      // 擦弹破煞：金石脆鸣 + 高频破空星火
      bell(t, 1567.98, v * 0.65, out, 0.16);
      osc('sine', 2349.32, t + 0.012, 0.08, v * 0.45, out, { a: 0.001, bend: 1.18 });
      return 0.17;
    },
    counterBreak(t, v, out, isBoss = false) {
      // 踏罡破招：脆木梆子截拍 + 堂鼓边击 + 五声亮钟破势
      voices.woodblock(t, v * 0.78, out, 1240);
      playCachedBuf(tangguBuffer(true), t, v * 0.46, out);
      bell(t + 0.018, isBoss ? 1318.51 : 1174.66, v * 0.72, out, 0.24);
      bell(t + 0.055, isBoss ? 1975.53 : 1760.0, v * 0.58, out, 0.28);
      return 0.34;
    },
    wardBroken(t, v, out) {
      // 破阵碎盾：高铃碎响 + 沉锣震荡
      bell(t, 1760.0, v * 0.68, out, 0.28);
      bell(t + 0.04, 1318.51, v * 0.56, out, 0.30);
      voices.gong(t + 0.03, v * 0.52, out, 165);
      return 0.55;
    },
    fusion(t, v, out) {
      // 阴阳合契·宗师超武降世：高亢唢呐破阵三连音 + 镇魂大锣 + 五音玉磬齐鸣
      playCachedBuf(suonaBuffer(19, 0.24), t, v * 0.55, out);
      playCachedBuf(suonaBuffer(24, 0.24), t + 0.11, v * 0.6, out);
      playCachedBuf(suonaBuffer(31, 0.52), t + 0.22, v * 0.72, out);
      voices.gong(t + 0.18, v * 0.72, out, 110);
      [0, 4, 7, 12, 16].forEach((s, i) => {
        bell(t + 0.04 + i * 0.055, ROOT_HZ * 4 * Math.pow(2, s / 12), v * 0.42, out, 0.85);
      });
      return 2.6;
    },
    hazardBell(t, v, out) {
      // 招魂铜铃：双层青铜清铃 + 疾步高音泛音回荡
      bell(t, 880, v * 0.7, out, 0.55);
      bell(t + 0.06, 1318.51, v * 0.58, out, 0.50);
      bell(t + 0.12, 1760, v * 0.48, out, 0.45);
      bell(t + 0.18, 2349.32, v * 0.32, out, 0.38);
      return 0.66;
    },
    hazardBarrel(t, v, out, chainArg = 0) {
      // 爆竹火桶：浑厚火药轰鸣 + 连珠爆竹脆裂（连环引爆音高递升）
      const ch = Math.max(0, Math.min(3, Math.floor(Number(chainArg) || 0)));
      const mul = 1 + ch * 0.14;
      osc('sine', 124 * mul, t, 0.22, v * Math.min(1.15, 0.9 + ch * 0.08), out, { a: 0.002, bend: 0.32 });
      noise(t, 0.19, v * 0.82, out, { type: 'lowpass', freq: Math.min(2600, 1450 * mul), q: 0.9, sweepTo: 190 });
      const crackTimes = ch >= 1 ? [0.02, 0.05, 0.08, 0.115] : [0.02, 0.055, 0.09];
      crackTimes.forEach((dt, idx) => {
        noise(t + dt, 0.045, v * (0.58 - idx * 0.07), out, { type: 'highpass', freq: Math.min(4800, 3100 * mul), q: 1.3 });
      });
      if (ch >= 1) bell(t + 0.03, 587.33 * mul, v * 0.36, out, 0.24);
      return 0.28;
    },
    hazardSeal(t, v, out) {
      // 定魂敕符桩：雷符叱咤 + 镇煞低鸣
      noise(t, 0.08, v * 0.58, out, { type: 'bandpass', freq: 2400, q: 1.8, sweepTo: 920 });
      osc('sawtooth', 220, t, 0.14, v * 0.45, out, { a: 0.002, bend: 0.55 });
      bell(t + 0.02, 1174.66, v * 0.52, out, 0.28);
      return 0.3;
    },
    comboTierUp(t, v, out, tierArg = 1) {
      // 连斩破煞升阶：脆亮梆子定拍 + 阶梯上行五声铜铃
      const tier = Math.max(1, Math.min(5, Math.floor(Number(tierArg) || 1)));
      const semi = PENTA[(tier - 1) % PENTA.length] + (tier >= 4 ? 12 : 0);
      const f0 = 587.33 * Math.pow(2, semi / 12);
      voices.woodblock(t, v * 0.72, out, 860 + tier * 55);
      bell(t + 0.02, f0, v * 0.55, out, 0.32);
      bell(t + 0.075, f0 * 1.5, v * 0.45, out, 0.36);
      return 0.44;
    },
  };

  function canPlay() {
    return ctx && ctx.state === 'running' && suspendReasons.size === 0;
  }

  function play(name, opts = {}) {
    if (!enabled.sfx || !canPlay()) return false;
    if (typeof name !== 'string' || !Object.hasOwn(SFX, name) || !Object.hasOwn(voices, name)) return false;
    const volMul = opts?.volume ?? 1;
    if (typeof volMul !== 'number' || !Number.isFinite(volMul) || volMul <= 0) return false;
    const spec = SFX[name];
    const fn = voices[name];
    pruneVoices();
    const now = ctx.currentTime;
    const last = lastPlay.get(name) ?? -Infinity;
    if (now - last < spec.gap) return false;
    if (activeVoices >= MAX_VOICES && name !== 'boss' && name !== 'dawn' && name !== 'gong' && name !== 'fusion') return false;
    lastPlay.set(name, now);
    const v = Math.min(4, spec.vol * volMul);
    const voiceArg = opts?.comboStep !== undefined ? opts.comboStep : opts?.arg;
    const rawDur = fn(now + 0.005, v, sfxBus, voiceArg);
    const dur = typeof rawDur === 'number' && Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 0.2;
    voiceStart(dur);
    return true;
  }

  let bossActive = false;
  let endlessActive = false;
  let musicComboTier = 0;

  // ───────── 局内事件 → 音效与多轨配乐切换 ─────────
  function onEvents(events) {
    if (!events || !events.length) return;
    for (const e of events) {
      if (!e || typeof e !== 'object') continue;
      if (e.type === 'bossSpawn') bossActive = true;
      else if (e.type === 'bossKill' || e.type === 'bossDefeated') bossActive = false;
      else if (e.type === 'dawn') { bossActive = false; endlessActive = false; musicComboTier = 0; }
      else if (e.type === 'endlessStart') endlessActive = true;
      else if (e.type === 'comboTierUp' && Number.isFinite(e.tier)) musicComboTier = Math.max(0, Math.min(5, e.tier | 0));
      else if ((e.type === 'watch' || e.type === 'watchChange') && Number.isFinite(e.watch)) setWatch(e.watch);
    }
    if (!enabled.sfx || !canPlay()) return;
    let hits = 0, crits = 0, kills = 0, xp = 0;
    let bestComboStep = -1;
    for (const e of events) {
      if (!e || typeof e !== 'object') continue;
      switch (e.type) {
        case 'hit': if (e.crit) crits++; else hits++; break;
        case 'kill': kills++; if (e.elite || e.boss) play('woodblock'); break;
        case 'pickup':
          if (e.kind === 'coin') play('coin');
          else if (e.kind === 'xp') {
            xp++;
            if (Number.isFinite(e.comboStep)) bestComboStep = Math.max(bestComboStep, e.comboStep);
          } else play('levelup', { volume: 0.5 });
          break;
        case 'fire': {
          const wid = typeof e.weaponId === 'string' && e.weaponId ? e.weaponId : 'gong';
          const key = 'fire_' + wid;
          if (Object.hasOwn(SFX, key)) play(key, { arg: !!e.evolved });
          else play('gongSmall');
          break;
        }
        case 'dash':
          play('dash');
          break;
        case 'graze':
          play('graze');
          break;
        case 'counterBreak':
          play('counterBreak', { arg: !!e.boss });
          break;
        case 'armorBreak':
          play('armorBreak');
          break;
        case 'wardBroken':
          play('wardBroken');
          break;
        case 'telegraph':
          play('telegraph', { arg: e.kind });
          break;
        case 'harmonyUp':
          play('harmonyUp');
          break;
        case 'harmonyBurst':
          play('harmonyBurst');
          break;
        case 'comboTierUp':
          play('comboTierUp', { arg: e.tier || 1 });
          break;
        case 'fusion':
          play('fusion');
          break;
        case 'hazardBell':
          play('hazardBell');
          break;
        case 'hazardBarrel':
          play('hazardBarrel', { arg: e.chain || 0 });
          break;
        case 'hazardBonus':
          play('coin');
          break;
        case 'hazardSeal':
          play('hazardSeal');
          break;
        case 'explosion':
          if (e.explosionKind === 'hazardBarrel') play('hazardBarrel');
          else play('explosion', { arg: !!e.evolved });
          break;
        case 'wave':
          play('wave', { arg: e.pattern });
          break;
        case 'shrineActivate':
          play('shrineActivate', { arg: e.kind });
          break;
        case 'synergyUp':
          play('synergyUp', { arg: e.tier });
          break;
        case 'blessingPick':
          play('blessingPick', { arg: e.tier });
          break;
        case 'warderSpawn':
          play('warderSpawn');
          break;
        case 'shieldBlock':
          play('shieldBlock');
          break;
        case 'bossPhase':
          play('bossPhase', { arg: e.phase || 2 });
          break;
        case 'ultResonance':
          play('ultResonance', { arg: e.school || 'zhenhun' });
          break;
        case 'heal':
          play('heal');
          break;
        case 'banish':
          play('banish');
          break;
        case 'ult': play('gong', { volume: 1 }); break;
        case 'levelup': play('levelup'); break;
        case 'watch':
        case 'watchChange':
          if (Number.isFinite(e.watch) && e.watch >= 2 && e.watch <= 5) {
            play('watch', { arg: e.watch });
          }
          break;
        case 'bossSpawn': play('boss'); break;
        case 'bossKill':
        case 'bossDefeated': play('gong'); break;
        case 'evolve': play('evolve'); break;
        case 'propBreak': play('paper', { volume: 1.3 }); break;
        case 'dawn': setWatch(6); play('dawn'); break;
        case 'allyDown':
        case 'allyDowned':
          play('allyDown');
          break;
        case 'allyRevive':
        case 'coopRevive':
          play('allyRevive');
          break;
        case 'revive':
          if (e.source === 'coop') play('allyRevive');
          else play('evolve');
          break;
        case 'playerHurt': play('hurt'); break;
        case 'watchEventStart': play('gongSmall'); break;
        case 'watchEventEnd': play(e.ok ? 'evolve' : 'woodblock'); break;
        default: break;
      }
    }
    if (crits) play('crit');
    else if (hits) play('hit', { volume: Math.min(1, 0.6 + hits * 0.1) });
    if (kills) play('paper', { volume: Math.min(1.2, 0.7 + kills * 0.1) });
    if (xp) {
      const now = ctx ? ctx.currentTime : 0;
      if (bestComboStep >= 0) {
        xpComboStep = Math.min(PENTA_COMBO_SEMITONES.length - 1, bestComboStep);
      } else {
        xpComboStep = (now - lastXpPickupAt <= 0.85)
          ? Math.min(PENTA_COMBO_SEMITONES.length - 1, xpComboStep + 1)
          : 0;
      }
      lastXpPickupAt = now;
      play('pickup', { comboStep: xpComboStep });
    }
  }

  // ───────── 背景乐：多轨民俗配器缓存与五态编曲调度 ─────────
  function makeAudioBuf(data) {
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
    if (b.copyToChannel) b.copyToChannel(data, 0);
    else b.getChannelData(0).set(data);
    return b;
  }

  function pluckBuffer(semi) {
    const key = semi;
    let b = pluckCache.get(key);
    if (b) return b;
    const f = ROOT_HZ * Math.pow(2, semi / 12);
    const data = renderPluck(ctx.sampleRate, f, semi < 0 ? 2.6 : 1.9, semi > 12 ? 0.68 : 0.46);
    b = makeAudioBuf(data);
    pluckCache.set(key, b);
    return b;
  }

  function suonaBuffer(semi, durSec = 0.36) {
    const bucket = durSec > 0.4 ? 'L' : 'S';
    const key = `${semi}_${bucket}`;
    let b = suonaCache.get(key);
    if (b) return b;
    const f = ROOT_HZ * Math.pow(2, semi / 12);
    const data = renderSuona(ctx.sampleRate, f, bucket === 'L' ? 0.52 : 0.28);
    b = makeAudioBuf(data);
    suonaCache.set(key, b);
    return b;
  }

  function xiaoBuffer(semi) {
    let b = xiaoCache.get(semi);
    if (b) return b;
    const f = ROOT_HZ * Math.pow(2, semi / 12);
    const data = renderXiao(ctx.sampleRate, f, 0.82);
    b = makeAudioBuf(data);
    xiaoCache.set(semi, b);
    return b;
  }

  function tangguBuffer(accent = false) {
    const key = accent ? 2 : 1;
    let b = tangguCache.get(key);
    if (b) return b;
    b = makeAudioBuf(renderTanggu(ctx.sampleRate, accent));
    tangguCache.set(key, b);
    return b;
  }

  function bangziBuffer(high = false) {
    const key = high ? 2 : 1;
    let b = bangziCache.get(key);
    if (b) return b;
    b = makeAudioBuf(renderBangzi(ctx.sampleRate, high));
    bangziCache.set(key, b);
    return b;
  }

  function playCachedBuf(buf, t, vol, dest = musicBus, rate = 1) {
    if (!buf || !Number.isFinite(vol) || vol <= 0) return;
    const startT = Math.max(0, Number.isFinite(t) ? t : 0);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = Number.isFinite(rate) && rate > 0 ? rate : 1;
    const g = ctx.createGain();
    g.gain.value = vol;
    s.connect(g);
    g.connect(dest);
    s.start(startT);
  }

  function pluck(t, semi, vol) {
    const startT = Math.max(0, Number.isFinite(t) ? t : 0);
    const s = ctx.createBufferSource();
    s.buffer = pluckBuffer(semi);
    s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.003;
    const g = ctx.createGain();
    g.gain.value = vol;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = semi < 0 ? 1800 : 2800;
    s.connect(f); f.connect(g); g.connect(musicBus);
    s.start(startT);
  }

  function currentScoreKey() {
    return selectFolkScoreKey({
      musicMode,
      watch,
      bossActive,
      endless: endlessActive,
    });
  }

  function schedule() {
    if (!ctx || musicMode === 'off' || !enabled.music || !canPlay()) return;
    const ahead = 0.4;
    if (nextNoteT < ctx.currentTime) nextNoteT = ctx.currentTime + 0.05;
    while (nextNoteT < ctx.currentTime + ahead) {
      const key = currentScoreKey();
      if (key !== lastScoreKey) {
        lastScoreKey = key;
        step = 0;
      }
      const score = FOLK_SCORES[key] || FOLK_SCORES.menu;
      const idx = step % 32;
      const nextIdx = (step + 1) % 32;
      const t = Math.max(0, nextNoteT);

      // 1. 低音古琴沉弦
      const bassNote = score.bass?.[idx];
      if (bassNote != null) pluck(t, bassNote, key === 'boss' ? 0.48 : 0.44);

      // 2. 琵琶 / 古琴主织体拨弦（高连斩狂潮叠加高八度清泛音）
      const pluckNote = score.pluck?.[idx];
      if (pluckNote != null) {
        pluck(t + 0.004, pluckNote, key === 'boss' ? 0.34 : 0.38);
        if (musicMode === 'run' && musicComboTier >= 3 && idx % 4 === 0) {
          pluck(t + 0.006, pluckNote + 12, 0.16);
        }
      }

      // 3. 洞箫气韵长音（更房 / 夜巡 / 破晓）
      const xiaoNote = score.xiao?.[idx];
      if (xiaoNote != null) {
        playCachedBuf(xiaoBuffer(xiaoNote), t + 0.008, key === 'menu' ? 0.36 : 0.32, musicBus);
      }

      // 4. 唢呐高燃主旋律（夜主战歌 / 无尽血战 / 四五更惊鸣）
      const suonaNote = score.suona?.[idx];
      if (suonaNote != null) {
        const held = score.suona?.[nextIdx] == null;
        playCachedBuf(
          suonaBuffer(suonaNote, held ? 0.48 : 0.26),
          t + 0.003,
          key === 'boss' ? 0.56 : 0.34,
          musicBus,
        );
      }

      // 5. 堂鼓战阵与打更梆子（每四小节尾拍自动加花滚奏过门）
      const phraseBar = Math.floor(step / 32) % 4;
      const inTurnaround = phraseBar === 3 && idx >= 24 && (key === 'watch_early' || key === 'watch_late' || key === 'boss');
      const drumHit = score.drum?.[idx] || 0;
      if (drumHit > 0) {
        playCachedBuf(
          tangguBuffer(drumHit >= 2),
          t,
          drumHit >= 2 ? (key === 'boss' ? 0.62 : 0.46) : 0.30,
          musicBus,
        );
      } else if (inTurnaround && (idx === 28 || idx === 30)) {
        playCachedBuf(tangguBuffer(idx === 30), t, idx === 30 ? 0.40 : 0.26, musicBus);
      }
      const bangziHit = score.bangzi?.[idx] || 0;
      if (bangziHit > 0) {
        playCachedBuf(
          bangziBuffer(bangziHit >= 2),
          t + 0.002,
          key === 'menu' ? 0.20 : 0.28,
          musicBus,
        );
      } else if (inTurnaround && idx % 2 === 0) {
        playCachedBuf(bangziBuffer(idx >= 28), t + 0.002, 0.22, musicBus);
      }

      // 针对五更催紧微调拍速（三更比一更略紧，五更比四更更急）
      let stepMul = 1;
      if (key === 'watch_early' && watch === 3) stepMul = 0.90;
      else if (key === 'watch_late' && watch === 5) stepMul = 0.90;
      const swing = score.swing || 0;
      const swingFactor = step % 2 === 0 ? 1 + swing : 1 - swing;
      nextNoteT += score.stepSec * stepMul * swingFactor;
      step++;
    }
  }

  function startScheduler() {
    if (schedTimer) return;
    schedTimer = setInterval(schedule, 100);
    if (schedTimer && typeof schedTimer.unref === 'function') schedTimer.unref();
  }

  // ───────── 生命周期 ─────────
  function unlock() {
    if (!ensureCtx()) return false;
    if (ctx.state === 'suspended' && suspendReasons.size === 0) ctx.resume().catch(() => {});
    try {
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050);
      s.connect(ctx.destination);
      s.start(0);
    } catch {}
    startScheduler();
    return true;
  }

  function applyGains() {
    if (!ctx) return;
    const t = ctx.currentTime;
    sfxBus.gain.setTargetAtTime(enabled.sfx ? 1 : 0, t, 0.03);
    musicBus.gain.setTargetAtTime(enabled.music ? 0.24 : 0, t, 0.2);
  }

  function setEnabled(next = {}) {
    enabled = { ...enabled, ...next };
    applyGains();
  }

  function setWatch(n) {
    watch = Math.max(0, Math.min(6, n | 0));
    if (watch <= 1 || watch >= 6) bossActive = false;
  }
  function setBossMusic(active) { bossActive = Boolean(active); }
  function setEndlessMusic(active) { endlessActive = Boolean(active); }
  function setMusicMode(mode) {
    musicMode = mode;
    if (mode === 'run' && !watch) watch = 1;
    if (mode !== 'run') {
      bossActive = false;
      endlessActive = false;
      musicComboTier = 0;
      if (mode === 'menu') watch = 0;
    }
  }

  function suspend(reason = 'user') {
    suspendReasons.add(reason);
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }
  function resume(reason = 'user') {
    suspendReasons.delete(reason);
    if (reason === 'all') suspendReasons.clear();
    if (ctx && suspendReasons.size === 0 && ctx.state !== 'running') ctx.resume().catch(() => {});
    nextNoteT = 0;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspend('hidden'); else resume('hidden');
    });
    const first = () => {
      unlock();
      window.removeEventListener('pointerdown', first, true);
      window.removeEventListener('keydown', first, true);
    };
    window.addEventListener('pointerdown', first, true);
    window.addEventListener('keydown', first, true);
  }

  return {
    unlock, play, onEvents, setWatch, setBossMusic, setEndlessMusic, setEnabled, suspend, resume, setMusicMode,
    get bossMusic() { return bossActive; },
    get endlessMusic() { return endlessActive; },
    get scoreKey() { return currentScoreKey(); },
    get state() { return ctx ? ctx.state : 'none'; },
  };
}
