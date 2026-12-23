// damage-text.js —— 伤害数字：同一敌人 0.25 秒内合并；普通 = 小号墨字，暴击 = 朱红印章「盖」上去
// formatCN / mergeHit / pruneTexts 为纯函数（Node 可测）。
import { INK, VERM, PAPER, LANTERN } from './palette.js';
import { drawSeal, drawStamp } from './glyphs.js';

export const MERGE_WINDOW = 0.25;
export const LIFE_NORMAL = 0.72;
export const LIFE_CRIT = 1.0;
export const MAX_TEXTS = 90;

/**
 * 中文大数：<1万 原样；1.2万 / 3.4亿 / 5.6万亿；≥100 的部分不带小数。向下取一位小数，避免「10.0万」。
 */
export function formatCN(n) {
  if (!Number.isFinite(n)) return '0';
  const v = Math.max(0, Math.round(n));
  if (v < 10000) return String(v);
  const units = [
    [1e12, '万亿'],
    [1e8, '亿'],
    [1e4, '万'],
  ];
  for (const [u, s] of units) {
    if (v >= u) {
      const x = v / u;
      if (x >= 100) return Math.floor(x) + s;
      let str = (Math.floor(x * 10) / 10).toFixed(1);
      if (str.endsWith('.0')) str = str.slice(0, -2);
      return str + s;
    }
  }
  return String(v);
}

/**
 * 把一次命中并入列表：同一敌人、同为暴击/非暴击、在窗口内 → 累加；否则新建。
 * @returns 被更新或新建的条目
 */
export function mergeHit(list, hit, now, window = MERGE_WINDOW) {
  if (!hit || typeof hit !== 'object') return null;
  const hx = Number.isFinite(hit.x) ? hit.x : 0;
  const hy = Number.isFinite(hit.y) ? hit.y : 0;
  const amt = Number.isFinite(hit.amount) ? hit.amount : 0;
  const crit = !!hit.crit;
  if (hit.enemyId != null) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.enemyId === hit.enemyId && e.crit === crit && now - e.born < window) {
        e.amount += amt;
        e.x = hx;
        e.y = hy;
        e.last = now;
        e.hits++;
        return e;
      }
    }
  }
  const e = {
    enemyId: hit.enemyId ?? null,
    x: hx,
    y: hy,
    amount: amt,
    crit,
    born: now,
    last: now,
    hits: 1,
    seed: ((Number.isFinite(hit.enemyId) ? hit.enemyId : 0) * 7919 + Math.floor((Number.isFinite(now) ? now : 0) * 1000)) % 997,
  };
  list.push(e);
  if (list.length > MAX_TEXTS) list.splice(0, list.length - MAX_TEXTS);
  return e;
}

/** 移除过期条目（原地） */
export function pruneTexts(list, now) {
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const life = e.crit ? LIFE_CRIT : LIFE_NORMAL;
    if (now - e.last < life) list[w++] = e;
  }
  list.length = w;
  return list;
}

/** 按设置过滤：'all' | 'crit' | 'off' */
export function visibleFor(e, mode) {
  if (mode === 'off') return false;
  if (mode === 'crit') return e.crit;
  return true;
}

