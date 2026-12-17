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
// 4K용 고해상도 사본이 있으면 그것을, 없으면 원본을 씀
const pick = (...cands) => cands.map(c => path.join(ROOT, c)).find(p => fs.existsSync(p));

/** opt.scale: 화면 배율(1=1920x1080, 2=3840x2160). 없으면 timeline.json의 width/design.width */
export async function loadEnv(opt = {}) {
  for (const [file, alias] of FONTS) {
    if (!GlobalFonts.registerFromPath(path.join(ROOT, file), alias)) throw new Error('font load failed: ' + file);
  }
  const timeline = json('data/timeline.json');
  const text = json('data/text.json');
  const anchors = json('data/anchors.json');
  const cardsMeta = json('data/cards.json');
  const scale = Number(opt.scale || timeline.width / timeline.design.width);
  const hd = scale > 1 && !opt.noHD;
  const poster = await loadImage(hd ? pick('source/poster_hd.jpg', 'source/poster.png') : pick('source/poster.png'));
  const posterWide = await loadImage(hd ? pick('source/poster_wide_hd.jpg', 'source/poster_wide.png') : pick('source/poster_wide.png'));
  const poses = {};
  for (const name of Object.keys(anchors.poses)) poses[name] = await loadImage(hd ? pick(`poses_hd/${name}.png`, `poses/${name}.png`) : pick(`poses/${name}.png`));
  // 동작 그림 60장(M01~M60): 장면 코드에서는 'M34'처럼 번호로 부름
  const MO = anchors.motions;
  for (const [id, file] of Object.entries(MO.files)) {
    anchors.poses[id] = { dot: MO.dot, ground: MO.ground, size: MO.size };
    poses[id] = await loadImage(hd ? pick(`motions_hd/${file}`, `motions/${file}`) : pick(`motions/${file}`));
  }
  // 공개 카드 cards/card_0N.png, 시크릿 카드는 블라인드 처리본 cards/card_0N_blind.png. 없으면 카드 없이 렌더합니다.
  const cards = {};
  for (const c of cardsMeta.cards) {
    const p = path.join(ROOT, 'cards', c.file + (c.type === 'public' ? '.png' : '_blind.png'));
    if (fs.existsSync(p)) cards[c.file] = await loadImage(p);
  }
  const env = {
    scale,
    size: { W: Math.round(timeline.design.width * scale), H: Math.round(timeline.design.height * scale) },
    timeline, text, anchors, cardsMeta, poster, posterWide, poses, cards,
    createCanvas: (w, h) => createCanvas(w, h),
  };
  setup(env);
  env.renderFrame = (ctx, f) => { ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.globalAlpha = 1; renderFrame(ctx, f); };
  return env;
}
