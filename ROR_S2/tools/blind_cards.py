"""카드 만들기: private/cards/card_0N.(webp|png) ->
  공개 카드(type public)  : cards/card_0N.png        (가리지 않음, 리터치만)
  시크릿 카드(type secret): cards/card_0N_blind.png  (그림과 상 이름만 남기고 나머지 글자 영역은
                            흐림 → 큰 모자이크 → 블라인드 살 순서로 덮어 원래 글자를 되살릴 수 없게 함)
리터치(data/cards.json 의 retouch): card_01 해 뒤의 햇살 줄무늬를 지우고 부드러운 하늘로 바꿈.
사용: pip install pillow numpy && python3 tools/blind_cards.py
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, 'data', 'cards.json'), encoding='utf-8'))
INK = (16, 14, 24)

def blind(region_img):
    w, h = region_img.size
    rgb = region_img.convert('RGB')
    rgb = rgb.filter(ImageFilter.GaussianBlur(16))
    block = 26
    small = rgb.resize((max(1, w // block), max(1, h // block)), Image.BILINEAR)
    rgb = small.resize((w, h), Image.NEAREST).filter(ImageFilter.GaussianBlur(2))
    over = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    d.rectangle([0, 0, w, h], fill=INK + (70,))
    for y in range(0, h, 24):                      # 블라인드 살
        d.rectangle([0, y, w, y + 11], fill=INK + (150,))
        d.line([0, y + 12, w, y + 12], fill=(187, 166, 255, 60), width=1)
    out = Image.alpha_composite(rgb.convert('RGBA'), over)
    return out

def calm_sun(im, cfg):
    """해 뒤로 퍼지는 햇살 줄을 지우고, 위는 주황·수평선 쪽은 밝은 노랑인 하늘 + 해 둘레의 은은한 빛 + 망점으로 바꾼다.
    해 원판, 구름, 캐릭터, 산은 그대로 둔다(주황·노랑 계열이고 채도가 높은 하늘 픽셀만 바꿈)."""
    A = np.asarray(im).astype(float)
    rgb = A[..., :3] / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-6; s = (mx - mn) / (mx + 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    H, W = mx.shape; yy, xx = np.mgrid[0:H, 0:W]
    X0, Y0, X1, HOR = cfg['sky']
    CX, CY, R = cfg['sun']
    disc = (xx - CX) ** 2 + (yy - CY) ** 2 < (R - 1) ** 2
    sky = (s > 0.28) & (h > 8) & (h < 60) & (xx >= X0) & (xx < X1) & (yy >= Y0) & (yy < HOR) & ~disc
    m = Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    m = (np.asarray(m) > 127) & (mx > 0.42) & ~disc & (yy < HOR) & (xx >= X0)
    t = np.clip((yy - Y0) / (HOR - Y0), 0, 1)[..., None]
    col = np.array([246, 150, 62]) / 255 * (1 - t) + np.array([255, 226, 140]) / 255 * t
    glow = np.clip(1 - (np.sqrt((xx - CX) ** 2 + (yy - CY) ** 2)[..., None] - R) / 170, 0, 1) ** 1.6
    col = col * (1 - 0.55 * glow) + np.array([255, 240, 190]) / 255 * 0.55 * glow
    p = 9; gx = (xx + yy) % p - p / 2; gy = (xx - yy) % p - p / 2
    dot = (gx ** 2 + gy ** 2) < (1.1 + 2.0 * (1 - glow[..., 0]) * (1 - t[..., 0] * 0.6)) ** 2
    col = np.where(dot[..., None], col * np.array([0.93, 0.86, 0.80]), col)
    mm = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)))[..., None] / 255
    new = np.where(m[..., None], col, rgb * (1 - mm) + col * mm)
    A[..., :3] = np.clip(new * 255, 0, 255)
    return Image.fromarray(A.astype(np.uint8), 'RGBA')

RETOUCH = {'calm_sun': calm_sun}

def main():
    src_dir = os.path.join(ROOT, 'private', 'cards')
    out_dir = os.path.join(ROOT, 'cards')
    os.makedirs(out_dir, exist_ok=True)
    for c in cfg['cards']:
        src = None
        for ext in ('.png', '.webp', '.jpg'):
            p = os.path.join(src_dir, c['file'] + ext)
            if os.path.exists(p): src = p; break
        if not src:
            print('없음:', c['file']); continue
        im = Image.open(src).convert('RGBA')
        for fn, rc in cfg.get('retouch', {}).get(c['file'], {}).items():
            im = RETOUCH[fn](im, rc)
        if c['type'] == 'public':
            out = os.path.join(out_dir, c['file'] + '.png')
            im.save(out, optimize=True)
            print('저장:', out)
            continue
        alpha = im.getchannel('A')
        for key, (x0, y0, x1, y1) in cfg['blind'].items():
            reg = im.crop((x0, y0, x1, y1))
            im.paste(blind(reg), (x0, y0))
        im.putalpha(alpha)
        out = os.path.join(out_dir, c['file'] + '_blind.png')
        im.save(out, optimize=True)
        print('저장:', out)

if __name__ == '__main__':
    main()
