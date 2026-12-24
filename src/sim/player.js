// 玩家：创建、属性汇总（法器 + 羁绊 + 命签 + 英雄 + 更房）、移动、受伤（含无敌帧与震退脉冲）与治疗。

import {
  PLAYER_BASE, DASH, COMBO_CONFIG, COUNTER_BREAK, SHIELD_BREAK, ULT_SCHOOL_RESONANCE,
  HAZARDS, comboTierFor, comboTierIndex, HEROES, WEAPONS, ULT, DAMAGE,
  xpForLevel, cooldownMul, damageTaken,
} from './balance.js';
import { relicTotals, relicCapstones } from './relics.js';
import { syncSynergies, synergyStatMods, harmonyStatMods } from './synergies.js';
import { computeBlessingMods, BLESSING_TUNING } from './blessings.js';
import { terrainMoveMul, isRiverWater } from './maps.js';
import { clamp } from '../core/math.js';
import { damageEnemy, applyStun, applyVuln } from './combat.js';

/** 范围加成软上限：1.3 倍以内全额生效，超出部分收益减半，最终不超过 1.7 倍 */
export function softAreaMul(raw) {
  const v = Math.max(0.4, raw);
  if (v <= 1.3) return v;
  return Math.min(1.7, 1.3 + (v - 1.3) * 0.5);
}

export function createPlayer(heroId, extra = {}) {
  const safeExtra = extra && typeof extra === 'object' ? extra : {};
  const validHero = typeof heroId === 'string' && Object.hasOwn(HEROES, heroId) ? heroId : 'zhou';
  const validStartWeapon =
    typeof safeExtra.startWeapon === 'string' && Object.hasOwn(WEAPONS, safeExtra.startWeapon)
      ? safeExtra.startWeapon
      : HEROES[validHero].startWeapon;
  return {
    slot: safeExtra.slot ?? 0,
    peerId: safeExtra.peerId ?? 'local',
    name: (typeof safeExtra.name === 'string' && safeExtra.name) || HEROES[validHero].short,
    heroId: validHero,
    startWeapon: validStartWeapon,
    skinId: safeExtra.skinId ?? null,
    attackVfx: safeExtra.attackVfx ?? null,
    isBot: !!safeExtra.isBot,
    x: safeExtra.x ?? 0,
    y: safeExtra.y ?? 0,
    vx: 0,
    vy: 0,
    r: PLAYER_BASE.r,
    hp: PLAYER_BASE.maxHp,
    maxHp: PLAYER_BASE.maxHp,
    armor: PLAYER_BASE.armor,
    speed: PLAYER_BASE.speed,
    level: 1,
    xp: 0,
    xpNext: xpForLevel(1),
    facingX: 0,
    facingY: -1,
    moving: false,
    ult: 0,
    ultMax: ULT.max,
    invulnT: 0,
    hurtT: 0,
    dashT: 0,
    dashCd: 0,
    dashMaxCd: DASH.cd,
    dashDirX: 0,
    dashDirY: -1,
    _grazeCd: 0,
    _dashBoostT: 0,
    _bellHasteT: 0,
    _fivecoinsBuffT: 0,
    _altarMirrorT: 0,
    _folkRiceBonusHp: 0,
    soulBarrier: 0,
    soulBarrierMax: 0,
    downed: false,
    downedTimer: 0,
    reviveProgress: 0,
    waveStacks: 0,
    _waveAcc: 0,
    _wakeT: 0,
    _abacusPulseT: 0,
    weapons: Array.isArray(safeExtra.weapons) ? safeExtra.weapons : [],
    relics: Array.isArray(safeExtra.relics) ? safeExtra.relics : [],
    stats: {
      damageDealt: 0,
      kills: 0,
      revivesDone: 0,
    },
  };
}

