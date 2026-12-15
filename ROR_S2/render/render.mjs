// ROR 시크릿 어워즈 S2 — 렌더러
//   npm run render                    → out/ROR_S2_SecretAwards_4K.mp4 (3840x2160, 60fps, 57.600초, H.264 + AAC)
//   node render/render.mjs --scale 1  → 1920x1080 판(빠른 확인용)
//   npm run stills                    → out/stills/ 에 확인용 프레임 PNG
//   node render/render.mjs --stills 0,191,3455
//   node render/render.mjs --from 1900 --to 2400 --out out/part.mp4   (일부 구간만, 음악도 같은 위치)
//   node render/render.mjs --workers 4  (병렬 렌더, 기본값은 CPU 수)
import { createCanvas } from '@napi-rs/canvas';
import { spawn } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, ROOT } from './env.mjs';

const SELF = fileURLToPath(import.meta.url);

// 확인용 기본 프레임(문서의 핵심 프레임 + 장면 전환)
const KEY = [0, 94, 142, 154, 166, 178, 190, 191, 200, 215, 228, 239, 287, 300, 346, 360, 381, 382, 388, 396,
  430, 478, 526, 574, 670, 740, 766, 800, 862, 958, 1000, 1030, 1053, 1100, 1150, 1180, 1246, 1270, 1342, 1400,
  1438, 1534, 1630, 1680, 1710, 1726, 1790, 1822, 1880, 1918, 1942, 1990, 2038, 2062, 2110, 2134, 2206, 2253, 2280,
  2295, 2301, 2340, 2397, 2493, 2589, 2620, 2685, 2740, 2760, 2781, 2829, 2860, 2877, 2901, 2949, 3021, 3030, 3040,
  3060, 3069, 3100, 3166, 3200, 3261, 3275, 3285, 3300, 3357, 3455];

function parseArgs(a) {
  const o = {};
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (!k.startsWith('--')) continue;
    const v = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
    o[k.slice(2)] = v;
  }
  return o;
}

// ---------------- 작업자: 프레임을 그려 RGBA 버퍼로 돌려줌 ----------------
if (!isMainThread) {
  const env = await loadEnv(workerData || {});
  const { W, H } = env.size;
  const cv = createCanvas(W, H), ctx = cv.getContext('2d');
  parentPort.on('message', f => {
    if (f == null) { process.exit(0); }
    env.renderFrame(ctx, f);
    const buf = cv.data();
    const copy = new Uint8Array(buf.length); copy.set(buf);
    parentPort.postMessage({ f, buf: copy }, [copy.buffer]);
  });
  parentPort.postMessage({ ready: true });
}

// ---------------- 메인 ----------------
if (isMainThread) {
  const args = parseArgs(process.argv.slice(2));
  const envOpt = { scale: args.scale ? Number(args.scale) : undefined };
  const env = await loadEnv(envOpt);
  const TL = env.timeline;
  const { W, H } = env.size;

  if (args.stills) {
    const list = args.stills === true ? KEY : String(args.stills).split(',').map(Number);
    const dir = path.join(ROOT, args.dir || 'out/stills');
    fs.mkdirSync(dir, { recursive: true });
    const cv = createCanvas(W, H), ctx = cv.getContext('2d');
    const t0 = Date.now();
    for (const f of list) {
      env.renderFrame(ctx, f);
      fs.writeFileSync(path.join(dir, `f${String(f).padStart(4, '0')}.png`), cv.encodeSync('png'));
    }
    console.log(`${list.length} stills → ${path.relative(ROOT, dir)} (${((Date.now() - t0) / list.length).toFixed(0)} ms/frame)`);
    process.exit(0);
  }

  const from = Number(args.from ?? 0), to = Number(args.to ?? TL.frames - 1);
  const n = to - from + 1;
  const out = path.join(ROOT, args.out || (env.scale >= 2 ? 'out/ROR_S2_SecretAwards_4K.mp4' : 'out/ROR_S2_SecretAwards.mp4'));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const fps = TL.fps;
  const audio = path.join(ROOT, TL.audio);
  const stillAt = TL.scenes.find(s => s.id === 's18').cues.still;
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-stats',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-ss', (from / fps).toFixed(6), '-i', audio,
    '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', args.preset || (env.scale >= 2 ? 'medium' : 'slow'), '-crf', String(args.crf || (env.scale >= 2 ? 17 : 16)),
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', env.scale >= 2 ? '5.2' : '4.2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
    '-g', '120', '-bf', '2',
    // 마지막 정지 구간(F3357~) 첫 프레임에 키프레임: 정지 구간 안에 다른 키프레임이 생기지 않아 99프레임이 똑같이 풀림
    // 그 뒤 프레임은 양자화를 가장 거칠게(q=51) 둬서 덧칠할 것이 0이 되게 함 → 키프레임 그림을 그대로 복사(전부 건너뜀 블록)
    ...(stillAt > from && stillAt < to ? ['-force_key_frames', `expr:eq(n,${stillAt - from})`, '-x264-params', `zones=${stillAt - from + 1},${to - from},q=51`] : []),
    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
    '-t', (n / fps).toFixed(6),
    '-movflags', '+faststart',
    out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const nW = Math.max(1, Math.min(Number(args.workers || os.cpus().length), 8));
  const workers = [];
  for (let i = 0; i < nW; i++) workers.push(new Worker(SELF, { workerData: envOpt }));
  await Promise.all(workers.map(w => new Promise(r => w.once('message', r))));

  const done = new Map();
  let next = from, written = from;
  const t0 = Date.now();
  const write = buf => new Promise(r => { if (ff.stdin.write(Buffer.from(buf.buffer, buf.byteOffset, buf.length))) r(); else ff.stdin.once('drain', r); });
  await new Promise((resolve, reject) => {
    ff.on('error', reject);
    let flushing = false;
    const flush = async () => {
      if (flushing) return; flushing = true;
      while (done.has(written)) {
        const b = done.get(written); done.delete(written);
        await write(b);
        written++;
        if ((written - from) % 120 === 0) process.stderr.write(`\rframe ${written}/${to + 1}  ${((written - from) / ((Date.now() - t0) / 1000)).toFixed(1)} fps   `);
        // 빈 작업자에게 다음 프레임
        for (const w of workers) if (w._idle && next <= to && done.size < nW * 3) { w._idle = false; w.postMessage(next++); }
      }
      flushing = false;
      if (written > to) resolve();
    };
    for (const w of workers) {
      w.on('message', m => {
        done.set(m.f, m.buf);
        if (next <= to && done.size < nW * 3) w.postMessage(next++); else w._idle = true;
        flush();
      });
      w.on('error', reject);
      w._idle = false;
      if (next <= to) w.postMessage(next++); else w._idle = true;
    }
  });
  for (const w of workers) w.postMessage(null);
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log(`\n${n} frames → ${path.relative(ROOT, out)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