export function createDamageTexts() {
  const list = [];
  return {
    list,
    add(hit, now) {
      if (!hit || !(hit.amount > 0) || !Number.isFinite(hit.amount)) return;
      mergeHit(list, hit, now);
    },
    addCallout(label, x, y, now, tone = 'lantern') {
      if (!label || !Number.isFinite(x) || !Number.isFinite(y)) return;
      list.push({
        enemyId: null,
        x,
        y,
        amount: 1,
        label: String(label),
        tone: tone || 'lantern',
        crit: true,
        born: now,
        last: now,
        hits: 1,
        seed: Math.floor((Number.isFinite(now) ? now : 0) * 997) % 991,
      });
      if (list.length > MAX_TEXTS) list.splice(0, list.length - MAX_TEXTS);
    },
    clear() {
      list.length = 0;
    },
    /** 在世界坐标系下绘制（应在夜色遮罩之后调用，保证可读；神兵密集时自动避让主角中心并限流） */
    draw(ctx, now, mode = 'all', opts = null) {
      pruneTexts(list, now);
      if (mode === 'off') return;
      const crowded = !!(opts && opts.crowded) || list.length > 24;
      const hasPlayer = !!(opts && Number.isFinite(opts.playerX) && Number.isFinite(opts.playerY));
      const px = hasPlayer ? opts.playerX : 0;
      const py = hasPlayer ? opts.playerY - 18 : 0;
      // 密集时只绘制最近若干条（保留暴击优先感），避免满屏红章遮挡角色与弹幕
      const maxDraw = crowded ? 18 : MAX_TEXTS;
      const startIdx = Math.max(0, list.length - maxDraw);
      for (let i = startIdx; i < list.length; i++) {
        const e = list[i];
        if (!visibleFor(e, mode)) continue;
        if (hasPlayer && !e.label) {
          const dx = e.x - px;
          const dy = e.y - py;
          const d2 = dx * dx + dy * dy;
          // 主角周身 44px 安全视窗内不叠普通白字，暴击章也大幅半透明退让
          if (!e.crit && d2 < 44 * 44) continue;
        }
        const age = now - e.born;
        const since = now - e.last;
        const life = e.crit ? LIFE_CRIT : LIFE_NORMAL;
        let fade = since > life - 0.25 ? Math.max(0, (life - since) / 0.25) : 1;
        if (crowded && !e.label) fade *= e.crit ? 0.86 : 0.72;
        if (hasPlayer && e.crit && !e.label) {
          const d2 = (e.x - px) ** 2 + (e.y - py) ** 2;
          if (d2 < 48 * 48) fade *= 0.38;
        }
        if (fade <= 0.04) continue;
        const rise = Math.min(1, age / 0.5);
        const ox = ((e.seed % 13) - 6) * 0.9;
        const y = e.y - 18 - (1 - (1 - rise) * (1 - rise)) * 16;
        const str = e.label || formatCN(e.amount);
        const crowdScale = crowded && !e.label ? 0.85 : 1;
        ctx.save();
        ctx.globalAlpha *= fade;
        if (e.label) {
          const popK = Math.min(1, Math.max(0, age) / 0.085);
          const popScale = 1.32 - 0.32 * popK;
          const toneCol = e.tone === 'verm' ? VERM : e.tone === 'paper' ? PAPER : LANTERN;
          drawSeal(ctx, str, e.x + ox, y - 6, Math.round(13 * popScale), toneCol, 'center', 'outlined', 0.98);
        } else if (e.crit) {
          // 印章盖下：先放大后压实，略带旋转；破千巨暴击进一步强化压印分量
          const mega = e.amount >= 1000 ? 1.08 : 1;
          const k = Math.min(1, since / 0.09);
          const scale = (since < 0.09 ? 1.7 - 0.8 * k : 0.9 + Math.min(0.1, (since - 0.09) * 1.2)) * crowdScale * mega;
          const size = Math.round(Math.min(18, (12 + (mega > 1 ? 1.2 : 0)) + Math.log10(e.amount + 1) * 0.9) * crowdScale);
          drawStamp(ctx, str, e.x + ox, y - 4, size, { rot: ((e.seed % 9) - 4) * 0.035, scale, seed: e.seed });
        } else {
          const pop = since < 0.06 ? 1.2 : 1;
          const size = Math.min(14, 9 + Math.log10(e.amount + 1) * 1.2) * pop * crowdScale;
          drawSeal(ctx, str, e.x + ox, y, Math.max(8, Math.round(size)), INK, 'center', 'outlined', 0.92);
        }
        ctx.restore();
      }
    },
  };
}
