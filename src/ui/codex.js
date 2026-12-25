// 百物谱图鉴（极简去冗余重构：未录条目仅给单行配方，去除每行重复刷屏的教学套话）
import * as B from '../sim/balance.js';
import { FUSIONS, FUSION_IDS } from '../sim/fusions.js';
import { HERO_IDS, WEAPON_IDS, RELIC_IDS, ENEMY_IDS } from '../meta/save.js';
import { ensureCodex, getCodexCounts } from '../meta/codex.js';
import { heroUnlockProgress } from '../meta/unlocks.js';
import { h, clear, scroll, sealButton, veil, formatCoins } from './dom.js';
import { applyStagger } from './motion.js';
import {
  heroInfo, weaponName, relicName, pairOf, weaponPairRelic,
  weaponTags, relicTags, schoolName, SCHOOL_TAG_IDS,
  WEAPON_INTRO, EVOLVE_INTRO, ENEMY_COPY, relicTotalDesc,
} from './copy.js';
import { icon } from './icons.js';

const HERO_GLYPH = { zhou: '周', mian: '绵', daotong: '童', yinyang: '星', tiejiang: '石', nuoxi: '傩', weier: '芦', qiansuanzi: '算' };
const TABS = [
  { id: 'weapons', label: '兵刃' },
  { id: 'evolutions', label: '开光' },
  { id: 'relics', label: '法器' },
  { id: 'enemies', label: '百鬼' },
  { id: 'heroes', label: '人物' },
];

function badge(text, isOn = false, isStamp = false) {
  if (isStamp) return h('i', { class: 'stamp stamp--sm codex-stamp' }, text);
  return h('span', { class: `codex-tag${isOn ? ' is-on' : ''}` }, text);
}

function schoolPills(tags) {
  if (!tags || !tags.length) return null;
  return h('span', { class: 'codex-schools' },
    tags.map((t) => h('span', { class: `school-pill school-pill--${t}` }, schoolName(t))));
}

