// 《五更天》数值总表 —— 所有可调数值集中在这里（PLAN §3、§4）。
// 逻辑代码里不应出现散落的魔法数字；调平衡只改这个文件。
// 百分比一律用小数（0.15 = +15%）。

// ───────────────────────── 基础 ─────────────────────────
export const DT = 1 / 60;
export const PACE = 0.7; // 10 分钟设计刻度 → 7 分钟实际时长
export const MAIN_DURATION = Math.round(600 * PACE); // 主线 7 分钟（420 秒）
export const WATCH_DURATION = Math.round(120 * PACE); // 每更 84 秒（1 分 24 秒）
export const WATCH5_TIME = WATCH_DURATION * 4; // 五更起点（336 秒）
export const XP_PACE_MUL = 1.24; // 魂火经验补偿倍率，经模拟器校准使 7 分钟升级次数落在 28–36
export const designTime = (t) => (Number.isFinite(t) ? t / PACE : 0);
export const designMinutes = (t) => designTime(t) / 60;
export const WATCH_NAMES = ['', '一更', '二更', '三更', '四更', '五更', '鸡鸣'];

// 夜色遮罩：一更 0.15 → 五更 0.75，鸡鸣归 0；无尽模式为「残夜」
export const DARKNESS = {
  watch1: 0.15,
  watch5: 0.75,
  dawn: 0,
  endless: 0.45,
  smooth: 6, // 每次换更时用多少秒平滑过渡
};

// ───────────────────────── 四门流派标签 ─────────────────────────
export const SCHOOL_TAGS = {
  zhenhun: { id: 'zhenhun', name: '镇魂', desc: '震慑控场·破甲鸣锣' },
  daofa: { id: 'daofa', name: '道法', desc: '暴击天雷·穿刺急敕' },
  zhizha: { id: 'zhizha', name: '纸扎', desc: '纸兵疾攻·墨纸裂伤' },
  yangyan: { id: 'yangyan', name: '阳炎', desc: '烈焰扩域·灼魂净夜' },
};
export const SCHOOL_TAG_IDS = ['zhenhun', 'daofa', 'zhizha', 'yangyan'];
export const SCHOOL_NAMES = {
  zhenhun: '镇魂',
  daofa: '道法',
  zhizha: '纸扎',
  yangyan: '阳炎',
};

// ───────────────────────── 玩家 ─────────────────────────
export const PLAYER_BASE = {
  r: 12,
  maxHp: 100,
  speed: 102.7,
  armor: 0,
  pickupRange: 64, // 魂火吸附半径
  collectRadius: 16, // 实际拾取距离（叠加玩家半径）
  critChance: 0.05,
  critMult: 2,
  hurtFlash: 0.25,
  hurtInvuln: 0.24, // 受击无敌帧秒数
  hurtPushRadius: 42, // 受击护体震退半径
  hurtPushForce: 160, // 受击护体震退速度脉冲
};

// 竖屏纯触控微操：甩指「踏罡步」瞬闪与「擦弹破煞」
export const DASH = {
  cd: 3.4,
  duration: 0.18,
  speedMul: 2.85,
  invuln: 0.24,
  sealRadius: 72,
  sealDmgBase: 28,
  sealDmgPerLv: 4,
  sealStun: 0.8,
  strawshoesSpeedBonus: 0.18,
  strawshoesSpeedDur: 1.5,
  strawshoesCdReduce: 0.6,
};

export const GRAZE = {
  margin: 20,
  cd: 0.32,
  ultGain: 12,
};

// 踏罡破招：瞬闪掠近蓄力/引信中的邪祟或夜主，打断普通敌施法并赐破绽易伤与攒气
export const COUNTER_BREAK = {
  radiusBonus: 26,
  dmgBase: 42,
  dmgPerLv: 8,
  stunDur: 1.5,
  vulnDur: 3.5,
  vulnPct: 0.28,
  ultGain: 14,
  comboExtend: 1.5,
  perEnemyCd: 2.2,
  windupBonusPct: 0.15,
};

// 护体魂障碎盾破煞震波：护盾抵挡受击时清弹、震晕并震退四周邪祟
export const SHIELD_BREAK = {
  radius: 112,
  dmgBase: 26,
  dmgPerLv: 6,
  stunDur: 0.65,
  knock: 240,
  clearBullets: 6,
  comboExtend: 1.2,
};

// 绝技四门共鸣：释放大招时依主修四门流派（≥2 / ≥4 件）触发额外道法神通
export const ULT_SCHOOL_RESONANCE = {
  zhenhun: { invuln: [1.0, 1.5], clearR: [230, 270], waveR: [185, 225], dmgMul: [0.35, 0.55], stun: [0.85, 1.2] },
  daofa: { strikes: [2, 4], strikeRadius: 60, strikeDmgMul: 0.45, ultRefund: [6, 10] },
  zhizha: { imps: [2, 3], speed: 305, dmgBase: 20, dmgPerLv: 4, blastR: 56 },
  yangyan: { burnR: [200, 245], burnSec: 3.5, burnBase: 12, burnPerLv: 3, surgeSec: 2.4, areaBonus: 0.10, lightBonus: 0.22 },
};

// 连斩破煞狂潮：五阶动态斩妖连斩收益（数值集中管理，跨端严格确定性）
export const COMBO_CONFIG = {
  duration: 2.6,        // 单次击杀续命秒数（与既有单测契约一致）
  dashExtend: 1.2,      // 踏罡步瞬闪续命秒数
  grazeExtend: 1.2,     // 擦弹破煞续命秒数
  maxDuration: 4.0,     // 连斩维持时间上限
  hurtKeepRatio: 0.65,  // 受击保留 65% 连斩（平滑容错，不瞬间清零）
  burstRadius: 112,     // 连斩升阶破煞气浪半径
  burstClearBullets: 6, // 升阶破煞震碎敌弹上限
  burstKnock: 185,      // 升阶破煞震退力度
  burstBaseDmg: 22,     // 升阶破煞基础伤害（乘以阶数与等级成长）
  burstPerLvDmg: 4,
};

export const COMBO_TIERS = [
  { tier: 1, min: 15,  name: '破邪',     short: '破', speedPct: 0.04, dmgPct: 0,    critChance: 0,    ultChargePct: 0,    pickupPct: 0.10 },
  { tier: 2, min: 40,  name: '斩祟',     short: '斩', speedPct: 0.07, dmgPct: 0.06, critChance: 0,    ultChargePct: 0,    pickupPct: 0.18 },
  { tier: 3, min: 80,  name: '诛夜',     short: '诛', speedPct: 0.10, dmgPct: 0.12, critChance: 0,    ultChargePct: 0.15, pickupPct: 0.26 },
  { tier: 4, min: 150, name: '镇岳',     short: '镇', speedPct: 0.12, dmgPct: 0.18, critChance: 0.05, ultChargePct: 0.22, pickupPct: 0.35 },
  { tier: 5, min: 250, name: '天师降世', short: '师', speedPct: 0.15, dmgPct: 0.24, critChance: 0.08, ultChargePct: 0.30, pickupPct: 0.45 },
];

const EMPTY_COMBO_TIER = Object.freeze({
  tier: 0, min: 0, name: '', short: '', speedPct: 0, dmgPct: 0, critChance: 0, ultChargePct: 0, pickupPct: 0,
});

/** 根据当前连斩数返回对应阶梯对象（未达 1 阶返回零加成空阶梯） */
export function comboTierFor(combo) {
  const c = typeof combo === 'number' && Number.isFinite(combo) ? Math.floor(combo) : 0;
  for (let i = COMBO_TIERS.length - 1; i >= 0; i--) {
    if (c >= COMBO_TIERS[i].min) return COMBO_TIERS[i];
  }
  return EMPTY_COMBO_TIER;
}

/** 返回当前连斩所处阶数（0..5） */
export function comboTierIndex(combo) {
  return comboTierFor(combo).tier;
}

export const HAZARDS = {
  chance: 0.55,
  safeRadius: 225, // 避开出生点与开局奇遇神龛圈
  ultGain: 10,
  comboExtend: 1.5,
  chainDmgStep: 0.25,
  chainRadiusStep: 0.14,
  chainMaxMul: 1.75,
  barrelR: 15,
  barrelHp: 26,
  barrelBlastR: 96,
  barrelDmgBase: 85,
  barrelDmgPerWatch: 32,
  barrelEmberLife: 3.0,
  barrelEmberTick: 0.35,
  barrelEmberDmgMul: 0.22,
  barrelBonusKills: 4,
  barrelBonusCoins: 8,
  barrelBonusXp: 6,
  bellR: 15,
  bellTouchR: 28,
  bellHasteDur: 3.5,
  bellSpeedPct: 0.16,
  bellPickupPct: 0.35,
  sealR: 15,
  sealHp: 22,
  sealWaveR: 120,
  sealStun: 2.2,
  sealVulnDur: 4.0,
  sealVulnPct: 0.25,
  sealClearBullets: 10,
};

export const REVIVE = {
  invuln: 3, // 复活无敌秒数
  mainMax: 1,
  endlessMax: 1,
};

export const REROLL = {
  free: 2, // 每局免费刷新
  adGrant: 3, // 每次广告 +3
  adGrantMax: 2, // 每局最多看 2 次
};

// ───────────────────────── 经验曲线（PLAN §4.1）─────────────────────────
/** 从 L 级升到 L+1 级需要的经验 */
export function xpForLevel(L) {
  const k = L - 1;
  return 5 + 6 * k + 0.35 * k * k;
}

// ───────────────────────── 伤害规则（PLAN §4.2）─────────────────────────
export const DAMAGE = {
  cooldownFloor: 0.55, // 冷却 = 基础 × max(0.55, 1 − Σ冷却缩减)
  minTaken: 1, // 受到伤害 = max(1, 原始 − 护甲)
  hitFlash: 0.12,
  overflowMult: 1.12, // 溢出签：伤害 ×1.12（乘算）
  critKnockMul: 1.35, // 暴击额外击退倍率
};

/** 冷却倍率（带下限） */
export function cooldownMul(cdr, floor = DAMAGE.cooldownFloor) {
  return Math.max(floor, 1 - cdr);
}

