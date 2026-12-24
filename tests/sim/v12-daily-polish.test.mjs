import test from 'node:test';
import assert from 'node:assert/strict';

import { createRun, stepRun, DT } from '../../src/sim/run.js';
import { SHIELD_BREAK, ULT_SCHOOL_RESONANCE, WEAPONS } from '../../src/sim/balance.js';
import { hurtPlayer, recomputeMods } from '../../src/sim/player.js';
import { castUlt } from '../../src/sim/ultimate.js';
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
  let ellipseCalls = 0;
  let fillCalls = 0;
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
    ellipse: () => { ellipseCalls++; },
    rect: noop,
    clip: noop,
    fill: () => { fillCalls++; },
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
    _counts: () => ({ ellipseCalls, fillCalls }),
  };
  ctx.canvas = canvas;
  return canvas;
}

test('护体魂障碎盾破煞震波：清弹、震晕伤敌与连斩续命', () => {
  const run = createRun({ seed: 20261225, heroId: 'zhou' });
  run.player.soulBarrier = 1;
  run.player.soulBarrierMax = 1;
  run.player.invulnT = 0;
  run.stats.combo = 20;
  run.stats.comboT = 0.5;

  const near = spawnEnemy(run, 'paperkid', run.player.x + 55, run.player.y, { fixedHp: 300 });
  const bIn = { id: 9001, kind: 'enemyBullet', x: run.player.x + 70, y: run.player.y, r: 6, vx: 0, vy: 0, t: 0, life: 5, dmg: 10 };
  run.projectiles.push(bIn);

  const dealt = hurtPlayer(run, 50);
  assert.equal(dealt, 0);
  assert.equal(run.player.soulBarrier, 0);
  assert.ok(run.events.some((e) => e.type === 'shieldBlock'));
  assert.ok(run.stats.comboT >= 0.5 + SHIELD_BREAK.comboExtend - 0.01);

  stepRun(run, {}, DT);
  assert.ok(near.hp < 300, '破盾震波应伤及近身邪祟');
  assert.ok(near.stunT > 0, '破盾震波应震晕近身邪祟');
  assert.equal(run.projectiles.some((pr) => pr.id === 9001), false, '破盾震波应清除半径内敌弹');
});

test('绝技四门共鸣：镇魂 / 道法 / 纸扎 / 阳炎随主修流派触发专属大招加护', () => {
  // 1) 道法共鸣：天雷引落与返还大招气
  const rDao = createRun({ seed: 101, heroId: 'daotong' });
  rDao.weapons = [
    { id: 'talisman', level: 1, cd: 2.0, evolved: false },
    { id: 'coinsword', level: 1, cd: 2.0, evolved: false },
  ];
  recomputeMods(rDao, { emit: false });
  rDao.player.ult = rDao.player.ultMax;
  const schedBefore = rDao._scheduled.length;
  assert.equal(castUlt(rDao), true);
  assert.ok(rDao.events.some((e) => e.type === 'ultResonance' && e.school === 'daofa'));
  const addedStrikes = rDao._scheduled.slice(schedBefore).filter((s) => s.type === 'thunderStrike');
  assert.ok(addedStrikes.length >= ULT_SCHOOL_RESONANCE.daofa.strikes[0], '道法共鸣应追加引落天雷');
  assert.equal(rDao.player.ult, ULT_SCHOOL_RESONANCE.daofa.ultRefund[0]);

  // 2) 纸扎共鸣：召出追魂红纸童
  const rZhi = createRun({ seed: 102, heroId: 'mian' });
  rZhi.weapons = [
    { id: 'paperman', level: 1, cd: 1, evolved: false },
    { id: 'brush', level: 1, cd: 1, evolved: false },
  ];
  recomputeMods(rZhi, { emit: false });
  rZhi.player.ult = rZhi.player.ultMax;
  assert.equal(castUlt(rZhi), true);
  assert.ok(rZhi.events.some((e) => e.type === 'ultResonance' && e.school === 'zhizha'));
  assert.equal(
    rZhi.projectiles.filter((pr) => pr.kind === 'paperman' && pr.role === 'imp').length,
    ULT_SCHOOL_RESONANCE.zhizha.imps[0],
  );

  // 3) 阳炎共鸣：点燃近敌并短暂扩域増明
  const rYan = createRun({ seed: 103, heroId: 'zhou' });
  rYan.weapons = [
    { id: 'lantern', level: 1, cd: 1, evolved: false },
    { id: 'firecracker', level: 1, cd: 1, evolved: false },
  ];
  recomputeMods(rYan, { emit: false });
  const target = spawnEnemy(rYan, 'paperkid', rYan.player.x + 90, rYan.player.y, { fixedHp: 500 });
  rYan.player.ult = rYan.player.ultMax;
  assert.equal(castUlt(rYan), true);
  assert.ok(rYan.events.some((e) => e.type === 'ultResonance' && e.school === 'yangyan'));
  assert.ok(target.burnT > 0, '阳炎共鸣应点燃周身邪祟');
  assert.ok(rYan._yangyanUltFlareT > 0, '阳炎共鸣应激活短暂扩域增明');
});

