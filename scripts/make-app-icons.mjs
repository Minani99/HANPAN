#!/usr/bin/env node
/**
 * PWA 아이콘 만들기 — 홈 화면 설치용(public/manifest.webmanifest, index.html의 apple-touch-icon).
 *
 *   node scripts/make-app-icons.mjs
 *
 * - public/favicon.svg와 같은 인상: 잉크(#191B1E) 바탕에 흰 "H."(Arial 900 — 헤더 워드마크 "HANPAN."과 같은 글꼴).
 *   직접 그린 도형과 시스템 글꼴만 쓴다(외부 이미지·글꼴 파일 없음). 새 의존성 없이 이미 설치된 Playwright Chromium의
 *   canvas로 그려 PNG로 저장한다. 글꼴은 이 PC의 Arial을 쓰므로 다른 OS에서 다시 만들면 글자 모양이 조금 다를 수 있다.
 * - 결과(public/icons/, 덮어씀):
 *   - icon-192.png·icon-512.png (purpose any): 파비콘처럼 모서리가 둥근 정사각형(반지름 22%), 모서리 밖은 투명.
 *   - icon-maskable-512.png (purpose maskable): 바탕을 끝까지 채우고 "H."를 가운데 80% 안전 영역(지름 80% 원) 안에 작게.
 *   - apple-touch-icon.png (180): 투명 없이 바탕을 끝까지 채운다(iOS가 모서리를 직접 둥글게 깎는다).
 * - 글자는 실제 잉크 경계(measureText의 actualBoundingBox)로 가운데에 맞춘다. 같은 PC에서 다시 실행하면 같은 파일이 나온다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(PROJECT_ROOT, 'public', 'icons');

const INK = '#191B1E';
const MARK = '#FFFFFF';
const FONT_FAMILY = 'Arial, Helvetica, sans-serif';

/**
 * name: 파일 이름, size: 픽셀, radius: 모서리 반지름(크기 대비, 0이면 끝까지 채움),
 * fontScale: 글자 크기(크기 대비 — 파비콘은 17/32 ≈ 0.53), opaque: 투명 없음
 */
const ICONS = [
  { name: 'icon-192.png', size: 192, radius: 0.22, fontScale: 0.53, opaque: false },
  { name: 'icon-512.png', size: 512, radius: 0.22, fontScale: 0.53, opaque: false },
  { name: 'icon-maskable-512.png', size: 512, radius: 0, fontScale: 0.4, opaque: true },
  { name: 'apple-touch-icon.png', size: 180, radius: 0, fontScale: 0.5, opaque: true },
];

/* global OffscreenCanvas -- 아래 함수는 Node가 아니라 Chromium 페이지 안에서 실행된다(page.evaluate) */
/** 브라우저에서 실행: 바탕(둥근 정사각형 또는 꽉 찬 정사각형) + 가운데 "H." → PNG(base64)와 글자 경계 */
async function drawIconInPage({ size, radius, fontScale, opaque, ink, mark, fontFamily }) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { alpha: !opaque });
  ctx.fillStyle = ink;
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, size * radius);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, size, size);
  }

  const fontSize = Math.round(size * fontScale);
  ctx.font = `900 ${fontSize}px ${fontFamily}`;
  // 파비콘의 letter-spacing -1(글자 크기 17 기준)과 같은 비율
  ctx.letterSpacing = `${(-fontSize / 17).toFixed(2)}px`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const text = 'H.';
  const metrics = ctx.measureText(text);
  const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
  const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  const x = Math.round((size - inkWidth) / 2 + metrics.actualBoundingBoxLeft);
  const y = Math.round((size - inkHeight) / 2 + metrics.actualBoundingBoxAscent);
  ctx.fillStyle = mark;
  ctx.fillText(text, x, y);

  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return {
    base64: btoa(binary),
    box: { left: x - metrics.actualBoundingBoxLeft, top: y - metrics.actualBoundingBoxAscent, width: inkWidth, height: inkHeight },
  };
}

/** 글자 경계의 네 모서리가 가운데 지름 80% 원(maskable 안전 영역) 안에 있는지 */
function insideSafeZone(box, size) {
  const center = size / 2;
  const limit = size * 0.4;
  const corners = [
    [box.left, box.top],
    [box.left + box.width, box.top],
    [box.left, box.top + box.height],
    [box.left + box.width, box.top + box.height],
  ];
  return corners.every(([cx, cy]) => Math.hypot(cx - center, cy - center) <= limit);
}

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('about:blank');
  for (const icon of ICONS) {
    const result = await page.evaluate(drawIconInPage, { ...icon, ink: INK, mark: MARK, fontFamily: FONT_FAMILY });
    const output = Buffer.from(result.base64, 'base64');
    const file = join(OUT_DIR, icon.name);
    writeFileSync(file, output);
    const box = result.box;
    const safe = icon.name.includes('maskable') ? (insideSafeZone(box, icon.size) ? ' · 안전 영역 안' : ' · 안전 영역 밖!') : '';
    console.log(
      `[app-icons] ${relative(PROJECT_ROOT, file).replace(/\\/g, '/')}  ${icon.size}×${icon.size} ${output.length}B` +
        `  글자 ${Math.round(box.width)}×${Math.round(box.height)}${safe}`,
    );
    if (safe.endsWith('!')) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
