// 局内覆盖层：暂停按钮、奇遇交互印、三选一（常规签/守夜命签 + 留签/弃签 + 已携6+6缩略栏 + 查看行囊检视抽屉）、
// 供盒敕封开光、街角奇遇、暂停行囊（羁绊/命签）、复活、鸡鸣通关。
// 所有对 run 的改动都通过 sim 函数完成，然后由这里决定 resume 还是弹下一个界面。
import { h, clear, scroll, sealButton, adButton, veil, toast, cnNum, formatBig } from './dom.js';
import {
  describeChoice, weaponName, relicName, pairOf, weaponPairRelic, relicTotalDesc,
  weaponTags, relicTags, schoolName, SCHOOL_TAG_IDS, blessingInfo,
  EVOLVE_INTRO, RECIPE_LABELS, RECIPE_SHORT, SHRINE_PROMPT_TEXT, SHRINE_FLAVOR,
  watchName, nightLabel,
} from './copy.js';
import { icon } from './icons.js';
import { settingsBody } from './settings.js';
import { confirmDialog } from './dialogs.js';
import { canShowRerollAd, canShowReviveAd } from '../ads/ad-policy.js';
import { MAX_WEAPONS, MAX_RELICS, MAX_WEAPON_LEVEL, PLAYER_BASE, RELIC_CAPSTONES, HARMONY_TUNING, HARMONY_IDS, comboTierFor } from '../sim/balance.js';
import { FUSIONS, FUSION_IDS } from '../sim/fusions.js';
import { SYNERGIES } from '../sim/synergies.js';
import { BOSS_NAMES, BOSS_EPITHETS } from '../render/fx.js';

const KIND_GLYPH = { coin: '钱', bun: '包', overflow: '溢' };
const SHRINE_GLYPH = { altar: '坛', trial: '碑', peddler: '货' };

function schoolPills(tags) {
  if (!tags || !tags.length) return null;
  return tags.map((t) => h('span', { class: `school-pill school-pill--${t}` }, schoolName(t)));
}

function findFusionProspect(r, weaponId) {
  if (!r || !weaponId || !Array.isArray(r.weapons)) return null;
  for (const fid of FUSION_IDS) {
    const f = FUSIONS[fid];
    if (f.primaryId !== weaponId && f.secondaryId !== weaponId) continue;
    const partnerId = f.primaryId === weaponId ? f.secondaryId : f.primaryId;
    const partner = r.weapons.find((w) => w.id === partnerId && !w.fusionId);
    if (!partner) continue;
    const self = r.weapons.find((w) => w.id === weaponId && !w.fusionId);
    return {
      fusion: f,
      partnerId,
      partnerName: weaponName(partnerId, !!partner.evolved),
      partnerEvolved: !!partner.evolved,
      selfOwned: !!self,
      selfEvolved: !!self?.evolved,
    };
  }
  return null;
}

function findHarmonyProspect(counts, tags, activeHarmonies = []) {
  if (!tags || !tags.length) return null;
  const activeSet = new Set(activeHarmonies.map((h) => h.id));
  for (const hid of HARMONY_IDS) {
    if (activeSet.has(hid)) continue;
    const h = HARMONY_TUNING[hid];
    let misses = 0;
    let coveredByPick = false;
    for (const [t, need] of Object.entries(h.requires)) {
      const cur = counts[t] || 0;
      if (cur < need) {
        const after = cur + (tags.includes(t) ? 1 : 0);
        if (after < need) {
          misses = 99;
          break;
        }
        misses += need - cur;
        if (tags.includes(t)) coveredByPick = true;
      }
    }
    if (coveredByPick && misses === 1) return h;
  }
  return null;
}

function findSynergyTierProspect(counts, tags, isNew) {
  if (!isNew || !tags || !tags.length) return null;
  let best = null;
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i];
    const cur = counts[tag] || 0;
    const next = cur + 1;
    const tiers = SYNERGIES[tag]?.tiers;
    if (!tiers) continue;
    for (let j = 0; j < tiers.length; j++) {
      if (tiers[j].tier === next) {
        if (!best || next > best.tier) best = { tag, tier: next, name: tiers[j].name };
      }
    }
  }
  return best;
}

function computeCardHint(r, c, d) {
  if (!r || !c) return '';
  if (d.kind === 'blessing') return d.evolveHint || '不占兵刃法器栏位';
  if (c.kind === 'relic' && c.level === 5 && RELIC_CAPSTONES[c.id]) {
    const cap = RELIC_CAPSTONES[c.id];
    return `五阶觉醒【${cap.name}】· ${cap.desc}`;
  }
  const fp = c.kind === 'weapon' ? findFusionProspect(r, c.id) : null;
  if (d.evolvable) {
    const targetName = weaponName(d.evolveTargetId || c.id, true);
    if (fp) return `可开光「${targetName}」· 再与「${fp.partnerName}」合契「${fp.fusion.name}」`;
    return `可开光 · 供盒敕封「${targetName}」`;
  }
  const counts = r.synergies?.counts || {};
  const harmonies = r.synergies?.harmonies || [];
  const isNewPick = Boolean(d.isNew);
  if (c.kind === 'weapon') {
    if (fp) {
      return `可合契 · 与「${fp.partnerName}」双开光成「${fp.fusion.name}」（腾1槽）`;
    }
    const pair = weaponPairRelic(c.id);
    const hasPair = pair && (r.relics || []).some((x) => x.id === pair);
    const tags = d.tags || weaponTags(c.id);
    const synNext = findSynergyTierProspect(counts, tags, isNewPick);
    const hp = isNewPick ? findHarmonyProspect(counts, tags, harmonies) : null;
    let bestTag = tags[0] || '';
    let bestCnt = bestTag ? (counts[bestTag] || 0) : 0;
    for (const t of tags) {
      if ((counts[t] || 0) > bestCnt) { bestTag = t; bestCnt = counts[t] || 0; }
    }
    if (hasPair) return `本命「${relicName(pair)}」已配 · 伍级开光`;
    if (synNext) return `即成羁绊【${synNext.name}】${synNext.tier}件`;
    if (hp) return `即启相生【${hp.name}】`;
    if (bestCnt >= 2) return `流派共鸣 · ${schoolName(bestTag)} ${bestCnt}/3`;
    if (pair) return `配「${relicName(pair)}」或同门三器开光`;
    return '';
  }
  if (c.kind === 'relic') {
    const pair = pairOf(c.id);
    const hasPairW = pair && (r.weapons || []).some((w) => w.id === pair && !w.evolved);
    const tags = d.tags || relicTags(c.id);
    const synNext = findSynergyTierProspect(counts, tags, isNewPick);
    const hp = isNewPick ? findHarmonyProspect(counts, tags, harmonies) : null;
    let bestTag = tags[0] || '';
    let bestCnt = bestTag ? (counts[bestTag] || 0) : 0;
    for (const t of tags) {
      if ((counts[t] || 0) > bestCnt) { bestTag = t; bestCnt = counts[t] || 0; }
    }
    if (hasPairW) return `本命配「${weaponName(pair)}」增伤 +18%`;
    if (synNext) return `即成羁绊【${synNext.name}】${synNext.tier}件`;
    if (hp) return `即启相生【${hp.name}】`;
    if (c.level >= 5) return '满阶法器 · 助满级兵刃开光';
    if (bestCnt >= 1) return `流派共鸣 · ${schoolName(bestTag)} ${bestCnt}/3`;
  }
  return '';
}

/**
 * deps: { game, sim: { chooseUpgrade, rerollChoices, banishChoice, toggleLockChoice, grantAdRerolls,
 *                      openChest, interactShrine, resolveShrine, dismissShrine, revive, enterEndless,
 *                      getEvolutionRecipe, canEvolve },
 *         adsOn(), runAd(placement), getSettings(), onSettings(s), onFinish(), onCodexSync?(run), audio }
 */
