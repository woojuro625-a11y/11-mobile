"""4K용 고해상도 사본 만들기(원본은 그대로 둠)
  포즈:   poses/*.png -> poses_hd/*.png (4배)
  포스터: --posters 를 붙이면 source/poster.png -> source/poster_hd.jpg (2배),
          source/poster_wide.png -> source/poster_wide_hd.jpg (4배)

Real-ESRGAN x4plus anime_6B (ONNX)로 색과 투명도(알파)를 각각 키웁니다.
그림을 새로 그리지 않고 선과 면만 또렷하게 키우는 용도입니다. 렌더러는 4K로 그릴 때 _hd 사본이 있으면 그것을 씁니다.

  pip install onnxruntime pillow numpy
  python3 tools/upscale_poses.py --model RealESRGAN_x4plus_anime_6B.onnx
  python3 tools/upscale_poses.py --model RealESRGAN_x4plus_anime_6B.onnx --posters
  python3 tools/upscale_poses.py --model RealESRGAN_x4plus_anime_6B.onnx --src motions --dst motions_hd --out-scale 2
  (모델: huggingface.co/julienkay/Real-ESRGAN-onnx 의 onnx/RealESRGAN_x4plus_anime_6B.onnx)
"""
import argparse, glob, os
import numpy as np
import onnxruntime as ort
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def run(sess, rgb, tile=256, pad=16):
    """rgb: HxWx3 float32 0..1 -> 4H x 4W x 3 (타일로 나눠 메모리 절약)"""
    h, w, _ = rgb.shape
    out = np.zeros((h * 4, w * 4, 3), np.float32)
    for y0 in range(0, h, tile):
        for x0 in range(0, w, tile):
            y1, x1 = min(h, y0 + tile), min(w, x0 + tile)
            ya, xa = max(0, y0 - pad), max(0, x0 - pad)
            yb, xb = min(h, y1 + pad), min(w, x1 + pad)
            inp = rgb[ya:yb, xa:xb].transpose(2, 0, 1)[None]
            res = sess.run(None, {sess.get_inputs()[0].name: inp})[0][0].transpose(1, 2, 0)
            out[y0 * 4:y1 * 4, x0 * 4:x1 * 4] = res[(y0 - ya) * 4:(y0 - ya) * 4 + (y1 - y0) * 4, (x0 - xa) * 4:(x0 - xa) * 4 + (x1 - x0) * 4]
    return np.clip(out, 0, 1)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--src', default=os.path.join(ROOT, 'poses'))
    ap.add_argument('--dst', default=os.path.join(ROOT, 'poses_hd'))
    ap.add_argument('--posters', action='store_true', help='포즈 대신 포스터 두 장을 키움')
    ap.add_argument('--out-scale', type=int, default=4, help='저장 배율(4배로 키운 뒤 이 배율로 줄여 저장, 예: 2)')
    ap.add_argument('--only', default='', help='쉼표로 나눈 파일 이름 앞부분만(예: M07,M12)')
    a = ap.parse_args()
    sess = ort.InferenceSession(a.model, providers=['CPUExecutionProvider'])
    if a.posters:
        for src, dst, k in [('poster.png', 'poster_hd.jpg', 2), ('poster_wide.png', 'poster_wide_hd.jpg', 4)]:
            im = Image.open(os.path.join(ROOT, 'source', src)).convert('RGB')
            big = run(sess, np.asarray(im).astype(np.float32) / 255)
            out = Image.fromarray((big * 255 + 0.5).astype(np.uint8), 'RGB')
            if k != 4: out = out.resize((im.size[0] * k, im.size[1] * k), Image.LANCZOS)
            out.save(os.path.join(ROOT, 'source', dst), quality=95)
            print(src, im.size, '->', out.size)
        return
    os.makedirs(a.dst, exist_ok=True)
    only = [x for x in a.only.split(',') if x]
    for p in sorted(glob.glob(os.path.join(a.src, '*.png'))):
        if only and not any(os.path.basename(p).startswith(o) for o in only): continue
        if os.path.exists(os.path.join(a.dst, os.path.basename(p))): continue
        im = Image.open(p).convert('RGBA')
        arr = np.asarray(im).astype(np.float32) / 255
        rgb, alpha = arr[..., :3], arr[..., 3]
        # 투명한 곳의 색이 가장자리로 번지지 않게 윤곽선 색(잉크)으로 채운 뒤 확대
        ink = np.array([16, 14, 24], np.float32) / 255
        rgb = rgb * alpha[..., None] + ink * (1 - alpha[..., None])
        big = run(sess, rgb)
        a4 = run(sess, np.repeat(alpha[..., None], 3, axis=2)).mean(axis=2)
        out = np.dstack([big, a4])
        img = Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')
        if a.out_scale != 4: img = img.resize((im.size[0] * a.out_scale, im.size[1] * a.out_scale), Image.LANCZOS)
        img.save(os.path.join(a.dst, os.path.basename(p)))
        print(os.path.basename(p), im.size, '->', img.size, flush=True)

if __name__ == '__main__':
    main()
