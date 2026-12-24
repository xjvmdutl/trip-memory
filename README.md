# ✈️ TripMemory

> **내 여행 스타일 × 내 AI** — 서버 비용 0원으로 내 기기에서 동작하는 BYOK/BYOA AI 여행 동반자 앱 (iOS · Android · Web PWA)

**👉 바로 써보기: https://xjvmdutl.github.io/trip-memory/**
모바일 브라우저에서 열고 "홈 화면에 추가"하면 앱처럼 설치돼요. 오프라인에서도 열립니다.

**TripMemory**는 `MuscleMemory`와 같은 100% 온디바이스 구조예요. 개발자 서버 없이 내 API 키(Gemini / OpenAI / Anthropic / OpenRouter·Ollama 같은 커스텀 에이전트)를 붙이거나, 외부 AI 앱으로 바로 넘겨서(Handoff) 여행의 4단계를 끝까지 관리합니다.

| 준비 | 계획 | 여행 | 완료 |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/prep.png" width="200" alt="준비 화면" /> | <img src="docs/screenshots/plan.png" width="200" alt="계획 화면" /> | <img src="docs/screenshots/live.png" width="200" alt="여행 화면" /> | <img src="docs/screenshots/done.png" width="200" alt="완료 화면" /> |

---

## ✨ 4단계 여행 워크플로우

### 1. 여행 준비 (`준비` 탭)
- 여행지·기간·동행·통화/환율·예산 설정, 여러 여행 전환
- 대표 사진 카드에서 **예산 대비 예상 지출**을 막대로 바로 확인
- **예약 체크**: 항공·숙소·교통·eSIM 등 항목별 일반 예상가 vs 특가 목표가 vs 확정가 비교 (`탐색 → 특가 주시 → 확정`, 확정 건수 표시)
- **AI 시세 · 특가 브리핑**: 항공권·숙소·식비 시세 범위, 특가 타이밍, 숙소 동네 추천, 절약 팁
- **특가 체크 알림**: 항공권 특가가 잘 뜨는 요일·시간에 알림
- **AI 맞춤 다음 여행지 추천** (예산·취향 기반 3곳)
- 구글 항공편 · 스카이스캐너 · 아고다 · 클룩 검색 바로가기

### 2. 여행 계획 (`계획` 탭)
- 내 여행 스타일(페이스: 여유/균형/알차게 · 예산 성향 · 관심사 · 식이/기피 메모) 반영
- **AI 일자별 타임라인 생성** (Day 1 ~ Day N) + **대안 일정(대체 코스)**
- 시간대별 장소·예상 비용·사전 예약 필요/완료 체크, 직접 추가/편집
- 장소별 지도 링크와 하루 **동선 지도** (국내는 네이버·카카오맵, 해외는 구글 지도)

### 3. 여행 중 (`여행` 탭)
- **남은 여행 예산 지갑 카드**: 남은 금액 · 총 지출 · 하루 권장 지출을 한눈에
- **실시간 지출 기록**: 현지 통화 입력 시 원화 자동 환산 + 결제자 지정, 실시간 환율 갱신
- **영수증 스캔**: 카메라/앨범 영수증에서 상호명·금액·통화·카테고리 자동 추출
- **준비물 체크리스트**: 필수 항목 미체크 경고 + 여행지/계절 맞춤 AI 준비물 추천

### 4. 여행 완료 (`완료` 탭)
- **동행자 정산**: 멤버별 사용 금액과 "누가 얼마 보내야 할까?" 최소 송금 계산 + 카톡 복사
- **여행 사진 · 베스트컷**: 사진 불러오기, 카테고리 태그, ★ 베스트컷 모아보기
- **여행 후 정리 체크리스트**: 정산 송금, 사진 백업, 해외결제/환불 확인, eSIM/로밍 해지 등
- **AI 여행 회고록 · 인스타/일기 캡션** 생성 및 공유

### + AI 여행 메이트 (`AI` 탭) & 설정 (`설정` 탭)
- 스트리밍 대화 + 사진/영수증 첨부 + 음성 입력/읽어주기
- 채팅만으로 앱 조작: 지출 기록(`log_expense`), 준비물 추가(`add_packing`), 일정 추가(`add_itinerary`), 준비 항목 추가(`add_prep`), 여행 취향 기억(`remember`) + 되돌리기
- BYOK/BYOA AI 연결(Gemini 무료 키 가이드, OpenAI, Anthropic, OpenRouter, Ollama) + 키 없이 쓰는 체험 모드 + 로컬 JSON 백업/복원

---

## 🔒 데이터와 비용

- **서버 없음**: 여행 데이터는 기기 안(AsyncStorage)에만 저장되고, AI 키는 `expo-secure-store`에 보관돼요.
- AI 요청은 기기에서 내가 고른 AI 제공자로 바로 갑니다. 비용은 내 키 요금제를 따라요.
- 환율은 무료 공개 API(open.er-api.com, 실패 시 frankfurter.app)에서 받아요.
- 웹 버전은 GitHub Pages 정적 호스팅이라 운영 비용이 없어요.

---

## 🚀 로컬 실행

```bash
npm install
npx expo start        # iOS / Android (Expo Go)
npm run web           # 웹 브라우저
npm run typecheck     # TypeScript 검사
npm test              # 핵심 로직 유닛 테스트
npm run build:web     # PWA 정적 웹 빌드 (dist/)
```

## 🌐 배포

`main` 브랜치에 푸시하면 GitHub Actions(`.github/workflows/deploy-pages.yml`)가 타입 검사 → 테스트 → PWA 빌드 → GitHub Pages 배포를 자동으로 진행해요.

> 이미 설치한 PWA는 오프라인용으로 이전 버전을 저장해 두기 때문에, 배포 직후에는 앱을 한 번 닫았다 다시 열어야 새 버전이 보여요.

## 🗂️ 폴더 구조

```
App.tsx                 # 탭 내비게이션 (준비·계획·여행·완료·AI·설정)
src/screens/            # 탭별 화면
src/components/         # 공용 UI (여행 전환 바, 사진 카드 그라데이션 등)
src/services/ai/        # AI 제공자 어댑터 + 체험 모드
src/services/exchange/  # 실시간 환율
src/services/handoff/   # 외부 AI 앱 연동
src/services/storage/   # 로컬 저장 · 키 보관
src/store/              # 앱 상태
src/utils/              # 예산·정산·날짜·지도 링크 등 핵심 로직
scripts/prepare-pwa.mjs # PWA 매니페스트 · 서비스 워커 생성
tests/core.test.ts      # 핵심 로직 테스트
```

## 📄 라이선스

MIT