test('傩神战鼓额外数量成长与夜主二/三折 bossPhase 事件 + 渲染/音效无错闭环', () => {
  const run = createRun({ seed: 20261225, heroId: 'nuoxi' });
  run.relics = [{ id: 'scissors', level: 2 }]; // amount +1
  recomputeMods(run, { emit: false });
  run.weapons[0].cd = 0;
  spawnEnemy(run, 'paperkid', run.player.x + 60, run.player.y, { fixedHp: 400 });
  stepRun(run, {}, DT);
  const drum = run.projectiles.find((pr) => pr.kind === 'nuoDrum');
  assert.ok(drum, '傩神战鼓应正常放置');
  assert.equal(drum.beatsTotal, WEAPONS.nuo_drum.beats[0] + 1, '额外数量应增加战鼓拍数');

  const boss = spawnBoss(run, 'hebo_wedding');
  boss.hp = Math.round(boss.maxHp * 0.60);
  run.events.length = 0;
  stepRun(run, {}, DT);
  assert.ok(run.events.some((e) => e.type === 'bossPhase' && e.bossType === 'hebo_wedding' && e.phase === 2));

  boss.hp = Math.round(boss.maxHp * 0.25);
  stepRun(run, {}, DT);
  assert.ok(run.events.some((e) => e.type === 'bossPhase' && e.bossType === 'hebo_wedding' && e.phase === 3));

  const prevAC = globalThis.AudioContext;
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.AudioContext = makeMockAudioContext();
  globalThis.window = globalThis.window || { addEventListener() {}, removeEventListener() {} };
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
    createElement: () => makeMockCanvas(128, 128),
  };
  try {
    const audio = createAudio();
    audio.unlock();
    audio.onEvents([
      { type: 'bossPhase', bossType: 'hebo_wedding', phase: 2, x: boss.x, y: boss.y },
      { type: 'ultResonance', school: 'daofa', tier: 4, x: 0, y: 0 },
      { type: 'shieldBlock', x: 0, y: 0, remaining: 1 },
    ]);

    const canvas = makeMockCanvas(390, 844);
    const renderer = createRenderer(canvas, { lowQuality: false });
    renderer.resize(390, 844, 1);
    run.darkness = 0.72;
    run.mods.paperSoul = true;
    spawnEnemy(run, 'paperkid', run.player.x + 170, run.player.y + 40, { fixedHp: 50 });
    spawnEnemy(run, 'weasel', run.player.x - 165, run.player.y - 30, { fixedHp: 50 });
    renderer.consumeEvents([
      { type: 'bossPhase', bossType: 'hebo_wedding', phase: 3, x: boss.x, y: boss.y },
      { type: 'ultResonance', school: 'zhenhun', tier: 2, x: run.player.x, y: run.player.y },
      { type: 'shieldBlock', x: run.player.x, y: run.player.y, remaining: 0 },
    ]);
    renderer.render(run, 1, 1 / 60, { dmgText: 'all', shake: true });
    assert.ok(canvas._counts().fillCalls > 0);
  } finally {
    globalThis.AudioContext = prevAC;
    if (prevWin === undefined) delete globalThis.window;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