export function createRunUI(root, deps) {
  const { game, sim } = deps;
  let hud = null;
  let hudMounted = false;
  let shrineBtn = null;
  let shrineSealEl = null;
  let shrineLabelEl = null;
  let shrineMounted = false;
  let lastShrineId = null;
  let current = null;      // { type, close, el, openedAt, sync?, onHotKey? }
  let hintEl = null;
  let inspectorEl = null;
  let inspectorPeeking = false;
  let runKeyBound = false;

  const run = () => game.run;
  const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

  function onRunKeydown(e) {
    if (!hudMounted || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = e.key || '';
    const lower = key.toLowerCase();

    if (inspectorEl && inspectorEl.isConnected) {
      if (key === 'Tab') {
        e.preventDefault();
        closeInspector();
      }
      return;
    }

    // 确认弹窗打开时交由弹窗处理
    if (root && root.querySelectorAll('.veil').length > (current ? 1 : 0)) return;

    if (!current) {
      const r = run();
      if (!r || r.status !== 'playing') return;
      if (key === 'Escape' || lower === 'p' || key === 'Tab') {
        e.preventDefault();
        deps.audio?.play('click');
        showPause();
      }
      return;
    }

    const elapsed = nowMs() - (current.openedAt || 0);
    if (current.type === 'pause') {
      if (key === 'Escape' || lower === 'p' || key === 'Tab') {
        e.preventDefault();
        closeCurrent();
        game.resume();
        syncHud(run());
      }
      return;
    }

    if (current.type === 'levelup') {
      if (key === 'Tab') {
        e.preventDefault();
        deps.audio?.play('paper');
        openInspector();
        return;
      }
      if (elapsed >= 120 && (key === '1' || key === '2' || key === '3')) {
        e.preventDefault();
        current.onHotKey?.('pick', Number(key) - 1);
        return;
      }
      if (elapsed >= 120 && lower === 'r') {
        e.preventDefault();
        current.onHotKey?.('reroll');
      }
      return;
    }

    if (current.type === 'chest') {
      if (key === '1' || key === '2' || key === '3') {
        const btns = current.el?.querySelectorAll('.chest-choice[role="radio"]');
        const target = btns?.[Number(key) - 1];
        if (target) {
          e.preventDefault();
          target.click();
        }
        return;
      }
      if (elapsed >= 200 && (key === 'Enter' || key === ' ')) {
        const confirmBtn = current.el?.querySelector('[data-action="confirm-chest"]');
        if (confirmBtn && !confirmBtn.disabled) {
          e.preventDefault();
          confirmBtn.click();
        }
      }
      return;
    }

    if (current.type === 'shrine') {
      if (elapsed >= 120 && (key === '1' || key === '2' || key === '3')) {
        const optBtn = current.el?.querySelector(`[data-shrine-option="${Number(key) - 1}"]`);
        if (optBtn && !optBtn.disabled) {
          e.preventDefault();
          optBtn.click();
        }
        return;
      }
      if (key === 'Escape') {
        const dismissBtn = current.el?.querySelector('[data-action="dismiss-shrine"]');
        if (dismissBtn) {
          e.preventDefault();
          dismissBtn.click();
        }
      }
    }
  }

  function onInspectorKeydown(e) {
    if (!inspectorEl || !inspectorEl.isConnected) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeInspector();
    }
  }

  function setInspectorPeek(peeking) {
    inspectorPeeking = Boolean(peeking);
    if (inspectorEl) {
      inspectorEl.classList.toggle('is-peeking', inspectorPeeking);
      inspectorEl.dataset.peeking = inspectorPeeking ? '1' : '0';
    }
    if (current?.el) {
      current.el.classList.toggle('is-inspector-peeking', inspectorPeeking);
    }
  }

  function closeInspector() {
    setInspectorPeek(false);
    if (inspectorEl) {
      inspectorEl.remove();
      inspectorEl = null;
    }
    window.removeEventListener('keydown', onInspectorKeydown, true);
  }

  function openInspector() {
    const r = run();
    if (!r || !current) return;
    if (inspectorEl && inspectorEl.isConnected) {
      setInspectorPeek(false);
      return;
    }
    closeInspector();
    game.pause();
    deps.onCodexSync?.(r);

    let pointerHeld = false;
    const peekBtn = h('button', {
      type: 'button',
      class: 'btn btn--ghost btn--small inspector-peek-btn',
      dataset: { action: 'peek-battlefield' },
      onPointerdown: (e) => {
        e.stopPropagation();
        pointerHeld = true;
        setInspectorPeek(true);
      },
      onPointerup: (e) => {
        e.stopPropagation();
        if (pointerHeld) {
          pointerHeld = false;
          setInspectorPeek(false);
        }
      },
      onPointercancel: () => {
        if (pointerHeld) {
          pointerHeld = false;
          setInspectorPeek(false);
        }
      },
      onMouseleave: () => {
        if (pointerHeld) {
          pointerHeld = false;
          setInspectorPeek(false);
        }
      },
      onClick: (e) => {
        e.stopPropagation();
        if (e.detail === 0) {
          setInspectorPeek(!inspectorPeeking);
        }
      },
    }, '按住透视战场');

    const topCloseBtn = h('button', {
      type: 'button',
      class: 'btn btn--seal btn--small',
      dataset: { action: 'close-inspector' },
      onClick: (e) => {
        e.stopPropagation();
        deps.audio?.play('paper');
        closeInspector();
      },
    }, '返回选签');

    const headTools = h('div', { class: 'inspector-tools' }, peekBtn, topCloseBtn);
    const panel = scroll({
      title: '行囊检视',
      sub: `${watchName(r.watch)} · 已携兵刃 ${(r.weapons || []).length}/${MAX_WEAPONS} · 法器 ${(r.relics || []).length}/${MAX_RELICS}`,
      cls: 'scroll--dialog scroll--tall inspector-panel',
      body: h('div', { class: 'inspector-body' }, headTools, buildPauseLoadout(r)),
      footer: [
        sealButton('合卷返回选签', () => {
          deps.audio?.play('paper');
          closeInspector();
        }, { cls: 'btn--wide', dataset: { action: 'close-inspector' } }),
      ],
    });

    const wrap = h('div', {
      class: 'veil veil--inspector',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '行囊器物与流派羁绊检视',
      onClick: (e) => {
        e.stopPropagation();
        if (e.target === wrap) {
          closeInspector();
        }
      },
    }, panel);

    inspectorEl = wrap;
    setInspectorPeek(false);
    root.appendChild(wrap);
    window.addEventListener('keydown', onInspectorKeydown, true);
  }

  /** 紧凑型已携 6 兵刃 + 6 法器缩略栏 + 「查看行囊」入口（F10） */
  function buildSelectionOwnedBar(r, ownerSource = null) {
    const src = ownerSource || r;
    const weapons = Array.isArray(src?.weapons) ? src.weapons : [];
    const relics = Array.isArray(src?.relics) ? src.relics : [];
    const synCounts = r?.synergies?.counts || {};

    const activeSynBadges = SCHOOL_TAG_IDS
      .filter((t) => (synCounts[t] || 0) >= 2)
      .map((t) => h('span', { class: `owned-syn school-pill school-pill--${t}` }, `${schoolName(t)}${synCounts[t]}`));

    const wRow = h('div', { class: 'selection-owned-row' });
    for (let i = 0; i < MAX_WEAPONS; i++) {
      const w = weapons[i];
      if (w) {
        const nm = w.fusionName || weaponName(w.id, !!w.evolved);
        wRow.appendChild(h('div', {
          class: `owned-slot${w.fusionId ? ' is-evo is-fusion' : w.evolved ? ' is-evo' : ' is-filled'}`,
          dataset: { slotKind: 'weapon', slotIndex: String(i), itemId: w.id },
          title: `${nm} ${w.fusionId ? '宗师合契' : w.evolved ? '已开光' : w.level + '级'}`,
        },
        icon(w.evolved ? 'evo' : 'weapon', w.id, 22, nm[0] || '刃'),
        h('span', { class: 'owned-slot__lv' }, w.fusionId ? '合' : w.evolved ? '开' : String(w.level || 1))));
      } else {
        wRow.appendChild(h('div', {
          class: 'owned-slot is-empty',
          dataset: { slotKind: 'weapon', slotIndex: String(i) },
        }, h('span', { class: 'owned-slot__empty' }, '刃')));
      }
    }

    const rRow = h('div', { class: 'selection-owned-row' });
    for (let i = 0; i < MAX_RELICS; i++) {
      const rel = relics[i];
      if (rel) {
        const nm = relicName(rel.id);
        const isCap = rel.level >= 5;
        rRow.appendChild(h('div', {
          class: `owned-slot${isCap ? ' is-evo' : ' is-filled'}`,
          dataset: { slotKind: 'relic', slotIndex: String(i), itemId: rel.id },
          title: `${nm} ${rel.level}级${isCap && RELIC_CAPSTONES[rel.id] ? ` · 觉醒【${RELIC_CAPSTONES[rel.id].name}】` : ''}`,
        },
        icon('relic', rel.id, 22, nm[0] || '器'),
        h('span', { class: 'owned-slot__lv' }, isCap ? '觉' : String(rel.level || 1))));
      } else {
        rRow.appendChild(h('div', {
          class: 'owned-slot is-empty',
          dataset: { slotKind: 'relic', slotIndex: String(i) },
        }, h('span', { class: 'owned-slot__empty' }, '器')));
      }
    }

    return h('div', { class: 'selection-owned-bar' },
      h('div', { class: 'selection-owned-bar__head' },
        h('div', { class: 'selection-owned-bar__meta' },
          h('span', { class: 'selection-owned-bar__label' }, `已携 刃${weapons.length}/${MAX_WEAPONS} · 器${relics.length}/${MAX_RELICS}`),
          ...activeSynBadges),
        h('button', {
          type: 'button',
          class: 'owned-inspect-btn',
          dataset: { action: 'inspect-loadout' },
          onClick: (e) => {
            e.stopPropagation();
            deps.audio?.play('paper');
            openInspector();
          },
        }, '查看行囊')),
      wRow,
      rRow);
  }

  function mountHud() {
    unmountHud();
    hud = h('button', {
      type: 'button', class: 'pause-btn', 'aria-label': '暂停',
      onClick: () => { deps.audio?.play('click'); showPause(); },
    }, h('span', {}, '歇'));
    shrineSealEl = h('i', { class: 'shrine-prompt__seal', 'aria-hidden': 'true' }, '坛');
    shrineLabelEl = h('span', { class: 'shrine-prompt__text' }, '参拜香案');
    shrineBtn = h('button', {
      type: 'button',
      class: 'shrine-prompt',
      dataset: { action: 'interact-shrine' },
      onClick: () => {
        const r = run();
        if (!r || r.status !== 'playing' || current) return;
        if (sim.interactShrine?.(r)) {
          deps.audio?.play('woodblock');
          handleStatus(r, true);
        }
      },
    }, shrineSealEl, shrineLabelEl);
    hudMounted = true;
    shrineMounted = false;
    lastShrineId = null;
    root.appendChild(hud);
    if (!runKeyBound && typeof window !== 'undefined') {
      window.addEventListener('keydown', onRunKeydown);
      runKeyBound = true;
    }
    syncHud(run());
  }

  function unmountHud() {
    hudMounted = false;
    if (runKeyBound && typeof window !== 'undefined') {
      window.removeEventListener('keydown', onRunKeydown);
      runKeyBound = false;
    }
    hud?.remove();
    hud = null;
    shrineBtn?.remove();
    shrineBtn = null;
    shrineSealEl = null;
    shrineLabelEl = null;
    shrineMounted = false;
    lastShrineId = null;
  }

  function syncHud(r = run()) {
    if (current?.type === 'shrine' && typeof current.sync === 'function') {
      current.sync(r);
    }
    if (!hudMounted || !shrineBtn) return;
    const s = (!current && r && r.status === 'playing' && r.nearbyShrine && !r.nearbyShrine.used && !r.nearbyShrine.active)
      ? r.nearbyShrine
      : null;
    if (s) {
      if (s.id !== lastShrineId) {
        lastShrineId = s.id;
        shrineBtn.dataset.shrineKind = s.kind;
        shrineBtn.dataset.shrineId = String(s.id);
        shrineSealEl.textContent = SHRINE_GLYPH[s.kind] || '奇';
        shrineLabelEl.textContent = SHRINE_PROMPT_TEXT[s.kind] || '街角奇遇';
      }
      if (!shrineMounted) {
        root.appendChild(shrineBtn);
        shrineMounted = true;
      }
    } else if (shrineMounted) {
      shrineBtn.remove();
      shrineMounted = false;
      lastShrineId = null;
    }
  }

  function open(type, content, cls = '', attrs = {}) {
    closeCurrent();
    game.pause();
    const v = veil(root, content, {
      cls: `veil--run overlay overlay--${type}${cls ? ' ' + cls : ''}`,
      attrs,
    });
    current = { type, close: v.close, el: v.el, openedAt: nowMs() };
    if (hud) hud.hidden = true;
    syncHud(null);
    return v;
  }

  let coopLevelTimer = 0;

  function stopCoopLevelTimer() {
    if (coopLevelTimer) {
      clearInterval(coopLevelTimer);
      coopLevelTimer = 0;
    }
  }

  function closeCurrent() {
    stopCoopLevelTimer();
    closeInspector();
    current?.close();
    current = null;
    if (hud) hud.hidden = false;
    syncHud(run());
  }

  /** 操作完 run 之后：还在 playing 就继续；否则弹出对应界面。 */
  function proceed() {
    const r = run();
    if (!r) return;
    if (r.status === 'playing') {
      closeCurrent();
      game.resume();
      syncHud(r);
    } else {
      handleStatus(r, true);
    }
  }

  function handleStatus(r, force = false) {
    if (!r) return;
    if (!force && current && current.type === r.status) return;
    switch (r.status) {
      case 'levelup': showLevelUp(); break;
      case 'chest': showChest(); break;
      case 'shrine': showShrine(); break;
      case 'dead': showRevive(); break;
      case 'cleared': showCleared(); break;
      case 'playing':
        if (current && current.type !== 'pause') closeCurrent();
        syncHud(r);
        break;
      default: break;
    }
  }

  // ───────── 三选一（常规升级签 / 守夜命签 / 互联网联机全员 15s 独立三选一）─────────
  function showLevelUp() {
    stopCoopLevelTimer();
    const initRun = run();
    const initMode = initRun?.choiceMode === 'blessing' ? 'blessing' : 'normal';
    const titleEl = h('h2', { class: 'levelup-title' }, initMode === 'blessing' ? '守夜命签' : '抽一支签');
    const sub = h('p', { class: 'levelup-sub' });
    const ownedHolder = h('div', { class: 'levelup-owned-holder' });
    const cards = h('div', { class: 'qian-row' });
    const actions = h('div', { class: 'levelup-actions' });
    const wrapEl = h('div', { class: 'levelup', dataset: { choiceMode: initMode } },
      titleEl, sub, ownedHolder, cards, actions);

    const v = open('levelup', wrapEl, '', { dataset: { choiceMode: initMode } });

    let picked = false;
    let remainSec = 15;
    let trackedSeq = initRun?._coopLevelSeq || 0;

    const pick = (i) => {
      const rr = run();
      if (!rr || picked || inspectorEl) return;
      const isCoopIndep = Boolean(rr._coopLockstep && Array.isArray(rr.coopChoicesBySlot));
      if (isCoopIndep) {
        const mySlot = Number.isInteger(rr._localSlot) ? rr._localSlot : 0;
        if (rr.coopPickedBySlot?.[mySlot] !== undefined) return;
        picked = true;
        deps.audio?.play('woodblock');
        if (typeof deps.onCoopChooseUpgrade === 'function') {
          deps.onCoopChooseUpgrade(mySlot, i);
        } else {
          sim.chooseCoopUpgrade?.(rr, mySlot, i);
        }
        deps.onCodexSync?.(run());
        picked = false;
        const afterRun = run();
        if (afterRun?.status === 'levelup') {
          render();
        } else {
          proceed();
        }
        return;
      }

      picked = true;
      sim.chooseUpgrade(rr, i);
      deps.onCodexSync?.(run());
      deps.audio?.play('woodblock');
      picked = false;
      if (run()?.status === 'levelup') { render(); return; }
      proceed();
    };

    function render(isReroll = false) {
      const rr = run();
      if (!rr) return;
      const isCoopIndep = Boolean(rr._coopLockstep && Array.isArray(rr.coopChoicesBySlot));
      if (isCoopIndep && (rr._coopLevelSeq || 0) !== trackedSeq) {
        trackedSeq = rr._coopLevelSeq || 0;
        remainSec = 15;
      }
      const mySlot = isCoopIndep && Number.isInteger(rr._localSlot) ? rr._localSlot : 0;
      const myPlayer = isCoopIndep && rr.players?.[mySlot] ? rr.players[mySlot] : rr.player;
      const myPickedIdx = isCoopIndep ? rr.coopPickedBySlot?.[mySlot] : undefined;
      const activeChoices = isCoopIndep
        ? (rr.coopChoicesBySlot[mySlot] || [])
        : (rr.choices || []);

      const mode = rr.choiceMode === 'blessing' ? 'blessing' : 'normal';
      v.el.dataset.choiceMode = mode;
      wrapEl.dataset.choiceMode = mode;
      v.el.classList.toggle('is-blessing-mode', mode === 'blessing');

      if (isCoopIndep) {
        const pickedCnt = rr.coopPickedBySlot ? Object.keys(rr.coopPickedBySlot).length : 0;
        const totalCnt = rr.players?.length || 2;
        titleEl.textContent = mode === 'blessing' ? '同守命签' : '各自择签';
        if (myPickedIdx !== undefined) {
          sub.textContent = `已择签 · 静候同行道友确认（${pickedCnt}/${totalCnt} · ${remainSec}秒）`;
        } else {
          sub.textContent = `升到${cnNum(rr.player?.level ?? 1)}级 · 请在 ${remainSec} 秒内择定本命强化（${pickedCnt}/${totalCnt}）`;
        }
      } else if (mode === 'blessing') {
        titleEl.textContent = '守夜命签';
        sub.textContent = `${watchName(rr.watch)}交更 · 择一道命签（不占器物栏）`;
      } else {
        titleEl.textContent = '抽一支签';
        const banishCnt = rr.banishesLeft || 0;
        sub.textContent = `升到${cnNum(rr.player?.level ?? 1)}级 · 留签下回保留 · 弃签本局封除（余${banishCnt}）`;
      }

      clear(ownedHolder).appendChild(buildSelectionOwnedBar(rr, isCoopIndep ? myPlayer : rr));

      clear(cards);
      activeChoices.forEach((c, i) => {
        const d = describeChoice(c);
        const isBlessing = mode === 'blessing' || d.kind === 'blessing';
        const isCursed = d.tier === 'cursed';
        const isLocked = !isBlessing && !isCoopIndep && !!c.locked;
        const isChosenByMe = myPickedIdx === i;
        const glyph = KIND_GLYPH[d.kind] || (d.name || '？')[0];
        const hint = computeCardHint(rr, c, d);

        const cardCls = [
          'qian',
          d.isNew && !isBlessing ? 'is-new' : '',
          d.evolvable ? 'is-evo' : '',
          isLocked ? 'is-locked' : '',
          isChosenByMe ? 'is-locked' : '',
          isBlessing ? 'qian--blessing' : '',
          isBlessing ? (isCursed ? 'qian--cursed' : 'qian--auspicious') : '',
        ].filter(Boolean).join(' ');

        const cardDataset = {
          choiceIndex: String(i),
          itemId: String(c.id),
          itemKind: String(c.kind),
          locked: isLocked ? 'true' : 'false',
        };
        if (d.tier) cardDataset.tier = d.tier;

        let actsEl = null;
        if (!isBlessing && !isCoopIndep) {
          const banishCnt = rr.banishesLeft || 0;
          const canBanish = banishCnt > 0 && (c.kind === 'weapon' || c.kind === 'relic');
          actsEl = h('div', { class: 'qian__acts' },
            h('button', {
              type: 'button',
              class: `qian-act qian-act--lock${isLocked ? ' is-on' : ''}`,
              dataset: { action: 'lock', choiceIndex: String(i) },
              'aria-pressed': isLocked ? 'true' : 'false',
              'aria-label': `${isLocked ? '取消留签' : '留签'}：${d.name}`,
              onClick: (e) => {
                e.stopPropagation();
                if (sim.toggleLockChoice?.(run(), i)) {
                  deps.audio?.play('paper');
                  if (!isLocked) toast(`已留签：下回保留「${d.name}」`);
                  render();
                }
              },
            },
            h('i', { class: 'qian-act__seal', 'aria-hidden': 'true' }, '留'),
            h('span', {}, isLocked ? '已留' : '留签')),
            h('button', {
              type: 'button',
              class: `qian-act qian-act--banish${canBanish ? ' is-ready' : ''}`,
              disabled: !canBanish,
              dataset: { action: 'banish', choiceIndex: String(i) },
              'aria-label': `弃签：${d.name}`,
              onClick: (e) => {
                e.stopPropagation();
                if (!sim.banishChoice?.(run(), i)) {
                  toast('弃签次数已尽');
                  return;
                }
                deps.audio?.play('banish');
                toast(`已封除「${d.name}」并重抽新签`);
                render();
              },
            },
            h('i', { class: 'qian-act__seal', 'aria-hidden': 'true' }, '封'),
            h('span', {}, `弃签${banishCnt > 0 ? `·${banishCnt}` : ''}`)));
        }

        const lvBadge = isBlessing
          ? h('span', { class: `qian__lv${isCursed ? ' is-cursed' : ''}` }, isCursed ? '凶签' : '吉签')
          : d.level
            ? h('span', { class: 'qian__lv' }, d.isNew ? '初得' : `${cnNum(d.level)}级`)
            : d.levelText
              ? h('span', { class: 'qian__lv' }, d.levelText)
              : null;

        const rightStamp = isChosenByMe
          ? h('i', { class: 'stamp qian__new' }, '定')
          : isBlessing
            ? h('i', { class: `stamp qian__new${isCursed ? ' stamp--ink' : ''}` }, isCursed ? '凶' : '吉')
            : d.isNew
              ? h('i', { class: 'stamp qian__new' }, '新')
              : null;

        const fusionProspect = !isBlessing && c.kind === 'weapon' ? findFusionProspect(rr, c.id) : null;
        const leftTag = isLocked
          ? h('i', { class: 'qian__evo is-lock-tag' }, '已留')
          : c.capstone
            ? h('i', { class: 'qian__evo' }, '五阶觉醒')
            : d.evolvable
              ? h('i', { class: 'qian__evo' }, '可开光')
              : fusionProspect
                ? h('i', { class: 'qian__evo is-fusion-tag' }, '可合契')
                : null;

        const cardIcon = isBlessing
          ? icon('blessing', d.id, 40, isCursed ? '凶' : '吉', { tone: isCursed ? 'cursed' : 'auspicious' })
          : icon(d.kind, d.id, 42, glyph);

        const card = h('div', {
          role: 'button',
          tabindex: '0',
          class: `${cardCls}${c.capstone ? ' is-evo' : ''}${fusionProspect && !d.evolvable ? ' is-fusion-hint' : ''}${isReroll ? ' is-redealt' : ''}`,
          style: { '--qian-i': String(i), '--qian-tilt': `${(i - 1) * 2.2}deg` },
          dataset: cardDataset,
          'aria-label': `${d.name}${d.level ? ' ' + d.level + '级' : ''}：${d.desc}`,
          onClick: () => pick(i),
          onKeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              pick(i);
            }
          },
        },
        h('span', { class: 'qian__cap', 'aria-hidden': 'true' }),
        h('span', { class: 'qian__key', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', { class: 'qian__icon' }, cardIcon),
        h('span', { class: `qian__name${(d.name || '').length >= 5 ? ' is-long' : ''}` }, d.name),
        h('span', { class: 'qian__meta' }, lvBadge, schoolPills(d.tags)),
        h('span', { class: 'qian__desc' }, d.desc),
        hint ? h('span', { class: `qian__hint${d.evolvable || c.capstone || fusionProspect ? ' is-ready' : ''}` }, hint) : null,
        actsEl,
        rightStamp,
        leftTag);

        cards.appendChild(card);
      });

      clear(actions);
      if (isCoopIndep) {
        return;
      }
      const left = (rr.rerolls?.free || 0) + (rr.rerolls?.ad || 0);
      actions.appendChild(sealButton(mode === 'blessing' ? '改命换签' : '换签', () => {
        if (!sim.rerollChoices(run())) { toast('签换完了'); return; }
        deps.audio?.play('paper');
        render(true);
      }, {
        kind: 'ghost',
        badge: left,
        disabled: left <= 0,
        label: `换签，剩 ${left} 次`,
        dataset: { action: 'reroll' },
      }));

      if (canShowRerollAd(deps.adsOn(), rr)) {
        actions.appendChild(adButton('看广告 · 再换三次', async () => {
          const res = await deps.runAd('reroll');
          if (res === 'completed') {
            if (sim.grantAdRerolls(run())) toast('又求得三回签');
            else toast('本局广告次数已用完');
            render();
          }
        }));
      }
    }

    current.onHotKey = (action, idx) => {
      const rr = run();
      if (!rr || rr.status !== 'levelup') return;
      if (action === 'pick') {
        const isCoopIndep = Boolean(rr._coopLockstep && Array.isArray(rr.coopChoicesBySlot));
        const mySlot = isCoopIndep && Number.isInteger(rr._localSlot) ? rr._localSlot : 0;
        const list = isCoopIndep ? (rr.coopChoicesBySlot[mySlot] || []) : (rr.choices || []);
        if (idx >= 0 && idx < list.length) pick(idx);
      } else if (action === 'reroll') {
        if (rr._coopLockstep && Array.isArray(rr.coopChoicesBySlot)) return;
        if (!sim.rerollChoices(rr)) { toast('签换完了'); return; }
        deps.audio?.play('paper');
        render(true);
      }
    };

    current.syncLevelUp = () => {
      const rr = run();
      if (!rr) return;
      if (rr.status === 'levelup') render(false);
      else proceed();
    };

    if (initRun?._coopLockstep && Array.isArray(initRun.coopChoicesBySlot)) {
      coopLevelTimer = setInterval(() => {
        const rr = run();
        if (!rr || rr.status !== 'levelup' || !Array.isArray(rr.coopChoicesBySlot)) {
          stopCoopLevelTimer();
          return;
        }
        remainSec = Math.max(0, remainSec - 1);
        const mySlot = Number.isInteger(rr._localSlot) ? rr._localSlot : 0;
        if (remainSec <= 0) {
          if (rr.coopPickedBySlot?.[mySlot] === undefined) {
            const myChoices = rr.coopChoicesBySlot[mySlot] || [];
            const recIdx = sim.pickRecommendedChoiceIndex
              ? sim.pickRecommendedChoiceIndex(rr.players?.[mySlot]?.heroId || rr.heroId, myChoices)
              : 0;
            pick(recIdx);
            return;
          }
          // 防死锁兜底：超时后再宽限 1 秒为仍未确认的挂起远端槽位补上确定性推荐签
          for (let s = 0; s < (rr.players?.length || 0); s++) {
            if (rr.coopPickedBySlot?.[s] === undefined) {
              const sChoices = rr.coopChoicesBySlot[s] || [];
              const sRec = sim.pickRecommendedChoiceIndex
                ? sim.pickRecommendedChoiceIndex(rr.players[s]?.heroId || 'zhou', sChoices)
                : 0;
              sim.chooseCoopUpgrade?.(rr, s, sRec);
            }
          }
          if (run()?.status !== 'levelup') {
            proceed();
            return;
          }
        }
        render(false);
      }, 1000);
    }

    render();
  }

  // ───────── 供盒（宗师阴阳合契 / 自选开光卷轴仪式 & 常规强化 + 已携6+6栏 + 查看行囊）─────────
  function buildEvoChoiceCard(c, selected, interactive, onSelect) {
    const isFusion = c.kind === 'fusion' || c.recipe === 'fusion';
    const fDef = isFusion ? FUSIONS[c.id] : null;
    const iconId = isFusion ? (c.primaryId || fDef?.primaryId || 'gong') : c.id;
    const recipeText = isFusion
      ? '阴阳合契 · 双神兵二合一（腾出 1 个兵刃槽！）'
      : (RECIPE_LABELS[c.recipe] || '神兵敕封');
    const tags = isFusion
      ? [...new Set([...weaponTags(iconId), ...weaponTags(c.secondaryId || fDef?.secondaryId || iconId)])]
      : weaponTags(c.id);
    const evoTitle = `${c.name || weaponName(iconId)} → ${c.evoName || weaponName(iconId, true)}`;
    const desc = c.evoDesc || EVOLVE_INTRO[iconId] || '';
    const inner = [
      h('div', { class: 'chest-choice__ico' }, icon('evo', iconId, 46, (c.evoName || c.name || '合')[0])),
      h('div', { class: 'chest-choice__main' },
        h('p', { class: 'chest-choice__head' },
          h('b', {}, evoTitle),
          schoolPills(tags)),
        h('p', { class: 'chest-choice__recipe' }, recipeText),
        h('p', { class: 'chest-choice__desc' }, desc)),
      h('div', { class: 'chest-choice__mark' },
        selected
          ? h('i', { class: 'stamp stamp--sm' }, isFusion ? '合' : '敕')
          : h('span', { class: 'chest-choice__radio' }, '择')),
    ];

    if (!interactive) {
      return h('div', {
        class: `chest-choice is-selected is-single${isFusion ? ' is-fusion-choice' : ''}`,
        dataset: { evoWeapon: c.id, recipe: c.recipe || '' },
      }, ...inner);
    }
    return h('button', {
      type: 'button',
      role: 'radio',
      'aria-checked': selected ? 'true' : 'false',
      class: `chest-choice${selected ? ' is-selected' : ''}${isFusion ? ' is-fusion-choice' : ''}`,
      dataset: { evoWeapon: c.id, recipe: c.recipe || '' },
      onClick: onSelect,
    }, ...inner);
  }

  function showChest() {
    const r = run();
    const choices = Array.isArray(r?.chestChoices) ? r.chestChoices.map((x) => ({ ...x })) : [];

    // 分支 1：2 项及以上合契/开光候选 → 自选敕封卷轴
    if (choices.length >= 2) {
      let selectedId = choices[0].id;
      const hasFusion = choices.some((c) => c.kind === 'fusion' || c.recipe === 'fusion');
      const listBox = h('div', { class: 'chest-choices', role: 'radiogroup', 'aria-label': '选择开光或合契神兵' });
      const renderChoices = () => {
        clear(listBox);
        for (const c of choices) {
          listBox.appendChild(buildEvoChoiceCard(c, selectedId === c.id, true, () => {
            selectedId = c.id;
            deps.audio?.play('paper');
            renderChoices();
          }));
        }
      };
      renderChoices();

      const ceremonyBanner = h('div', { class: 'chest-ceremony' },
        h('i', { class: 'stamp' }, hasFusion ? '合契' : '开光'),
        h('p', { class: 'chest-ceremony__note' },
          hasFusion ? '阴阳合契可二合一腾出兵刃槽 · 大招攒气 +50 · 震散敌弹' : '敕封礼成：大招攒气 +50 · 震散周身敌弹'));

      open('chest', scroll({
        title: hasFusion ? '阴阳合契' : '供盒敕封',
        sub: hasFusion ? '双神兵共鸣 · 可敕封宗师超武' : '多器齐备 · 择一兵刃开光',
        cls: 'scroll--dialog chest chest--ceremony',
        body: h('div', { class: 'chest-body' }, buildSelectionOwnedBar(r), ceremonyBanner, listBox),
        footer: [
          sealButton(hasFusion ? '敕封礼成' : '敕封开光', () => {
            const res = sim.openChest(run(), selectedId) || { evolved: null };
            deps.onCodexSync?.(run());
            if (res.fused) deps.audio?.play('fusion');
            else if (res.evolved) deps.audio?.play('evolve');
            proceed();
          }, { cls: 'btn--wide', dataset: { action: 'confirm-chest' } }),
        ],
      }));
      return;
    }

    // 分支 2：恰好 1 项合契或开光候选 → 打开供盒即完成敕封（兼容旧烟测）
    if (choices.length === 1) {
      const snap = choices[0];
      const res = sim.openChest(r, snap.id) || { evolved: snap.id, recipe: snap.recipe, upgrades: [] };
      deps.onCodexSync?.(run());
      const isFusion = Boolean(res.fused || snap.kind === 'fusion');
      if (isFusion) deps.audio?.play('fusion');
      else if (res.evolved) deps.audio?.play('evolve');

      const card = buildEvoChoiceCard({
        ...snap,
        id: isFusion ? (res.fused || snap.id) : (res.evolved || snap.id),
        recipe: res.recipe || snap.recipe,
      }, true, false, null);

      const ceremonyBanner = h('div', { class: 'chest-ceremony' },
        h('i', { class: 'stamp stamp--big' }, isFusion ? '合契' : '开光'),
        h('p', { class: 'chest-ceremony__note' },
          isFusion ? '双神兵二合一腾出 1 兵刃槽 · 大招攒气 +50 · 净场震波' : '神兵出匣 · 大招攒气 +50 · 震散周身敌弹'));

      open('chest', scroll({
        title: isFusion ? '阴阳合契' : '供盒敕封',
        sub: isFusion ? '宗师超武降世 · 腾出兵刃槽位' : '夜主供奉 · 神兵开光',
        cls: 'scroll--dialog chest chest--ceremony',
        body: h('div', { class: 'chest-body' }, buildSelectionOwnedBar(run()), ceremonyBanner, card),
        footer: [
          sealButton('收下神兵', () => proceed(), { cls: 'btn--wide', dataset: { action: 'confirm-chest' } }),
        ],
      }));
      return;
    }

    // 分支 3：无开光兵刃 → 点击收下时结算强化/铜钱
    const unmaxedCount = (r?.weapons || []).filter((w) => w.level < MAX_WEAPON_LEVEL).length
      + (r?.relics || []).filter((rel) => rel.level < 5).length;
    const previewItems = [
      h('li', { class: 'chest-item' },
        unmaxedCount > 0
          ? '盒中藏有器物灵韵，收下即随机提升已拥有器物等级'
          : '行囊器物皆已满阶，收下将折算为沉甸甸的铜钱'),
    ];
    open('chest', scroll({
      title: '供盒',
      sub: '夜主与试炼留下的供奉',
      cls: 'scroll--dialog chest',
      body: h('div', { class: 'chest-body' },
        buildSelectionOwnedBar(r),
        h('div', { class: 'chest-box', 'aria-hidden': 'true' }, h('i'), h('b')),
        h('ul', { class: 'chest-list' }, previewItems)),
      footer: [
        sealButton('收下', () => {
          const res = sim.openChest(run(), null) || { evolved: null, upgrades: [], coins: 0 };
          deps.onCodexSync?.(run());
          if (res.evolved) {
            deps.audio?.play('evolve');
          } else if ((res.upgrades || []).length) {
            const parts = res.upgrades.map((u) => {
              const name = u.kind === 'relic' ? relicName(u.id) : weaponName(u.id);
              return `${name}${u.level ? `升至${cnNum(u.level)}级` : '升一级'}`;
            });
            toast(`供盒所得：${parts.join('、')}`);
          } else if (res.coins) {
            toast(`器物已满，折得铜钱 +${res.coins}`);
          }
          proceed();
        }, { cls: 'btn--wide', dataset: { action: 'confirm-chest' } }),
      ],
    }));
  }

  // ───────── 街角奇遇（土地香案 / 镇邪试炼碑 / 鬼市货郎 + 已携6+6栏 + 查看行囊）─────────
  function showShrine() {
    const r = run();
    const s = r?.activeShrine;
    if (!r || !s) {
      proceed();
      return;
    }
    const shrineId = s.id;
    const shrineKind = s.kind;
    let lastHp = Math.max(0, Math.ceil(r.player?.hp ?? 0));
    let lastMaxHp = r.player?.maxHp ?? 100;
    let lastCoins = r.stats?.coins ?? 0;

    const ownedHolder = h('div', { class: 'shrine-owned-holder' }, buildSelectionOwnedBar(r));
    const intro = h('div', { class: 'shrine-intro' },
      icon('shrine', shrineKind, 42, SHRINE_GLYPH[shrineKind] || '奇', { tone: 'shrine' }),
      h('p', { class: 'shrine-intro__text' }, SHRINE_FLAVOR[shrineKind] || '街角微光摇曳，似有机缘。'));

    const optList = h('div', { class: 'shrine-options' });

    const renderOptions = (modal) => {
      clear(optList);
      (modal?.options || []).forEach((opt, idx) => {
        const uiDesc = opt.desc;
        optList.appendChild(h('button', {
          type: 'button',
          class: `shrine-opt${opt.disabled ? ' is-disabled' : ''}`,
          disabled: !!opt.disabled,
          dataset: { shrineOption: String(idx), optionId: opt.id || '' },
          onClick: () => {
            if (opt.disabled) return;
            const res = sim.resolveShrine?.(run(), idx);
            if (!res) {
              toast('条件未足，难以成礼');
              return;
            }
            deps.onCodexSync?.(run());
            deps.audio?.play(res.outcome === 'blood_rite' ? 'evolve' : 'woodblock');
            proceed();
          },
        },
        h('div', { class: 'shrine-opt__head' },
          h('b', { class: 'shrine-opt__label' }, opt.label),
          opt.costText ? h('span', { class: 'shrine-opt__cost' }, opt.costText) : null),
        h('p', { class: 'shrine-opt__desc' }, uiDesc)));
      });
    };

    renderOptions(s);

    const panel = scroll({
      title: s.title || '街角奇遇',
      sub: `气血 ${lastHp}/${lastMaxHp} · 局内铜钱 ${lastCoins}`,
      cls: `scroll--dialog shrine-scroll shrine-scroll--${shrineKind}`,
      body: h('div', { class: 'shrine-body' }, ownedHolder, intro, optList),
      footer: [
        sealButton('暂且离开', () => {
          sim.dismissShrine?.(run());
          deps.audio?.play('paper');
          proceed();
        }, { kind: 'ghost', cls: 'btn--wide', dataset: { action: 'dismiss-shrine' } }),
      ],
    });
    const subEl = panel.querySelector('.scroll__sub');

    open('shrine', panel, '', { dataset: { shrineKind } });
    if (current) {
      current.sync = (curRun) => {
        if (!curRun || curRun.status !== 'shrine' || !curRun.activeShrine) return;
        const hp = Math.max(0, Math.ceil(curRun.player?.hp ?? 0));
        const maxHp = curRun.player?.maxHp ?? 100;
        const coins = curRun.stats?.coins ?? 0;
        if (hp === lastHp && maxHp === lastMaxHp && coins === lastCoins) return;
        lastHp = hp;
        lastMaxHp = maxHp;
        lastCoins = coins;
        sim.interactShrine?.(curRun, shrineId);
        if (!curRun.activeShrine) {
          proceed();
          return;
        }
        if (subEl) subEl.textContent = `气血 ${hp}/${maxHp} · 局内铜钱 ${coins}`;
        clear(ownedHolder).appendChild(buildSelectionOwnedBar(curRun));
        renderOptions(curRun.activeShrine);
      };
    }
  }

  // ───────── 暂停与行囊检视详情（6兵刃 + 6法器 + 四门羁绊 + 守夜命签 + 当前属性）─────────
  function buildPauseLoadout(r) {
    const p = r.player || {};
    const mods = r.mods || {};
    const weapons = r.weapons || [];
    const relics = r.relics || [];

    const dmgByW = r.stats?.damageByWeapon || {};
    let totalWpnDmg = 0;
    for (const v of Object.values(dmgByW)) {
      if (Number.isFinite(v) && v > 0) totalWpnDmg += v;
    }
    const elapsedSec = Math.max(1, Number.isFinite(r.time) ? r.time : 1);

    const wGrid = h('div', { class: 'pause-slots' });
    for (let i = 0; i < MAX_WEAPONS; i++) {
      const w = weapons[i];
      if (!w) {
        wGrid.appendChild(h('div', { class: 'pause-slot is-empty' }, h('span', {}, '空兵刃位')));
        continue;
      }
      const pair = weaponPairRelic(w.id);
      const recipe = !w.evolved ? sim.getEvolutionRecipe?.(r, w) : null;
      const wTitle = w.fusionName || weaponName(w.id, !!w.evolved);
      const tags = [...new Set([...weaponTags(w.id), ...(w.bonusSynergyTags || [])])];
      let hint = '';
      if (w.fusionId && FUSIONS[w.fusionId]) hint = FUSIONS[w.fusionId].desc;
      else if (w.evolved) hint = EVOLVE_INTRO[w.id] || '已开光';
      else if (recipe && w.level >= MAX_WEAPON_LEVEL) hint = `已齐备（${RECIPE_SHORT[recipe.recipe] || '可开光'}）· 拾供盒开光`;
      else if (recipe) hint = `条件已备（${RECIPE_SHORT[recipe.recipe] || '共鸣'}）· 伍级开光`;
      else if (pair) hint = `配「${relicName(pair)}」或三件同门开光`;

      const wDmg = Math.round(dmgByW[w.id] || 0);
      const wShare = totalWpnDmg > 0 && wDmg > 0 ? Math.min(100, Math.max(1, Math.round((wDmg / totalWpnDmg) * 100))) : 0;
      const wDps = wDmg > 0 ? Math.round(wDmg / elapsedSec) : 0;
      const dpsRow = wDmg > 0
        ? h('div', { class: 'pause-slot__dps' },
          h('div', { class: 'pause-slot__bar', 'aria-hidden': 'true' },
            h('i', { class: 'pause-slot__bar-fill', style: { width: `${wShare}%` } })),
          h('span', { class: 'pause-slot__dps-txt' }, `伤 ${formatBig(wDmg)} · ${wShare}% · ${formatBig(wDps)}/秒`))
        : null;

      wGrid.appendChild(h('div', { class: `pause-slot${w.fusionId ? ' is-evo is-fusion' : w.evolved ? ' is-evo' : ''}` },
        h('div', { class: 'pause-slot__ico' }, icon(w.evolved ? 'evo' : 'weapon', w.id, 36, wTitle[0])),
        h('div', { class: 'pause-slot__info' },
          h('p', { class: 'pause-slot__head' },
            h('b', {}, wTitle),
            schoolPills(tags),
            w.fusionId
              ? h('i', { class: 'stamp stamp--xs' }, '合')
              : w.evolved
                ? h('i', { class: 'stamp stamp--xs' }, '开')
                : h('span', { class: 'pause-slot__lv' }, `${cnNum(w.level)}级`)),
          hint ? h('p', { class: 'pause-slot__sub' }, hint) : null,
          dpsRow)));
    }

    const rGrid = h('div', { class: 'pause-slots' });
    for (let i = 0; i < MAX_RELICS; i++) {
      const rel = relics[i];
      if (!rel) {
        rGrid.appendChild(h('div', { class: 'pause-slot is-empty' }, h('span', {}, '空法器位')));
        continue;
      }
      const rTitle = relicName(rel.id);
      const tags = relicTags(rel.id);
      const cap = rel.level >= 5 ? RELIC_CAPSTONES[rel.id] : null;
      rGrid.appendChild(h('div', { class: `pause-slot${cap ? ' is-evo' : ''}` },
        h('div', { class: 'pause-slot__ico' }, icon('relic', rel.id, 36, rTitle[0])),
        h('div', { class: 'pause-slot__info' },
          h('p', { class: 'pause-slot__head' },
            h('b', {}, rTitle),
            schoolPills(tags),
            cap ? h('i', { class: 'stamp stamp--xs' }, '觉') : h('span', { class: 'pause-slot__lv' }, `${cnNum(rel.level)}级`)),
          h('p', { class: 'pause-slot__sub' },
            `${relicTotalDesc(rel.id, rel.level)}${cap ? ` · 觉醒【${cap.name}】${cap.desc}` : ''}`))));
    }

    // 四门流派羁绊
    const synCounts = r.synergies?.counts || {};
    const synActive = r.synergies?.active || [];
    const synHarmonies = r.synergies?.harmonies || [];
    const synCountBar = h('div', { class: 'synergy-counts' },
      SCHOOL_TAG_IDS.map((tag) => {
        const cnt = synCounts[tag] || 0;
        return h('div', {
          class: `synergy-chip${cnt >= 2 ? ' is-on' : ''}`,
          dataset: { school: tag, count: String(cnt) },
        },
        h('b', {}, schoolName(tag)),
        h('span', {}, `${cnt}件`));
      }));
    const synList = synActive.length
      ? synActive.map((act) => h('div', {
        class: 'synergy-row',
        dataset: { school: act.tag, tier: String(act.tier) },
      },
      h('div', { class: 'synergy-row__head' },
        h('i', { class: 'stamp stamp--xs' }, `${cnNum(act.tier)}`),
        h('b', {}, act.name)),
      h('p', { class: 'synergy-row__desc' }, act.summary)))
      : [h('p', { class: 'pause-empty muted' }, '凑齐同门 2 / 4 / 6 件器物激活流派羁绊')];
    const harmRows = synHarmonies.length
      ? synHarmonies.map((hm) => h('div', {
        class: 'synergy-row harmony-row',
        dataset: { harmony: hm.id },
      },
      h('div', { class: 'synergy-row__head' },
        h('i', { class: 'stamp stamp--xs' }, '生'),
        h('b', {}, hm.name)),
      h('p', { class: 'synergy-row__desc' }, hm.desc)))
      : [h('p', { class: 'pause-empty muted' }, '兼修多门可启【四门相生】：雷火相济 · 纸魂相依 · 四门通玄')];
    const synergiesBox = h('div', { class: 'pause-synergies' }, synCountBar, ...synList, ...harmRows);

    // 守夜命签
    const blessingEntries = r.blessings || [];
    const blessingRows = blessingEntries.length
      ? blessingEntries.map((entry) => {
        const info = blessingInfo(entry.id);
        const isCursed = info.tier === 'cursed';
        return h('div', {
          class: `blessing-row${isCursed ? ' is-cursed' : ''}`,
          dataset: { blessingId: entry.id },
        },
        h('div', { class: 'blessing-row__head' },
          h('i', { class: `stamp stamp--xs${isCursed ? ' stamp--ink' : ''}` }, isCursed ? '凶' : '吉'),
          h('b', {}, info.name),
          entry.stacks > 1 ? h('span', { class: 'blessing-row__stacks' }, `×${entry.stacks}`) : null),
        h('p', { class: 'blessing-row__desc' }, info.desc));
      })
      : [h('p', { class: 'pause-empty muted' }, '尚未求得守夜命签 · 交更或参拜土地香案可得')];
    const blessingsBox = h('div', { class: 'pause-blessings' }, ...blessingRows);

    const overflowRow = (mods.overflowStacks || 0) > 0
      ? h('p', { class: 'pause-overflow' }, `溢签 ×${mods.overflowStacks} · 总伤额外 ×${(mods.overflowMult || 1).toFixed(2)}`)
      : null;

    const dmgPct = Math.round((mods.dmgPct || 0) * 100);
    const critPct = Math.round((mods.critChance ?? PLAYER_BASE.critChance) * 100);
    const cdrPct = Math.round((1 - (mods.cdMul ?? 1)) * 100);
    const areaPct = Math.round(((mods.areaMul ?? 1) - 1) * 100);
    const spdPct = Math.round(((p.speed || PLAYER_BASE.speed) / PLAYER_BASE.speed - 1) * 100);
    const curSpd = Math.round((p.speed || PLAYER_BASE.speed) * (r._auraSlow || 1));
    const pickPct = Math.round(((mods.pickupRange || PLAYER_BASE.pickupRange) / PLAYER_BASE.pickupRange - 1) * 100);
    const xpMul = (mods.xpMul ?? 1).toFixed(2);
    const statPairs = [
      ['气血', `${Math.max(0, Math.ceil(p.hp ?? 0))} / ${p.maxHp ?? 100}`],
      ['护甲', `${p.armor ?? 0}`],
      ['伤害加成', `+${dmgPct}%`],
      ['暴击率', `${critPct}%`],
      ['冷却缩减', `−${cdrPct}%`],
      ['范围加成', `+${areaPct}%`],
      ['移速', `${curSpd}${spdPct ? ` (${spdPct > 0 ? '+' : ''}${spdPct}%)` : ''}`],
      ['拾取范围', `+${pickPct}%`],
      ['经验倍率', `×${xpMul}`],
      ['局内铜钱', `${r.stats?.coins ?? 0}`],
    ];
    if ((mods.amount || 0) > 0) statPairs.push(['额外数量', `+${mods.amount}`]);
    if ((mods.summonDmgPct || 0) > 0) statPairs.push(['召唤增伤', `+${Math.round(mods.summonDmgPct * 100)}%`]);
    const curCombo = Math.floor(r.stats?.combo || 0);
    const curCt = comboTierFor(curCombo);
    if (curCombo > 0) statPairs.push(['当前连斩', curCt.tier > 0 ? `${curCombo} · ${curCt.name}` : String(curCombo)]);
    const dashCnt = r.stats?.dashes || 0;
    const grazeCnt = r.stats?.grazes || 0;
    const counterCnt = r.stats?.counters || 0;
    if (dashCnt > 0 || grazeCnt > 0 || counterCnt > 0) {
      statPairs.push(['踏罡 / 破煞 / 破招', `${dashCnt} / ${grazeCnt} / ${counterCnt}`]);
    }
    const hazardCnt = r.stats?.hazards || 0;
    if (hazardCnt > 0) {
      statPairs.push(['借阵机关', `${hazardCnt} 处`]);
    }

    // 阴阳合契谱（6 式双开光二合一腾槽实时进度）
    const fusionItems = FUSION_IDS.map((fid) => {
      const f = FUSIONS[fid];
      const fusedW = weapons.find((w) => w.fusionId === fid);
      const wA = weapons.find((w) => w.id === f.primaryId && !w.fusionId);
      const wB = weapons.find((w) => w.id === f.secondaryId && !w.fusionId);
      let rank = 0;
      let statusTxt = '未启';
      let stateCls = '';
      if (fusedW) {
        rank = 4;
        statusTxt = '已合契';
        stateCls = 'is-fused';
      } else if (wA?.evolved && wB?.evolved) {
        rank = 3;
        statusTxt = '拾供盒即合';
        stateCls = 'is-ready';
      } else if (wA && wB) {
        rank = 2;
        statusTxt = '双兵已齐';
        stateCls = 'is-near';
      } else if (wA || wB) {
        rank = 1;
        statusTxt = '已持其一';
        stateCls = 'is-partial';
      }
      return { f, wA, wB, rank, statusTxt, stateCls };
    }).sort((a, b) => b.rank - a.rank);
    const fusionsBox = h('div', { class: 'pause-fusions', 'aria-label': '阴阳合契谱' },
      fusionItems.map(({ f, wA, wB, statusTxt, stateCls }) => h('div', {
        class: `fusion-chip ${stateCls}`.trim(),
        dataset: { fusionId: f.id },
      },
      h('div', { class: 'fusion-chip__head' },
        h('b', {}, f.name),
        h('span', { class: 'fusion-chip__st' }, statusTxt)),
      h('p', { class: 'fusion-chip__pair' },
        h('span', { class: wA?.evolved ? 'is-evo' : wA ? 'is-owned' : '' }, weaponName(f.primaryId, !!wA?.evolved)),
        ' + ',
        h('span', { class: wB?.evolved ? 'is-evo' : wB ? 'is-owned' : '' }, weaponName(f.secondaryId, !!wB?.evolved))))));

    const statGrid = h('dl', { class: 'pause-stats' },
      statPairs.map(([k, v]) => h('div', { class: 'pause-stat' }, h('dt', {}, k), h('dd', {}, v))));

    const affixNote = r.nightLevel > 0 && r.night?.affixes?.length
      ? h('p', { class: 'pause-affix' }, `${nightLabel(r.nightLevel)}：${r.night.affixes.join(' · ')}`)
      : null;

    return h('div', { class: 'pause-loadout' },
      h('p', { class: 'pause-sec' }, `兵刃（${weapons.length}/${MAX_WEAPONS}）`),
      wGrid,
      h('p', { class: 'pause-sec' }, `法器（${relics.length}/${MAX_RELICS}）`),
      rGrid,
      h('p', { class: 'pause-sec' }, '阴阳合契谱（双开光二合一腾槽）'),
      fusionsBox,
      h('p', { class: 'pause-sec' }, '四门流派羁绊'),
      synergiesBox,
      h('p', { class: 'pause-sec' }, `守夜命签（${blessingEntries.length}）`),
      blessingsBox,
      overflowRow,
      h('p', { class: 'pause-sec' }, '当前属性与加成'),
      statGrid,
      h('p', { class: 'pause-keys' }, 'WASD 走位 · Shift 踏罡 · 空格 绝技 · 1-3 择签 · R 换签 · Tab 行囊 · Esc 暂停'),
      affixNote);
  }

  function showPause() {
    const r = run();
    if (!r || (current && current.type !== 'pause')) return;
    if (current?.type === 'pause') return;
    deps.onCodexSync?.(r);

    let tab = 'loadout';
    const tabBar = h('div', { class: 'seg pause-tabs', role: 'tablist' });
    const panel = h('div', { class: 'pause-panel' });

    const renderBody = () => {
      clear(tabBar);
      for (const [id, label] of [['loadout', '行囊加成'], ['settings', '设置']]) {
        tabBar.appendChild(h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === id ? 'true' : 'false',
          class: `seg__opt${tab === id ? ' is-on' : ''}`,
          onClick: () => { tab = id; renderBody(); },
        }, label));
      }
      clear(panel);
      if (tab === 'loadout') {
        panel.appendChild(buildPauseLoadout(r));
      } else {
        const s = deps.getSettings();
        panel.appendChild(settingsBody({ ...s }, (next) => deps.onSettings(next)));
      }
    };
    renderBody();

    const modeLabel = r.mode === 'endless' ? '残夜无尽' : watchName(r.watch);
    open('pause', scroll({
      title: '歇一口气',
      sub: `${modeLabel} · ${cnNum(r.player?.level ?? 1)}级 · 已打散 ${r.stats?.kills ?? 0} 只`,
      cls: 'scroll--dialog scroll--tall pause-scroll',
      body: h('div', { class: 'pause-body' }, tabBar, panel),
      footer: [
        sealButton('接着守', () => { closeCurrent(); game.resume(); syncHud(run()); }),
        sealButton('放弃本局', async () => {
          const ok = await confirmDialog(root, { title: '收锣回家？', text: '这一夜的铜钱照算，只是守不到天亮了。', ok: '收锣', cancel: '再守会' });
          if (ok) { closeCurrent(); deps.onFinish(); }
        }, { kind: 'ghost' }),
      ],
    }));
  }

  // ───────── 复活 ─────────
  function showRevive() {
    const r = run();
    const foot = [];
    const canAd = canShowReviveAd(deps.adsOn(), r);
    if (canAd) {
      foot.push(adButton('看广告 · 满血再起', async () => {
        const res = await deps.runAd('revive');
        if (res !== 'completed') return;
        if (sim.revive(run())) {
          deps.audio?.play('evolve');
          proceed();
        } else {
          toast('这回起不来了');
        }
      }));
    }
    foot.push(sealButton('不了，结算', () => { closeCurrent(); deps.onFinish(); }, { kind: canAd ? 'ghost' : 'seal' }));
    open('dead', scroll({
      title: '灯灭了',
      sub: `撑到 ${watchName(r.watch)}`,
      cls: 'scroll--dialog',
      body: h('p', { class: 'dialog-text' }, canAd ? '魂火将熄。还能再撑一回：满血、一锣清场、三息不伤。' : '魂火熄了。歇一歇，明晚再来。'),
      footer: foot,
    }), 'veil--dead');
  }

  // ───────── 鸡鸣通关 ─────────
  function showCleared() {
    open('cleared', scroll({
      title: '鸡鸣天亮！',
      sub: '五更已过，邪祟退散',
      cls: 'scroll--dialog scroll--dawn',
      body: h('p', { class: 'dialog-text' }, '夜游神散了。收锣回家算账，还是借着残夜接着守？无尽里的鬼一分钟比一分钟硬。'),
      footer: [
        sealButton('收锣结算', () => { closeCurrent(); deps.onFinish(); }),
        sealButton('继续守夜（无尽）', () => {
          sim.enterEndless(run());
          proceed();
        }, { kind: 'ghost' }),
      ],
    }), 'veil--dawn');
  }

  // ───────── 首局提示 ─────────
  function showFirstRunHint() {
    hintEl?.remove();
    hintEl = h('div', { class: 'run-hint', 'aria-live': 'polite' },
      h('p', {}, '按住拖动走位 · 点按「步」印或甩指踏罡瞬闪'),
      h('p', {}, '器物自会出手，吃魂火升级'),
      h('p', {}, '攒满气，点右下角敲更锣'));
    root.appendChild(hintEl);
    setTimeout(() => hintEl?.classList.add('is-out'), 5200);
    setTimeout(() => { hintEl?.remove(); hintEl = null; }, 6200);
  }

  let bossCardEl = null;
  let bossCardOutT = 0;
  let bossCardRmT = 0;

  // ───────── Boss 登场水墨名帖（1.2 秒非阻塞） ─────────
  function clearBossCard() {
    clearTimeout(bossCardOutT);
    clearTimeout(bossCardRmT);
    bossCardOutT = 0;
    bossCardRmT = 0;
    bossCardEl?.remove();
    bossCardEl = null;
  }

  function showBossCard(bossType) {
    clearBossCard();
    const name = BOSS_NAMES[bossType] || '夜主';
    const epithet = BOSS_EPITHETS[bossType] || '夜主现身';
    bossCardEl = h('div', {
      class: 'boss-card',
      role: 'status',
      'aria-live': 'assertive',
      dataset: { bossType: String(bossType || '') },
    },
    h('span', { class: 'boss-card__kicker' },
      h('i', { class: 'stamp stamp--xs' }, '祟'),
      h('span', {}, '夜主现身')),
    h('h2', { class: 'boss-card__name' }, name),
    h('div', { class: 'boss-card__rule', 'aria-hidden': 'true' }),
    h('p', { class: 'boss-card__epithet' }, epithet));
    root.appendChild(bossCardEl);
    bossCardOutT = setTimeout(() => bossCardEl?.classList.add('is-out'), 1200);
    bossCardRmT = setTimeout(() => { bossCardEl?.remove(); bossCardEl = null; }, 1520);
  }

  let coopWaitEl = null;

  function setCoopWaitBanner(waiting, text = '等待道友信号……') {
    if (!waiting) {
      coopWaitEl?.remove();
      coopWaitEl = null;
      return;
    }
    if (!coopWaitEl) {
      coopWaitEl = h('div', {
        class: 'coop-wait-banner',
        role: 'status',
        'aria-live': 'polite',
      });
      root.appendChild(coopWaitEl);
    }
    coopWaitEl.textContent = text || '等待道友信号……';
  }

  function syncCoopLevelUp() {
    if (current?.type === 'levelup' && typeof current.syncLevelUp === 'function') {
      current.syncLevelUp();
    } else if (run()?.status === 'levelup') {
      handleStatus(run(), true);
    }
  }

  function teardown() {
    setCoopWaitBanner(false);
    closeInspector();
    closeCurrent();
    unmountHud();
    clearBossCard();
    hintEl?.remove();
    hintEl = null;
  }

  return {
    mountHud,
    unmountHud,
    syncHud,
    handleStatus,
    showPause,
    showFirstRunHint,
    showBossCard,
    setCoopWaitBanner,
    syncCoopLevelUp,
    openInspector,
    closeInspector,
    teardown,
    closeCurrent,
    get overlay() { return current?.type || null; },
    get inspectorOpen() { return Boolean(inspectorEl && inspectorEl.isConnected); },
  };
}