/** 局内获得铜钱（支持五帝钱小额累加加成，并记录 coinsEarned） */
export function earnCoins(run, amount, applyRelicBonus = false) {
  if (!run || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return 0;
  amount = Math.min(amount, 1e9);
  let gain;
  const bonusPct = applyRelicBonus ? (run.mods?.relicCoinPct || 0) : 0;
  if (bonusPct > 0) {
    const scaled = amount * (1 + bonusPct);
    if (!Number.isFinite(scaled)) return 0;
    const prevFrac = Number.isFinite(run._coinFrac) ? run._coinFrac : 0;
    run._coinFrac = prevFrac + scaled;
    gain = Math.min(1e9, Math.floor(run._coinFrac + 1e-9));
    run._coinFrac = Math.max(0, run._coinFrac - gain);
  } else {
    gain = Math.min(1e9, Math.max(0, Math.round(amount)));
  }
  run.stats.coins = Math.min(1e9, (Number.isFinite(run.stats.coins) ? run.stats.coins : 0) + gain);
  run.coinsEarned = Math.min(1e9, (Number.isFinite(run.coinsEarned) ? run.coinsEarned : 0) + gain);
  return gain;
}

/** 局内消费铜钱（鬼市货郎用，绝不扣成负数） */
export function spendCoins(run, cost) {
  if (!run || typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) return false;
  const c = Math.round(cost);
  if (!(run.stats.coins >= c)) return false;
  run.stats.coins -= c;
  run.coinsSpent = (run.coinsSpent || 0) + c;
  return true;
}

/**
 * 重新计算派生属性 run.mods，并同步到 player 上的公开字段。
 * 增伤%（朱砂、剪刀、更房、命签）加算；开光倍率和溢出签在伤害结算时乘算。
 */
export function recomputeMods(run, opts = {}) {
  const rel = relicTotals(run.relics);
  const capstones = relicCapstones(run.relics);
  const synRes = syncSynergies(run, { emit: opts.emit !== undefined ? opts.emit : !run._initializing });
  const syn = synergyStatMods(synRes);
  const harm = harmonyStatMods(synRes.harmonies);
  const bl = computeBlessingMods(run);
  const activeHeroId = run.player?.heroId || run.heroId;
  const hero = (typeof activeHeroId === 'string' && Object.hasOwn(HEROES, activeHeroId) ? HEROES[activeHeroId]?.mods : null) || {};
  const meta = run.meta || {};
  const p = run.player;
  const prevMax = p.maxHp;
  const overflowMult = run.mods ? run.mods.overflowMult : 1;
  const overflowStacks = run.mods ? run.mods.overflowStacks : 0;

  const lanternEvo = run.weapons.some((w) => w.id === 'lantern' && w.evolved);
  const frenzyActive = (run._ultFrenzyT || 0) > 0;
  const wuseMaskActive = capstones.wuse_mask && (run._wuseMaskT || 0) > 0;
  const summonFrenzyActive = (run._summonFrenzyT || 0) > 0;
  const nuoDanceActive = (run._nuoDanceT || 0) > 0;
  const yangyanUltFlare = (run._yangyanUltFlareT || 0) > 0;

  const cooldownFloor = Math.min(DAMAGE.cooldownFloor, syn.cooldownFloor, bl.cooldownFloor);
  const rr = run.runRules || null;
  const lightMul = (1 + rel.lightPct + (lanternEvo ? WEAPONS.lantern.evo.lightBonusPct : 0) + (yangyanUltFlare ? ULT_SCHOOL_RESONANCE.yangyan.lightBonus : 0)) * syn.lightMul * bl.lightMul * (rr ? rr.lightMul : 1);
  const lightRadius = Math.round(118 * lightMul);
  const fivecoinsCritBonus = capstones.fivecoins && (p._fivecoinsBuffT || 0) > 0 ? 0.25 : 0;
  const critMult =
    PLAYER_BASE.critMult +
    rel.critDmg +
    (meta.critDmg || 0) +
    fivecoinsCritBonus +
    syn.critMultBonus +
    bl.critMultBonus +
    (rr ? rr.critDmg : 0) +
    (frenzyActive ? BLESSING_TUNING.thunder_decree.frenzyCritDmg * bl.thunderDecreeStacks : 0);

  const cdrTotal = rel.cdr + (hero.cdr || 0) + syn.cdr + harm.cdr + bl.cdr + (rr ? rr.cdr : 0);
  let cdMulFinal = cooldownMul(cdrTotal, cooldownFloor);
  if (frenzyActive && bl.thunderDecreeStacks > 0) {
    cdMulFinal = Math.max(BLESSING_TUNING.thunder_decree.frenzyCdFloor, cdMulFinal * BLESSING_TUNING.thunder_decree.frenzyCdMul);
  }
  if (nuoDanceActive) {
    cdMulFinal = Math.max(0.46, cdMulFinal * ULT.nuoxi.danceCdMul);
  }

  const waveStacks = activeHeroId === 'weier' ? clamp(Math.floor(p?.waveStacks || 0), 0, HEROES.weier.waveMaxStacks || 5) : 0;
  const waveDmgBonus = waveStacks > 0 ? waveStacks * (HEROES.weier.waveDmgPerStack || 0.07) : 0;
  const waveAreaBonus = waveStacks > 0 ? waveStacks * (HEROES.weier.waveAreaPerStack || 0.04) : 0;
  const slayerBonus = (meta.eliteSlayerStack > 0 ? Math.min(0.20, (run._eliteSlayerStacks || 0) * 0.02) : 0);
  const wuseDmgBonus = wuseMaskActive ? 0.12 : 0;
  const wuseAreaBonus = wuseMaskActive ? 0.15 : 0;
  const strawCapeActive = Boolean(capstones.straw_cape && (p.inWater || (run._auraSlow ?? 1) < 1));
  const ct = comboTierFor(run.stats?.combo || 0);

  const mods = {
    dmgPct: rel.dmgPct + (hero.dmgPct || 0) + waveDmgBonus + slayerBonus + wuseDmgBonus + ct.dmgPct + harm.dmgPct + (meta.dmgPct || 0) + bl.dmgPct + (rr ? rr.dmgPct : 0),
    summonDmgPct: (hero.summonDmgPct || 0) + syn.summonDmgPct,
    zhizhaDmgPct: syn.zhizhaDmgPct,
    summonHasteMul: syn.summonHasteMul * harm.summonHasteMul * (summonFrenzyActive ? ULT.mian.frenzyMul : 1),
    cdr: cdrTotal,
    cooldownFloor,
    cdMul: cdMulFinal,
    areaMul: softAreaMul(1 + rel.areaPct + (hero.areaPct || 0) + waveAreaBonus + wuseAreaBonus + (yangyanUltFlare ? ULT_SCHOOL_RESONANCE.yangyan.areaBonus : 0) + syn.areaPct + harm.areaPct + bl.areaPct + (rr ? rr.areaPct : 0)),
    durMul: Math.max(0.4, 1 + rel.durPct + (meta.durPct || 0) + (hero.durPct || 0) + syn.durPct),
    amount: rel.amount + syn.amount + bl.amount + (rr ? rr.amount : 0),
    bonusPierce: (rel.bonusPierce || 0) + (meta.bonusPierce || 0) + syn.bonusPierce,
    critChance: PLAYER_BASE.critChance + rel.critChance + ct.critChance + harm.critChance + (meta.critChance || 0) + (hero.critChance || 0) + syn.critChance + bl.critChance + (rr ? rr.critChance : 0),
    critMult,
    xpMul: (1 + rel.xpPct + (meta.xpPct || 0) + bl.xpPct) * run.night.xpMul * (rr ? rr.xpMul : 1),
    pickupRange: PLAYER_BASE.pickupRange * (1 + rel.pickupPct + ct.pickupPct + harm.pickupPct + ((p._bellHasteT || 0) > 0 ? (HAZARDS.bellPickupPct || 0.35) : 0) + (meta.pickupPct || 0) + bl.pickupPct + (rr ? rr.pickupPct : 0)),
    ultChargeMul: 1 + (hero.ultChargePct || 0) + rel.ultChargePct + ct.ultChargePct + harm.ultChargePct + (rr ? rr.ultChargePct : 0),
    comboTier: ct.tier,
    ultCdRefund: rel.ultCdRefund,
    lightMul,
    lightRadius,
    hurtInvuln: PLAYER_BASE.hurtInvuln + rel.hurtInvuln + bl.bonusHurtInvuln,
    killHeal: rel.killHeal,
    slowResist: clamp(rel.slowResist, 0, 0.9),
    relicCoinPct: rel.coinPct + (meta.coinPct || 0),
    coinDropMul: bl.coinDropMul * (rr ? rr.coinDropMul : 1),
    spawnRateMul: bl.spawnRateMul * (rr ? rr.spawnRateMul : 1),
    eliteChanceMul: bl.eliteChanceMul * (rr ? rr.eliteChanceMul : 1),
    knockbackMul: syn.knockbackMul * bl.knockbackMul * (1 + (meta.knockbackPct || 0)),
    controlDurMul: syn.controlDurMul * harm.controlDurMul * (1 + (rel.controlDurPct || 0)),
    takenDmgMul: bl.takenDmgMul,
    bulletDmgReduct: meta.bulletDmgReduct || 0,
    grazeRadiusPct: meta.grazeRadiusPct || 0,
    grazeUltPct: meta.grazeUltPct || 0,
    evolvedDmgPct: meta.evolvedDmgPct || 0,
    bossDmgPct: meta.bossDmgPct || 0,
    hazardPowerPct: meta.hazardPowerPct || 0,
    dashThunderSeal: meta.dashThunderSeal || 0,
    cheatDeathJade: meta.cheatDeathJade || 0,
    waterWalk: meta.waterWalk || 0,
    capstones,
    bunHealMul: bl.bunHealMul,
    hpRegen: bl.hpRegen,
    hpDrain: bl.hpDrain,
    evoMultBonus: bl.evoMultBonus,
    killBlastChance: bl.killBlastChance,
    zhenhun4: syn.zhenhun4,
    zhenhun6: syn.zhenhun6,
    daofa4: syn.daofa4,
    zhizha4: syn.zhizha4,
    zhizha6: syn.zhizha6,
    yangyan4: syn.yangyan4,
    yangyan6: syn.yangyan6,
    leihuo: harm.leihuo,
    zhihun: harm.zhihun,
    simen: harm.simen,
    cinnabarInkStacks: bl.cinnabarInkStacks,
    lanternOilStacks: bl.lanternOilStacks,
    watchmanStepStacks: bl.watchmanStepStacks,
    thunderDecreeStacks: bl.thunderDecreeStacks,
    soulGourdStacks: bl.soulGourdStacks,
    ghostCoinStacks: bl.ghostCoinStacks,
    morningDewStacks: bl.morningDewStacks,
    executionerStacks: bl.executionerStacks,
    paperSoul: bl.paperSoul,
    hungryGhost: bl.hungryGhost,
    overflowMult,
    overflowStacks,
  };
  run.mods = mods;

  if ((p.slot ?? 0) === 0) {
    p.weapons = run.weapons;
    p.relics = run.relics;
  }
  const strawArmor = strawCapeActive ? 2 : 0;
  p.armor = bl.zeroArmor ? 0 : PLAYER_BASE.armor + rel.armor + strawArmor + (hero.armor || 0) + (meta.armor || 0) + syn.bonusArmor + harm.bonusArmor + bl.bonusArmor;
  const flatHpAdd = (meta.flatMaxHp || 0) + (p._folkRiceBonusHp || 0);
  const rawMaxHp = (PLAYER_BASE.maxHp + rel.maxHp + flatHpAdd + bl.bonusMaxHp) * (1 + (meta.maxHpPct || 0) + (hero.maxHpPct || 0)) * bl.maxHpMul * (rr ? rr.maxHpMul : 1);
  p.maxHp = Math.max(10, Math.round(rawMaxHp));
  const dashBoostPct = (p._dashBoostT || 0) > 0 ? DASH.strawshoesSpeedBonus : 0;
  const bellSpeedPct = (p._bellHasteT || 0) > 0 ? (HAZARDS.bellSpeedPct || 0.16) : 0;
  const strawSpeedPct = strawCapeActive ? 0.12 : 0;
  p.speed = Math.max(
    40,
    PLAYER_BASE.speed
      * (1 + rel.speedPct + dashBoostPct + bellSpeedPct + strawSpeedPct + ct.speedPct + (hero.speedPct || 0) + (meta.speedPct || 0) + bl.speedPct)
      * (nuoDanceActive ? ULT.nuoxi.danceSpeedMul : 1)
      * (rr ? rr.playerSpeedMul : 1),
  );

  const sb = run.weapons.find((w) => w.id === 'soulbanner');
  const decreeFusion = run.weapons.some((w) => w.fusionId === 'grand_underworld_decree');
  let barrierMax = sb ? (sb.evolved ? WEAPONS.soulbanner.evo.shieldMax : WEAPONS.soulbanner.shieldMax) : 0;
  if (decreeFusion) barrierMax = Math.max(barrierMax, 3);
  if (capstones.altar_mirror || capstones.glutinous) barrierMax = Math.max(barrierMax, 1);
  p.soulBarrierMax = barrierMax;
  if (p.soulBarrier > p.soulBarrierMax) p.soulBarrier = p.soulBarrierMax;

  if (p.downed) {
    p.hp = 0;
  } else {
    // 最大生命提升时，当前生命同步增加相同数值
    if (p.maxHp > prevMax) p.hp += p.maxHp - prevMax;
    p.hp = Math.min(p.hp, p.maxHp);
    if (bl.maxHpMul < 1 && prevMax > p.maxHp && p.hp <= 0) p.hp = 1;
  }
  return mods;
}

/** 移动：input.moveX/moveY 已归一化（长度 ≤ 1），同时驱动「踏罡步」瞬闪与法器时序 */
export function updatePlayer(run, input, dt) {
  if (!run || !run.player) return;
  dt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0;
  const p = run.player;
  const meta = run.meta || {};
  const capstones = run.mods?.capstones || {};

  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
  if (p._grazeCd > 0) p._grazeCd = Math.max(0, p._grazeCd - dt);
  if (run._baguaReflectCd > 0) run._baguaReflectCd = Math.max(0, run._baguaReflectCd - dt);
  if (p._dashBoostT > 0) {
    p._dashBoostT = Math.max(0, p._dashBoostT - dt);
    if (p._dashBoostT === 0) recomputeMods(run);
  }
  if (p._bellHasteT > 0) {
    p._bellHasteT = Math.max(0, p._bellHasteT - dt);
    if (p._bellHasteT === 0) recomputeMods(run);
  }
  if (p._fivecoinsBuffT > 0) {
    p._fivecoinsBuffT = Math.max(0, p._fivecoinsBuffT - dt);
    if (p._fivecoinsBuffT === 0) recomputeMods(run);
  }
  if (run._wuseMaskT > 0) {
    run._wuseMaskT = Math.max(0, run._wuseMaskT - dt);
    if (run._wuseMaskT === 0) recomputeMods(run);
  }
  if (capstones.altar_mirror && p.hp > 0 && !p.downed) {
    p._altarMirrorT = (p._altarMirrorT || 0) + dt;
    if (p._altarMirrorT >= 18) {
      p._altarMirrorT -= 18;
      if (p.soulBarrier < Math.max(1, p.soulBarrierMax)) {
        p.soulBarrier++;
        run.events.push({ type: 'shieldGain', x: p.x, y: p.y, stacks: p.soulBarrier });
      }
    }
  }

  const rawMx = input != null && typeof input.moveX !== 'boolean' ? +input.moveX : 0;
  const rawMy = input != null && typeof input.moveY !== 'boolean' ? +input.moveY : 0;
  let mx = Number.isFinite(rawMx) ? rawMx || 0 : 0;
  let my = Number.isFinite(rawMy) ? rawMy || 0 : 0;
  let l = Math.hypot(mx, my);
  if (l > 1) {
    if (!Number.isFinite(l)) {
      const sx = Math.sign(mx);
      const sy = Math.sign(my);
      const norm = sx !== 0 && sy !== 0 ? Math.SQRT1_2 : 1;
      mx = (sx * norm) || 0;
      my = (sy * norm) || 0;
      l = 1;
    } else {
      mx /= l;
      my /= l;
    }
  }
  p.moving = l > 0.05 || p.dashT > 0;
  if (l > 0.05) {
    const inv = 1 / Math.max(l, 1e-6);
    p.facingX = mx * inv;
    p.facingY = my * inv;
  }

  // 触发「踏罡步」瞬闪
  if (input && input.dash && p.dashCd <= 0 && !(p.dashT > 0) && p.hp > 0 && !p.downed) {
    const ddx = l > 0.05 ? p.facingX : (p.facingX || 0);
    const ddy = l > 0.05 ? p.facingY : (p.facingY || -1);
    const dNorm = Math.hypot(ddx, ddy) || 1;
    const nx = ddx / dNorm;
    const ny = ddy / dNorm;
    const rawCd = DASH.cd - (meta.dashCdReduce || 0) - (capstones.strawshoes ? DASH.strawshoesCdReduce : 0);
    const effCd = Math.max(1.15, rawCd * (run.mods?.cdMul || 1));
    p.dashT = DASH.duration;
    p.dashCd = effCd;
    p.dashMaxCd = effCd;
    p.dashDirX = nx;
    p.dashDirY = ny;
    p.facingX = nx;
    p.facingY = ny;
    p.invulnT = Math.max(p.invulnT, DASH.invuln + (meta.dashInvulnBonus || 0));
    if (capstones.strawshoes) {
      p._dashBoostT = DASH.strawshoesSpeedDur;
      recomputeMods(run);
    }
    if (run.stats && typeof run.stats === 'object') {
      run.stats.dashes = (run.stats.dashes || 0) + 1;
      if (run.stats.combo > 0) {
        run.stats.comboT = Math.min(COMBO_CONFIG.maxDuration, (run.stats.comboT || 0) + COMBO_CONFIG.dashExtend);
      }
    }
    run.events.push({ type: 'dash', x: p.x, y: p.y, dx: nx, dy: ny });
    if ((run.mods?.dashThunderSeal || 0) > 0 && Array.isArray(run._scheduled)) {
      run._scheduled.push({
        delay: 0.08,
        type: 'dashThunderSeal',
        x: p.x + nx * 28,
        y: p.y + ny * 28,
        radius: DASH.sealRadius * (run.mods?.areaMul || 1),
        dmg: DASH.sealDmgBase + (p.level || 1) * DASH.sealDmgPerLv,
        stun: DASH.sealStun,
        ownerSlot: p.slot || 0,
      });
    }
  }

  let dx = 0;
  let dy = 0;
  if (p.dashT > 0) {
    const stepDt = Math.min(dt, p.dashT);
    p.dashT = Math.max(0, p.dashT - dt);
    const dashSpd = p.speed * DASH.speedMul;
    dx = p.dashDirX * dashSpd * stepDt;
    dy = p.dashDirY * dashSpd * stepDt;
  } else {
    const rawSlow = run._auraSlow ?? 1;
    const resist = clamp(run.mods?.slowResist || 0, 0, 0.9);
    const effSlow = rawSlow < 1 ? 1 - (1 - rawSlow) * (1 - resist) : rawSlow;
    const waterMul = (run.mods?.waterWalk || 0) > 0 ? 1 : terrainMoveMul(run.mapId, p.x, p.y, run._seedNum, resist);
    const spd = p.speed * effSlow * waterMul;
    dx = mx * spd * dt;
    dy = my * spd * dt;
  }
  p.vx = dt > 0 ? dx / dt : 0;
  p.vy = dt > 0 ? dy / dt : 0;
  p.x += dx;
  p.y += dy;

  // 踏罡破招：瞬闪掠近蓄力/引信/瞄准预警中的敌人或夜主，触发打断/易伤/攒气/破招反击
  if (p.dashT > 0 && Array.isArray(run.enemies) && run.enemies.length > 0 && p.hp > 0 && !p.downed) {
    const reachPad = p.r + COUNTER_BREAK.radiusBonus;
    const cDmg = COUNTER_BREAK.dmgBase + (p.level || 1) * COUNTER_BREAK.dmgPerLv;
    const ultScale = run.mods?.ultChargeMul || 1;
    const counterWeapon = run.startWeapon || 'gong';
    for (let i = 0; i < run.enemies.length; i++) {
      const e = run.enemies[i];
      if (!e || e.dead) continue;
      const isTele =
        e.state === 'windup' ||
        e.state === 'aim' ||
        e.state === 'fuse' ||
        (e.type === 'weasel' && e.state === 'pause') ||
        (e.telegraphProgress || 0) > 0;
      if (!isTele) continue;
      if (run.time < (e._counterCdUntil || 0)) continue;
      const rr = reachPad + (e.r || 12);
      const ex = e.x - p.x;
      const ey = e.y - p.y;
      if (ex * ex + ey * ey > rr * rr) continue;

      e._counterCdUntil = run.time + COUNTER_BREAK.perEnemyCd;
      applyVuln(e, COUNTER_BREAK.vulnDur, COUNTER_BREAK.vulnPct);
      if (!e.boss) {
        applyStun(run, e, COUNTER_BREAK.stunDur);
        if (e.state === 'windup' || e.state === 'aim' || e.state === 'fuse' || (e.type === 'weasel' && e.state === 'pause')) {
          e.state = e.type === 'water_lurker' ? 'recover' : 'move';
          e.stateT = Math.max(e.stateT || 0, 1.1);
          e.telegraphX = 0;
          e.telegraphY = 0;
          e.telegraphProgress = 0;
          e.telegraphLen = 0;
          e.telegraphWidth = 0;
        }
      }
      damageEnemy(run, e, cDmg, counterWeapon, {
        armorBreak: true,
        knock: e.boss ? 0 : 185,
        originX: p.x,
        originY: p.y,
        noProc: true,
      });
      p.ult = Math.min(p.ultMax ?? ULT.max, (p.ult || 0) + COUNTER_BREAK.ultGain * ultScale);
      if (run.stats && typeof run.stats === 'object') {
        run.stats.counters = (run.stats.counters || 0) + 1;
        if (run.stats.combo > 0) {
          run.stats.comboT = Math.min(COMBO_CONFIG.maxDuration, (run.stats.comboT || 0) + COUNTER_BREAK.comboExtend);
        }
      }
      run.events.push({
        type: 'counterBreak',
        x: e.x,
        y: e.y,
        boss: !!e.boss,
        enemyType: e.type,
      });
    }
  }
  const prevInWater = p.inWater;
  p.inWater = run.mapId === 'hedeng' && isRiverWater(p.x, p.y, run._seedNum);
  if (capstones.straw_cape && prevInWater !== p.inWater) {
    recomputeMods(run);
  }

  // 芦二娘被动「推浪」：持续行步叠起身后水浪（最多 5 层），停步渐消；带层行步时身后周期溅起水浪伤敌
  if ((p.heroId || run.heroId) === 'weier') {
    const wCfg = HEROES.weier;
    const maxS = wCfg.waveMaxStacks || 5;
    const stepSec = wCfg.waveStepSec || 0.5;
    const decaySec = wCfg.waveDecaySec || 0.5;
    if (p.moving) {
      p._waveAcc = (p._waveAcc || 0) + dt;
      let changed = false;
      while (p._waveAcc >= stepSec) {
        p._waveAcc -= stepSec;
        if ((p.waveStacks || 0) < maxS) {
          p.waveStacks = (p.waveStacks || 0) + 1;
          changed = true;
        }
      }
      if (changed) recomputeMods(run);
      if ((p.waveStacks || 0) > 0 && Array.isArray(run._scheduled)) {
        p._wakeT = (p._wakeT || 0) + dt;
        const wakeGap = wCfg.wakeInterval || 0.55;
        if (p._wakeT >= wakeGap) {
          p._wakeT -= wakeGap;
          const stacks = p.waveStacks || 1;
          const areaMul = run.mods?.areaMul || 1;
          const wakeR = (34 + stacks * 6) * areaMul;
          const wakeDmg = (10 + (p.level || 1) * 3) * (0.65 + 0.35 * stacks);
          run._scheduled.push({
            delay: 0,
            type: 'weierWake',
            x: p.x - (p.facingX || 0) * 24,
            y: p.y - (p.facingY || -1) * 24,
            radius: wakeR,
            dmg: wakeDmg,
            stacks,
            ownerSlot: p.slot || 0,
          });
        }
      }
    } else if ((p.waveStacks || 0) > 0) {
      p._wakeT = 0;
      p._waveAcc = (p._waveAcc || 0) + dt;
      let changed = false;
      while (p._waveAcc >= decaySec && p.waveStacks > 0) {
        p._waveAcc -= decaySec;
        p.waveStacks--;
        changed = true;
      }
      if (p.waveStacks <= 0) p._waveAcc = 0;
      if (changed) recomputeMods(run);
    } else {
      p._waveAcc = 0;
      p._wakeT = 0;
    }
  }

  if (p.moving && (run.mods?.watchmanStepStacks || 0) > 0) {
    const stepDist = BLESSING_TUNING.watchman_step.stepDist;
    const ultGain = BLESSING_TUNING.watchman_step.ultGain * run.mods.watchmanStepStacks * run.mods.ultChargeMul;
    const prevDist = Number.isFinite(run._stepChargeDist) && run._stepChargeDist > 0 ? run._stepChargeDist : 0;
    const totalDist = prevDist + Math.hypot(dx, dy);
    if (Number.isFinite(totalDist) && stepDist > 0 && totalDist >= stepDist) {
      const triggers = Math.floor(totalDist / stepDist);
      run._stepChargeDist = totalDist - triggers * stepDist;
      p.ult = Math.min(p.ultMax, p.ult + triggers * ultGain);
    } else {
      run._stepChargeDist = Number.isFinite(totalDist) ? totalDist : 0;
    }
  }

  if (run.mods?.hpRegen > 0 && p.hp > 0 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + run.mods.hpRegen * dt);
  }
  if (run.mods?.hpDrain > 0 && p.hp > 1) {
    p.hp = Math.max(1, p.hp - run.mods.hpDrain * dt);
  }

  if (run._ultFrenzyT > 0) {
    run._ultFrenzyT = Math.max(0, run._ultFrenzyT - dt);
    if (run._ultFrenzyT === 0) recomputeMods(run);
  }
  if (run._summonFrenzyT > 0) {
    run._summonFrenzyT = Math.max(0, run._summonFrenzyT - dt);
    if (run._summonFrenzyT === 0) recomputeMods(run);
  }
  if (run._nuoDanceT > 0) {
    run._nuoDanceT = Math.max(0, run._nuoDanceT - dt);
    if (run._nuoDanceT === 0) recomputeMods(run);
  }
  if (run._yangyanUltFlareT > 0) {
    run._yangyanUltFlareT = Math.max(0, run._yangyanUltFlareT - dt);
    if (run._yangyanUltFlareT === 0) recomputeMods(run);
  }

  if (p.invulnT > 0) p.invulnT = Math.max(0, p.invulnT - dt);
  if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - dt);
}

