// 合规与通用确认弹窗（适龄提示、隐私政策、确认框）
import { h, scroll, sealButton, veil } from './dom.js';
import { AGE_TIPS } from './copy.js';

export function ageBadge(onClick) {
  return h('button', {
    type: 'button', class: 'age-badge', 'aria-label': '适龄提示：12 岁以上', onClick,
  },
  h('span', { class: 'age-badge__num' }, '12+'),
  h('span', { class: 'age-badge__org' }, 'CADPA'));
}

export function showAgeDialog(root) {
  let v;
  const panel = scroll({
    title: '适龄提示（12+）',
    cls: 'scroll--dialog',
    body: h('ol', { class: 'age-list' }, AGE_TIPS.map((t) => h('li', {}, t))),
    footer: [sealButton('知道了', () => v.close())],
  });
  v = veil(root, panel, { onBackdrop: () => v.close() });
  return v;
}

let privacyCache = null;
async function loadPrivacy() {
  if (privacyCache) return privacyCache.cloneNode(true);
  const res = await fetch('privacy.html', { cache: 'no-cache' });
  if (!res.ok) throw new Error(String(res.status));
  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const main = doc.querySelector('main') || doc.body;
  main.querySelectorAll('script, style, link, .privacy-back').forEach((n) => n.remove());
  const box = document.createElement('div');
  box.className = 'privacy-body';
  box.append(...Array.from(main.childNodes).map((n) => document.importNode(n, true)));
  privacyCache = box;
  return box.cloneNode(true);
}

export function showPrivacyDialog(root) {
  let v;
  const holder = h('div', { class: 'privacy-holder' }, h('p', { class: 'muted' }, '加载中…'));
  const panel = scroll({
    title: '隐私政策',
    cls: 'scroll--dialog scroll--tall',
    body: holder,
    footer: [sealButton('关闭', () => v.close())],
  });
  v = veil(root, panel, { onBackdrop: () => v.close() });
  loadPrivacy().then((body) => {
    holder.replaceChildren(body);
  }).catch(() => {
    const fallback = h('div', { class: 'privacy-body' },
      h('h2', {}, '一、数据保护承诺'),
      h('p', {}, '《五更天》由剑清酱工作室研发，不自建账号体系，不收集手机号、通讯录或精确位置等个人敏感信息。'),
      h('h2', {}, '二、云存档、榜单与联机'),
      h('p', {}, '1. 云存档：进度保存在本机 localStorage，并在 TapTap 环境同步至 TapTap 云存档（v3）。'),
      h('p', {}, '2. 排行榜：结算积分可上报至 TapTap「五更守夜总榜」「每日异事榜」「守夜令榜」。'),
      h('p', {}, '3. 多人同守：仅使用当前会话临时标识同步房间外观及局内操作，结束后即刻释放。'),
      h('p', {}, h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, '查看完整隐私政策')));
    holder.replaceChildren(fallback);
  });
  return v;
}

export function confirmDialog(root, { title, text, ok = '确定', cancel = '取消' }) {
  return new Promise((resolve) => {
    let v;
    const done = (r) => { v.close(); resolve(r); };
    const panel = scroll({
      title,
      cls: 'scroll--dialog',
      body: text ? h('p', { class: 'dialog-text' }, text) : null,
      footer: [sealButton(ok, () => done(true)), sealButton(cancel, () => done(false), { kind: 'ghost' })],
    });
    v = veil(root, panel, { cls: 'veil--top' });
  });
}
