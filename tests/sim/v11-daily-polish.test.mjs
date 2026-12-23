import test from 'node:test';
import assert from 'node:assert/strict';

import { createRun, stepRun, endRun, DT } from '../../src/sim/run.js';
import { HARMONY_TUNING, WEAPONS } from '../../src/sim/balance.js';
import { computeHarmonies, harmonyStatMods } from '../../src/sim/synergies.js';
import { recomputeMods } from '../../src/sim/player.js';
import { damageEnemy } from '../../src/sim/combat.js';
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
  let radialGradCalls = 0;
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
    createRadialGradient: () => {
      radialGradCalls++;
      return { addColorStop: noop };
    },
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
    _getRadialGradCalls: () => radialGradCalls,
  };
  ctx.canvas = canvas;
  return canvas;
}

test('四门相生跨流派合鸣：雷火相济、纸魂相依、四门通玄激活加成、衍生效果与结算复盘', () => {
  const harms = computeHarmonies({ daofa: 2, yangyan: 2, zhenhun: 2, zhizha: 2 });
  assert.deepEqual(harms.map((h) => h.id).sort(), ['leihuo', 'simen', 'zhihun']);
  const hMods = harmonyStatMods(harms);
  assert.ok(Math.abs(hMods.areaPct - HARMONY_TUNING.leihuo.areaPct) < 1e-6);
  assert.ok(Math.abs(hMods.cdr - HARMONY_TUNING.leihuo.cdr) < 1e-6);
  assert.equal(hMods.bonusArmor, HARMONY_TUNING.zhihun.armor);
  assert.ok(Math.abs(hMods.dmgPct - HARMONY_TUNING.simen.dmgPct) < 1e-6);

  const run = createRun({ seed: 20261224, heroId: 'zhou' });
  // 清空初始配置，构造道法2 + 阳炎2 激活【雷火相济】
  run.weapons = [
    { id: 'talisman', level: 1, cd: 0, evolved: false }, // daofa
    { id: 'coinsword', level: 1, cd: 0, evolved: false }, // daofa
    { id: 'firecracker', level: 1, cd: 0, evolved: false }, // yangyan
    { id: 'lantern', level: 1, cd: 0, evolved: false }, // yangyan
  ];
  run.relics = [];
  recomputeMods(run, { emit: true });
  assert.equal(run.mods.leihuo, true, '应激活雷火相济');
  assert.ok(run.events.some((e) => e.type === 'harmonyUp' && e.id === 'leihuo'), '首次激活应推送 harmonyUp 事件');

  // 强制 100% 暴击验证雷火暴击衍生震波与防重入节流
  const e1 = spawnEnemy(run, 'paperkid', run.player.x + 70, run.player.y, { fixedHp: 500 });
  const e2 = spawnEnemy(run, 'paperkid', e1.x + 25, e1.y, { fixedHp: 500 });
  stepRun(run, { moveX: 0, moveY: 0 }, DT);
  run.mods.critChance = 1;
  const e2Before = e2.hp;
  run.events.length = 0;
  damageEnemy(run, e1, 20, 'talisman', { knock: 0 });
  assert.ok(run.events.some((e) => e.type === 'harmonyBurst' && e.id === 'leihuo'), '雷火相济暴击应触发 harmonyBurst 事件');
  assert.ok(e2.hp < e2Before, '雷火震波应波及近旁邪祟');

  // 验证结算摘要正确携带 synergies 与 harmonies
  const sum = endRun(run);
  assert.ok(Array.isArray(sum.synergies) && sum.synergies.length >= 2);
  assert.ok(Array.isArray(sum.harmonies) && sum.harmonies.some((h) => h.id === 'leihuo'));
});

