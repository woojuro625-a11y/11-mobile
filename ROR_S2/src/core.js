// 공통 도구: 이징, 색, 글자 조판, 트랙, 포즈 그리기.
// Node(@napi-rs/canvas)와 브라우저 미리보기에서 같은 코드를 씁니다.

export const W = 1920, H = 1080;
export const C = {
  lav: '#BBA6FF', lavLight: '#DCD1FF', track: '#7745EE', ink: '#100E18',
  cream: '#FFF6E4', lime: '#DCFF29', dim: '#3A3350', inkSoft: '#1C1828',
};
export const FONT = {
  title: 'BlackHanSans',          // 굵은 제목(기울임)
  bodyXB: 'PretendardXB',         // 본문
  bodyB: 'PretendardB',
  bodyBlack: 'PretendardBlack',
  en: 'BarlowXBI',                // 굵고 폭이 좁은 영문·숫자(이탤릭)
  enUp: 'BarlowXB',
};
export const SKEW = 0.18;         // 제목 기울기(약 10도)
export const M = 100;             // 좌우 여백

// ---------- 수학 ----------
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, f) => (b === a ? (f >= b ? 1 : 0) : clamp((f - a) / (b - a)));
export const mod = (a, n) => ((a % n) + n) % n;
export const E = {
  linear: t => t,
  inQ: t => t * t,
  outQ: t => 1 - (1 - t) * (1 - t),
  inC: t => t * t * t,
  outC: t => 1 - Math.pow(1 - t, 3),
  inOutC: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  inBack: t => { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
  outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  inOutS: t => t * t * (3 - 2 * t),
};
// f0부터 dur 프레임 동안 0→1
export const ramp = (f, f0, dur, ease = E.outC) => ease(inv(f0, f0 + dur, f));
// 등장(투명도 + 살짝 위로) : 자리 잡은 뒤에는 위치 고정
export const enter = (f, f0, dur = 10) => { const t = ramp(f, f0, dur); return { a: t, dy: (1 - t) * 22 }; };
// 퇴장
export const leave = (f, f0, dur = 10) => { const t = ramp(f, f0, dur, E.inOutC); return { a: 1 - t, dy: -t * 16 }; };
export const both = (f, inF, outF, dIn = 10, dOut = 10) => {
  const i = enter(f, inF, dIn), o = outF == null ? { a: 1, dy: 0 } : leave(f, outF, dOut);
  return { a: i.a * o.a, dy: i.dy + o.dy };
};
// ---------- 박자(150BPM, 박=24프레임) ----------
// clock.f: 지금 그리는 프레임(renderFrame이 매 프레임 넣음), clock.beat: timeline.beat
export const clock = { f: 0, beat: { period: 24, first: 22, bar: 96, barFirst: 94 } };
/** 박 정보: k=박 번호, ph=직전 박부터 0→1, bar=마디 번호, bph=마디 안 0→1 */
export function beatAt(f) {
  const B = clock.beat, t = (f - B.first) / B.period, u = (f - B.barFirst) / B.bar;
  return { k: Math.floor(t), ph: t - Math.floor(t), bar: Math.floor(u), bph: u - Math.floor(u) };
}
/** 박에 맞춰 살짝 통통 튀기(박에 착지). amp: 높이(px) */
export function bob(f, amp = 9) { const { ph } = beatAt(f); const s = Math.sin(Math.PI * ph); return -amp * s * s; }
/** land 프레임에 착지하는 한 번의 점프(dur 프레임 동안 공중) */
export function hopDy(f, land, dur = 18, h = 70) { const t = (f - (land - dur)) / dur; return t > 0 && t < 1 ? -h * Math.sin(Math.PI * t) : 0; }
/** 박 직후 0→1로 짧게 튀는 값(반짝임, 펄스) */
export function beatPulse(f, decay = 5) { return Math.exp(-beatAt(f).ph * decay); }

// 처음 dur 동안은 0, 이후 선형 증가하는 값(카메라 따라가기용 부드러운 출발)
export const softLinear = (f, f0, T) => (f <= f0 ? 0 : f < f0 + T ? ((f - f0) ** 2) / (2 * T) : f - f0 - T / 2);

// ---------- 글자 ----------
export function font(ctx, fam, size) { ctx.font = `${size}px ${fam}`; }
export function measure(ctx, text, fam, size) { font(ctx, fam, size); return ctx.measureText(text).width; }
// 최대 폭에 맞춰 크기 고르기(최소값 아래로는 내리지 않음)
export function fitSize(ctx, text, fam, maxSize, minSize, maxW) {
  let s = maxSize;
  while (s > minSize && measure(ctx, text, fam, s) > maxW) s -= 1;
  return s;
}
/**
 * 글자 한 덩어리 그리기. o: {fam,size,color,skew,align,alpha,dy,stroke}
 * skew는 기준선을 축으로 앞으로 기울임
 */
export function text(ctx, str, x, y, o) {
  const a = o.alpha == null ? 1 : o.alpha;
  if (!str) return 0;
  font(ctx, o.fam, o.size);
  const w = ctx.measureText(str).width;
  if (a <= 0.001) return w;
  ctx.save();
  ctx.globalAlpha *= a;
  let x0 = x;
  if (o.align === 'center') x0 = x - w / 2;
  else if (o.align === 'right') x0 = x - w;
  ctx.translate(x0, y + (o.dy || 0));
  if (o.skew) ctx.transform(1, 0, -o.skew, 1, 0, 0);
  ctx.textBaseline = 'alphabetic';
  if (o.stroke) {
    ctx.lineWidth = o.stroke; ctx.strokeStyle = o.color; ctx.lineJoin = 'round';
    ctx.strokeText(str, 0, 0);
  } else {
    ctx.fillStyle = o.color;
    ctx.fillText(str, 0, 0);
  }
  ctx.restore();
  return w;
}
/** 여러 조각을 한 줄로: runs=[{t,color,fam,size,alpha}] 기본값은 o. 각 조각의 x 위치를 돌려줌 */
export function layoutRuns(ctx, runs, o) {
  let x = 0; const pos = [];
  for (const r of runs) {
    const w = measure(ctx, r.t, r.fam || o.fam, r.size || o.size);
    pos.push({ x, w }); x += w;
  }
  return { pos, width: x };
}
export function runs(ctx, rs, x, y, o) {
  const L = layoutRuns(ctx, rs, o);
  let x0 = x;
  if (o.align === 'center') x0 = x - L.width / 2;
  else if (o.align === 'right') x0 = x - L.width;
  rs.forEach((r, i) => {
    const dyRun = r.dy || 0;
    text(ctx, r.t, x0 + L.pos[i].x + (o.skew ? 0 : 0), y + dyRun, {
      ...o, ...r, align: 'left', fam: r.fam || o.fam, size: r.size || o.size, color: r.color || o.color,
      alpha: (o.alpha == null ? 1 : o.alpha) * (r.alpha == null ? 1 : r.alpha),
    });
  });
  return { x0, width: L.width, pos: L.pos.map(p => ({ x: x0 + p.x, w: p.w })) };
}

// 기울어진 띠(라벨) : 글자 뒤 평행사변형
export function pill(ctx, str, x, cy, o) {
  const a = o.alpha == null ? 1 : o.alpha;
  font(ctx, o.fam, o.size);
  const tw = ctx.measureText(str).width;
  const padX = o.padX == null ? o.size * 0.55 : o.padX;
  const h = o.h || o.size * 1.45;
  const w = tw + padX * 2;
  let x0 = x;
  if (o.align === 'center') x0 = x - w / 2; else if (o.align === 'right') x0 = x - w;
  if (a > 0.001) {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(0, o.dy || 0);
    const k = (o.skew == null ? SKEW : o.skew) * h;
    ctx.beginPath();
    ctx.moveTo(x0 + k / 2, cy - h / 2); ctx.lineTo(x0 + w + k / 2, cy - h / 2);
    ctx.lineTo(x0 + w - k / 2, cy + h / 2); ctx.lineTo(x0 - k / 2, cy + h / 2); ctx.closePath();
    if (o.bg) { ctx.fillStyle = o.bg; ctx.fill(); }
    if (o.border) { ctx.lineWidth = o.borderW || 4; ctx.strokeStyle = o.border; ctx.stroke(); }
    ctx.restore();
    text(ctx, str, x0 + padX, cy + o.size * 0.36, { fam: o.fam, size: o.size, color: o.fg, alpha: a, dy: o.dy, skew: o.textSkew || 0 });
  }
  return { x: x0, w, h };
}

// ---------- 배경 ----------
let halftoneCache = {};
export function halftone(env, ctx, color, alpha = 1, corner = 'tr') {
  const key = color + corner;
  const cw = 820, ch = 560;
  if (!halftoneCache[key]) {
    const k = env.scale || 1, cv = env.createCanvas(cw * k, ch * k), g = cv.getContext('2d');
    g.scale(k, k);
    g.fillStyle = color;
    const step = 18;
    for (let y = 0; y < ch; y += step) for (let x = 0; x < cw; x += step) {
      const ox = (Math.floor(y / step) % 2) * step / 2;
      const px = x + ox, py = y;
      const dx = corner === 'tr' ? (cw - px) / cw : px / cw, dy = py / ch;
      const d = Math.hypot(dx * 1.0, dy * 1.25);
      const r = 6.2 * Math.max(0, 1 - d * 1.15);
      if (r > 0.4) { g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill(); }
    }
    halftoneCache[key] = cv;
  }
  const cv = halftoneCache[key];
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.drawImage(cv, corner === 'tr' ? W - cw : 0, 0, cw, ch);
  ctx.restore();
}
export function bgInk(env, ctx) {
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  halftone(env, ctx, '#2B2540', 0.9);
}
export function bgLav(env, ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#D9CEFF'); g.addColorStop(0.55, '#C6B4FF'); g.addColorStop(1, C.lav);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  halftone(env, ctx, '#A48BF7', 0.55);
}

// 상단 머리말
export function header(env, ctx, label, theme, alpha = 1, labelAlpha = 1) {
  if (alpha <= 0) return;
  const T = env.text.header;
  const col = theme === 'light' ? C.ink : C.lav;
  ctx.save(); ctx.globalAlpha *= alpha;
  const w = text(ctx, T.brand, M, 116, { fam: FONT.en, size: 44, color: col });
  text(ctx, T.season, M + w + 34, 116, { fam: FONT.en, size: 44, color: col });
  ctx.globalAlpha *= 0.35; ctx.fillStyle = col; ctx.fillRect(M, 152, W - 2 * M, 2);
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= alpha * labelAlpha;
  const lw = measure(ctx, label, FONT.bodyB, 38);
  text(ctx, label, W - M, 114, { fam: FONT.bodyB, size: 38, color: col, align: 'right' });
  // 체크무늬 표시
  const ix = W - M - lw - 30 - 96;
  const bt = beatAt(clock.f), on = ((bt.k % 3) + 3) % 3, pz = beatPulse(clock.f, 6), ga = ctx.globalAlpha;
  for (let i = 0; i < 3; i++) {
    const bx = ix + i * 32, by = 92;
    ctx.fillStyle = theme === 'light' ? C.ink : C.lime;
    ctx.globalAlpha = ga * (i === on ? 1 : 0.45 + 0.25 * (1 - pz));
    ctx.beginPath(); ctx.moveTo(bx + 8, by); ctx.lineTo(bx + 26, by); ctx.lineTo(bx + 18, by + 10); ctx.lineTo(bx, by + 10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 4 + 10, by + 12); ctx.lineTo(bx + 14 + 10, by + 12); ctx.lineTo(bx + 6 + 10, by + 22); ctx.lineTo(bx - 4 + 10, by + 22); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 4꼭지 별
export function star(ctx, x, y, r, color, alpha = 1, thin = 0.22) {
  if (alpha <= 0 || r <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath();
  const k = r * thin;
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k * 0.35, y - k * 0.35, x + r, y);
  ctx.quadraticCurveTo(x + k * 0.35, y + k * 0.35, x, y + r);
  ctx.quadraticCurveTo(x - k * 0.35, y + k * 0.35, x - r, y);
  ctx.quadraticCurveTo(x - k * 0.35, y - k * 0.35, x, y - r);
  ctx.fill(); ctx.restore();
}
// 속도선(라임 사선 두 줄)
export function speedLines(ctx, x, y, len, color, alpha = 1, prog = 1) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  for (let i = 0; i < 2; i++) {
    const L = len * (i ? 0.72 : 1) * prog, yy = y + i * 22, xx = x + i * 30;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + L, yy - 8); ctx.lineTo(xx + L, yy - 2); ctx.lineTo(xx, yy + 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- 트랙 ----------
/**
 * 화면 아래 물결 트랙. o: {y0,y1,amp,freq,phase,fill,line,lines,lineW,lift}
 * 반환: top(x) 함수
 */
export function trackTop(o) {
  return x => {
    const u = x / W;
    const s = u * u * (3 - 2 * u);
    return lerp(o.y0, o.y1, s) + o.amp * Math.sin(Math.PI * 2 * (o.freq * u + o.phase)) - (o.lift || 0);
  };
}
export function trackBand(ctx, o, alpha = 1) {
  const top = trackTop(o);
  if (alpha <= 0) return top;
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.moveTo(-20, top(-20));
  for (let x = 0; x <= W + 20; x += 16) ctx.lineTo(x, top(x));
  ctx.lineTo(W + 20, H + 40); ctx.lineTo(-20, H + 40); ctx.closePath();
  ctx.fillStyle = o.fill; ctx.fill();
  ctx.strokeStyle = o.line; ctx.lineWidth = o.lineW || 4; ctx.globalAlpha *= o.lineAlpha == null ? 0.9 : o.lineAlpha;
  for (const d of o.lines) {
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 16) {
      const y = top(x) + d * (1 + 0.06 * Math.sin(Math.PI * 2 * (x / W * 0.7 + 0.2)));
      if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  return top;
}
/** 트랙 눈금: 세계좌표 간격 spacing, cam 만큼 이동. lit(i,wx)→0..1 */
export function trackTicks(ctx, top, o, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  const s = o.spacing, start = Math.floor((o.cam - 40) / s) - 1, end = Math.ceil((o.cam + W + 40) / s) + 1;
  for (let i = start; i <= end; i++) {
    const wx = i * s, x = wx - o.cam;
    if (x < -30 || x > W + 30) continue;
    const y = top(x) + o.dy;
    const L = o.lit ? o.lit(i, wx) : 0;
    ctx.fillStyle = L > 0 ? C.lime : o.color;
    ctx.globalAlpha = alpha * (L > 0 ? 1 : o.alpha == null ? 0.55 : o.alpha);
    const h = o.h + L * 10, w = o.w + L * 4;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + 4, y - h / 2); ctx.lineTo(x + w / 2 + 4, y - h / 2);
    ctx.lineTo(x + w / 2 - 4, y + h / 2); ctx.lineTo(x - w / 2 - 4, y + h / 2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- 포즈 ----------
const glowCache = new Map();
function glowOf(env, name) {
  if (glowCache.has(name)) return glowCache.get(name);
  const img = env.poses[name];
  const n = img.width, m = Math.ceil(n / 60);
  const cv = env.createCanvas(n + 2 * m, img.height + 2 * m), g = cv.getContext('2d');
  const r = Math.max(2, n / 150);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.drawImage(img, m + Math.cos(a) * r, m + Math.sin(a) * r);
  }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = C.lav; g.fillRect(0, 0, cv.width, cv.height);
  const out = { cv, m };
  glowCache.set(name, out);
  return out;
}
/** 포즈 크기(px): 328px 캔버스 기준 S, 대표 포즈는 비율 보정 */
export function poseSize(env, name, S) { return S * (env.anchors.poses[name].size || 1); }
/**
 * 포즈 그리기.
 * o.mode: 'dot'(x=물음표 점 중심) | 'left'(x=이미지 왼쪽)
 * gy: 발바닥 기준선. o.dy: 위아래 이동(점프 등). o.glow: 어두운 배경 역광
 */
export function pose(env, ctx, name, x, gy, S, o = {}) {
  const img = env.poses[name]; if (!img) return null;
  const A = env.anchors.poses[name];
  const D = poseSize(env, name, S) * (o.scale || 1);
  const ox = o.mode === 'left' ? x : x - A.dot[0] * D;
  const oy = gy - A.ground * D + (o.dy || 0);
  const a = o.alpha == null ? 1 : o.alpha;
  if (a <= 0.001) return { ox, oy, D };
  ctx.save(); ctx.globalAlpha *= a;
  if (o.rot) { const px = ox + A.dot[0] * D, py = oy + A.dot[1] * D; ctx.translate(px, py); ctx.rotate(o.rot); ctx.translate(-px, -py); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (o.glow) {
    const G = glowOf(env, name), k = D / img.width;
    ctx.save(); ctx.globalAlpha *= o.glow;
    ctx.drawImage(G.cv, ox - G.m * k, oy - G.m * k, G.cv.width * k, G.cv.height * k);
    ctx.restore();
  }
  ctx.drawImage(img, ox, oy, D, D);
  ctx.restore();
  return { ox, oy, D, dotX: ox + A.dot[0] * D, dotY: oy + A.dot[1] * D };
}

// ---------- 달리기 사이클 ----------
// A→B→C→D 각 12프레임, 한 주기 48프레임, 디딤(B·D)은 24프레임 간격.
// fRef: B 디딤이 시작되는 프레임, xRef: 그때 디딤발의 세계 x. 오른쪽→왼쪽으로 진행.
// 디딤 동안 이미지는 움직이지 않으므로(세계 기준) 발이 바닥에서 밀리지 않습니다.
export const RUN = ['09_run_A', '10_run_B', '11_run_C', '12_run_D'];
export function runState(env, f, fRef, xRef, S, stride) {
  const P = env.anchors.poses;
  const D = S, u = D;
  const ps = fRef - 12;
  const p = mod(f - ps, 48), n = Math.floor((f - ps) / 48);
  const fB = P['10_run_B'].foot, fD = P['12_run_D'].foot;
  const plant = k => xRef - k * stride;
  const XB = c => plant(2 * c) - fB * u;
  const XD = c => plant(2 * c + 1) - fD * u;
  let name, left, lift = 0;
  if (p < 12) { const t = p / 12; name = RUN[0]; left = lerp(XD(n - 1), XB(n), E.inOutS(t)); lift = Math.sin(Math.PI * t) * 0.03 * S; }
  else if (p < 24) { name = RUN[1]; left = XB(n); }
  else if (p < 36) { const t = (p - 24) / 12; name = RUN[2]; left = lerp(XB(n), XD(n), E.inOutS(t)); lift = Math.sin(Math.PI * t) * 0.05 * S; }
  else { name = RUN[3]; left = XD(n); }
  const contact = p === 12 || p === 36;
  return { name, left, lift, p, contact, dotX: left + P[name].dot[0] * u };
}
// 달리기 그리기(세계 x에서 cam을 뺀 화면 좌표)
export function drawRun(env, ctx, st, cam, gy, S, o = {}) {
  return pose(env, ctx, st.name, st.left - cam, gy, S, { ...o, mode: 'left', dy: -st.lift + (o.dy || 0) });
}

// 사각 테두리 일부(뷰파인더 모서리)
export function corners(ctx, x0, y0, x1, y1, len, lw, color, alpha = 1, full = 0) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'square';
  const lx = Math.min(len + (x1 - x0) / 2 * full, (x1 - x0) / 2), ly = Math.min(len + (y1 - y0) / 2 * full, (y1 - y0) / 2);
  const seg = (ax, ay, bx, by) => { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); };
  ctx.beginPath();
  seg(x0, y0 + ly, x0, y0); seg(x0, y0, x0 + lx, y0);
  seg(x1 - lx, y0, x1, y0); seg(x1, y0, x1, y0 + ly);
  seg(x1, y1 - ly, x1, y1); seg(x1, y1, x1 - lx, y1);
  seg(x0 + lx, y1, x0, y1); seg(x0, y1, x0, y1 - ly);
  ctx.stroke(); ctx.restore();
}
export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
// 선을 처음부터 t만큼만 그리기(체크 표시 등)
export function strokePartial(ctx, pts, t, color, lw) {
  if (t <= 0) return;
  let total = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
  let rem = total * clamp(t);
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length && rem > 0; i++) {
    const l = seg[i - 1], k = Math.min(1, rem / l);
    ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k));
    rem -= l;
  }
  ctx.stroke(); ctx.restore();
}