export function openCodex(root, save) {
  const codex = ensureCodex(save);
  const counts = getCodexCounts(save);
  let activeTab = 'weapons';
  let schoolFilter = 'all';

  const tabBar = h('div', { class: 'codex-tabs', role: 'tablist', 'aria-label': '图鉴分类' });
  const filterBar = h('div', { class: 'codex-filter-bar', role: 'radiogroup', 'aria-label': '流派筛选' });
  const listBox = h('div', { class: 'codex-list' });

  function matchesSchool(tags) {
    if (schoolFilter === 'all') return true;
    return Array.isArray(tags) && tags.includes(schoolFilter);
  }

  function renderFilterBar() {
    const show = activeTab === 'weapons' || activeTab === 'evolutions' || activeTab === 'relics';
    filterBar.hidden = !show;
    if (!show) return;
    clear(filterBar);
    for (const [id, label] of [['all', '全部'], ...SCHOOL_TAG_IDS.map((t) => [t, schoolName(t)])]) {
      filterBar.appendChild(h('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': schoolFilter === id ? 'true' : 'false',
        dataset: { codexSchool: id },
        class: `codex-filter-btn${id !== 'all' ? ` school-pill--${id}` : ''}${schoolFilter === id ? ' is-on' : ''}`,
        onClick: () => {
          if (schoolFilter === id) return;
          schoolFilter = id;
          renderFilterBar();
          renderList();
          listBox.scrollTop = 0;
        },
      }, label));
    }
  }

  function renderTabs() {
    clear(tabBar);
    for (const t of TABS) {
      const c = counts[t.id];
      tabBar.appendChild(h('button', {
        type: 'button',
        role: 'tab',
        dataset: { codexTab: t.id },
        'aria-selected': activeTab === t.id ? 'true' : 'false',
        class: `codex-tab${activeTab === t.id ? ' is-on' : ''}`,
        onClick: () => {
          activeTab = t.id;
          renderTabs();
          renderFilterBar();
          renderList();
          listBox.scrollTop = 0;
        },
      },
      h('b', {}, t.label),
      h('small', {}, `${c.have}/${c.total}`)));
    }
  }

  function renderWeapons() {
    for (const id of WEAPON_IDS) {
      const tags = weaponTags(id);
      if (!matchesSchool(tags)) continue;
      const unlocked = codex.weapons.includes(id);
      const pair = weaponPairRelic(id);
      const wName = weaponName(id, false);
      const pairLine = pair ? `配「${relicName(pair)}」→ ${weaponName(id, true)}` : '';
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'weapons', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('weapon', id, 38, wName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, wName),
          schoolPills(tags),
          badge(unlocked ? '已录' : '未录', unlocked)),
        h('p', { class: 'codex-row__desc' }, unlocked ? (WEAPON_INTRO[id] || '') : (pairLine || '局内择签收录')),
        unlocked && pairLine ? h('p', { class: 'codex-row__meta' }, pairLine) : null)));
    }
  }

  function renderEvolutions() {
    for (const id of WEAPON_IDS) {
      const tags = weaponTags(id);
      if (!matchesSchool(tags)) continue;
      const unlocked = codex.evolutions.includes(id);
      const pair = weaponPairRelic(id);
      const evoName = weaponName(id, true);
      const evoMult = B.WEAPONS?.[id]?.evoMult ?? 1.85;
      const recipeShort = `伍级「${weaponName(id, false)}」+「${relicName(pair)}」`;
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'evolutions', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('evo', id, 38, evoName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, evoName),
          schoolPills(tags),
          unlocked ? badge('开', true, true) : badge('未开', false)),
        h('p', { class: 'codex-row__desc' }, unlocked ? (EVOLVE_INTRO[id] || '') : recipeShort),
        unlocked ? h('p', { class: 'codex-row__meta' }, `${recipeShort} · 倍率 ×${evoMult}`) : null)));
    }

    const knownFusions = FUSION_IDS.filter((fid) => {
      const f = FUSIONS[fid];
      return codex.evolutions.includes(f.primaryId) && codex.evolutions.includes(f.secondaryId);
    }).length;
    const fusionPct = Math.round((knownFusions / Math.max(1, FUSION_IDS.length)) * 100);
    listBox.appendChild(h('div', { class: 'codex-fusion-summary' },
      h('div', { class: 'codex-fusion-summary__head' },
        h('span', {}, '阴阳合契'),
        h('b', {}, `${knownFusions}/${FUSION_IDS.length}`)),
      h('div', { class: 'codex-fusion-summary__bar', 'aria-hidden': 'true' },
        h('i', { class: 'codex-fusion-summary__fill', style: { width: `${fusionPct}%` } }))));

    for (const fid of FUSION_IDS) {
      const f = FUSIONS[fid];
      const hasA = codex.evolutions.includes(f.primaryId);
      const hasB = codex.evolutions.includes(f.secondaryId);
      const bothKnown = hasA && hasB;
      const tags = [...new Set([...weaponTags(f.primaryId), ...weaponTags(f.secondaryId)])];
      if (!matchesSchool(tags)) continue;
      listBox.appendChild(h('div', {
        class: `codex-fusion-card${bothKnown ? '' : ' is-locked'}`,
        dataset: { fusionId: fid },
      },
      h('div', { class: 'codex-row__ico' }, icon('evo', f.primaryId, 38, f.name[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, f.name),
          schoolPills(tags),
          bothKnown ? badge('合', true, true) : badge('双开可合', false)),
        bothKnown ? h('p', { class: 'codex-row__desc' }, f.desc) : null,
        h('p', { class: 'codex-fusion-pair' },
          h('span', { class: `codex-fusion-part${hasA ? ' is-ready' : ''}` }, weaponName(f.primaryId, true)),
          ' + ',
          h('span', { class: `codex-fusion-part${hasB ? ' is-ready' : ''}` }, weaponName(f.secondaryId, true))))));
    }
  }

  function renderRelics() {
    for (const id of RELIC_IDS) {
      const tags = relicTags(id);
      if (!matchesSchool(tags)) continue;
      const unlocked = codex.relics.includes(id);
      const rName = relicName(id);
      const pair = pairOf(id);
      const cap = B.RELIC_CAPSTONES?.[id] || null;
      const pairShort = pair ? `配「${weaponName(pair, false)}」→ ${weaponName(pair, true)}` : '';
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'relics', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('relic', id, 38, rName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, rName),
          schoolPills(tags),
          badge(unlocked ? '已录' : '未录', unlocked)),
        h('p', { class: 'codex-row__desc' },
          unlocked ? `${relicTotalDesc(id, 1)}（满级：${relicTotalDesc(id, 5)}）` : (pairShort || '局内择签收录')),
        unlocked && (cap || pairShort)
          ? h('p', { class: 'codex-row__meta' },
            [pairShort, cap ? `五阶【${cap.name}】` : ''].filter(Boolean).join(' · '))
          : null)));
    }
  }

  function renderEnemies() {
    for (const id of ENEMY_IDS) {
      const kills = codex.enemies[id] || 0;
      const seen = kills > 0;
      const info = ENEMY_COPY[id] || { name: id, watch: '', desc: '' };
      listBox.appendChild(h('div', {
        class: `codex-row${seen ? '' : ' is-locked'}`,
        dataset: { codexKind: 'enemies', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('enemy', id, 40, info.name[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, seen ? info.name : '？？？'),
          info.boss ? badge('主', seen, seen) : null,
          badge(seen ? `斩 ${formatCoins(kills)}` : '未遇', seen)),
        h('p', { class: 'codex-row__desc' }, seen ? info.desc : info.watch),
        seen ? h('p', { class: 'codex-row__meta' }, info.watch) : null)));
    }
  }

  function renderHeroes() {
    for (const id of HERO_IDS) {
      const unlocked = save.unlockedHeroes.includes(id);
      const info = heroInfo(id);
      const prog = !unlocked ? heroUnlockProgress(save, id) : null;
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'heroes', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('hero', id, 40, HERO_GLYPH[id])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, info.name),
          badge(unlocked ? '已解' : '未解', unlocked)),
        h('p', { class: 'codex-row__desc' },
          unlocked
            ? `绝技「${info.ultName}」：${info.ultDesc}`
            : `解锁：${info.unlock}${prog ? ` (${prog.have}/${prog.need})` : ''}`),
        h('p', { class: 'codex-row__meta' }, `起手「${weaponName(info.weapon)}」· ${info.trait}`))));
    }
  }

  function renderList() {
    clear(listBox);
    if (activeTab === 'weapons') renderWeapons();
    else if (activeTab === 'evolutions') renderEvolutions();
    else if (activeTab === 'relics') renderRelics();
    else if (activeTab === 'enemies') renderEnemies();
    else renderHeroes();
    applyStagger(listBox, '.codex-row, .codex-fusion-card', 8);
  }

  renderTabs();
  renderFilterBar();
  renderList();

  const v = veil(root, scroll({
    title: '百物谱',
    sub: `${counts.have} / ${counts.total}`,
    cls: 'scroll--dialog scroll--tall codex codex-scroll',
    body: h('div', { class: 'codex-wrap' }, tabBar, filterBar, listBox),
    footer: [sealButton('返回', () => v.close(), { kind: 'ghost', dataset: { action: 'close-codex' } })],
  }), { onBackdrop: () => v.close() });
  return v;
}
