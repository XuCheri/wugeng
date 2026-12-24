// hud.js —— Canvas HUD：笔触经验条 + 等级印、印章计时器、局内紧凑神兵法器与流派羁绊栏、朱印血量、更锣大招、Boss 血条横幅
import { INK, VERM, VERM_DARK, PAPER, PAPER_SHADE, LANTERN, FONT_CN, inkA, vermA, lanternA } from './palette.js';
import { makeCanvas, makeRng, brushStroke, roughRectPath, arcPoints, withMisreg, printSpeckle, softBlob } from './ink.js';
import { drawSeal, drawStamp, measureSeal } from './glyphs.js';
import { drawIcon } from './icons.js';
import { BOSS_NAMES } from './fx.js';
import { MAX_WEAPONS, MAX_RELICS, MAIN_DURATION, COMBO_CONFIG, BOSS_AI, HAZARDS, ULT, comboTierFor } from '../sim/balance.js';

const TAU = Math.PI * 2;
const WATCH_CN = ['', '一更', '二更', '三更', '四更', '五更', '天亮'];
const SCHOOL_SHORT = { zhenhun: '镇', daofa: '道', zhizha: '纸', yangyan: '阳' };
const TIER_CN = { 2: '二', 4: '四', 6: '六' };
const BOSS_PHASE_LABELS = {
  horse: ['', '追袭', '连冲'],
  umbrella: ['', '撑伞', '开伞'],
  youshen: ['', '一折·唤祟', '二折·弹幕', '三折·狂暴'],
  hebo_wedding: ['', '一折·红轿', '二折·沧浪', '三折·万灯'],
};

export function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

export function watchLabel(run) {
  if (run.mode === 'endless') return '无尽';
  return WATCH_CN[run.watch] || '一更';
}