test('战斗清晰度与高危预警：碎甲事件、纸魂回血与 Boss/弓手/爆竹童蓄力预警事件', () => {
  const run = createRun({ seed: 20261224, heroId: 'zhou' });
  run.weapons = [];

  // 1) 碎甲事件与减速反馈
  const armored = spawnEnemy(run, 'paperkid', run.player.x + 60, run.player.y, { elite: true, affix: 'paper_armor', fixedHp: 500 });
  armored.paperArmor = 1;
  run.events.length = 0;
  damageEnemy(run, armored, 30, 'gong', { armorBreak: true });
  assert.equal(armored.paperArmor, 0);
  assert.ok(run.events.some((e) => e.type === 'armorBreak' && e.enemyId === armored.id), '击碎纸甲应推送 armorBreak 事件');
  assert.ok(armored.slowT > 0, '破甲后应短暂迟滞目标');

  // 2) 高危预警事件（鬼弓手瞄准 / 爆竹童引线 / 马面冲锋蓄力）
  const archer = spawnEnemy(run, 'archer_ghost', run.player.x + 150, run.player.y, { fixedHp: 120 });
  archer._fireT = 0;
  const fuseBoy = spawnEnemy(run, 'firecracker_boy', run.player.x + 28, run.player.y, { fixedHp: 120 });
  const horse = spawnBoss(run, 'horse');
  horse.state = 'chase';
  horse.stateT = 0;
  run.events.length = 0;
  stepRun(run, { moveX: 0, moveY: 0 }, DT);

  const telegraphs = run.events.filter((e) => e.type === 'telegraph');
  assert.ok(telegraphs.some((e) => e.kind === 'archer'), '鬼弓手架弦瞄准应发 telegraph 事件');
  assert.ok(telegraphs.some((e) => e.kind === 'fuse'), '爆竹童点引应发 telegraph 事件');
  assert.ok(telegraphs.some((e) => e.kind === 'boss' && e.boss), '夜主蓄力扑杀应发 boss telegraph 事件');
});

test('音频、平衡与渲染热路径验证：新增四门/碎甲/预警声效与开光光晕零逐帧渐变分配', () => {
  // 1) 验证冷门弱势器物已调整且山水飞签保持安全阈值
  assert.ok(WEAPONS.coinsword.count[1] >= 2, '铜钱剑 2 阶即双剑齐发');
  assert.ok(WEAPONS.suohun_chain.count[1] >= 2 && WEAPONS.suohun_chain.width >= 32, '无常锁魂链前中期加宽加链');
  assert.ok(WEAPONS.luopan_slip.dmg[4] <= 26 && WEAPONS.luopan_slip.evoMult >= 1.85, '风水飞签保留开光阈值并收敛峰值');

  // 2) 音频事件触发验证
  const origAC = globalThis.AudioContext;
  const origWindow = globalThis.window;
  globalThis.AudioContext = makeMockAudioContext();
  globalThis.window = globalThis.window || {};
  try {
    const audio = createAudio({ sfx: true, bgm: false });
    audio.unlock();
    assert.doesNotThrow(() => {
      audio.onEvents([
        { type: 'armorBreak', x: 10, y: 10 },
        { type: 'harmonyUp', id: 'leihuo', name: '雷火相济' },
        { type: 'harmonyBurst', id: 'leihuo', x: 10, y: 10 },
        { type: 'telegraph', kind: 'boss', boss: true, x: 20, y: 20 },
        { type: 'telegraph', kind: 'fuse', boss: false, x: 30, y: 30 },
        { type: 'telegraph', kind: 'archer', boss: false, x: 40, y: 40 },
      ]);
    });
  } finally {
    globalThis.AudioContext = origAC;
    if (origWindow === undefined) delete globalThis.window;
  }

  // 3) 渲染热路径验证：开光状态下多帧渲染不增加主画布径向渐变分配（离屏预烘焙 evoGlowCanvas）
  const origDoc = globalThis.document;
  let canvasSeq = 0;
  const mainCanvas = makeMockCanvas(390, 844);
  globalThis.document = {
    createElement: () => {
      canvasSeq++;
      return makeMockCanvas(128, 128);
    },
  };
  try {
    const run = createRun({ seed: 20261224, heroId: 'zhou' });
    const renderer = createRenderer(mainCanvas, { lowQuality: false });
    renderer.resize(390, 844, 1);
    const beforeNonEvo = mainCanvas._getRadialGradCalls();
    renderer.render(run, 1 / 60, 1);
    const deltaNonEvo = mainCanvas._getRadialGradCalls() - beforeNonEvo;

    run.weapons[0].evolved = true;
    const beforeEvo = mainCanvas._getRadialGradCalls();
    renderer.render(run, 1 / 60, 1);
    const deltaEvo = mainCanvas._getRadialGradCalls() - beforeEvo;
    assert.equal(deltaEvo, deltaNonEvo, '开光法环暖晕应使用离屏缓存，主画布径向渐变数与未开光帧完全一致');
    assert.ok(canvasSeq >= 1, '离屏画布缓存正常创建');
  } finally {
    if (origDoc === undefined) delete globalThis.document;
    else globalThis.document = origDoc;
  }
});
