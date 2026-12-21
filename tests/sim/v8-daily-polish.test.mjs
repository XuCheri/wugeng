import test from 'node:test';
import assert from 'node:assert/strict';

import { createRun, stepRun, endRun, DT } from '../../src/sim/run.js';
import { COMBO_CONFIG, COMBO_TIERS, comboTierFor, comboTierIndex, PLAYER_BASE } from '../../src/sim/balance.js';
import { spawnEnemy } from '../../src/sim/enemies.js';
import { killEnemy } from '../../src/sim/combat.js';
import { hurtPlayer } from '../../src/sim/player.js';
import { applyWeaponFusion } from '../../src/sim/fusions.js';
import { createInput } from '../../src/input.js';
import { createAudio } from '../../src/audio/synth.js';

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

test('连斩破煞五阶增益、升阶气浪事件、受击平滑衰减与归零回收', () => {
  assert.equal(COMBO_TIERS.length, 5);
  assert.equal(comboTierIndex(0), 0);
  assert.equal(comboTierIndex(14), 0);
  assert.equal(comboTierIndex(15), 1);
  assert.equal(comboTierFor(40).name, '斩祟');
  assert.equal(comboTierFor(250).name, '天师降世');

  const run = createRun({ seed: 20261221, heroId: 'zhou' });
  const baseSpeed = run.player.speed;
  const baseDmgPct = run.mods.dmgPct;
  const basePickup = run.mods.pickupRange;

  // 击杀 40 只直抵二阶「斩祟」
  const tierEvents = [];
  for (let i = 0; i < 40; i++) {
    const e = spawnEnemy(run, 'paperkid', 260 + i, 0);
    killEnemy(run, e);
    for (const ev of run.events) {
      if (ev.type === 'comboTierUp') tierEvents.push(ev);
    }
    run.events.length = 0;
  }

  assert.equal(run.stats.combo, 40);
  assert.equal(run.stats.comboTier, 2);
  assert.equal(tierEvents.length, 2, '15 斩与 40 斩应各触发 1 次 comboTierUp');
  assert.equal(tierEvents[0].name, '破邪');
  assert.equal(tierEvents[1].name, '斩祟');
  assert.ok(run.player.speed > baseSpeed * 1.05, '二阶连斩应带来移速增益');
  assert.ok(run.mods.dmgPct > baseDmgPct + 0.05, '二阶连斩应带来伤害增益');
  assert.ok(run.mods.pickupRange > basePickup * 1.15, '二阶连斩应扩大拾取半径');
  assert.ok(run._scheduled.some((s) => s.type === 'comboBurst'), '升阶应排入破煞气浪');

  // 受击保留 65% 连斩（40 -> 26，降为一阶破邪而非瞬间归零）
  run.player.invulnT = 0;
  hurtPlayer(run, 10);
  assert.equal(run.stats.combo, Math.floor(40 * COMBO_CONFIG.hurtKeepRatio));
  assert.equal(run.stats.comboTier, 1);
  assert.equal(run.stats.maxCombo, 40);

  // 超过连斩持续时间后归零，且所有连斩加成干净回收
  run.enemies.length = 0;
  run.stats.comboT = 0.05;
  stepRun(run, {}, 0.1);
  assert.equal(run.stats.combo, 0);
  assert.equal(run.stats.comboTier, 0);
  assert.ok(Math.abs(run.player.speed - baseSpeed) < 0.01);
  assert.ok(Math.abs(run.mods.dmgPct - baseDmgPct) < 1e-6);
});

test('踏罡步瞬闪与擦弹破煞可延长连斩时间，并记入结算统计与合契计数', () => {
  const run = createRun({ seed: 20261222, heroId: 'zhou' });
  const e = spawnEnemy(run, 'paperkid', 280, 0);
  killEnemy(run, e);
  run.stats.comboT = 0.8;

  // 踏罡步瞬闪续命 +1.2s，且 dashes +1
  stepRun(run, { moveX: 1, moveY: 0, dash: true }, DT);
  assert.equal(run.stats.dashes, 1);
  assert.ok(run.stats.comboT > 1.8, `踏罡步应延长连斩剩余时长，实际=${run.stats.comboT}`);

  // 擦弹破煞续命 +1.2s，且 grazes +1
  run.stats.comboT = 0.7;
  run.player.dashT = 0;
  run.player._grazeCd = 0;
  run.projectiles.push({
    id: run._nextId++,
    kind: 'enemyBullet',
    x: run.player.x + PLAYER_BASE.r + 14,
    y: run.player.y,
    vx: 0,
    vy: 0,
    r: 6,
    dmg: 10,
    t: 0,
    life: 2,
  });
  stepRun(run, {}, DT);
  assert.equal(run.stats.grazes, 1);
  assert.ok(run.stats.comboT > 1.7, `擦弹破煞应延长连斩剩余时长，实际=${run.stats.comboT}`);

  // 阴阳合契计入 summary.fusionsCount 与 weapons[].fusionId/fusionName
  run.weapons = [
    { id: 'gong', level: 5, evolved: true, cd: 0 },
    { id: 'bell', level: 5, evolved: true, cd: 0 },
  ];
  const fused = applyWeaponFusion(run, 'grand_zhenhun_sound');
  assert.ok(fused);
  const sum = endRun(run);
  assert.equal(sum.dashes, 1);
  assert.equal(sum.grazes, 1);
  assert.equal(sum.fusionsCount, 1);
  assert.equal(sum.weapons[0].fusionId, 'grand_zhenhun_sound');
  assert.equal(sum.weapons[0].fusionName, '十方震魂天音');
});

test('踏罡步「步」字圆印触控判定支持多指并行（不抢占左手摇杆）', () => {
  const listeners = new Map();
  const target = {
    addEventListener(k, fn) { listeners.set(k, fn); },
    removeEventListener(k) { listeners.delete(k); },
    setPointerCapture() {},
  };
  const prevWin = globalThis.window;
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
  };
  try {
    const inp = createInput(target, {
      getUltRect: () => ({ x: 300, y: 740, w: 80, h: 80 }),
      getDashRect: () => ({ x: 230, y: 760, w: 54, h: 54 }),
    });
    // 左手先按住摇杆向右移动
    listeners.get('pointerdown')({ pointerId: 1, clientX: 80, clientY: 600, timeStamp: 100 });
    listeners.get('pointermove')({ pointerId: 1, clientX: 110, clientY: 600, timeStamp: 150 });
    // 右手同时点击「步」字圆印
    listeners.get('pointerdown')({ pointerId: 2, clientX: 255, clientY: 785, timeStamp: 180 });
    const s = inp.sample();
    assert.equal(s.dash, true, '点击步印应立即触发踏罡步');
    assert.ok(s.moveX > 0.9, '左手摇杆方向应保持不被打断');
    assert.equal(inp.sample().dash, false, '踏罡步单次采样后应复位');
    inp.destroy();
  } finally {
    globalThis.window = prevWin;
  }
});

test('连斩升阶 comboTierUp 合成音效正常播放且不抛错', () => {
  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = makeMockAudioContext();
  try {
    const audio = createAudio();
    assert.equal(audio.unlock(), true);
    assert.equal(audio.play('comboTierUp', { arg: 3 }), true);
    audio.onEvents([{ type: 'comboTierUp', tier: 5 }]);
  } finally {
    globalThis.AudioContext = prevAC;
  }
});
