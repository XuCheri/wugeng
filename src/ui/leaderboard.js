// 五更天榜弹窗（极简暗漆版）
import { h, clear, scroll, sealButton, veil, toast, formatCoins, formatTime } from './dom.js';
import { applyStagger } from './motion.js';
import { heroInfo, nightLabel } from './copy.js';
import {
  DAILY_LEADERBOARD_NAME,
  LEADERBOARD_COLLECTIONS,
  PRIMARY_LEADERBOARD_NAME,
  PRIMARY_LEADERBOARD_UNIT,
  SEASON_LEADERBOARD_NAME,
} from '../meta/leaderboard-config.js';

const RANK_SEALS = ['魁', '贰', '叁'];

export function openLeaderboardModal(root, opts = {}) {
  const { save, leaderboard } = opts;
  let activeBoard = opts.initialBoard === 'daily' || opts.initialBoard === 'season'
    ? opts.initialBoard
    : 'primary';
  let activeCol = opts.initialCollection === LEADERBOARD_COLLECTIONS.FRIENDS
    ? LEADERBOARD_COLLECTIONS.FRIENDS
    : LEADERBOARD_COLLECTIONS.PUBLIC;
  let reqSeq = 0;
  let v = null;

  const boardBar = h('div', { class: 'seg pause-tabs lb-board-tabs', role: 'tablist', 'aria-label': '榜单类别切换' });
  const tabBar = h('div', { class: 'seg pause-tabs lb-tabs', role: 'tablist', 'aria-label': '榜单范围切换' });
  const meBox = h('div', { class: 'lb-me-card' });
  const noticeText = h('span', { class: 'lb-notice__text' });
  const refreshBtn = h('button', {
    type: 'button',
    class: 'lb-refresh',
    dataset: { action: 'refresh-leaderboard' },
    hidden: true,
    onClick: () => loadCurrentTab({ manual: true }),
  }, '重试');
  const noticeBox = h('div', { class: 'lb-notice', hidden: true }, noticeText, refreshBtn);
  const statusLine = h('p', { class: 'lb-status is-pending', hidden: true }, '加载中…');
  const listBox = h('div', { class: 'lb-list' });

  let panelEl = null;

  function boardTitle(boardId) {
    if (boardId === 'daily') return DAILY_LEADERBOARD_NAME;
    if (boardId === 'season') return SEASON_LEADERBOARD_NAME;
    return PRIMARY_LEADERBOARD_NAME;
  }

  function syncModalHeader() {
    if (!panelEl) return;
    const titleEl = panelEl.querySelector('.scroll__title');
    if (titleEl) titleEl.textContent = boardTitle(activeBoard);
  }

  function renderBoardTabs() {
    clear(boardBar);
    for (const [bId, label] of [['primary', '总榜'], ['daily', '异事榜'], ['season', '守夜令']]) {
      const on = activeBoard === bId;
      boardBar.appendChild(h('button', {
        type: 'button',
        role: 'tab',
        dataset: { board: bId },
        'aria-selected': on ? 'true' : 'false',
        class: `seg__opt${on ? ' is-on is-active' : ''}`,
        onClick: () => {
          if (activeBoard === bId) return;
          activeBoard = bId;
          syncModalHeader();
          renderBoardTabs();
          renderTabs();
          loadCurrentTab();
        },
      }, label));
    }
  }

  function renderTabs() {
    clear(tabBar);
    for (const [colId, label] of [[LEADERBOARD_COLLECTIONS.PUBLIC, '全服'], [LEADERBOARD_COLLECTIONS.FRIENDS, '好友']]) {
      const on = activeCol === colId;
      tabBar.appendChild(h('button', {
        type: 'button',
        role: 'tab',
        dataset: { collection: colId },
        'aria-selected': on ? 'true' : 'false',
        class: `seg__opt${on ? ' is-on is-active' : ''}`,
        onClick: () => {
          if (activeCol === colId) return;
          activeCol = colId;
          renderTabs();
          loadCurrentTab();
        },
      }, label));
    }
  }

  function localBestForActiveBoard() {
    if (activeBoard === 'daily') {
      return Math.max(0, Math.floor(Number(save?.dailyChallenge?.todayBestScore || save?.dailyChallenge?.bestScore || 0)));
    }
    if (activeBoard === 'season') {
      return Math.max(0, Math.floor(Number(save?.season?.bestSeasonScore || save?.season?.xp || 0)));
    }
    return Math.max(0, Math.floor(Number(save?.leaderboard?.bestScore || 0)));
  }

  function renderMyCard(res) {
    clear(meBox);
    const bestLocal = localBestForActiveBoard();
    const cur = res?.currentPlayer;
    const scoreVal = cur && Number.isFinite(cur.score) ? Math.max(bestLocal, cur.score) : bestLocal;
    const rankLabel = cur && !cur.isLocal && Number.isFinite(cur.rank) && cur.rank > 0
      ? `第 ${cur.rank} 名`
      : '未上榜';

    meBox.append(
      h('div', { class: 'lb-me-card__left' },
        h('span', { class: 'lb-me-card__label' }, save?.daoName || '打更人'),
        h('span', { class: 'lb-me-card__rank' }, rankLabel)),
      h('div', { class: 'lb-me-card__score' },
        h('b', {}, formatCoins(scoreVal)),
        h('small', {}, PRIMARY_LEADERBOARD_UNIT)),
    );
  }

  function renderStatus(pending = false) {
    listBox.classList.toggle('is-loading', pending);
    statusLine.hidden = !(pending && !listBox.querySelector('.lb-row'));
  }

  function friendlyNotice(res) {
    if (!res || res.ok) return '';
    if (res.source === 'permission_fallback' && activeCol === LEADERBOARD_COLLECTIONS.FRIENDS) {
      return '好友榜需授权后查看';
    }
    return '加载失败';
  }

  function renderRows(res) {
    const notice = friendlyNotice(res);
    noticeBox.hidden = !notice;
    noticeText.textContent = notice;
    refreshBtn.hidden = !notice;
    refreshBtn.textContent = res?.source === 'permission_fallback' ? '授权' : '重试';

    clear(listBox);
    if (notice) return;
    const entries = Array.isArray(res?.entries) ? res.entries.slice(0, 10) : [];
    if (entries.length === 0) {
      listBox.appendChild(h('p', { class: 'lb-empty muted' }, '暂无上榜记录'));
      return;
    }

    entries.forEach((row, idx) => {
      const rank = Number.isFinite(row.rank) && row.rank > 0 ? row.rank : idx + 1;
      const topSeal = rank <= 3 ? RANK_SEALS[rank - 1] : String(rank);
      const stampCls = rank === 1 ? 'stamp stamp--sm lb-rank lb-rank--1'
        : rank <= 3 ? 'stamp stamp--sm lb-rank lb-rank--top'
          : 'stamp stamp--sm stamp--ink lb-rank';
      const heroTxt = row.heroId ? ` · ${heroInfo(row.heroId).short}` : '';
      const subParts = [];
      if (row.nightLevel !== undefined && row.nightLevel !== null && !row.date) subParts.push(nightLabel(row.nightLevel || 0));
      if (row.kills !== undefined) subParts.push(`斩 ${row.kills}`);
      if (row.timeSec > 0) subParts.push(formatTime(row.timeSec));

      listBox.appendChild(h('div', {
        class: `lb-row${row.isSelf ? ' is-self' : ''}`,
        dataset: { rank: String(rank) },
      },
      h('span', { class: stampCls }, topSeal),
      h('div', { class: 'lb-row__main' },
        h('p', { class: 'lb-row__name' }, `${row.name || '打更人'}${heroTxt}`),
        subParts.length ? h('p', { class: 'lb-row__meta' }, subParts.join(' · ')) : null),
      h('div', { class: 'lb-row__score' },
        h('b', {}, formatCoins(row.score || 0)))));
    });
    applyStagger(listBox, '.lb-row', 8);
  }

  async function loadCurrentTab({ manual = false } = {}) {
    const seq = ++reqSeq;
    if (!manual) {
      clear(listBox);
      noticeBox.hidden = true;
    }
    renderStatus(true);
    if (manual) refreshBtn.disabled = true;
    const res = leaderboard
      ? await leaderboard.fetchBoard({
        boardType: activeBoard,
        collection: activeCol,
        maxSize: 20,
        save,
      })
      : {
        ok: false,
        source: 'local',
        boardType: activeBoard,
        collection: activeCol,
        entries: [],
        currentPlayer: { rank: null, score: localBestForActiveBoard() },
      };
    if (seq !== reqSeq) return;
    refreshBtn.disabled = false;
    renderStatus(false);
    renderMyCard(res);
    renderRows(res);
    if (manual && res?.ok) toast('已刷新');
  }

  async function handleOpenNative() {
    if (!leaderboard) {
      toast('暂不可用');
      return;
    }
    const res = await leaderboard.openNativeLeaderboard({
      boardType: activeBoard,
      collection: activeCol,
    });
    if (!res.ok) toast('暂不可用');
  }

  function closeModal() {
    reqSeq++;
    v?.close();
    opts.onClose?.();
  }

  const nativeBtn = h('button', {
    type: 'button',
    class: 'link-btn lb-native-btn',
    dataset: { action: 'open-native-leaderboard' },
    onClick: handleOpenNative,
  }, 'TapTap 完整榜单 ›');
  const closeBtn = sealButton('返回', closeModal, {
    kind: 'ghost',
    cls: 'btn--wide',
    dataset: { action: 'close-leaderboard' },
  });

  panelEl = scroll({
    title: boardTitle(activeBoard),
    cls: 'scroll--dialog scroll--tall leaderboard-modal',
    body: h('div', { class: 'lb-body' }, boardBar, tabBar, noticeBox, meBox, statusLine, listBox, nativeBtn),
    footer: [closeBtn],
  });

  renderBoardTabs();
  renderTabs();
  renderMyCard(null);
  loadCurrentTab();

  v = veil(root, panelEl, { cls: 'veil--top', onBackdrop: closeModal });
  return { close: closeModal };
}
