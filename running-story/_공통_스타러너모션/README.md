# 스타 러너 모션 라이브러리 (SRM)

스타 러너 3D 모델(GLB 리그)로 자연스러운 동작을 만들기 위한 공통 라이브러리. 새 양식에서 스타 러너를 움직일 때는 관절 값을 처음부터 짜지 말고 여기 있는 동작을 불러 쓰고, 새 동작을 만들면 여기에 추가한다. 스킬 `star-runner-motion`이 이 폴더를 기준으로 한다.

- `starrunner_motions.js`: 동작 라이브러리 `SRM` (이름 있는 동작 함수 + `blend` `seq` `mirror`)
- `lib/starrunner.js`: 모델 로더. 기울기(lean)·옆 기울기(roll)를 **캐릭터 자기 방향 기준**으로 적용하도록 고친 판(Euler 순서 YXZ). 기어가기처럼 몸을 앞으로 숙이는 동작은 이 판이 필요하다
- `atlas/*.png`: 모든 동작을 6단계로 찍은 확인용 표. `node shot_atlas.js "<폴더>/motion_atlas.html?m=walk,crawl" out.png <높이>`로 다시 찍는다
- `props_example_island3d.js` · `props_test.html`: 소품(낚싯대·작살·꼬치·물고기)과 액세서리(조개 목걸이)를 손에 들리는 예 (9안 무인도)

## 동작 목록
| 분류 | 동작 | 인자 | 설명 |
|---|---|---|---|
| 서 있기 | `idle(t)` | 시간 | 숨 쉬기, 체중 옮기기, 두리번 (기본 대기) |
| | `look(t)` | 시간 | 손 그늘로 멀리 살피기 |
| | `sway(t,{bpm})` `snap(t,{bpm})` | 시간 | 박자에 맞춰 흔들흔들 / 2·4박 손가락 스냅 |
| | `think(t)` `shrug(u)` `stretch(u)` | 시간 / 0~1 | 생각하기, 어깨 으쓱, 기지개 |
| 인사·제스처 | `wave(t)` `waveSmall(t)` | 시간 | 손 흔들기 (GLB 클립 / 작게) |
| | `bow(u)` | 0~1 | 꾸벅 인사 (허리에서 숙임, 다리는 곧게) |
| | `nod(t)` `handshake(t)` `clap(t)` `point(t)` `cheer(t)` | 시간 | 끄덕, 악수(손 내밀고 흔듦), 박수, 가리키기, 환호 |
| 이동 (거리 기준) | `walk(dist)` `run(dist)` `crawl(dist)` | 이동 거리 | 걷기 / 달리기(GLB 클립) / 기어가기. **발이 미끄러지지 않게 이동 거리로 다리를 움직인다.** 화면에서 옮기는 거리와 같은 거리를 넘긴다 (예: 화면 62px = 한 걸음 = 0.42) |
| | `jump(u)` `hop(u)` | 0~1 | 점프(웅크림 → 도약 → 공중 → 착지) / 가볍게 폴짝 |
| 낮은 자세 | `crouch(u)` | 0~1 | 쪼그려 앉아 바닥의 물건 줍기 |
| | `sit(t)` | 시간 | 바닥에 앉아 손으로 뒤를 짚음 (팔은 다른 동작과 `merge`로 바꿔 끼움) |
| 무인도·소품 | `cast(u)` `fish(t,{bite})` `reel(u)` | | 낚싯대 던지기, 입질 기다리기, 끌어올리기 |
| | `spear(u)` `holdUp(t)` `eat(t)` `roast(t)` | | 작살로 찌르기, 잡은 것 들어 보이기, 먹기, 불에 굽기 |

## 지켜야 할 것
- **진행 방향을 본다**: yaw +80 = 화면 오른쪽을 봄, -80 = 왼쪽, 0 = 카메라. 왼쪽으로 가면 `SRM.mirror(동작)`을 쓴다 (좌우 관절·방향·소품 든 손까지 뒤집음)
- **이동은 거리로**: 걷기·달리기·기어가기는 시간이 아니라 이동한 거리로 다리를 움직여 발이 미끄러지지 않게. 멈출 때는 다른 동작으로 섞어 넘어가고, 다시 걸을 때도 섞는다
- **끊지 말고 섞는다**: 동작이 바뀔 때 `SRM.seq([[시작, (지역시간,t)=>동작], ...], 0.35~0.5)`로 0.35~0.5초 동안 섞는다. 소품 설정(`props`)은 더 많이 섞인 쪽을 따른다
- **기본 자세는 팔을 편하게 내림** (`SRM.REST`). 팔 벌린 자세를 기본으로 두지 않는다
- **헬멧이 크다**: 정면에서 손을 어깨선 위로 올리면 헬멧 뒤로 숨는다. 팔은 옆·앞으로 들거나 몸을 돌려 옆모습으로 보여준다. 소품도 카메라 쪽 손에 들게 하고(얼굴이 왼쪽을 보면 왼손), 정면에서 헬멧 아래로 가는 방향은 피한다 (예: 먹는 장면은 옆모습으로)
- 한 동작만 30초 내내 반복하지 않는다. 장면·마디마다 상황에 맞는 동작을 고른다
- 컨셉의 주인공이 아닌 장면에서는 작게 숨겨서(이스터에그) 등장

## 쓰는 법
```html
<script src="lib/three147.min.js"></script><script src="lib/GLTFLoader.js"></script><script src="lib/starrunner_glb.js"></script>
<script src="lib/starrunner.js"></script><script src="starrunner_motions.js"></script>
```
```js
const sr=await StarRunner.create(canvas,{style:'toon',outline:.016,frameW:3.4,frameH:3.4,feet:.86});
// 시간에 따라 동작 이어 붙이기
const st=SRM.seq(t,[[0,(u,t)=>SRM.idle(t)],[2,(u)=>SRM.bow(u/1.2)],[3.2,(u,t)=>SRM.wave(u)],[5,(u)=>SRM.walk(u*WALK_SPEED,{yaw:80})]]);
sr.draw(st,{px:330,azim:.18,elev:.12});
// 앉아서 굽기: 다리는 sit, 팔·머리는 roast
const m=SRM.sit(t);Object.assign(m.joints,{'Shoulder.R':SRM.roast(t).joints['Shoulder.R'],'Elbow.R':SRM.roast(t).joints['Elbow.R']});
```

## 소품
손에 드는 소품은 오른팔(또는 `props.hand:'L'`) 아래팔 방향을 따라가게 캐릭터 자기 좌표계 그룹에 붙인다 (`props_example_island3d.js`의 `placeProps`). 상태에 `props:{rod:true}`처럼 넣으면 그 소품이 보이고, 끝점 화면 좌표(`tip`)가 돌아와서 낚싯줄 같은 2D 그림을 이어 그릴 수 있다.

## 새 동작을 추가할 때
1. `starrunner_motions.js`의 `M`에 함수 추가 (관절 부호는 파일 맨 위 설명). 시간 반복 동작은 `(t)`, 한 번 하는 동작은 `(u 0~1)`, 이동은 `(dist)`
2. `node shot_atlas.js "<폴더>/motion_atlas.html?m=새동작" out.png 400`으로 6단계를 찍어 눈으로 확인 (바닥 아래로 꺼지거나 헬멧 뒤로 숨는지)
3. 이 README 표와 `atlas/`에 추가