/** 玩家实际受到的伤害 */
export function damageTaken(raw, armor) {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const a = Number.isFinite(armor) ? armor : 0;
  // 护甲再厚也至少吃下原伤害的 25%（防止叠甲后普通邪祟只能刮 1 点血）
  return Math.max(DAMAGE.minTaken, Math.ceil(raw * 0.25), raw - a);
}

/** 期望伤害公式：D = B × (1 + Σ增伤%) × Crit × M开光 × 溢出 */
export function computeDamage(base, dmgPct, crit, evoMult = 1, overflow = 1, critMult = PLAYER_BASE.critMult) {
  return base * (1 + dmgPct) * (crit ? critMult : 1) * evoMult * overflow;
}

// ───────────────────────── 敌人（PLAN §3.2 + F10）─────────────────────────
// hp/speed/dmg 为基础值；xp 为掉落魂火经验；r 为碰撞半径
export const ENEMIES = {
  paperkid: { name: '纸扎童子', hp: 10, speed: 50, dmg: 5, r: 11, xp: 1 },
  shade: { name: '影祟', hp: 6, speed: 72, dmg: 4, r: 10, xp: 1 },
  lanternghost: { name: '灯笼鬼', hp: 29, speed: 40, dmg: 7, r: 15, xp: 2.9 },
  weasel: { name: '黄皮子', hp: 24, speed: 70, dmg: 8, r: 12, xp: 1.85 },
  sedan: { name: '纸轿子', hp: 115, speed: 30, dmg: 10, r: 20, xp: 3.0 },
  drowned: { name: '水鬼', hp: 58, speed: 50, dmg: 12, r: 13, xp: 2.2 },
  suona: { name: '吹鼓鬼', hp: 53, speed: 44, dmg: 8, r: 14, xp: 1.7 },
  paperbride: { name: '红衣纸新娘', hp: 68, speed: 56, dmg: 11, r: 13, xp: 1.6 },
  cinder: { name: '阴火骷髅', hp: 31, speed: 64, dmg: 8, r: 12, xp: 0.95 },
  archer_ghost: { name: '纸射手', hp: 37, speed: 46, dmg: 9, r: 12, xp: 1.9 },
  firecracker_boy: { name: '爆竹童子', hp: 28, speed: 82, dmg: 8, r: 11, xp: 1.8 },
  twin_paper: { name: '剪纸双生', hp: 52, speed: 54, dmg: 9, r: 15, xp: 2.3 },
  shaman: { name: '纸钱妖师', hp: 74, speed: 44, dmg: 10, r: 14, xp: 2.6 },
  water_lurker: { name: '沉水鬼', hp: 46, speed: 58, dmg: 11, r: 13, xp: 2.1 },
  paper_raft: { name: '浮木纸妖', hp: 62, speed: 74, dmg: 10, r: 16, xp: 2.4 },
  water_puller: { name: '拉脚水怪', hp: 50, speed: 60, dmg: 9, r: 12, xp: 2.2 },
  horse: { name: '纸马将军', hp: 2800, speed: 58, dmg: 11, r: 30, xp: 38, boss: true },
  umbrella: { name: '无面伞女', hp: 58000, speed: 52, dmg: 38, r: 28, xp: 75, boss: true },
  youshen: { name: '夜游神', hp: 132000, speed: 58, dmg: 64, r: 40, xp: 0, boss: true },
  hebo_wedding: { name: '河神夜婚', hp: 168000, speed: 56, dmg: 76, r: 38, xp: 0, boss: true },
};
export const ENEMY_IDS = Object.keys(ENEMIES);
export const REGULAR_ENEMY_IDS = ENEMY_IDS.filter((k) => !ENEMIES[k].boss);
export const BOSS_IDS = ENEMY_IDS.filter((k) => !!ENEMIES[k].boss);
export const ENEMY_NAMES = Object.fromEntries(Object.entries(ENEMIES).map(([k, v]) => [k, v.name]));
export const MAX_ENEMY_RADIUS = 40;

export const ENEMY_AI = {
  contactCd: 0.48, // 同一只敌人两次接触伤害的间隔
  separation: 0.55, // 软分离强度（每帧推开重叠量的比例）
  playerSoftSepRatio: 0.85, // 与玩家最小贴合半径系数（防钻入圆心粘人，同时保留接触判定）
  playerSoftPush: 0.65, // 玩家软分离回推系数
  contactBounce: 95, // 普通怪撞击玩家后的微回弹速度
  knockbackDecay: 0.008, // 击退速度每秒保留比例（调优打击反馈）
  maxKnockbackSpeed: 460, // 击退速度上限
  slowMul: 0.5, // 被减速时移速倍率
  // 黄皮子：靠近后停顿蓄力，再定速直线扑击（与分钟移速成长解耦）
  weasel: { triggerDist: 175, pause: 0.72, dashSpeed: 255, dashMul: 3.4, dashTime: 0.52, recover: 1.4 },
  // 纸轿子：打破后裂成 4 个纸扎童子（带短暂出生攻击保护与外扩冲量）
  sedan: { splitCount: 4, splitType: 'paperkid', splitSpread: 26, splitGrace: 0.40, splitImpulse: 135 },
  // 水鬼：减速光环
  drowned: { auraRadius: 88, playerSlow: 0.80, wellMin: 260, wellMax: 720 },
  // 吹鼓鬼：鼓乐增益光环（不叠加）
  suona: { auraRadius: 135, speedBuff: 1.22, dmgBuff: 1.20, holdDist: 165, retreatDist: 95 },
  // 红衣纸新娘：中距游走抛射纸钱弹
  paperbride: {
    preferMin: 149, preferMax: 224, fireCd: 1.12, firstFireMin: 0.48, firstFireMax: 0.90,
    fireRange: 368, bulletSpeed: 236, bulletDmg: 18, bulletR: 7, bulletLife: 3.4, bulletStyle: 'paperMoney',
  },
  // 阴火骷髅：毙命后留阴火核延时爆裂（敌我皆伤）
  cinder: { fuseTime: 0.90, blastRadius: 68, enemyBlastMul: 1.5, playerBlastDmg: 17 },
  // 纸射手：停在中距，0.8s 朱砂准线预警后射出 3 连纸镖逼玩家横移
  archer_ghost: {
    preferMin: 155, preferMax: 235, fireCd: 2.85, firstFireMin: 0.90, firstFireMax: 1.50,
    windup: 0.80, shots: 3, spread: 0.16, fireRange: 365, telegraphLen: 305, telegraphWidth: 14,
    bulletSpeed: 265, bulletDmg: 10, bulletR: 6, bulletLife: 2.4, bulletStyle: 'paperDart',
  },
  // 爆竹童子：疾奔至近身后定身 1.0s 引信灼亮再范围自爆，同时炸伤周围其他邪祟
  firecracker_boy: {
    triggerDist: 56, fuseTime: 1.0, blastRadius: 74, enemyBlastMul: 1.85, playerBlastDmg: 14,
  },
  // 剪纸双生：死亡分裂成 2 个小体，小体死亡再分裂一次（最多 2 层）
  twin_paper: {
    maxDepth: 2, splitCount: 2, spread: 20, grace: 0.36, impulse: 120,
    hpMulByDepth: [1, 0.45, 0.25], rMulByDepth: [1, 0.78, 0.60],
  },
  // 纸钱妖师：远离玩家游走，每 6 秒召唤 4 只纸扎童子并给周围普通敌人套上纸甲护盾
  shaman: {
    retreatDist: 190, holdDist: 265, castCd: 6.0, firstCastMin: 2.2, firstCastMax: 3.8,
    summonCount: 4, summonDist: 34, shieldRadius: 145, maxShieldTargets: 8,
  },
  // 沉水鬼：潜行减伤疾近，临身破水蓄势猛扑
  water_lurker: {
    submergeDr: 0.55, submergeSpeedMul: 1.24, ambushDist: 92, windup: 0.42,
    lungeSpeed: 248, lungeTime: 0.38, recover: 2.4,
  },
  // 浮木纸妖：沿河道横向疾滑，对准高度后直线猛撞
  paper_raft: {
    glideXMul: 1.38, ramTriggerY: 52, ramRange: 295, windup: 0.54,
    ramSpeed: 286, ramTime: 0.62, recover: 1.85,
  },
  // 拉脚水怪：中近距蓄势出手拉拽，将玩家往河水或自身方向拖拽
  water_puller: {
    tetherRange: 142, windup: 0.45, pullTime: 0.56, pullSpeed: 72, pullCd: 2.75,
  },
};