export function createHud() {
  let scale = 2;
  const cache = new Map();
  let ultRect = { x: 0, y: 0, w: 0, h: 0 };
  let dashRect = { x: 0, y: 0, w: 0, h: 0 };
  let lastXpFrac = 0;
  let xpFlash = 0;
  let lastLevel = -1;
  let lastComboTier = 0;
  let comboPop = 0;

  function cached(key, w, h, fn) {
    let c = cache.get(key);
    if (c) return c;
    c = makeCanvas(w * scale, h * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    fn(g);
    cache.set(key, c);
    if (cache.size > 320) cache.delete(cache.keys().next().value);
    return c;
  }

  /** 顶部撕边宣纸条 */
  function topStrip(W, h) {
    return cached(`strip|${W}|${h}`, W, h + 8, (g) => {
      const rng = makeRng(77);
      g.fillStyle = PAPER;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(W, 0);
      g.lineTo(W, h);
      for (let x = W; x >= 0; x -= 6) g.lineTo(x, h + (rng() - 0.3) * 4.5);
      g.closePath();
      g.fill();
      g.strokeStyle = inkA(0.28);
      g.lineWidth = 1;
      g.beginPath();
      const r2 = makeRng(77);
      g.moveTo(W, h);
      for (let x = W; x >= 0; x -= 6) g.lineTo(x, h + (r2() - 0.3) * 4.5);
      g.stroke();
      printSpeckle(g, W, h, rng, 0.002, 0.5);
    });
  }

  function xpStroke(len, frac) {
    const q = Math.round(frac * 120);
    return cached(`xp|${len}|${q}`, len + 20, 26, (g) => {
      brushStroke(g, [[6, 13], [len * 0.5, 12.4], [len + 6, 13.2]], 3.2, { color: inkA(0.28), seed: 3, dry: 0.5, taperIn: 0.05, taperOut: 0.1, startWidth: 0.9 });
      if (q > 0) {
        const L = (len * q) / 120;
        brushStroke(g, [[6, 13], [6 + L * 0.5, 12.2], [6 + L, 13]], 12, {
          color: INK,
          seed: 11,
          dry: 0.45,
          taperIn: Math.min(0.2, 12 / Math.max(12, L)),
          taperOut: Math.min(0.5, 40 / Math.max(40, L)),
          startWidth: 0.75,
          endWidth: 0.25,
          jitter: 0.6,
        });
      }
    });
  }

  function timerFrame(w, h) {
    return cached(`timer|${w}|${h}`, w + 6, h + 6, (g) => {
      const rng = makeRng(w + 5);
      g.fillStyle = PAPER;
      roughRectPath(g, 3, 3, w, h, rng, 0.8);
      g.fill();
      withMisreg(g, () => {
        g.strokeStyle = VERM;
        g.lineWidth = 2.4;
        roughRectPath(g, 3, 3, w, h, rng, 0.9);
        g.stroke();
        g.lineWidth = 0.9;
        roughRectPath(g, 6.5, 6.5, w - 7, h - 7, rng, 0.6);
        g.stroke();
      });
      printSpeckle(g, w + 6, h + 6, rng, 0.006, 0.7);
    });
  }

  function bossBanner(w) {
    return cached(`bossbn|${w}`, w + 10, 40, (g) => {
      const rng = makeRng(w);
      g.fillStyle = PAPER;
      g.beginPath();
      g.moveTo(5, 8);
      for (let x = 5; x <= w + 5; x += 7) g.lineTo(x, 6 + rng() * 2.5);
      g.lineTo(w + 5, 34);
      for (let x = w + 5; x >= 5; x -= 7) g.lineTo(x, 34 + rng() * 2.5);
      g.closePath();
      g.fill();
      g.strokeStyle = inkA(0.5);
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = INK;
      g.fillRect(2, 5, 4, 31);
      g.fillRect(w + 4, 5, 4, 31);
    });
  }

  function hpFrame(s) {
    return cached(`hpf|${s}`, s + 8, s + 8, (g) => {
      const rng = makeRng(s * 3);
      withMisreg(g, () => {
        g.strokeStyle = VERM;
        g.lineWidth = 3;
        roughRectPath(g, 4, 4, s, s, rng, 1.2);
        g.stroke();
      });
    });
  }

  function gongFace(r) {
    return cached(`gong|${r}`, r * 2 + 16, r * 2 + 24, (g) => {
      const cx = r + 8;
      const cy = r + 16;
      withMisreg(g, () => {
        g.strokeStyle = VERM;
        g.lineWidth = 1.6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(cx - r * 0.72, cy + r * 0.66);
        g.lineTo(cx - r * 0.86, cy + r * 0.66 + 10);
        g.moveTo(cx - r * 0.66, cy + r * 0.72);
        g.lineTo(cx - r * 0.74, cy + r * 0.72 + 9);
        g.stroke();
      });
      g.fillStyle = PAPER_SHADE;
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.fill();
      brushStroke(g, arcPoints(cx, cy, r - 1, -1.8, -1.8 + TAU * 1.02, 0.06), 5.5, { seed: 9, dry: 0.35, taperIn: 0.05, taperOut: 0.2, startWidth: 0.9 });
      g.strokeStyle = inkA(0.55);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, r * 0.66, 0, TAU);
      g.stroke();
      printSpeckle(g, r * 2 + 16, r * 2 + 24, makeRng(r), 0.004, 0.6);
    });
  }

  /** 局内紧凑 6+6 装备格缓存（360px 窄屏零重叠：武器 16×16 步进 17px，法器 15×15 步进 16px） */
  function weaponSlotTile(w) {
    const lv = Math.max(1, Math.min(5, w.level || 1));
    const evo = !!w.evolved;
    const fus = !!w.fusionId;
    const sig = !!w.signature;
    return cached(`hudw|${w.id}|${lv}|${evo ? 1 : 0}|${fus ? 1 : 0}|${sig ? 1 : 0}`, 18, 18, (g) => {
      g.fillStyle = PAPER;
      g.fillRect(1, 1, 16, 16);
      if (fus) {
        g.fillStyle = lanternA(0.46);
        g.fillRect(1.5, 1.5, 15, 15);
        g.strokeStyle = VERM;
        g.lineWidth = 1.6;
        g.strokeRect(1.2, 1.2, 15.6, 15.6);
        g.strokeStyle = LANTERN;
        g.lineWidth = 0.9;
        g.strokeRect(2.5, 2.5, 13, 13);
        g.fillStyle = LANTERN;
        g.beginPath();
        g.moveTo(11, 1);
        g.lineTo(17, 1);
        g.lineTo(17, 7);
        g.closePath();
        g.fill();
        g.fillStyle = VERM;
        g.fillRect(13.5, 2.2, 2.2, 2.2);
      } else if (evo) {
        g.fillStyle = lanternA(0.34);
        g.fillRect(1.8, 1.8, 14.4, 14.4);
        g.strokeStyle = VERM;
        g.lineWidth = 1.45;
        g.strokeRect(1.3, 1.3, 15.4, 15.4);
        g.fillStyle = VERM;
        g.beginPath();
        g.moveTo(12, 1);
        g.lineTo(17, 1);
        g.lineTo(17, 6);
        g.closePath();
        g.fill();
      } else {
        g.strokeStyle = INK;
        g.lineWidth = 1.1;
        g.strokeRect(1.3, 1.3, 15.4, 15.4);
      }
      if (sig) {
        g.fillStyle = LANTERN;
        g.fillRect(1.8, 1.8, 2.6, 2.6);
      }
      drawIcon(g, evo ? 'evo' : 'weapon', w.id, 9, 7.9, 12.2);
      const dotCol = fus ? VERM_DARK : evo ? VERM : INK;
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i < lv ? dotCol : inkA(0.2);
        g.fillRect(2.4 + i * 2.7, 14.4, 1.9, 1.5);
      }
    });
  }

  function relicSlotTile(r) {
    const lv = Math.max(1, Math.min(5, r.level || 1));
    return cached(`hudr|${r.id}|${lv}`, 17, 17, (g) => {
      g.fillStyle = PAPER_SHADE;
      g.fillRect(1, 1, 15, 15);
      g.strokeStyle = INK;
      g.lineWidth = 1.0;
      g.strokeRect(1.3, 1.3, 14.4, 14.4);
      drawIcon(g, 'relic', r.id, 8.5, 7.4, 11.2);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i < lv ? VERM : inkA(0.2);
        g.fillRect(2.3 + i * 2.5, 13.5, 1.7, 1.4);
      }
    });
  }

  function synergyBadgeTile(tag, tier) {
    const sName = SCHOOL_SHORT[tag] || '印';
    const tName = TIER_CN[tier] || String(tier);
    const label = `${sName}${tName}`;
    return cached(`hudsyn|${tag}|${tier}`, 26, 16, (g) => {
      if (tier >= 4) {
        g.fillStyle = VERM;
        g.fillRect(1, 1, 24, 14);
        g.strokeStyle = tier >= 6 ? LANTERN : PAPER;
        g.lineWidth = tier >= 6 ? 1.2 : 0.8;
        g.strokeRect(2, 2, 22, 12);
        g.fillStyle = PAPER;
      } else {
        g.fillStyle = PAPER;
        g.fillRect(1, 1, 24, 14);
        g.strokeStyle = VERM;
        g.lineWidth = 1.2;
        g.strokeRect(1.5, 1.5, 23, 13);
        g.fillStyle = VERM;
      }
      g.font = `9.5px ${FONT_CN}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, 13, 8.5);
    });
  }

  function drawLoadoutAndSynergies(ctx, run, W, st, timerLeft, timerRight, endlessStampRight = 0) {
    const stripX = timerLeft < 110 ? 2 : 6;
    const wStride = timerLeft < 105 ? Math.max(14, Math.floor((timerLeft - 2 - stripX - 16) / Math.max(1, MAX_WEAPONS - 1))) : 17;
    const rStride = timerLeft < 105 ? Math.max(13, Math.floor((timerLeft - 2 - stripX - 15) / Math.max(1, MAX_RELICS - 1))) : 16;
    const row1Y = st + 38;
    const row2Y = st + 56;
    const weapons = run.weapons || [];
    const relics = run.relics || [];

    // 计时器左侧第一行：6 武器槽 (16×16, 默认 17px 步进 -> x=6..107 <= timerLeft=118；超长千分时钟自动收紧边距)
    for (let i = 0; i < MAX_WEAPONS; i++) {
      const wx = stripX + i * wStride;
      const w = weapons[i];
      if (w && w.id) {
        ctx.drawImage(weaponSlotTile(w), wx - 1, row1Y - 1, 18, 18);
      } else {
        ctx.strokeStyle = inkA(0.16);
        ctx.lineWidth = 1;
        ctx.strokeRect(wx + 0.5, row1Y + 0.5, 15, 15);
      }
    }

    // 计时器左侧第二行：6 法器槽 (15×15, 默认 16px 步进 -> x=6..101 <= timerLeft=118)
    for (let i = 0; i < MAX_RELICS; i++) {
      const rx = stripX + i * rStride;
      const r = relics[i];
      if (r && r.id) {
        ctx.drawImage(relicSlotTile(r), rx - 1, row2Y - 1, 17, 17);
      } else {
        ctx.strokeStyle = inkA(0.14);
        ctx.lineWidth = 1;
        ctx.strokeRect(rx + 0.5, row2Y + 0.5, 14, 14);
      }
    }

    // 流派羁绊印章 + 四门相生印章 + 命签/魂障简标（24×14 紧凑方印，零遮挡计时印与暂停键）
    const activeSyns = run.synergies?.active || [];
    const activeHarms = run.synergies?.harmonies || [];
    const blessingCount = run.blessings?.length || 0;
    const barrier = run.player?.soulBarrier || 0;
    if (!activeSyns.length && !activeHarms.length && !blessingCount && !barrier) return;

    const badges = [];
    for (let i = 0; i < activeSyns.length; i++) {
      badges.push(synergyBadgeTile(activeSyns[i].tag, activeSyns[i].tier));
    }
    const HARM_SHORT = { leihuo: '雷火', zhihun: '纸魂', simen: '通玄' };
    for (let i = 0; i < activeHarms.length; i++) {
      const hid = activeHarms[i].id;
      const lbl = HARM_SHORT[hid] || '相生';
      badges.push(
        cached(`hudhm|${hid}`, 26, 16, (g) => {
          g.fillStyle = LANTERN;
          g.fillRect(1, 1, 24, 14);
          g.strokeStyle = VERM;
          g.lineWidth = 1.2;
          g.strokeRect(1.5, 1.5, 23, 13);
          g.font = `9px ${FONT_CN}`;
          g.fillStyle = VERM_DARK;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(lbl, 13, 8.5);
        }),
      );
    }
    if (blessingCount > 0) {
      badges.push(
        cached(`hudbl|${blessingCount}`, 26, 16, (g) => {
          g.fillStyle = INK;
          g.fillRect(1, 1, 24, 14);
          g.strokeStyle = LANTERN;
          g.lineWidth = 1;
          g.strokeRect(2, 2, 22, 12);
          g.font = `9px ${FONT_CN}`;
          g.fillStyle = LANTERN;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(`签${blessingCount}`, 13, 8.5);
        }),
      );
    }
    if (barrier > 0) {
      badges.push(
        cached(`hudsb|${barrier}`, 26, 16, (g) => {
          g.fillStyle = PAPER;
          g.fillRect(1, 1, 24, 14);
          g.strokeStyle = INK;
          g.lineWidth = 1.1;
          g.strokeRect(1.5, 1.5, 23, 13);
          g.font = `9px ${FONT_CN}`;
          g.fillStyle = INK;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(`障${barrier}`, 13, 8.5);
        }),
      );
    }

    const rxStart = run.mode === 'endless' ? Math.max(timerRight + 4, endlessStampRight + 3) : timerRight + 4;
    const maxRight = W - 56; // .pause-btn 左缘为 W - 54 (306 on 360px)
    const slots = [];
    let usedRight = Math.max(timerRight, endlessStampRight);
    if (rxStart + 24 <= maxRight) {
      slots.push([rxStart, row1Y], [rxStart, row2Y]);
      usedRight = rxStart + 24;
      if (rxStart + 49 <= maxRight) {
        slots.push([rxStart + 25, row1Y], [rxStart + 25, row2Y]);
        usedRight = rxStart + 49;
      }
    }
    // 暂停钮正上方的顶栏空隙 (y = st+36..50 < st+52) 承接第 5..6 枚印章
    if (W - 34 > usedRight + 1) slots.push([W - 34, st + 36]);
    if (W - 60 > usedRight + 1) slots.push([W - 60, st + 36]);
    else if (!run.boss) slots.push([stripX, st + 73], [stripX + 26, st + 73]);

    for (let i = 0; i < badges.length && i < slots.length; i++) {
      const [bx, by] = slots[i];
      ctx.drawImage(badges[i], bx - 1, by - 1, 26, 16);
    }
  }

  return {
    setScale(s) {
      if (s !== scale) {
        scale = s;
        cache.clear();
      }
    },
    getUltButtonRect() {
      return { ...ultRect };
    },
    getDashButtonRect() {
      return { ...dashRect };
    },

    draw(ctx, run, W, H, t, settings = {}) {
      const st = settings.safeTop || 0;
      const sb = settings.safeBottom || 0;
      const p = run.player;

      /* ---------- 顶部：经验条 + 等级印 ---------- */
      const stripH = 34 + st;
      ctx.drawImage(topStrip(W, stripH), 0, 0, W, stripH + 8);
      const frac = p.xpNext > 0 ? Math.max(0, Math.min(1, p.xp / p.xpNext)) : 0;
      if (p.level !== lastLevel) {
        if (lastLevel >= 0) xpFlash = 0.5;
        lastLevel = p.level;
      }
      lastXpFrac += (frac - lastXpFrac) * Math.min(1, 0.25);
      if (frac < lastXpFrac - 0.3) lastXpFrac = frac;
      xpFlash = Math.max(0, xpFlash - 1 / 60);
      const lvStr = String(p.level);
      const lvSize = 13;
      const barX = 54;
      const barLen = Math.round(W - barX - 18);
      ctx.drawImage(xpStroke(barLen, lastXpFrac), barX - 6, st + 4, barLen + 20, 26);
      drawStamp(ctx, lvStr, 28, st + 17, lvSize, { seed: 3, rot: -0.04 });
      ctx.font = `10px ${FONT_CN}`;
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('级', 28 + measureSeal(lvStr, lvSize) / 2 + 13, st + 23);

      /* ---------- 印章计时器 ---------- */
      const label = watchLabel(run);
      const clock = formatClock(run.time);
      const cnSize = 16;
      const dSize = 14;
      ctx.font = `${cnSize}px ${FONT_CN}`;
      const labelW = ctx.measureText(label).width;
      const clockW = measureSeal(clock, dSize);
      const innerW = labelW + 16 + clockW;
      const tw = Math.round(innerW + 26);
      const th = 30;
      const tx = Math.round(W / 2 - tw / 2);
      const ty = st + 42;
      ctx.drawImage(timerFrame(tw, th), tx - 3, ty - 3, tw + 6, th + 6);
      const lx = W / 2 - innerW / 2;
      ctx.fillStyle = VERM;
      ctx.textAlign = 'left';
      ctx.fillText(label, lx, ty + th / 2 + 1);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(lx + labelW + 8, ty + th / 2, 1.6, 0, TAU);
      ctx.fill();
      drawSeal(ctx, clock, lx + labelW + 16, ty + th / 2, dSize, INK, 'left');
      let endlessStampRight = 0;
      if (run.mode === 'endless') {
        const es = Number.isFinite(run._endlessStart) && run._endlessStart > 0 ? run._endlessStart : MAIN_DURATION;
        const endlessMinStr = String(Math.max(1, Math.floor(Math.max(0, run.time - es) / 60) + 1));
        const stampCx = tx + tw + 14;
        drawStamp(ctx, endlessMinStr, stampCx, ty + th / 2, 10, { seed: 5, rot: 0.08 });
        endlessStampRight = stampCx + Math.ceil((measureSeal(endlessMinStr, 10) + 6.4) / 2) + 1;
      }

      /* ---------- 顶栏两侧紧凑装备与流派羁绊栏（T1-F11-03） ---------- */
      drawLoadoutAndSynergies(ctx, run, W, st, tx - 3, tx + tw + 3, endlessStampRight);

      /* ---------- 联机小队存活/倒地徽标条（F14：仅多人同守时渲染） ---------- */
      if (Array.isArray(run.players) && run.players.length > 1) {
        const heroSeal = { zhou: '周', mian: '绵', daotong: '童', yinyang: '星', tiejiang: '石', nuoxi: '傩', weier: '芦', qiansuanzi: '算' };
        const baseY = run.boss ? ty + th + 54 : st + 76;
        for (let idx = 0; idx < run.players.length && idx < 4; idx++) {
          const pl = run.players[idx];
          if (!pl) continue;
          const bx = 6 + idx * 44;
          const by = baseY;
          const downed = Boolean(pl.downed);
          ctx.fillStyle = downed ? VERM : PAPER;
          ctx.fillRect(bx, by, 40, 15);
          ctx.strokeStyle = downed ? LANTERN : INK;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, 39, 14);
          ctx.font = `9.5px ${FONT_CN}`;
          ctx.fillStyle = downed ? PAPER : INK;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const sealCh = downed ? '救' : (heroSeal[pl.heroId] || '守');
          ctx.fillText(sealCh, bx + 3, by + 7.5);

          const barW = 22;
          const barX2 = bx + 15;
          const barY2 = by + 5;
          ctx.fillStyle = downed ? INK : inkA(0.25);
          ctx.fillRect(barX2, barY2, barW, 5);
          if (downed) {
            const rp = Number.isFinite(pl.reviveProgress) ? Math.max(0, Math.min(1, pl.reviveProgress)) : 0;
            if (rp > 0) {
              ctx.fillStyle = LANTERN;
              ctx.fillRect(barX2, barY2, Math.max(1, barW * rp), 5);
            }
          } else {
            const hf = pl.maxHp > 0 ? Math.max(0, Math.min(1, pl.hp / pl.maxHp)) : 0;
            if (hf > 0) {
              ctx.fillStyle = VERM;
              ctx.fillRect(barX2, barY2, Math.max(1, barW * hf), 5);
            }
          }
        }
      }

      /* ---------- Boss 血条横幅 ---------- */
      if (run.boss) {
        const bw = Math.round(W - 36);
        const bx = 18;
        const by = ty + th + 10;
        ctx.drawImage(bossBanner(bw), bx - 5, by, bw + 10, 40);
        const name = run.boss.name || BOSS_NAMES[run.boss.type] || BOSS_NAMES[run.boss.id] || '夜主';
        ctx.font = `15px ${FONT_CN}`;
        const nameW = ctx.measureText(name).width;
        const hpx = bx + nameW + 22;
        const hpLen = Math.max(40, bw - nameW - 34);
        const bf = run.boss.maxHp > 0 ? Math.max(0, Math.min(1, run.boss.hp / run.boss.maxHp)) : 0;
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = VERM;
        ctx.fillRect(hpx, by + 17, hpLen, 6);
        ctx.restore();
        const q = Math.round(bf * 80);
        const img = cached(`bosshp|${hpLen}|${q}`, hpLen + 12, 24, (g) => {
          if (q <= 0) return;
          const L = (hpLen * q) / 80;
          brushStroke(g, [[4, 12], [4 + L * 0.5, 11.2], [4 + L, 12.4]], 13, { color: VERM, seed: 21, dry: 0.45, taperIn: 0.1, taperOut: Math.min(0.4, 30 / Math.max(30, L)), startWidth: 0.85, endWidth: 0.3 });
        });
        withMisreg(ctx, () => ctx.drawImage(img, hpx - 4, by + 8, hpLen + 12, 24));
        const bAi = BOSS_AI[run.boss.type];
        if (bAi) {
          const cuts = [bAi.phase2At, bAi.phase3At].filter((c) => typeof c === 'number' && c > 0.05 && c < 0.95);
          for (let ci = 0; ci < cuts.length; ci++) {
            const cutX = hpx + Math.round(hpLen * cuts[ci]);
            const passed = bf <= cuts[ci];
            ctx.fillStyle = passed ? inkA(0.32) : INK;
            ctx.fillRect(cutX, by + 14, 2, 11);
            if (!passed) {
              ctx.fillStyle = PAPER;
              ctx.fillRect(cutX + 2, by + 15, 1, 9);
            }
          }
        }
        ctx.fillStyle = INK;
        ctx.textAlign = 'left';
        ctx.fillText(name, bx + 10, by + 21);
        const phase = run.boss.phase || 1;
        const pLabel = BOSS_PHASE_LABELS[run.boss.type]?.[phase] || '';
        if (pLabel) {
          ctx.font = `9.5px ${FONT_CN}`;
          ctx.fillStyle = phase >= 3 ? VERM : VERM_DARK;
          ctx.textAlign = 'right';
          ctx.fillText(pLabel, bx + bw - 34, by + 32);
        }
        if (run.boss.type === 'youshen' || run.boss.type === 'hebo_wedding') {
          for (let i = 1; i <= 3; i++) {
            ctx.fillStyle = i <= phase ? INK : inkA(0.25);
            ctx.fillRect(bx + bw - 10 - (3 - i) * 7, by + 30, 4, 4);
          }
        }
      }

        /* ---------- 今夜异事横幅（倒计时与进度条） ---------- */
        const ev = run.watchEvent;
        const evRes = !ev ? run.watchEventResult : null;
        if (ev || evRes) {
          const ew = Math.min(340, Math.round(W - 36));
          const ex = Math.round((W - ew) / 2);
          const ey = ty + th + (run.boss ? 54 : 10);
          const eh = 34;
          ctx.save();
          ctx.fillStyle = PAPER;
          ctx.fillRect(ex, ey, ew, eh);
          ctx.strokeStyle = evRes ? (evRes.ok ? VERM : INK) : VERM;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(ex, ey, ew, eh);
          ctx.fillStyle = INK;
          ctx.fillRect(ex - 2, ey + 2, 3, eh - 4);
          ctx.fillRect(ex + ew - 1, ey + 2, 3, eh - 4);
          if (ev) {
            drawStamp(ctx, ev.stamp || '异', ex + 15, ey + eh / 2, 10, { color: VERM, seed: 5 });
            ctx.font = `13px ${FONT_CN}`;
            ctx.fillStyle = INK;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const sub = ev.kind === 'light_bonfires'
              ? `${ev.name} · ${ev.litCount || 0}/3`
              : `${ev.name} · ${ev.hint || ''}`;
            ctx.fillText(sub, ex + 30, ey + 12);
            const tStr = formatClock(Math.ceil(Math.max(0, ev.timer || 0)));
            ctx.textAlign = 'right';
            ctx.fillStyle = (ev.timer || 0) <= 6 ? VERM : VERM_DARK;
            ctx.fillText(tStr, ex + ew - 8, ey + 12);
            // 底部朱红进度槽
            const barX = ex + 30;
            const barW = Math.max(40, ew - 38);
            ctx.fillStyle = PAPER_SHADE;
            ctx.fillRect(barX, ey + 24, barW, 5);
            const prog = Math.max(0, Math.min(1, ev.progress || 0));
            if (prog > 0) {
              ctx.fillStyle = VERM;
              ctx.fillRect(barX, ey + 24, Math.round(barW * prog), 5);
            }
          } else if (evRes) {
            ctx.font = `13.5px ${FONT_CN}`;
            ctx.fillStyle = evRes.ok ? VERM : INK;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(evRes.text || '', ex + ew / 2, ey + eh / 2 + 0.5);
          }
          ctx.restore();
        }

      /* ---------- 右侧：连斩破煞朱印计（≥10 斩浮现，零遮挡顶栏与 Boss 横幅） ---------- */
      const comboNow = Math.max(0, Math.floor(run.stats?.combo || 0));
      const comboInfo = comboTierFor(comboNow);
      if (comboInfo.tier > lastComboTier) comboPop = 0.28;
      lastComboTier = comboInfo.tier;
      if (comboPop > 0) comboPop = Math.max(0, comboPop - 1 / 60);
      if (comboNow >= 10 || comboInfo.tier >= 1) {
        const tier = comboInfo.tier;
        const hasEvent = Boolean(run.watchEvent || run.watchEventResult);
        const cyTop = ty + th + (run.boss ? 58 : 14) + (hasEvent ? 42 : 0);
        const boxW = tier >= 5 ? 88 : 74;
        const boxH = tier >= 1 ? 40 : 28;
        const boxX = W - 12 - boxW;
        const popScale = comboPop > 0 ? 1 + 0.16 * (comboPop / 0.28) : 1;
        ctx.save();
        ctx.translate(boxX + boxW / 2, cyTop + boxH / 2);
        ctx.scale(popScale, popScale);
        ctx.translate(-boxW / 2, -boxH / 2);
        ctx.fillStyle = tier >= 4 ? VERM : PAPER;
        ctx.fillRect(0, 0, boxW, boxH);
        ctx.strokeStyle = tier >= 4 ? LANTERN : tier >= 1 ? VERM : INK;
        ctx.lineWidth = tier >= 1 ? 1.6 : 1.1;
        ctx.strokeRect(0.5, 0.5, boxW - 1, boxH - 1);
        drawSeal(ctx, String(comboNow), 8, 12, 13, tier >= 4 ? PAPER : VERM, 'left');
        ctx.font = `10px ${FONT_CN}`;
        ctx.fillStyle = tier >= 4 ? LANTERN : INK;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('连斩', boxW - 6, 12.5);
        if (tier >= 1) {
          ctx.font = `10.5px ${FONT_CN}`;
          ctx.fillStyle = tier >= 4 ? PAPER : VERM_DARK;
          ctx.textAlign = 'center';
          ctx.fillText(comboInfo.name, boxW / 2, 26.5);
        }
        const cFrac = Math.max(0, Math.min(1, (run.stats?.comboT || 0) / (COMBO_CONFIG.duration || 2.6)));
        ctx.fillStyle = tier >= 4 ? inkA(0.35) : PAPER_SHADE;
        ctx.fillRect(4, boxH - 5, boxW - 8, 3);
        ctx.fillStyle = tier >= 4 ? LANTERN : VERM;
        ctx.fillRect(4, boxH - 5, Math.round((boxW - 8) * cFrac), 3);
        ctx.restore();
      }

      /* ---------- 左下：朱印血量 ---------- */
      const hs = 58;
      let hx = 18;
      const hy = H - sb - 18 - hs;
      const hpFrac = p.maxHp > 0 ? Math.max(0, Math.min(1, p.hp / p.maxHp)) : 0;
      if (p.hurtT > 0) hx += Math.sin(t * 90) * 2.5 * Math.min(1, p.hurtT * 4);
      const low = hpFrac < 0.3;
      const fillCol = p.hurtT > 0 ? VERM_DARK : VERM;
      ctx.fillStyle = PAPER;
      ctx.fillRect(hx + 2, hy + 2, hs - 4, hs - 4);
      const fillH = Math.round((hs - 6) * hpFrac);
      withMisreg(ctx, () => {
        ctx.fillStyle = fillCol;
        ctx.fillRect(hx + 3, hy + 3 + (hs - 6 - fillH), hs - 6, fillH);
      });
      ctx.drawImage(hpFrame(hs), hx - 4, hy - 4, hs + 8, hs + 8);
      const hpStr = String(Math.max(0, Math.ceil(p.hp)));
      const hpSize = hpStr.length >= 4 ? 13 : 17;
      const cy = hy + hs / 2 + 3;
      const cutY = hy + 3 + (hs - 6 - fillH);
      ctx.save();
      ctx.beginPath();
      ctx.rect(hx, hy, hs, cutY - hy);
      ctx.clip();
      drawSeal(ctx, hpStr, hx + hs / 2, cy, hpSize, VERM, 'center');
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(hx, cutY, hs, hy + hs - cutY);
      ctx.clip();
      drawSeal(ctx, hpStr, hx + hs / 2, cy, hpSize, PAPER, 'center');
      ctx.restore();
      ctx.font = `11px ${FONT_CN}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = hpFrac > 0.82 ? PAPER : VERM;
      ctx.fillText('命', hx + hs / 2, hy + 11);
      if (low) {
        const a = 0.35 + 0.35 * Math.sin(t * 8);
        ctx.strokeStyle = vermA(a);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hx - 7, hy - 7, hs + 14, hs + 14);
      }
      const hasPaperSoul = Boolean(run.mods?.paperSoul && !run._paperSoulUsed);
      const hasJade = Boolean((run.mods?.cheatDeathJade || 0) > 0 && !run._guardianJadeUsed);
      if (hasPaperSoul || hasJade) {
        const tag = hasJade ? '玉' : '替';
        const bxTag = hx + hs - 13;
        const byTag = hy - 5;
        ctx.fillStyle = LANTERN;
        ctx.fillRect(bxTag, byTag, 14, 14);
        ctx.strokeStyle = VERM;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bxTag + 0.5, byTag + 0.5, 13, 13);
        ctx.font = `9.5px ${FONT_CN}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = INK;
        ctx.fillText(tag, bxTag + 7, byTag + 7.5);
      }

      /* ---------- 左下血印右侧：限时战意/清铃状态小印（无增益时零占屏） ---------- */
      const activeBuffs = [];
      if ((p._bellHasteT || 0) > 0.05) {
        activeBuffs.push({ tag: '铃', frac: Math.min(1, p._bellHasteT / (HAZARDS.bellHasteDur || 3.5)), col: LANTERN });
      }
      if ((run._ultFrenzyT || 0) > 0.05) {
        activeBuffs.push({ tag: '雷', frac: Math.min(1, run._ultFrenzyT / 5), col: VERM });
      }
      if ((run._summonFrenzyT || 0) > 0.05) {
        activeBuffs.push({ tag: '纸', frac: Math.min(1, run._summonFrenzyT / (ULT.mian?.frenzyT || 5)), col: VERM });
      }
      if ((run._nuoDanceT || 0) > 0.05) {
        activeBuffs.push({ tag: '傩', frac: Math.min(1, run._nuoDanceT / (ULT.nuoxi?.danceT || 6)), col: VERM });
      }
      if ((run._wuseMaskT || 0) > 0.05) {
        activeBuffs.push({ tag: '威', frac: Math.min(1, run._wuseMaskT / 5), col: LANTERN });
      }
      if (activeBuffs.length) {
        const bw2 = 20;
        const bh2 = 24;
        const baseY2 = hy + hs - bh2;
        for (let bi = 0; bi < activeBuffs.length; bi++) {
          const bf2 = activeBuffs[bi];
          const bx2 = hx + hs + 10 + bi * (bw2 + 4);
          ctx.fillStyle = PAPER;
          ctx.fillRect(bx2, baseY2, bw2, bh2);
          ctx.strokeStyle = bf2.col === VERM ? VERM : INK;
          ctx.lineWidth = 1.3;
          ctx.strokeRect(bx2 + 0.5, baseY2 + 0.5, bw2 - 1, bh2 - 1);
          ctx.font = `11px ${FONT_CN}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = bf2.col === VERM ? VERM : INK;
          ctx.fillText(bf2.tag, bx2 + bw2 / 2, baseY2 + 10.5);
          ctx.fillStyle = PAPER_SHADE;
          ctx.fillRect(bx2 + 2, baseY2 + bh2 - 5, bw2 - 4, 3);
          ctx.fillStyle = bf2.col;
          ctx.fillRect(bx2 + 2, baseY2 + bh2 - 5, Math.max(1, Math.round((bw2 - 4) * bf2.frac)), 3);
        }
      }

      /* ---------- 右下：更锣大招 ---------- */
      const r = 34;
      const gx = W - 22 - r;
      const gy = H - sb - 22 - r;
      ultRect = { x: gx - r - 10, y: gy - r - 18, w: r * 2 + 20, h: r * 2 + 28 };
      const uf = p.ultMax > 0 ? Math.max(0, Math.min(1, p.ult / p.ultMax)) : 0;
      const full = uf >= 1;
      ctx.save();
      ctx.translate(gx, gy - r * 0.2);
      if (full) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 5);
        const img = softBlob(128, 'ink');
        const R = r * (1.75 + pulse * 0.25);
        ctx.globalAlpha = 0.32 + pulse * 0.18;
        ctx.drawImage(img, -R, -R + r * 0.2, R * 2, R * 2);
        ctx.globalAlpha = 1;
        ctx.rotate(Math.sin(t * 9) * 0.07);
      }
      ctx.translate(0, r * 0.2);
      const face = gongFace(r);
      ctx.drawImage(face, -r - 8, -r - 16, r * 2 + 16, r * 2 + 24);
      if (uf > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r - 3.5, 0, TAU);
        ctx.clip();
        const fh = (r * 2 - 7) * uf;
        const wave = Math.sin(t * 3) * 1.5;
        ctx.fillStyle = full ? INK : inkA(0.82);
        ctx.beginPath();
        ctx.moveTo(-r, r);
        ctx.lineTo(-r, r - fh - wave);
        ctx.quadraticCurveTo(0, r - fh + wave * 2, r, r - fh - wave);
        ctx.lineTo(r, r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = full ? VERM : PAPER_SHADE;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = `${full ? 19 : 15}px ${FONT_CN}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = full ? PAPER : INK;
      ctx.fillText('敲', 0, 1);
      ctx.restore();
      if (full) {
        brushStroke(ctx, [[gx + r + 4, gy - r - 8], [gx + r * 0.6, gy - r * 0.4]], 4, { seed: 31, dry: 0.2, taperIn: 0.05, taperOut: 0.1 });
        ctx.fillStyle = VERM;
        ctx.beginPath();
        ctx.arc(gx + r * 0.55, gy - r * 0.35, 4.5, 0, TAU);
        ctx.fill();
      }

      /* ---------- 右下内侧：踏罡步触控圆印（含冷却弧与就绪金环，可与左手摇杆并行点按） ---------- */
      const dr = 21;
      const dx = gx - r - dr - 12;
      const dy = gy + 11;
      dashRect = { x: dx - dr - 6, y: dy - dr - 6, w: dr * 2 + 12, h: dr * 2 + 12 };
      const dashCd = Math.max(0, p.dashCd || 0);
      const dashMax = Math.max(0.1, p.dashMaxCd || 3.4);
      const dashReady = dashCd <= 0.01 && !p.downed;
      const dashFrac = dashReady ? 1 : Math.max(0, Math.min(1, 1 - dashCd / dashMax));
      ctx.save();
      ctx.translate(dx, dy);
      if (p.dashT > 0) ctx.scale(0.92, 0.92);
      if (dashReady) {
        const dp = 0.5 + 0.5 * Math.sin(t * 4.5);
        ctx.strokeStyle = lanternA(0.35 + dp * 0.3);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, dr + 2.5, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = dashReady ? PAPER : PAPER_SHADE;
      ctx.beginPath();
      ctx.arc(0, 0, dr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = dashReady ? INK : inkA(0.42);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, dr, 0, TAU);
      ctx.stroke();
      if (!dashReady) {
        ctx.strokeStyle = VERM;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, dr - 2.5, -Math.PI / 2, -Math.PI / 2 + TAU * dashFrac);
        ctx.stroke();
      } else {
        ctx.strokeStyle = VERM;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, dr - 3.5, 0, TAU);
        ctx.stroke();
      }
      ctx.font = `14px ${FONT_CN}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = dashReady ? VERM : inkA(0.55);
      ctx.fillText('步', 0, 0.5);
      ctx.restore();
    },
  };
}
