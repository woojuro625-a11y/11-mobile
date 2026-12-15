"""카드 블라인드 처리: private/cards/card_0N.(webp|png) -> cards/card_0N_blind.png
그림과 상 이름만 남기고 나머지 글자 영역은 흐림 → 큰 모자이크 → 블라인드 살 순서로 덮어
원래 글자를 되살릴 수 없게 만든다. 사용: python3 tools/blind_cards.py
"""
import json, os, sys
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
