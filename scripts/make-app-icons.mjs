#!/usr/bin/env node
/**
 * 앱 아이콘 만들기 — 홈 화면 설치용 PNG 4개(public/icons/)와 파비콘(public/favicon.svg).
 *
 *   node scripts/make-app-icons.mjs
 *
 * - 디자인 "H + 포인트 점"(2026-12-04 선택): 잉크 바탕에 도형으로 그린 흰 H, 오른쪽 아래에 브랜드 점.
 *   글꼴을 쓰지 않으므로 어느 OS에서 다시 만들어도 같은 모양이다. 색은 src/styles/index.css의 --color-ink·--color-brand-dot을 읽는다.
 * - 기준 도형은 100×100 시안 좌표(MARK, 시안 SVG 값 그대로). H와 점을 합친 덩어리의 가운데가 정가운데에 오도록 옮긴 뒤
 *   크기에 맞춰 늘린다. 사각형 가장자리는 픽셀 격자에 맞춰(반올림) 작은 크기에서도 흐려지지 않게 한다.
 * - 결과(덮어씀):
 *   - icons/icon-192.png·icon-512.png (purpose any): 모서리가 둥근 정사각형(반지름 22%), 모서리 밖은 투명.
 *   - icons/icon-maskable-512.png (purpose maskable): 바탕을 끝까지 채우고 마크를 80%로 줄여 가운데 안전 영역(지름 80% 원) 안에.
 *   - icons/apple-touch-icon.png (180): 투명 없이 바탕을 끝까지 채운다(iOS가 모서리를 직접 둥글게 깎는다).
 *   - favicon.svg: 같은 도형을 32×32 좌표로. 사각형은 2단위(16px로 줄였을 때 1픽셀) 격자에 맞춰 16·32px에서 H가 뭉개지지 않게.
 * - PNG는 새 의존성 없이 이미 설치된 Playwright Chromium의 canvas로 그린다. 같은 입력이면 같은 파일이 나온다.
 * - 아이콘을 바꾸면 아이콘 주소의 ?v=N(manifest.webmanifest·index.html·public/sw.js PRECACHE_URLS)과 sw.js의 VERSION을 함께 올린다.
 *   서비스 워커가 주소 단위로 미리 받아 두므로(/icons/*는 1시간 캐시) 주소가 같으면 기기에 예전 아이콘이 남는다(README "PWA(홈 화면 설치)", check:dist 8번이 세 곳을 비교).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(PROJECT_ROOT, 'public');
const OUT_DIR = join(PUBLIC_DIR, 'icons');
const THEME_CSS = readFileSync(join(PROJECT_ROOT, 'src', 'styles', 'index.css'), 'utf8');

/** src/styles/index.css의 색 토큰(#rrggbb) */
function themeColor(name) {
  const value = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(THEME_CSS)?.[1];
  if (!value) throw new Error(`src/styles/index.css에 --color-${name}(#rrggbb)가 없습니다.`);
  return value.toLowerCase();
}

const INK = themeColor('ink');
const WHITE = '#ffffff';
const DOT = themeColor('brand-dot');

/** 기준 시안(100×100) — 바탕 모서리 반지름과 H 세 막대·점 */
const BASE = 100;
const BACKGROUND_RADIUS = 22;
const MARK = [
  { type: 'rect', x: 25, y: 26, width: 12, height: 48, radius: 2, fill: WHITE },
  { type: 'rect', x: 55, y: 26, width: 12, height: 48, radius: 2, fill: WHITE },
  { type: 'rect', x: 25, y: 44, width: 42, height: 11, radius: 2, fill: WHITE },
  { type: 'circle', cx: 79, cy: 68, r: 7, fill: DOT },
];

/**
 * name: 파일 이름, size: 픽셀, rounded: 바탕을 둥근 정사각형으로(아니면 끝까지 채움),
 * markScale: 마크 크기(시안 대비), opaque: 투명 없음, maskable: 안전 영역 검사
 */
const ICONS = [
  { name: 'icon-192.png', size: 192, rounded: true, markScale: 1, opaque: false },
  { name: 'icon-512.png', size: 512, rounded: true, markScale: 1, opaque: false },
  { name: 'icon-maskable-512.png', size: 512, rounded: false, markScale: 0.8, opaque: true, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, rounded: false, markScale: 1, opaque: true },
];

/** 도형의 경계 상자 */
function boundsOf(shapes) {
  const boxes = shapes.map((shape) =>
    shape.type === 'rect'
      ? [shape.x, shape.y, shape.x + shape.width, shape.y + shape.height]
      : [shape.cx - shape.r, shape.cy - shape.r, shape.cx + shape.r, shape.cy + shape.r],
  );
  return {
    left: Math.min(...boxes.map((box) => box[0])),
    top: Math.min(...boxes.map((box) => box[1])),
    right: Math.max(...boxes.map((box) => box[2])),
    bottom: Math.max(...boxes.map((box) => box[3])),
  };
}

