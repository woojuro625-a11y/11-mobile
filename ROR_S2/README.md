# ROR 시크릿 어워즈 S2 — 모션 인포그래픽 (4K 3840×2160, 60fps)

- 결과물: `out/ROR_S2_SecretAwards_4K.mp4` — 3840×2160, 60fps, **57.600초(3456프레임)**, H.264 + AAC
- 음악: `source/Pace_Card_Riff.mp3`를 0초부터 정속으로 한 번(도입~잔향까지). 다른 소리는 넣지 않았습니다.
- 모든 장면은 코드로 그립니다(보드 JPG를 이어 붙이지 않음). 글자·숫자·트랙·도장·배번·사진 틀·투표 체크·상장·캐릭터가 각각 따로 움직입니다.
- 장면 좌표는 1920×1080 기준으로 쓰고, 렌더할 때 배율 2로 키워 4K로 그립니다(글자·도형은 벡터라 4K에서도 또렷함).

## 바로 쓰기

```bash
npm install          # 처음 한 번 (@napi-rs/canvas)
npm run render       # out/ROR_S2_SecretAwards_4K.mp4 (4코어 기준 약 15분)
npm run stills       # out/stills/ 에 핵심 프레임 PNG(4K)
npm run preview      # http://localhost:8080/preview.html 에서 재생·프레임 이동(1920×1080)
```

부분만 확인하기:

```bash
node render/render.mjs --scale 1                          # 1920×1080 판(빠름, out/ROR_S2_SecretAwards.mp4)
node render/render.mjs --stills 0,191,1918,3455           # 원하는 프레임만 PNG
node render/render.mjs --from 2301 --to 2780 --out out/secret.mp4   # 구간만 영상(음악도 같은 위치)
node render/render.mjs --preset veryfast --crf 22         # 빠른 시험 렌더
```

ffmpeg가 PATH에 있어야 합니다.

## 고치는 곳

| 바꾸고 싶은 것 | 파일 |
|---|---|
| 화면의 모든 문구(제목, 본문, 시크릿 상 이름) | `data/text.json` |
| 장면 시작·끝, 동작 타이밍(큐), 음악 박자표 | `data/timeline.json` (절대 프레임, 60fps) |
| 상 카드 위치·크기·기울기 | `data/cards.json` → `place` |
| 포즈 이미지의 물음표 점·발 위치, 가로 포스터의 밑창·별 위치 | `data/anchors.json` |
| 색, 글꼴, 여백, 공통 도형, 박자 도우미 | `src/core.js` |
| 장면별 배치와 움직임 | `src/scenes.js` (장면마다 함수 하나: `s01` … `s18`, 시크릿은 `secretScene`) |

문구를 바꾸면 제목 크기는 허용 범위(제목 115–170px) 안에서 자동으로 맞춰집니다.

## 폴더

```
source/    포스터(세로 poster.png, 가로 poster_wide.png), 음악, 4K용 고해상도 사본(*_hd.jpg)
poses/     캐릭터 포즈 PNG 13장(투명 배경, 원본)
poses_hd/  같은 포즈의 4배 고해상도 사본(4K 렌더에 씀)
cards/     상 카드 8장 — 블라인드 처리본(그림과 상 이름만 읽힘)
fonts/     Black Han Sans(제목), Pretendard(본문), Barlow Condensed(영문·숫자) — 모두 OFL
data/      문구·타이밍·기준점·카드 배치
src/       장면 코드(Node 렌더와 브라우저 미리보기가 같은 코드를 씀)
render/    렌더러(render.mjs), 글꼴·그림 로더(env.mjs), 미리보기 서버(serve.mjs)
tools/     카드 블라인드 처리, 4K용 고해상도 사본 만들기
ref/       기획서, 스토리보드 PDF, 포즈 시트
boards/    스토리보드 보드 이미지(참고용, 영상에는 쓰지 않음)
```

## 음악 박자에 맞춘 전환

`Pace_Card_Riff.mp3`는 150BPM입니다. 한 박 = 24프레임, 킥은 `프레임 % 24 == 22`, 마디(96프레임)는 F94부터.
강한 타격(F382 · F1246 · F2302 · F3070)에 장면이 바뀌고, 장면 안의 동작(글자 등장, 도장, 칸 열림, 주인공이 뛰어 착지하는 순간)도 박 위에 놓았습니다.
`data/timeline.json`의 `beat`가 박자표이고, `src/core.js`의 `beatAt / bob / hopDy / beatPulse`가 그 박자표를 읽습니다.

- 멈춰 선 주인공은 박마다 살짝 들썩이고, 큐마다 한 번 뛰어 박 위에 착지합니다(자세는 공중에서 바뀜, 발이 미끄러지지 않음).
- 화면 윗줄의 체크 표시 세 개가 박마다 하나씩 켜집니다.
- 그 밖의 배경 효과: 별 반짝임, 물음표 배번이 차례로 들썩임, 사진 위를 훑는 라임 테두리, 셔터 섬광, 결승선 꽃가루, 주간 달성 현황 막대.

## 상 카드 블라인드 처리

