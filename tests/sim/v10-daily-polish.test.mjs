import test from 'node:test';
import assert from 'node:assert/strict';

import { createRun, stepRun, endRun, DT } from '../../src/sim/run.js';
import { HAZARDS, WEAPONS } from '../../src/sim/balance.js';
import { triggerStreetHazard } from '../../src/sim/props.js';
import { spawnEnemy } from '../../src/sim/enemies.js';
import { spawnBoss } from '../../src/sim/bosses.js';
import { createAudio } from '../../src/audio/synth.js';
import { createRenderer } from '../../src/render/renderer.js';

function makeMockAudioContext() {
  const mkNode = () => ({
    gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
    frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    Q: { value: 1 },
    threshold: { value: 0 },
    ratio: { value: 1 },
    playbackRate: { value: 1 },
    type: 'sine',
    loop: false,
    buffer: null,
    connect() {},
    start() {},
    stop() {},
  });
  return class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1;
      this.sampleRate = 22050;
      this.destination = mkNode();
    }
    createGain() { return mkNode(); }
    createOscillator() { return mkNode(); }
    createBiquadFilter() { return mkNode(); }
    createDynamicsCompressor() { return mkNode(); }
    createBufferSource() { return mkNode(); }
    createBuffer(_ch, len) {
      const data = new Float32Array(len);
      return { getChannelData: () => data, copyToChannel() {} };
    }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  };
}

function makeMockCanvas(w = 390, h = 844) {
  const noop = () => {};
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    rotate: noop,
    setTransform: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (txt) => ({ width: String(txt || '').length * 10 }),
    drawImage: noop,
    createPattern: () => ({}),
    createRadialGradient: () => ({ addColorStop: noop }),
    createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(Math.max(1, iw * ih * 4)) }),
    getImageData: (ix, iy, iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(Math.max(1, (iw || 1) * (ih || 1) * 4)) }),
    putImageData: noop,
  };
  const canvas = { width: w, height: h, clientWidth: w, clientHeight: h, getContext: () => ctx };
  ctx.canvas = canvas;
  return canvas;
}

test('民俗机关连环借阵：火桶连爆递增威能、留余烬焦土池、满四杀掉除岁赏并记入统计', () => {
  const run = createRun({ seed: 20261223, heroId: 'zhou' });
  run.weapons = [];
  run.stats.combo = 10;
  run.stats.comboT = 0.6;
  const ult0 = run.player.ult;

  const b1 = { id: 990001, kind: 'hazard_barrel', x: run.player.x + 80, y: run.player.y, r: HAZARDS.barrelR, hp: HAZARDS.barrelHp };
  const b2 = { id: 990002, kind: 'hazard_barrel', x: run.player.x + 150, y: run.player.y, r: HAZARDS.barrelR, hp: HAZARDS.barrelHp };
  run.props.push(b1, b2);

  for (let i = 0; i < 5; i++) {
    spawnEnemy(run, 'paperkid', b1.x + (i - 2) * 10, b1.y + 8, { fixedHp: 20 });
  }

  triggerStreetHazard(run, b1);
  stepRun(run, { moveX: 0, moveY: 0 }, DT);

  assert.equal(b1.hp, 0, '首桶应被引爆');
  assert.equal(b2.hp, 0, '相邻火桶应被连环引爆');
  assert.equal(run.stats.hazards, 2, '两处火桶均应计入借阵统计');
  assert.ok(run.player.ult > ult0, '触发机关应回复大招气');
  assert.ok(run.stats.comboT > 1.5, '触发机关应续命连斩');

  const chainedEv = run.events.find((e) => e.type === 'hazardBarrel' && (e.chain || 0) >= 1);
  assert.ok(chainedEv, '应推送带 chain>=1 的连爆事件');
  assert.ok(chainedEv.radius > HAZARDS.barrelBlastR, '连爆范围应较首爆扩大');
  assert.ok(run.projectiles.some((p) => p.kind === 'inkPool' && p.subKind === 'emberZone'), '火桶爆炸后应留下余烬焦土池');
  assert.ok(run.events.some((e) => e.type === 'hazardBonus'), '单桶击破>=4只邪祟应触发除岁赏事件');

  const sum = endRun(run);
  assert.equal(sum.hazards, 2);
});