/** 受击护体震退脉冲：直接遍历 run.enemies，零 scratch 冲突且单元测试免依赖 hash */
export function pushEnemiesFromPlayer(run, pushR, pushF) {
  const p = run.player;
  const ens = run.enemies;
  for (let i = 0; i < ens.length; i++) {
    const e = ens[i];
    if (e.dead || e.boss) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const rr = pushR + (e.r || 0);
    const d2 = dx * dx + dy * dy;
    if (d2 <= rr * rr) {
      const d = Math.sqrt(d2);
      const nx = d > 1e-4 ? dx / d : e.id & 1 ? 1 : -1;
      const ny = d > 1e-4 ? dy / d : 0;
      const falloff = 1 - 0.45 * Math.min(1, d / Math.max(1, rr));
      const resist = e.kbResist ? 1 - e.kbResist : 1;
      e.kbx += nx * pushF * falloff * resist;
      e.kby += ny * pushF * falloff * resist;
      if (e.atkT < 0.16) e.atkT = 0.16;
    }
  }
}

export function triggerBaguaCounterIfReady(run, p) {
  if (!run?.mods?.capstones?.bagua || (run._baguaReflectCd || 0) > 0) return;
  run._baguaReflectCd = 2.5;
  if (Array.isArray(run._scheduled)) {
    run._scheduled.push({
      delay: 0,
      type: 'baguaCounter',
      x: p.x,
      y: p.y,
      radius: 94 * (run.mods?.areaMul || 1),
      dmg: 32 + (p.level || 1) * 6,
      ownerSlot: p.slot || 0,
    });
  }
}

