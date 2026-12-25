// 标题页：通透暗夜长街景深 + 悬浮竖排《五更天》主字 + 朱砂守夜方印 + 唯一主按钮。
import { h, sealButton } from './dom.js';
import { ageBadge, showAgeDialog, showPrivacyDialog } from './dialogs.js';

export function renderTitle(root, { onStart, onReplayIntro, version = '' }) {
  const studioPill = onReplayIntro
    ? h('button', {
      type: 'button',
      class: 'title-top-tag title-top-tag--btn',
      dataset: { action: 'replay-intro' },
      'aria-label': '重播剑清酱工作室开屏动画',
      onClick: () => onReplayIntro(),
    }, '剑清酱工作室')
    : h('div', { class: 'title-top-tag' }, '剑清酱工作室');

  const el = h('div', { class: 'screen screen--title' },
    studioPill,
    h('div', { class: 'title-art' },
      h('div', { class: 'title-plaque' },
        h('h1', { class: 'title-name', 'aria-label': '五更天' }, '五更天'),
        h('div', { class: 'title-side' },
          h('span', { class: 'title-seal', 'aria-hidden': 'true' }, '守夜'),
          h('p', { class: 'title-verse' }, '五更巡街')))),
    h('div', { class: 'title-actions' },
      sealButton('开始守夜', onStart, { cls: 'btn--wide btn--big title-cta' })),
    h('footer', { class: 'title-foot' },
      ageBadge(() => showAgeDialog(root)),
      h('button', { type: 'button', class: 'link-btn', onClick: () => showPrivacyDialog(root) }, '隐私政策'),
      version ? h('span', { class: 'title-ver' }, version) : null));
  root.appendChild(el);
  return el;
}