export const BOSS_AI = {
  spawnDist: 430,
  hpMul: 1.65, // Boss 血量整体倍率（校准后）
  firstAttackDelay: 1.5,
  knockbackMul: 0.08,
  leashDist: 700, // 超出这个距离 Boss 会被拉回
  horse: {
    chase: 2.9, windup: 1.02, chargeSpeed: 384, chargeTime: 0.52, gap: 0.27, charges: 3, rest: 1.85,
    rewindMul: 0.65, // 连冲之间的再蓄力 = gap + windup × 0.65
    chargeDmgMul: 1.12,
  },
  umbrella: {
    shieldTime: 5, openTime: 4, shieldDr: 0.7, spinSpeed: 2.45, shieldMoveMul: 0.52, firstRingDelay: 0.3,
    ringInterval: 0.39, ringCount: 24, bulletSpeed: 212, bulletDmg: 50, bulletR: 7, bulletLife: 6,
  },
  youshen: {
    hpMul: 2.55,
    phase2At: 0.88, phase3At: 0.73,
    summonInterval: 2.85, summonCount: 12, summonTypes: ['shade', 'weasel', 'drowned', 'lanternghost'], summonDist: 135,
    spiralInterval: 0.08, spiralArms: 4, spiralTurn: 0.33,
    bulletSpeed: 215, bulletDmg: 42, bulletR: 7, bulletLife: 5.5,
    enrageSpeedMul: 1.60, enrageSummonInterval: 2.50, enrageRingInterval: 0.48, enrageRingCount: 22, ringTurn: 0.2,
    lungeEvery: 4.9, lungeWindup: 0.78, lungeSpeed: 450, lungeTime: 0.42, lungeDmgMul: 1.55, lungeRecover: 0.32,
  },
  hebo_wedding: {
    hpMul: 2.90,
    phase2At: 0.65,
    phase3At: 0.30,
    // 一阶段：红轿二连冲 + 吹鼓鬼护轿
    chase: 2.4, windup: 0.84, chargeSpeed: 396, chargeTime: 0.50, gap: 0.26, charges: 2, rest: 1.55,
    chargeDmgMul: 1.35, summonInterval: 5.2, summonCount: 3, summonTypes: ['suona', 'paperbride'], summonDist: 120,
    // 二阶段：沧浪横街水墙（留木板桥安全口）+ 扇形水珠
    waveEvery: 4.1, waveTelegraph: 0.95, waveSpeed: 215, waveHalfH: 22, waveSafeHalfW: 48, waveLife: 3.1, waveDmg: 48,
    fanEvery: 1.45, fanShots: 5, fanSpread: 0.22, bulletSpeed: 215, bulletDmg: 44, bulletR: 7, bulletLife: 4.6,
    // 三阶段：万灯锁魂四阵眼护盾（打碎全部阵眼破盾易伤）
    wardCount: 4, wardDist: 126, wardHpRatio: 0.042, wardShieldDr: 0.80, wardOrbitSpeed: 0.95,
    wardRecastCd: 11.5, wardExposeSec: 4.5, wardExposeVuln: 0.35, ringEvery: 0.88, ringCount: 16,
  },
};

// 精英：普通敌人的强化版与词缀
export const ELITE = {
  baseChance: 0.030,
  perNight: 0.005, // 夜色每级额外概率
  perMinute: 0.0078, // 二更后随分钟递增精英率
  hpMul: 11.5,
  rMul: 1.35,
  dmgMul: 1.66,
  xpMul: 1.92,
  speedMul: 1.05,
  bannerChance: 0.06, // 精英额外掉招魂幡的概率
};

export const ELITE_AFFIXES = {
  paper_armor: { id: 'paper_armor', name: '纸甲', armorHits: 6, dmgReduce: 0.35, kbResist: 0.55 },
  swift_step: { id: 'swift_step', name: '疾行', speedMul: 1.32, slowMul: 0.5 },
  soul_fire: {
    id: 'soul_fire', name: '阴火', fireInterval: 1.58, fireRange: 348, bulletCount: 3, spread: 0.30,
    bulletSpeed: 180, bulletDmg: 17, bulletR: 6, bulletLife: 3.2,
  },
  mirror_twin: { id: 'mirror_twin', name: '分身', splitAtHpRatio: 0.5, twinHpRatio: 0.42, twinOffset: 24 },
  treasure_bearer: { id: 'treasure_bearer', name: '藏宝', hpMul: 1.25, bonusCoins: 12, bunChance: 0.65 },
};
export const ELITE_AFFIX_IDS = Object.keys(ELITE_AFFIXES);

// 巡更小头目：按 0.7 节奏落在 1:45、4:12 与 5:01 必落供盒，扩充 6+6 开光节奏
export const MINI_WARDERS = [
  { id: 'warder_150', time: Math.round(150 * PACE), type: 'sedan', affix: 'paper_armor', name: '巡街轿头', hpMul: 1.55, rMul: 1.15, chest: true },
  { id: 'warder_360', time: Math.round(360 * PACE), type: 'paperbride', affix: 'soul_fire', name: '冥婚喜娘', hpMul: 2.85, rMul: 1.2, chest: true },
  { id: 'warder_430', time: Math.round(430 * PACE), type: 'suona', affix: 'mirror_twin', name: '催命吹鼓头', hpMul: 3.0, rMul: 1.22, chest: true },
];

// ───────────────────────── 刷怪（PLAN §4.3 + §4.4 + v3 6+6 校准）─────────────────────────
export const SPAWN = {
  cap: 300, // 同屏上限（适配 6+6 割草规模）
  ringMin: 430,
  ringMax: 510,
  despawnDist: 820, // 超出这个距离的普通敌人被回收到前方圆环
  bossSpawnMul: 0.55, // 精英夜主在场时刷怪倍率
  youshenSpawnMul: 0.45,
  minuteHpGrowth: 0.72, // 经模拟器校准，使非 Boss 时段压力比落在 0.60–0.95
  minuteHpGrowth2: 0.090,
  nightHpGrowth: 0.15, // HP × (1 + 0.15N)
  rateA: 1.52,
  rateB: 0.62,
  rateC: 0.043,
  rateMul: 0.805,
  hpMul: 1.92,
  watch1LateAt: Math.round(52 * PACE), // 一更后半（36s）灯笼鬼开始从巷口飘出
  watch2LateAt: Math.round(202 * PACE), // 二更后半（141s）纸轿、黄皮子与纸射手入场
  watch3LateAt: Math.round(300 * PACE), // 三更后半（210s）红衣纸新娘、剪纸双生与水鬼入场
  // 平滑移速成长曲线：杜绝后期全屏超速粘死
  minuteSpeedGrowth: 0.032,
  speedGrowthCap: 1.35,
  minuteDmgGrowth: 0.20,
  minuteDmgGrowth2: 0.044,
  dmgGrowthCap: 4.85,
};

// 合围：每隔一段时间在玩家四周刷一圈同种敌人向内收拢（考验突围走位）
export const WAVES = {
  enabled: true,
  firstAt: Math.round(95 * PACE),
  every: Math.round(26 * PACE),
  baseCount: 18,
  perMinute: 5.5, // 每分钟多几只
  maxCount: 66,
  radius: 315,
  types: { 1: 'paperkid', 2: 'lanternghost', 3: 'lanternghost', 4: 'weasel', 5: 'drowned' },
};

/** 敌人移速 / 接触伤害的分钟成长倍率 */
export function enemySpeedScale(m) {
  return Math.min(SPAWN.speedGrowthCap, 1 + SPAWN.minuteSpeedGrowth * m);
}
export function enemyDmgScale(m) {
  const raw = 1 + SPAWN.minuteDmgGrowth * m + (SPAWN.minuteDmgGrowth2 || 0) * m * m;
  return SPAWN.dmgGrowthCap ? Math.min(SPAWN.dmgGrowthCap, raw) : raw;
}

/** 每秒刷怪数 S(m) = a + b·m + c·m² */
export function spawnRate(m) {
  return (SPAWN.rateA + SPAWN.rateB * m + SPAWN.rateC * m * m) * SPAWN.rateMul;
}

/** 敌人生命成长倍率；endlessK 为进入无尽后的分钟数 */
export function enemyHpScale(m, night, endlessK = 0) {
  const n = Number.isFinite(+night) ? Math.max(0, Math.min(MAX_NIGHT, +night)) : 0;
  return SPAWN.hpMul * (1 + SPAWN.minuteHpGrowth * m + SPAWN.minuteHpGrowth2 * m * m) * (1 + SPAWN.nightHpGrowth * n) * Math.pow(ENDLESS.hpGrowth, endlessK);
}

// 每更的刷怪权重（第 5 更同样用于无尽；1b/2b/3b 为后半更过渡）
export const ROSTER = {
  1: { paperkid: 70, shade: 30 },
  '1b': { paperkid: 32, shade: 18, lanternghost: 50 },
  2: { paperkid: 6, shade: 8, lanternghost: 60, cinder: 14, suona: 12 },
  '2b': { paperkid: 6, shade: 8, lanternghost: 36, weasel: 8, sedan: 16, cinder: 8, suona: 8, archer_ghost: 10 },
  3: { paperkid: 14, shade: 16, lanternghost: 20, weasel: 9, sedan: 10, cinder: 8, suona: 6, paperbride: 3, archer_ghost: 7, firecracker_boy: 7 },
  '3b': { paperkid: 4, shade: 8, lanternghost: 8, weasel: 13, sedan: 10, drowned: 9, cinder: 8, suona: 6, paperbride: 14, archer_ghost: 7, firecracker_boy: 6, twin_paper: 7 },
  4: { paperkid: 4, shade: 8, lanternghost: 7, weasel: 13, sedan: 9, drowned: 11, cinder: 8, suona: 5, paperbride: 12, archer_ghost: 6, firecracker_boy: 6, twin_paper: 6, shaman: 5 },
  5: { paperkid: 5, shade: 10, lanternghost: 8, weasel: 12, sedan: 7, drowned: 13, cinder: 8, suona: 5, paperbride: 8, archer_ghost: 6, firecracker_boy: 6, twin_paper: 6, shaman: 6 },
};

// Boss 时间轴（按 7 分钟主线比例落在 2:48 / 5:36 / 7:00）
export const BOSS_TIMELINE = [
  { time: Math.round(240 * PACE), type: 'horse', chest: true },
  { time: WATCH5_TIME, type: 'umbrella', chest: true },
  { time: MAIN_DURATION, type: 'youshen', chest: false, final: true },
];

// 河灯水口专属巡更头目、刷怪权重与夜主时间轴（换掉第 2、3 尊夜主，终局讨伐河神夜婚）
export const HEDENG_MINI_WARDERS = [
  { id: 'warder_150', time: Math.round(150 * PACE), type: 'paper_raft', affix: 'swift_step', name: '河口引轿', hpMul: 1.75, rMul: 1.18, chest: true },
  { id: 'warder_360', time: Math.round(360 * PACE), type: 'water_lurker', affix: 'soul_fire', name: '深水暗鬼', hpMul: 3.0, rMul: 1.22, chest: true },
  { id: 'warder_430', time: Math.round(430 * PACE), type: 'suona', affix: 'mirror_twin', name: '夜水鼓头', hpMul: 3.0, rMul: 1.22, chest: true },
];