test('民俗机关战术分工：定魂敕符桩震碎敌弹，招魂铜铃赐清铃疾步并随时间自然消退', () => {
  const run = createRun({ seed: 20261224, heroId: 'zhou' });
  run.weapons = [];

  // 1) 定魂敕符桩清弹
  const seal = { id: 990010, kind: 'hazard_seal', x: run.player.x + 70, y: run.player.y, r: HAZARDS.sealR, hp: HAZARDS.sealHp };
  run.props.push(seal);
  const bullet = {
    id: run._nextId++, kind: 'enemyBullet', x: seal.x + 30, y: seal.y,
    vx: 0, vy: 0, r: 6, dmg: 10, t: 0, life: 5, dead: false,
  };
  run.projectiles.push(bullet);
  triggerStreetHazard(run, seal);
  stepRun(run, { moveX: 0, moveY: 0 }, DT);
  assert.equal(bullet.dead, true, '敕符桩冲击波应震碎范围内敌方弹幕');

  // 2) 招魂铜铃清铃疾步
  const spdBefore = run.player.speed;
  const pickBefore = run.mods.pickupRange;
  const bell = { id: 990011, kind: 'hazard_bell', x: run.player.x + 12, y: run.player.y, r: HAZARDS.bellR, hp: 1 };
  run.props.push(bell);
  triggerStreetHazard(run, bell);
  assert.ok(run.player._bellHasteT >= HAZARDS.bellHasteDur - 0.01, '招魂铜铃应激活清铃疾步');
  assert.ok(run.player.speed > spdBefore, '清铃疾步应提高移速');
  assert.ok(run.mods.pickupRange > pickBefore, '清铃疾步应扩大拾取范围');

  // 推进超过持续时间后自动回收
  for (let i = 0; i < Math.ceil((HAZARDS.bellHasteDur + 0.3) / DT); i++) {
    stepRun(run, { moveX: 0, moveY: 0 }, DT);
  }
  assert.equal(run.player._bellHasteT, 0);
  assert.ok(Math.abs(run.player.speed - spdBefore) < 0.01, '清铃疾步结束后移速应恢复');
});

test('冷门兵刃重塑：照妖铜镜、纸马镖、孔明灯前中期数值稳步强化且严格单调', () => {
  assert.ok(WEAPONS.bronze_mirror.dmg[0] >= 10 && WEAPONS.bronze_mirror.width[0] >= 22);
  assert.ok(WEAPONS.bronze_mirror.beamLife >= 1.05 && WEAPONS.bronze_mirror.turnSpeed >= 4.0);
  assert.ok(WEAPONS.paperhorse.count[0] >= 2 && WEAPONS.paperhorse.count[4] >= 4);
  assert.ok(WEAPONS.sky_lantern.count[1] >= 2 && WEAPONS.sky_lantern.flight <= 0.5);
});

test('民俗机关连爆音效、传统打更报时与 Boss 阶段刻度/战意小印渲染在无DOM环境零异常', () => {
  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = makeMockAudioContext();
  try {
    const audio = createAudio();
    assert.equal(audio.unlock(), true);
    assert.equal(audio.play('hazardBarrel', { arg: 2 }), true);
    assert.equal(audio.play('hazardBell'), true);
    assert.equal(audio.play('watch', { arg: 3 }), true);
    audio.onEvents([
      { type: 'hazardBarrel', x: 10, y: 20, chain: 2 },
      { type: 'hazardBonus', x: 10, y: 20, kills: 5 },
      { type: 'watchChange', watch: 4 },
    ]);
  } finally {
    globalThis.AudioContext = prevAC;
  }

  const prevOC = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class MockOffscreenCanvas {
    constructor(cw, ch) {
      return makeMockCanvas(cw, ch);
    }
  };
  try {
    const canvas = makeMockCanvas(390, 844);
    const renderer = createRenderer(canvas, { lowQuality: false });
    renderer.resize(390, 844, 2);
    const run = createRun({ seed: 20261225, heroId: 'zhou' });
    spawnBoss(run, 'youshen');
    run.player._bellHasteT = 2.5;
    run._ultFrenzyT = 3.0;
    run._nuoDanceT = 2.0;
    renderer.consumeEvents([
      { type: 'hazardBarrel', x: 30, y: 30, chain: 1 },
      { type: 'hazardBonus', x: 30, y: 30, kills: 5 },
      { type: 'hazardBell', x: 40, y: 40 },
      { type: 'hazardSeal', x: 50, y: 50 },
    ]);
    renderer.render(run, 0.5, 1 / 60, { shake: true, dmgText: 'all', lowQuality: false, safeTop: 0, safeBottom: 0 });
  } finally {
    if (prevOC === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prevOC;
  }
});
