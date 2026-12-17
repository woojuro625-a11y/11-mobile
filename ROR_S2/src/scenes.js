// ROR 시크릿 어워즈 S2 — 장면 렌더러
// renderFrame(ctx, f, env) 한 함수가 절대 프레임 f(0~3455)의 화면 전체를 그립니다.
// 문구: data/text.json, 타이밍: data/timeline.json, 포즈 기준점: data/anchors.json
import {
  W, H, C, FONT, SKEW, M, clamp, lerp, inv, mod, E, ramp, enter, leave, both, softLinear,
  measure, fitSize, text, runs, pill, bgInk, bgLav, header, star, speedLines,
  trackTop, trackBand, trackTicks, pose, poseSize, runState, drawRun, corners, roundRect, strokePartial, font,
  clock, beatAt, bob, hopDy, beatPulse,
} from './core.js';

let env, T, X, A;   // env, 텍스트, 장면 큐, 기준점
const sc = id => env.scenes[id];
const cue = (id, k) => env.scenes[id].cues[k];

// =====================================================================
// 상 카드(블라인드 처리본 cards/card_0N_blind.png) — 그림과 상 이름만 읽힘
// =====================================================================
const cardCache = {};
function cardImage(file) {
  if (file in cardCache) return cardCache[file];
  const img = env.cards && env.cards[file];
  if (!img) return (cardCache[file] = null);
  // 한 번만 고품질로 줄여 두고 매 프레임에는 작은 그림을 씀
  const h = Math.min(img.height, Math.round(620 * (env.scale || 1))), w = Math.round(h * img.width / img.height);
  const cv = env.createCanvas(w, h), g = cv.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  return (cardCache[file] = cv);
}
// 카드 여닫기 폭: open부터 n프레임 동안 펼침(0→1), close부터 n프레임 동안 접힘(1→0)
function flipW(f, open, close, n = 8) {
  const a = Math.sin(Math.PI / 2 * ramp(f, open, n, E.linear));
  const b = close == null ? 1 : Math.cos(Math.PI / 2 * ramp(f, close, n, E.linear));
  return Math.min(a, b);
}
/** 카드 한 장. sx: 세로축 회전 폭(0=옆면, 1=정면) */
function drawCard(ctx, file, cx, cy, h, rot = 0, sx = 1, alpha = 1) {
  const img = cardImage(file);
  if (!img || alpha <= 0.001 || sx <= 0.003) return;
  const w = h * img.width / img.height, r = h * 0.04;
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy - (1 - sx) * 26); ctx.rotate(rot); ctx.scale(sx, 1 + 0.05 * (1 - sx));
  ctx.save(); ctx.globalAlpha *= 0.42; ctx.fillStyle = '#000'; roundRect(ctx, -w / 2 + 10, -h / 2 + 16, w, h, r); ctx.fill(); ctx.restore();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  // 뒤집히는 동안 스치는 빛
  const sheen = (1 - sx) * 0.55;
  if (sheen > 0.01) { ctx.save(); ctx.globalAlpha *= sheen; roundRect(ctx, -w / 2, -h / 2, w, h, r); ctx.fillStyle = C.lavLight; ctx.fill(); ctx.restore(); }
  ctx.restore();
}

// =====================================================================
// 공통: 서 있는 주인공 움직임, 반짝임, 속도선, 꽃가루
// =====================================================================
// 서 있는 주인공: 박마다 살짝 튀고(박에 착지), hops 프레임에는 한 박 동안 크게 뛰어 착지
function standDy(f, hops = [], amp = 8, h = 60) {
  for (const L of hops) { const d = hopDy(f, L, 24, h); if (d) return d; }
  return bob(f, amp);
}
// 빈 자리에서 박마다 엇갈려 반짝이는 별 list=[[x,y,r,color,offset]]
function twinkles(ctx, f, list, alpha = 1) {
  if (alpha <= 0) return;
  const { k, ph } = beatAt(f);
  for (const [x, y, r, col, off] of list) {
    const p = (((k - off) % 3) + 3) % 3 === 0 ? Math.exp(-ph * 3.5) : 0;
    star(ctx, x, y, r * (0.5 + 0.7 * p), col, alpha * (0.3 + 0.7 * p));
  }
}
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// 라임 속도선 묶음이 오른쪽→왼쪽으로 스침(f0부터 dur 프레임)
function streaks(ctx, f, f0, rows, dur = 22) {
  const t = inv(f0, f0 + dur, f);
  if (t <= 0 || t >= 1) return;
  ctx.save(); ctx.fillStyle = C.lime;
  rows.forEach(([y, len, th, delay], i) => {
    const u = clamp((t - delay) / (1 - delay));
    if (u <= 0 || u >= 1) return;
    const x = lerp(W + 80, -len - 200, E.inOutS(u));
    ctx.globalAlpha = Math.sin(Math.PI * u);
    ctx.beginPath(); ctx.moveTo(x, y + th / 2); ctx.lineTo(x + len, y - len * 0.12 - th / 2); ctx.lineTo(x + len, y - len * 0.12 + th / 2); ctx.lineTo(x, y + th * 1.5); ctx.closePath(); ctx.fill();
  });
  ctx.restore();
}
// 꽃가루: f0에 (x0,y0)에서 위로 터져 떨어짐
function confetti(ctx, f, f0, x0, y0, n = 44, life = 96) {
  const t = f - f0;
  if (t < 0 || t > life) return;
  const cols = [C.lime, C.lav, C.cream];
  for (let i = 0; i < n; i++) {
    const r1 = hash(i * 3 + 1), r2 = hash(i * 3 + 2), r3 = hash(i * 3 + 3);
    const ang = -Math.PI / 2 + (r1 - 0.5) * 1.5, sp = 10 + r2 * 9;
    const x = x0 + Math.cos(ang) * sp * t * 0.55, y = y0 + Math.sin(ang) * sp * t + 0.32 * t * t;
    if (y > H + 40) continue;
    ctx.save(); ctx.globalAlpha = 1 - clamp((t - life * 0.65) / (life * 0.35));
    ctx.translate(x, y); ctx.rotate(r3 * 6 + t * (r1 - 0.5) * 0.4); ctx.scale(1, Math.cos(t * 0.15 + r3 * 6));
    ctx.fillStyle = cols[i % 3]; ctx.fillRect(-12, -6, 24, 12);
    ctx.restore();
  }
}

// 반짝 터짐: f0에 (x,y)에서 짧은 선 여러 개가 밖으로 튀어나감
function burst(ctx, f, f0, x, y, col = C.lime, r = 80, n = 10) {
  const t = inv(f0, f0 + 16, f);
  if (t <= 0 || t >= 1) return;
  const e = E.outC(t);
  ctx.save(); ctx.globalAlpha *= 1 - t; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = 8 * (1 - t) + 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(i + f0) * 0.4;
    const r0 = r * (0.35 + 0.65 * e), r1 = r * (0.6 + 0.9 * e);
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.restore();
}
// 회전하는 햇살(트로피 뒤)
function sunburst(ctx, f, cx, cy, alpha, n = 18, col = '#2B2540') {
  if (alpha <= 0) return;
  const rot = f * 0.006;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a0 = rot + (i / n) * Math.PI * 2, a1 = a0 + Math.PI / n;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a0) * 1800, cy + Math.sin(a0) * 1800); ctx.lineTo(cx + Math.cos(a1) * 1800, cy + Math.sin(a1) * 1800); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// 위에서 비추는 조명(좌우로 흔들림)
function spotlight(ctx, f, x0, tx, ty, alpha, phase = 0) {
  if (alpha <= 0) return;
  const sw = Math.sin(f / 26 + phase) * 140;
  const g = ctx.createLinearGradient(x0, -40, tx + sw, ty);
  g.addColorStop(0, `rgba(255,246,228,${0.32 * alpha})`); g.addColorStop(1, 'rgba(255,246,228,0)');
  ctx.save(); ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x0 - 30, -40); ctx.lineTo(x0 + 30, -40); ctx.lineTo(tx + sw + 260, ty); ctx.lineTo(tx + sw - 260, ty); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// 트로피(코드로 그림). (cx, top) = 컵 윗가장자리 가운데, h = 전체 높이
function trophy(ctx, f, cx, top, h, alpha = 1) {
  if (alpha <= 0) return;
  const k = h / 600;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, top); ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = C.ink;
  // 손잡이
  ctx.lineWidth = 26; ctx.strokeStyle = C.lav;
  for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.arc(sgn * 178, 110, 78, sgn < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, sgn < 0 ? Math.PI * 1.5 : Math.PI * 0.5, false); ctx.stroke(); }
  ctx.lineWidth = 10; ctx.strokeStyle = C.ink;
  // 컵
  ctx.beginPath(); ctx.moveTo(-190, 0); ctx.lineTo(190, 0); ctx.bezierCurveTo(190, 200, 120, 300, 34, 320); ctx.lineTo(-34, 320); ctx.bezierCurveTo(-120, 300, -190, 200, -190, 0); ctx.closePath();
  ctx.fillStyle = C.lime; ctx.fill(); ctx.stroke();
  // 윗면
  ctx.beginPath(); ctx.ellipse(0, 0, 190, 30, 0, 0, Math.PI * 2); ctx.fillStyle = '#B9D81F'; ctx.fill(); ctx.stroke();
  // 별 무늬
  star(ctx, 0, 150, 70, C.ink, 1, 0.3);
  // 빛 줄기(지나가는 광택)
  const sh = ((f % 72) / 72) * 520 - 260;
  ctx.save(); ctx.beginPath(); ctx.moveTo(-190, 0); ctx.lineTo(190, 0); ctx.bezierCurveTo(190, 200, 120, 300, 34, 320); ctx.lineTo(-34, 320); ctx.bezierCurveTo(-120, 300, -190, 200, -190, 0); ctx.clip();
  ctx.globalAlpha *= 0.55; ctx.fillStyle = C.cream; ctx.beginPath(); ctx.moveTo(sh - 30, -40); ctx.lineTo(sh + 20, -40); ctx.lineTo(sh - 80, 360); ctx.lineTo(sh - 130, 360); ctx.closePath(); ctx.fill(); ctx.restore();
  // 기둥 + 받침
  ctx.beginPath(); ctx.rect(-30, 318, 60, 110); ctx.fillStyle = '#B9D81F'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-110, 428); ctx.lineTo(110, 428); ctx.lineTo(130, 470); ctx.lineTo(-130, 470); ctx.closePath(); ctx.fillStyle = C.lime; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.rect(-170, 470, 340, 110); ctx.fillStyle = C.track; ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.lav; ctx.fillRect(-120, 500, 240, 50);
  text(ctx, 'S2', 0, 541, { fam: FONT.en, size: 44, color: C.ink, align: 'center' });
  ctx.restore();
}

