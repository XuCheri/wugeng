#!/usr/bin/env node
// 录制《五更天》18 秒全程实机核心战斗录屏（720×1280, 24fps, H.264 MP4）与 6 张 1080×1920 商店实机截图。
// 严格满足 TapTap 实机录屏审核要求：
//   1. 00:00 即处于核心战斗画面，全程 17/18 秒均为连续走位、踏罡瞬闪、神兵开光齐射与更锣大招战斗（绝不出现死亡/结算停留）
//   2. 无额外配音、无外加字幕、无画中画与设备边框

import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = 8794;
const CHROME = process.env.CHROME_PATH
  || (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome');
const STORE_DIR = path.join(ROOT, 'store');
const FRAMES_DIR = process.env.FRAMES_DIR || path.join(os.tmpdir(), 'wugeng_demo_frames');

fs.mkdirSync(STORE_DIR, { recursive: true });
fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });

function startServer(port) {
  const proc = spawn('/Library/Developer/CommandLineTools/usr/bin/python3', ['-m', 'http.server', String(port)], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  return new Promise((resolve) => setTimeout(() => resolve(proc), 700));
}

function encodeFramesToMp4(framesDir, totalFrames, fps, outMp4) {
  const ffmpegCandidates = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'];
  const ffmpegBin = ffmpegCandidates.find((p) => fs.existsSync(p));
  if (ffmpegBin) {
    execFileSync(ffmpegBin, [
      '-y',
      '-framerate', String(fps),
      '-i', path.join(framesDir, 'f_%04d.jpg'),
      '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-shortest',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '96k',
      '-movflags', '+faststart',
      outMp4,
    ], { stdio: 'inherit' });
    return;
  }

  // macOS 原生 AVFoundation H.264 MP4 硬件编码兜底
  const swiftScript = path.join(framesDir, 'encode.swift');
  fs.writeFileSync(swiftScript, `
import Foundation
import AVFoundation
import CoreGraphics
import ImageIO

let framesDir = CommandLine.arguments[1]
let totalFrames = Int(CommandLine.arguments[2])!
let fps = Int32(CommandLine.arguments[3])!
let outPath = CommandLine.arguments[4]
let outURL = URL(fileURLWithPath: outPath)
try? FileManager.default.removeItem(at: outURL)

let width = 720
let height = 1280

let writer = try AVAssetWriter(outputURL: outURL, fileType: .mp4)
let videoSettings: [String: Any] = [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: width,
  AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: 3_200_000,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
  ]
]
let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
videoInput.expectsMediaDataInRealTime = false

let attrs: [String: Any] = [
  kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32ARGB),
  kCVPixelBufferWidthKey as String: width,
  kCVPixelBufferHeightKey as String: height
]
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoInput, sourcePixelBufferAttributes: attrs)
writer.add(videoInput)
writer.startWriting()
writer.startSession(atSourceTime: .zero)

let colorSpace = CGColorSpaceCreateDeviceRGB()

for i in 0..<totalFrames {
  while !videoInput.isReadyForMoreMediaData {
    Thread.sleep(forTimeInterval: 0.002)
  }
  let name = String(format: "f_%04d.jpg", i)
  let imgURL = URL(fileURLWithPath: framesDir).appendingPathComponent(name)
  guard let src = CGImageSourceCreateWithURL(imgURL as CFURL, nil),
        let cgImg = CGImageSourceCreateImageAtIndex(src, 0, nil),
        let pool = adaptor.pixelBufferPool else {
    fatalError("Failed loading frame \\(name)")
  }
  var pbOut: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pbOut)
  guard let pb = pbOut else { fatalError("No pixel buffer") }
  CVPixelBufferLockBaseAddress(pb, [])
  if let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(pb),
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(pb),
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue
  ) {
    ctx.draw(cgImg, in: CGRect(x: 0, y: 0, width: width, height: height))
  }
  CVPixelBufferUnlockBaseAddress(pb, [])
  let pts = CMTime(value: CMTimeValue(i), timescale: fps)
  adaptor.append(pb, withPresentationTime: pts)
}

videoInput.markAsFinished()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()
if writer.status != .completed {
  fatalError("AVAssetWriter failed: \\(String(describing: writer.error))")
}
`);
  execFileSync('/Library/Developer/CommandLineTools/usr/bin/swift', [
    swiftScript,
    framesDir,
    String(totalFrames),
    String(fps),
    outMp4,
  ], { stdio: 'inherit' });
}

const server = await startServer(PORT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

try {
  // 1) 生成 6 张 1080×1920（360×640 @ dpr=3）最新玄漆朱印 UI + 实机战斗商店截图
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/index.html?skipIntro=1`);
    await page.waitForSelector('.screen--title');
    await page.evaluate(() => document.fonts.ready);
    await page.click('text=开始守夜');
    await page.waitForSelector('.screen--hub');
    await page.evaluate(() => {
      const s = window.__wugeng.save;
      s.coins = 1680;
      s.stats.runs = 12;
      s.stats.clears = 5;
      s.unlockedHeroes = ['zhou', 'mian', 'daotong', 'yinyang', 'nuoxi'];
      s.mapsUnlocked = ['qingshi', 'hedeng'];
      s.nightUnlocked = 3;
      s.selectedNight = 1;
      s.codex.weapons = ['gong', 'lantern', 'talisman', 'brush', 'coinsword', 'paperman', 'compass', 'nuo_drum', 'suohun_chain'];
      s.codex.evolutions = ['gong', 'lantern', 'talisman', 'coinsword'];
      s.codex.relics = ['clapper', 'censer', 'bagua', 'cinnabar', 'inkstone', 'soulwick'];
      s.codex.enemies = { paperkid: 620, shade: 410, lanternghost: 280, weasel: 145, suona: 72, horse: 5, umbrella: 3 };
      s.coach.seen = { firstLevelUp: true, firstChest: true, firstUltReady: true, firstEvolve: true, firstElite: true };
      window.__wugeng.showHub();
    });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-1-hub.png') });

    // 图鉴
    await page.click('.hub-nav .btn:nth-child(2)');
    await page.waitForSelector('.codex-scroll');
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-5-codex.png') });
    await page.click('[data-action="close-codex"]');
    await page.waitForTimeout(200);

    // 进局拍战斗、择签横牌、暂停行囊与夜主战
    await page.click('text=出门打更');
    await page.waitForTimeout(300);
    await page.evaluate(async () => {
      document.querySelector('.run-hint')?.remove();
      const { addOrUpgradeWeapon } = await import('./src/sim/weapons.js');
      const { addOrUpgradeRelic } = await import('./src/sim/relics.js');
      const { recomputeMods } = await import('./src/sim/player.js');
      const r = window.__wugeng.game.run;
      r.watch = 2;
      r.time = 175;
      r.stats.kills = 328;
      r.stats.combo = 46;
      r.stats.comboT = 2.4;
      for (let i = 0; i < 4; i++) addOrUpgradeWeapon(r, 'gong');
      r.weapons[0].evolved = true;
      for (let i = 0; i < 4; i++) addOrUpgradeWeapon(r, 'talisman');
      for (let i = 0; i < 3; i++) addOrUpgradeWeapon(r, 'lantern');
      for (let i = 0; i < 3; i++) addOrUpgradeWeapon(r, 'coinsword');
      addOrUpgradeRelic(r, 'clapper');
      addOrUpgradeRelic(r, 'cinnabar');
      addOrUpgradeRelic(r, 'censer');
      recomputeMods(r);
      r.player.level = 14;
      r.player.hp = r.player.maxHp;
      r.player.invulnT = 15;
    });
    await page.mouse.move(180, 500);
    await page.mouse.down();
    for (let i = 0; i < 24; i++) {
      await page.mouse.move(180 + Math.cos(i * 0.2) * 32, 500 + Math.sin(i * 0.2) * 24);
      await page.waitForTimeout(45);
    }
    await page.mouse.up();
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-2-combat-watch2.png') });

    // 暂停行囊
    await page.click('.pause-btn');
    await page.waitForSelector('.pause-loadout');
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-6-pause.png') });
    await page.click('text=接着守');
    await page.waitForTimeout(150);

    // 三选一玄漆横牌
    await page.evaluate(() => {
      const r = window.__wugeng.game.run;
      r.player.xp = r.player.xpNext + 1;
    });
    await page.waitForSelector('.qian');
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-3-levelup.png') });
    await page.click('.qian >> nth=0');
    await page.waitForTimeout(200);

    // 夜主激战
    await page.evaluate(() => {
      const r = window.__wugeng.game.run;
      r.watch = 3;
      r.time = 242;
      r._bossSpawned = { horse: false, umbrella: false, youshen: false };
      r.player.invulnT = 15;
    });
    await page.waitForFunction(() => Boolean(window.__wugeng.game.run.boss));
    await page.waitForTimeout(1650); // 等名帖淡出后截干净的 Boss 血条与弹幕激战
    await page.screenshot({ path: path.join(STORE_DIR, 'shot-4-boss.png') });
    await ctx.close();
  }

  // 2) 录制 18.0 秒 720×1280 (360×640 @ dpr=2, 24fps = 432 帧) 全程高燃战斗实机录屏
  {
    const FPS = 24;
    const TOTAL_FRAMES = FPS * 18; // 432 帧 = 18.0s
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/index.html?skipIntro=1`);
    await page.waitForSelector('.screen--title');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {
      const s = window.__wugeng.save;
      s.coach.seen = { firstLevelUp: true, firstChest: true, firstUltReady: true, firstEvolve: true, firstElite: true };
    });
    await page.click('text=开始守夜');
    await page.click('text=出门打更');

    // 预热 1.2 秒直接切入三更丰富开光构筑战团，确保第 0 帧即满屏刀光墨影激战
    await page.evaluate(async () => {
      document.querySelector('.run-hint')?.remove();
      document.querySelector('.screen-veil')?.remove();
      const { addOrUpgradeWeapon } = await import('./src/sim/weapons.js');
      const { addOrUpgradeRelic } = await import('./src/sim/relics.js');
      const { recomputeMods } = await import('./src/sim/player.js');
      const r = window.__wugeng.game.run;
      r.time = 188;
      r.watch = 2;
      for (let i = 0; i < 5; i++) addOrUpgradeWeapon(r, 'gong');
      r.weapons[0].evolved = true;
      for (let i = 0; i < 5; i++) addOrUpgradeWeapon(r, 'talisman');
      r.weapons[1].evolved = true;
      for (let i = 0; i < 4; i++) addOrUpgradeWeapon(r, 'lantern');
      for (let i = 0; i < 3; i++) addOrUpgradeWeapon(r, 'brush');
      for (let i = 0; i < 3; i++) addOrUpgradeWeapon(r, 'coinsword');
      addOrUpgradeRelic(r, 'clapper');
      addOrUpgradeRelic(r, 'cinnabar');
      addOrUpgradeRelic(r, 'censer');
      recomputeMods(r);
      r.player.level = 16;
      r.player.hp = r.player.maxHp;
      r.player.invulnT = 999;
    });

    await page.mouse.move(180, 505);
    await page.mouse.down();
    for (let warm = 0; warm < 20; warm++) {
      await page.mouse.move(180 + Math.cos(warm * 0.2) * 30, 505 + Math.sin(warm * 0.2) * 20);
      await page.waitForTimeout(35);
    }

    let levelupShown = false;
    let overlayFrames = 0;

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      // 每帧锁定气血与经验阈值：仅在第 288 帧（12.0s）允许一次 1 秒快速择签演示，其余 17 秒 100% 纯战斗！
      await page.evaluate(({ frameIdx, allowLevel }) => {
        const r = window.__wugeng.game?.run;
        if (!r || !r.player) return;
        r.player.hp = Math.max(Math.round(r.player.maxHp * 0.85), r.player.hp);
        r.player.invulnT = 99;
        // 清理脚下供盒，防止战斗录屏中途误弹供盒打断
        if (Array.isArray(r.pickups)) {
          for (let i = r.pickups.length - 1; i >= 0; i--) {
            if (r.pickups[i]?.kind === 'chest') r.pickups.splice(i, 1);
          }
        }
        if (frameIdx === 288 && allowLevel && r.status === 'playing') {
          r.player.xp = r.player.xpNext + 1;
        } else if (r.status === 'playing' && r.player.xp >= r.player.xpNext - 2) {
          r.player.xp = Math.floor(r.player.xpNext * 0.72);
        }
      }, { frameIdx: f, allowLevel: !levelupShown });

      const ov = await page.evaluate(() => window.__wugeng.overlay);
      if (ov === 'levelup') {
        levelupShown = true;
        overlayFrames++;
        if (overlayFrames >= 22) {
          await page.mouse.up();
          await page.click('.qian >> nth=0');
          await page.mouse.move(180, 505);
          await page.mouse.down();
          overlayFrames = 0;
        }
      } else if (ov) {
        // 兜底瞬关任何意外覆盖层
        await page.mouse.up();
        await page.evaluate(() => {
          document.querySelector('[data-action="confirm-chest"], [data-action="dismiss-shrine"], .veil .btn')?.click();
        });
        await page.mouse.move(180, 505);
        await page.mouse.down();
      } else {
        const a = f * 0.075;
        await page.mouse.move(180 + Math.cos(a) * 38, 505 + Math.sin(a * 1.7) * 28);
        // 演示踏罡瞬闪与更锣绝技清屏高潮
        if (f === 84 || f === 204 || f === 376) {
          await page.keyboard.press('Shift');
        }
        if (f === 144 || f === 332) {
          await page.evaluate(() => {
            const r = window.__wugeng.game?.run;
            if (r?.player) r.player.ult = r.player.ultMax;
          });
          await page.keyboard.press('Space');
        }
      }

      await page.waitForTimeout(28);
      const fp = path.join(FRAMES_DIR, `f_${String(f).padStart(4, '0')}.jpg`);
      await page.screenshot({ path: fp, type: 'jpeg', quality: 90 });
    }

    await page.mouse.up();
    await ctx.close();

    const outMp4 = path.join(STORE_DIR, 'gameplay-demo.mp4');
    encodeFramesToMp4(FRAMES_DIR, TOTAL_FRAMES, FPS, outMp4);
    console.log('Recorded video:', outMp4, fs.statSync(outMp4).size, 'bytes');
  }
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
}
