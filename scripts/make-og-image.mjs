#!/usr/bin/env node
/**
 * 링크 미리보기 그림 만들기 — public/og-image.png(1200×630, index.html의 og:image).
 *
 *   node scripts/make-app-icons.mjs   # (아이콘을 바꿨다면 먼저) public/icons/icon-512.png
 *   node scripts/make-og-image.mjs
 *
 * - 흰 바탕 왼쪽에 워드마크 "HANPAN."(마침표만 --color-brand-dot)과 "대전 보드게임 모임", 보조 문구, 오른쪽에 앱 아이콘
 *   (public/icons/icon-512.png를 그대로 줄여 씀 — 아이콘 모양의 기준은 scripts/make-app-icons.mjs 하나).
 *   색은 src/styles/index.css의 --color-ink·--color-muted·--color-brand-dot을 읽는다. 히어로 사진은 넣지 않는다(작은 크기에서
 *   글자가 묻히고 파일이 커진다).
 * - 새 의존성 없이 이미 설치된 Playwright Chromium의 canvas로 그린다. 글꼴은 이 PC의 시스템 글꼴이다
 *   (워드마크는 앱과 같은 Arial 계열, 한글은 Malgun Gothic → Apple SD Gothic Neo → Noto Sans KR 순). 다른 OS에서 다시 만들면
 *   글자 모양이 조금 다를 수 있어 결과 PNG를 저장소에 넣는다. 원격 글꼴(SUIT)은 받지 않는다.
 * - 글자가 아이콘과 겹치거나 그림 밖으로 나가면 실패(exit 1).
 * - 그림을 바꾸면 index.html의 og:image 주소 ?v=N을 올린다(/og-image.png는 1시간 캐시 — scripts/lib/security-headers.mjs).
 *   카카오톡 등은 미리보기를 따로 캐시하므로 바로 바뀌지 않을 수 있다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const THEME_CSS = readFileSync(join(PROJECT_ROOT, 'src', 'styles', 'index.css'), 'utf8');
const ICON_FILE = join(PROJECT_ROOT, 'public', 'icons', 'icon-512.png');
const OUT_FILE = join(PROJECT_ROOT, 'public', 'og-image.png');

/** src/styles/index.css의 색 토큰(#rrggbb) */
function themeColor(name) {
  const value = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(THEME_CSS)?.[1];
  if (!value) throw new Error(`src/styles/index.css에 --color-${name}(#rrggbb)가 없습니다.`);
  return value.toLowerCase();
}

const WIDTH = 1200;
const HEIGHT = 630;
const PADDING_X = 88;
const ICON_SIZE = 296;
/** 글자와 아이콘 사이 최소 간격 */
const GAP = 40;
const KOREAN_FONT = "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
const BRAND_FONT = "Arial, 'Helvetica Neue', Helvetica, sans-serif"; // --font-brand와 같은 순서

const SPEC = {
  width: WIDTH,
  height: HEIGHT,
  background: themeColor('surface'),
  icon: { x: WIDTH - PADDING_X - ICON_SIZE, y: (HEIGHT - ICON_SIZE) / 2, size: ICON_SIZE },
  lines: [
    // 워드마크: 앱 헤더처럼 font-black·tracking-tight(-0.025em)
    { kind: 'wordmark', text: 'HANPAN', dot: '.', x: PADDING_X, baseline: 276, font: `900 128px ${BRAND_FONT}`, letterSpacing: '-3.2px', color: themeColor('ink'), dotColor: themeColor('brand-dot') },
    { kind: 'text', text: '대전 보드게임 모임', x: PADDING_X, baseline: 376, font: `700 64px ${KOREAN_FONT}`, letterSpacing: '-1px', color: themeColor('ink') },
    { kind: 'text', text: '날짜·지역·게임 유형별로 모임을 찾아보세요', x: PADDING_X, baseline: 438, font: `400 32px ${KOREAN_FONT}`, letterSpacing: '0px', color: themeColor('muted') },
  ],
};

/* global OffscreenCanvas, createImageBitmap -- 아래 함수는 Node가 아니라 Chromium 페이지 안에서 실행된다(page.evaluate) */
/** 브라우저에서 실행: 흰 바탕 + 글자 + 아이콘 → { png(base64), 글자 오른쪽 끝·위아래 끝 } */
async function drawOgImageInPage({ spec, iconBase64 }) {
  const canvas = new OffscreenCanvas(spec.width, spec.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = spec.background;
  ctx.fillRect(0, 0, spec.width, spec.height);

  const iconBlob = await (await fetch(`data:image/png;base64,${iconBase64}`)).blob();
  const icon = await createImageBitmap(iconBlob);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(icon, spec.icon.x, spec.icon.y, spec.icon.size, spec.icon.size);

  ctx.textBaseline = 'alphabetic';
  const extents = [];
  for (const line of spec.lines) {
    ctx.font = line.font;
    ctx.letterSpacing = line.letterSpacing;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, line.x, line.baseline);
    const metrics = ctx.measureText(line.text);
    let right = line.x + metrics.width;
    if (line.kind === 'wordmark') {
      ctx.fillStyle = line.dotColor;
      ctx.fillText(line.dot, right, line.baseline);
      right += ctx.measureText(line.dot).width;
    }
    extents.push({ text: line.text, right, top: line.baseline - metrics.actualBoundingBoxAscent, bottom: line.baseline + metrics.actualBoundingBoxDescent });
  }

  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { png: btoa(binary), extents };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('about:blank');
  const { png, extents } = await page.evaluate(drawOgImageInPage, { spec: SPEC, iconBase64: readFileSync(ICON_FILE).toString('base64') });
  const output = Buffer.from(png, 'base64');
  writeFileSync(OUT_FILE, output);
  console.log(`[og-image] ${relative(PROJECT_ROOT, OUT_FILE).replace(/\\/g, '/')}  ${WIDTH}×${HEIGHT} ${output.length}B`);
  const limit = SPEC.icon.x - GAP;
  for (const extent of extents) {
    const fits = extent.right <= limit && extent.top >= 0 && extent.bottom <= HEIGHT;
    console.log(`  - "${extent.text}" 오른쪽 끝 ${Math.round(extent.right)}px(한계 ${limit}px), 위 ${Math.round(extent.top)}·아래 ${Math.round(extent.bottom)}px${fits ? '' : ' — 넘침!'}`);
    if (!fits) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