export const HEDENG_ROSTER = {
  1: { paperkid: 52, shade: 26, water_lurker: 22 },
  '1b': { paperkid: 22, shade: 14, lanternghost: 30, water_lurker: 20, paper_raft: 14 },
  2: { paperkid: 16, shade: 12, lanternghost: 24, water_lurker: 18, paper_raft: 16, water_puller: 8, suona: 6 },
  '2b': { paperkid: 10, shade: 10, lanternghost: 16, water_lurker: 16, paper_raft: 16, water_puller: 14, suona: 8, archer_ghost: 10 },
  3: { paperkid: 8, shade: 10, drowned: 12, water_lurker: 16, paper_raft: 16, water_puller: 14, paperbride: 8, suona: 8, firecracker_boy: 8 },
  '3b': { shade: 6, drowned: 14, water_lurker: 16, paper_raft: 15, water_puller: 15, paperbride: 12, suona: 6, twin_paper: 8, archer_ghost: 8 },
  4: { drowned: 14, water_lurker: 16, paper_raft: 15, water_puller: 15, paperbride: 12, suona: 6, twin_paper: 8, shaman: 7, cinder: 7 },
  5: { drowned: 14, water_lurker: 17, paper_raft: 16, water_puller: 16, paperbride: 10, suona: 6, twin_paper: 7, shaman: 7, cinder: 7 },
};

export const HEDENG_BOSS_TIMELINE = [
  { id: 'hedeng_b1', time: Math.round(240 * PACE), type: 'horse', chest: true },
  { id: 'hedeng_b2', time: WATCH5_TIME, type: 'youshen', hpMulOverride: 0.34, chest: true, final: false },
  { id: 'hedeng_b3', time: MAIN_DURATION, type: 'hebo_wedding', chest: false, final: true },
];

// ───────────────────────── 无尽（PLAN §4.5）─────────────────────────
export const ENDLESS = {
  hpGrowth: 1.22, // 每分钟 ×1.22
  rateMinuteCap: 14, // 刷怪公式的分钟数上限（反正受 cap 限制）
  bossEvery: 150, // 无尽中每 150 秒来一只夜主（轮换），掉供盒
  bossCycle: ['horse', 'umbrella'],
  bossHpMul: 2.0, // 无尽夜主在 ×1.22^k 之外的额外倍率
};

// ───────────────────────── 开光总则（F3 / F4）─────────────────────────
export const EVOLUTION = {
  evoCdMul: 0.82, // 开光神兵全局攻击冷却 ×0.82
  pairedMasteryMul: 1.18, // 拥有本命配对法器时开光伤害额外 ×1.18
  resonanceCount: 3, // 同门流派器物 ≥ 3 件即可共鸣开光
};

