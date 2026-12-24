// 百物图鉴：查看已解锁 / 未解锁的 16 兵刃、16 开光神兵、16 法器、12 百鬼夜主（共 60 项百物）及 6 名打更人（共 66 项）与守夜印记。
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
  WEAPON_INTRO, EVOLVE_INTRO, ENEMY_COPY, ACHIEVEMENT_NAMES, ACHIEVEMENT_DESC, relicTotalDesc,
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
      const btn = h('button', {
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
      h('small', {}, `${c.have}/${c.total}`));
      tabBar.appendChild(btn);
    }
  }

  function renderWeapons() {
    for (const id of WEAPON_IDS) {
      const tags = weaponTags(id);
      if (!matchesSchool(tags)) continue;
      const unlocked = codex.weapons.includes(id);
      const pair = weaponPairRelic(id);
      const wName = weaponName(id, false);
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'weapons', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('weapon', id, 46, wName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, wName),
          schoolPills(tags),
          badge(unlocked ? '已录' : '未录', unlocked)),
        h('p', { class: 'codex-row__desc' },
          unlocked
            ? `${WEAPON_INTRO[id] || ''}`
            : '尚未收录：守夜升级抽签习得，或解锁对应打更人'),
        pair
          ? h('p', { class: 'codex-row__meta' },
            `开光：伍级 +（本命「${relicName(pair)}」/ 三件同门 / 五阶法器 / 香案）→ ${weaponName(id, true)}`)
          : null)));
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
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'evolutions', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('evo', id, 46, evoName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, evoName),
          schoolPills(tags),
          unlocked ? badge('开', true, true) : badge('未开光', false)),
        h('p', { class: 'codex-row__desc' },
          unlocked
            ? `${EVOLVE_INTRO[id] || ''}（总伤倍率 ×${evoMult}，配本命「${relicName(pair)}」再 +18%）`
            : `配方：伍级「${weaponName(id, false)}」+（「${relicName(pair)}」或三件同门或五阶法器）+ 供盒`),
        unlocked
          ? h('p', { class: 'codex-row__meta' }, `由「${weaponName(id, false)}」敕封开光（本命法器：${relicName(pair)}）`)
          : null)));
    }

    const knownFusions = FUSION_IDS.filter((fid) => {
      const f = FUSIONS[fid];
      return codex.evolutions.includes(f.primaryId) && codex.evolutions.includes(f.secondaryId);
    }).length;
    const fusionPct = Math.round((knownFusions / Math.max(1, FUSION_IDS.length)) * 100);
    listBox.appendChild(h('div', { class: 'codex-fusion-summary' },
      h('div', { class: 'codex-fusion-summary__head' },
        h('span', {}, `阴阳合契 · 宗师超武（双开光二合一腾槽）`),
        h('b', {}, `已识 ${knownFusions}/${FUSION_IDS.length}`)),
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
      h('div', { class: 'codex-row__ico' }, icon('evo', f.primaryId, 46, f.name[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, f.name),
          schoolPills(tags),
          bothKnown ? badge('合', true, true) : badge('双开光可合', false)),
        h('p', { class: 'codex-row__desc' }, f.desc),
        h('p', { class: 'codex-fusion-pair' },
          h('span', { class: `codex-fusion-part${hasA ? ' is-ready' : ''}` }, `${weaponName(f.primaryId, true)}${hasA ? '·已开' : ''}`),
          ' + ',
          h('span', { class: `codex-fusion-part${hasB ? ' is-ready' : ''}` }, `${weaponName(f.secondaryId, true)}${hasB ? '·已开' : ''}`)))));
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
      listBox.appendChild(h('div', {
        class: `codex-row${unlocked ? '' : ' is-locked'}`,
        dataset: { codexKind: 'relics', itemId: id },
      },
      h('div', { class: 'codex-row__ico' }, icon('relic', id, 46, rName[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, rName),
          schoolPills(tags),
          badge(unlocked ? '已录' : '未录', unlocked)),
        h('p', { class: 'codex-row__desc' },
          unlocked
            ? `一级：${relicTotalDesc(id, 1)} · 满级：${relicTotalDesc(id, 5)}`
            : '尚未收录：局内抽签或更簿签到护身符可得'),
        cap
          ? h('p', { class: 'codex-row__meta' }, `五阶觉醒【${cap.name}】：${cap.desc}`)
          : null,
        pair
          ? h('p', { class: 'codex-row__meta' }, `本命配对：「${weaponName(pair, false)}」→「${weaponName(pair, true)}」（共鸣 +18%）`)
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
      h('div', { class: 'codex-row__ico' }, icon('enemy', id, 50, info.name[0])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, seen ? info.name : '？？？'),
          info.boss ? badge('主', seen, seen) : null,
          badge(seen ? `已散 ${formatCoins(kills)}` : '未遇', seen)),
        h('p', { class: 'codex-row__desc' },
          seen ? info.desc : '夜深露重，尚未在街巷中将其打散。'),
        h('p', { class: 'codex-row__meta' }, info.watch))));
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
      h('div', { class: 'codex-row__ico' }, icon('hero', id, 48, HERO_GLYPH[id])),
      h('div', { class: 'codex-row__main' },
        h('p', { class: 'codex-row__head' },
          h('span', { class: 'codex-row__name' }, info.name),
          badge(unlocked ? '已解锁' : '未解锁', unlocked)),
        h('p', { class: 'codex-row__desc' },
          unlocked
            ? `${info.flavor}（绝技「${info.ultName}」：${info.ultDesc}）`
            : `解锁条件：${info.unlock}${prog ? `（最好 ${prog.have}/${prog.need}）` : ''}`),
        h('p', { class: 'codex-row__meta' }, `起手「${weaponName(info.weapon)}」· 绝技「${info.ultName}」· ${info.trait}`))));
    }

    const achIds = Object.keys(ACHIEVEMENT_NAMES);
    const achHave = achIds.filter((k) => !!save.achievements?.[k]).length;
    listBox.appendChild(h('p', { class: 'codex-sec-title' }, `守夜印记（${achHave}/${achIds.length}）`));
    for (const id of achIds) {
      const done = !!save.achievements?.[id];
      listBox.appendChild(h('div', { class: `codex-row codex-row--ach${done ? '' : ' is-locked'}` },
        h('div', { class: 'codex-row__ico' },
          done ? h('i', { class: 'stamp stamp--sm' }, '印') : h('span', { class: 'codex-seal-empty' }, '空')),
        h('div', { class: 'codex-row__main' },
          h('p', { class: 'codex-row__head' },
            h('span', { class: 'codex-row__name' }, ACHIEVEMENT_NAMES[id]),
            badge(done ? '已达成' : '未达成', done)),
          h('p', { class: 'codex-row__desc' }, ACHIEVEMENT_DESC[id] || ''))));
    }
  }

  function renderList() {
    clear(listBox);
    if (activeTab === 'weapons') renderWeapons();
    else if (activeTab === 'evolutions') renderEvolutions();
    else if (activeTab === 'relics') renderRelics();
    else if (activeTab === 'enemies') renderEnemies();
    else renderHeroes();
    applyStagger(listBox, '.codex-row', 8);
  }

  renderTabs();
  renderFilterBar();
  renderList();

  const v = veil(root, scroll({
    title: '百物谱',
    sub: `已收录 ${counts.have} / ${counts.total} 项`,
    cls: 'scroll--dialog scroll--tall codex codex-scroll',
    body: h('div', { class: 'codex-wrap' }, tabBar, filterBar, listBox),
    footer: [sealButton('合卷回去', () => v.close(), { kind: 'ghost' })],
  }), { onBackdrop: () => v.close() });
  return v;
}