/** 玩家受伤：max(1, 原始 − 护甲)；触发受击无敌帧与护体震退脉冲；返回实际伤害 */
export function hurtPlayer(run, raw, opts = null) {
  if (!run || !run.player || typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  raw = Math.min(raw, 1e9);
  const p = run.player;
  if (p.invulnT > 0 || !(p.hp > 0)) return 0;

  // 招魂幡护体魂障：免疫本次受击，触发破煞震波清弹晕敌并震退近身邪祟
  if (p.soulBarrier > 0) {
    p.soulBarrier--;
    p.invulnT = Math.max(p.invulnT, 0.50);
    const pulseR = SHIELD_BREAK.radius * (run.mods?.areaMul || 1);
    pushEnemiesFromPlayer(run, Math.max(PLAYER_BASE.hurtPushRadius, pulseR * 0.72), SHIELD_BREAK.knock);
    triggerBaguaCounterIfReady(run, p);
    if (Array.isArray(run._scheduled)) {
      run._scheduled.push({
        delay: 0,
        type: 'shieldBreakPulse',
        x: p.x,
        y: p.y,
        radius: pulseR,
        dmg: SHIELD_BREAK.dmgBase + (p.level || 1) * SHIELD_BREAK.dmgPerLv,
        ownerSlot: p.slot || 0,
      });
    }
    if (run.stats && run.stats.combo > 0) {
      run.stats.comboT = Math.min(COMBO_CONFIG.maxDuration, (run.stats.comboT || 0) + SHIELD_BREAK.comboExtend);
    }
    run.events.push({ type: 'shieldBlock', x: p.x, y: p.y, remaining: p.soulBarrier, radius: pulseR });
    return 0;
  }

  const bulletMul = opts && opts.isBullet ? Math.max(0.2, 1 - (run.mods?.bulletDmgReduct || 0)) : 1;
  const effRaw = raw * bulletMul * (run.mods?.takenDmgMul || 1);
  const dmg = damageTaken(effRaw, p.armor);

  // 守夜镇魂玉（永久镇物）：致命伤触发 1.5 秒镇魂金身免死
  if (p.hp - dmg <= 0 && (run.mods?.cheatDeathJade || 0) > 0 && !run._guardianJadeUsed) {
    run._guardianJadeUsed = true;
    p.hp = Math.max(1, Math.ceil(p.maxHp * 0.35));
    p.invulnT = Math.max(p.invulnT, 1.5);
    p.hurtT = PLAYER_BASE.hurtFlash;
    for (const pr of run.projectiles) if (pr.kind === 'enemyBullet') pr.dead = true;
    pushEnemiesFromPlayer(run, 150, 300);
    run.events.push({ type: 'revive', source: 'guardian_jade', x: p.x, y: p.y });
    return 0;
  }

  // 借纸还魂命签：致命伤时纸人替死一次并回半血
  if (p.hp - dmg <= 0 && run.mods?.paperSoul && !run._paperSoulUsed) {
    run._paperSoulUsed = true;
    p.hp = Math.max(1, Math.ceil(p.maxHp * BLESSING_TUNING.paper_soul.reviveHpPct));
    p.invulnT = Math.max(p.invulnT, BLESSING_TUNING.paper_soul.reviveInvuln);
    p.hurtT = PLAYER_BASE.hurtFlash;
    for (const pr of run.projectiles) if (pr.kind === 'enemyBullet') pr.dead = true;
    pushEnemiesFromPlayer(run, 160, 320);
    run.events.push({ type: 'revive', source: 'paper_soul', x: p.x, y: p.y });
    return 0;
  }

  p.hp = Math.max(0, p.hp - dmg);
  if (dmg > 0) {
    const hurtInvuln = run.mods?.hurtInvuln ?? PLAYER_BASE.hurtInvuln;
    p.invulnT = Math.max(p.invulnT, hurtInvuln);
    if (p.hp > 0 || (run.players?.length || 1) <= 1) {
      pushEnemiesFromPlayer(run, PLAYER_BASE.hurtPushRadius, PLAYER_BASE.hurtPushForce);
    }
    if (run.stats && run.stats.combo > 0) {
      const decayed = Math.floor(run.stats.combo * COMBO_CONFIG.hurtKeepRatio);
      run.stats.combo = decayed;
      const nextTier = comboTierIndex(decayed);
      if (nextTier !== (run.stats.comboTier || 0)) {
        run.stats.comboTier = nextTier;
        recomputeMods(run, { emit: false });
      }
    }
    triggerBaguaCounterIfReady(run, p);
  }
  p.hurtT = PLAYER_BASE.hurtFlash;
  run.events.push({ type: 'playerHurt', amount: dmg, x: p.x, y: p.y });
  run._tele.taken = Math.min(Number.MAX_SAFE_INTEGER, (run._tele.taken || 0) + dmg);
  return dmg;
}

export function healPlayer(run, amount) {
  if (!run || !run.player || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return 0;
  const p = run.player;
  if (p.downed) return 0;
  amount = Math.min(amount, 1e9);
  const before = p.hp;
  p.hp = clamp(p.hp + amount, 0, p.maxHp);
  return p.hp - before;
}