// ───────────────────────── 武器（12 把：经典 8 + 新增 4）─────────────────────────
export const WEAPONS = {
  gong: {
    name: '更锣', pair: 'clapper', tags: ['zhenhun'], evoName: '五更鸣锣',
    evoDesc: '三叠震魂波聚怪易伤，末响震碎近身敌弹并重创定身',
    evoMult: 1.85,
    dmg: [14, 19, 25, 31, 38], radius: [70, 80, 90, 100, 110], cd: [2.2, 2.05, 1.9, 1.75, 1.6],
    knockback: 155, pulseLife: 0.35,
    evo: {
      pulses: 3, interval: 0.22, waveRadius: 140, finalRadius: 178, pullForce: 135,
      safeInnerR: 54, staggerStun: 0.45, finalStun: 0.90, vulnDur: 3.0, vulnPct: 0.25,
      finalDmgMul: 1.45, finalKnock: 220, stun: 0.90,
    },
  },
  lantern: {
    name: '灯笼', pair: 'censer', tags: ['yangyan'], evoName: '长明灯',
    evoDesc: '双层火莲疾速灼烧并刻印阳炎，亡魂爆裂、夜主六叠爆燃、照亮扩域',
    evoMult: 1.88,
    count: [2, 2, 3, 3, 4], dmg: [11, 14, 18, 22, 27], tick: 0.42,
    orbitR: [62, 66, 70, 74, 78], hitR: 21, angSpeed: 3.1, knockback: 14,
    evo: {
      ringRadius: 115, innerLotusRadius: 64, tick: 0.25, ringTick: 0.25,
      ringDmgMul: 0.78, innerLotusMul: 0.42, markDuration: 3.0,
      burstRadius: 68, burstDmgMul: 1.35, bossStacks: 6, bossFlareDmgMul: 2.3, bossFlareRadius: 85,
      lightBonusPct: 0.25,
    },
  },
  talisman: {
    name: '符纸', pair: 'cinnabar', tags: ['daofa'], evoName: '天师符阵',
    evoDesc: '齐射增符穿透连锁，首中布下八卦天雷阵四落神雷',
    evoMult: 1.88,
    count: [1, 2, 3, 3, 4], dmg: [12, 15, 18, 21, 25], cd: [1.0, 0.96, 0.92, 0.88, 0.84],
    speed: 350, life: 1.6, r: 8, turnRate: 7.5, seekRange: 290, knockback: 16,
    evo: {
      bonusCount: 2, pierce: 3, chain: 2, chainRange: 135, chainDmgMul: 0.55,
      arrayRadius: 95, arrayLife: 1.8, arrayStrikes: 4, arrayInterval: 0.42, arrayDmgMul: 0.55,
    },
  },
  brush: {
    name: '墨笔', pair: 'inkstone', tags: ['zhizha'], evoName: '泼墨山河',
    evoDesc: '周天泼墨横扫全屏，破空墨浪贯穿群祟并铺开镇邪墨河',
    evoMult: 1.95,
    dmg: [24, 32, 41, 51, 62], spread: [105, 118, 132, 146, 160], radius: [100, 106, 112, 118, 125],
    cd: [1.28, 1.22, 1.16, 1.10, 1.04], arcLife: 0.22, knockback: 110,
    evo: {
      slashRadiusBonus: 24, arcLife: 0.32, waveSpeed: 480, waveRange: 360, waveRadius: 28, waveDmgMul: 0.85,
      poolRadius: 80, poolLife: 2.8, poolTick: 0.38, poolDmgMul: 0.45,
    },
  },
  coinsword: {
    name: '铜钱剑', pair: 'bagua', tags: ['daofa'], evoName: '七星剑阵',
    evoDesc: '北斗七剑索敌往返穿刺，每七剑引发星芒裂阵爆斩',
    evoMult: 1.86,
    dmg: [16, 21, 26, 32, 38], count: [1, 2, 2, 2, 3], cd: [1.62, 1.55, 1.48, 1.42, 1.36],
    range: 225, speed: 380, r: 12, spreadAngle: 0.28, knockback: 28,
    evo: {
      swords: 7, seekRange: 315, speed: 460, range: 315,
      cleaveEvery: 7, cleaveRadius: 75, cleaveDmgMul: 1.35,
    },
  },
  paperman: {
    name: '纸人', pair: 'scissors', tags: ['zhizha'], evoName: '纸扎仪仗',
    evoDesc: '内卫纸甲拦弹护主，外阵红衣纸骑疾驰穿阵冲杀',
    evoMult: 1.88,
    count: [1, 2, 2, 3, 3], dmg: [12, 16, 20, 25, 31], speed: 220, atkCd: 0.30, r: 13,
    seekRange: 300, leash: 520, knockback: 26,
    evo: {
      count: 8, guards: 3, guardR: 52, guardAngSpeed: 2.4, guardBlockR: 15, guardBlockCd: 1.2, guardHitR: 22, guardAtkCd: 0.32,
      cavalry: 4, cavalrySpeed: 320, seekRange: 420, leash: 560, chargeDur: 0.28,
      cavalryHitCd: 0.32, cavalryDmgMul: 1.10, cavalryKnock: 55,
    },
  },
  firecracker: {
    name: '爆竹', pair: 'tinder', tags: ['yangyan'], evoName: '满堂红',
    evoDesc: '多枚红炮齐投，落地绽开六瓣莲花连爆并留灼热余烬场',
    evoMult: 2.15,
    dmg: [24, 32, 40, 49, 58], cd: [2.5, 2.35, 2.2, 2.0, 1.8], radius: [55, 58, 62, 66, 72],
    count: [1, 1, 2, 2, 3], flight: 0.50, range: 275, sample: 12, densityR: 65, knockback: 120,
    evo: {
      bonusCount: 1, flight: 0.44, mainRadiusMul: 1.15, lotusCount: 6, lotusDelay: 0.06,
      lotusSpreadMul: 0.78, lotusRadiusMul: 0.72, lotusDmgMul: 0.40,
      emberLife: 2.0, emberTick: 0.40, emberDmgMul: 0.24,
    },
  },
  bell: {
    name: '铜铃', pair: 'redstring', tags: ['zhenhun'], evoName: '千铃引魂',
    evoDesc: '铃音三十二重裂变清群，孤立夜主承受四叠递增摄魂回响',
    evoMult: 1.92,
    bounces: [4, 5, 6, 7, 8], dmg: [14, 19, 24, 30, 37], cd: [1.4, 1.35, 1.3, 1.25, 1.2],
    range: 245, chainRange: 165, chainLife: 0.25, knockback: 16,
    evo: { forks: 2, maxHits: 32, echoHits: 4, echoStepPct: 0.16, echoDelay: 0.08 },
  },
  compass: {
    name: '罗盘', pair: 'soulwick', tags: ['daofa'], evoName: '天星定穴盘',
    evoDesc: '定穴磁阵强力牵引群祟并附破绽，收阵连爆两重天星余震',
    evoMult: 1.90,
    dmg: [14, 18, 23, 29, 36], radius: [78, 84, 90, 96, 104], cd: [2.75, 2.62, 2.50, 2.38, 2.25],
    count: [1, 1, 1, 1, 1], range: 265, fieldLife: 2.0, tick: 0.36, tickDmgMul: 0.46,
    blastDmgMul: 1.35, pullForce: 115, knockback: 0,
    evo: {
      radiusMul: 1.18, fieldLife: 2.5, tick: 0.32, pullForce: 195, tickDmgMul: 0.50,
      blastDmgMul: 1.25, aftershocks: 2, vulnDur: 2.5, vulnPct: 0.25,
    },
  },
  soulbanner: {
    name: '招魂幡', pair: 'glutinous', tags: ['zhenhun'], evoName: '无常勾魂幡',
    evoDesc: '巨幡往返横扫破除纸甲伞盾，残血斩杀并凝聚护体魂障抵挡伤害',
    evoMult: 1.95,
    dmg: [22, 30, 39, 49, 60], radius: [108, 114, 120, 128, 136], spread: [115, 120, 125, 130, 140],
    cd: [1.9, 1.8, 1.7, 1.6, 1.5], knockback: 135, sweepLife: 0.28,
    vulnDur: 2.5, vulnPct: 0.20, killsPerShield: 45, shieldCd: 14, shieldMax: 1,
    evo: {
      radiusMul: 1.14, spread: 210, doubleSweepDelay: 0.18, secondDmgMul: 1.15,
      executeHpRatio: 0.45, executeBonusMul: 1.20, vulnDur: 4.0, vulnPct: 0.30,
      stunDur: 0.65, killsPerShield: 32, bossHitsPerShield: 8, shieldCd: 10, shieldMax: 2,
    },
  },
  bronze_mirror: {
    name: '照妖铜镜', pair: 'fivecoins', tags: ['daofa', 'yangyan'], evoName: '乾坤赤阳镜',
    evoDesc: '赤阳神光横扫焚毁敌方弹幕，持续照射叠伤并引爆纯阳耀斑',
    evoMult: 1.88,
    dmg: [10, 14, 19, 24, 30], length: [200, 215, 230, 245, 265], width: [22, 24, 26, 28, 30],
    cd: [2.25, 2.12, 2.0, 1.88, 1.76], beamLife: 1.08, tick: 0.15, turnSpeed: 4.2,
    rampPerHit: 0.14, rampMax: 0.84, knockback: 14,
    evo: {
      beamLife: 1.30, lengthMul: 1.12, widthMul: 1.35, tick: 0.12,
      rampPerHit: 0.18, rampMax: 1.26, solarEvery: 8, solarBurstR: 65, solarBurstMul: 1.55,
    },
  },
  paperhorse: {
    name: '纸马镖', pair: 'strawshoes', tags: ['zhizha'], evoName: '百鬼夜行图',
    evoDesc: '成列纸马铁骑贯穿全屏冲阵，铁蹄踏碎敌群连环爆裂',
    evoMult: 1.95,
    count: [2, 2, 3, 3, 4], dmg: [22, 29, 37, 47, 58], cd: [1.95, 1.84, 1.73, 1.62, 1.50],
    speed: 455, span: 580, r: 21, knockback: 105,
    evo: { bonusCount: 2, speed: 520, span: 680, r: 26, trampleExplodeR: 48, trampleExplodeMul: 0.48 },
  },
  taomujian: {
    name: '桃木飞剑', pair: 'leijimu', tags: ['daofa'], evoName: '天罡雷木剑阵',
    evoDesc: '多柄雷木飞剑疾速御空穿刺，每三击引落天罡神雷轰击群祟',
    evoMult: 1.92,
    count: [1, 2, 2, 3, 4], dmg: [15, 20, 26, 33, 41], cd: [1.35, 1.28, 1.20, 1.12, 1.04],
    speed: 420, life: 1.75, r: 10, pierce: 2, turnRate: 9.5, seekRange: 340, knockback: 22,
    evo: {
      bonusCount: 2, speed: 500, pierce: 5, turnRate: 12.0, seekRange: 400,
      thunderEvery: 3, thunderRadius: 68, thunderDmgMul: 0.75, stun: 0.45,
    },
  },
  suohun_chain: {
    name: '无常锁魂链', pair: 'yinpai', tags: ['zhenhun'], evoName: '黑白无常夺魄索',
    evoDesc: '双链裂空贯穿破甲，强力拽聚群祟定身并引爆夺魄阴煞',
    evoMult: 1.96,
    count: [1, 2, 2, 3, 3], dmg: [24, 32, 41, 51, 63], length: [182, 196, 210, 224, 240],
    cd: [1.52, 1.45, 1.38, 1.30, 1.22], width: 34, life: 0.28, pullForce: 165, stunDur: 0.65, knockback: 0,
    evo: {
      bonusCount: 2, lengthMul: 1.15, widthMul: 1.25, pullForce: 225, stunDur: 0.75,
      vulnDur: 3.5, vulnPct: 0.28, burstRadius: 76, burstDmgMul: 0.72,
    },
  },
  zhinian_kite: {
    name: '纸鸢火鸦', pair: 'huoyao_pouch', tags: ['zhizha', 'yangyan'], evoName: '金乌焚天火鸦阵',
    evoDesc: '成群金乌火鸦俯冲轰炸并刻印阳炎，掠过之处铺开流火焚天径',
    evoMult: 1.98,
    count: [1, 2, 2, 3, 4], dmg: [22, 29, 37, 46, 56], radius: [54, 58, 63, 68, 74],
    cd: [1.85, 1.74, 1.63, 1.52, 1.42], speed: 360, life: 1.85, r: 12, turnRate: 7.8, seekRange: 365, knockback: 95,
    evo: {
      bonusCount: 3, speed: 425, radiusMul: 1.25, markDuration: 3.0,
      trailInterval: 0.16, trailRadius: 45, trailLife: 1.9, trailTick: 0.36, trailDmgMul: 0.36,
    },
  },
  nuo_drum: {
    name: '傩神战鼓', pair: 'wuse_mask', tags: ['zhenhun', 'yangyan'], evoName: '太古百相傩坛',
    evoDesc: '立起百相神鼓连擂五重逐疫震波，震碎近身敌弹、破甲易伤并终响五方爆裂',
    evoMult: 1.85,
    dmg: [15, 20, 26, 31, 36], radius: [84, 92, 100, 108, 116], cd: [2.35, 2.22, 2.10, 1.98, 1.86],
    beats: [2, 3, 3, 4, 4], beatInterval: 0.30, placeRange: 115, accentDmgMul: 1.32, knockback: 105,
    vulnDur: 1.8, vulnPct: 0.12,
    evo: {
      beats: 5, beatInterval: 0.27, radiusMul: 1.12, accentDmgMul: 1.32,
      vulnDur: 2.8, vulnPct: 0.18, stunDur: 0.65, maskBursts: 5, maskBurstR: 52, maskBurstMul: 0.30,
    },
  },
  mourning_staff: {
    name: '引魂丧杆', pair: 'altar_mirror', tags: ['zhenhun'], evoName: '幽冥镇魂杆',
    evoDesc: '周天双幡旋扫震碎近身敌弹，重创定身并每三扫震开镇魂余波',
    evoMult: 1.92,
    dmg: [21, 28, 36, 45, 55], radius: [96, 102, 108, 115, 122], spread: [165, 175, 185, 195, 210],
    cd: [1.55, 1.48, 1.40, 1.32, 1.24], sweepLife: 0.26, knockback: 145,
    evo: {
      radiusMul: 1.12, stunDur: 0.55, vulnDur: 2.8, vulnPct: 0.24,
      pulseEvery: 3, pulseRadiusMul: 1.22, pulseDmgMul: 0.72,
    },
  },
  sky_lantern: {
    name: '孔明灯', pair: 'lamp_oil', tags: ['yangyan'], evoName: '九天赤焰灯',
    evoDesc: '多枚赤焰天灯升空洒火，轰落引爆阳炎火印并留流火余烬',
    evoMult: 1.98,
    count: [1, 2, 2, 3, 3], dmg: [24, 32, 42, 52, 64], radius: [64, 68, 74, 80, 86],
    cd: [2.0, 1.9, 1.8, 1.7, 1.6], flight: 0.48, range: 275, knockback: 115,
    evo: {
      bonusCount: 2, flight: 0.46, radiusMul: 1.22, markDuration: 3.0,
      emberLife: 2.0, emberTick: 0.38, emberDmgMul: 0.26,
    },
  },
  carpenter_line: {
    name: '墨斗线', pair: 'folk_rice', tags: ['zhizha'], evoName: '乾坤断魂线',
    evoDesc: '布下三才断魂墨阵持续斩裂沿线邪祟，碎甲减速并引爆墨煞',
    evoMult: 1.94,
    count: [1, 1, 2, 2, 3], dmg: [19, 26, 34, 43, 53], length: [190, 205, 220, 238, 256],
    cd: [1.75, 1.66, 1.57, 1.48, 1.38], width: 20, life: 0.45, bleedDpsMul: 0.35, bleedDur: 2.2, knockback: 32,
    evo: {
      lines: 3, lengthMul: 1.14, widthMul: 1.3, life: 1.35,
      tick: 0.28, tickDmgMul: 0.48, burstRadius: 56, burstDmgMul: 0.72,
    },
  },
  luopan_slip: {
    name: '风水飞签', pair: 'cinnabar_pen', tags: ['daofa'], evoName: '天罡定穴签',
    evoDesc: '金朱飞签疾速追踪连穿，三中同祟引爆定穴破脉震晕四邻',
    evoMult: 1.85,
    count: [2, 3, 3, 4, 5], dmg: [10, 13, 17, 21, 25], cd: [1.20, 1.13, 1.07, 1.01, 0.95],
    speed: 455, life: 1.55, r: 8, pierce: 1, turnRate: 10.5, seekRange: 330, knockback: 18,
    evo: {
      bonusCount: 3, speed: 525, pierce: 3, turnRate: 13.0,
      acupointHits: 3, burstRadius: 58, burstDmgMul: 0.62, stunDur: 0.50, vulnDur: 2.6, vulnPct: 0.22,
    },
  },
  bamboo_pole: {
    name: '破浪竹杆', pair: 'straw_cape', tags: ['zhenhun'], evoName: '靖海镇浪杆',
    evoDesc: '双杆交击横扫震碎近身敌弹，卷起破甲巨浪贯穿定身',
    evoMult: 1.94,
    dmg: [22, 30, 39, 49, 60], radius: [114, 122, 130, 140, 150], arcDeg: [135, 145, 155, 165, 175],
    cd: [1.22, 1.16, 1.10, 1.04, 0.98], sweepLife: 0.22, knockback: 95, slowDur: 1.0,
    waveSpeed: 305, waveLife: 0.74, waveR: 23, waveDmgMul: 0.65,
    evo: {
      arcDeg: 220, radiusMul: 1.08, stunDur: 0.55, clearBullets: true,
      waves: 3, waveFan: 0.34, waveSpeed: 350, waveLife: 0.94, waveR: 28, waveDmgMul: 0.80,
    },
  },
  gold_abacus: {
    name: '金算盘', pair: 'ledger_book', tags: ['daofa'], evoName: '乾坤金算盘',
    evoDesc: '多枚赤金算子连环弹射，每三跳引爆金光震波并震落铜钱',
    evoMult: 1.85,
    count: [2, 2, 3, 3, 4], bounces: [3, 4, 4, 5, 6], dmg: [13, 18, 23, 28, 33],
    cd: [1.24, 1.17, 1.10, 1.03, 0.96], speed: 440, bounceRange: 215, seekRange: 320, life: 1.95, r: 8, knockback: 24,
    evo: {
      bonusCount: 2, bonusBounces: 3, speed: 515, bounceRange: 250,
      burstEvery: 3, burstRadius: 56, burstDmgMul: 0.68, coinChance: 0.22,
    },
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS);
export const WEAPON_NAMES = Object.fromEntries(WEAPON_IDS.map((k) => [k, WEAPONS[k].name]));
export const EVOLVED_NAMES = Object.fromEntries(WEAPON_IDS.map((k) => [k, WEAPONS[k].evoName]));
export const MAX_WEAPON_LEVEL = 5;
export const MAX_WEAPONS = 6;

// 武器 / 弹体的通用表现参数
export const FX = {
  firstFireDelay: 0.3, // 新武器首次发射延迟
  retryDelay: 0.2, // 没有目标时的重试间隔
  talismanFan: 0.12, // 多张符纸的扇形间隔（弧度）
  inkPoolOffset: 0.6, // 墨迹落在刀光半径的比例处
  inkSlowExtra: 0.2, // 墨迹减速比跳伤间隔多持续的秒数
  coinswordMaxLife: 6,
  coinswordSpin: 14,
  coinswordReturnMul: 1.15,
  firecrackerR: 6,
  summonOffset: 36, // 纸人跟随玩家时的距离
  summonReach: 2,
  explosionLife: 0.3,
  chainLife: 0.25,
};

// ───────────────────────── 法器（22 件：经典 8 + v2 新增 4 + v3 新增 4 + v4 新增 6）─────────────────────────
export const RELICS = {
  clapper: { name: '梆子', pair: 'gong', tags: ['zhenhun'], perLevel: { cdr: 0.08 } },
  censer: { name: '香炉', pair: 'lantern', tags: ['yangyan'], perLevel: { areaPct: 0.10 } },
  cinnabar: { name: '朱砂', pair: 'talisman', tags: ['daofa'], perLevel: { dmgPct: 0.08 } },
  inkstone: { name: '砚台', pair: 'brush', tags: ['zhizha'], perLevel: { durPct: 0.10 } },
  bagua: { name: '八卦镜', pair: 'coinsword', tags: ['daofa'], perLevel: { armor: 1, maxHp: 10 } },
  scissors: { name: '剪刀', pair: 'paperman', tags: ['zhizha'], amountLevels: [2, 5], dmgPerOtherLevel: 0.04 },
  tinder: { name: '火折子', pair: 'firecracker', tags: ['yangyan'], perLevel: { xpPct: 0.08, pickupPct: 0.10 } },
  redstring: { name: '红绳', pair: 'bell', tags: ['zhenhun'], perLevel: { critChance: 0.05 } },
  strawshoes: { name: '草鞋', pair: 'paperhorse', tags: ['zhenhun'], perLevel: { speedPct: 0.06, slowResist: 0.14 } },
  glutinous: { name: '糯米', pair: 'soulbanner', tags: ['zhenhun'], perLevel: { hurtInvuln: 0.04, killHeal: 2 }, killInterval: 50 },
  fivecoins: { name: '五帝钱', pair: 'bronze_mirror', tags: ['daofa', 'yangyan'], perLevel: { critDmg: 0.18, coinPct: 0.10 } },
  soulwick: { name: '引魂灯芯', pair: 'compass', tags: ['zhizha', 'yangyan'], perLevel: { lightPct: 0.08, ultChargePct: 0.10, ultCdRefund: 0.10 } },
  leijimu: { name: '雷击枣木', pair: 'taomujian', tags: ['daofa', 'yangyan'], perLevel: { cdr: 0.04, critChance: 0.03 }, pierceLevels: [2, 5] },
  yinpai: { name: '勾魂阴牌', pair: 'suohun_chain', tags: ['zhenhun'], perLevel: { dmgPct: 0.06, armor: 1, controlDurPct: 0.08 } },
  huoyao_pouch: { name: '硫磺火药囊', pair: 'zhinian_kite', tags: ['zhizha', 'yangyan'], perLevel: { areaPct: 0.07, dmgPct: 0.05 } },
  wuse_mask: { name: '五色傩面', pair: 'nuo_drum', tags: ['zhizha', 'daofa'], perLevel: { cdr: 0.04, speedPct: 0.04, ultChargePct: 0.08 } },
  altar_mirror: { name: '镇坛铜镜', pair: 'mourning_staff', tags: ['zhenhun'], perLevel: { armor: 1, maxHp: 8, hurtInvuln: 0.03 } },
  lamp_oil: { name: '长明灯油', pair: 'sky_lantern', tags: ['yangyan'], perLevel: { areaPct: 0.06, durPct: 0.06, lightPct: 0.06 } },
  folk_rice: { name: '百家米', pair: 'carpenter_line', tags: ['zhizha'], perLevel: { maxHp: 12, xpPct: 0.06, pickupPct: 0.08 } },
  cinnabar_pen: { name: '朱砂笔', pair: 'luopan_slip', tags: ['daofa'], perLevel: { critChance: 0.04, critDmg: 0.14, cdr: 0.03 } },
  straw_cape: { name: '防风蓑衣', pair: 'bamboo_pole', tags: ['zhenhun'], perLevel: { slowResist: 0.14, armor: 1, maxHp: 8 } },
  ledger_book: { name: '阴阳账册', pair: 'gold_abacus', tags: ['daofa'], perLevel: { xpPct: 0.08, coinPct: 0.10, pickupPct: 0.08 } },
};
export const RELIC_IDS = Object.keys(RELICS);
export const RELIC_NAMES = Object.fromEntries(RELIC_IDS.map((k) => [k, RELICS[k].name]));
export const MAX_RELIC_LEVEL = 5;
export const MAX_RELICS = 6;

// 22 件法器五阶满级觉醒特效（Lv1..Lv5 基础属性保持不变，Lv5 额外解锁质变机制）
export const RELIC_CAPSTONES = {
  clapper: { name: '五更定拍', desc: '每施放 5 次兵刃震出一道镇更音波，震退近身群祟并造成伤害' },
  censer: { name: '燎原香雾', desc: '灯笼照亮光圈内的邪祟承受灼魂香雾，受到伤害额外 +10%' },
  cinnabar: { name: '敕血朱批', desc: '暴击命中撕开 2.5 秒朱砂灼血，持续流血伤敌' },
  inkstone: { name: '玄潭凝墨', desc: '受减速影响的邪祟额外承受 +10% 凝墨易伤' },
  bagua: { name: '乾坤返照', desc: '受击或触发擦弹破煞时震开八卦反伤金波（冷却 2.5 秒）' },
  scissors: { name: '裁纸点兵', desc: '纸扎系与召唤物暴击率额外 +12%' },
  tinder: { name: '引火燎原', desc: '每拾取 12 颗魂火在周身迸发一圈阳炎火环焚烧近敌' },
  redstring: { name: '千里牵煞', desc: '暴击时红线牵引雷火，向邻近另一只邪祟弹射 35% 伤害' },
  strawshoes: { name: '神行踏罡', desc: '踏罡步冷却缩短 0.6 秒，瞬闪后 1.5 秒内移速 +18%' },
  glutinous: { name: '百邪辟易', desc: '糯米回血间隔缩减至 35 杀，满血触发时凝成临时护体魂障' },
  fivecoins: { name: '财神借势', desc: '拾取铜钱后 3 秒内暴击伤害额外 +25%' },
  soulwick: { name: '回光引魂', desc: '施放大招立即重置踏罡步冷却并返还 15 点大招攒气' },
  leijimu: { name: '九霄引雷', desc: '暴击引落雷弧的内置冷却减半，飞射物伤害 +8%' },
  yinpai: { name: '索命阴敕', desc: '对处于定身或减速的邪祟最终伤害额外 +14%' },
  huoyao_pouch: { name: '连环火药', desc: '击败邪祟时有 25% 概率引发硫磺二次爆燃波及四周' },
  wuse_mask: { name: '百相显圣', desc: '大招释放后 5 秒内全兵刃攻击范围 +15%、伤害 +12%' },
  altar_mirror: { name: '护坛宝光', desc: '每 18 秒自动凝结 1 层护体魂障抵挡一次伤害' },
  lamp_oil: { name: '长明不熄', desc: '每次换更回复 25% 已损生命并震退周身邪祟' },
  folk_rice: { name: '万家香火', desc: '每次吃包子永久提升本局 +4 最大生命（上限 +24）' },
  cinnabar_pen: { name: '点额开眼', desc: '对满血邪祟的首击必定暴击' },
  straw_cape: { name: '听风御雨', desc: '涉水或受减速光环影响时反而获得 +2 护甲与 +12% 移速' },
  ledger_book: { name: '利滚千金', desc: '本局每持有 50 铜钱提升 +2% 全伤害（上限 +16%）' },
};

// ───────────────────────── 英雄（8 名守夜人 + 本命初始武器亲和）─────────────────────────
export const HEROES = {
  zhou: {
    id: 'zhou', name: '打更人·老周', short: '老周', startWeapon: 'gong',
    trait: '大招攒气 +25%', mods: { ultChargePct: 0.25 },
    unlock: { kind: 'default', desc: '默认' },
  },
  mian: {
    id: 'mian', name: '纸扎匠·阿绵', short: '阿绵', startWeapon: 'paperman',
    trait: '召唤物伤害 +20%，最大生命 −10%', mods: { summonDmgPct: 0.2, maxHpPct: -0.1 },
    unlock: { kind: 'kills', value: 800, desc: '单局打败 800 只敌人' },
  },
  daotong: {
    id: 'daotong', name: '小道童', short: '小道童', startWeapon: 'talisman',
    trait: '暴击率 +10%', mods: { critChance: 0.1 },
    unlock: { kind: 'noBunWatch5', value: WATCH5_TIME, desc: '不吃一个包子守到五更（撑到 5:36）' },
  },
  yinyang: {
    id: 'yinyang', name: '阴阳先生·沈观星', short: '沈观星', startWeapon: 'compass',
    trait: '攻击范围 +15%，持续与弹速 +15%', mods: { areaPct: 0.15, durPct: 0.15 },
    unlock: { kind: 'evolves', value: 2, desc: '单局敕封开光 2 把神兵' },
  },
  tiejiang: {
    id: 'tiejiang', name: '镇魂铁匠·石敢当', short: '石敢当', startWeapon: 'suohun_chain',
    trait: '护甲 +2，伤害 +12%', mods: { armor: 2, dmgPct: 0.12 },
    unlock: { kind: 'totalKills', value: 2500, desc: '累计打败 2500 只敌人' },
  },
  nuoxi: {
    id: 'nuoxi', name: '傩戏传人·柳青衣', short: '柳青衣', startWeapon: 'nuo_drum',
    trait: '移速 +12%，冷却缩减 +10%', mods: { speedPct: 0.12, cdr: 0.10 },
    unlock: { kind: 'synergy6', value: 6, desc: '单局激活任意流派 6 件羁绊' },
  },
  weier: {
    id: 'weier', name: '水路引灯娘·芦二娘', short: '芦二娘', startWeapon: 'bamboo_pole',
    trait: '推浪：持续行步叠起水浪（至多5层，每层伤害+7%、范围+4%并溅浪伤敌，停步渐消）',
    mods: { speedPct: 0.06, maxHpPct: 0.05 },
    waveMaxStacks: 5, waveStepSec: 0.5, waveDecaySec: 0.5, waveDmgPerStack: 0.07, waveAreaPerStack: 0.04, wakeInterval: 0.55,
    unlock: { kind: 'mapClear', value: 'hedeng', desc: '通关「河灯水口」任意夜色' },
  },
  qiansuanzi: {
    id: 'qiansuanzi', name: '账房·钱算子', short: '钱算子', startWeapon: 'gold_abacus',
    trait: '铁算收魂：寻常不远摄魂火，每3秒集中收魂一回，倍率1+0.08×团数（上限×2）',
    mods: { cdr: 0.06, critChance: 0.05 },
    abacusInterval: 3.0, abacusRadius: 280, abacusPerOrb: 0.08, abacusMaxMult: 2.0,
    unlock: { kind: 'totalXpOrbs', value: 20000, desc: '累计拾取 20000 团魂火' },
  },
};
export const HERO_IDS = Object.keys(HEROES);

export const HERO_AFFINITY = {
  dmgMul: 1.25,
  cdMul: 0.90,
  areaBonus: 0.15,
};

export function isHeroSignatureWeapon(heroId, weaponId) {
  if (typeof heroId !== 'string' || typeof weaponId !== 'string') return false;
  if (!Object.hasOwn(HEROES, heroId) || !Object.hasOwn(WEAPONS, weaponId)) return false;
  return HEROES[heroId].startWeapon === weaponId;
}

// ───────────────────────── 英雄专属大招（F10 + v3/v4 8 位角色全专属）─────────────────────────
export const ULT = {
  max: 100,
  cost: 100,
  killCharge: 1, // 普通击杀 +1
  eliteCharge: 8, // 精英 +8
  bossCharge: 28,
  // 普通击杀攒气随时间衰减：× 1/(1 + decayPerMin × m)，让主线大约 50–80 秒放一次
  decayPerMin: 2.7,
  radius: 220,
  baseDmg: 85,
  perLevelDmg: 12,
  knockback: 420,
  pulseLife: 0.5,
  zhou: {
    name: '五更镇魂锣',
    radii: [240, 275, 310],
    waveDelays: [0.22, 0.44],
    waveDmgMuls: [0.95, 0.55, 0.70],
    stun: 1.3,
    vulnT: 4.0,
    vulnPct: 0.30,
  },
  mian: {
    name: '百鬼纸马阵',
    burstR: 155,
    burstDmgMul: 0.65,
    horses: 8,
    horseSpeed: 360,
    horseLife: 1.35,
    horseR: 14,
    horseHitR: 22,
    horseDmgMul: 0.80,
    frenzyT: 5.0,
    frenzyMul: 1.5,
  },
  daotong: {
    name: '九天玄雷敕',
    burstR: 165,
    burstDmgMul: 0.60,
    strikes: 9,
    strikeInterval: 0.09,
    strikeRadius: 64,
    strikeDmgMul: 0.68,
    seekRange: 380,
    stun: 0.6,
  },
  yinyang: {
    name: '奇门遁甲大阵',
    burstR: 210,
    burstDmgMul: 0.75,
    fieldRadius: 195,
    fieldLife: 3.2,
    fieldTick: 0.30,
    pullForce: 220,
    gates: 4,
    gateDelay: 0.24,
    gateDist: 100,
    gateRadius: 88,
    gateDmgMul: 0.72,
    vulnT: 4.0,
    vulnPct: 0.30,
    stun: 0.85,
  },
  tiejiang: {
    name: '十方熔金镇狱锤',
    slamR: 190,
    slamDmgMul: 1.15,
    wardInvuln: 1.8,
    anvils: 10,
    anvilInterval: 0.06,
    ringDist: 135,
    anvilRadius: 72,
    anvilDmgMul: 0.65,
    emberRadius: 145,
    emberLife: 3.0,
    emberTick: 0.35,
    emberDmgMul: 0.32,
    stun: 1.4,
    vulnT: 4.0,
    vulnPct: 0.25,
  },
  nuoxi: {
    name: '大傩逐疫百相舞',
    burstR: 180,
    burstDmgMul: 0.65,
    beats: 3,
    beatInterval: 0.32,
    beatRadius: 165,
    beatDmgMul: 0.48,
    danceT: 3.6,
    danceSpeedMul: 1.22,
    danceCdMul: 0.88,
    stun: 0.8,
    vulnT: 3.0,
    vulnPct: 0.20,
  },
  weier: {
    name: '千浪过水口',
    burstR: 190,
    burstDmgMul: 0.85,
    waves: 6,
    waveSpeed: 360,
    waveLife: 1.05,
    waveR: 32,
    waveDmgMul: 0.78,
    surgeDelays: [0.18, 0.36],
    surgeRadii: [230, 275],
    surgeDmgMul: 0.56,
    stun: 1.0,
    vulnT: 3.5,
    vulnPct: 0.25,
  },
  qiansuanzi: {
    name: '万贯清账令',
    burstR: 185,
    burstDmgMul: 0.78,
    minBeads: 8,
    maxBeads: 16,
    beadSpeed: 520,
    beadBounces: 5,
    beadDmgMul: 0.72,
    bonusCoinsBase: 5,
    vulnT: 3.5,
    vulnPct: 0.25,
    stun: 0.75,
  },
};

// ───────────────────────── 拾取物（PLAN §3.6）─────────────────────────
export const PICKUPS = {
  xpTier2: 3, // value ≥ 3 → 2 档
  xpTier3: 10, // value ≥ 10 → 3 档
  xpOrbCap: 220, // 魂火数量上限，超出后合并到最近的魂火上
  magnetAccel: 1400,
  magnetStartSpeed: 160,
  coinChance: 0.04, // 普通敌人掉铜钱概率
  coinValue: 1,
  eliteCoinValue: 3,
  bossCoinValue: 20,
  bunHeal: 30,
  touchRadius: 26, // 包子 / 幡 / 供盒：贴近即拾取
  bossXpSplit: 8, // Boss 魂火拆成多颗
};

// ───────────────────────── 场景道具与民俗奇遇地标 ─────────────────────────
export const PROPS = {
  chunk: 480,
  activeRadius: 1, // 以玩家所在区块为中心的 (2r+1)² 个区块
  lanternpostMax: 2, // 每区块灯笼柱 0..2
  lanternpostChance: 0.75,
  wellChance: 0.22,
  archChance: 0.14,
  lanternpostR: 12,
  wellR: 22,
  archR: 30,
  riverlanternR: 13,
  lanternpostHp: 1,
  riverlanternHp: 1,
  riverlanternMax: 5,
  riverlanternXp: 5,
  safeRadius: 120, // 出生点附近不放道具
  // 灯笼柱掉落
  drop: { bun: 0.42, coin: 0.43, banner: 0.15 },
};

export const SHRINE_KINDS = ['altar', 'trial', 'peddler'];
export const SHRINES = {
  chunk: 1200,
  activeRadius: 1,
  radius: 24,
  interactRadius: 76,
  starterMinDist: 250,
  starterMaxDist: 380,
  chunkChance: 0.42,
  minSpacing: 380,
  trialDuration: 18,
  trialWaveEvery: 4.5,
  peddlerCosts: { upgrade: 25, seals: 18, elixir: 12 },
  peddlerSealRerolls: 2,
  peddlerSealBanishes: 1,
  peddlerElixirHeal: 60,
  peddlerElixirUlt: 35,
  altarHpPct: 0.30,
  altarUpgradeLevels: 2,
  altarWardInvuln: 3.5,
  altarClearRadius: 180,
};

// ───────────────────────── 升级三选一（levelup.js 用）─────────────────────────
export const LEVELUP = {
  choices: 3,
  wOwnedWeapon: 3.4,
  wOwnedRelic: 2.4,
  wNewWeapon: 0.90,
  wNewRelic: 0.80,
  pairBonus: 1.45, // 新法器正好配对已有武器
  synergyBonus: 1.35, // 同门流派羁绊权重加成
  evolvableBonus: 1.75, // 这次升级会让某把武器满足开光条件
  coinValue: 18, // 「铜钱」保底签
  bunHeal: 40, // 「包子」保底签
  baseBanishes: 2, // 每局基础弃签次数
};

// 供盒：开光神兵或随机升级 1–3 件器物
export const CHEST = {
  upgradeCountWeights: [
    { n: 1, w: 50 },
    { n: 2, w: 35 },
    { n: 3, w: 15 },
  ],
  fallbackCoins: 25,
  evolveUltGrant: 50,
  evolveClearRadius: 180,
  evolvePushForce: 320,
};

// ───────────────────────── 铜钱结算与守夜总榜计分 ─────────────────────────
export const COIN_REWARD = {
  perMinute: 7, // 每坚持 1 分钟的基础铜钱（7 分钟通关单局收益不缩水）
  clearBonus: 80, // 通关额外
  endlessPerMinute: 12,
  nightPct: 0.15, // 夜色每级 +15%
};

export const SCORE_TUNING = {
  perMainSec: 14, // 主线存活每秒 +14 分（420s ≈ 5880，与原 600s×10 同量级）
  perEndlessSec: 18, // 无尽残夜每秒 +18 分
  perKill: 6, // 每斩散 1 只邪祟 +6 分
  perBossKill: 1200, // 每讨伐 1 尊夜主 +1200 分
  perEvolution: 600, // 每开光 1 把神兵 +600 分
  perLevel: 50, // 每升 1 级（level - 1）+50 分
  perCoopRevive: 350, // 联机每扶起 1 名队友 +350 分
  clearBonus: 5000, // 守满五更破晓通关 +5000 分
  nightBonusPerLv: 0.15, // 夜色每级总分乘算 +15%
  maxScore: 1e9,
};

// ───────────────────────── 夜色 1–10（PLAN §4.7）─────────────────────────
// 每级：敌人生命 +15%（见 enemyHpScale）、精英更频繁（ELITE.perNight），并累加一条词缀
export const NIGHT_AFFIXES = [
  null,
  { id: 'shadeFast', name: '影祟加速', mods: { shadeSpeedMul: 1.12 } },
  { id: 'bunHalf', name: '包子减半', mods: { bunHealMul: 0.5 } },
  { id: 'swift', name: '群鬼疾行', mods: { enemySpeedMul: 1.08 } },
  { id: 'eliteTough', name: '精英更硬', mods: { eliteHpMul: 1.3 } },
  { id: 'horde', name: '百鬼成群', mods: { spawnMul: 1.15 } },
  { id: 'sharp', name: '阴气伤人', mods: { contactDmgMul: 1.2 } },
  { id: 'bossTough', name: '夜主更凶', mods: { bossHpMul: 1.25 } },
  { id: 'dim', name: '魂火黯淡', mods: { xpMul: 0.9 } },
  { id: 'horde2', name: '鬼门大开', mods: { spawnMul: 1.15 } },
  { id: 'weaselRush', name: '黄皮子扑得更快', mods: { weaselDashMul: 1.3 } },
];
export const MAX_NIGHT = 10;
export const NIGHT_DMG_GROWTH = 0.06;

/** 规范化夜色等级到整数 [0, MAX_NIGHT]（过滤 NaN / ±Infinity / 越界值） */
export function sanitizeNightLevel(level) {
  if (level == null || typeof level === 'boolean') return 0;
  const n = typeof level === 'string' && level.trim() === '' ? NaN : +level;
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_NIGHT, Math.floor(n)));
}

