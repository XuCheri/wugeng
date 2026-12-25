// 局内覆盖层（Stringers · Rust Letterbox Dark 极简重构：Hades 式全宽左图右文择签横牌、单行紧凑随身栏、无空位暂停行囊）
import { h, clear, scroll, sealButton, adButton, veil, toast, cnNum, formatBig } from './dom.js';
import {
  describeChoice, weaponName, relicName, pairOf, weaponPairRelic, relicTotalDesc,
  weaponTags, relicTags, schoolName, SCHOOL_TAG_IDS, blessingInfo,
  EVOLVE_INTRO, RECIPE_LABELS, RECIPE_SHORT, SHRINE_PROMPT_TEXT,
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

/** 剥离 sim 层签面自带的重复括号配对文案（交由下方单行智能提示呈现） */
function cleanCardDesc(desc) {
  if (!desc) return '';
  return String(desc).replace(/（本命配对：[^）]+）/g, '').trim();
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
  const activeSet = new Set(activeHarmonies.map((x) => x.id));
  for (const hid of HARMONY_IDS) {
    if (activeSet.has(hid)) continue;
    const hm = HARMONY_TUNING[hid];
    let misses = 0;
    let coveredByPick = false;
    for (const [t, need] of Object.entries(hm.requires)) {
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
    if (coveredByPick && misses === 1) return hm;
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
  if (d.kind === 'blessing') {
    return d.maxStacks > 1 && d.stacks > 1 ? `叠至${cnNum(d.stacks)}重` : '';
  }
  if (c.kind === 'relic' && c.level === 5 && RELIC_CAPSTONES[c.id]) {
    const cap = RELIC_CAPSTONES[c.id];
    return `觉醒【${cap.name}】${cap.desc}`;
  }
  const fp = c.kind === 'weapon' ? findFusionProspect(r, c.id) : null;
  if (d.evolvable) {
    const targetName = weaponName(d.evolveTargetId || c.id, true);
    if (fp) return `拾供盒开光「${targetName}」· 可合契「${fp.fusion.name}」`;
    return `拾供盒敕封「${targetName}」`;
  }
  const counts = r.synergies?.counts || {};
  const harmonies = r.synergies?.harmonies || [];
  const isNewPick = Boolean(d.isNew);
  if (c.kind === 'weapon') {
    if (fp) return `与「${fp.partnerName}」双开光合契「${fp.fusion.name}」`;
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
    if (hasPair) return `已配「${relicName(pair)}」· 伍级开光`;
    if (synNext) return `即成【${synNext.name}】${synNext.tier}件`;
    if (hp) return `即启相生【${hp.name}】`;
    if (bestCnt >= 2) return `${schoolName(bestTag)}共鸣 ${bestCnt}/3`;
    if (pair) return `配「${relicName(pair)}」开光`;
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
    if (hasPairW) return `配「${weaponName(pair)}」增伤+18%`;
    if (synNext) return `即成【${synNext.name}】${synNext.tier}件`;
    if (hp) return `即启相生【${hp.name}】`;
    if (c.level >= 5) return '满阶助兵刃开光';
    if (bestCnt >= 1) return `${schoolName(bestTag)}共鸣 ${bestCnt}/3`;
  }
  return '';
}

export function createRunUI(root, deps) {
  const { game, sim } = deps;
  let hud = null;
  let hudMounted = false;
  let shrineBtn = null;
  let shrineSealEl = null;
  let shrineLabelEl = null;
  let shrineMounted = false;
  let lastShrineId = null;
  let current = null;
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
        if (e.detail === 0) setInspectorPeek(!inspectorPeeking);
      },
    }, '按住透视');

    const topCloseBtn = h('button', {
      type: 'button',
      class: 'btn btn--seal btn--small',
      dataset: { action: 'close-inspector' },
      onClick: (e) => {
        e.stopPropagation();
        deps.audio?.play('paper');
        closeInspector();
      },
    }, '返回');

    const headTools = h('div', { class: 'inspector-tools' }, peekBtn, topCloseBtn);
    const panel = scroll({
      title: '随身行囊',
      sub: `${watchName(r.watch)} · 兵刃 ${(r.weapons || []).length}/${MAX_WEAPONS} · 法器 ${(r.relics || []).length}/${MAX_RELICS}`,
      cls: 'scroll--dialog scroll--tall inspector-panel',
      body: h('div', { class: 'inspector-body' }, headTools, buildPauseLoadout(r)),
      footer: [
        sealButton('返回', () => {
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
        if (e.target === wrap) closeInspector();
      },
    }, panel);

    inspectorEl = wrap;
    setInspectorPeek(false);
    root.appendChild(wrap);
    window.addEventListener('keydown', onInspectorKeydown, true);
  }

  /** 单行紧凑 6 兵刃 + 6 法器微缩条（零“刃/器”重复空格噪音） */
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
          title: `${nm} ${w.fusionId ? '合契' : w.evolved ? '开光' : w.level + '级'}`,
        },
        icon(w.evolved ? 'evo' : 'weapon', w.id, 19, nm[0] || '刃'),
        h('span', { class: 'owned-slot__lv' }, w.fusionId ? '合' : w.evolved ? '开' : String(w.level || 1))));
      } else {
        wRow.appendChild(h('div', {
          class: 'owned-slot is-empty',
          dataset: { slotKind: 'weapon', slotIndex: String(i) },
        }));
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
          title: `${nm} ${rel.level}级`,
        },
        icon('relic', rel.id, 19, nm[0] || '器'),
        h('span', { class: 'owned-slot__lv' }, isCap ? '觉' : String(rel.level || 1))));
      } else {
        rRow.appendChild(h('div', {
          class: 'owned-slot is-empty',
          dataset: { slotKind: 'relic', slotIndex: String(i) },
        }));
      }
    }

    return h('div', { class: 'selection-owned-bar' },
      h('div', { class: 'selection-owned-bar__head' },
        h('div', { class: 'selection-owned-bar__meta' },
          h('span', { class: 'selection-owned-bar__label' }, `刃 ${weapons.length}/${MAX_WEAPONS} · 器 ${relics.length}/${MAX_RELICS}`),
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
        }, '行囊')),
      h('div', { class: 'selection-owned-strip' },
        wRow,
        h('i', { class: 'selection-owned-sep', 'aria-hidden': 'true' }),
        rRow));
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

  // ───────── 三选一（Hades 式全宽左图右文玄漆横牌）─────────
  function showLevelUp() {
    stopCoopLevelTimer();
    const initRun = run();
    const initMode = initRun?.choiceMode === 'blessing' ? 'blessing' : 'normal';
    const titleEl = h('h2', { class: 'levelup-title' }, initMode === 'blessing' ? '守夜命签' : '择签');
    const sub = h('p', { class: 'levelup-sub' });
    const headRow = h('div', { class: 'levelup-head' }, titleEl, sub);
    const ownedHolder = h('div', { class: 'levelup-owned-holder' });
    const cards = h('div', { class: 'qian-row' });
    const actions = h('div', { class: 'levelup-actions' });
    const wrapEl = h('div', { class: 'levelup', dataset: { choiceMode: initMode } },
      headRow, ownedHolder, cards, actions);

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
        if (afterRun?.status === 'levelup') render();
        else proceed();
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
        sub.textContent = myPickedIdx !== undefined
          ? `已择 · ${pickedCnt}/${totalCnt} (${remainSec}秒)`
          : `${cnNum(rr.player?.level ?? 1)}级 · ${remainSec}秒 (${pickedCnt}/${totalCnt})`;
      } else if (mode === 'blessing') {
        titleEl.textContent = '守夜命签';
        sub.textContent = `${watchName(rr.watch)} · 不占栏位`;
      } else {
        titleEl.textContent = '择签';
        sub.textContent = `${cnNum(rr.player?.level ?? 1)}级`;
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
        const fusionProspect = !isBlessing && c.kind === 'weapon' ? findFusionProspect(rr, c.id) : null;

        const cardCls = [
          'qian',
          d.isNew && !isBlessing ? 'is-new' : '',
          d.evolvable || c.capstone ? 'is-evo' : '',
          fusionProspect && !d.evolvable ? 'is-fusion-hint' : '',
          isLocked || isChosenByMe ? 'is-locked' : '',
          isBlessing ? 'qian--blessing' : '',
          isBlessing ? (isCursed ? 'qian--cursed' : 'qian--auspicious') : '',
          isReroll ? 'is-redealt' : '',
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
                  if (!isLocked) toast(`已留「${d.name}」`);
                  render();
                }
              },
            }, isLocked ? '已留' : '留'),
            h('button', {
              type: 'button',
              class: `qian-act qian-act--banish${canBanish ? ' is-ready' : ''}`,
              disabled: !canBanish,
              dataset: { action: 'banish', choiceIndex: String(i) },
              'aria-label': `弃签：${d.name}`,
              onClick: (e) => {
                e.stopPropagation();
                if (!sim.banishChoice?.(run(), i)) {
                  toast('弃签已用尽');
                  return;
                }
                deps.audio?.play('banish');
                toast(`已封除「${d.name}」`);
                render();
              },
            }, `封${banishCnt > 0 ? `·${banishCnt}` : ''}`));
        }

        const lvBadge = isBlessing
          ? h('span', { class: `qian__lv${isCursed ? ' is-cursed' : ''}` }, isCursed ? '凶签' : '吉签')
          : d.level
            ? h('span', { class: 'qian__lv' }, d.isNew ? '初得' : `${cnNum(d.level)}级`)
            : d.levelText
              ? h('span', { class: 'qian__lv' }, d.levelText)
              : null;

        let statusTag = null;
        if (isChosenByMe) statusTag = h('em', { class: 'qian__tag' }, '已定');
        else if (isLocked) statusTag = h('em', { class: 'qian__tag' }, '已留');
        else if (c.capstone) statusTag = h('em', { class: 'qian__tag qian__tag--gold' }, '五阶觉醒');
        else if (d.evolvable) statusTag = h('em', { class: 'qian__tag qian__tag--gold' }, '可开光');
        else if (fusionProspect) statusTag = h('em', { class: 'qian__tag qian__tag--gold' }, '可合契');
        else if (d.isNew && !isBlessing) statusTag = h('em', { class: 'qian__tag' }, '新');

        const cardIcon = isBlessing
          ? icon('blessing', d.id, 42, isCursed ? '凶' : '吉', { tone: isCursed ? 'cursed' : 'auspicious' })
          : icon(d.kind, d.id, 38, glyph);

        const card = h('div', {
          role: 'button',
          tabindex: '0',
          class: cardCls,
          style: { '--qian-i': String(i) },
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
        h('span', { class: 'qian__icon' },
          h('span', { class: 'qian__key', 'aria-hidden': 'true' }, String(i + 1)),
          cardIcon),
        h('div', { class: 'qian__body' },
          h('div', { class: 'qian__top' },
            h('span', { class: 'qian__name' }, d.name),
            lvBadge,
            schoolPills(d.tags),
            statusTag),
          h('p', { class: 'qian__desc' }, cleanCardDesc(d.desc)),
          hint ? h('p', { class: `qian__hint${d.evolvable || c.capstone || fusionProspect ? ' is-ready' : ''}` }, hint) : null),
        actsEl);

        cards.appendChild(card);
      });

      clear(actions);
      if (isCoopIndep) return;
      const left = (rr.rerolls?.free || 0) + (rr.rerolls?.ad || 0);
      actions.appendChild(sealButton(mode === 'blessing' ? '改命换签' : '换签', () => {
        if (!sim.rerollChoices(run())) { toast('换签已用尽'); return; }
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
            if (sim.grantAdRerolls(run())) toast('换签 +3');
            else toast('本局次数已满');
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
        if (!sim.rerollChoices(rr)) { toast('换签已用尽'); return; }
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

  // ───────── 供盒（去重复礼成横幅，聚焦神兵本身）─────────
  function buildEvoChoiceCard(c, selected, interactive, onSelect) {
    const isFusion = c.kind === 'fusion' || c.recipe === 'fusion';
    const fDef = isFusion ? FUSIONS[c.id] : null;
    const iconId = isFusion ? (c.primaryId || fDef?.primaryId || 'gong') : c.id;
    const recipeText = isFusion
      ? '阴阳合契 · 腾出 1 兵刃槽'
      : (RECIPE_LABELS[c.recipe] || '神兵开光');
    const tags = isFusion
      ? [...new Set([...weaponTags(iconId), ...weaponTags(c.secondaryId || fDef?.secondaryId || iconId)])]
      : weaponTags(c.id);
    const evoTitle = `${c.name || weaponName(iconId)} → ${c.evoName || weaponName(iconId, true)}`;
    const desc = c.evoDesc || EVOLVE_INTRO[iconId] || '';
    const inner = [
      h('div', { class: 'chest-choice__ico' }, icon('evo', iconId, 42, (c.evoName || c.name || '合')[0])),
      h('div', { class: 'chest-choice__main' },
        h('p', { class: 'chest-choice__head' },
          h('b', {}, evoTitle),
          schoolPills(tags)),
        h('p', { class: 'chest-choice__recipe' }, recipeText),
        h('p', { class: 'chest-choice__desc' }, desc)),
      h('div', { class: 'chest-choice__mark' },
        selected
          ? h('i', { class: 'stamp stamp--sm' }, isFusion ? '合' : '开')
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

      open('chest', scroll({
        title: hasFusion ? '阴阳合契' : '供盒敕封',
        sub: '择一兵刃敕封',
        cls: 'scroll--dialog chest chest--ceremony',
        body: h('div', { class: 'chest-body' }, buildSelectionOwnedBar(r), listBox),
        footer: [
          sealButton(hasFusion ? '敕封合契' : '敕封开光', () => {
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

      open('chest', scroll({
        title: isFusion ? '阴阳合契' : '供盒敕封',
        cls: 'scroll--dialog chest chest--ceremony',
        body: h('div', { class: 'chest-body' }, buildSelectionOwnedBar(run()), card),
        footer: [
          sealButton('收下神兵', () => proceed(), { cls: 'btn--wide', dataset: { action: 'confirm-chest' } }),
        ],
      }));
      return;
    }

    const unmaxedCount = (r?.weapons || []).filter((w) => w.level < MAX_WEAPON_LEVEL).length
      + (r?.relics || []).filter((rel) => rel.level < 5).length;
    open('chest', scroll({
      title: '供盒',
      cls: 'scroll--dialog chest',
      body: h('div', { class: 'chest-body' },
        buildSelectionOwnedBar(r),
        h('div', { class: 'chest-box', 'aria-hidden': 'true' }, h('i'), h('b')),
        h('ul', { class: 'chest-list' },
          h('li', { class: 'chest-item' }, unmaxedCount > 0 ? '随机提升一件随身器物' : '器物已满，折算铜钱'))),
      footer: [
        sealButton('收下', () => {
          const res = sim.openChest(run(), null) || { evolved: null, upgrades: [], coins: 0 };
          deps.onCodexSync?.(run());
          if (res.evolved) {
            deps.audio?.play('evolve');
          } else if ((res.upgrades || []).length) {
            const parts = res.upgrades.map((u) => {
              const name = u.kind === 'relic' ? relicName(u.id) : weaponName(u.id);
              return `${name}${u.level ? ` ${cnNum(u.level)}级` : ' +1'}`;
            });
            toast(parts.join('、'));
          } else if (res.coins) {
            toast(`铜钱 +${res.coins}`);
          }
          proceed();
        }, { cls: 'btn--wide', dataset: { action: 'confirm-chest' } }),
      ],
    }));
  }

  // ───────── 街角奇遇（去风味赘述框，直呈三项抉择）─────────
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
    const optList = h('div', { class: 'shrine-options' });

    const renderOptions = (modal) => {
      clear(optList);
      (modal?.options || []).forEach((opt, idx) => {
        optList.appendChild(h('button', {
          type: 'button',
          class: `shrine-opt${opt.disabled ? ' is-disabled' : ''}`,
          disabled: !!opt.disabled,
          dataset: { shrineOption: String(idx), optionId: opt.id || '' },
          onClick: () => {
            if (opt.disabled) return;
            const res = sim.resolveShrine?.(run(), idx);
            if (!res) {
              toast('条件未足');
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
        h('p', { class: 'shrine-opt__desc' }, opt.desc)));
      });
    };

    renderOptions(s);

    const panel = scroll({
      title: s.title || '街角奇遇',
      sub: `气血 ${lastHp}/${lastMaxHp} · 铜钱 ${lastCoins}`,
      cls: `scroll--dialog shrine-scroll shrine-scroll--${shrineKind}`,
      body: h('div', { class: 'shrine-body' }, ownedHolder, optList),
      footer: [
        sealButton('离开', () => {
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
        if (subEl) subEl.textContent = `气血 ${hp}/${maxHp} · 铜钱 ${coins}`;
        clear(ownedHolder).appendChild(buildSelectionOwnedBar(curRun));
        renderOptions(curRun.activeShrine);
      };
    }
  }

  // ───────── 暂停与行囊检视（隐藏空槽位与未启合契，极简高密度呈现）─────────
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
    for (const w of weapons) {
      const pair = weaponPairRelic(w.id);
      const recipe = !w.evolved ? sim.getEvolutionRecipe?.(r, w) : null;
      const wTitle = w.fusionName || weaponName(w.id, !!w.evolved);
      const tags = [...new Set([...weaponTags(w.id), ...(w.bonusSynergyTags || [])])];
      let hint = '';
      if (w.fusionId) hint = '宗师合契';
      else if (w.evolved) hint = '已开光';
      else if (recipe && w.level >= MAX_WEAPON_LEVEL) hint = `${RECIPE_SHORT[recipe.recipe] || '已齐'} · 拾供盒开光`;
      else if (recipe) hint = `${RECIPE_SHORT[recipe.recipe] || '共鸣'} · 伍级开光`;
      else if (pair) hint = `配「${relicName(pair)}」开光`;

      const wDmg = Math.round(dmgByW[w.id] || 0);
      const wShare = totalWpnDmg > 0 && wDmg > 0 ? Math.min(100, Math.max(1, Math.round((wDmg / totalWpnDmg) * 100))) : 0;
      const wDps = wDmg > 0 ? Math.round(wDmg / elapsedSec) : 0;
      const dpsRow = wDmg > 0
        ? h('div', { class: 'pause-slot__dps' },
          h('div', { class: 'pause-slot__bar', 'aria-hidden': 'true' },
            h('i', { class: 'pause-slot__bar-fill', style: { width: `${wShare}%` } })),
          h('span', { class: 'pause-slot__dps-txt' }, `${formatBig(wDmg)} · ${wShare}% · ${formatBig(wDps)}/秒`))
        : null;

      wGrid.appendChild(h('div', { class: `pause-slot${w.fusionId ? ' is-evo is-fusion' : w.evolved ? ' is-evo' : ''}` },
        h('div', { class: 'pause-slot__ico' }, icon(w.evolved ? 'evo' : 'weapon', w.id, 30, wTitle[0])),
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
    for (const rel of relics) {
      const rTitle = relicName(rel.id);
      const tags = relicTags(rel.id);
      const cap = rel.level >= 5 ? RELIC_CAPSTONES[rel.id] : null;
      rGrid.appendChild(h('div', { class: `pause-slot${cap ? ' is-evo' : ''}` },
        h('div', { class: 'pause-slot__ico' }, icon('relic', rel.id, 30, rTitle[0])),
        h('div', { class: 'pause-slot__info' },
          h('p', { class: 'pause-slot__head' },
            h('b', {}, rTitle),
            schoolPills(tags),
            cap ? h('i', { class: 'stamp stamp--xs' }, '觉') : h('span', { class: 'pause-slot__lv' }, `${cnNum(rel.level)}级`)),
          h('p', { class: 'pause-slot__sub' },
            `${relicTotalDesc(rel.id, rel.level)}${cap ? ` · 【${cap.name}】` : ''}`))));
    }

    // 阴阳合契：仅展示已有至少 1 件组件的配方，避免满屏灰卡
    const activeFusions = FUSION_IDS.map((fid) => {
      const f = FUSIONS[fid];
      const fusedW = weapons.find((w) => w.fusionId === fid);
      const wA = weapons.find((w) => w.id === f.primaryId && !w.fusionId);
      const wB = weapons.find((w) => w.id === f.secondaryId && !w.fusionId);
      let rank = 0;
      let statusTxt = '';
      let stateCls = '';
      if (fusedW) { rank = 4; statusTxt = '已合契'; stateCls = 'is-fused'; }
      else if (wA?.evolved && wB?.evolved) { rank = 3; statusTxt = '可合契'; stateCls = 'is-ready'; }
      else if (wA && wB) { rank = 2; statusTxt = '双器已齐'; stateCls = 'is-near'; }
      else if (wA || wB) { rank = 1; statusTxt = '已持其一'; stateCls = 'is-partial'; }
      return { f, wA, wB, rank, statusTxt, stateCls };
    }).filter((x) => x.rank >= 1).sort((a, b) => b.rank - a.rank);

    const fusionsSec = activeFusions.length
      ? [
        h('p', { class: 'pause-sec' }, '阴阳合契'),
        h('div', { class: 'pause-fusions', 'aria-label': '阴阳合契谱' },
          activeFusions.map(({ f, wA, wB, statusTxt, stateCls }) => h('div', {
            class: `fusion-chip ${stateCls}`.trim(),
            dataset: { fusionId: f.id },
          },
          h('div', { class: 'fusion-chip__head' },
            h('b', {}, f.name),
            h('span', { class: 'fusion-chip__st' }, statusTxt)),
          h('p', { class: 'fusion-chip__pair' },
            h('span', { class: wA?.evolved ? 'is-evo' : wA ? 'is-owned' : '' }, weaponName(f.primaryId, !!wA?.evolved)),
            ' + ',
            h('span', { class: wB?.evolved ? 'is-evo' : wB ? 'is-owned' : '' }, weaponName(f.secondaryId, !!wB?.evolved)))))),
      ]
      : [];

    // 四门流派与相生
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
        h('span', {}, String(cnt)));
      }));
    const synList = synActive.map((act) => h('div', {
      class: 'synergy-row',
      dataset: { school: act.tag, tier: String(act.tier) },
    },
    h('div', { class: 'synergy-row__head' },
      h('i', { class: 'stamp stamp--xs' }, cnNum(act.tier)),
      h('b', {}, act.name)),
    h('p', { class: 'synergy-row__desc' }, act.summary)));
    const harmRows = synHarmonies.map((hm) => h('div', {
      class: 'synergy-row harmony-row',
      dataset: { harmony: hm.id },
    },
    h('div', { class: 'synergy-row__head' },
      h('i', { class: 'stamp stamp--xs' }, '生'),
      h('b', {}, hm.name)),
    h('p', { class: 'synergy-row__desc' }, hm.desc)));
    const synergiesBox = h('div', { class: 'pause-synergies' }, synCountBar, ...synList, ...harmRows);

    // 守夜命签（有才显示，无则隐藏整段）
    const blessingEntries = r.blessings || [];
    const blessingsSec = blessingEntries.length
      ? [
        h('p', { class: 'pause-sec' }, `命签 ${blessingEntries.length}`),
        h('div', { class: 'pause-blessings' },
          ...blessingEntries.map((entry) => {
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
          })),
      ]
      : [];

    const overflowRow = (mods.overflowStacks || 0) > 0
      ? h('p', { class: 'pause-overflow' }, `溢签 ×${mods.overflowStacks} · 总伤 ×${(mods.overflowMult || 1).toFixed(2)}`)
      : null;

    const dmgPct = Math.round((mods.dmgPct || 0) * 100);
    const critPct = Math.round((mods.critChance ?? PLAYER_BASE.critChance) * 100);
    const cdrPct = Math.round((1 - (mods.cdMul ?? 1)) * 100);
    const areaPct = Math.round(((mods.areaMul ?? 1) - 1) * 100);
    const curSpd = Math.round((p.speed || PLAYER_BASE.speed) * (r._auraSlow || 1));
    const pickPct = Math.round(((mods.pickupRange || PLAYER_BASE.pickupRange) / PLAYER_BASE.pickupRange - 1) * 100);
    const xpMul = (mods.xpMul ?? 1).toFixed(2);
    const statPairs = [
      ['气血', `${Math.max(0, Math.ceil(p.hp ?? 0))}/${p.maxHp ?? 100}`],
      ['护甲', `${p.armor ?? 0}`],
      ['伤害加成', `+${dmgPct}%`],
      ['暴击率', `${critPct}%`],
      ['冷却缩减', `−${cdrPct}%`],
      ['范围加成', `+${areaPct}%`],
      ['移速', `${curSpd}`],
      ['拾取范围', `+${pickPct}%`],
      ['经验倍率', `×${xpMul}`],
      ['铜钱', `${r.stats?.coins ?? 0}`],
    ];
    if ((mods.amount || 0) > 0) statPairs.push(['额外数量', `+${mods.amount}`]);
    const curCombo = Math.floor(r.stats?.combo || 0);
    const curCt = comboTierFor(curCombo);
    if (curCombo > 0) statPairs.push(['连斩', curCt.tier > 0 ? `${curCombo}·${curCt.name}` : String(curCombo)]);

    const statGrid = h('dl', { class: 'pause-stats' },
      statPairs.map(([k, v]) => h('div', { class: 'pause-stat' }, h('dt', {}, k), h('dd', {}, v))));

    const affixNote = r.nightLevel > 0 && r.night?.affixes?.length
      ? h('p', { class: 'pause-affix' }, `${nightLabel(r.nightLevel)} · ${r.night.affixes.join(' · ')}`)
      : null;

    return h('div', { class: 'pause-loadout' },
      h('p', { class: 'pause-sec' }, `兵刃 ${weapons.length}/${MAX_WEAPONS}`),
      wGrid,
      h('p', { class: 'pause-sec' }, `法器 ${relics.length}/${MAX_RELICS}`),
      relics.length ? rGrid : h('p', { class: 'pause-empty muted' }, '暂无'),
      ...fusionsSec,
      h('p', { class: 'pause-sec' }, '流派羁绊'),
      synergiesBox,
      ...blessingsSec,
      overflowRow,
      h('p', { class: 'pause-sec' }, '属性'),
      statGrid,
      h('p', { class: 'pause-keys' }, 'WASD 移动 · Shift 踏罡 · 空格 绝技 · 1-3 择签 · R 换签 · Tab 行囊'),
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
      for (const [id, label] of [['loadout', '行囊'], ['settings', '设置']]) {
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

    const modeLabel = r.mode === 'endless' ? '无尽' : watchName(r.watch);
    open('pause', scroll({
      title: '暂停',
      sub: `${modeLabel} · ${cnNum(r.player?.level ?? 1)}级 · 斩 ${r.stats?.kills ?? 0}`,
      cls: 'scroll--dialog scroll--tall pause-scroll',
      body: h('div', { class: 'pause-body' }, tabBar, panel),
      footer: [
        sealButton('接着守', () => { closeCurrent(); game.resume(); syncHud(run()); }),
        sealButton('放弃本局', async () => {
          const ok = await confirmDialog(root, { title: '结束本局？', text: '本局已得铜钱照常结算。', ok: '结算退出', cancel: '继续' });
          if (ok) { closeCurrent(); deps.onFinish(); }
        }, { kind: 'ghost' }),
      ],
    }));
  }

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
          toast('无法再次复生');
        }
      }));
    }
    foot.push(sealButton('不了，结算', () => { closeCurrent(); deps.onFinish(); }, { kind: canAd ? 'ghost' : 'seal' }));
    open('dead', scroll({
      title: '灯灭了',
      sub: watchName(r.watch),
      cls: 'scroll--dialog',
      body: h('p', { class: 'dialog-text' }, canAd ? '满血复生并鸣锣清场。' : '今夜到此为止。'),
      footer: foot,
    }), 'veil--dead');
  }

  function showCleared() {
    open('cleared', scroll({
      title: '鸡鸣天亮',
      sub: '五更已过',
      cls: 'scroll--dialog scroll--dawn',
      body: h('p', { class: 'dialog-text' }, '夜主已退，可立即结算或转入无尽残夜。'),
      footer: [
        sealButton('收锣结算', () => { closeCurrent(); deps.onFinish(); }),
        sealButton('继续守夜（无尽）', () => {
          sim.enterEndless(run());
          proceed();
        }, { kind: 'ghost' }),
      ],
    }), 'veil--dawn');
  }

  function showFirstRunHint() {
    hintEl?.remove();
    hintEl = h('div', { class: 'run-hint', 'aria-live': 'polite' },
      h('p', {}, '拖动走位 · 步印瞬闪 · 气满鸣锣'));
    root.appendChild(hintEl);
    setTimeout(() => hintEl?.classList.add('is-out'), 3400);
    setTimeout(() => { hintEl?.remove(); hintEl = null; }, 4000);
  }

  let bossCardEl = null;
  let bossCardOutT = 0;
  let bossCardRmT = 0;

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
      h('span', {}, '夜主')),
    h('h2', { class: 'boss-card__name' }, name),
    h('div', { class: 'boss-card__rule', 'aria-hidden': 'true' }),
    h('p', { class: 'boss-card__epithet' }, epithet));
    root.appendChild(bossCardEl);
    bossCardOutT = setTimeout(() => bossCardEl?.classList.add('is-out'), 1200);
    bossCardRmT = setTimeout(() => { bossCardEl?.remove(); bossCardEl = null; }, 1500);
  }

  let coopWaitEl = null;

  function setCoopWaitBanner(waiting, text = '等待队友信号…') {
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
    coopWaitEl.textContent = text || '等待队友信号…';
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