const snap = (value, grid) => Math.round(value / grid) * grid;

/**
 * 시안 좌표 → size 크기 좌표. 덩어리(H + 점) 가운데를 정가운데로 옮기고 markScale만큼 줄인다.
 * 사각형 가장자리는 grid 단위로, 원은 fine 단위로 맞춘다.
 */
function layoutMark({ size, markScale, grid, fine }) {
  const bounds = boundsOf(MARK);
  const centerX = (bounds.left + bounds.right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  const k = (size / BASE) * markScale;
  const toX = (x) => (x - centerX) * k + size / 2;
  const toY = (y) => (y - centerY) * k + size / 2;
  return MARK.map((shape) => {
    if (shape.type === 'rect') {
      const left = snap(toX(shape.x), grid);
      const top = snap(toY(shape.y), grid);
      return {
        ...shape,
        x: left,
        y: top,
        width: snap(toX(shape.x + shape.width), grid) - left,
        height: snap(toY(shape.y + shape.height), grid) - top,
        radius: snap(shape.radius * k, 0.01),
      };
    }
    return { ...shape, cx: snap(toX(shape.cx), fine), cy: snap(toY(shape.cy), fine), r: snap(shape.r * k, fine) };
  });
}

/** 경계 상자의 네 모서리가 가운데 지름 80% 원(maskable 안전 영역) 안에 있는지 */
function insideSafeZone(box, size) {
  const center = size / 2;
  const limit = size * 0.4;
  const corners = [
    [box.left, box.top],
    [box.right, box.top],
    [box.left, box.bottom],
    [box.right, box.bottom],
  ];
  return corners.every(([x, y]) => Math.hypot(x - center, y - center) <= limit);
}

/** 소수 둘째 자리까지, 뒤의 0은 뺀다(SVG 속성 값) */
const num = (value) => String(Math.round(value * 100) / 100);

function faviconSvg() {
  const size = 32;
  const parts = [`<rect width="${size}" height="${size}" rx="${num((size * BACKGROUND_RADIUS) / BASE)}" fill="${INK}"/>`];
  for (const shape of layoutMark({ size, markScale: 1, grid: 2, fine: 0.25 })) {
    parts.push(
      shape.type === 'rect'
        ? `<rect x="${num(shape.x)}" y="${num(shape.y)}" width="${num(shape.width)}" height="${num(shape.height)}" rx="${num(shape.radius)}" fill="${shape.fill}"/>`
        : `<circle cx="${num(shape.cx)}" cy="${num(shape.cy)}" r="${num(shape.r)}" fill="${shape.fill}"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${parts.join('')}</svg>\n`;
}

/* global OffscreenCanvas -- 아래 함수는 Node가 아니라 Chromium 페이지 안에서 실행된다(page.evaluate) */
/** 브라우저에서 실행: 바탕(둥근 정사각형 또는 꽉 찬 정사각형) + 마크 도형 → PNG(base64) */
async function drawIconInPage({ size, backgroundRadius, opaque, ink, shapes }) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { alpha: !opaque });
  ctx.fillStyle = ink;
  if (backgroundRadius > 0) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, backgroundRadius);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, size, size);
  }
  for (const shape of shapes) {
    ctx.fillStyle = shape.fill;
    ctx.beginPath();
    if (shape.type === 'rect') ctx.roundRect(shape.x, shape.y, shape.width, shape.height, shape.radius);
    else ctx.arc(shape.cx, shape.cy, shape.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const projectPath = (file) => relative(PROJECT_ROOT, file).replace(/\\/g, '/');

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('about:blank');
  for (const icon of ICONS) {
    const shapes = layoutMark({ size: icon.size, markScale: icon.markScale, grid: 1, fine: 0.01 });
    const base64 = await page.evaluate(drawIconInPage, {
      size: icon.size,
      backgroundRadius: icon.rounded ? (icon.size * BACKGROUND_RADIUS) / BASE : 0,
      opaque: icon.opaque,
      ink: INK,
      shapes,
    });
    const output = Buffer.from(base64, 'base64');
    const file = join(OUT_DIR, icon.name);
    writeFileSync(file, output);
    const box = boundsOf(shapes);
    const safe = icon.maskable ? (insideSafeZone(box, icon.size) ? ' · 안전 영역 안' : ' · 안전 영역 밖!') : '';
    console.log(
      `[app-icons] ${projectPath(file)}  ${icon.size}×${icon.size} ${output.length}B` +
        `  마크 ${Math.round(box.right - box.left)}×${Math.round(box.bottom - box.top)}${safe}`,
    );
    if (safe.endsWith('!')) process.exitCode = 1;
  }
} finally {
  await browser.close();
}

const favicon = join(PUBLIC_DIR, 'favicon.svg');
const svg = faviconSvg();
writeFileSync(favicon, svg);
console.log(`[app-icons] ${projectPath(favicon)}  32×32 ${Buffer.byteLength(svg)}B`);