/** 汇总夜色等级 1..N 的全部词缀（乘算叠加） */
export function nightModifiers(level) {
  const lv = sanitizeNightLevel(level);
  const m = {
    shadeSpeedMul: 1, bunHealMul: 1, enemySpeedMul: 1, eliteHpMul: 1, spawnMul: 1,
    contactDmgMul: 1, bossHpMul: 1, xpMul: 1, weaselDashMul: 1,
    eliteChance: ELITE.baseChance + ELITE.perNight * lv,
    affixes: [],
  };
  for (let i = 1; i <= lv; i++) {
    const a = NIGHT_AFFIXES[i];
    for (const [k, v] of Object.entries(a.mods)) m[k] *= v;
    m.affixes.push(a.name);
  }
  // 夜色每级邪祟伤害 +6%（原先只加血不加伤，高夜色反而不够凶）
  m.contactDmgMul *= 1 + NIGHT_DMG_GROWTH * lv;
  return m;
}

// 四门相生（跨流派合鸣：混搭多门器物即可激活额外属性与契合共鸣）
export const HARMONY_TUNING = {
  leihuo: {
    id: 'leihuo',
    name: '雷火相济',
    requires: { daofa: 2, yangyan: 2 },
    areaPct: 0.06,
    cdr: 0.03,
    procCd: 2.0,
    procRadius: 48,
    procDmgBase: 10,
    procDmgPerLv: 1.5,
    desc: '道法≥2 兼 阳炎≥2：范围 +6%、冷却 -3%，暴击额外引爆微芒雷火震波',
  },
  zhihun: {
    id: 'zhihun',
    name: '纸魂相依',
    requires: { zhenhun: 2, zhizha: 2 },
    armor: 1,
    summonHastePct: 0.10,
    controlDurPct: 0.10,
    healEveryKills: 55,
    healAmt: 4,
    desc: '镇魂≥2 兼 纸扎≥2：护甲 +1、召唤攻速与控场时长 +10%，每 55 杀凝魂回血 4 点',
  },
  simen: {
    id: 'simen',
    name: '四门通玄',
    requires: { zhenhun: 1, daofa: 1, zhizha: 1, yangyan: 1 },
    dmgPct: 0.02,
    critChance: 0.02,
    pickupPct: 0.15,
    ultChargePct: 0.12,
    desc: '四门各执至少 1 件：全伤 +2%、暴击 +2%、拾取 +15%、攒气 +12%',
  },
};
export const HARMONY_IDS = Object.keys(HARMONY_TUNING);