// =====================================================================
// 01 가로 포스터 → 앞발 밑창으로 확대해 들어감  (F0~190)
// =====================================================================
function wideRect() {
  const im = env.posterWide, s = Math.max(W / im.width, H / im.height);
  const w = im.width * s, h = im.height * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
function s01(ctx, f) {
  const c = sc('s01').cues, P = A.posterWide, R = wideRect();
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  const sx = R.x + P.sole[0] * R.w, sy = R.y + P.sole[1] * R.h;   // 앞발 밑창(확대 전 화면 좌표)
  // 첫 프레임은 포스터 전체 → 아주 천천히 확대 → approach부터 밑창으로 빨려 들어감
  const slow = 1 + 0.05 * E.inOutS(inv(0, c.star, f)) + 0.07 * E.inQ(inv(c.star, c.approach, f));
  const t = inv(c.approach, c.cover - 1, f), e = E.inC(t);
  const z = slow * (1 + (P.soleZoom - 1) * e);
  const cx = lerp(sx, W / 2, E.inOutC(t)), cy = lerp(sy, H / 2, E.inOutC(t));
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(P.soleRot * e); ctx.scale(z, z); ctx.translate(-sx, -sy);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(env.posterWide, R.x, R.y, R.w, R.h);
  // 포스터 속 별이 박에 맞춰 차례로 반짝임(F142부터 반 박 간격)
  P.stars.forEach(([u, v, r], i) => {
    const f0 = c.star + i * 12, st = inv(f0, f0 + 30, f);
    if (st <= 0 || st >= 1) return;
    const x = R.x + u * R.w, y = R.y + v * R.h, b = Math.sin(Math.PI * Math.pow(st, 0.6));
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    gr.addColorStop(0, `rgba(220,255,41,${0.5 * b})`); gr.addColorStop(1, 'rgba(220,255,41,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    star(ctx, x, y, r * (1 + 1.4 * b), C.lime, 0.9 * b, 0.16);
    star(ctx, x, y, r * 0.5 * (1 + b), C.cream, b, 0.2);
  });
  ctx.restore();
}

// 밑창 덮기 : 06_below 앞 밑창이 F191에 중앙을 덮고 왼쪽으로 빠짐
function soleCover(ctx, f) {
  const c0 = cue('s02', 'sole'), c1 = cue('s02', 'hero');
  if (f < c0 || f >= c1) return;
  const t = inv(c0, c1 - 1, f);
  const P = A.poses['06_below'];
  const D0 = 1300 / P.soleH;
  const D = D0 * (1 - 0.32 * t);
  const cx = W / 2 - E.inC(t) * 3400, cy = H / 2 + E.inQ(t) * 120;
  const ox = cx - P.sole[0] * D, oy = cy - P.sole[1] * D;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.09 * t); ctx.translate(-cx, -cy);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(env.poses['06_below'], ox, oy, D, D);
  ctx.restore();
}

// =====================================================================
// 02 포스터 밖으로 첫발 (F191~381)
// =====================================================================
const S02 = { S: 600, stride: 252, heroX: 830, track: { y0: 905, y1: 770, amp: 20, freq: 0.85, phase: 0.12, fill: C.track, line: C.cream, lines: [38, 80, 130, 188], lineW: 4 } };
function s02run(f) {
  const c = sc('s02').cues;
  const fRef = c.run - 1; // B 디딤 시작
  const P = A.poses;
  const xRef = S02.heroX + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S02.S;
  const st = runState(env, f, fRef, xRef, S02.S, S02.stride);
  const v = S02.stride / 24;
  const cam = -v * softLinear(f, c.run + 12, 40);
  // 첫 출석 칸(F382에 밟는 자리)의 세계 x
  const kStep = Math.round((c.step - fRef) / 24);
  const cellW = xRef - kStep * S02.stride;
  return { st, cam, xRef, fRef, cellW };
}
function s02(ctx, f, opt = {}) {
  const c = sc('s02').cues, T2 = T.s02;
  bgInk(env, ctx);
  const top = trackBand(ctx, S02.track);
  const gy = top(500) + 42;
  const { st, cam, cellW } = s02run(f);
  // 눈금: F346~381 연타에 맞춰 출석 칸 쪽으로 차례로 점등
  const sp = 46;
  const base = Math.ceil((cellW + 90) / sp);
  const lit = (i) => {
    const k = i - base; if (k < 0 || k > 6) return 0;
    const fi = c.ticks[6 - k];
    return f >= fi ? 1 : 0;
  };
  trackTicks(ctx, top, { spacing: sp, cam, dy: 20, h: 16, w: 9, color: C.lav, lit, alpha: 0.5 }, ramp(f, c.sole + 12, 14));
  // 출석 칸
  const cellA = ramp(f, c.ticks[0] - 20, 14);
  if (cellA > 0) {
    const x = cellW - cam, y = top(x);
    ctx.save(); ctx.globalAlpha *= cellA;
    const hit = f >= c.step ? 1 : 0;
    ctx.translate(x, y + 44); ctx.transform(1, 0, -SKEW, 1, 0, 0);
    roundRect(ctx, -78, -32, 156, 64, 8);
    ctx.fillStyle = hit ? C.lime : 'rgba(16,14,24,0.35)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = hit ? C.lime : C.lav; ctx.stroke();
    ctx.restore();
  }
  header(env, ctx, T2.label, 'dark', ramp(f, c.sole + 8, 12));
  // 글자(오른쪽, 주인공 뒤에 남음): 5월 한 달 동안 열리는 / 러닝 어워즈
  const cx = 1400;
  const l1 = enter(f, c.public, 10), l2 = ramp(f, c.secret, 12, E.outBack);
  text(ctx, T2.line1, cx, 380, { fam: FONT.bodyXB, size: 68, color: C.cream, align: 'center', alpha: l1.a, dy: l1.dy });
  if (l2 > 0) {
    const sz = fitSize(ctx, T2.title, FONT.title, 160, 115, 900);
    ctx.save(); ctx.translate(cx, 520); ctx.scale(l2, l2); ctx.translate(-cx, -520);
    text(ctx, T2.title, cx, 566, { fam: FONT.title, size: sz, color: C.lime, align: 'center', skew: SKEW, alpha: clamp(l2 * 2) });
    ctx.restore();
    burst(ctx, f, c.secret + 4, cx + 330, 450, C.lime, 90);
  }
  const pe = enter(f, c.total, 12);
  pill(ctx, T2.period, cx, 690, { fam: FONT.bodyXB, size: 52, bg: C.lav, fg: C.ink, align: 'center', alpha: pe.a, dy: pe.dy });
  // 주인공
  if (opt.noChar) return;
  if (f >= c.hero && f < c.run) {
    const t = inv(c.hero, c.hero + 14, f);
    const x = lerp(1180, S02.heroX, E.outC(t));
    const dy = -Math.sin(Math.PI * Math.min(1, t)) * 90;
    pose(env, ctx, '00_hero', x, gy, S02.S, { dy, glow: 0.9 });
  } else if (f >= c.run) {
    drawRun(env, ctx, st, cam, gy, S02.S, { glow: 0.9 });
  }
}

// =====================================================================
// 02b 어워즈! 트로피 + 총 8개 부문 + 상장·기프티콘 (F382~525, 첫 강박)
// =====================================================================
const S2B = { tx: 560, ttop: 250, th: 600, charX: 930, S: 380 };
function s02b(ctx, f) {
  const c = sc('s02b').cues, t = T.s02b;
  bgInk(env, ctx);
  sunburst(ctx, f, S2B.tx, 470, ramp(f, c.trophy, 12));
  spotlight(ctx, f, 160, S2B.tx, 900, ramp(f, c.trophy, 10), 0);
  spotlight(ctx, f, 1000, S2B.tx, 900, ramp(f, c.trophy + 6, 10), 2.2);
  trackBand(ctx, DARK_TRACK);
  header(env, ctx, t.label, 'dark', 1);
  // 트로피: 첫 강박에 아래에서 튀어 오름
  const up = ramp(f, c.trophy, 14, E.outBack);
  const g = ctx.createRadialGradient(S2B.tx, 420, 0, S2B.tx, 420, 420);
  g.addColorStop(0, `rgba(220,255,41,${0.28 * up * (0.7 + 0.3 * beatPulse(f, 4))})`); g.addColorStop(1, 'rgba(220,255,41,0)');
  ctx.fillStyle = g; ctx.fillRect(S2B.tx - 420, 0, 840, 900);
  trophy(ctx, f, S2B.tx, S2B.ttop + (1 - up) * 700, S2B.th, clamp(up * 3));
  twinkles(ctx, f, [[300, 260, 30, C.lime, 0], [830, 300, 22, C.cream, 1], [360, 700, 18, C.lav, 2], [800, 620, 24, C.lime, 1]], up);
  burst(ctx, f, c.trophy + 6, S2B.tx, 300, C.lime, 260, 14);
  burst(ctx, f, c.star, S2B.tx, 300, C.cream, 220, 12);
  confetti(ctx, f, c.trophy + 4, S2B.tx, 260, 60, 100);
  confetti(ctx, f, c.star, S2B.tx - 200, 300, 34, 60);
  // 글(오른쪽)
  const x = 1080, maxW = W - M - x;
  const ka = enter(f, c.trophy, 8);
  pill(ctx, t.kicker, x, 300, { fam: FONT.en, size: 48, bg: C.lime, fg: C.ink, alpha: ka.a, dy: ka.dy });
  const ma = enter(f, c.mix, 10);
  text(ctx, t.mix, x, 420, { fam: FONT.bodyXB, size: 60, color: C.cream, alpha: ma.a, dy: ma.dy });
  const ta = ramp(f, c.total, 12, E.outBack);
  if (ta > 0) {
    const size = Math.min(150, 150 * maxW / (measure(ctx, t.totalA + t.totalB, FONT.title, 150) + measure(ctx, t.totalNum, FONT.title, 220)));
    const r = runs(ctx, [{ t: t.totalA, alpha: 0 }, { t: t.totalNum, size: size * 1.45, alpha: 0 }, { t: t.totalB, alpha: 0 }], x, 590, { fam: FONT.title, size, color: C.lime, skew: SKEW });
    ctx.save(); ctx.translate(x, 540); ctx.scale(ta, ta); ctx.translate(-x, -540);
    const op = clamp(ta * 2);
    text(ctx, t.totalA, r.pos[0].x, 590, { fam: FONT.title, size, color: C.lime, skew: SKEW, alpha: op });
    text(ctx, t.totalB, r.pos[2].x, 590, { fam: FONT.title, size, color: C.lime, skew: SKEW, alpha: op });
    const pz = 1 + 0.08 * beatPulse(f, 5);
    const px = r.pos[1].x + r.pos[1].w / 2;
    ctx.translate(px, 560); ctx.scale(pz, pz); ctx.translate(-px, -560);
    text(ctx, t.totalNum, r.pos[1].x, 590, { fam: FONT.title, size: size * 1.45, color: C.cream, skew: SKEW, alpha: op });
    ctx.restore();
    burst(ctx, f, c.total + 4, r.pos[1].x + r.pos[1].w / 2, 520, C.cream, 130);
  }
  const pa = enter(f, c.prize, 10);
  pill(ctx, t.prize, x, 720, { fam: FONT.bodyXB, size: 50, bg: C.lav, fg: C.ink, alpha: pa.a, dy: pa.dy });
}
function s02bchar(ctx, f) {
  const c = sc('s02b').cues, gy = trackTop(DARK_TRACK)(S2B.charX) + 30;
  // 강박에 별 점프로 착지 → 주먹 불끈 → 박수
  const seq = [[c.trophy, 'M21'], [c.total, 'M55'], [c.clap, 'M56'], [c.star, 'M55']];
  let name = 'M21'; for (const [cf, nm] of seq) if (f >= cf - 12) name = nm;
  const lift = f < c.trophy + 14 ? -260 * (1 - E.outQ(inv(c.trophy - 4, c.trophy + 14, f))) : 0;
  pose(env, ctx, name, S2B.charX, gy, S2B.S, { glow: 0.9, dy: lift + standDy(f, [c.total, c.clap, c.star, 502], 8, 56) });
}

// =====================================================================
// 03 공개 01 최다 출석왕 (F382~765)  /  04 공개 02 최다 호스트왕 (F766~1052)
// =====================================================================
const LAV_TRACK = { y0: 912, y1: 856, amp: 14, freq: 0.7, phase: 0.3, fill: C.ink, line: C.lav, lines: [40, 84, 134, 190], lineW: 4, lineAlpha: 0.75 };
const S03 = { S: 480, stride: 202, x: 1420, cellAm: 1236, cellPm: 1590, startX: 1150 };
function gyLav() { return trackTop(LAV_TRACK)(S03.x) + 34; }
function stampDraw(ctx, x, y, label, t, rot, alpha = 1) {
  if (t <= 0 || alpha <= 0) return;
  const s = 1 + 0.75 * (1 - E.outBack(clamp(t * 1.2)));
  ctx.save(); ctx.globalAlpha *= alpha * clamp(t * 4);
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.lineWidth = 8; ctx.strokeStyle = C.lime;
  ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 47, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.fillStyle = C.lime; ctx.beginPath(); ctx.arc(Math.cos(a) * 53.5, Math.sin(a) * 53.5, 1.8, 0, 7); ctx.fill(); }
  text(ctx, label, 0, 15, { fam: FONT.title, size: 42, color: C.lime, align: 'center' });
  ctx.restore();
  // 찍힐 때 퍼지는 고리
  const rt = clamp(t * 2.2);
  if (rt < 1) {
    ctx.save(); ctx.globalAlpha *= (1 - rt) * 0.7 * alpha; ctx.strokeStyle = C.lime; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 60 + 70 * E.outC(rt), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
function cellsDraw(ctx, f, top, alpha) {
  const c = sc('s03').cues, t3 = T.s03;
  if (alpha <= 0) return;
  for (const [cx, lab, k] of [[S03.cellAm, t3.cellAm, c.am], [S03.cellPm, t3.cellPm, c.pm]]) {
    const y = top(cx) + 30;
    ctx.save(); ctx.globalAlpha *= alpha;
    roundRect(ctx, cx - 160, y, 320, 150, 14);
    ctx.fillStyle = 'rgba(187,166,255,0.10)'; ctx.fill();
    ctx.setLineDash([14, 10]); ctx.lineWidth = 4; ctx.strokeStyle = C.lav; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    text(ctx, lab, cx - 136, y + 62, { fam: FONT.bodyXB, size: 48, color: C.lav, alpha });
    // 빈 자리 점선 원
    ctx.save(); ctx.globalAlpha *= alpha * 0.5 * (1 - ramp(f, k, 4)); ctx.strokeStyle = C.lav; ctx.lineWidth = 3; ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.arc(cx + 70, y + 75, 56, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
function s03char(ctx, f) {
  const c = sc('s03').cues, P = A.poses;
  const gy = gyLav();
  const stop = c.arrive;
  if (f < c.runIn) return;
  if (f < stop) {
    const xRef = S03.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S03.S;
    const st = runState(env, f, stop, xRef, S03.S, S03.stride);
    drawRun(env, ctx, st, 0, gy, S03.S);
  } else if (f < cue('s04', 'title')) {
    // 착지는 박 위(526·574·670·718), 자세는 공중(착지 12프레임 전)에서 바뀜
    const sw = f < c.point - 12 ? 'M07' : f < c.max - 12 ? '08_point_down' : f < 706 ? 'M39' : '03_left';
    pose(env, ctx, sw, S03.x, gy, S03.S, { dy: standDy(f, [c.point, c.pm, c.max, 718], 7, 46) });
  }
}
// 조건 줄: 상 이름(검정 큰 제목)과 다르게 보이도록 크림색 띠 + 보라 꼬리표("조건") + 보라 글자
// body는 문자열 한 줄 또는 줄 배열. y는 첫 줄 가운데.
function condLine(ctx, tag, body, y, a) {
  if (a.a <= 0.001) return;
  const lines = Array.isArray(body) ? body : [body], LH = 62;
  font(ctx, FONT.bodyXB, 48); const tw = ctx.measureText(tag).width;
  font(ctx, FONT.bodyB, 52); const bw = Math.max(...lines.map(l => ctx.measureText(l).width));
  const h = 78 + (lines.length - 1) * LH, x0 = M, tagW = tw + 40, w = tagW + 24 + bw + 30;
  const top = y - 39;
  const grow = E.outC(clamp(a.a * 1.15));
  ctx.save(); ctx.globalAlpha *= a.a; ctx.translate(0, a.dy);
  ctx.fillStyle = C.cream; roundRect(ctx, x0, top, w * grow, h, 14); ctx.fill();
  ctx.fillStyle = C.track; roundRect(ctx, x0, top, tagW, h, 14); ctx.fill();
  ctx.fillRect(x0 + tagW - 14, top, 14, h);
  ctx.restore();
  text(ctx, tag, x0 + 20, top + h / 2 + 17, { fam: FONT.bodyXB, size: 48, color: C.cream, alpha: a.a, dy: a.dy });
  lines.forEach((l, k) => text(ctx, l, x0 + tagW + 24, y + 18 + k * LH, { fam: FONT.bodyB, size: 52, color: C.track, alpha: a.a * grow, dy: a.dy }));
}
function lavLeftText(ctx, f, title, body, tIn, bIn, outF, tag) {
  const a = both(f, tIn, outF, 10, 12), b = both(f, bIn, outF, 10, 12);
  const size = fitSize(ctx, title, FONT.title, 160, 115, 1060);
  text(ctx, title, M, 400, { fam: FONT.title, size, color: C.ink, skew: SKEW, alpha: a.a, dy: a.dy });
  condLine(ctx, tag, body, 492, b);
}
function s03(ctx, f) {
  const c = sc('s03').cues, t3 = T.s03, out = cue('s04', 'title') - 14;
  bgLav(env, ctx);
  const top = trackBand(ctx, LAV_TRACK);
  header(env, ctx, t3.label, 'light', 1, 1 - ramp(f, out + 4, 10));
  lavLeftText(ctx, f, t3.title, t3.body, c.title, c.body, out, t3.bodyTag);
  // 상 카드 01 (글과 주인공 사이)
  const pc = env.cardsMeta.place.card_01;
  drawCard(ctx, 'card_01', pc.cx, pc.cy, pc.h, pc.rot, flipW(f, c.body + 20, out - 2, 9));
  // 실참 기준
  const ba = both(f, c.basis, out, 10, 12);
  if (ba.a > 0) {
    ctx.save(); ctx.globalAlpha *= ba.a; ctx.translate(0, ba.dy);
    ctx.fillStyle = C.track; ctx.beginPath(); ctx.arc(M + 22, 640, 22, 0, 7); ctx.fill();
    ctx.restore();
    strokePartial(ctx, [[M + 12, 641 + ba.dy], [M + 20, 649 + ba.dy], [M + 33, 631 + ba.dy]], ba.a, C.cream, 5);
    text(ctx, t3.basis, M + 58, 658, { fam: FONT.bodyB, size: 48, color: C.track, alpha: ba.a, dy: ba.dy });
  }
  // 오전 1회 + 오후 1회 = 하루 최대 2회
  const y = 760, o = out;
  const e1 = both(f, c.am, o), e2 = both(f, c.pm, o), e3 = both(f, c.max, o);
  let x = M;
  const p1 = pill(ctx, t3.am, x, y - 18, { fam: FONT.bodyXB, size: 50, bg: C.ink, fg: C.lime, alpha: e1.a, dy: e1.dy });
  x += p1.w + 22;
  x += text(ctx, t3.plus, x, y, { fam: FONT.bodyXB, size: 58, color: C.ink, alpha: e1.a, dy: e1.dy }) + 22;
  const p2 = pill(ctx, t3.pm, x, y - 18, { fam: FONT.bodyXB, size: 50, bg: C.ink, fg: C.lime, alpha: e2.a, dy: e2.dy });
  x += p2.w + 22;
  x += text(ctx, t3.eq, x, y, { fam: FONT.bodyXB, size: 58, color: C.ink, alpha: e3.a, dy: e3.dy }) + 18;
  const mw = text(ctx, t3.max, x, y, { fam: FONT.bodyXB, size: 58, color: C.ink, alpha: e3.a, dy: e3.dy });
  const ul = ramp(f, c.max + 4, 14, E.inOutC) * e3.a;
  if (ul > 0) { ctx.save(); ctx.globalAlpha *= e3.a; ctx.fillStyle = C.track; ctx.fillRect(x, y + 16, mw * ul, 9); ctx.restore(); }
  // 출석 칸과 도장
  const cellA = 1 - ramp(f, c.toStartLine, 16);
  cellsDraw(ctx, f, top, cellA);
  const ya = top(S03.cellAm) + 30 + 75, yp = top(S03.cellPm) + 30 + 75;
  stampDraw(ctx, S03.cellAm + 70, ya, t3.stamp, inv(c.am, c.am + 14, f), -0.18, cellA);
  burst(ctx, f, c.am + 6, S03.cellAm + 70, ya, C.lime, 120);
  burst(ctx, f, c.pm + 6, S03.cellPm + 70, yp, C.lime, 120);
  // 두 번째 도장의 테두리 → 출발선
  if (f < c.toStartLine) stampDraw(ctx, S03.cellPm + 70, yp, t3.stamp, inv(c.pm, c.pm + 14, f), 0.14, 1);
  else ringToStartLine(ctx, f, top, S03.cellPm + 70, yp);
}
function ringToStartLine(ctx, f, top, x0, y0) {
  const c = sc('s03').cues, t = inv(c.toStartLine, cue('s04', 'title'), f);
  const left = lerp(x0 - 60, S03.startX, E.inOutC(t));
  const r = 60 * Math.exp(Math.log(9000 / 60) * E.inQ(t));
  const cy = lerp(y0, 990, E.outC(t));
  // 트랙 안쪽만 보이게
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-10, top(-10)); for (let x = 0; x <= W + 10; x += 16) ctx.lineTo(x, top(x)); ctx.lineTo(W + 10, H + 10); ctx.lineTo(-10, H + 10); ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = C.lime; ctx.lineWidth = lerp(8, 12, t);
  ctx.beginPath(); ctx.arc(left + r, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  if (t < 0.25) { // 도장 글자는 먼저 사라짐
    ctx.save(); ctx.globalAlpha *= 1 - t * 4;
    text(ctx, T.s03.stamp, x0, y0 + 15, { fam: FONT.title, size: 42, color: C.lime, align: 'center' });
    ctx.restore();
  }
}
// 배번
function bib(ctx, cx, cy, tag, label, fill, rot = 0, alpha = 1, scale = 1) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale, scale);
  roundRect(ctx, -100, -62, 200, 124, 10); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.fillStyle = C.ink; ctx.fillRect(-100, -62, 200, 30);
  for (const [px, py] of [[-82, -14], [82, -14], [-82, 46], [82, 46]]) { ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fill(); }
  text(ctx, tag, 0, -38, { fam: FONT.en, size: 28, color: fill, align: 'center' });
  text(ctx, label, 0, 40, { fam: FONT.title, size: 60, color: C.ink, align: 'center' });
  ctx.restore();
}
function s04(ctx, f) {
  const c = sc('s04').cues, t4 = T.s04, out = sc('s04').end - 10;
  bgLav(env, ctx);
  const top = trackBand(ctx, LAV_TRACK);
  header(env, ctx, t4.label, 'light', 1, ramp(f, c.title, 10) * (1 - ramp(f, out, 10)));
  lavLeftText(ctx, f, t4.title, t4.body, c.title, c.body, out, t4.bodyTag);
  const ra = both(f, c.rule, out, 10, 10);
  pill(ctx, t4.rule, M, 724, { fam: FONT.bodyXB, size: 52, bg: C.ink, fg: C.lime, alpha: ra.a, dy: ra.dy });
  // 상 카드 02 (주인공 오른쪽) — 뷰파인더가 커지기 전에 접힘
  const p2 = env.cardsMeta.place.card_02;
  drawCard(ctx, 'card_02', p2.cx, p2.cy, p2.h, p2.rot, flipW(f, c.body + 10, c.frame - 12, 9));
  // 출발선
  const sl = 1 - ramp(f, c.frame + 8, 16);
  if (sl > 0) {
    ctx.save(); ctx.globalAlpha *= sl; ctx.fillStyle = C.lime;
    const y0 = top(S03.startX);
    ctx.fillRect(S03.startX - 6, y0 + 2, 12, H - y0);
    ctx.restore();
    text(ctx, t4.start, S03.startX + 16, H - 22, { fam: FONT.en, size: 34, color: C.lime, alpha: sl * ramp(f, c.title, 10) });
  }
  // 배번 두 장: 호스트 → 크루원 합류 → 함께 출발선 통과
  const by = 970;
  const mv = ramp(f, c.cross + 2, 22, E.inOutC);
  const hx = lerp(1320, 812, mv), cx = lerp(1552, 1040, mv);
  const fadeB = 1 - ramp(f, c.frame + 20, 12);
  const hb = ramp(f, c.hostBib, 12);
  bib(ctx, hx, by + (1 - E.outBack(hb)) * -50, t4.hostTag, t4.host, C.cream, -0.02, Math.min(1, hb * 2) * fadeB);
  const cb = ramp(f, c.crewBib, 16);
  bib(ctx, lerp(2120, cx, cb), by, t4.crewTag, t4.crew, C.lime, 0.03, cb > 0 ? fadeB : 0);
  // 1회 표시
  const ct = inv(c.count, c.count + 12, f);
  if (ct > 0) {
    const s = 0.6 + 0.4 * E.outBack(ct);
    ctx.save(); ctx.translate(926, 846); ctx.scale(s, s);
    const pb = pill(ctx, '   ' + t4.count, 0, 0, { fam: FONT.bodyXB, size: 50, bg: C.lime, fg: C.ink, align: 'center', alpha: clamp(ct * 3) * fadeB });
    ctx.globalAlpha *= clamp(ct * 3) * fadeB;
    strokePartial(ctx, [[pb.x + 30, 0], [pb.x + 42, 13], [pb.x + 64, -14]], ramp(f, c.count + 4, 8), C.ink, 7);
    ctx.restore();
  }
  burst(ctx, f, c.count + 4, 926, 846, C.track, 150);
  // 두 배번을 감싼 사각형 → 카메라 뷰파인더
  if (f >= c.frame) frameToViewfinder(ctx, f);
}
function frameToViewfinder(ctx, f) {
  const c = sc('s04').cues;
  const draw = ramp(f, c.frame, 8, E.inOutC);
  const t = ramp(f, c.frame + 8, sc('s05').start - c.frame - 8, E.inOutC);
  const a = [690, 890, 1162, 1050], b = VF0;
  const x0 = lerp(a[0], b[0], t), y0 = lerp(a[1], b[1], t), x1 = lerp(a[2], b[2], t), y1 = lerp(a[3], b[3], t);
  if (t <= 0) {
    // 둘레를 따라 그리기
    strokePartial(ctx, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], draw, C.ink, 7);
  } else corners(ctx, x0, y0, x1, y1, 80, lerp(7, 8, t), C.ink, 1, 1 - t);
}
function s0304char(ctx, f) {
  // 03 → 04 이어지는 주인공
  const c4 = sc('s04').cues, P = A.poses, gy = gyLav();
  if (f < c4.title) return s03char(ctx, f);
  if (f < c4.hostBib - 12) return pose(env, ctx, '03_left', S03.x, gy, S03.S, { dy: standDy(f, [], 7, 46) });
  if (f < c4.crewBib - 12) return pose(env, ctx, 'M41', S03.x, gy, S03.S, { dy: standDy(f, [c4.hostBib], 7, 46) });
  if (f < c4.cross) return pose(env, ctx, 'M42', S03.x, gy, S03.S, { dy: standDy(f, [c4.crewBib], 7, 46) });
  const stop = c4.cross + 24;
  if (f < stop) {
    const xRef = S03.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S03.S;
    const st = runState(env, f, c4.cross, xRef, S03.S, S03.stride);
    return drawRun(env, ctx, st, 0, gy, S03.S);
  }
  const xRef0 = S03.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S03.S;
  const xr = runState(env, stop, c4.cross, xRef0, S03.S, S03.stride).dotX;
  const hop = sc('s05').start - 13;
  if (f < hop) return pose(env, ctx, f < c4.count - 12 ? '03_left' : f < c4.frame - 12 ? 'M39' : 'M38', xr, gy, S03.S, { dy: standDy(f, [c4.count, c4.frame], 7, 46) * (1 - inv(hop - 8, hop, f)) });
  // 뷰파인더 안으로 한 번 뛰어 들어감(정면)
  const t = inv(hop, sc('s05').start, f);
  const x = lerp(xr, PH.cx, E.inOutC(t)), g = lerp(gy, PH.cy + PH.charGy, E.inOutC(t));
  const S = lerp(S03.S, PH.charS, t);
  pose(env, ctx, t < 0.5 ? '03_left' : '01_front', x, g, S, { dy: -Math.sin(Math.PI * t) * 70 });
}

// =====================================================================
// 05 베스트 포토 인증 상 / 06 후보 네 장
// =====================================================================
const VF0 = [1080, 170, 1860, 940];                 // 뷰파인더 처음 크기
const PH = { cx: 1470, cy: 555, w: 560, h: 650, b: 25, bb: 104, charS: 430, charGy: 215 };
// 사진 한 장. k: 테두리(0=뷰파인더 상태, 1=완성 사진). content(ctx) 는 사진 중심 기준 좌표.
function photo(ctx, P, k, content, o = {}) {
  const { cx, cy, s = 1, rot = 0 } = P;
  const w = (o.w || PH.w), h = (o.h || PH.h);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  const b = PH.b * k, bb = PH.bb * k;
  const ix = -w / 2 + b, iy = -h / 2 + b, iw = w - 2 * b, ih = h - b - bb;
  if (k > 0) {
    // 그림자
    ctx.save(); ctx.globalAlpha *= 0.22 * k; ctx.fillStyle = C.ink; ctx.fillRect(-w / 2 + 12, -h / 2 + 16, w, h); ctx.restore();
    ctx.fillStyle = o.paper || C.cream; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.save(); ctx.globalAlpha *= o.inner == null ? 1 : o.inner; ctx.fillStyle = C.ink; ctx.fillRect(ix, iy, iw, ih); ctx.restore();
    if (o.highlight) { ctx.save(); ctx.globalAlpha *= o.highlight; ctx.strokeStyle = C.lime; ctx.lineWidth = 10; ctx.strokeRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10); ctx.restore(); }
  }
  if (content) {
    ctx.save();
    if (k > 0) {
      ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
      // 사진 속 트랙
      ctx.save(); ctx.globalAlpha *= k * (o.inner == null ? 1 : o.inner);
      ctx.fillStyle = C.track; ctx.beginPath(); ctx.moveTo(ix, iy + ih * 0.78);
      ctx.quadraticCurveTo(0, iy + ih * 0.6, ix + iw, iy + ih * 0.66); ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(ix, iy + ih); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C.cream; ctx.lineWidth = 3; ctx.globalAlpha *= 0.8;
      for (const d of [22, 50]) { ctx.beginPath(); ctx.moveTo(ix, iy + ih * 0.78 + d); ctx.quadraticCurveTo(0, iy + ih * 0.6 + d, ix + iw, iy + ih * 0.66 + d); ctx.stroke(); }
      ctx.restore();
    }
    content(ctx, k);
    ctx.restore();
  }
  ctx.restore();
}
function charInPhoto(name, glow = true) {
  return (ctx, k) => pose(env, ctx, name, 0, PH.charGy, PH.charS, { glow: glow ? k * 0.9 : 0 });
}
function s05(ctx, f) {
  const c = sc('s05').cues, t5 = T.s05, out = sc('s05').end - 10;
  bgLav(env, ctx);
  trackBand(ctx, LAV_TRACK);
  header(env, ctx, t5.label, 'light', 1, ramp(f, c.title, 10));
  const ta = both(f, c.title, out, 8, 10);
  const size = fitSize(ctx, t5.title, FONT.title, 150, 115, 960);
  text(ctx, t5.title, M, 400, { fam: FONT.title, size, color: C.ink, skew: SKEW, alpha: ta.a, dy: ta.dy });
  const ea = both(f, c.examples, out);
  condLine(ctx, t5.bodyTag, t5.body, 492, ea);
  const ka = both(f, c.talk, out);
  pill(ctx, t5.cta, M, 690, { fam: FONT.bodyXB, size: 52, bg: C.ink, fg: C.lime, alpha: ka.a, dy: ka.dy });
  // 뷰파인더가 좁혀짐 → 손을 들면 한 장의 사진으로 굳음
  const narrow = ramp(f, c.title, c.freeze - c.title - 6, E.inOutC);
  const k = ramp(f, c.freeze, 14, E.outC);
  const rot = -0.07 * E.outBack(inv(c.freeze, c.freeze + 18, f));
  const name = f < c.examples - 12 ? '01_front' : f < c.talk - 12 ? 'M42' : f < c.freeze - 12 ? 'M37' : 'M40';
  if (k > 0) {
    photo(ctx, { cx: PH.cx, cy: PH.cy, rot }, k, charInPhoto(name));
    burst(ctx, f, c.freeze, PH.cx, PH.cy, C.ink, 380, 14);
    star(ctx, 1772, 236, 44 * E.outBack(ramp(f, c.freeze + 10, 12)) * (1 + 0.22 * beatPulse(f, 4)), C.ink, ramp(f, c.freeze + 10, 8));
    star(ctx, 1170, 260, 22 * ramp(f, c.freeze + 22, 10, E.outBack) * (0.7 + 0.5 * beatPulse(f + 12, 4)), C.track, ramp(f, c.freeze + 22, 8));
  } else {
    pose(env, ctx, name, PH.cx, PH.cy + PH.charGy, PH.charS, { dy: standDy(f, [c.examples, c.talk], 6, 40) * (1 - inv(c.freeze - 10, c.freeze, f)) });
  }
  const vb = [lerp(VF0[0], PH.cx - PH.w / 2, narrow), lerp(VF0[1], PH.cy - PH.h / 2, narrow), lerp(VF0[2], PH.cx + PH.w / 2, narrow), lerp(VF0[3], PH.cy + PH.h / 2, narrow)];
  corners(ctx, vb[0], vb[1], vb[2], vb[3], 80, 8, C.ink, 1 - k);
  // 상 카드 03 (사진 왼쪽 아래에 꽂힘) — 네 칸으로 나뉘기 전에 접힘
  const p3 = env.cardsMeta.place.card_03;
  drawCard(ctx, 'card_03', p3.cx, p3.cy, p3.h, p3.rot, flipW(f, c.freeze + 10, sc('s06').start - 9, 9));
  // 셔터 섬광(사진이 굳는 박)
  const fl = f >= c.freeze ? Math.exp(-(f - c.freeze) / 4) : 0;
  if (fl > 0.01) { ctx.save(); ctx.globalAlpha = 0.6 * fl; ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
const QUAD = [
  { cx: 1288, cy: 392, rot: -0.05, pose: 'M37' },
  { cx: 1612, cy: 392, rot: 0.05, pose: 'M40' },
  { cx: 1288, cy: 740, rot: 0.035, pose: '12_run_D' },
  { cx: 1612, cy: 740, rot: -0.035, pose: 'M39' },
];
const QS = 0.5;
function s06(ctx, f) {
  const c = sc('s06').cues, t6 = T.s06, out = c.toCertificate;
  bgLav(env, ctx);
  trackBand(ctx, LAV_TRACK, 1 - ramp(f, out, 14));
  header(env, ctx, t6.label, 'light', 1 - ramp(f, out, 14));
  const e0 = both(f, c.split, out, 10, 14), e1 = both(f, c.split + 4, out, 10, 14), e2 = both(f, c.split + 10, out, 10, 14), e3 = both(f, c.split + 16, out, 10, 14);
  text(ctx, t6.kicker, M, 286, { fam: FONT.bodyXB, size: 52, color: C.ink, alpha: e0.a, dy: e0.dy });
  text(ctx, t6.title, M, 446, { fam: FONT.title, size: 150, color: C.ink, skew: SKEW, alpha: e1.a, dy: e1.dy });
  text(ctx, t6.body, M, 540, { fam: FONT.bodyXB, size: 58, color: C.ink, alpha: e2.a, dy: e2.dy });
  pill(ctx, t6.vote, M, 690, { fam: FONT.bodyXB, size: 52, bg: C.ink, fg: C.lime, alpha: e3.a, dy: e3.dy });
  // 한 장 → 네 칸
  const order = [0, 2, 3, 1];
  for (const i of order) {
    const q = QUAD[i];
    const t = E.outBack(inv(c.split + (i === 1 ? 0 : 2 + i * 2), c.split + 20 + i * 2, f));
    const from = { cx: PH.cx, cy: PH.cy, s: 1, rot: -0.07 };
    const P = { cx: lerp(from.cx, q.cx, t), cy: lerp(from.cy, q.cy, t), s: lerp(1, QS, clamp(t)), rot: lerp(from.rot, q.rot, clamp(t)) };
    if (i === 1) continue; // 체크된 사진은 따로(맨 위)
    const fade = 1 - ramp(f, out, 14);
    const si = [0, 2, 3].indexOf(i), sf = c.scan[si];
    const hl = f >= sf && f < c.vote ? Math.exp(-(f - sf) / 9) : 0;
    if (fade > 0) photo(ctx, P, 1, charInPhoto(q.pose), { alpha: fade * (i === 1 ? 1 : clamp(t * 3)), highlight: hl });
  }
}
// 체크된 사진 → 상장 (06 후반 ~ 07)
const CERT = { cx: 300, cy: 706, w: 400, h: 280, rot: -0.035 };
function checkedPhoto(ctx, f) {
  const c = sc('s06').cues, c7 = sc('s07').cues;
  const q = QUAD[1];
  const t0 = E.outBack(inv(c.split, c.split + 20, f));
  let P = { cx: lerp(PH.cx, q.cx, t0), cy: lerp(PH.cy, q.cy, t0), s: lerp(1, QS, clamp(t0)), rot: lerp(-0.07, q.rot, clamp(t0)) };
  const hl = ramp(f, c.vote, 8);
  const m = ramp(f, c.toCertificate + 4, c7.certificate - c.toCertificate - 4, E.inOutC);
  if (m <= 0) {
    photo(ctx, P, 1, charInPhoto(q.pose), { highlight: hl });
  } else {
    // 사진 테두리가 상장 테두리로 커짐
    const w = lerp(PH.w * QS, CERT.w, m), h = lerp(PH.h * QS, CERT.h, m);
    const cx = lerp(q.cx, CERT.cx, m), cy = lerp(q.cy, CERT.cy, m), rot = lerp(q.rot, CERT.rot, m);
    certificate(ctx, f, { cx, cy, w, h, rot }, m, hl * (1 - m), charInPhoto(q.pose));
  }
  // 투표 체크 (사진의 오른쪽 아래) → 상장 도장으로 이동
  const vt = inv(c.vote, c.vote + 10, f);
  if (vt > 0) {
    const bx0 = q.cx + 128, by0 = q.cy + 150;
    const bx = lerp(bx0, CERT.cx + 150, m), by = lerp(by0, CERT.cy + 92, m);
    const r = 44 * E.outBack(vt) * lerp(1, 0.86, m);
    ctx.save(); ctx.fillStyle = C.lime; ctx.strokeStyle = C.ink; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    const ck = ramp(f, c.vote + 4, 12, E.inOutC) * (1 - ramp(f, c7.certificate - 10, 10));
    strokePartial(ctx, [[bx - r * 0.42, by + r * 0.02], [bx - r * 0.1, by + r * 0.32], [bx + r * 0.45, by - r * 0.33]], ck, C.ink, 9 * r / 44);
    burst(ctx, f, c.vote + 4, bx0, by0, C.track, 120);
    const st = ramp(f, c7.certificate - 10, 12);
    if (st > 0) star(ctx, bx, by, r * 0.62 * st, C.ink, st);
  }
}
function certificate(ctx, f, R, m, hl = 0, content = null) {
  const k = clamp((m - 0.55) / 0.45);
  ctx.save(); ctx.translate(R.cx, R.cy); ctx.rotate(R.rot);
  const w = R.w, h = R.h;
  ctx.save(); ctx.globalAlpha *= 0.25; ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 + 12, -h / 2 + 16, w, h); ctx.restore();
  ctx.fillStyle = C.cream; ctx.fillRect(-w / 2, -h / 2, w, h);
  // 사진 안쪽(잉크) → 상장 종이
  const b = lerp(PH.b * QS, 18, m), bb = lerp(PH.bb * QS, 18, m);
  ctx.save(); ctx.globalAlpha *= 1 - k; ctx.fillStyle = C.ink; ctx.fillRect(-w / 2 + b, -h / 2 + b, w - 2 * b, h - b - bb); ctx.restore();
  const ca = 1 - clamp(m / 0.5);
  if (content && ca > 0) {
    ctx.save(); ctx.globalAlpha *= ca;
    ctx.beginPath(); ctx.rect(-w / 2 + b, -h / 2 + b, w - 2 * b, h - b - bb); ctx.clip();
    const z = Math.min(w / PH.w, h / PH.h); ctx.scale(z, z);
    content(ctx, 1);
    ctx.restore();
  }
  if (hl > 0) { ctx.save(); ctx.globalAlpha *= hl; ctx.strokeStyle = C.lime; ctx.lineWidth = 10; ctx.strokeRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10); ctx.restore(); }
  ctx.save(); ctx.globalAlpha *= k;
  ctx.strokeStyle = C.track; ctx.lineWidth = 5; ctx.strokeRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32);
  ctx.lineWidth = 2; ctx.strokeRect(-w / 2 + 26, -h / 2 + 26, w - 52, h - 52);
  text(ctx, T.s07.certHead, 0, -h / 2 + 68, { fam: FONT.en, size: 30, color: C.track, align: 'center' });
  text(ctx, T.s07.cert, 0, 52, { fam: FONT.title, size: 104, color: C.ink, align: 'center' });
  ctx.restore();
  ctx.restore();
}

