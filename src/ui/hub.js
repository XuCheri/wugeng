// 更房大厅（Stringers · Rust Letterbox Dark 极简重构：仪表顶栏 + 净空演武舞台 + 玄漆单层备战台 + 纯净四项底栏）
import { h, clear, scroll, sealButton, adButton, veil, toast, cnNum, formatCoins, formatTime } from './dom.js';
import { applyStagger, pulseClass } from './motion.js';
import { heroInfo, weaponName, nightLabel, SHOP_COPY, CHARM_LABEL, relicName, weaponPairRelic, weaponTags, schoolName } from './copy.js';
import { icon } from './icons.js';
import { settingsBody } from './settings.js';
import { showAgeDialog, showPrivacyDialog } from './dialogs.js';
import {
  DEFAULT_UNLOCKED_WEAPONS,
  HERO_IDS,
  WEAPON_IDS,
  getHeroStarterWeapon,
  setHeroStarterWeapon,
} from '../meta/save.js';
import * as B from '../sim/balance.js';
import { isHeroSignatureWeapon } from '../sim/balance.js';
import { MAPS, MAP_IDS, normalizeMapId } from '../sim/maps.js';
import { getShopItems, getLevel, nextCost, buyLevel, describeLevel } from '../meta/shop.js';
import { heroUnlockProgress } from '../meta/unlocks.js';
import { getCheckinState, claimCheckin } from '../meta/checkin.js';
import { getEquippedAttackVfx, getEquippedHeroSkin } from '../meta/cosmetics.js';
import { getUnclaimedAchievementCount, reconcileAchievements } from '../meta/achievements.js';
import { canShowCheckinDouble } from '../ads/ad-policy.js';
import { createHeroStage } from '../render/menu-scene.js';
import { openCodex } from './codex.js';
import { openCosmeticShop } from './cosmetic-shop.js';
import { openAchievementsModal } from './achievements.js';
import { openDailyModal, openDailyChallengeModal } from './daily.js';
import { openSeasonModal } from './season.js';
import { getUnclaimedDailyCount } from '../meta/daily.js';
import { getDailyChallengeState } from '../meta/daily-challenge.js';
import { getSeasonState } from '../meta/season.js';
import { getHubFeatureLock } from './coach.js';
import {
  ASTROLABE_IDS,
  ASTROLABE_BRANCHES,
  ASTROLABE_MAX_LEVEL,
  getAstrolabeLevel,
  nextAstrolabeCost,
  buyAstrolabeLevel,
} from '../meta/astrolabe.js';
import {
  CURIO_IDS,
  CURIOS,
  MAX_EQUIPPED_CURIOS,
  reconcileCurios,
  buyCurio,
  toggleEquipCurio,
} from '../meta/curios.js';

