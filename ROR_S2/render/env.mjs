// 글꼴 등록 + 그림·데이터 읽기 (Node 전용). 장면 코드는 src/ 에 있고 브라우저 미리보기와 같이 씁니다.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup, renderFrame } from '../src/scenes.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 글꼴 파일 → 장면 코드에서 쓰는 이름(src/core.js 의 FONT)
export const FONTS = [
  ['fonts/BlackHanSans-Regular.ttf', 'BlackHanSans'],
  ['fonts/Pretendard-ExtraBold.otf', 'PretendardXB'],
  ['fonts/Pretendard-Bold.otf', 'PretendardB'],
  ['fonts/Pretendard-Black.otf', 'PretendardBlack'],
  ['fonts/BarlowCondensed-ExtraBoldItalic.ttf', 'BarlowXBI'],
  ['fonts/BarlowCondensed-ExtraBold.ttf', 'BarlowXB'],
];

const json = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export async function loadEnv() {
  for (const [file, alias] of FONTS) {
    if (!GlobalFonts.registerFromPath(path.join(ROOT, file), alias)) throw new Error('font load failed: ' + file);
  }
  const timeline = json('data/timeline.json');
  const text = json('data/text.json');
  const anchors = json('data/anchors.json');
  const cardsMeta = json('data/cards.json');
  const poster = await loadImage(path.join(ROOT, 'source/poster.png'));
  const poses = {};
  for (const name of Object.keys(anchors.poses)) poses[name] = await loadImage(path.join(ROOT, 'poses', name + '.png'));
  // 블라인드 처리된 카드(cards/card_0N_blind.png). 없으면 카드 없이 렌더합니다.
  const cards = {};
  for (const c of cardsMeta.cards) {
    const p = path.join(ROOT, 'cards', c.file + '_blind.png');
    if (fs.existsSync(p)) cards[c.file] = await loadImage(p);
  }
  const env = {
    size: { W: timeline.width, H: timeline.height },
    timeline, text, anchors, cardsMeta, poster, poses, cards,
    createCanvas: (w, h) => createCanvas(w, h),
  };
  setup(env);
  env.renderFrame = (ctx, f) => renderFrame(ctx, f);
  return env;
}
