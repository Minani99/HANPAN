#!/usr/bin/env node
/**
 * 장르별 썸네일 만들기 — 사진이 없는 모임의 목록·상세 썸네일(src/components/meeting/CategoryThumbnail.tsx).
 *
 *   node scripts/make-category-thumbs.mjs <원본 폴더> [--width 480] [--height 320] [--quality 0.8] [--min-quality 0.75] [--max-kb 40]
 *
 * - 원본 폴더에서 장르 id 이름의 파일 6개만 읽는다({party,deduction,strategy,murder_mystery,mahjong_etc,holdem_social}
 *   .webp → .png → .jpg 순서로 찾음). 폴더의 다른 파일은 보지 않는다.
 * - 원본은 저장소 밖에 둔다(다운로드한 외부 파일). 이미지 데이터로만 다룬다: 시그니처(WebP·PNG·JPEG)와 크기를 확인하고,
 *   그 폴더에서는 아무것도 실행하지 않는다. 이 스크립트는 저장소 루트에서 실행하고 폴더 경로는 인자로만 넘긴다.
 * - 새 의존성 없이 이미 설치된 Playwright Chromium의 canvas로 줄인다: 가운데 기준으로 목표 비율(기본 3:2)에 맞게 자르고,
 *   절반씩 단계적으로 줄인 뒤(계단 현상 방지) 목표 크기로 그려 WebP로 인코딩한다. 장당 --max-kb를 넘으면 품질을 0.01씩
 *   낮춘다(--min-quality까지). 그래도 넘으면 경고만 한다.
 * - 결과: src/assets/categories/{id}.webp(덮어씀). 재인코딩이라 원본의 메타데이터(EXIF·XMP·C2PA 등)는 남지 않는다.
 * - 크기 근거: 표시 크기는 목록·상세 모두 데스크톱 183×105, 모바일 86×96(380px 이하 80×92). 2배 밀도에서
 *   object-cover로 잘라도 흐리지 않게 480×320 한 장을 쓴다(183×105의 2배 = 366×210, 86×96의 2배 높이 192).
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(PROJECT_ROOT, 'src', 'assets', 'categories');

// src/domain/categories.ts의 CATEGORY_IDS와 같은 순서. 장르가 늘면 함께 늘린다(단위 테스트가 6개 장르 모두 이미지가 있는지 확인).
const CATEGORY_IDS = ['party', 'deduction', 'strategy', 'murder_mystery', 'mahjong_etc', 'holdem_social'];
const EXTENSIONS = ['.webp', '.png', '.jpg'];
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

function fail(message) {
  console.error(`[category-thumbs] ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = { width: 480, height: 320, quality: 0.8, minQuality: 0.75, maxKb: 40 };
  const positional = [];
  const numeric = { '--width': 'width', '--height': 'height', '--quality': 'quality', '--min-quality': 'minQuality', '--max-kb': 'maxKb' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg in numeric) {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) fail(`${arg} 값이 올바르지 않습니다.`);
      options[numeric[arg]] = value;
      i += 1;
    } else if (arg.startsWith('--')) {
      fail(`모르는 옵션: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 1) fail('사용법: node scripts/make-category-thumbs.mjs <원본 폴더> [--width 480] [--height 320] [--quality 0.8] [--max-kb 40]');
  if (!Number.isInteger(options.width) || !Number.isInteger(options.height)) fail('--width·--height는 정수여야 합니다.');
  if (options.quality > 1 || options.minQuality > options.quality) fail('--quality는 1 이하, --min-quality는 --quality 이하여야 합니다.');
  return { sourceDir: resolve(positional[0]), ...options };
}

/** 파일 앞부분 시그니처로 형식을 정한다. 확장자는 믿지 않는다. */
function sniffMime(bytes) {
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

function findSource(sourceDir, id) {
  for (const ext of EXTENSIONS) {
    const file = join(sourceDir, `${id}${ext}`);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

/* global createImageBitmap, OffscreenCanvas -- 아래 함수는 Node가 아니라 Chromium 페이지 안에서 실행된다(page.evaluate) */
/** 브라우저(about:blank)에서 실행: 디코딩 → 가운데 자르기 → 단계적 축소 → WebP 인코딩(필요하면 품질을 낮춰 다시) */
async function resizeInPage({ base64, mime, width, height, quality, minQuality, maxBytes }) {
  const binary = atob(base64);
  const input = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) input[i] = binary.charCodeAt(i);
  const bitmap = await createImageBitmap(new Blob([input], { type: mime }));
  const source = { width: bitmap.width, height: bitmap.height };
  if (bitmap.width < width || bitmap.height < height) {
    return { error: `원본(${bitmap.width}×${bitmap.height})이 목표(${width}×${height})보다 작습니다.`, source };
  }

  const ratio = width / height;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (sw / sh > ratio) sw = Math.round(sh * ratio);
  else sh = Math.round(sw / ratio);
  const sx = Math.floor((bitmap.width - sw) / 2);
  const sy = Math.floor((bitmap.height - sh) / 2);

  const draw = (from, w, h, crop) => {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (crop) ctx.drawImage(from, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
    else ctx.drawImage(from, 0, 0, w, h);
    return canvas;
  };

  let current = draw(bitmap, sw, sh, { sx, sy, sw, sh });
  while (current.width / 2 >= width && current.height / 2 >= height) {
    current = draw(current, Math.round(current.width / 2), Math.round(current.height / 2));
  }
  const output = draw(current, width, height);
  bitmap.close();

  let q = quality;
  let blob = await output.convertToBlob({ type: 'image/webp', quality: q });
  while (blob.size > maxBytes && q - 0.01 >= minQuality - 1e-9) {
    q = Math.round((q - 0.01) * 100) / 100;
    blob = await output.convertToBlob({ type: 'image/webp', quality: q });
  }
  if (blob.type !== 'image/webp') return { error: `브라우저가 WebP로 인코딩하지 못했습니다(${blob.type}).`, source };

  const out = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < out.length; i += 0x8000) text += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return { base64: btoa(text), quality: q, source, crop: { sx, sy, sw, sh } };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!existsSync(options.sourceDir) || !statSync(options.sourceDir).isDirectory()) fail(`원본 폴더가 없습니다: ${options.sourceDir}`);

  const jobs = CATEGORY_IDS.map((id) => {
    const file = findSource(options.sourceDir, id);
    if (!file) fail(`원본이 없습니다: ${id}${EXTENSIONS.join('|')}`);
    const size = statSync(file).size;
    if (size > MAX_SOURCE_BYTES) fail(`${id}: 원본이 너무 큽니다(${size}바이트).`);
    const bytes = readFileSync(file);
    const mime = sniffMime(bytes);
    if (!mime) fail(`${id}: WebP·PNG·JPEG 시그니처가 아닙니다.`);
    return { id, bytes, mime };
  });

  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    const rows = [];
    for (const job of jobs) {
      const result = await page.evaluate(resizeInPage, {
        base64: job.bytes.toString('base64'),
        mime: job.mime,
        width: options.width,
        height: options.height,
        quality: options.quality,
        minQuality: options.minQuality,
        maxBytes: Math.round(options.maxKb * 1024),
      });
      if (result.error) fail(`${job.id}: ${result.error}`);
      const output = Buffer.from(result.base64, 'base64');
      const outFile = join(OUT_DIR, `${job.id}.webp`);
      writeFileSync(outFile, output);
      const over = output.length > options.maxKb * 1024;
      rows.push({
        id: job.id,
        source: `${result.source.width}×${result.source.height} ${job.mime.replace('image/', '')} ${job.bytes.length}B`,
        output: `${options.width}×${options.height} q${result.quality.toFixed(2)} ${output.length}B (${(output.length / 1024).toFixed(1)}KB)${over ? ' — 목표 초과' : ''}`,
        file: relative(PROJECT_ROOT, outFile).replace(/\\/g, '/'),
      });
      if (over) console.warn(`[category-thumbs] 경고: ${job.id}가 ${options.maxKb}KB를 넘습니다(최저 품질 ${options.minQuality}).`);
    }
    for (const row of rows) console.log(`[category-thumbs] ${row.file}  ← ${row.source}  → ${row.output}`);
  } finally {
    await browser.close();
  }
}

await main();