const HERO_GLYPH = { zhou: '周', mian: '绵', daotong: '童', yinyang: '星', tiejiang: '石', nuoxi: '傩', weier: '芦', qiansuanzi: '算' };
const ACH_WEAPON_SET = new Set(['taomujian', 'zhinian_kite']);
const COIN_SVG = `<svg viewBox="0 0 16 16" class="coin-ico" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="5.9" y="5.9" width="4.2" height="4.2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;

const HUB_ART = 'assets/hub/';
const BACKDROP_CACHE = {};
function hubBackdrop(mapId) {
  if (typeof Image === 'undefined') return null;
  if (!BACKDROP_CACHE[mapId]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = `${HUB_ART}bg-${mapId}.webp`;
    BACKDROP_CACHE[mapId] = img;
  }
  return BACKDROP_CACHE[mapId];
}
function artImg(name, cls) {
  return h('img', { class: cls, src: `${HUB_ART}${name}.webp`, alt: '', draggable: 'false', 'aria-hidden': 'true' });
}
const NAV_ART = { 加点: 'nav-jiadian', 图鉴: 'nav-tujian', 更簿: 'nav-gengbu', 设置: 'nav-shezhi' };

function coinTag(n, sm = false) {
  return h('span', { class: `coin-tag${sm ? ' coin-tag--sm' : ''}` }, h('span', { html: COIN_SVG }), h('b', {}, formatCoins(n)));
}

/** 提炼单行英雄特性摘要，避免长括号说明挤满舞台 */
function shortHeroTrait(trait) {
  if (!trait) return '';
  const cleaned = String(trait).replace(/（[^）]*）/g, '');
  const colonIdx = cleaned.indexOf('：');
  if (colonIdx > 0 && cleaned.length > 18) {
    const head = cleaned.slice(0, colonIdx);
    const tail = cleaned.slice(colonIdx + 1).split('，')[0];
    return `${head}·${tail}`;
  }
  return cleaned;
}

/** 夜色难度短标签：寻常夜零赘述，高夜色仅列核心加成 */
function conciseNightTag(n) {
  if (n <= 0) return '';
  const pct = Math.round((B.COIN_REWARD?.nightPct ?? 0.15) * 100 * n);
  const affix = B.NIGHT_AFFIXES?.[n]?.name;
  return `铜钱+${pct}%${affix ? ` · ${affix}` : ''}`;
}

export function renderHub(root, ctx) {
  const { save } = ctx;
  reconcileAchievements(save);
  let charmPick = null;
  let stageCtl = null;
  for (const mid of MAP_IDS) hubBackdrop(mid);

  // ── 1. 极简仪表顶栏 ──
  const daoEl = h('span', { class: 'hub-dao' }, save.daoName || '打更人');
  const subLineEl = h('p', { class: 'hub-sub' });
  const cloudBtn = h('button', {
    type: 'button',
    class: 'hub-cloud-btn',
    dataset: { action: 'quick-cloud' },
    onClick: async () => {
      if (ctx.onQuickCloud) await ctx.onQuickCloud();
      else if (ctx.onCloudPull) await ctx.onCloudPull();
      refresh();
    },
  });
  const coinBox = h('div', { class: 'hub-coins' });

  // ── 2. 净空动态演武舞台 + 左上地界与活动轻签 + 左下人物铭牌 + 右侧功能方章 ──
  const stageCanvas = h('canvas', {
    class: 'hero-stage__canvas',
    width: 680,
    height: 360,
    'aria-label': '当前角色衣冠与本命兵刃演武台',
    onClick: () => guardFeature('market', () => openMarket(getActiveHero())),
  });
  const mapStripBox = h('div', { class: 'hub-map-strip', role: 'radiogroup', 'aria-label': '选地界' });
  const dailyStripBox = h('div', { class: 'hub-daily-strip' });
  const stageTopBox = h('div', { class: 'hub-stage-top' }, mapStripBox, dailyStripBox);
  const heroSpotlightEl = h('div', { class: 'hero-spotlight' });
  const ribbonBox = h('div', { class: 'hub-ribbon', role: 'toolbar', 'aria-label': '更房要务' });
  const stageSection = h('section', { class: 'hub-stage-panel', 'aria-label': '守夜演武台' },
    h('div', { class: 'hero-stage' },
      stageCanvas,
      stageTopBox,
      heroSpotlightEl,
      ribbonBox));

  // ── 3. 玄漆备战抽屉（单排人物 + 单行公式表头兵刃架 + 夜色/镇物/护身符 + 唯一朱砂主按钮）──
  const heroRowEl = h('div', { class: 'hero-row', role: 'radiogroup', 'aria-label': '选打更人' });
  const starterHeadSubEl = h('span', { class: 'starter-sec__sub' });
  const starterGridEl = h('div', { class: 'starter-grid', role: 'radiogroup', 'aria-label': '自选起手兵刃' });
  const runBarEl = h('div', { class: 'hub-run-bar' });
  const footWrap = h('div', { class: 'hub-foot' },
    sealButton('出门打更', () => {
      const n = Math.min(save.selectedNight, save.nightUnlocked);
      const charm = charmPick ? { relicId: charmPick } : null;
      const chosenStarter = getHeroStarterWeapon(save, getActiveHero());
      ctx.onStart({
        heroId: getActiveHero(),
        startWeapon: chosenStarter,
        unlockedWeapons: getRunWeaponPool(),
        nightLevel: n,
        mapId: getActiveMap(),
        charm,
      });
    }, { cls: 'btn--wide btn--big hub-cta' }));

  const startBox = h('section', { class: 'hub-start', 'aria-label': '起更备战' },
    h('div', { class: 'hub-deck' },
      heroRowEl,
      h('div', { class: 'starter-sec' },
        h('div', { class: 'starter-sec__head' },
          h('span', { class: 'starter-sec__title' }, '起手兵刃'),
          starterHeadSubEl),
        starterGridEl),
      runBarEl,
      footWrap));

  // ── 4. 纯净四项常设底栏 ──
  const navBox = h('nav', { class: 'hub-nav', 'aria-label': '更房常设' });

  const el = h('div', { class: 'screen screen--hub' },
    h('header', { class: 'hub-head' },
      h('div', { class: 'hub-brand' },
        h('div', { class: 'hub-title-row' },
          h('h1', { class: 'hub-title' }, '更房'),
          daoEl),
        subLineEl),
      h('div', { class: 'hub-head__right' }, cloudBtn, coinBox)),
    stageSection,
    startBox,
    navBox);
  root.appendChild(el);

  function getActiveHero() {
    const activeHero = HERO_IDS.includes(save.selectedHero) && save.unlockedHeroes.includes(save.selectedHero)
      ? save.selectedHero
      : 'zhou';
    save.selectedHero = activeHero;
    return activeHero;
  }

  function getActiveMap() {
    const unlocked = Array.isArray(save.mapsUnlocked) && save.mapsUnlocked.length
      ? save.mapsUnlocked
      : ['qingshi'];
    const cand = normalizeMapId(save.selectedMap);
    const active = unlocked.includes(cand) ? cand : 'qingshi';
    save.selectedMap = active;
    return active;
  }

  function guardFeature(feature, action) {
    const lk = getHubFeatureLock(save, feature);
    if (lk.locked) {
      toast(lk.toast);
      return;
    }
    action();
  }

  function statLine(s) {
    if (!s.stats?.runs) return '';
    return `${s.stats.runs}夜 · ${s.stats.clears}胜`;
  }

  function cloudLabelText() {
    const st = ctx.cloudState?.() || { available: false };
    if (!st.available) return '存档';
    if (st.syncing) return '同步中';
    if (st.lastError) return '未同步';
    if (st.dirty) return '待同步';
    if (st.lastSyncAt > 0 || st.lastUploadAt > 0) return '已同步';
    return '同步';
  }

  function destroyStage() {
    if (stageCtl) {
      stageCtl.destroy();
      stageCtl = null;
    }
  }

  function ensureStage() {
    if (stageCtl) {
      stageCtl.refreshNow();
      return;
    }
    stageCtl = createHeroStage(stageCanvas, () => {
      const hid = getActiveHero();
      const sw = getHeroStarterWeapon(save, hid);
      return {
        mode: 'hero',
        heroId: hid,
        skinId: getEquippedHeroSkin(save, hid),
        starterWeapon: sw,
        attackVfx: getEquippedAttackVfx(save),
        isSignature: isHeroSignatureWeapon(hid, sw),
        legacyOutfit: save.cosmetics?.equipped?.outfit || null,
        legacyLantern: save.cosmetics?.equipped?.lantern || null,
        backdrop: hubBackdrop(getActiveMap()),
      };
    });
  }

  function refreshHeaderAndRibbon() {
    clear(coinBox).appendChild(coinTag(save.coins, true));
    const snSt = getSeasonState(save, ctx.now());
    const baseDao = save.daoName || '打更人';
    daoEl.textContent = snSt.selectedTitleName ? `${baseDao}·${snSt.selectedTitleName}` : baseDao;
    subLineEl.textContent = statLine(save);
    cloudBtn.textContent = cloudLabelText();

    clear(dailyStripBox);
    clear(ribbonBox);
    const lkDaily = getHubFeatureLock(save, 'daily');
    const unclaimedDaily = lkDaily.locked ? 0 : getUnclaimedDailyCount(save, ctx.now());
    const unclaimedAch = getUnclaimedAchievementCount(save);
    const lkMarket = getHubFeatureLock(save, 'market');
    const lkAch = getHubFeatureLock(save, 'achievements');
    const lkLb = getHubFeatureLock(save, 'leaderboard');
    const lkCoop = getHubFeatureLock(save, 'coop');
    dailyStripBox.hidden = lkDaily.locked;
    if (!lkDaily.locked) {
      const dcSt = getDailyChallengeState(save, ctx.now());
      dailyStripBox.append(
        h('button', {
          type: 'button',
          class: `hub-daily-pill${dcSt.canEarnFirstReward ? ' has-reward' : ''}`,
          dataset: { action: 'open-daily-challenge' },
          onClick: () => openDailyChallenge(),
        },
        h('span', { class: 'hub-daily-pill__txt' }, '异事')),
        h('button', {
          type: 'button',
          class: `hub-daily-pill${snSt.claimableCount > 0 ? ' has-reward' : ''}`,
          dataset: { action: 'open-season' },
          onClick: () => openSeason(),
        },
        h('span', { class: 'hub-daily-pill__txt' }, '守夜令'),
        h('small', { class: 'hub-daily-pill__sub' }, `${snSt.currentTier}/${snSt.maxTier}`)),
      );

      ribbonBox.appendChild(
        ribbonItem('差事', 'open-daily', () => openDaily(), unclaimedDaily, false),
      );
    }
    ribbonBox.append(
      ribbonItem('鬼市', 'open-market', () => guardFeature('market', () => openMarket(getActiveHero())), 0, lkMarket.locked),
      ribbonItem('功绩', 'open-achievements', () => guardFeature('achievements', () => openAchievements()), lkAch.locked ? 0 : unclaimedAch, lkAch.locked),
      ribbonItem('天榜', 'open-leaderboard', () => guardFeature('leaderboard', () => {
        if (ctx.onOpenLeaderboard) ctx.onOpenLeaderboard();
        else openLocalLeaderboardFallback();
      }), 0, lkLb.locked),
      ribbonItem('同守', 'open-coop', () => guardFeature('coop', () => {
        if (ctx.onOpenCoop) ctx.onOpenCoop();
        else openCoopFallback();
      }), 0, lkCoop.locked),
    );
  }

  function ribbonItem(title, action, onClick, badgeCount = 0, locked = false) {
    const dot = badgeCount > 0
      ? h('span', { class: 'badge-dot', dataset: { badge: String(badgeCount) } }, String(badgeCount))
      : h('span', { class: 'badge-dot', hidden: true }, '0');
    return h('button', {
      type: 'button',
      class: `hub-ribbon__btn${badgeCount > 0 ? ' has-badge' : ''}${locked ? ' is-coach-locked' : ''}`,
      dataset: locked ? { action, locked: '1' } : { action },
      'aria-label': title,
      onClick,
    },
    h('b', {}, title),
    dot);
  }

  function getUnlockedWeaponList() {
    const raw = Array.isArray(save.unlockedWeapons) && save.unlockedWeapons.length
      ? save.unlockedWeapons.filter((w) => WEAPON_IDS.includes(w))
      : [...DEFAULT_UNLOCKED_WEAPONS];
    return raw.length ? raw : [...DEFAULT_UNLOCKED_WEAPONS];
  }

  function getRunWeaponPool() {
    const unlocked = getUnlockedWeaponList();
    const lockedHeroSigs = new Set(
      HERO_IDS.filter((h) => !save.unlockedHeroes.includes(h))
        .map((h) => heroInfo(h).weapon)
        .filter(Boolean),
    );
    const out = new Set(unlocked);
    for (const wid of WEAPON_IDS) {
      if (ACH_WEAPON_SET.has(wid) && !unlocked.includes(wid)) continue;
      if (lockedHeroSigs.has(wid) && !unlocked.includes(wid)) continue;
      out.add(wid);
    }
    return WEAPON_IDS.filter((wid) => out.has(wid));
  }

  function renderStart(animateSwitch = false) {
    const activeHero = getActiveHero();
    const unlockedWeapons = getUnlockedWeaponList();
    const activeStarter = getHeroStarterWeapon(save, activeHero);
    save.selectedStarterWeapon = activeStarter;
    const isSig = isHeroSignatureWeapon(activeHero, activeStarter);
    const hero = heroInfo(activeHero);

    // 1. 舞台左下角色铭牌（精炼为单行特性）
    const sigBadge = isSig
      ? h('div', { class: 'signature-badge' }, h('span', {}, '本命'))
      : h('div', { class: 'signature-badge is-hidden', hidden: true });

    clear(heroSpotlightEl).append(
      h('div', { class: 'hero-spotlight__top' },
        h('span', { class: 'hero-spotlight__name' }, hero.name),
        h('button', {
          type: 'button',
          class: 'hero-stage__wardrobe',
          onClick: () => guardFeature('market', () => openMarket(activeHero)),
        }, '衣冠'),
        sigBadge),
      h('p', { class: 'hero-spotlight__trait' },
        `${hero.ultName} · ${shortHeroTrait(hero.trait)}`));

    if (animateSwitch) {
      pulseClass(heroSpotlightEl, 'is-popping', 200);
    }

    // 1.5 紧凑分段地界切换
    const activeMap = getActiveMap();
    const unlockedMaps = Array.isArray(save.mapsUnlocked) && save.mapsUnlocked.length
      ? save.mapsUnlocked
      : ['qingshi'];
    clear(mapStripBox);
    for (const mid of MAP_IDS) {
      const mCfg = MAPS[mid];
      const mUnlocked = unlockedMaps.includes(mid);
      const mSel = activeMap === mid;
      const mulTxt = mUnlocked && mCfg.scoreMul > 1 ? `×${mCfg.scoreMul.toFixed(2)}` : '';
      mapStripBox.appendChild(h('button', {
        type: 'button',
        role: 'radio',
        dataset: { mapId: mid },
        'aria-checked': mSel ? 'true' : 'false',
        class: `hub-map-card${mSel ? ' is-on' : ''}${mUnlocked ? '' : ' is-map-locked'}`,
        onClick: () => {
          if (!mUnlocked) {
            toast(`未开放：${mCfg.unlockText}`);
            return;
          }
          if (save.selectedMap === mid) return;
          save.selectedMap = mid;
          ctx.persist(false);
          renderStart(true);
          stageCtl?.triggerBurst();
        },
      },
      h('span', { class: 'hub-map-card__name' }, mCfg.name),
      mulTxt ? h('small', { class: 'hub-map-card__sub' }, mulTxt) : null));
    }

    // 2. 守夜人头像列（未解锁仅暗化，去掉零碎“锁”字气泡）
    clear(heroRowEl);
    for (const id of HERO_IDS) {
      const info = heroInfo(id);
      const unlocked = save.unlockedHeroes.includes(id);
      const sel = activeHero === id;
      heroRowEl.appendChild(h('button', {
        type: 'button',
        role: 'radio',
        dataset: { heroId: id },
        'aria-checked': sel ? 'true' : 'false',
        class: `hero-tile${sel ? ' is-on' : ''}${unlocked ? '' : ' is-locked'}`,
        onClick: () => {
          if (!unlocked) {
            const p = heroUnlockProgress(save, id);
            const prog = p ? `（${p.have}/${p.need}）` : '';
            toast(`解锁条件：${info.unlock}${prog}`);
            return;
          }
          if (save.selectedHero === id) return;
          save.selectedHero = id;
          save.selectedStarterWeapon = getHeroStarterWeapon(save, id);
          ctx.persist(false);
          ctx.onProfileChange?.();
          renderStart(true);
          stageCtl?.triggerBurst();
        },
      },
      icon('hero', id, 34, HERO_GLYPH[id]),
      h('span', { class: 'hero-tile__name' }, info.short)));
    }

    // 3. 起手兵刃（表头右端直接展示单行流派与开光公式，零套娃卡片）
    const sTags = weaponTags(activeStarter).map(schoolName).join('·');
    const sPairId = weaponPairRelic(activeStarter);
    const formulaParts = [];
    if (sTags) formulaParts.push(sTags);
    if (isSig) formulaParts.push('本命+25%');
    if (sPairId) formulaParts.push(`配${relicName(sPairId)}→${weaponName(activeStarter, true)}`);
    starterHeadSubEl.textContent = formulaParts.join(' · ');

    const rawWeaponIds = [
      ...unlockedWeapons,
      ...[...ACH_WEAPON_SET].filter((w) => !unlockedWeapons.includes(w)),
    ];
    const priorityIds = [hero.weapon, activeStarter].filter((w, i, a) => w && rawWeaponIds.includes(w) && a.indexOf(w) === i);
    const displayWeaponIds = [
      ...priorityIds,
      ...rawWeaponIds.filter((w) => !priorityIds.includes(w)),
    ];
    clear(starterGridEl);
    let activeChipEl = null;
    for (const wid of displayWeaponIds) {
      const wUnlocked = unlockedWeapons.includes(wid);
      const picked = wUnlocked && activeStarter === wid;
      const wSig = isHeroSignatureWeapon(activeHero, wid);
      const wName = weaponName(wid, false);
      const chip = h('button', {
        type: 'button',
        role: 'radio',
        disabled: !wUnlocked,
        dataset: { starterWeapon: wid },
        'aria-checked': picked ? 'true' : 'false',
        class: `starter-chip${picked ? ' is-on' : ''}${wSig ? ' is-sig' : ''}${wUnlocked ? '' : ' is-locked'}`,
        onClick: () => {
          if (!wUnlocked) {
            toast('完成守夜功绩解锁');
            return;
          }
          if (setHeroStarterWeapon(save, activeHero, wid)) {
            ctx.persist(false);
            ctx.onProfileChange?.();
            renderStart(true);
            stageCtl?.triggerBurst();
          }
        },
      },
      icon('weapon', wid, 26, wName[0]),
      h('span', { class: 'starter-chip__name' }, wName),
      wSig && wUnlocked ? h('em', { class: 'starter-chip__tag' }, '本命') : null);
      if (picked) activeChipEl = chip;
      starterGridEl.appendChild(chip);
    }
    if (animateSwitch && activeChipEl) {
      try {
        activeChipEl.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      } catch {}
    }

    // 4. 夜色、镇物与护身符单行配置
    const n = Math.min(save.selectedNight, save.nightUnlocked);
    const nTag = conciseNightTag(n);
    const nightEl = h('div', { class: 'night' },
      h('button', {
        type: 'button', class: 'night__arrow', 'aria-label': '夜色降一级', disabled: n <= 0,
        onClick: () => { save.selectedNight = Math.max(0, n - 1); ctx.persist(false); renderStart(false); },
      }, '‹'),
      h('div', { class: 'night__mid' },
        h('p', { class: 'night__name' }, nightLabel(n)),
        nTag ? h('p', { class: 'night__desc' }, nTag) : null),
      h('button', {
        type: 'button', class: 'night__arrow', 'aria-label': '夜色升一级', disabled: n >= save.nightUnlocked,
        onClick: () => { save.selectedNight = Math.min(save.nightUnlocked, n + 1); ctx.persist(false); renderStart(false); },
      }, '›'));

    const counts = {};
    for (const c of save.charms) counts[c.relicId] = (counts[c.relicId] || 0) + 1;
    const charmIds = Object.keys(counts);
    if (charmPick && !counts[charmPick]) charmPick = null;
    let charmBtn = null;
    if (charmIds.length) {
      const opts = [null, ...charmIds];
      const idx = opts.indexOf(charmPick);
      charmBtn = h('button', {
        type: 'button',
        class: `charm-pick${charmPick ? ' is-on' : ''}`,
        onClick: () => { charmPick = opts[(idx + 1) % opts.length]; renderStart(false); },
      },
      h('span', { class: 'charm-pick__label' }, '护身'),
      h('span', { class: 'charm-pick__val' }, charmPick ? `${relicName(charmPick)}×${counts[charmPick]}` : '无'));
    }

    const ownedCurios = Array.isArray(save.curios?.owned) ? save.curios.owned : [];
    const eqCurios = Array.isArray(save.curios?.equipped) ? save.curios.equipped : [];
    const lkShopForBar = getHubFeatureLock(save, 'shop');
    let curioBtn = null;
    if (ownedCurios.length > 0 || !lkShopForBar.locked) {
      curioBtn = h('button', {
        type: 'button',
        dataset: { action: 'open-curios' },
        class: `curio-pick${eqCurios.length ? ' is-on' : ''}`,
        onClick: () => guardFeature('shop', () => openShop('curios')),
      },
      h('span', { class: 'charm-pick__label' }, '镇物'),
      h('span', { class: 'charm-pick__val' }, `${eqCurios.length}/${MAX_EQUIPPED_CURIOS}`));
    }

    clear(runBarEl).append(...[nightEl, curioBtn, charmBtn].filter(Boolean));
    ensureStage();
  }

  function renderNav() {
    clear(navBox);
    const st = getCheckinState(save, ctx.now());
    const lkShop = getHubFeatureLock(save, 'shop');
    const lkCodex = getHubFeatureLock(save, 'codex');
    const canAffordShop = !lkShop.locked && (
      getShopItems().some((it) => {
        const c = nextCost(save, it.id);
        return c !== null && save.coins >= c;
      }) ||
      ASTROLABE_IDS.some((bid) => {
        const c = nextAstrolabeCost(save, bid);
        return c !== null && save.coins >= c;
      })
    );
    navBox.append(
      navSeal('加点', () => guardFeature('shop', () => openShop()), canAffordShop, undefined, lkShop.locked),
      navSeal('图鉴', () => guardFeature('codex', () => openCodex(root, save)), false, '百物谱图鉴', lkCodex.locked),
      navSeal('更簿', () => openCheckin(), st.canClaim),
      navSeal('设置', () => openSettings()));
  }

  function navSeal(text, onClick, dot = false, label = undefined, locked = false) {
    return sealButton(h('span', { class: 'nav-seal' }, NAV_ART[text] ? artImg(NAV_ART[text], 'nav-seal__ico') : null, h('b', {}, text)), onClick, {
      kind: 'square',
      cls: `hub-dock-btn${dot ? ' has-dot' : ''}${locked ? ' is-coach-locked' : ''}`,
      label,
      dataset: locked ? { locked: '1' } : undefined,
    });
  }

  function refresh() {
    reconcileAchievements(save);
    reconcileCurios(save);
    refreshHeaderAndRibbon();
    renderStart(false);
    renderNav();
  }

  function openMarket(initialHero = 'all') {
    return openCosmeticShop(root, {
      save,
      persist: (syncCloud) => {
        ctx.persist(syncCloud);
        refreshHeaderAndRibbon();
      },
      onCosmeticChange: () => {
        ctx.onCosmeticChange?.();
        refresh();
        stageCtl?.triggerBurst();
      },
      onOpenStatShop: () => openShop(),
      initialHero,
    });
  }

  function openAchievements() {
    return openAchievementsModal(root, {
      save,
      tapAchievements: ctx.tapAchievements,
      persist: (syncCloud) => {
        ctx.persist(syncCloud);
        refresh();
      },
      onRewardClaimed: () => {
        ctx.onCosmeticChange?.();
        ctx.tapAchievements?.syncUnlocked?.(save, { silent: true });
        refresh();
      },
    });
  }

  function openDaily() {
    return openDailyModal(root, {
      save,
      now: () => ctx.now(),
      adsOn: () => ctx.adsOn(),
      runAd: (placement) => ctx.runAd(placement),
      persist: (syncCloud) => {
        ctx.persist(syncCloud);
        refresh();
      },
      onRewardClaimed: () => {
        ctx.onCosmeticChange?.();
        refresh();
      },
      onOpenChallenge: () => openDailyChallenge(),
    });
  }

  function openDailyChallenge() {
    return openDailyChallengeModal(root, {
      save,
      now: () => ctx.now(),
      onStartChallenge: (spec) => {
        if (ctx.onStartDailyChallenge) {
          ctx.onStartDailyChallenge(spec);
        } else {
          ctx.onStart({
            heroId: spec.heroId,
            startWeapon: spec.startWeapon,
            unlockedWeapons: [...WEAPON_IDS],
            nightLevel: spec.nightLevel,
            seed: spec.seed,
            runRules: spec.runRules,
            charm: null,
          });
        }
      },
      onOpenBoard: () => {
        if (ctx.onOpenLeaderboard) ctx.onOpenLeaderboard({ initialBoard: 'daily' });
        else openLocalLeaderboardFallback();
      },
    });
  }

  function openSeason() {
    return openSeasonModal(root, {
      save,
      now: () => ctx.now(),
      persist: (syncCloud) => {
        ctx.persist(syncCloud);
        refresh();
      },
      onSeasonChange: () => {
        ctx.onCosmeticChange?.();
        refresh();
        stageCtl?.triggerBurst();
      },
      onOpenBoard: () => {
        if (ctx.onOpenLeaderboard) ctx.onOpenLeaderboard({ initialBoard: 'season' });
        else openLocalLeaderboardFallback();
      },
    });
  }

  function openLocalLeaderboardFallback() {
    let v;
    let col = 'public';
    const tabBar = h('div', { class: 'seg pause-tabs', role: 'tablist' });
    const bodyBox = h('div', { class: 'lb-local-list' });
    const renderLb = () => {
      clear(tabBar);
      for (const [id, label] of [['public', '全服'], ['friends', '好友']]) {
        tabBar.appendChild(h('button', {
          type: 'button',
          role: 'tab',
          dataset: { collection: id },
          'aria-selected': col === id ? 'true' : 'false',
          class: `seg__opt${col === id ? ' is-on' : ''}`,
          onClick: () => { col = id; renderLb(); },
        }, label));
      }
      clear(bodyBox);
      const hist = Array.isArray(save.leaderboard?.history) ? save.leaderboard.history : [];
      if (!hist.length) {
        bodyBox.appendChild(h('p', { class: 'lb-empty muted' }, '暂无战绩记录'));
      } else {
        hist.slice(0, 10).forEach((row, idx) => {
          bodyBox.appendChild(h('div', { class: 'shop-row' },
            h('span', { class: 'stamp stamp--sm' }, String(idx + 1)),
            h('div', { class: 'shop-row__main' },
              h('p', { class: 'shop-row__name' }, `${row.daoName || save.daoName} · ${heroInfo(row.heroId).short}`),
              h('p', { class: 'shop-row__flavor' }, `${nightLabel(row.nightLevel || 0)} · 斩 ${row.kills} · ${formatTime(row.timeSec)}`)),
            h('b', {}, `${formatCoins(row.score)}`)));
        });
        applyStagger(bodyBox, '.shop-row', 8);
      }
    };
    renderLb();
    v = veil(root, scroll({
      title: '五更天榜',
      sub: save.leaderboard?.bestScore ? `最高 ${formatCoins(save.leaderboard.bestScore)}` : '',
      cls: 'scroll--dialog scroll--tall leaderboard-modal',
      body: h('div', { class: 'pause-body' }, tabBar, bodyBox),
      footer: [sealButton('返回', () => v.close(), { kind: 'ghost', dataset: { action: 'close-leaderboard' } })],
    }), { onBackdrop: () => v.close() });
  }

  function openCoopFallback() {
    let v;
    v = veil(root, scroll({
      title: '同守五更',
      cls: 'scroll--dialog coop-modal',
      body: h('p', { class: 'dialog-text' }, '二至四人结伴巡夜，倒地可画阵互救。'),
      footer: [sealButton('返回', () => v.close(), { kind: 'ghost', dataset: { action: 'close-coop' } })],
    }), { onBackdrop: () => v.close() });
  }

  // ───────── 修行（去闲聊台词，仅呈核心数值梯度）─────────
  function openShop(initialTab = 'base') {
    let v;
    let activeTab = ['base', 'astrolabe', 'curios'].includes(initialTab) ? initialTab : 'base';
    reconcileCurios(save);
    const head = h('div', { class: 'shop-coins shop-coins--bar' });
    const tabBar = h('div', { class: 'seg shop-tabs', role: 'tablist', 'aria-label': '修行分类' });
    const list = h('div', { class: 'shop-list' });

    const renderBaseTab = () => {
      for (const it of getShopItems()) {
        const lv = getLevel(save, it.id);
        const cost = nextCost(save, it.id);
        const copy = SHOP_COPY[it.id] || {};
        const pips = h('span', { class: 'pips', 'aria-label': `${lv}/${it.maxLevel} 级` },
          Array.from({ length: it.maxLevel }, (_, i) => h('i', { class: i < lv ? 'is-on' : '' })));
        const cur = lv > 0 ? describeLevel(it.id, lv) : '';
        const nxt = lv < it.maxLevel ? describeLevel(it.id, lv + 1) : '';
        const effect = !cur ? (it.desc || '')
          : nxt && nxt !== cur ? `${cur} → ${nxt.replace(/^\S+\s*/, '')}` : cur;
        list.appendChild(h('div', { class: 'shop-row' },
          h('div', { class: 'shop-row__main' },
            h('p', { class: 'shop-row__name' }, it.name || copy.name || it.id, pips),
            h('p', { class: 'shop-row__eff' }, effect)),
          cost === null
            ? h('span', { class: 'stamp stamp--sm stamp--ink' }, '满')
            : sealButton(h('span', { class: 'buy' }, h('b', {}, '升'), h('small', {}, String(cost))), () => {
              const r = buyLevel(save, it.id);
              if (!r.ok) { toast(r.reason === 'coins' ? `还差 ${cost - save.coins} 铜钱` : '已满级'); return; }
              ctx.persist(true);
              toast(`${it.name || copy.name} ${cnNum(r.level)}级`);
              render(false);
              refresh();
            }, { kind: 'small', disabled: save.coins < cost, label: `${it.name} 升级，${cost} 铜钱` })));
      }
    };

    const renderAstrolabeTab = () => {
      for (const bid of ASTROLABE_IDS) {
        const br = ASTROLABE_BRANCHES[bid];
        const lv = getAstrolabeLevel(save, bid);
        const cost = nextAstrolabeCost(save, bid);
        const pips = h('span', { class: 'pips', 'aria-label': `${lv}/${ASTROLABE_MAX_LEVEL} 阶` },
          Array.from({ length: ASTROLABE_MAX_LEVEL }, (_, i) => h('i', { class: i < lv ? 'is-on' : '' })));
        const tiersEl = h('div', { class: 'astrolabe-tiers' },
          br.tiers.map((t) => h('div', {
            class: `astrolabe-tier${lv >= t.level ? ' is-lit' : ''}${t.keystone ? ' is-keystone' : ''}`,
          },
          h('span', { class: 'astrolabe-tier__badge' }, t.keystone ? '秘传' : `${cnNum(t.level)}阶`),
          h('b', { class: 'astrolabe-tier__name' }, t.name),
          h('span', { class: 'astrolabe-tier__desc' }, t.desc))));

        list.appendChild(h('div', { class: 'astrolabe-card', dataset: { astrolabeBranch: bid } },
          h('div', { class: 'astrolabe-card__head' },
            h('p', { class: 'shop-row__name' }, br.name, pips, h('small', { class: 'astrolabe-sub' }, br.subtitle)),
            cost === null
              ? h('span', { class: 'stamp stamp--sm stamp--ink' }, '满')
              : sealButton(h('span', { class: 'buy' }, h('b', {}, '点星'), h('small', {}, String(cost))), () => {
                const r = buyAstrolabeLevel(save, bid);
                if (!r.ok) { toast(r.reason === 'coins' ? `还差 ${cost - save.coins} 铜钱` : '已满阶'); return; }
                ctx.persist(true);
                const tierInfo = br.tiers[r.level - 1];
                toast(`${br.name} · ${tierInfo?.name || r.level}`);
                render(false);
                refresh();
              }, { kind: 'small', disabled: save.coins < cost, dataset: { buyAstrolabe: bid } })),
          tiersEl));
      }
    };

    const renderCuriosTab = () => {
      const owned = new Set(Array.isArray(save.curios?.owned) ? save.curios.owned : []);
      const equipped = Array.isArray(save.curios?.equipped) ? save.curios.equipped : [];
      list.appendChild(h('div', { class: 'curio-head-banner' },
        h('b', {}, `已佩 ${equipped.length}/${MAX_EQUIPPED_CURIOS}`),
        h('span', {}, '永久随身，入局不耗')));

      for (const cid of CURIO_IDS) {
        const def = CURIOS[cid];
        const isOwned = owned.has(cid);
        const isEq = equipped.includes(cid);
        const actionEl = isOwned
          ? sealButton(isEq ? '已佩' : '佩挂', () => {
            const res = toggleEquipCurio(save, cid);
            if (res.ok) {
              ctx.persist(true);
              toast(res.equipped ? `已佩「${def.name}」` : `已卸「${def.name}」`);
              render(false);
              refresh();
            }
          }, {
            kind: 'small',
            cls: isEq ? 'is-equipped-curio' : '',
            dataset: { equipCurio: cid },
          })
          : sealButton(h('span', { class: 'buy' }, h('b', {}, '铸'), h('small', {}, String(def.cost))), () => {
            const res = buyCurio(save, cid);
            if (!res.ok) {
              toast(res.reason === 'coins' ? `还差 ${def.cost - save.coins} 铜钱` : '已拥有');
              return;
            }
            ctx.persist(true);
            toast(`铸成「${def.name}」`);
            render(false);
            refresh();
          }, { kind: 'small', disabled: save.coins < def.cost, dataset: { buyCurio: cid } });

        list.appendChild(h('div', {
          class: `curio-row${isOwned ? ' is-owned' : ''}${isEq ? ' is-equipped' : ''}`,
          dataset: { curioId: cid },
        },
        h('div', { class: 'shop-row__main' },
          h('p', { class: 'shop-row__name' },
            def.name,
            isEq ? h('span', { class: 'codex-tag is-on' }, '佩挂中') : null),
          h('p', { class: 'shop-row__eff' }, def.desc),
          !isOwned ? h('p', { class: 'shop-row__flavor' }, def.unlockHint) : null),
        actionEl));
      }
    };

    const render = (stagger = false) => {
      clear(head).append(
        coinTag(save.coins, true),
        h('button', {
          type: 'button',
          class: 'link-btn shop-market-link',
          dataset: { action: 'open-market' },
          onClick: () => {
            v?.close({ instant: true });
            ctx.onCloudFlush?.();
            openMarket(getActiveHero());
          },
        }, '鬼市衣冠 ›'),
      );
      clear(tabBar);
      const eqCount = Array.isArray(save.curios?.equipped) ? save.curios.equipped.length : 0;
      const astSum = ASTROLABE_IDS.reduce((s, id) => s + getAstrolabeLevel(save, id), 0);
      for (const [tid, tLabel] of [
        ['base', '筋骨'],
        ['astrolabe', `星盘 ${astSum}/12`],
        ['curios', `镇物 ${eqCount}/${MAX_EQUIPPED_CURIOS}`],
      ]) {
        tabBar.appendChild(h('button', {
          type: 'button',
          role: 'tab',
          dataset: { shopTab: tid },
          'aria-selected': activeTab === tid ? 'true' : 'false',
          class: `seg__opt${activeTab === tid ? ' is-on' : ''}`,
          onClick: () => {
            if (activeTab === tid) return;
            activeTab = tid;
            render(true);
            list.scrollTop = 0;
          },
        }, tLabel));
      }

      clear(list);
      if (activeTab === 'base') renderBaseTab();
      else if (activeTab === 'astrolabe') renderAstrolabeTab();
      else renderCuriosTab();

      if (stagger) applyStagger(list, '.shop-row, .astrolabe-card, .curio-row', 8);
    };
    const closeShop = () => {
      v?.close();
      ctx.onCloudFlush?.();
    };
    render(true);
    v = veil(root, scroll({
      title: '修行',
      cls: 'scroll--dialog scroll--tall shop-astrolabe-modal',
      body: [head, tabBar, list],
      footer: [sealButton('返回', closeShop, { kind: 'ghost', dataset: { action: 'close-modal' } })],
    }), { onBackdrop: closeShop });
  }

  // ───────── 更簿（7 日签到）─────────
  function openCheckin() {
    let v;
    const body = h('div', { class: 'checkin' });
    const foot = h('div', { class: 'checkin-foot' });
    const render = (stagger = false) => {
      const st = getCheckinState(save, ctx.now());
      clear(body);
      const grid = h('div', { class: 'checkin-grid' });
      for (const r of st.rewards) {
        const lines = [];
        if (r.coins) lines.push(`铜钱 ${r.coins}`);
        if (r.charms) lines.push('护身符');
        if (r.cosmetic) lines.push(r.cosmeticItem ? r.cosmeticItem.name : '铜钱 150');
        grid.appendChild(h('div', {
          class: `checkin-cell${r.claimed ? ' is-claimed' : ''}${r.current ? ' is-current' : ''}${r.cosmetic ? ' is-big' : ''}`,
        },
        h('span', { class: 'checkin-cell__day' }, `第${cnNum(r.day)}日`),
        h('span', { class: 'checkin-cell__gift' }, lines.map((t) => h('span', {}, t))),
        r.claimed ? h('i', { class: 'stamp stamp--xs checkin-cell__stamp' }, '签') : null));
      }
      if (stagger) applyStagger(grid, '.checkin-cell', 7);
      const noteTxt = st.rollback ? `日期异常（上次 ${save.checkin.lastClaimDate}）`
        : st.claimedToday ? '今日已签'
          : '';
      body.appendChild(grid);
      if (noteTxt) body.appendChild(h('p', { class: 'checkin-note' }, noteTxt));

      clear(foot);
      if (st.canClaim) {
        const claim = (doubled) => {
          const r = claimCheckin(save, ctx.now(), doubled);
          if (!r.ok) { toast('今日不可领'); return; }
          ctx.persist(true);
          toast(rewardText(r), 2200);
          render(false);
          refresh();
        };
        foot.appendChild(sealButton('签到领取', () => claim(false)));
        if (canShowCheckinDouble(ctx.adsOn(), st)) {
          foot.appendChild(adButton('看广告 · 双倍领取', async () => {
            const res = await ctx.runAd('checkinDouble');
            if (res === 'completed') claim(true);
          }));
        }
      }
      foot.appendChild(sealButton('返回', () => { v.close(); ctx.onCloudFlush?.(); }, { kind: 'ghost', dataset: { action: 'close-modal' } }));
    };
    render(true);
    v = veil(root, scroll({
      title: '更簿',
      cls: 'scroll--dialog',
      body,
      footer: [foot],
    }), { onBackdrop: () => { v.close(); ctx.onCloudFlush?.(); } });
  }

  function rewardText(r) {
    const parts = [];
    if (r.coins) parts.push(`铜钱 ${r.coins}`);
    const counts = {};
    for (const c of r.charms) counts[c.relicId] = (counts[c.relicId] || 0) + 1;
    for (const [id, k] of Object.entries(counts)) parts.push(`${CHARM_LABEL(id)}${k > 1 ? ' ×' + k : ''}`);
    if (r.cosmetic) parts.push(r.cosmetic.name);
    return `获得 ${parts.join('、')}${r.doubled ? '（双倍）' : ''}`;
  }

  // ───────── 设置 ─────────
  function openSettings() {
    let v;
    const cloudBox = h('div', { class: 'cloud-box' });

    const renderCloud = () => {
      clear(cloudBox);
      const st = ctx.cloudState?.() || { available: false };
      let desc = '本机自动保存';
      if (st.available) {
        if (st.syncing) desc = '正在同步云端…';
        else if (st.dirty && st.cooldownSec > 0) desc = `本机已存 · ${st.cooldownSec}秒后自动同步`;
        else if (st.lastError) desc = '云端暂忙，本机存档完好';
        else if (st.lastSyncAt > 0 || st.lastUploadAt > 0) desc = 'TapTap 云存档已同步';
        else desc = '已连接 TapTap 云存档';
      }
      cloudBox.appendChild(h('p', { class: 'cloud-box__title' }, '云存档'));
      cloudBox.appendChild(h('p', { class: 'cloud-box__desc' }, desc));
      if (st.available) {
        cloudBox.appendChild(h('div', { class: 'cloud-box__btns' },
          sealButton('上传云端', async () => {
            await ctx.onCloudUpload?.();
            renderCloud();
            refreshHeaderAndRibbon();
          }, { kind: 'small', disabled: st.syncing }),
          sealButton('拉取云端', async () => {
            await ctx.onCloudPull?.();
            renderCloud();
            refresh();
          }, { kind: 'ghost', cls: 'btn--small', disabled: st.syncing })));
      }
    };
    renderCloud();
    if (ctx.onCloudFlush) {
      Promise.resolve(ctx.onCloudFlush()).then(() => {
        if (cloudBox.isConnected) renderCloud();
        refreshHeaderAndRibbon();
      });
    }

    v = veil(root, scroll({
      title: '设置',
      cls: 'scroll--dialog',
      body: [
        settingsBody({ ...save.settings }, (s) => { ctx.onSettings(s); }),
        h('div', { class: 'ink-rule ink-rule--thin', 'aria-hidden': 'true' }),
        cloudBox,
        h('div', { class: 'settings-links' },
          h('button', { type: 'button', class: 'link-btn', onClick: () => showPrivacyDialog(root) }, '隐私政策'),
          h('button', { type: 'button', class: 'link-btn', onClick: () => showAgeDialog(root) }, '适龄提示 12+')),
      ],
      footer: [sealButton('完成', () => v.close(), { dataset: { action: 'close-modal' } })],
    }), { onBackdrop: () => v.close() });
  }

  refresh();
  return {
    el,
    refresh,
    teardown: destroyStage,
    openCheckin,
    openShop,
    openSettings,
    openMarket,
    openAchievements,
    openDaily,
    openDailyChallenge,
    openSeason,
  };
}
