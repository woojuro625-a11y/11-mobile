# 캡처번역 (11-mobile)

캡처한 이미지 속 글자를 **바로 번역**해 주는 개인용 모바일 웹앱(PWA)입니다.
이미지를 넣으면 Claude가 글자를 읽고(OCR) 원하는 언어로 번역합니다.

## 기능
- 📋 **붙여넣기** (클립보드의 캡처 이미지) · 🖼️ 사진 선택 · 📷 촬영 · 끌어다 놓기
- 📤 **안드로이드 공유하기**: 홈 화면에 설치하면 캡처 후 `공유 → 캡처번역`으로 바로 번역
- 🌐 번역 언어 선택 (한국어, English, 日本語, 中文 등) — 바꾸면 즉시 다시 번역
- 원문 보기, 문화적 맥락 메모, 복사 / 자동 복사, 최근 번역 30개 기록
- 다크 모드 지원, 오프라인에서도 앱 화면은 열림

## 사용 방법
1. 앱 주소로 접속 → ⚙️ 설정에 **Anthropic API 키** 입력 ([키 만들기](https://console.anthropic.com/settings/keys))
2. 브라우저 메뉴에서 **홈 화면에 추가** (iPhone: Safari 공유 버튼 → 홈 화면에 추가)
3. 캡처 → 앱에서 붙여넣기(또는 안드로이드는 공유) → 번역 끝

> API 키는 이 기기 브라우저(localStorage)에만 저장되고, 번역 요청은 기기에서 Anthropic API로 직접 전송됩니다.
> 개인용 앱이므로 키가 들어간 기기를 다른 사람과 공유하지 마세요.
> 사용량만큼 Anthropic API 요금이 부과됩니다.

## 개발
```bash
npm install
npm run dev      # 같은 와이파이의 휴대폰에서 http://<PC IP>:5173 으로 접속 가능
npm run build    # dist/ 에 정적 파일 생성
```

## 배포
`main` 브랜치에 푸시하면 GitHub Actions가 GitHub Pages로 배포합니다
(`.github/workflows/deploy.yml`). 저장소 **Settings → Pages → Source**를 `GitHub Actions`로 설정하세요.