// ───────────────────────── 更房（PLAN §4.6）─────────────────────────
// 价格：PLAN 写的是 floor(60·ℓ^1.6)，但同时给出的表是 60/181/347/553/794（单项合计 1,935）。
// 两者在 4、5 级不完全一致（公式算出 551/787），这里以 PLAN 给出的价目表为准，保证与文案一致。
export const META_COSTS = [60, 181, 347, 553, 794];
export const META_MAX_LEVEL = 5;

/** 从 level-1 升到 level 的价格（level 1..5）；超出返回 Infinity */
export function metaCost(level) {
  return level >= 1 && level <= META_MAX_LEVEL ? META_COSTS[level - 1] : Infinity;
}

export const META_SHOP = [
  { id: 'tizhi', name: '体魄', stat: 'maxHpPct', perLevel: 0.05, desc: '最大生命 +5%' },
  { id: 'lidao', name: '力道', stat: 'dmgPct', perLevel: 0.03, desc: '伤害 +3%' },
  { id: 'jiaoli', name: '脚力', stat: 'speedPct', perLevel: 0.03, desc: '移速 +3%' },
  { id: 'yanli', name: '眼力', stat: 'pickupPct', perLevel: 0.06, desc: '拾取范围 +6%' },
  { id: 'wuxing', name: '悟性', stat: 'xpPct', perLevel: 0.03, desc: '经验 +3%' },
  { id: 'caiyun', name: '财运', stat: 'coinPct', perLevel: 0.05, desc: '铜钱 +5%' },
  { id: 'jiyuan', name: '机缘', stat: 'freeRerolls', atLevels: [2, 4], desc: '2 级、4 级各 +1 次免费换签' },
  { id: 'huchi', name: '护持', stat: 'armor', atLevels: [3, 5], desc: '3 级、5 级各 +1 护甲' },
].map((it) => ({ ...it, maxLevel: META_MAX_LEVEL, costs: META_COSTS }));
export const META_IDS = META_SHOP.map((it) => it.id);