원본 카드(가려지지 않은 것)는 `private/cards/card_01.webp … card_08.webp`에만 두고 저장소에는 올리지 않습니다(`.gitignore`).
영상에는 `cards/card_0N_blind.png`만 쓰이며, 그림 영역과 상 이름 줄만 남기고 나머지(머리말, 태그, 배지, 설명 전체)는
흐림 → 모자이크 → 블라인드 살 순서로 덮어 글자를 되살릴 수 없게 했습니다. 가릴 영역은 `data/cards.json`의 `keep` / `blind`.

```bash
pip install pillow
python3 tools/blind_cards.py     # private/cards → cards/*_blind.png 다시 만들기
```

- 공개 카드: 01 최다 출석왕(장면 03), 02 최다 호스트왕(04), 03 베스트 포토 인증 상(05)
- 시크릿 카드: 장면 10~14에서 이름마다 한 장. 앞 카드가 옆면으로 접히고, 다음 장면 첫 프레임부터 새 카드가 펼쳐져서
  각 장면 첫 프레임에는 그 장면의 상 이름(글자)만 보입니다.

## 4K용 고해상도 사본

포즈 PNG(대표 500px, 나머지 328px)와 포스터는 4K 화면에 그대로 키우면 흐려서, AI 확대(Real-ESRGAN x4plus anime_6B)로 만든 사본을 씁니다.
원본 파일은 그대로 두고, 렌더러는 4K로 그릴 때만 `poses_hd/`, `source/*_hd.jpg`를 찾아 씁니다(없으면 원본).
포스터 글자는 새로 그리지 않고 선만 또렷해지게 확대했으며, 확대 전후 글자 모양을 대조해 바뀐 곳이 없는 것을 확인했습니다.

```bash
pip install onnxruntime pillow numpy
python3 tools/upscale_poses.py --model RealESRGAN_x4plus_anime_6B.onnx            # 포즈 → poses_hd/
python3 tools/upscale_poses.py --model RealESRGAN_x4plus_anime_6B.onnx --posters  # 포스터 → source/*_hd.jpg
```

모델 파일은 huggingface.co/julienkay/Real-ESRGAN-onnx 의 `onnx/RealESRGAN_x4plus_anime_6B.onnx`.
원본 고해상도 포즈 PNG(1254px / 627px)가 생기면 `poses/`에 같은 이름으로 덮어쓰고 `poses_hd/`를 지우거나 다시 만들면 됩니다.
기준점(`data/anchors.json`)은 이미지 크기에 대한 비율이라 그대로 맞습니다.

## 프레임 기준

| 프레임 | 내용 |
|---|---|
| F0–142 | 가로 포스터 전체(글자가 모두 화면 안에 있음). 아주 천천히 확대(1.00 → 1.05) |
| F142 · 154 · 166 | 포스터 속 별 세 개가 박에 맞춰 차례로 반짝임 |
| F166–190 | 앞발 밑창으로 빨려 들어가듯 확대 |
| F191 | `06_below` 밑창이 화면을 덮고, 덮인 동안 배경 전환 → F215 `00_hero` |
| F287 | "총 8개 부문" (1.6초) |
| F346–381 | 연타에 맞춰 트랙 눈금 점등 → F382 첫 출석 도장(첫 강박) |
| F1053 / F1150 / F1246 | 뷰파인더 → 셔터 섬광과 함께 사진 한 장 → 네 장(강박) |
| F1918 | 달성 조건은 → F1942 ?! → F1966~2038 박마다 물음표가 떠오르고 주인공이 두리번 |
| F2062 / F2110 / F2134 | 쉿! / 자물쇠와 함께 비밀! / 상 이름만 보고 맞혀 보세요 |
| F2301–2780 | 시크릿 01~05 (각 96프레임, 첫 프레임부터 상 이름 전체) |
| F2877 | 매주 일요일 저녁 · 달성 현황과 함께 힌트 제공 (일요일 9·16·23·30 칸이 박마다 열림) |
| F3030 → F3069 | 30 칸 → 가운데 카드 → 넘기면 31 → 마감·발표 (F3070 강박) |
| F3166 | 결승선 통과, 꽃가루 |
| F3285 | 세로 원본 포스터로 복귀, F3357부터 마지막 99프레임 정지 |
| F3455 | 마지막 프레임(검은 여분 프레임 없음) |

## 알려진 한계

- 달리기는 09→10→11→12 기준 포즈를 12프레임씩 쓰고, 디딤(B·D) 동안 그림을 세계 좌표에 고정해 발이 미끄러지지 않게 했습니다.
  관절을 따라가는 중간 그림은 포즈가 한 장짜리 그림이라 만들 수 없어 넣지 않았습니다(몸을 늘리거나 디졸브하지 않음).
- 시크릿 카드 그림은 원본 그대로 두었습니다. 그림 속에 조건을 짐작하게 하는 요소(예: 05 카드 달력의 "6km")가 보이니,
  가려야 하면 `data/cards.json`의 `blind`에 영역을 더하고 `tools/blind_cards.py`를 다시 돌리면 됩니다.
- AI 확대 사본은 종이 질감이 원본보다 살짝 매끈합니다. 원본 그대로의 질감이 더 중요하면 `source/*_hd.jpg`를 지우고 렌더하면 됩니다(4K에서 조금 흐려짐).
