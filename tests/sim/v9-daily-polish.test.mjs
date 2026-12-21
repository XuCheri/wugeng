import test from 'node:test';
import assert from 'node:assert/strict';

import { createRun, stepRun, endRun, DT } from '../../src/sim/run.js';
import { COUNTER_BREAK, WEAPONS } from '../../src/sim/balance.js';
import { spawnEnemy } from '../../src/sim/enemies.js';
import { spawnBoss } from '../../src/sim/bosses.js';
import { damageEnemy } from '../../src/sim/combat.js';
import { addOrUpgradeWeapon } from '../../src/sim/weapons.js';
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
  const canvas = {
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    getContext: () => ctx,
  };
  ctx.canvas = canvas;
  return canvas;
}

test('踏罡破招：瞬闪打断蓄力敌并赐破绽易伤、攒气、续连斩与不重复触发', () => {
  const run = createRun({ seed: 20261222, heroId: 'zhou' });
  run.weapons = []; // 避免武器干扰伤害观测
  const mob = spawnEnemy(run, 'archer_ghost', run.player.x + 28, run.player.y, { fixedHp: 500 });
  mob.state = 'aim';
  mob.stateT = 0.7;
  mob.telegraphLen = 200;
  mob.telegraphWidth = 14;
  mob.telegraphProgress = 0.4;

  run.stats.combo = 12;
  run.stats.comboT = 0.5;
  const ult0 = run.player.ult;

  stepRun(run, { moveX: 1, moveY: 0, dash: true }, DT);
  assert.equal(run.stats.counters, 1, '应触发 1 次踏罡破招');
  assert.equal(mob.state, 'move', '普通蓄力敌应被打断回常规移动态');
  assert.equal(mob.telegraphProgress, 0, '破招后预警走廊应清空');
  assert.ok(mob.stunT >= COUNTER_BREAK.stunDur - 0.1, '破招应附带定身');
  assert.ok(mob.vulnT >= COUNTER_BREAK.vulnDur - 0.1, '破招应附带易伤');
  assert.ok(mob.hp < 500, '破招应造成反击伤害');
  assert.ok(run.player.ult > ult0, '破招应额外攒大招气');
  assert.ok(run.stats.comboT > 1.5, '破招应延长连斩剩余时长');
  assert.ok(run.events.some((ev) => ev.type === 'counterBreak' && !ev.boss));

  // 下一帧仍在 dashT 内，同一敌人不应在冷却期内重复触发破招
  mob.state = 'aim';
  stepRun(run, { moveX: 1, moveY: 0 }, DT);
  assert.equal(run.stats.counters, 1, '同一敌人破招冷却内不得重复触发');

  const sum = endRun(run);
  assert.equal(sum.counters, 1);
});

test('踏罡破招对蓄力夜主触发破绽与增伤且不破坏夜主AI，蓄力破绽命中 +15% 伤害', () => {
  const run = createRun({ seed: 20261223, heroId: 'zhou' });
  run.weapons = [];
  run.mods.critChance = 0;

  const normalE = spawnEnemy(run, 'lanternghost', 320, 0, { fixedHp: 1000 });
  const windupE = spawnEnemy(run, 'archer_ghost', 360, 0, { fixedHp: 1000 });
  windupE.state = 'aim';
  const dNormal = damageEnemy(run, normalE, 100, 'gong');
  const dWindup = damageEnemy(run, windupE, 100, 'gong');
  assert.ok(dWindup > dNormal, `蓄力目标应受破绽增伤: ${dWindup} > ${dNormal}`);

  const boss = spawnBoss(run, 'horse');
  boss.x = run.player.x + 30;
  boss.y = run.player.y;
  boss.state = 'windup';
  boss.stateT = 0.8;
  boss.telegraphProgress = 0.5;
  stepRun(run, { moveX: 1, moveY: 0, dash: true }, DT);
  assert.equal(run.stats.counters, 1);
  assert.ok(boss.vulnT > 2, '夜主破招应附带易伤破绽');
  assert.ok(run.events.some((ev) => ev.type === 'counterBreak' && ev.boss === true));
});

test('弱势兵刃重塑：墨笔未开光自动索敌近身威胁、灯笼初始双灯绕体护身', () => {
  const rBrush = createRun({ seed: 20261224, heroId: 'zhou', startWeapon: 'brush' });
  rBrush.player.facingX = -1; // 玩家向左走位风筝
  rBrush.player.facingY = 0;
  const foeBehind = spawnEnemy(rBrush, 'paperkid', rBrush.player.x + 65, rBrush.player.y, { fixedHp: 500 });
  rBrush.weapons[0].cd = 0;
  stepRun(rBrush, { moveX: -1, moveY: 0 }, DT);
  assert.ok(foeBehind.hp < 500, '未开光墨笔应自动朝近身威胁方向挥毫，不因背对风筝打空');

  const rLantern = createRun({ seed: 20261225, heroId: 'zhou', startWeapon: 'lantern' });
  assert.deepEqual(WEAPONS.lantern.count.slice(0, 2), [2, 2]);
  assert.equal(WEAPONS.lantern.evo.tick, 0.25);
  stepRun(rLantern, {}, DT);
  const lanterns = rLantern.projectiles.filter((p) => p.kind === 'lantern');
  assert.equal(lanterns.length, 2, '灯笼一级起手应有 2 盏绕体护身');
});

test('破招/破盾音效合成与阶段HUD/危局角印渲染在无DOM环境下零异常', () => {
  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = makeMockAudioContext();
  try {
    const audio = createAudio();
    assert.equal(audio.unlock(), true);
    assert.equal(audio.play('counterBreak', { arg: true }), true);
    assert.equal(audio.play('wardBroken'), true);
    audio.onEvents([
      { type: 'comboTierUp', tier: 4 },
      { type: 'counterBreak', boss: true },
      { type: 'wardBroken' },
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
    const canvas = makeMockCanvas();
    const renderer = createRenderer(canvas, { lowQuality: false });
    const run = createRun({ seed: 20261226, heroId: 'zhou' });
    addOrUpgradeWeapon(run, 'lantern');
    run.player.hp = 20; // 低血触发朱砂危局角印
    const boss = spawnBoss(run, 'youshen', { final: true });
    boss.phase = 3;
    boss.state = 'windup';
    boss.telegraphProgress = 0.6;
    renderer.consumeEvents([{ type: 'counterBreak', x: boss.x, y: boss.y, boss: true }]);
    for (const w of [1, 3, 5, 6]) {
      run.watch = w;
      renderer.render(run, 1, 1 / 60, { shake: true, dmgText: 'all' });
    }
  } finally {
    if (prevOC === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prevOC;
  }
});