export function emptyMetaBonuses() {
  return { maxHpPct: 0, dmgPct: 0, speedPct: 0, pickupPct: 0, xpPct: 0, coinPct: 0, freeRerolls: 0, armor: 0 };
}

export function emptyExtendedMetaBonuses() {
  return {
    ...emptyMetaBonuses(),
    knockbackPct: 0,
    dashCdReduce: 0,
    dashInvulnBonus: 0,
    grazeUltPct: 0,
    grazeRadiusPct: 0,
    bulletDmgReduct: 0,
    dashThunderSeal: 0,
    durPct: 0,
    bonusBanishes: 0,
    evolvedDmgPct: 0,
    firstChestBonusRelic: 0,
    critChance: 0,
    critDmg: 0,
    bonusPierce: 0,
    hazardPowerPct: 0,
    bossDmgPct: 0,
    eliteSlayerStack: 0,
    startUlt: 0,
    waterWalk: 0,
    flatMaxHp: 0,
    cheatDeathJade: 0,
  };
}

/** levels: { tizhi: 0..5, ... } → 局外加成（ARCHITECTURE §5 的 getMetaBonuses 形状） */
export function metaBonusesFromLevels(levels = {}) {
  const b = emptyMetaBonuses();
  for (const it of META_SHOP) {
    const lv = Math.max(0, Math.min(META_MAX_LEVEL, Math.floor(levels[it.id] || 0)));
    if (it.atLevels) b[it.stat] += it.atLevels.filter((x) => lv >= x).length;
    else b[it.stat] += +(it.perLevel * lv).toFixed(4);
  }
  return b;
}

/** 某项更房在 level 级时的效果文案 */
export function describeMeta(id, level) {
  const it = META_SHOP.find((x) => x.id === id);
  if (!it) return '';
  if (it.atLevels) {
    const n = it.atLevels.filter((x) => level >= x).length;
    return it.stat === 'armor' ? `护甲 +${n}` : `免费换签 +${n}`;
  }
  const label = { maxHpPct: '最大生命', dmgPct: '伤害', speedPct: '移速', pickupPct: '拾取范围', xpPct: '经验', coinPct: '铜钱' }[it.stat];
  return `${label} +${Math.round(it.perLevel * level * 100)}%`;
}
