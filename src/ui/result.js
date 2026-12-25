// 结算单（Stringers · Rust Letterbox Dark 极简战报：双核积分铜钱横栏 + 四列等宽数据 + 真实伤害战绩谱 + 一键再战）
import { h, clear, scroll, sealButton, adButton, formatBig, formatTime, formatCoins } from './dom.js';
import { applyStagger } from './motion.js';
import { icon } from './icons.js';
import { heroInfo, weaponName, relicName, nightLabel, watchName, ACHIEVEMENT_NAMES } from './copy.js';
import { canShowResultDouble } from '../ads/ad-policy.js';
import { MAPS } from '../sim/maps.js';
import { WEAPONS, comboTierFor } from '../sim/balance.js';

export function renderResult(root, opts) {
  const { summary: s, recorded } = opts;
  let doubled = false;
  const cleared = !!s.cleared;
  const endless = s.mode === 'endless';
  const isCoop = (s.coopSize || 0) >= 2 || (Array.isArray(s.squad) && s.squad.length >= 2);
  const weapons = Array.isArray(s.weapons) ? s.weapons.filter(Boolean) : [];
  const relics = Array.isArray(s.relics) ? s.relics.filter(Boolean) : [];

  const title = cleared && !endless ? '鸡鸣天亮' : endless ? '残夜守尽' : '灯灭了';
  const modeTag = isCoop ? `同守 ${s.coopSize || s.squad.length}人` : heroInfo(s.heroId).short;
  const mapPrefix = s.mapId === 'hedeng' ? `${MAPS.hedeng.name} · ` : '';
  const sub = `${mapPrefix}${modeTag} · ${nightLabel(s.nightLevel || 0)} · ${endless ? '无尽' : cleared ? '五更满' : watchName(s.reachedWatch || 1)}`;

  const scoreBox = h('div', { class: 'result-score' },
    h('span', {}, '总分'),
    h('div', {},
      h('b', {}, Number.isFinite(s.score) ? formatCoins(s.score) : '0'),
      h('small', { class: 'result-score__unit' }, '分')),
    s.signatureStart ? h('em', { class: 'result-score__sig' }, '本命') : null);

  const coinVal = h('b', { class: 'result-coins__val' }, formatCoins(recorded.coins));
  const coinBox = h('div', { class: 'result-coins' }, h('span', {}, '铜钱'), coinVal);
  const heroMetrics = h('div', { class: 'result-hero-metrics' }, scoreBox, coinBox);

  const rows = h('dl', { class: 'result-rows' },
    row('时长', formatTime(s.timeSec)),
    row('斩祟', formatBig(s.kills)),
    row('最高一击', formatBig(s.maxHit)),
    row(isCoop ? '扶起' : '等级', isCoop ? String(s.revivesDone || 0) : String(s.level ?? '—')));

  // 头功兵刃：仅在真实造成伤害 > 0 时渲染，杜绝 0 伤空条
  const topW = s.topWeapon && s.topWeapon.id && (s.topWeapon.damage || 0) > 0
    ? s.topWeapon
    : null;
  const maxCombo = Number.isFinite(s.maxCombo) && s.maxCombo > 0 ? Math.floor(s.maxCombo) : 0;
  const maxComboTier = comboTierFor(maxCombo);
  const microParts = [];
  if (s.dashes > 0) microParts.push(`踏罡 ${formatBig(s.dashes)}`);
  if (s.grazes > 0) microParts.push(`破煞 ${formatBig(s.grazes)}`);
  if (s.counters > 0) microParts.push(`破招 ${formatBig(s.counters)}`);
  if (s.hazards > 0) microParts.push(`借阵 ${formatBig(s.hazards)}`);
  let highlightBox = null;
  if (topW) {
    const ownedTop = weapons.find((w) => w.id === topW.id);
    const isEvo = !!ownedTop?.evolved;
    const isFused = !!ownedTop?.fusionId;
    const wName = ownedTop?.fusionName || weaponName(topW.id, isEvo);
    const share = Math.max(0, Math.min(100, Math.round(topW.share || 0)));
    highlightBox = h('div', { class: 'result-highlight', 'aria-label': '本局亮点' },
      h('div', { class: `result-highlight__icon${isFused ? ' is-evolved is-fusion' : isEvo ? ' is-evolved' : ''}` },
        icon(isEvo ? 'evo' : 'weapon', topW.id, 30, wName[0] || '器')),
      h('div', { class: 'result-highlight__info' },
        h('div', { class: 'result-highlight__head' },
          h('span', { class: 'result-highlight__tag' }, '头功'),
          h('b', { class: 'result-highlight__name' }, wName),
          maxCombo >= 2
            ? h('span', { class: 'result-highlight__combo' },
              maxComboTier.tier >= 1 ? `连斩 ${formatBig(maxCombo)}·${maxComboTier.name}` : `连斩 ${formatBig(maxCombo)}`)
            : null),
        h('div', { class: 'result-bar', 'aria-hidden': 'true' },
          h('i', { class: 'result-bar__fill', style: { width: `${share}%` } })),
        h('p', { class: 'result-highlight__meta' },
          `${formatBig(topW.damage || 0)} (${share}%)${microParts.length ? ` · ${microParts.join(' · ')}` : ''}`)));
  }

  let breakdownBox = null;
  const dbw = s.damageByWeapon && typeof s.damageByWeapon === 'object' ? s.damageByWeapon : null;
  if (dbw) {
    const entries = Object.entries(dbw)
      .filter(([wid, v]) => Object.hasOwn(WEAPONS, wid) && Number.isFinite(v) && v > 0)
      .sort((a, b) => b[1] - a[1]);
    if (entries.length >= 2) {
      const totalDmg = entries.reduce((acc, [, v]) => acc + v, 0);
      const sec = Math.max(1, Number.isFinite(s.timeSec) ? s.timeSec : 1);
      breakdownBox = h('div', { class: 'result-breakdown', 'aria-label': '诸器战绩谱' },
        h('div', { class: 'result-breakdown__head' },
          h('span', {}, '伤害分布'),
          h('em', {}, `${formatBig(Math.round(totalDmg / sec))}/秒`)),
        h('div', { class: 'result-breakdown__list' },
          entries.slice(0, 6).map(([wid, dmg]) => {
            const owned = weapons.find((w) => w.id === wid);
            const isEvo = !!owned?.evolved;
            const isFused = !!owned?.fusionId;
            const nm = owned?.fusionName || weaponName(wid, isEvo);
            const pct = totalDmg > 0 ? Math.min(100, Math.max(1, Math.round((dmg / totalDmg) * 100))) : 0;
            const dps = Math.round(dmg / sec);
            return h('div', { class: `result-breakdown__row${isFused ? ' is-fusion' : isEvo ? ' is-evo' : ''}` },
              h('span', { class: 'result-breakdown__ico' }, icon(isEvo ? 'evo' : 'weapon', wid, 18, nm[0] || '器')),
              h('div', { class: 'result-breakdown__body' },
                h('div', { class: 'result-breakdown__line' },
                  h('b', {}, nm),
                  h('span', { class: 'result-breakdown__vals' }, `${formatBig(dmg)} · ${pct}% · ${formatBig(dps)}/秒`)),
                h('div', { class: 'result-breakdown__bar', 'aria-hidden': 'true' },
                  h('i', { class: 'result-breakdown__fill', style: { width: `${pct}%` } }))));
          })));
    }
  }

  const evolvedWeapons = weapons.filter((w) => w.evolved);
  const fusedWeapons = weapons.filter((w) => w.fusionId);
  let loadoutBox = null;
  if (weapons.length || relics.length) {
    const items = [
      ...weapons.slice(0, 6).map((w) => {
        const name = w.fusionName || weaponName(w.id, !!w.evolved);
        const isFused = !!w.fusionId;
        const lvTxt = isFused ? '合' : w.evolved ? '开' : String(w.level || 1);
        return h('div', {
          class: `result-loadout__item${isFused ? ' is-evolved is-fusion' : w.evolved ? ' is-evolved' : ''}`,
          title: name,
        },
        icon(w.evolved ? 'evo' : 'weapon', w.id, 24, name[0] || '器'),
        h('em', { class: 'result-loadout__lv' }, lvTxt));
      }),
      ...relics.slice(0, 6).map((r) => {
        const name = relicName(r.id);
        return h('div', {
          class: 'result-loadout__item is-relic',
          title: name,
        },
        icon('relic', r.id, 24, name[0] || '器'),
        h('em', { class: 'result-loadout__lv' }, String(r.level || 1)));
      }),
    ];
    const synTags = Array.isArray(s.synergies) ? s.synergies : [];
    const harmTags = Array.isArray(s.harmonies) ? s.harmonies : [];
    const synBar = (synTags.length || harmTags.length)
      ? h('div', { class: 'result-synergies', 'aria-label': '本局流派羁绊与相生' },
        synTags.map((a) => h('span', { class: 'result-synergy-pill' }, a.name || `${a.tag}${a.tier}`)),
        harmTags.map((hm) => h('span', { class: 'result-synergy-pill is-harmony' }, `相生·${hm.name}`)))
      : null;
    loadoutBox = h('div', { class: 'result-loadout', 'aria-label': '随身行囊' },
      h('div', { class: 'result-loadout__head' },
        h('span', {}, '行囊'),
        h('em', {}, fusedWeapons.length
          ? `合契 ${fusedWeapons.length} · 开光 ${evolvedWeapons.length}`
          : evolvedWeapons.length
            ? `开光 ${evolvedWeapons.length}`
            : `刃${weapons.length} · 器${relics.length}`)),
      h('div', { class: 'result-loadout__grid' }, items),
      synBar);
  }

  let squadBox = null;
  if (isCoop && Array.isArray(s.squad) && s.squad.length >= 2) {
    squadBox = h('div', { class: 'result-squad', 'aria-label': '同守小队贡献榜' },
      h('p', { class: 'result-squad__title' }, '同守战绩'),
      ...s.squad.map((m) => h('div', {
        class: `result-squad__row${m.mvp ? ' is-mvp' : ''}`,
        dataset: { slot: String(m.slot ?? 0) },
      },
      h('div', { class: 'result-squad__who' },
        h('b', {}, m.name || heroInfo(m.heroId).short),
        h('span', { class: 'result-squad__hero' }, heroInfo(m.heroId).short),
        m.mvp ? h('span', { class: 'mvp-seal' }, '魁首') : null),
      h('div', { class: 'result-squad__stats' },
        h('span', {}, `伤 ${formatBig(m.damageDealt || 0)}`),
        h('span', {}, `斩 ${m.kills || 0}`),
        h('span', {}, `救 ${m.revivesDone || 0}`)))));
  }

  const unlockBox = h('div', { class: 'result-unlocks' });
  const unlocks = [
    ...(recorded.unlocks || []).map((u) => (
      u.kind === 'hero'
        ? `解锁：${heroInfo(u.id).name}`
        : u.kind === 'map'
          ? `解锁：${MAPS[u.id]?.name || u.id}`
          : `解锁：${nightLabel(u.id)}`
    )),
    ...(recorded.achievements || []).slice(0, 4).map((a) => `功绩「${ACHIEVEMENT_NAMES[a] || a}」`).filter(Boolean),
  ];
  for (const t of unlocks) unlockBox.appendChild(h('p', { class: 'result-unlock' }, h('i', { class: 'stamp stamp--xs' }, '新'), t));
  if (unlocks.length) applyStagger(unlockBox, '.result-unlock', 6);

  const nextGoalHost = h('div', { class: 'result-next-goal-host' });
  const renderNextGoal = () => {
    clear(nextGoalHost);
    const goal = typeof opts.getNextGoal === 'function' ? opts.getNextGoal() : opts.nextGoal;
    if (!goal) {
      nextGoalHost.hidden = true;
      return;
    }
    nextGoalHost.hidden = false;
    const rem = Math.max(1, (goal.need || 0) - (goal.have || 0));
    const pct = Math.max(0, Math.min(100, Math.round(goal.pct || 0)));
    nextGoalHost.appendChild(h('div', {
      class: 'result-next-goal',
      dataset: { goalKind: goal.kind || '', goalId: goal.id || '' },
      'aria-label': '下一目标',
    },
    h('div', { class: 'result-next-goal__head' },
      h('span', { class: 'result-next-goal__label' }, '下一目标'),
      h('span', { class: 'result-next-goal__rem' }, `差 ${formatBig(rem)}${goal.unit || ''}`)),
    h('div', { class: 'result-next-goal__row' },
      h('b', { class: 'result-next-goal__title' }, goal.title),
      h('span', { class: 'result-next-goal__num' }, `${formatBig(goal.have)} / ${formatBig(goal.need)}`)),
    h('div', { class: 'result-bar', 'aria-hidden': 'true' },
      h('i', { class: 'result-bar__fill', style: { width: `${pct}%` } }))));
  };
  renderNextGoal();

  const actions = h('div', { class: 'result-actions' });
  const renderActions = () => {
    clear(actions);
    if (canShowResultDouble(opts.adsOn(), s, doubled)) {
      actions.appendChild(adButton('看广告 · 铜钱翻倍', async () => {
        const res = await opts.runAd('resultDouble');
        if (res !== 'completed' || doubled) return;
        doubled = true;
        const add = opts.onDouble(recorded.coins);
        coinVal.textContent = formatCoins(recorded.coins + add);
        coinBox.classList.add('is-doubled');
        renderNextGoal();
        renderActions();
      }, { cls: 'btn--wide' }));
    }
    if (opts.onLeaderboard) {
      actions.appendChild(sealButton('五更天榜', () => opts.onLeaderboard(), {
        kind: 'ghost',
        cls: 'btn--wide result-lb-btn',
        dataset: { action: 'result-leaderboard' },
      }));
    }
    actions.appendChild(h('div', { class: 'result-actions__main' },
      sealButton('再守一夜', opts.onAgain, {
        kind: 'seal',
        cls: 'result-again-btn',
        dataset: { action: 'result-again' },
      }),
      sealButton('回更房', opts.onHub, {
        kind: 'ghost',
        cls: 'result-hub-btn',
        dataset: { action: 'result-hub' },
      })));
  };
  renderActions();

  const el = h('div', { class: `screen screen--result${cleared ? ' is-dawn' : ''}` },
    scroll({
      title, sub,
      cls: 'scroll--result',
      body: [heroMetrics, rows, highlightBox, breakdownBox, loadoutBox, squadBox, unlocks.length ? unlockBox : null, nextGoalHost],
      footer: [actions],
    }));
  root.appendChild(el);
  return el;
}

function row(k, v) {
  return h('div', { class: 'result-row' }, h('dt', {}, k), h('dd', {}, v));
}