// =====================================================================
// 07 여덟 부문의 상품 / 08 다섯 개의 빈자리
// =====================================================================
const DARK_TRACK = { y0: 975, y1: 860, amp: 16, freq: 0.8, phase: 0.2, fill: C.track, line: C.cream, lines: [40, 86, 140, 200], lineW: 4 };
const S07 = { S: 500, x: 1500, stride: 210 };
const gyDark = () => trackTop(DARK_TRACK)(S07.x) + 30;
function gifticon(ctx, cx, cy, rot, alpha, pop) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  const w = 430, h = 260;
  ctx.save(); ctx.globalAlpha *= 0.3; ctx.fillStyle = '#000'; roundRect(ctx, -w / 2 + 12, -h / 2 + 16, w, h, 20); ctx.fill(); ctx.restore();
  roundRect(ctx, -w / 2, -h / 2, w, h, 20); ctx.fillStyle = C.lime; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.arc(-w / 2, 0, 18, -Math.PI / 2, Math.PI / 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w / 2, 0, 18, Math.PI / 2, Math.PI * 1.5); ctx.fill();
  text(ctx, T.s07.giftTag, -w / 2 + 34, -h / 2 + 50, { fam: FONT.en, size: 34, color: C.ink });
  ctx.save(); ctx.translate(-w / 2 + 34, 38); ctx.scale(pop, pop);
  text(ctx, T.s07.gift, 0, 0, { fam: FONT.title, size: 92, color: C.ink, skew: SKEW });
  ctx.restore();
  text(ctx, T.s07.giftLabel, -w / 2 + 36, h / 2 - 28, { fam: FONT.bodyXB, size: 48, color: C.ink });
  // 바코드
  let x = w / 2 - 120; const bars = [3, 6, 2, 4, 2, 7, 3, 2, 5, 2, 3, 6];
  for (let i = 0; i < bars.length; i++) { if (i % 2 === 0) ctx.fillRect(x, -h / 2 + 34, bars[i], 92); x += bars[i] + 3; }
  ctx.restore();
}
// 상장 아래 여덟 표시
function marksLayout(top) {
  const out = [];
  for (let i = 0; i < 8; i++) { const x = 140 + i * 96; out.push({ x, y: top(x) + 64 }); }
  return out;
}
function markDraw(ctx, x, y, s, lit, q, alpha, label) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(s / 70, s / 70);
  ctx.beginPath(); const k = SKEW * 70;
  ctx.moveTo(-35 + k / 2, -35); ctx.lineTo(35 + k / 2, -35); ctx.lineTo(35 - k / 2, 35); ctx.lineTo(-35 - k / 2, 35); ctx.closePath();
  ctx.fillStyle = lit > 0.5 ? C.lav : C.ink; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = C.lav; ctx.stroke();
  if (lit > 0.5 && label) text(ctx, label, 0, 15, { fam: FONT.en, size: 44, color: C.ink, align: 'center' });
  if (q > 0) {
    ctx.save(); const qs = 0.6 + 0.4 * E.outBack(q); ctx.scale(qs, qs);
    text(ctx, '?', 0, 19, { fam: FONT.en, size: 56, color: C.lime, align: 'center', alpha: clamp(q * 3) });
    ctx.restore();
  }
  ctx.restore();
}
const SLOTS = [0, 1, 2, 3, 4].map(j => ({ x: 176 + j * 176, y: 612 }));
function bigBib(ctx, x, y, s, alpha) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(s / 150, s / 150);
  const k = SKEW * 150;
  ctx.beginPath(); ctx.moveTo(-75 + k / 2, -75); ctx.lineTo(75 + k / 2, -75); ctx.lineTo(75 - k / 2, 75); ctx.lineTo(-75 - k / 2, 75); ctx.closePath();
  ctx.fillStyle = C.lav; ctx.fill();
  ctx.fillStyle = C.ink;
  for (const [px, py] of [[-50, -56], [62, -56], [-62, 56], [50, 56]]) { ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fill(); }
  text(ctx, '?', 0, 42, { fam: FONT.en, size: 120, color: C.ink, align: 'center' });
  ctx.restore();
}
function s07(ctx, f) {
  const c = sc('s07').cues, t7 = T.s07, out = c.toSlots;
  bgInk(env, ctx);
  const top = trackBand(ctx, DARK_TRACK);
  header(env, ctx, t7.label, 'dark', ramp(f, c.certificate - 8, 12));
  twinkles(ctx, f, [[1170, 250, 26, C.lime, 0], [1610, 300, 18, C.lav, 1], [1830, 220, 20, C.cream, 2], [1860, 600, 16, C.lav, 0], [1110, 560, 14, C.lav, 2]], ramp(f, c.certificate + 20, 14) * (1 - ramp(f, c.toSlots, 12)));
  const pa = both(f, c.certificate + 2, out, 10, 12), ta = both(f, c.certificate, out, 10, 12);
  pill(ctx, t7.pill, M, 232, { fam: FONT.bodyXB, size: 48, bg: C.lav, fg: C.ink, alpha: pa.a, dy: pa.dy });
  text(ctx, t7.title, M, 408, { fam: FONT.title, size: 150, color: C.cream, skew: SKEW, alpha: ta.a, dy: ta.dy });
  const a1 = both(f, c.certificate + 8, out, 10, 12), a2 = both(f, c.gifticon, out, 10, 12);
  runs(ctx, [{ t: t7.prizeA, alpha: a1.a, dy: a1.dy }, { t: t7.plus, alpha: a2.a, dy: a2.dy }, { t: t7.prizeB, color: C.lime, alpha: a2.a, dy: a2.dy }], M, 506, { fam: FONT.bodyXB, size: 58, color: C.cream });
  // 상장 (06에서 이어짐) + 기프티콘
  const cardOut = 1 - ramp(f, out, 12);
  ctx.save(); ctx.globalAlpha *= cardOut;
  certificate(ctx, f, CERT, 1);
  ctx.restore();
  checkedPhotoSeal(ctx, f, cardOut);
  const g = ramp(f, c.gifticon, 14, E.outBack);
  const pop = 1 + 0.16 * (1 - E.outC(inv(c.gifticon + 6, c.gifticon + 20, f)));
  gifticon(ctx, lerp(980, 690, g), 730, lerp(0.12, 0.05, g), clamp(g * 3) * cardOut, pop);
  burst(ctx, f, c.gifticon + 4, 690, 730, C.lime, 280, 14);
  confetti(ctx, f, c.gifticon + 2, 690, 640, 36, 80);
  // 상장 리본이 트랙으로 풀림 → 여덟 표시
  const marks = marksLayout(top);
  const rb = ramp(f, c.ribbon, 22, E.inOutC);
  if (rb > 0) {
    const sx = CERT.cx + 150, sy = CERT.cy + 92;
    const pts = [[sx, sy], [sx - 10, top(sx) + 64]];
    ctx.save(); ctx.globalAlpha *= 1 - ramp(f, out + 6, 10);
    strokePartial(ctx, pts, clamp(rb * 2.5), C.lime, 10);
    if (rb > 0.35) {
      const k = (rb - 0.35) / 0.65;
      const xl = lerp(sx - 10, marks[0].x - 60, k), xr = lerp(sx - 10, marks[7].x + 60, k);
      ctx.strokeStyle = C.lime; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); for (let x = xl; x <= xr; x += 8) { const y = top(x) + 64; if (x === xl) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
    }
    ctx.restore();
  }
  marks.forEach((mk, i) => {
    const ap = ramp(f, c.ribbon + 12 + i * 3, 8, E.outBack);
    const dimmed = i >= 3 ? ramp(f, c.secretMarks + (i - 3) * 3, 6) : 0;
    const q = i >= 3 ? inv(c.secretMarks + (i - 3) * 3, c.secretMarks + (i - 3) * 3 + 10, f) : 0;
    if (i < 3) {
      const o = 1 - ramp(f, out, 14);
      markDraw(ctx, mk.x - ramp(f, out, 14, E.inC) * 120, mk.y, 70 * ap, 1, 0, o * clamp(ap * 2), String(i + 1));
    } else {
      // 물음표 다섯 칸 → 08의 큰 배번
      const t = ramp(f, out + (i - 3) * 2, sc('s07').end + 1 - out - 8, E.inOutC);
      const sl = SLOTS[i - 3];
      const x = lerp(mk.x, sl.x, t), y = lerp(mk.y, sl.y, t), s = lerp(70 * ap, 150, t);
      if (t < 1) markDraw(ctx, x, y, s, 1 - dimmed, q, clamp(ap * 2) * (1 - ramp(t, 0.85, 0.15, E.linear)), null);
      if (t > 0.85) bigBib(ctx, x, y, s, (t - 0.85) / 0.15);
    }
  });
}
function checkedPhotoSeal(ctx, f, alpha) {
  // 07: 상장 오른쪽 아래 라임 도장(06의 투표 체크가 굳은 것)
  if (alpha <= 0) return;
  const bx = CERT.cx + 150, by = CERT.cy + 92, r = 44 * 0.86;
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.fillStyle = C.lime; ctx.strokeStyle = C.ink; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.stroke();
  star(ctx, bx, by, r * 0.62, C.ink, 1);
  ctx.restore();
}
function s07char(ctx, f) {
  const c = sc('s07').cues, P = A.poses, gy = gyDark();
  const stop = c.certificate + 46;
  if (f < c.certificate + 6) return;
  if (f < stop) {
    const xRef = S07.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S07.S;
    const st = runState(env, f, stop, xRef, S07.S, S07.stride);
    return drawRun(env, ctx, st, 0, gy, S07.S, { glow: 0.9 });
  }
  pose(env, ctx, f < c.gifticon - 12 ? 'M59' : f < c.ribbon - 12 ? 'M55' : 'M56', S07.x, gy, S07.S, { glow: 0.9, dy: standDy(f, [c.gifticon, c.ribbon], 8, 50) * (1 - ramp(f, sc('s07').end - 6, 6)) });
}
function s08(ctx, f) {
  const c = sc('s08').cues, t8 = T.s08;
  bgInk(env, ctx);
  trackBand(ctx, DARK_TRACK);
  header(env, ctx, t8.label, 'dark', 1);
  const ta = enter(f, c.stop, 10), sa = enter(f, c.stop + 30, 10);
  text(ctx, t8.title, M, 446, { fam: FONT.title, size: 150, color: C.cream, skew: SKEW, alpha: ta.a, dy: ta.dy });
  const bt = beatAt(f);
  SLOTS.forEach((s, j) => {
    const on = mod(bt.k, 5) === j ? Math.sin(Math.PI * bt.ph) : 0;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(0.06 * on * (j % 2 ? 1 : -1)); ctx.translate(-s.x, -s.y);
    bigBib(ctx, s.x, s.y - 22 * on, 150 * (1 + 0.05 * on), 1);
    ctx.restore();
  });
  text(ctx, t8.sub, M, 800, { fam: FONT.bodyXB, size: 64, color: C.lime, alpha: sa.a, dy: sa.dy });
  // 주인공: 멈춤(위에서) → 옆 → 등 돌려 다섯 칸을 봄
  const gy = gyDark();
  const name = f < c.side - 12 ? 'M31' : f < c.turn - 12 ? 'M32' : '02_back';
  pose(env, ctx, name, S07.x, gy, S07.S, { glow: 0.9, dy: standDy(f, [c.side + 8, c.turn], 7, 44) * (1 - ramp(f, c.descend, 10)) });
}

