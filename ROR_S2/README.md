# ROR 시크릿 어워즈 S2 — 모션 인포그래픽 (가로 1920×1080)

- 결과물: `out/ROR_S2_SecretAwards.mp4` — 1920×1080, 60fps, **57.600초(3456프레임)**, H.264 + AAC
- 음악: `source/Pace_Card_Riff.mp3`를 0초부터 정속으로 한 번(도입~잔향까지). 다른 소리는 넣지 않았습니다.
- 모든 장면은 코드로 그립니다(보드 JPG를 이어 붙이지 않음). 글자·숫자·트랙·도장·배번·사진 틀·투표 체크·상장·캐릭터가 각각 따로 움직입니다.

## 바로 쓰기

```bash
npm install          # 처음 한 번 (@napi-rs/canvas)
npm run render       # out/ROR_S2_SecretAwards.mp4 (4코어 기준 약 1~2분)
npm run stills       # out/stills/ 에 핵심 프레임 PNG
npm run preview      # http://localhost:8080/preview.html 에서 재생·프레임 이동
```

부분만 확인하기:

```bash
node render/render.mjs --stills 0,191,1918,3455          # 원하는 프레임만 PNG
node render/render.mjs --from 2301 --to 2780 --out out/secret.mp4   # 구간만 영상(음악도 같은 위치)
node render/render.mjs --preset veryfast --crf 22        # 빠른 시험 렌더
```

ffmpeg가 PATH에 있어야 합니다.

## 고치는 곳

| 바꾸고 싶은 것 | 파일 |
|---|---|
| 화면의 모든 문구(제목, 본문, 날짜, 시크릿 상 이름) | `data/text.json` |
| **힌트 날짜(5월 8일 · 20일)** | `data/text.json` → `hintDates` |
| 장면 시작·끝, 동작 타이밍(큐) | `data/timeline.json` (절대 프레임, 60fps) |
| 상 카드 위치·크기·기울기 | `data/cards.json` → `place` |
| 포즈 이미지의 물음표 점·발 위치 | `data/anchors.json` |
| 색, 글꼴, 여백, 공통 도형 | `src/core.js` |
| 장면별 배치와 움직임 | `src/scenes.js` (장면마다 함수 하나: `s01` … `s18`, 시크릿은 `secretScene`) |

문구를 바꾸면 제목 크기는 허용 범위(제목 115–170px) 안에서 자동으로 맞춰집니다.

## 폴더

```
source/   원본 포스터(poster.png), 음악
poses/    캐릭터 포즈 PNG 13장(투명 배경)
cards/    상 카드 8장 — 블라인드 처리본(그림과 상 이름만 읽힘)
fonts/    Black Han Sans(제목), Pretendard(본문), Barlow Condensed(영문·숫자) — 모두 OFL
data/     문구·타이밍·기준점·카드 배치
src/      장면 코드(Node 렌더와 브라우저 미리보기가 같은 코드를 씀)
render/   렌더러(render.mjs), 글꼴·그림 로더(env.mjs), 미리보기 서버(serve.mjs)
tools/    카드 블라인드 처리 스크립트
ref/      기획서, 스토리보드 PDF, 포즈 시트
boards/   스토리보드 보드 이미지(참고용, 영상에는 쓰지 않음)
```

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

## 포즈를 고해상도로 바꾸기

지금 `poses/`의 PNG는 스토리보드 PDF에서 뽑은 것이라 해상도가 낮습니다(대표 500px, 나머지 328px).
원본 PNG(1254px / 627px)가 있으면 **같은 파일 이름으로 덮어쓰고 다시 렌더**하면 됩니다.
기준점(`data/anchors.json`)은 이미지 크기에 대한 비율이라 그대로 맞습니다.

## 프레임 기준(문서 대조)

| 프레임 | 내용 |
|---|---|
| F0–94 | 원본 포스터만(가운데 864px 폭, 비율 유지, 자르거나 늘리지 않음) |
| F95 | 포스터 트랙 선이 양옆 잉크 바탕으로 이어져 달려 나감 |
| F143 | 발밑 별 반짝임 |
| F179–190 | 앞발 밑창으로 다가감 |
| F191 | `06_below` 밑창이 가운데를 덮고, 덮인 동안 배경 전환 |
| F215 | `00_hero`가 튀어나옴 |
| F346–381 | 연타에 맞춰 트랙 눈금 점등 → F382 첫 출석 도장 |
| F1053 / F1246 | 뷰파인더 → 사진 한 장 / 네 장으로 갈라짐 |
| F1918 / F2301 | 조건 잠금 / 시크릿 01 (시크릿 장면은 각 96프레임) |
| F2877 / F3069 | 중간 순위 / 30 → 31 넘김 |
| F3285 | 원본 포스터 복귀, F3357부터 마지막 99프레임 정지 |
| F3455 | 마지막 프레임(검은 여분 프레임 없음) |

## 알려진 한계

- 달리기는 09→10→11→12 기준 포즈를 12프레임씩 쓰고, 디딤(B·D) 동안 그림을 세계 좌표에 고정해 발이 미끄러지지 않게 했습니다.
  관절을 따라가는 중간 그림은 포즈가 한 장짜리 그림이라 만들 수 없어 넣지 않았습니다(몸을 늘리거나 디졸브하지 않음).
- 시크릿 카드 그림은 원본 그대로 두었습니다. 그림 속에 조건을 짐작하게 하는 요소(예: 05 카드 달력의 "6km")가 보이니,
  가려야 하면 `data/cards.json`의 `blind`에 영역을 더하고 `tools/blind_cards.py`를 다시 돌리면 됩니다.