// =====================================================================
// 09 달성 조건은?! → (박에 맞춰 확 다가감) 주인공으로 꽉 찬 화면에 쉿! · 비밀!  (F1918~2300)
// =====================================================================
const S09 = { S: 480, x: 1580 };
// 박마다 하나씩 떠오르는 물음표 [x, y, 크기, 기울기]
const QMARKS = [[1190, 290, 130, -0.16], [330, 690, 104, 0.14], [1010, 720, 128, -0.08], [1800, 300, 92, 0.2]];
// 클로즈업 카메라: 넓은 화면의 점 P(주인공 머리 위 가운데)가 화면 Q로, 배율 Z
const CU = { P: [1591, 423], Q: [1210, 96], Z: 2.3 };
function s09cam(f) {
  const c = sc('s09').cues;
  const k = ramp(f, c.push, c.shh - c.push, E.inC) * (1 - ramp(f, c.jump, 12, E.inOutC));   // 0=넓은 화면, 1=클로즈업
  const s = Math.pow(CU.Z, k), kk = (s - 1) / (CU.Z - 1);
  let sx = 0, sy = 0;
  const sh = f >= c.secret && f < c.secret + 8 ? (1 - (f - c.secret) / 8) : f >= c.stomp && f < c.jump ? 0.5 * Math.abs(Math.sin(Math.PI * (f - c.stomp) / 12)) : 0;
  if (sh > 0) { sx = Math.sin(f * 2.1) * 9 * sh; sy = Math.cos(f * 2.7) * 7 * sh; }
  return { k, s, mx: lerp(CU.P[0], CU.Q[0], kk) + sx, my: lerp(CU.P[1], CU.Q[1], kk) + sy };
}
function camApply(ctx, cm) { ctx.translate(cm.mx, cm.my); ctx.scale(cm.s, cm.s); ctx.translate(-CU.P[0], -CU.P[1]); }
function lockIcon(ctx, x, y, t, alpha, col = C.lime, hole = C.ink) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  const drop = (1 - E.outBack(t)) * -26;
  ctx.strokeStyle = col; ctx.lineWidth = 13; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(x + 18, y + 36 + drop); ctx.lineTo(x + 18, y + 6 + drop); ctx.arc(x + 46, y + 6 + drop, 28, Math.PI, 0); ctx.lineTo(x + 74, y + 30 + drop); ctx.stroke();
  roundRect(ctx, x, y + 30, 92, 76, 12); ctx.fillStyle = col; ctx.fill();
  ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(x + 46, y + 60, 10, 0, 7); ctx.fill(); ctx.fillRect(x + 42, y + 62, 8, 24);
  ctx.restore();
}
// 집중선(만화 효과): 가운데를 비우고 둘레에서 안쪽으로, 박마다 한 번 조여듦
function focusLines(ctx, f, alpha, col = C.lav, speed = 1) {
  if (alpha <= 0) return;
  const cx = W / 2, cy = H / 2 + 20, n = 44, pz = beatPulse(f, 5);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const r1 = hash(i + 7), r2 = hash(i * 5 + 3);
    const ang = (i / n) * Math.PI * 2 + f * 0.003 * speed + r1 * 0.08;
    const r0 = 560 + r2 * 160 - 70 * pz, rr = 1300, wd = 0.012 + 0.018 * r1;
    ctx.globalAlpha = alpha * (0.25 + 0.35 * r2);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.8);
    ctx.lineTo(cx + Math.cos(ang - wd) * rr, cy + Math.sin(ang - wd) * rr * 0.8);
    ctx.lineTo(cx + Math.cos(ang + wd) * rr, cy + Math.sin(ang + wd) * rr * 0.8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function popScale(f, f0, out, dur = 10) {
  // 0에서 튀어나오고(outBack) out에서 쏙 들어감(inBack)
  return E.outBack(inv(f0, f0 + dur, f)) * (1 - E.inBack(inv(out - 8, out, f)));
}
function shhPop(ctx, f, f0, out) {
  const p = popScale(f, f0, out);
  if (p <= 0.001 || f < f0) return;
  const cx = 420, cy = 300, w = 560, h = 310, s = p * (1 + 0.05 * beatPulse(f, 5));
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.06 + 0.03 * Math.sin((f - f0) / 7)); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 40, -h / 2); ctx.lineTo(w / 2 - 40, -h / 2); ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + 40);
  ctx.lineTo(w / 2, h / 2 - 90); ctx.lineTo(w / 2 + 150, h / 2 - 10); ctx.lineTo(w / 2 - 20, h / 2);    // 꼬리 → 주인공
  ctx.lineTo(-w / 2 + 40, h / 2); ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 40);
  ctx.lineTo(-w / 2, -h / 2 + 40); ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 40, -h / 2); ctx.closePath();
  ctx.fillStyle = C.ink; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = C.lav; ctx.stroke();
  text(ctx, T.s09.shh, 0, 76, { fam: FONT.title, size: 220, color: C.lime, align: 'center', skew: SKEW });
  ctx.restore();
}
function secretPop(ctx, f, f0, out) {
  if (f < f0) return;
  const p = 1 - E.inBack(inv(out - 8, out, f));
  if (p <= 0.001) return;
  const slam = 1 + 0.8 * (1 - E.outC(inv(f0, f0 + 8, f)));
  const s = p * slam * (1 + 0.05 * beatPulse(f, 5) * ramp(f, f0 + 12, 6));
  const cx = 520, cy = 790, w = 700, h = 260;
  ctx.save(); ctx.globalAlpha *= clamp(inv(f0, f0 + 3, f));
  ctx.translate(cx, cy); ctx.rotate(-0.05); ctx.scale(s, s);
  const k = SKEW * h;
  ctx.beginPath(); ctx.moveTo(-w / 2 + k / 2, -h / 2); ctx.lineTo(w / 2 + k / 2, -h / 2); ctx.lineTo(w / 2 - k / 2, h / 2); ctx.lineTo(-w / 2 - k / 2, h / 2); ctx.closePath();
  ctx.fillStyle = C.lime; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.save(); ctx.translate(-w / 2 + 64, -96); ctx.scale(1.7, 1.7); lockIcon(ctx, 0, 0, inv(f0, f0 + 10, f), 1, C.ink, C.lime); ctx.restore();
  text(ctx, T.s09.secret, -w / 2 + 250, 72, { fam: FONT.title, size: 200, color: C.ink, skew: SKEW });
  ctx.restore();
  // 쾅: 고리가 퍼짐
  const ring = inv(f0 + 2, f0 + 24, f);
  if (ring > 0 && ring < 1) {
    ctx.save(); ctx.globalAlpha *= 1 - ring; ctx.strokeStyle = C.lime; ctx.lineWidth = 14 * (1 - ring) + 2;
    ctx.beginPath(); ctx.ellipse(cx, cy, 380 + 700 * E.outC(ring), 160 + 520 * E.outC(ring), 0, 0, 7); ctx.stroke(); ctx.restore();
  }
}
function s09(ctx, f) {
  const c = sc('s09').cues, t9 = T.s09, cm = s09cam(f);
  bgInk(env, ctx);
  ctx.save(); camApply(ctx, cm); trackBand(ctx, DARK_TRACK); ctx.restore();
  // 클로즈업 배경: 집중선 + 박마다 숨 쉬는 빛
  const cu = clamp(cm.k * 1.4 - 0.2);
  if (cu > 0) {
    const bl = ramp(f, c.build, c.stomp - c.build, E.inQ);
    const g = ctx.createRadialGradient(W / 2, 560, 0, W / 2, 560, 760);
    g.addColorStop(0, `rgba(119,69,238,${cu * (0.34 + 0.16 * beatPulse(f, 4))})`); g.addColorStop(1, 'rgba(119,69,238,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    focusLines(ctx, f, cu * 0.9, bl > 0.5 ? C.lime : C.lav, 1 + 6 * bl);
  }
  // 1) 달성 조건은 ?!  (넓은 화면, 카메라와 함께 커지며 화면 밖으로)
  const tA = f < c.shh ? 1 - cm.k : 0;              // 클로즈업 뒤로는 글자 없음
  if (tA > 0) {
    ctx.save(); camApply(ctx, cm); ctx.globalAlpha *= tA;
    header(env, ctx, t9.label, 'dark', 1);
    const qa = enter(f, c.question, 10);
    const qw = text(ctx, t9.question, M, 430, { fam: FONT.title, size: 160, color: C.cream, skew: SKEW, alpha: qa.a, dy: qa.dy });
    const qp = ramp(f, c.qmark, 12, E.outBack);
    if (qp > 0) {
      const bt = beatAt(f), wig = 0.12 * Math.sin(Math.PI * bt.ph) * (bt.k % 2 ? 1 : -1);
      const x = M + qw + 30, y = 430;
      ctx.save(); ctx.translate(x + 60, y - 60); ctx.rotate(wig); ctx.scale(qp, qp); ctx.translate(-(x + 60), -(y - 60));
      text(ctx, t9.qmark, x, y + 10, { fam: FONT.title, size: 190, color: C.lime, skew: SKEW });
      ctx.restore();
    }
    QMARKS.forEach(([x, y, size, r], i) => {
      const p = ramp(f, c.look[i] - 6, 12, E.outBack);
      if (p <= 0) return;
      const fy = 10 * Math.sin((f - c.look[i]) / 9 + i);
      ctx.save(); ctx.translate(x, y + fy); ctx.rotate(r + 0.05 * Math.sin((f + i * 7) / 11)); ctx.scale(p, p);
      text(ctx, '?', 0, size * 0.36, { fam: FONT.en, size, color: i % 2 ? C.lav : C.cream, align: 'center', alpha: 0.85 });
      ctx.restore();
    });
    ctx.restore();
  }
  // 다음 장면으로 튀어 나가기 직전 속도선(트랙 위)
  streaks(ctx, f, c.jump, [[1004, 600, 12, 0], [1036, 420, 10, 0.12], [1064, 520, 12, 0.25]], 24);
}
// 주인공 위에 뜨는 쉿! · 비밀! (주인공보다 앞)
function s09pops(ctx, f) {
  const c = sc('s09').cues, out = c.jump;
  shhPop(ctx, f, c.shh, out);
  secretPop(ctx, f, c.secret, out);
}
function s09char(ctx, f) {
  const c = sc('s09').cues, cm = s09cam(f);
  const gy = trackTop(DARK_TRACK)(S09.x) + 30;
  ctx.save(); camApply(ctx, cm);
  if (f < c.stomp) {
    // 착지는 박 위, 자세는 공중(착지 12프레임 전)에서 바뀜
    const seq = [[c.look[0], 'M31'], [c.look[1], 'M36'], [c.look[2], 'M32'], [c.look[3], 'M33'],
      [c.shh, 'M34'], [c.secret, 'M28'], [c.turn, 'M47'], [c.build, 'M19']];
    let name = '02_back';
    for (const [cf, nm] of seq) if (f >= cf - 12) name = nm;
    const amp = lerp(6, 16, ramp(f, c.build, c.stomp - c.build, E.inQ));
    const dy = standDy(f, seq.map(s => s[0]), amp, f < c.push ? 52 : 26);
    pose(env, ctx, name, S09.x, gy, S09.S, { glow: 0.9, dy });
  } else if (f < c.jump) {
    const dy = -Math.abs(Math.sin(Math.PI * (f - c.stomp) / 12)) * 18;
    pose(env, ctx, 'M19', S09.x, gy, S09.S, { glow: 0.9, dy });
  } else {
    // 화면 밖으로 점프(아래에서 올려다본 모습) — 카메라는 그 사이 넓은 화면으로 빠짐
    const t = inv(c.jump, sc('s10').start - 12, f);
    if (t < 1) pose(env, ctx, '06_below', S09.x - 120 * t, gy, S09.S, { glow: 0.9, dy: -1300 * E.inQ(t) + Math.sin(Math.PI * t) * -60, scale: 1 + 0.9 * E.inQ(t) });
  }
  ctx.restore();
}

// =====================================================================
// 10~14 시크릿 다섯 이름 (각 96프레임)
// =====================================================================
const SEC = { S: 400, x: 1660, stride: 168, dashY: 806 };
// 이름이 쓸 수 있는 폭: 시크릿 카드 왼쪽 가장자리 앞까지
const secNameW = () => { const p = env.cardsMeta.place.secret; return p.cx - p.h * (1100 / 1700) / 2 - 44 - M; };
const secStart = i => sc('s1' + i).start;
function secTrack(f) {
  const ph = [0, 1, 2, 3, 4].reduce((acc, i) => acc + (i > 0 ? 0.11 * ramp(f, secStart(i), 16, E.inOutC) : 0), 0);
  const c13 = sc('s13').cues;
  const lift = 86 * (ramp(f, c13.rise, 6, E.outC) - ramp(f, c13.fall, 8, E.inOutC));
  const lt = ramp(f, cue('s14', 'toList'), sc('s15').start - cue('s14', 'toList'), E.inOutC);
  return { ...DARK_TRACK, y0: lerp(DARK_TRACK.y0, 1060, lt), y1: lerp(DARK_TRACK.y1, 960, lt), phase: DARK_TRACK.phase + ph, lift };
}
function secRunner(f) {
  const P = A.poses, f0 = secStart(0);
  const xRef = SEC.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * SEC.S;
  const stop = cue('s14', 'stop');
  const v = SEC.stride / 24;
  const cam = -v * (Math.min(f, stop) - f0);
  const st = runState(env, Math.min(f, stop), f0, xRef, SEC.S, SEC.stride);
  return { st, cam, stopped: f >= stop };
}
function secretScene(ctx, f, i) {
  const s = T.secrets[i], f0 = secStart(i);
  const toList = cue('s14', 'toList');
  bgInk(env, ctx);
  const tr = secTrack(f);
  const top = trackBand(ctx, tr);
  const { st, cam } = secRunner(f);
  trackTicks(ctx, top, { spacing: 64, cam, dy: 20, h: 16, w: 9, color: C.lav, alpha: 0.5 });
  header(env, ctx, s.label, 'dark', 1);
  const fadeOut = i === 4 ? 1 - ramp(f, toList, 14) : 1;
  // 번호 (외곽선)
  const num = String(i + 1).padStart(2, '0');
  const nw = text(ctx, num, M, 396, { fam: FONT.en, size: 200, color: C.lav, stroke: 3, alpha: fadeOut });
  burst(ctx, f, f0, M + nw / 2, 320, C.lime, 130);
  text(ctx, '/ 05', M + nw + 26, 396, { fam: FONT.en, size: 64, color: C.lav, alpha: fadeOut });
  // 이름: 첫 프레임부터 전체가 보이고 96프레임 동안 고정
  const col = k => (s.colors[k] === 'lime' ? C.lime : C.cream);
  const maxW = secNameW();
  let lastBase;
  if (s.lines.length === 1) {
    const size = fitSize(ctx, s.lines[0], FONT.title, 165, 115, maxW);
    text(ctx, s.lines[0], M, 612, { fam: FONT.title, size, color: col(0), skew: SKEW, alpha: fadeOut });
    lastBase = 612;
  } else {
    const size = Math.min(...s.lines.map(l => fitSize(ctx, l, FONT.title, 150, 115, maxW)));
    text(ctx, s.lines[0], M, 548, { fam: FONT.title, size, color: col(0), skew: SKEW, alpha: fadeOut });
    text(ctx, s.lines[1], M, 712, { fam: FONT.title, size, color: col(1), skew: SKEW, alpha: fadeOut });
    lastBase = 712;
  }
  // 보라색 한 줄 트랙
  const lw = ramp(f, secStart(0), 10, E.outC);
  ctx.save(); ctx.globalAlpha *= fadeOut; ctx.fillStyle = C.track;
  ctx.fillRect(M, lastBase + 34, (maxW + 10) * lw, 8); ctx.restore();
  const sw = inv(f0, f0 + 16, f);
  if (sw > 0 && sw < 1) {
    const L = maxW + 10, len = 260, x = M + lerp(L, -len, E.outC(sw));
    ctx.save(); ctx.globalAlpha *= fadeOut * Math.sin(Math.PI * sw); ctx.fillStyle = C.lime;
    ctx.beginPath(); ctx.rect(M, lastBase + 28, L, 20); ctx.clip();
    ctx.fillRect(x, lastBase + 31, len, 14); ctx.restore();
  }
  const ga = ramp(f, secStart(0), 10) * fadeOut;
  text(ctx, T.secretGuess, M, 884, { fam: FONT.bodyXB, size: 54, color: C.cream, alpha: ga });
  // 진행 눈금 다섯 칸(현재 칸만 연보라) → 14 끝에서 목록 줄로
  dashes(ctx, f, i);
  // 시크릿 카드: 이름마다 한 장. 앞 카드가 옆면으로 접히고, 다음 장면 첫 프레임부터 새 카드가 펼쳐짐
  const ps = env.cardsMeta.place.secret;
  const close = i < 4 ? secStart(i + 1) - 8 : toList;
  drawCard(ctx, 'card_0' + (4 + i), ps.cx, ps.cy, ps.h, ps.rot[i], flipW(f, f0, close, 8));
  return { top, st, cam };
}
function dashes(ctx, f, i) {
  const toList = cue('s14', 'toList');
  for (let j = 0; j < 5; j++) {
    const t = i === 4 ? ramp(f, toList + j * 3, sc('s15').start - toList - j * 3, E.inOutC) : 0;
    const d = { x: M + j * 134, y: SEC.dashY, w: 112, h: 14 };
    const r = rowRect(j);
    const x = lerp(d.x, r.x, t), y = lerp(d.y, r.y, t), w = lerp(d.w, r.w, t), h = lerp(d.h, r.h, t);
    const on = j === i && t < 0.5;
    ctx.save();
    ctx.fillStyle = on ? C.lav : t > 0 ? C.inkSoft : C.dim;
    if (t > 0 && !on) ctx.fillStyle = mixColor(C.dim, C.inkSoft, t);
    const k = SKEW * h * (1 - t);
    ctx.beginPath(); ctx.moveTo(x + k / 2, y - h / 2); ctx.lineTo(x + w + k / 2, y - h / 2); ctx.lineTo(x + w - k / 2, y + h / 2); ctx.lineTo(x - k / 2, y + h / 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function mixColor(a, b, t) {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const A_ = p(a), B = p(b);
  return `rgb(${A_.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function secretChar(ctx, f) {
  const P = A.poses, f0 = secStart(0);
  const tr = secTrack(f);
  const top = trackTop(tr);
  const gy = top(SEC.x) + 30;
  if (f < f0) {
    // 09에서 뛰어오른 주인공이 오른쪽 위에서 내려와 착지
    const t = inv(f0 - 12, f0, f);
    if (t <= 0) return;
    const xRef = SEC.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * SEC.S;
    const left = xRef - P['10_run_B'].foot * SEC.S + 60 * (1 - t);
    pose(env, ctx, '11_run_C', left, gy, SEC.S, { mode: 'left', glow: 0.9, dy: -520 * Math.pow(1 - t, 2) });
    return;
  }
  const { st, cam, stopped } = secRunner(f);
  if (!stopped) return drawRun(env, ctx, st, cam, gy, SEC.S, { glow: 0.9 });
  // 마지막 디딤에서 정면으로 멈춤(점·발 정렬)
  const dotX = st.dotX - cam;
  const c15 = sc('s15');
  if (f < c15.start) return pose(env, ctx, f < cue('s14', 'stop') + 20 ? 'M14' : '01_front', dotX, gy, SEC.S, { glow: 0.9, dy: standDy(f, [cue('s14', 'stop') + 32], 6, 40) });
}

// =====================================================================
// 15 다섯 이름 모아보기 → 16 중간 순위
// =====================================================================
const rowRect = j => ({ x: 90, y: 300 + j * 140, w: 1270, h: 118 });
const LANES = j => ({ x: 0, y: 899 + j * 70, w: W, h: 62 });
function s15(ctx, f) {
  const c = sc('s15').cues, f0 = sc('s15').start;
  bgInk(env, ctx);
  trackBand(ctx, secTrack(f), 1 - ramp(f, c.toRanks, 12));
  header(env, ctx, T.s15.label, 'dark', 1, 1 - ramp(f, c.toRanks + 6, 12));
  const nameA = (1 - ramp(f, c.clearNames, 12));
  for (let j = 0; j < 5; j++) {
    const r = rowRect(j);
    const keep = j < 3;
    const rowA = keep ? 1 : 1 - ramp(f, c.clearNames, 12);
    const mt = keep ? ramp(f, c.toRanks + j * 2, sc('s16').start - c.toRanks - j * 2, E.inOutC) : 0;
    const L = LANES(j);
    const x = lerp(r.x, L.x, mt), y = lerp(r.y, L.y, mt), w = lerp(r.w, L.w, mt), h = lerp(r.h, L.h, mt);
    // 레인 바탕
    ctx.save(); ctx.globalAlpha *= rowA; ctx.fillStyle = C.inkSoft; ctx.fillRect(x, y - h / 2, w, h); ctx.restore();
    // 1·2·3 레인만 밝게
    if (keep) {
      const lt = ramp(f, c.lanes + j * 4, 14, E.inOutC);
      ctx.save(); ctx.globalAlpha *= lerp(0.3, 1, mt);
      ctx.fillStyle = mixColor('#3E3270', C.track, mt);
      ctx.fillRect(x, y - h / 2, w * lt, h); ctx.restore();
    }
    // 구분선
    ctx.save(); ctx.globalAlpha *= rowA * (1 - mt) * 0.8; ctx.fillStyle = C.dim; ctx.fillRect(r.x, r.y + r.h / 2 + 10, r.w, 2); ctx.restore();
    const na = ramp(f, f0 - 10, 10) * nameA;
    text(ctx, String(j + 1).padStart(2, '0'), r.x + 26, r.y + 23, { fam: FONT.en, size: 64, color: C.lav, alpha: rowA * (keep ? 1 - ramp(f, c.toRanks, 8) : 1) * ramp(f, f0 - 10, 10) });
    text(ctx, T.secrets[j].list, r.x + 170, r.y + 23, { fam: FONT.bodyXB, size: 64, color: C.cream, alpha: na });
  }
}
// 레인마다 주간 달성 현황 막대(이름·점수 없음): 일요일 칸이 열릴 때마다 조금씩 자람
const PROG = [[330, 660, 980, 1250], [270, 560, 860, 1110], [210, 470, 760, 980]];
function s16lanes(ctx, f, alpha = 1) {
  // 아래쪽 세 레인 + 순위 숫자(이름·점수 없음)
  if (alpha <= 0) return;
  const f0 = sc('s16').start, tl = sc('s16').cues.tiles;
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.fillStyle = C.track; ctx.fillRect(0, 862, W, H - 862);
  ctx.fillStyle = C.cream; ctx.globalAlpha *= 0.85;
  for (const y of [864, 933, 1003]) ctx.fillRect(0, y, W, 4);
  ctx.restore();
  for (let j = 0; j < 3; j++) {
    const L = LANES(j);
    text(ctx, T.s16.ranks[j], M, L.y + 22, { fam: FONT.title, size: 56, color: j === 0 ? C.lime : C.cream, skew: SKEW, alpha: alpha * ramp(f, f0 - 8, 10) });
    let len = 0;
    tl.forEach((t0, i) => { const g = ramp(f, t0 + 4 + j * 3, 16, E.inOutC); len += g * (PROG[j][i] - (i ? PROG[j][i - 1] : 0)); });
    if (len > 1) {
      const x0 = 250, y = L.y + 4;
      ctx.save(); ctx.globalAlpha *= alpha * 0.95;
      ctx.fillStyle = j === 0 ? C.lime : C.lav;
      ctx.beginPath(); ctx.moveTo(x0 + 6, y - 13); ctx.lineTo(x0 + len + 6, y - 13); ctx.lineTo(x0 + len - 6, y + 13); ctx.lineTo(x0 - 6, y + 13); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}
// 일요일 네 칸
const TILE = i => ({ x: M + i * 236, y: 548, w: 204, h: 224 });
function tileIcons(ctx, cx, y, g, alpha) {
  // 달성 현황(막대 셋) + 힌트(물음표 원)
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.fillStyle = C.lav;
  [14, 22, 30].forEach((h, k) => { const hh = h * g; ctx.fillRect(cx - 62 + k * 18, y - hh, 12, hh); });
  ctx.fillStyle = C.lime; ctx.beginPath(); ctx.arc(cx + 42, y - 15, 17, 0, 7); ctx.fill();
  text(ctx, '?', cx + 42, y - 5, { fam: FONT.en, size: 28, color: C.ink, align: 'center' });
  ctx.restore();
}
function sunTile(ctx, f, i, alpha) {
  const R = TILE(i), t6 = T.s16, f0 = sc('s16').cues.tiles[i];
  const p = ramp(f, f0, 14, E.outBack);
  if (p <= 0 || alpha <= 0) return;
  const last = i === 3, lit = f >= f0 ? Math.exp(-(f - f0) / 12) : 0;
  const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
  ctx.save(); ctx.globalAlpha *= alpha * clamp(p * 2);
  ctx.translate(cx, cy); ctx.scale(p, p); ctx.translate(-cx, -cy);
  roundRect(ctx, R.x, R.y, R.w, R.h, 18); ctx.fillStyle = C.inkSoft; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = last ? C.lime : C.lav; ctx.fillRect(R.x, R.y, R.w, 52); ctx.restore();
  ctx.lineWidth = 5; ctx.strokeStyle = last ? C.lime : C.lav; ctx.stroke();
  text(ctx, t6.tileHead, cx, R.y + 40, { fam: FONT.en, size: 38, color: C.ink, align: 'center' });
  text(ctx, t6.days[i], cx, R.y + 160, { fam: FONT.en, size: 112, color: last ? C.lime : mixColor(C.cream, C.lime, lit), align: 'center' });
  tileIcons(ctx, cx, R.y + 208, ramp(f, f0 + 6, 12, E.outBack), 1);
  ctx.restore();
  burst(ctx, f, f0 + 4, cx, cy, last ? C.lime : C.lav, 150);
}
function s16(ctx, f, opt = {}) {
  const c = sc('s16').cues, t6 = T.s16, f0 = sc('s16').start, fl = c.flip;
  bgInk(env, ctx);
  const gone = 1 - ramp(f, fl, 14);
  s16lanes(ctx, f, gone);
  header(env, ctx, t6.label, 'dark', 1, ramp(f, f0 - 8, 10) * gone);
  const ta = enter(f, f0 - 6, 10);
  const size = fitSize(ctx, t6.title, FONT.title, 140, 115, 1240);
  text(ctx, t6.title, M, 372, { fam: FONT.title, size, color: C.cream, skew: SKEW, alpha: ta.a * gone, dy: ta.dy });
  const ba = enter(f, c.body, 10);
  text(ctx, t6.body, M, 470, { fam: FONT.bodyXB, size: 64, color: C.lime, alpha: ba.a * gone, dy: ba.dy });
  for (let i = 0; i < 3; i++) sunTile(ctx, f, i, gone);
  if (f < fl) sunTile(ctx, f, 3, 1);
  twinkles(ctx, f, [[1130, 600, 22, C.lime, 0], [1240, 250, 16, C.lav, 1], [1080, 760, 14, C.cream, 2]], ramp(f, f0, 12) * gone);
  // 마지막 30 칸 → 가운데 카드로 커지고, 넘기면 31
  flip3031(ctx, f);
}
const S17 = { n30: { x: 390, y: 650 }, band: { cx: 1000, cy: 500, w: 700, h: 470 }, n31: { x: 1000, y: 668 } };
function card(ctx, cx, cy, w, h, sx, fill, border, alpha) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.scale(sx, 1);
  roundRect(ctx, -w / 2, -h / 2, w, h, 22); ctx.fillStyle = fill; ctx.fill();
  if (border) { ctx.lineWidth = 5; ctx.strokeStyle = border; ctx.stroke(); }
  ctx.restore();
}
function flip3031(ctx, f) {
  // 16의 "30" 일요일 칸 → 가운데 카드 → 달력처럼 왼쪽으로 넘어가며 뒤의 31 카드가 드러남 → 17의 30·31
  const fl = cue('s16', 'flip'), sp = cue('s17', 'split');
  if (f < fl) return;
  const R = TILE(3), tcx = R.x + R.w / 2, tcy = R.y + R.h / 2;
  const mv = ramp(f, fl, 18, E.inOutC);                  // 칸 → 카드(가운데)
  const fp = E.inOutC(inv(fl + 22, sp - 2, f));          // 넘기기 0→1
  const sv = ramp(f, sp, 14, E.outC);                    // 30·31 분리(17 배치)
  const cw = 420, ch = 460, cx = W / 2, cy = 520, base = 132;
  // 뒤의 31 카드 → 기울어진 연보라 띠
  if (fp > 0) {
    const b = S17.band, a = clamp(fp * 5);
    const w = lerp(cw, b.w, sv), h = lerp(ch, b.h, sv), x = lerp(cx, b.cx, sv), y = lerp(cy, b.cy, sv);
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.transform(1, 0, -SKEW * sv, 1, 0, 0);
    roundRect(ctx, -w / 2, -h / 2, w, h, lerp(22, 0, sv)); ctx.fillStyle = C.lav; ctx.fill(); ctx.restore();
    text(ctx, T.s17.announceNum, lerp(cx, S17.n31.x, sv), lerp(cy + base, S17.n31.y, sv), { fam: FONT.en, size: 380, color: C.ink, align: 'center', alpha: a });
  }
  // 30 장: 왼쪽 모서리를 축으로 넘어감. 카드 중심 = 축 + cw·cosθ/2, 보이는 폭 = cw·|cosθ|
  const cs = Math.cos(Math.PI * fp), sx = Math.max(Math.abs(cs), 0.002);
  const pivot = cx - cw / 2;
  const kx = lerp(R.w / cw, 1, mv), ky = lerp(R.h / ch, 1, mv);
  const ccx = fp > 0 ? pivot + cw * cs / 2 : lerp(tcx, cx, mv);
  const ccy = lerp(tcy, cy, mv);
  const lift = 1 + 0.06 * Math.sin(Math.PI * fp);         // 넘어가는 동안 살짝 들림
  const cardA = 1 - sv;
  if (cardA > 0) {
    ctx.save(); ctx.globalAlpha *= cardA; ctx.translate(ccx, ccy); ctx.scale(kx * sx, ky * lift);
    roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 22); ctx.fillStyle = cs >= 0 ? C.inkSoft : '#231E33'; ctx.fill();
    // 칸의 SUN 띠·아이콘은 커지며 사라짐
    const ha = 1 - mv;
    if (ha > 0) {
      ctx.save(); ctx.clip(); ctx.globalAlpha *= ha; ctx.fillStyle = C.lime; ctx.fillRect(-cw / 2, -ch / 2, cw, 52 / ky); ctx.restore();
    }
    ctx.lineWidth = 5 / Math.max(kx, 0.3); ctx.strokeStyle = mixColor(C.lime, C.lav, mv); ctx.stroke(); ctx.restore();
    if (1 - mv > 0) {
      text(ctx, T.s16.tileHead, ccx, lerp(R.y + 40, cy - ch / 2 + 40, mv), { fam: FONT.en, size: 38, color: C.ink, align: 'center', alpha: (1 - mv) * cardA });
      tileIcons(ctx, ccx, lerp(R.y + 208, cy + ch / 2 - 20, mv), 1, (1 - mv) * cardA);
    }
  }
  // 30 숫자(뒤집혀도 거울글자가 되지 않게 폭만 줄임)
  const nx = lerp(ccx, S17.n30.x, sv), ny = lerp(lerp(R.y + 160, cy + base, mv), S17.n30.y, sv);
  const nSize = lerp(lerp(112, 360, mv), 320, sv);
  ctx.save(); ctx.translate(nx, ny); ctx.scale(lerp(sx, 1, sv), lerp(lift, 1, sv));
  text(ctx, T.s17.closeNum, 0, 0, { fam: FONT.en, size: nSize, color: mixColor(C.lime, C.cream, mv), align: 'center' });
  ctx.restore();
}
function s1516char(ctx, f) {
  const c15 = sc('s15'), c16 = sc('s16').cues;
  const { st, cam } = secRunner(f);
  const x = st.dotX - cam;
  const g15 = trackTop(secTrack(f))(SEC.x) + 30;
  const t = inv(sc('s15').cues.toRanks, sc('s16').start, f);
  const g16 = 860, x16 = 1600;
  if (f < sc('s16').start) {
    pose(env, ctx, '02_back', lerp(x, x16, E.inOutC(t)), lerp(g15, g16, E.inOutC(t)), lerp(SEC.S, 430, t), { glow: 0.9, dy: -Math.sin(Math.PI * t) * 60 });
    return;
  }
  const a = 1 - ramp(f, c16.flip, 12);
  let k = 0; c16.poses.forEach((p, i) => { if (f >= p - 12) k = i; });
  pose(env, ctx, ['M44', 'M46', 'M47', 'M43'][k], x16, g16, 430, { glow: 0.9, alpha: a, dy: standDy(f, c16.poses.slice(1), 7, 50) });
}

// =====================================================================
// 17 마감과 결과 발표 / 18 처음 포스터로
// =====================================================================
const S17C = { S: 460, x: 1560, stride: 194, finish: 1680 };
const TRACK17 = { y0: 1000, y1: 930, amp: 12, freq: 0.8, phase: 0.25, fill: C.track, line: C.cream, lines: [36, 76], lineW: 4 };
function s17(ctx, f) {
  const c = sc('s17').cues, t7 = T.s17, out = c.heroPose - 4;
  bgInk(env, ctx);
  const g = 1 - ramp(f, out, 16);
  const tin = ramp(f, c.split, 12);
  const top = trackBand(ctx, TRACK17, tin * g);
  header(env, ctx, t7.label, 'dark', g, tin);
  // 결승선(체크무늬)
  if (tin * g > 0) {
    ctx.save(); ctx.globalAlpha *= tin * g;
    const x = S17C.finish, y0 = top(x) - 6, sq = 22;
    const flash = Math.max(0, 1 - Math.abs(f - (c.point - 14)) / 10);
    for (let r = 0; r * sq + y0 < H; r++) for (let k = 0; k < 2; k++) {
      ctx.fillStyle = (r + k) % 2 ? (flash > 0 ? mixColor(C.ink, C.lime, flash) : C.ink) : C.cream;
      ctx.fillRect(x + k * sq, y0 + r * sq, sq, sq);
    }
    ctx.restore();
  }
  // 30 / 31 (16에서 넘어옴)
  ctx.save(); ctx.globalAlpha *= g;
  if (f < c.split + 14) flip3031(ctx, f);
  else {
    const b = S17.band;
    ctx.save(); ctx.translate(b.cx, b.cy); ctx.transform(1, 0, -SKEW, 1, 0, 0); ctx.fillStyle = C.lav; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
    text(ctx, t7.announceNum, S17.n31.x, S17.n31.y, { fam: FONT.en, size: 380, color: C.ink, align: 'center' });
    text(ctx, t7.closeNum, S17.n30.x, S17.n30.y, { fam: FONT.en, size: 320, color: C.cream, align: 'center' });
  }
  ctx.restore();
  const a1 = both(f, c.split + 12, out, 10, 14), a2 = both(f, c.split + 24, out, 10, 14);
  text(ctx, t7.close, S17.n30.x, 790, { fam: FONT.bodyXB, size: 56, color: C.cream, align: 'center', alpha: a1.a, dy: a1.dy });
  const aw = fitSize(ctx, t7.announce, FONT.bodyXB, 60, 48, (S17C.x - 200 - S17.band.cx) * 2);
  text(ctx, t7.announce, S17.band.cx, 822, { fam: FONT.bodyXB, size: aw, color: C.lime, align: 'center', alpha: a2.a, dy: a2.dy });
  // 31 공개 강박: 반짝 + 꽃가루
  burst(ctx, f, c.split + 4, S17.n31.x, 520, C.lime, 330, 16);
  confetti(ctx, f, c.split + 2, S17.n31.x, 300, 40, 90);
  // 결승선 통과: 꽃가루
  ctx.save(); ctx.globalAlpha *= g;
  confetti(ctx, f, c.confetti, S17C.finish + 22, top(S17C.finish) - 10, 48, 96);
  confetti(ctx, f, c.confetti + 48, S17C.finish - 260, top(S17C.finish - 260) - 10, 30, 80);
  ctx.restore();
  twinkles(ctx, f, [[1820, 260, 20, C.lime, 0], [1480, 230, 16, C.lav, 1], [1880, 560, 14, C.cream, 2]], tin * g);
}
function posterRect18() {
  const h = 920, w = h * env.poster.width / env.poster.height;
  return { x: 120, y: 80, w, h };
}
function heroTarget() {
  const R = posterRect18(), hr = A.poster.heroRect;
  const D = hr[2] * R.w;
  const S = D / A.poses['00_hero'].size;
  return { left: R.x + hr[0] * R.w, gy: R.y + hr[1] * R.h + A.poses['00_hero'].ground * D, S };
}
function s17char(ctx, f) {
  const c = sc('s17').cues, P = A.poses;
  const gy = trackTop(TRACK17)(S17C.x) + 28;
  if (f < c.runIn) return;
  if (f < c.point) {
    const xRef = S17C.x + (P['10_run_B'].foot - P['10_run_B'].dot[0]) * S17C.S;
    const st = runState(env, f, c.point, xRef, S17C.S, S17C.stride);
    return drawRun(env, ctx, st, 0, gy, S17C.S, { glow: 0.9 });
  }
  if (f < c.heroPose) return pose(env, ctx, f < c.point + 36 ? 'M12' : 'M55', S17C.x, gy, S17C.S, { glow: 0.9, dy: standDy(f, [c.point + 48], 7, 50) * (1 - inv(c.heroPose - 8, c.heroPose, f)) });
  // 첫 장면의 달리기 자세(00_hero) → 포스터 속 같은 자리로 뛰어듦(16프레임), 포스터가 열리면 그림에 녹아듦
  const D0 = poseSize(env, '00_hero', S17C.S);
  const H0 = { left: S17C.x - P['00_hero'].dot[0] * D0, gy, S: S17C.S };
  const T1 = heroTarget();
  const t = E.inOutC(inv(c.heroPose, c.toPoster - 8, f));
  const a = 1 - ramp(f, c.toPoster - 8, 7, E.inOutC);
  if (a <= 0) return;
  pose(env, ctx, '00_hero', lerp(H0.left, T1.left, t), lerp(H0.gy, T1.gy, t), lerp(H0.S, T1.S, t),
    { mode: 'left', glow: 0.9 * (1 - t), alpha: a, dy: -Math.sin(Math.PI * t) * 70 });
}
// 포스터가 주인공의 물음표 점에서 원형으로 열림(시작 장면의 원형 전환과 짝)
function posterReveal(ctx, f) {
  const c = sc('s17').cues, R = posterRect18();
  const t = E.inOutC(inv(c.toPoster - 14, c.toPoster, f));
  if (t <= 0) return;
  const T1 = heroTarget(), P = A.poses['00_hero'];
  const D = poseSize(env, '00_hero', T1.S);
  const hx = T1.left + P.dot[0] * D, hy = T1.gy - P.ground * D + P.dot[1] * D;
  const rMax = Math.max(...[[R.x, R.y], [R.x + R.w, R.y], [R.x, R.y + R.h], [R.x + R.w, R.y + R.h]].map(([x, y]) => Math.hypot(x - hx, y - hy)));
  const r = lerp(D * 0.28, rMax + 4, t);
  ctx.save();
  ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(env.poster, R.x, R.y, R.w, R.h);
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(R.x - 10, R.y - 10, R.w + 20, R.h + 20); ctx.clip();
  ctx.globalAlpha = 1 - t; ctx.strokeStyle = C.lime; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function s18(ctx, f) {
  const c = sc('s18').cues, t8 = T.s18;
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  const R = posterRect18();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(env.poster, R.x, R.y, R.w, R.h);
  const x = R.x + R.w + 84, maxW = W - M - x;
  const a = enter(f, c.title, 14), b = enter(f, c.period, 14), d = enter(f, c.room, 14);
  const size = fitSize(ctx, t8.title, FONT.title, 130, 115, maxW);
  text(ctx, t8.title, x, 486, { fam: FONT.title, size, color: C.cream, skew: SKEW, alpha: a.a, dy: a.dy });
  pill(ctx, t8.period, x, 604, { fam: FONT.en, size: 66, bg: C.lav, fg: C.ink, alpha: b.a, dy: b.dy, h: 92 });
  text(ctx, t8.room, x, 752, { fam: FONT.bodyXB, size: 64, color: C.lime, alpha: d.a, dy: d.dy });
  const st = ramp(f, c.room + 6, c.still - c.room - 6, E.outC);
  star(ctx, 1700, 292, 34 * E.outBack(st), C.lav, st);
  star(ctx, 1790, 870, 18 * E.outBack(st), C.lime, st);
}

// =====================================================================
// 전체 합성
// =====================================================================
export function setup(e) {
  env = e; T = e.text; A = e.anchors;
  env.scenes = {};
  for (const s of e.timeline.scenes) env.scenes[s.id] = s;
  if (e.timeline.beat) Object.assign(clock.beat, e.timeline.beat);
}
// 장면이 바뀌는 박(강박 포함)마다 화면이 살짝 튀었다 돌아옴
const PUNCH = ['s02', 's02b', 's03', 's04', 's05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16', 's17'];
// 트랙이 보이는 장면 전환 박에는 속도선이 트랙 위를 스침(달리는 방향, 오른쪽→왼쪽)
const WHOOSH = ['s04', 's05', 's06', 's07', 's08', 's10', 's11', 's12', 's13', 's14', 's17'];
function punchAt(f) {
  const ps = PUNCH.map(id => sc(id).start).concat([cue('s09', 'shh'), cue('s09', 'secret')]);
  let k = 1;
  for (const p of ps) if (f >= p && f < p + 16) k = Math.max(k, 1 + 0.045 * Math.exp(-(f - p) / 4));
  return k;
}
export function renderFrame(ctx, f) {
  const s = id => sc(id).start;
  clock.f = f;
  ctx.save();
  const pk = punchAt(f);
  if (pk > 1) { ctx.translate(W / 2, H / 2); ctx.scale(pk, pk); ctx.translate(-W / 2, -H / 2); }
  drawScenes(ctx, f);
  ctx.restore();
  ctx.save();
  for (const id of WHOOSH) {
    const p = s(id);
    if (f >= p - 2 && f < p + 20) streaks(ctx, f, p - 2, [[1010, 560, 12, 0], [1046, 380, 10, 0.12], [1070, 480, 12, 0.24]], 20);
  }
  ctx.restore();
}
function whip(ctx, f, f0, dur, drawA, drawB) {
  const t = E.inOutC(inv(f0, f0 + dur, f)), dx = W * t;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W - dx, H); ctx.clip(); ctx.translate(-dx, 0); drawA(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(W - dx, 0, dx, H); ctx.clip(); ctx.translate(W - dx, 0); drawB(); ctx.restore();
  // 이음매의 라임 띠 + 속도선
  const sx = W - dx;
  ctx.save(); ctx.fillStyle = C.lime; ctx.beginPath(); ctx.moveTo(sx - 10, 0); ctx.lineTo(sx + 26, 0); ctx.lineTo(sx - 30, H); ctx.lineTo(sx - 66, H); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.save(); ctx.globalAlpha = Math.sin(Math.PI * t) * 0.8; ctx.fillStyle = C.cream;
  for (let i = 0; i < 9; i++) { const y = 80 + i * 112 + hash(i) * 40, len = 200 + hash(i + 9) * 400; ctx.fillRect(sx + 40 + hash(i + 3) * 300, y, len, 4); }
  ctx.restore();
}
function drawScenes(ctx, f) {
  const s = id => sc(id).start;
  ctx.save();
  if (f < s('s02')) {
    s01(ctx, f);
  } else if (f < s('s02b')) {
    s02(ctx, f);
    soleCover(ctx, f);
  } else if (f < s('s02b') + 14) {
    // 첫 강박: 발 밑 출석 칸에서 고리가 퍼지며 어워즈 장면으로
    const { cam, cellW } = s02run(f);
    const top = trackTop(S02.track);
    const cx = cellW - cam, cy = top(cx) + 44;
    const t = inv(s('s02b'), s('s02b') + 12, f);
    const r = 40 + 2300 * E.outC(t);
    s02(ctx, f);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    s02b(ctx, f); s02bchar(ctx, f);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = C.lime; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  } else if (f < s('s03') - 8) {
    s02b(ctx, f); s02bchar(ctx, f);
  } else if (f < s('s03') + 6) {
    // 휙: 어워즈 장면이 왼쪽으로 빠지고 공개 01이 오른쪽에서 들어옴(달리는 방향)
    whip(ctx, f, s('s03') - 8, 14, () => { s02b(ctx, f); s02bchar(ctx, f); }, () => { s03(ctx, f); s0304char(ctx, f); });
  } else if (f < s('s04')) {
    s03(ctx, f); s0304char(ctx, f);
  } else if (f < s('s05')) {
    s04(ctx, f); s0304char(ctx, f);
  } else if (f < s('s06')) {
    s05(ctx, f);
  } else if (f < s('s07')) {
    s06(ctx, f);
    const c = sc('s06').cues;
    // 배경: 체크된 사진 자리에서 잉크색이 퍼짐(상장 장면 준비)
    const t = ramp(f, c.toCertificate + 4, s('s07') - c.toCertificate - 6, E.inOutC);
    if (t > 0) {
      const q = QUAD[1];
      const x0 = lerp(q.cx - 140, 0, t), y0 = lerp(q.cy - 160, 0, t), x1 = lerp(q.cx + 140, W, t), y1 = lerp(q.cy + 160, H, t);
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); bgInk(env, ctx);
      trackBand(ctx, DARK_TRACK, t); ctx.restore();
    }
    checkedPhoto(ctx, f);
  } else if (f < s('s08')) {
    s07(ctx, f); s07char(ctx, f);
  } else if (f < s('s09')) {
    const c = sc('s08').cues;
    const t = ramp(f, c.descend, sc('s08').end - c.descend, E.inC);
    ctx.save();
    if (t > 0) {
      // 시점이 주인공 뒤로 내려옴
      const gy = gyDark(), px = S07.x, py = gy - 0.45 * S07.S;
      const z = 1 + 1.6 * t;
      ctx.translate(lerp(px, W / 2, t), lerp(py, 300, t)); ctx.scale(z, z); ctx.translate(-px, -py);
    }
    s08(ctx, f);
    ctx.restore();
    ctx.fillStyle = `rgba(16,14,24,${0.82 * ramp(f, c.descend + 8, sc('s08').end - c.descend - 8, E.inQ)})`; ctx.fillRect(0, 0, W, H);
  } else if (f < s('s10')) {
    s09(ctx, f); s09char(ctx, f); s09pops(ctx, f);
    if (f < s('s09') + 10) { ctx.fillStyle = `rgba(16,14,24,${0.55 * (1 - ramp(f, s('s09'), 10))})`; ctx.fillRect(0, 0, W, H); }
    secretChar(ctx, f);
  } else if (f < s('s15')) {
    const i = f < s('s11') ? 0 : f < s('s12') ? 1 : f < s('s13') ? 2 : f < s('s14') ? 3 : 4;
    secretScene(ctx, f, i);
    secretChar(ctx, f);
  } else if (f < s('s16')) {
    s15(ctx, f);
    s16lanes(ctx, f, ramp(f, sc('s15').cues.toRanks + 10, s('s16') - sc('s15').cues.toRanks - 10));
    s1516char(ctx, f);
  } else if (f < s('s17')) {
    s16(ctx, f); s1516char(ctx, f);
  } else if (f < s('s18')) {
    s17(ctx, f); posterReveal(ctx, f); s17char(ctx, f);
  } else {
    s18(ctx, f);
    s17char(ctx, f);
  }
  ctx.restore();
}
