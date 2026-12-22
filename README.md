# HANPAN (한판)

대전 지역 보드게임 모임을 날짜·지역·게임 유형으로 찾고 참가하는 웹서비스입니다. 이 저장소는 그 MVP(React 프론트엔드 + Supabase DB 마이그레이션·테스트)입니다.
서비스명·브랜드는 가칭입니다.

## 현재 상태

| 항목 | 상태 |
|---|---|
| 단계 | **MVP**. Phase 0~5(출시 전 QA·접근성·보안 점검, Cloudflare Pages 배포 준비)까지 마쳤습니다. 2026-11-30 **모임 후기·평점**(게임 평가·모임장 칭찬 태그·게임 페이지), 2026-12-02 **공간 연락처·지도**(대표 전화·좌표·네이버/카카오 지도 링크, 카카오맵 지도 — 키가 있을 때만), 2026-12-03 **대전 권역 4개**(월평·갈마, 도안, 용전·가양, 송촌·중리 — 권역 10개), 2026-12-22 **앱 안 의견 보내기**(푸터·마이 화면의 대화상자로 보내고 관리자 "의견" 탭에서 확인 — 마이그레이션 13, 개발 프로젝트에는 적용 전)를 추가했습니다. 개발용 Supabase에는 마이그레이션 12까지 적용했습니다(11은 2026-12-02, 12는 2026-12-03 — [DEPLOYMENT §3.2.2](docs/DEPLOYMENT.md#322-마이그레이션-11-적용--push-순서-공간-연락처지도-2026-12-02)·[§3.2.3](docs/DEPLOYMENT.md#323-마이그레이션-12-적용--push-순서-대전-권역-추가-2026-12-03)). 권역 10개 프론트는 마이그레이션 12 적용 뒤에 배포합니다. 공유용 사이트에는 카카오맵 JavaScript 키를 넣어 공간 상세 지도와 관리자 "주소로 좌표 찾기"를 확인했습니다([DEPLOYMENT §5.1](docs/DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02)) |
| 배포 | **개발용 Supabase에 연결된 공유용 사이트를 Cloudflare Pages에 배포했습니다(운영 출시 아님, 2026-11-26).** 주소는 운영자에게 문의하세요. 로그인은 Google 테스트 사용자로 등록된 계정만 됩니다(최대 100명). 운영 출시에는 운영 Supabase 프로젝트·정책 확정·사용자 승인이 필요합니다([출시 체크리스트](docs/NEXT_STEPS.md), [DEPLOYMENT §8.1](docs/DEPLOYMENT.md#81-개발용-공유-사이트-운영-메모)) |
| 데이터 | `.env.local`(Supabase 환경 변수)이 **없으면** 개발 서버는 **개발용 mock 데이터**로 동작합니다. 모임·공간·계정은 모두 가상이고, 모임 제목은 `[예시]`로 시작합니다. 실제 모임이 아닙니다. `.env.local`이 **있으면** `npm run dev`는 그 Supabase 프로젝트의 실제 데이터를 씁니다(예시 데이터는 `npm run dev:e2e`) |
| Supabase | **개발 프로젝트에 연결해 핵심 흐름 일부를 확인했습니다**(2026-11-26): 마이그레이션 9개 적용, Google 로그인 왕복, 최초 설정, 모임 만들기·상세·내 모임, 관리자 지정·관리자 화면 조회. 이후 마이그레이션 10~12를 적용했고(2026-12-03 기준 12까지), 공유용 사이트에서 관리자 공간 등록·수정(보드게임 카페 12곳)과 카카오맵 지도·주소로 좌표 찾기를 확인했습니다(2026-12-02~03). 2026-12-04에는 카카오 로그인을 켜고 공유용 사이트에서 로그인에 성공했습니다(Supabase Auth 로그로 확인 — [DEPLOYMENT §5](docs/DEPLOYMENT.md#5-kakao-oauth-선택)). **아직 확인하지 않은 항목이 남아 있습니다**: 두 번째 계정이 필요한 흐름(참가 신청·승인·거절·출석·대기), 신고, 관리자 쓰기(숨김·계정 제한 등, 공간 저장의 제약 오류 문구), 오류 응답 형식, 동시 신청 경쟁, 카카오 로그인의 세부(이메일 비동의 가입·화면 흐름), 운영 프로젝트([DEPLOYMENT §6.1](docs/DEPLOYMENT.md#61-첫-연결-확인-결과-2026-11-26-개발-프로젝트)). DB 규칙은 PGlite 테스트, 어댑터는 계약 테스트로도 확인합니다 |
| CI | GitHub Actions 워크플로 **첫 실행 성공**(2026-11-26, 커밋 `461fb9d`, 약 8분 — [CI](#ci)) |
| 버전 | **0.9.0(베타)**. 마이 화면 맨 아래 "앱 정보"와 오류 화면에 `HANPAN 베타 0.9.0 · 빌드 abc1234`(빌드 = 커밋 앞 7자리)가 보입니다. 알파·베타 테스트([docs/BETA_TEST.md](docs/BETA_TEST.md))와 안드로이드 Play 스토어 앱([docs/APP_RELEASE.md](docs/APP_RELEASE.md))은 **준비만** 했습니다(2026-12-07 — 링크 미리보기·앱 연결 파일은 환경 변수를 넣으면 켜짐. 2026-12-22 결정: 안드로이드 TWA + 홈 화면 앱, 패키지 이름 `kr.hanpan.app`, 베타는 지금의 개발 프로젝트, 의견은 앱 안에서) |

화면: 탐색·상세·신청·모임 만들기/수정·내 모임·참가자 관리·로그인/프로필·공간·신고·관리자 도구·정책·후기 대화상자·게임 페이지·의견 보내기 대화상자.

## 빠른 시작

```bash
npm ci                 # package-lock.json 그대로 설치 (Node.js 22.22.0 이상, .nvmrc = 24.18.0)
npm run dev            # http://localhost:5173 — .env.local이 없으면 개발용 mock 데이터, 있으면 실제 Supabase
npm run dev:e2e        # .env.local이 있어도 항상 개발용 mock 데이터(예시 모임·개발용 테스트 계정)
```

- mock 모드에서 로그인은 로그인 화면 아래 **"개발용 테스트 계정"** 목록에서 고릅니다(실제 OAuth가 아님 — [개발용 테스트 계정](#개발용-테스트-계정-mock-전용-실제-사용자-아님)).
- **`.env.local`에 Supabase 값을 넣었다면** `npm run dev`는 그 프로젝트(실제 DB·Google 로그인)로 동작합니다. 예시 데이터가 보이지 않고 개발용 테스트 계정도 없습니다. 예시 데이터로 화면을 보려면 `npm run dev:e2e`를 쓰세요. 화면 상단에 "개발용 예시 데이터" 띠가 보이면 mock 데이터입니다.
- `.env.local`은 단위 테스트(`npm run test`)에도 읽힙니다. CI에는 이 파일이 없으므로 `VITE_` 값에 따라 결과가 바뀌는 테스트는 `vi.stubEnv`로 값을 고정합니다([TEST_PLAN §1](docs/TEST_PLAN.md#1-테스트-레벨과-명령)).
- 전체 검증은 `npm run verify`(타입·린트·단위·DB·빌드·산출물 점검)입니다.
- E2E는 브라우저를 한 번 설치한 뒤 실행합니다: `npx playwright install chromium` → `npm run test:e2e`.

## 문서

| 문서 | 내용 |
|---|---|
| [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md) | 출시 체크리스트: 사용자 결정, 외부 설정, 남은 일 |
| [docs/BETA_TEST.md](docs/BETA_TEST.md) | 알파·베타 테스트: 시작 전 체크, 테스터 안내문, 시나리오 확인표, 버그 등급, 종료 기준 |
| [docs/APP_RELEASE.md](docs/APP_RELEASE.md) | 앱 출시 준비: 안드로이드 Play 스토어(TWA)·서명 키·앱 연결 파일, 아이폰, 버전 규칙 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Supabase·OAuth·Cloudflare Pages 설정과 배포·롤백 절차 |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | 테스트 레벨·명령·최근 결과 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 구조, 데이터 계층, 환경 변수 |
| [docs/DB_SCHEMA.md](docs/DB_SCHEMA.md) | 테이블·RLS·RPC·오류 코드 |
| [docs/SECURITY.md](docs/SECURITY.md) | 권한 모델, 보안 헤더·CSP, 의존성 |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 운영 규정, 관리자 도구, 모니터링·백업·사고 대응 |
| [docs/PRD.md](docs/PRD.md) · [docs/UI_SPEC.md](docs/UI_SPEC.md) | 요구사항, 화면 명세 |
| [docs/ROADMAP.md](docs/ROADMAP.md) · [docs/BACKLOG.md](docs/BACKLOG.md) · [docs/CHANGELOG.md](docs/CHANGELOG.md) | 단계별 계획, 보류 기능, 변경 기록 |
| [docs/policies/](docs/policies/) | 이용약관·개인정보처리방침 초안(법률 검토 전) |

- 디자인 기준: `hanpan_v3_design_spec.md`, `hanpan_v3_design_lab.html` (v3, 잉크 블랙)
- 상위 요구사항: `HANPAN_Claude_Code_전체개발_마스터프롬프트.md`

## 요구 환경

| 항목 | 버전 |
|---|---|
| Node.js | 22.22.0 이상 (React Router 8 요구사항). 개발 확인·배포 지정: 24.18.0 (`.nvmrc`) |
| npm | 10 이상. 개발 확인: 11.16.0 |
| 브라우저(E2E) | Playwright Chromium (chromium-1248, `@playwright/test` 1.64.1) |

## 명령어

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (`.env.local` 등에 Supabase env가 없으면 mock 데이터, 있으면 그 Supabase 프로젝트) |
| `npm run dev:e2e` | e2e 모드 개발 서버 (항상 mock 데이터 — `.env.local`이 있어도 예시 데이터·개발용 테스트 계정을 볼 때) |
| `npm run build` | 타입 검사(`tsc -b`) → 프로덕션 빌드 → 보안 헤더 생성(`scripts/write-headers.mjs`) → `dist/`, `dist/_headers`. `VITE_SUPABASE_URL`이 https origin이 아니면 실패 |
| `npm run preview` | 빌드 결과 미리보기(http://localhost:4173). `dist/_headers`를 Cloudflare Pages처럼 응답에 붙인다 |
| `npm run typecheck` | TypeScript 검사 (strict) |
| `npm run lint` | ESLint (flat config, typescript-eslint, react-hooks) — `src`, `e2e`, `supabase/tests`, `scripts` |
| `npm run test` | 단위·컴포넌트 테스트 (Vitest + React Testing Library + jsdom). 로컬 `.env.local`의 `VITE_` 값도 읽는다 — 위 "빠른 시작" |
| `npm run test:tz` | 단위·컴포넌트 테스트를 다른 시스템 시간대로 한 번 더(기본 America/Los_Angeles, `npm run test:tz -- UTC Pacific/Kiritimati`처럼 지정). 시간대가 실제로 적용됐는지 먼저 확인한다. Git Bash의 `TZ=America/Los_Angeles npm run test`는 시간대가 넘어가지 않으므로(`/`가 든 값) 이 명령을 쓴다 |
| `npm run test:db` | DB 테스트 (PGlite: 마이그레이션·GRANT·RLS·RPC 규칙 + Supabase 어댑터 계약 테스트) |
| `npm run db:bundle` | 마이그레이션을 한 파일로 묶기 → `supabase/.bundle/all-migrations.sql` (Git 제외, seed 미포함, SQL Editor 붙여 넣기용). 이미 적용한 프로젝트는 `npm run db:bundle -- --after 20261124000900`처럼 마지막으로 적용한 파일의 타임스탬프를 주면 그 뒤 파일만 `supabase/.bundle/migrations-after-<타임스탬프>.sql`로 묶는다(begin … commit) |
| `npm run test:e2e` | E2E 테스트 (Playwright, Chromium, mock) — 개발 서버(포트 5179)를 자동으로 띄웁니다. 접근성(axe 390·1280px, 키보드, 글자 200%), 브라우저 시간대가 KST가 아닐 때(LA·UTC)의 KST 표시·저장 포함 |
| `npm run test:csp` | CSP 스모크 테스트 — 빌드 2종(mock·가짜 Supabase env)을 임시 폴더에 만들고 생성된 `_headers`를 붙여 주요 화면의 CSP 위반 0건 확인(끝나면 임시 폴더 삭제). PWA 테스트(`test:pwa`)도 함께 돈다. verify에는 없음 |
| `npm run test:pwa` | 홈 화면 앱(PWA) 테스트만 — test:csp와 같은 빌드 미리보기에서 서비스 워커를 허용해 매니페스트·아이콘·서비스 워커·오프라인 화면 확인(아래 "PWA(홈 화면 설치)") |
| `npm run screenshots` | 홈 6개 뷰포트 + 상세·만들기(390/1280)·내 모임(390)·참가자 관리(1280)·로그인(390) → `docs/screenshots/phase1`, 공간 목록(390/1280)·공간 상세(390)·관리자 신고 탭(1280)·운영정책(390) → `docs/screenshots/phase4`, 글자 200% 대표 화면 5장 → `docs/screenshots/phase5`, 후기 대화상자(390)·게임 페이지(390/1280)·끝난 모임 상세(390)·관리자 게임/후기 탭(1280) → `docs/screenshots/reviews`, 공간 상세(390/1280, 카카오맵 키 없음 — 전화·외부 지도 링크)·관리자 공간 수정 폼(1280) → `docs/screenshots/venues-map`, 비교용 시안 → `docs/screenshots/reference` |
| `npm run check:seed` | `dist/`에 개발용 seed 데이터가 섞이지 않았는지 검사 (빌드 후 실행) |
| `npm run check:dist` | 배포 산출물 점검: `404.html`·`_redirects` 없음(Pages SPA 폴백), `_headers`가 현재 env와 일치, `index.html` 인라인 코드 없음, 비밀 키 값 없음, `robots.txt` |
| `npm run check:builds` | 운영 빌드 변형 검증(임시 폴더, 끝나면 삭제): env 없음·가짜 Supabase env·가짜 카카오맵 키(`kakao-js-key-dummy` — CSP에 카카오 출처)·베타·앱 출시용 예시 값(사이트 주소 → 링크 미리보기 절대 주소, 의견 보내기 주소, 안드로이드 패키지 이름·가짜 지문 → `assetlinks.json`)은 성공, service_role·`sb_secret_`·`SERVICE_ROLE` 이름·카카오 REST 키 이름(`VITE_KAKAO_REST_API_KEY` 등)·http·경로 있는 URL·형식이 틀린 카카오 키·https가 아닌 의견 보내기 주소·TWA 값 하나만·형식이 틀린 지문은 빌드 실패 |
| `npm run verify` | typecheck → lint → test → test:db → build → check:seed → check:dist 순차 실행 |

## CI

`.github/workflows/ci.yml` — `main` push, `main` 대상 PR, 수동 실행(Actions 탭 → CI → Run workflow)에서 돕니다. 비밀 값을 쓰지 않습니다(Supabase env 없음 → 운영 빌드는 빈 상태 모드, E2E·CSP 스모크는 mock·가짜 env). 러너는 Ubuntu(UTC)이고 한 작업에서 차례로 실행합니다.

1. `npm ci`(Node.js는 `.nvmrc`)
2. `npm run verify` — 타입·린트·단위(UTC)·DB·빌드·seed·산출물
3. `npm run test:tz` — 단위 테스트를 America/Los_Angeles로 한 번 더
4. `npx playwright install --with-deps chromium` → `npm run test:e2e` → `npm run test:csp` → `npm run check:builds`
5. 실패하면 Playwright HTML 리포트와 trace를 artifact로 올립니다(7일 보관)

권한은 `contents: read`뿐이고, 같은 브랜치·PR에 새 실행이 오면 이전 실행을 취소합니다. 작업 제한 시간은 40분입니다. CI에서는 Playwright가 개발 서버를 새로 띄우고(`reuseExistingServer` 끔), 실패한 테스트를 1회 재시도합니다(E2E 테스트 제한 60초·`expect` 10초 — 로컬은 30초·5초).

**첫 실행 결과**(2026-11-26, 커밋 `461fb9d` main push): 모든 단계 성공, 약 8분(예상 약 20분). actions v5 3개 정상, 주석(annotation)·경고 없음. 개별 테스트 수·flaky 여부는 확인하지 못했습니다(로그 열람에 로그인 필요). 단계별 시간은 [TEST_PLAN §11](docs/TEST_PLAN.md#11-ci-첫-실행-결과-github-actions-2026-11-26).

첫 push 뒤 Actions 탭에서 확인할 것:

- 워크플로가 시작되는지(시작되지 않으면 저장소 Settings → Actions에서 Actions 허용 여부).
- 로그의 actions 버전: `actions/checkout`·`actions/setup-node`·`actions/upload-artifact` 모두 `@v5`로 받아지는지, Node 런타임 사용 중단 경고가 없는지. 이 버전은 워크플로를 만들 때 확인하지 못했다.
- `npm ci`가 오류 없이 끝나는지(Linux용 네이티브 패키지 포함), Node 버전이 `.nvmrc`(24.18.0)인지.
- 통과 수(2026-12-02 로컬 기준): 단위 537(UTC·LA 각각), DB 281, E2E 78, CSP 5, 빌드 변형 24/24(첫 실행 때는 438·232·69). `flaky`(재시도 후 통과) 표시가 있으면 원인을 본다.
- 실패했다면 실행 화면 아래 Artifacts의 `playwright-report-attempt-<n>`을 받아 `npx playwright show-report <압축 푼 폴더>/playwright-report`(CSP는 `playwright-report/csp`) 또는 `npx playwright show-trace <trace.zip>`으로 연다.
- 걸린 시간(예상 약 20분). 오래 걸리면 `timeout-minutes`를 조정한다.

## 데이터 모드

화면은 `src/data/adapter.ts`의 `DataAdapter` 인터페이스에만 의존합니다. 실행 환경에 따라 구현체가 정해집니다(`src/data/index.ts`).

| 모드 | 조건 | 동작 |
|---|---|---|
| `mock` | `npm run dev`(DEV)이면서 Supabase 설정이 없을 때, 또는 e2e 모드(`npm run dev:e2e`, E2E 테스트 — `.env.local`이 있어도 mock) | `src/data/mock/`의 **개발용 예시 데이터**. 화면 상단에 "개발용 예시 데이터입니다. 실제 모임이 아닙니다." 띠가 표시됩니다. |
| `supabase` | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` 설정 (e2e 모드 제외) | `src/data/supabase/`(동적 import). 모든 조회·쓰기는 RPC, 로그인은 Google(·Kakao) OAuth PKCE. 키가 service_role/secret으로 보이면 경고 후 `unconfigured` |
| `unconfigured` | 그 외 (프로덕션 빌드 + 설정 없음) | 가짜 데이터 없이 항상 빈 목록. 빈 상태 안내가 그대로 보입니다. |

- mock 모듈은 개발/e2e 조건 안에서 **동적 import로만** 불러오므로 프로덕션 빌드에서 제거됩니다.
  `npm run check:seed`가 `dist/` 전체에서 seed 마커(`HANPAN_DEV_SEED_MARKER`)와 seed 고유 문자열을 찾아 발견되면 실패합니다
  (검사 문자열: `scripts/seed-needles.json`).
- mock은 기본 300ms 지연(테스트 0ms)이 있고, 오류 상태 재현용으로 `__setMockFailure()`를 제공합니다.
  개발 서버 브라우저 콘솔에서는 `window.__HANPAN_MOCK__.setFailure({ methods: ['listMeetings'], times: 1 })`처럼 쓸 수 있습니다.
- 예시 모임은 현재 시각(KST) 기준 앞으로 7일 안에 생성되며 모든 제목이 `[예시]`로 시작합니다. 장소는 '보드게임 카페 A' 같은 가상의 이름입니다.
- 예시 공간 11곳(공개 10·비공개 1)은 가상의 이름, '대전 서구 예시로 12 (가상 주소)' 같은 명백한 예시 주소, `https://example.com/...` 또는 빈 링크만 씁니다. 대표 전화는 `042-000-0000`처럼 배정되지 않는 가짜 번호, 좌표는 대전 시내 대략값(실제 매장 위치 아님), 지도 장소 링크는 허용 접두사 형식의 가짜 주소(`https://map.naver.com/p/entry/place/hanpan-example-a` 등)입니다. 관리자 화면 확인용 예시 신고 3건도 있습니다.
- mock은 DB RPC 규칙(`docs/DB_SCHEMA.md` §4~§11)을 `src/data/mock/rules.ts`에서 흉내 냅니다(정원은 모임장 포함, 대기자 자동 승격 없음, 시작 30분~90일, 레이트 리밋 등). **보안 경계가 아니며** 규칙의 정답은 DB입니다.
- 예시 게임 8개(스토리형 3개는 `[예시] 저택의 마지막 밤` 같은 가상 이름, 1개는 비활성)와 끝난 예시 모임 4개·예시 후기 8개(스포일러 1개 포함)가 있습니다. 예시사용자A가 아직 후기를 쓰지 않은 끝난 모임은 `/meetings/seed-meeting-17`입니다.
- 상태(모임·신청·프로필·로그인 계정·공간·신고·카테고리·게임·후기·의견)는 브라우저 `localStorage`의 `hanpan.mock.v5`에 저장돼 새로고침해도 유지됩니다(Phase 4에서 v1 → v2, 후기·평점에서 v2 → v3, 공간 연락처·지도에서 v3 → v4, 의견 보내기에서 v4 → v5 — 이전 값은 버리고 새로 만듦). 24시간이 지나면 예시 데이터를 새로 만듭니다.
  로그인 화면 아래 **"개발용 테스트 계정"** 섹션에서 계정을 고르거나 **"개발 데이터 초기화"**로 처음 상태로 되돌릴 수 있습니다(mock 모드에서만 보임).

### 개발용 테스트 계정 (mock 전용, 실제 사용자 아님)

| 계정 | 용도 |
|---|---|
| 예시사용자A | 예시 모임 2개 주최(승인 대기 신청 있음, 진행 중 모임 출석 체크), 확정·대기·완료·취소·거절 신청 내역, 끝난 모임 후기(작성함·아직 안 씀·기간 지남·결석) |
| 예시사용자B | 예정된 신청 내역이 없는 일반 사용자 (신청 흐름 확인용). 지난 모임 2개에 출석해 후기를 남겼음 |
| 예시신규사용자 | 최초 설정(닉네임·약관 동의) 전 — 신청·만들기 시 `/profile?onboarding=1`로 안내 |
| 예시관리계정 | 관리자 권한 — 마이 → "관리자 도구 열기"(`/admin`). mock은 이 계정만 관리자 메서드를 허용하고 나머지는 `NOT_ADMIN`(관리자 취소는 DB처럼 없는·볼 수 없는 모임이면 `NOT_FOUND`가 먼저) |

Google·카카오 버튼은 mock 모드에서 실제 OAuth로 연결되지 않고 테스트 계정 선택을 안내합니다.

## Supabase 연결 (요약)

자세한 절차와 확인 순서는 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)에 있습니다. 외부 콘솔 작업은 모두 직접 합니다. **개발용 프로젝트는 2026-11-26에 아래 1~6을 마쳤고**(4의 Kakao는 하지 않음, 5는 일부 — 결과는 [DEPLOYMENT §6.1](docs/DEPLOYMENT.md#61-첫-연결-확인-결과-2026-11-26-개발-프로젝트)), 7(Cloudflare Pages)은 개발 프로젝트에 연결된 공유용 사이트로 배포했습니다(운영 출시 아님). 운영 프로젝트는 아직입니다(`BLOCKED`).

1. Supabase 프로젝트를 만들고 **Project URL**과 **publishable 키**(`sb_publishable_…` — 새 프로젝트의 공개 키 형식)를 확인합니다. secret(`sb_secret_…`)·service_role 키는 쓰지 않습니다. 생성 화면 Data access 설정은 DEPLOYMENT §3.1.
2. `npm run db:bundle` → `supabase/.bundle/all-migrations.sql`을 빈 프로젝트의 SQL Editor에서 실행합니다(이미 적용한 프로젝트는 새 마이그레이션 파일만). `supabase/seed.sql`은 운영에 실행하지 않습니다.
3. Authentication → URL Configuration: Site URL과 Redirect URLs에 `<접속 주소>/auth/callback`(로컬 `http://localhost:5173/auth/callback`)을 등록합니다. 앱은 `redirectTo`를 **현재 주소의 origin** 기준으로 보냅니다.
4. Google provider 설정(Google 인증 플랫폼의 웹 애플리케이션 클라이언트, 리디렉션 URI는 `https://<project-ref>.supabase.co/auth/v1/callback`). 게시 상태가 "테스트 중"이면 테스트 사용자로 추가한 계정만 로그인됩니다(DEPLOYMENT §4). Kakao는 선택이며, 설정을 마친 뒤 `VITE_AUTH_KAKAO_ENABLED=true`로 켭니다. Supabase가 이메일·프로필 사진·닉네임을 항상 요청하므로 개인 개발자 비즈 앱 전환과 동의항목 설정이 필요합니다(순서와 함정은 DEPLOYMENT §5).
5. `.env.local`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`(publishable 키)를 넣고 `npm run dev` → 로그인 → 최초 설정 → 모임 생성·신청 흐름을 확인합니다. 이후 `npm run dev`는 이 프로젝트로 동작합니다(mock은 `npm run dev:e2e`).
6. 관리자는 첫 로그인 후 SQL Editor에서 `admin_roles`에 추가합니다(DEPLOYMENT §3.4 — SQL Editor가 띄우는 RLS 경고는 오탐).
7. Cloudflare Pages: 빌드 명령 `npm run build`, 출력 `dist`, Node는 `.nvmrc`. 프리뷰에는 개발용 Supabase 프로젝트를 씁니다(DEPLOYMENT §2·§7·§8). 2026-11-26 배포한 공유용 사이트는 프로덕션·미리 보기 모두 개발 프로젝트 값입니다. main에 push하면 CI와 별개로 자동 배포됩니다 — CI가 실패해도 배포됩니다(DEPLOYMENT §7.1). 관리자 도구 사용 절차와 점검 쿼리는 [`docs/OPERATIONS.md`](docs/OPERATIONS.md) §6.1·§7.

- `VITE_` 이름에 `SERVICE_ROLE`이 들어간 변수가 있거나 anon 키 자리에 service_role JWT·`sb_secret_` 키를 넣으면 `npm run build`가 멈춥니다(개발 서버는 경고 후 빈 상태). 이름에 `KAKAO`와 `REST`·`ADMIN`·`SECRET`이 함께 든 `VITE_` 변수(예: `VITE_KAKAO_REST_API_KEY`)도 빌드를 멈춥니다.
- 어댑터 계약 테스트는 PGlite로 실제 SQL 함수까지만 확인합니다. PostgREST(HTTP) 계층과 실제 OAuth는 개발 프로젝트에서 일부 확인했습니다(정상 응답·Google 왕복). 오류 응답 형식은 아직입니다.

## 환경 변수

`.env.example`을 `.env.local`로 복사해 사용합니다. `.env*` 파일은 Git에 커밋되지 않습니다(`.env.example` 제외).

| 변수 | 설명 |
|---|---|
| `VITE_SUPABASE_URL` | Supabase 프로젝트 URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable 키(`sb_publishable_…`, 또는 레거시 anon 키). **secret(`sb_secret_…`)·service_role 키는 절대 넣지 마세요.** `VITE_` 값은 브라우저 번들에 그대로 포함됩니다. |
| `VITE_AUTH_KAKAO_ENABLED` | 카카오 로그인 허용 여부 (`true`일 때만 버튼 노출·요청). Supabase Kakao provider 설정을 마친 뒤 켭니다 |
| `VITE_SITE_URL` | 서비스 기준 URL. 모임 상세 공유 링크(없으면 현재 주소의 origin)와, https 주소(경로 없이)일 때 운영 빌드의 링크 미리보기 그림·주소(`og:image`·`og:url`)에 씁니다. OAuth 리디렉션에는 쓰지 않습니다 |
| `VITE_KAKAO_MAP_JS_KEY` | 카카오맵 **JavaScript 키**(선택). 있으면 공간 상세에 지도, 관리자 공간 폼에 "주소로 좌표 찾기", CSP에 카카오 출처가 더해집니다. 비우면 지도 없이 주소·외부 지도 링크만 보입니다. Kakao Developers에 등록한 사이트 도메인에서만 동작합니다. **REST API 키·Admin 키는 넣지 마세요**([DEPLOYMENT §5.1](docs/DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02)) |
| `VITE_FEEDBACK_URL` | 테스터끼리 이야기하는 외부 공간 주소(선택, **https만** — 단체 대화방·게시판 등). 있으면 앱 안 "의견 보내기" 대화상자 아래에 "다른 테스터와 이야기하기(외부)" 링크가 생깁니다. 의견 자체는 앱 안에서 저장되므로 이 값과 무관합니다(2026-12-22). https가 아닌 값이면 운영 빌드가 멈춥니다([BETA_TEST §2](docs/BETA_TEST.md#2-시작-전-체크-운영자)) |

- 빌드 전용 `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`(안드로이드 앱 연결 — `VITE_`가 아니라 번들에 들어가지 않음)는 Cloudflare Pages Production 환경 변수에만 넣습니다. 둘 다 있으면 빌드가 `/.well-known/assetlinks.json`을 만들고, 하나만 있거나 형식이 틀리면 빌드가 멈춥니다([APP_RELEASE §2.4](docs/APP_RELEASE.md#24-사이트에-연결-파일-올리기-설정만으로)).
- `.env.local`은 개발 서버(`npm run dev`)와 단위 테스트(`npm run test`)가 함께 읽습니다. Supabase 값을 넣으면 개발 서버가 실제 Supabase로 바뀌고, `VITE_SITE_URL` 같은 값이 테스트 결과에 영향을 줄 수 있습니다(위 "빠른 시작").

## 디자인 구현 메모

- 토큰: `src/styles/index.css`의 `@theme` (Tailwind CSS v4). 색·글자 크기(rem)·굵기·행간·자간·모서리·컨트롤 높이를 토큰으로 정의하고, Tailwind 기본 팔레트는 초기화했습니다.
- 브레이크포인트: 모바일 퍼스트. `sm` = 381px 이상, `md` = 761px 이상(데스크톱). 시안의 `max-width: 760px`과 같은 경계입니다.
- 입력란 글자: 모바일(760px 이하) 16px(iOS 확대 방지), 데스크톱 15px.
- 글꼴: [SUIT Variable](https://github.com/sun-typeface/SUIT) (SIL Open Font License 1.1), jsDelivr CDN에서 로드.
- 아이콘: 인라인 SVG(`src/components/ui/Icon.tsx`). 외부 아이콘 패키지를 쓰지 않습니다.
- 사진이 없는 모임은 장르별 예시 사진(`CategoryThumbnail` — AI로 만든 장르별 이미지의 480×320 WebP 축소본, 시안처럼 채도 70%)을 씁니다. 실제 모임·장소 사진이 아니며 운영정책 §9에 그렇게 알립니다(출처는 아래 "장르 썸네일 이미지"). 사진을 불러오지 못하면 회색 플레이스홀더(`CategoryPlaceholder`)로 바뀝니다. 홈 상단 히어로 사진도 같은 방식으로 만든 AI 예시 사진입니다(아래 "히어로 이미지 교체"). 이 밖의 외부·AI 생성 이미지는 쓰지 않습니다.
  상세 화면도 큰 배너 대신 목록 썸네일과 같은 크기의 작은 장르 사진(데스크톱 183×105 제목 왼쪽, 모바일 86×96 장르 배지 위)을 씁니다.

### 히어로 이미지 교체

- 출처: 2026-12-03 운영자가 OpenAI 이미지 생성으로 만든 보드게임 테이블 사진 1장입니다(원목 테이블 린넨 위 격자 원목 보드와 나무 말·큐브, 주사위 3개, 간식 그릇·물잔, 엎은 카드, 잎·흰 꽃). 장르 썸네일과 같은 날 같은 방식으로 만들었고 글자·사람·손·현금이 없습니다. 실제 모임·장소 사진이 아니며, 운영정책 §9에 그렇게 알립니다. 시안(`hanpan_v3_design_lab.html`)에 들어 있는 히어로 사진은 출처·라이선스를 확인할 수 없어 쓰지 않습니다.
- 원본(1536×1024)은 저장소 밖에 보관하고, 저장소에는 축소본 `src/assets/hero/hero-640.webp`(640×427, 약 39KB)와 `hero-1280.webp`(1280×853, 약 127KB)만 둡니다. 다시 인코딩하므로 원본의 메타데이터는 축소본에 남지 않습니다.
- 화면(`src/components/explore/HeroArt.tsx`): `srcset`(640w·1280w)과 `sizes`로 1x 화면은 640, 2x 화면은 1280을 받습니다. 시안에서 실제로 적용되는 값처럼 object-cover·저채도 `saturate(.62) contrast(.96)`이고 왼쪽 사선 흰 마스크는 그대로입니다. 그림은 데스크톱(761px 이상)에서만 보이며, `loading="lazy"`라 그림이 숨겨지는 모바일에서는 사진을 내려받지 않습니다. 사진을 불러오지 못하면 회색조 SVG 그림으로 바뀝니다.
- 바꾸기·다시 만들기: 사용 권한을 확인한 사진을 원본 폴더에 `hero.webp`(또는 `.png`·`.jpg`)로 두고 `node scripts/make-category-thumbs.mjs <원본 폴더> --hero`를 실행합니다. 가운데 3:2 자르기 → 단계적 축소 → WebP 품질 0.8로 인코딩하고, 1x 60KB·2x 150KB를 넘으면 품질을 0.7까지 낮춥니다. 원본 폴더에서는 아무것도 실행하지 않고 경로만 인자로 넘깁니다. (예전의 `public/images/hero.jpg` 자동 감지는 없앴습니다.)
- 빌드하면 해시 파일명으로 `/assets/`에 들어가 1년 캐시를 탑니다. data: 인라인이 아닌지는 `npm run check:dist`가 확인합니다.

### 장르 썸네일 이미지

- 출처: 2026-12-03 운영자가 OpenAI 이미지 생성으로 만든 장르별 사진 6장입니다(파티=주사위·말·간식, 추리=돋보기·카드·메모지, 전략=격자 보드·큐브, 머더미스터리=촛불·봉인 편지·열쇠·회중시계, 마작=원 무늬 패, 홀덤=칩·뒷면 카드). 글자·로고·특정 게임 구성물·사람·현금을 넣지 않도록 지시해서 만들었습니다. 실제 모임·장소 사진이 아니며, 운영정책 §9에 그렇게 알립니다.
- 원본(1536×1024)은 저장소 밖에 보관하고, 저장소에는 축소본 `src/assets/categories/{장르 id}.webp`(480×320, 장당 약 20~26KB)만 둡니다. 다시 인코딩하므로 원본의 메타데이터는 축소본에 남지 않습니다.
- 다시 만들기: `node scripts/make-category-thumbs.mjs <원본 폴더>`. 새 의존성 없이 이미 설치된 Playwright Chromium의 canvas로 가운데 3:2 자르기 → 단계적 축소 → WebP 품질 0.8로 인코딩하고, 장당 40KB를 넘으면 품질을 0.75까지 낮춥니다. 원본 폴더에서는 아무것도 실행하지 않고 경로만 인자로 넘깁니다.
- 빌드하면 해시 파일명으로 `/assets/`에 들어가 1년 캐시를 탑니다. data: 인라인이 아닌지는 `npm run check:dist`가 확인합니다(CSP `img-src`에 `data:` 없음).

## PWA(홈 화면 설치)

사이트를 휴대폰 홈 화면에 앱처럼 설치할 수 있습니다(유료 서비스·외부 계정·새 npm 의존성 없음 — 매니페스트·서비스 워커를 직접 작성).

- **설치 방법**
  - 안드로이드(크롬): 마이 화면의 "홈 화면에 앱 추가" → **앱 설치** 버튼, 또는 크롬 메뉴(⋮) → "앱 설치"/"홈 화면에 추가". 앱이 시작될 때 브라우저가 보내는 설치 이벤트(`beforeinstallprompt`)를 `src/lib/pwa.ts`가 잡아 두었다가 버튼에서 띄웁니다(그래서 크롬이 스스로 띄우는 아래쪽 설치 띠는 나오지 않습니다).
  - 아이폰·아이패드(사파리): 공유 버튼 → "홈 화면에 추가". 마이 화면에 같은 안내 문구가 보입니다. 다른 브라우저·카카오톡 같은 앱 안 브라우저에서는 안내를 숨깁니다.
  - 이미 홈 화면 앱으로 실행 중이면(`display-mode: standalone`, iOS `navigator.standalone`) 안내를 숨깁니다.
- **파일**: `public/manifest.webmanifest`(이름·색·아이콘 — `display: standalone`, 방향 고정 없음, 바로가기 2개 "모임 만들기"·"내 모임"), `public/icons/`(192·512·maskable 512·apple-touch-icon 180), `public/sw.js`(서비스 워커), `public/offline.html`·`offline.css`(오프라인 화면 — 인라인 script·style 없음). `index.html`에 매니페스트·apple-touch-icon 링크와 `apple-mobile-web-app-*` 메타(상태 표시줄 `default` — 내용이 상태 표시줄 아래로 들어가지 않게).
- **아이콘 다시 만들기**: `node scripts/make-app-icons.mjs` → `public/icons/*.png`와 `public/favicon.svg`(덮어씀). 디자인은 "H + 포인트 점" — 잉크 바탕에 도형으로 그린 흰 H와 오른쪽 아래 브랜드 점(`--color-brand-dot`, 색은 `src/styles/index.css`에서 읽음)이라 글꼴이 없어 OS마다 모양이 같습니다. Playwright Chromium 캔버스로 그리고, 파비콘은 16·32px에서 뭉개지지 않게 픽셀 격자에 맞춥니다. maskable은 가운데 80% 안전 영역 안에 들어가는지 스크립트가 확인합니다.
- **링크 미리보기 그림**: `node scripts/make-og-image.mjs` → `public/og-image.png`(1200×630, 덮어씀 — 워드마크·"대전 보드게임 모임"·앱 아이콘, 색은 `src/styles/index.css`, 한글은 이 PC의 시스템 글꼴). 그림을 바꾸면 `index.html`의 `og:image` 주소 `?v=N`을 올립니다(`/og-image.png`는 1시간 캐시). `VITE_SITE_URL`이 https origin이면 운영 빌드가 절대 주소로 바꿉니다.
- **스토어 앱**: 안드로이드 Play 스토어(TWA)와 아이폰은 [docs/APP_RELEASE.md](docs/APP_RELEASE.md).
- **아이콘을 바꾸면 버전을 올립니다**: 서비스 워커가 아이콘을 주소 단위로 미리 받아 두므로(`/icons/*`는 1시간 캐시) 주소가 같으면 기기에 예전 아이콘이 남습니다. 아이콘 주소의 `?v=N`을 `manifest.webmanifest`·`index.html`(apple-touch-icon)·`sw.js`의 `PRECACHE_URLS`에서 함께 올리고 `sw.js`의 `VERSION`도 올립니다(세 곳의 주소·버전이 같은지는 `npm run check:dist`가 확인). 파일 이름은 그대로 둡니다.
- **서비스 워커 규칙**(`public/sw.js`, 운영 빌드에서만 페이지 로드 뒤 등록 — 개발 서버·E2E는 등록하지 않음)
  - 같은 출처 GET만 다룹니다. 다른 출처(Supabase API·인증, 카카오맵, jsDelivr 글꼴)와 GET이 아닌 요청은 그대로 통과합니다.
  - 페이지 이동은 항상 네트워크로 받고 **HTML은 캐시하지 않습니다**(개인 정보·OAuth `?code=` 콜백 보호). 네트워크가 실패할 때만 미리 받아 둔 오프라인 화면을 보여 줍니다.
  - `/assets/*`(해시 파일)는 캐시 우선, 성공한 응답만 저장하고 80개를 넘으면 오래된 것부터 지웁니다. 아이콘·매니페스트 같은 그 밖의 파일은 네트워크 우선이고, 설치 때 미리 받은 사본만 오프라인에서 씁니다.
- **갱신**: `/sw.js`는 `Cache-Control: no-cache`라 배포하면 브라우저가 새 워커를 바로 받습니다(`skipWaiting`·`clients.claim`). 캐시 규칙이나 미리 받는 파일을 바꾸면 `sw.js`의 `VERSION`(지금 `hanpan-v3`)을 올립니다 — 새 워커가 켜질 때 예전 이름의 캐시를 지웁니다.
- **문제가 생겼을 때 등록 해제**: 데스크톱 크롬은 개발자 도구 → Application → Service workers → **Unregister**, Storage → **Clear site data**. 안드로이드 크롬은 설정 → 사이트 설정 → 모든 사이트 → 이 사이트 → 삭제. 아이폰은 설정 → 앱 → Safari → 고급 → 웹사이트 데이터에서 이 사이트 삭제(홈 화면 앱은 아이콘을 길게 눌러 삭제). 코드로 끄려면 `main.tsx`의 `registerServiceWorker()` 호출을 빼고, 이미 설치된 워커를 지우는 `sw.js`(install에서 `self.registration.unregister()`)를 한 번 배포합니다.
- **헤더·CSP**: CSP에 `manifest-src 'self'`·`worker-src 'self'`(그 밖은 `default-src 'none'` 그대로), `/manifest.webmanifest`는 `application/manifest+json`·1시간 캐시, `/icons/*`는 1시간 캐시, `/assets/*`는 매번 재검증(2026-12-22 — 배포 직후 CSS·JS 자리에 HTML이 캐시되던 문제, [SECURITY §7.2](docs/SECURITY.md#72-배포-직후-cssjs-자리에-html이-캐시된-사고와-캐시-규칙-2026-12-22)). `/offline.html`도 다른 페이지와 같은 보안 헤더를 받습니다([SECURITY §7](docs/SECURITY.md#7-보안-헤더와-csp)). `npm run check:dist`가 파일·매니페스트 값·헤더를 확인하고, `npm run test:pwa`(test:csp에 포함)가 빌드 결과에서 매니페스트·아이콘 크기·서비스 워커 activated·오프라인 화면을 확인합니다.
- **확인 안 됨**: 아이폰 홈 화면 앱(standalone)에서 구글·카카오 로그인(OAuth 전체 페이지 이동)이 앱 안에서 끝까지 되는지는 실제 기기 확인이 필요합니다. 실제 안드로이드·아이폰 설치, Cloudflare Pages에서의 `/offline.html` 처리(`.html` 생략 주소로 이동하는 경우 — 워커가 리디렉션 응답을 그대로 쓰지 않게 처리해 둠)도 아직 확인하지 않았습니다.

## 폴더 구조

```
src/
  main.tsx, App.tsx          진입점, 라우트(lazy 로드)
  styles/index.css           Tailwind + 디자인 토큰
  auth/                      AuthProvider(useAuth), RequireAuth/RequireSignedIn(라우트 가드), useSignOut
  components/ui/             Button(primary/secondary/danger/text), IconButton, Chip, ChoiceGroup(라디오 칩), Tabs,
                             TextField, Select, Textarea, Checkbox, Badge, Notice, Dialog, ConfirmDialog, Toast,
                             Skeleton, EmptyState, ErrorState, Spinner, VisuallyHidden, Icon, ExternalLink(https만·새 창)
  components/layout/         SiteHeader, MobileBottomNav, SiteFooter, PageContainer, PageTitle, PageStates, BackLink,
                             DevDataBanner, AccountStatusBanner, AppLayout, AppErrorBoundary(전역 오류 경계),
                             mobileBottomBar(상세 CTA 바 ↔ 레이아웃)
  components/meeting/        MeetingRow, MeetingList, DateStrip, CategoryChips, RegionDialog, CategoryThumbnail(장르 예시 사진), CategoryPlaceholder(사진 실패 시 대체),
                             AvailabilityLabel, MeetingInfoList, PeopleSummary, DetailCtaContent, ApplyDialog,
                             HoldemNotice, MeetingForm, useMeetingFormOptions(공개 공간·활성 카테고리)
  components/venue/          VenueRow(공간 목록 행), VenueMap(카카오맵 위치 지도 — 키·좌표가 있을 때만), VenueMapLinks(네이버·카카오 외부 지도 버튼)
  components/report/         ReportDialog(신고 접수)
  components/admin/          AdminReportsTab, AdminMeetingsTab, AdminReviewsTab, AdminUsersTab, AdminVenuesTab, AdminGamesTab, AdminCategoriesTab, adminShared
  components/review/         StarRating(별점 라디오 그룹·읽기 전용 별), ReviewDialog(게임 평가 + 모임장 칭찬)
  components/content/        Markdown(정책 문서 렌더러 — React 요소만)
  content/policies/          terms.md, privacy.md, operations.md(이용자 공개용 초안, ?raw import)
  assets/categories/         장르 예시 사진 6장(480×320 WebP 축소본 — 위 "장르 썸네일 이미지")
  assets/hero/               홈 히어로 사진(640w·1280w WebP 축소본 — 위 "히어로 이미지 교체")
  components/explore/        ExploreHero, HeroArt, QuickActions, ExploreAsides
  pages/                     Explore, MeetingDetail, MeetingCreate, MeetingEdit, Participants, MyMeetings, Login,
                             AuthCallback, Profile, AccountDeletionRequested, Venues, VenueDetail, Game, Admin, Policy,
                             NotFound, RouteError
  lib/                       date.ts(KST), filters.ts(URL ↔ 필터), returnTo.ts(로그인 후 복귀 경로 검증), env.ts,
                             focusField.ts, cn.ts, useDocumentTitle.ts, externalUrl.ts(https 확인·지도 링크 허용 접두사), markdown.ts(부분집합 파서),
                             kakaoMapSdk.ts(카카오맵 SDK 지연 로더·주소 검색 — npm 의존성 없이 <script>),
                             devConsole.ts(개발 모드 전용 콘솔), zodConfig.ts(Zod jitless — CSP에서 eval 시험 끄기, main.tsx 첫 import)
  domain/                    categories, regions, meetingPhase, skillLevels, limits(서버와 같은 한도),
                             meetingSchema·profileSchema(Zod), detailCta(상세 CTA 상태표), myMeetings(분류),
                             participation, errorMessages(코드별 한국어 문구), venues(유형·검증·쿼리), reports(사유·검증·오류 문구),
                             reviews(후기 규칙·칭찬 태그 허용 목록·마감·폼 검증), games(게임 표시·관리자 폼 검증)
  data/                      types.ts, adapter.ts(DataAdapter·AuthAdapter·DataAdapterError), index.ts(팩토리·context),
                             unconfigured.ts, useMeetingList.ts, useAsyncData.ts,
                             mock/(개발 전용: adapter, rules, reviewRules, seed, records, query),
                             supabase/(동적 import: adapter, auth, client, keyGuard, rpcArgs, mapping, errors)
supabase/                    migrations/(12개), seed.sql(개발 전용), tests/(PGlite DB 테스트·어댑터 계약 테스트)
scripts/                     check-no-seed.mjs(빌드 결과 seed 유입 검사), bundle-migrations.mjs(db:bundle), race-test.ts(동시성, BLOCKED),
                             write-headers.mjs(빌드 후 dist/_headers 생성), check-dist.mjs(산출물 점검), check-builds.mjs(빌드 변형 검증),
                             csp-preview.mjs(CSP 스모크용 빌드·미리보기 서버), test-tz.mjs(test:tz — 다른 시스템 시간대로 단위 테스트),
                             make-category-thumbs.mjs(장르 썸네일·히어로 사진 축소본 — Playwright Chromium canvas, 원본 폴더는 인자로),
                             lib/(security-headers: 보안 헤더 순수 함수, build-variant)
e2e/                         Playwright 테스트(a11y·csp·timezone 포함), 스크린샷 스크립트. playwright.csp.config.ts는 CSP 스모크 전용
.github/workflows/ci.yml     GitHub Actions CI(README "CI")
public/robots.txt            /admin·/auth/만 Disallow(보안 수단 아님). SPA 폴백은 _redirects 없이 Pages 기본 동작, _headers는 빌드 때 생성
```

## 현재 구현 범위

- 프로젝트 구성: Vite 8 + React 19 + TypeScript(strict) + React Router 8 + Tailwind CSS 4 + Zod 4 + Vitest + Playwright + ESLint
- 디자인 토큰, SUIT 폰트, 공통 UI 컴포넌트, 공통 레이아웃(헤더·푸터·모바일 하단 내비·개발용 안내 띠·계정 상태 안내)
- 홈 / 모임 탐색(`/`, `/meetings`): 날짜·게임 유형·모집 중만·권역·검색어·정렬, URL 쿼리 동기화, 로딩·오류·빈 결과·더 보기
- 모임 상세(`/meetings/:id`, 비로그인 공개): 일정(KST, 종료 시각·소요 시간), 권역·장소(장소 미정), 인원(모임장 포함)·남은 자리·최소 인원 미달,
  소개·유의사항(줄바꿈 보존, 링크 자동 변환 없음), 모임장 닉네임, 홀덤 비금전 안내, 공유(Web Share 또는 링크 복사), 신고(대상: 이 모임/모임장),
  공개 공간에 연결된 모임은 장소명 → 공간 상세 링크 + 공간에 예약 링크가 있을 때만 "예약 페이지(외부)".
  CTA 상태표(UI_SPEC §4.2) 전체 — 데스크톱 우측 sticky 패널 / 모바일 하단 고정 바(하단 내비 대신). 신청 확인 대화상자(남길 말 200자),
  실패 시 원복·오류 안내·재시도, 더블클릭 1회 전송, 신청 취소 확인
- 모임 만들기·수정(`/meetings/new`, `/meetings/:id/edit`): 공용 `MeetingForm`, Zod 검증(서버와 같은 한도), 첫 오류 포커스, 서버 오류 코드 → 필드/폼 오류,
  권역의 공개 공간 선택("장소 미정" 기본, 공개·권역 일치 검증), 비활성 카테고리 숨김, 등록된 게임(`gameId`) 연결 보존,
  추가 설정 접기, 수정 권한 없음·수정 불가(시작·취소) 안내, 시작 시각 변경 시 "자동 알림 없음" 안내, 정원 축소 제한
- 내 모임(`/my/meetings`): 참가한 모임 / 내가 연 모임 탭 + 예정·대기·완료·취소 칩(URL `role`·`tab`), 내 신청 상태 배지, 비공개 모임 행, 빈 상태
- 참가자 관리(`/meetings/:id/participants`, 모임장 전용): 승인 대기·대기자·확정·지난 신청, 승인/거절(확인), 자리 없으면 승인 비활성, 출석 체크,
  모집 마감/재개, 모임 취소(사유·자동 알림 없음 안내)
- 로그인·인증: `/login`(Google, 카카오는 플래그), mock 개발용 테스트 계정·데이터 초기화, `/auth/callback`, 보호 라우트 가드 + `returnTo`
  (sessionStorage, 내부 경로만), 최초 설정(`/profile?onboarding=1`: 닉네임·선호 권역·관심 장르·약관/개인정보 초안 동의) 후 원래 화면 복귀,
  헤더 프로필 버튼, 로그아웃
- 프로필(`/profile`): 내 정보 수정, 로그아웃, 탈퇴 요청(확인 대화상자 → `/account/deletion-requested`), 관리자에게만 "관리자 도구" 링크
- 공간(`/venues`, `/venues/:id`): 공개 공간만, 권역·유형 칩(URL `region`·`type`), 구분선 행(유형·이름·권역·주소·정보 확인일), 상세(주소·대표 전화(`tel:`)·정보 확인일·
  카카오맵 지도(키와 좌표가 있을 때만 SDK 지연 로드, 마커 1개·휠 확대 끔, 실패하면 작은 안내)·https 외부 링크 한 줄(공식 홈페이지·예약·네이버 지도에서 보기·카카오맵 길찾기 — 새 창, `noopener noreferrer`)·고정 안내·소개·이 공간의 예정 모임).
  실시간 영업 상태·예약 가능 시간·지도 서비스의 사진·리뷰·별점 없음. 모임 상세의 공간 카드에도 외부 지도 링크(2026-12-02)
- 신고(`ReportDialog`): 사유 7종(필수), 상세 내용(기타면 필수, 1000자), 자동 제재 없음 안내, 실제 접수 성공 시에만 "신고가 접수됐어요",
  중복·하루 10건·자기 신고 등 오류 문구. 진입점: 모임 상세(이 모임/모임장), 참가자 관리(참가자 행 "신고")
- 모임 후기·평점(2026-11-30, 마이그레이션 10): 끝난 모임의 확정 참가자(모임장 포함)·결석 아님·종료 후 14일 안·active 계정이 후기 1개(수정·삭제 가능). 게임 평가(게임 연결 모임만 — 별점 1~5·난이도·한 줄 평 200자·스포일러 표시)는 게임 페이지(`/games/:id`)에 공개, 모임장 칭찬 태그(긍정 6종, 모임장 자기 칭찬 불가)는 개수만 익명 집계 — **사람에게 숫자 평점은 없음**. 불편한 점은 신고로. 모임 상세에 게임 링크·평점·모임장 칭찬·후기 CTA(마감일 KST)·스토리형 이미 플레이 안내, 모임 만들기·수정에 게임 선택(장르의 활성 게임 + 직접 입력), 내 모임 완료 탭 후기 배지·링크, 관리자 후기 탭(숨김 사유 필수)·게임 탭(등록·수정·활성 전환), 게임 페이지 후기 신고(후기 id로 — 작성자 id 비공개). 공개 게임 목록 화면은 아직 없음
- 관리자 도구(`/admin`): 로그인 + 관리자만(아니면 권한 없음, **서버 권한이 진짜 경계**). 탭 — 신고(상태 필터·상태/메모 저장, 후기 신고 표시), 모임(검색·숨김만·숨김/해제·취소), 후기(전체/숨김만·숨김/해제), 게임(등록·수정·활성 전환),
  사용자(검색·이용 제한/해제), 공간(등록·수정·공개 전환, 대표 전화·위도/경도·네이버/카카오 링크, 카카오맵 키가 있으면 "주소로 좌표 찾기"), 카테고리(활성/비활성)
- 정책(`/policies/terms|privacy|operations`): 초안 배너 + 의존성 없는 마크다운 부분집합 렌더러(HTML 해석 없음), 정해지지 않은 값은 "확정 전"
- 오류 경계: 라우트 오류 화면 + 앱 전역 오류 경계(데이터 계층 오류는 코드별 문구), 콘솔 출력은 개발 모드 전용(`devWarn`/`devError`)
- 데이터 계약: `DataAdapter`(조회·신청·취소·생성·수정·모임 취소·모집 전환·내 모임·참가자·승인/거절·출석·프로필·탈퇴·공간·신고·관리자 12종) + `AuthAdapter`,
  오류 `DataAdapterError(code, detail)`. mock 구현은 규칙을 흉내 내고, unconfigured 구현은 빈 조회 + `SERVICE_UNCONFIGURED` 쓰기 실패
- Supabase 어댑터(`src/data/supabase/`): 조회·쓰기를 RPC로 매핑(기준 데이터 select, 관리자 공간·카테고리 쓰기만 테이블 직접 DML), 클라이언트 주입, Zod 응답 검증(계약 불일치 → `UNKNOWN`),
  PostgREST·Auth·네트워크 오류 분류, 세션이 없으면 로그인 필요 RPC 미호출, PKCE 콜백(code 교환·주소 정리·returnTo), Kakao 플래그, service_role 키 가드
- DB(`supabase/migrations/`): 스키마·GRANT·RLS·RPC·기준 데이터 + 닉네임 예약어(포함 금지 관리자·운영자·운영진·운영팀·admin·hanpan / 완전 일치 금지 한판·탈퇴한사용자)
  + 공간 공개 조회·탐색 목록 공간 필터(마이그레이션 6) + 관리자 조회 RPC·공간 쓰기 보정·관리자 테이블 감사 트리거(7) + 예약어 '운영진'(8)
  + 관리자 권한은 active 계정만(`is_admin()`에 계정 상태 반영 — 9, Phase 5 검수)
  + 모임 후기·평점(`meeting_reviews`·games 확장·후기 RPC 13개·모임의 게임 활성·카테고리 일치 검증 — 10)
  + 공간 대표 전화·좌표·네이버/카카오 장소 링크(check 제약 6개 — 전화 형식·좌표 쌍/범위·링크 도메인 접두사, 쓰기 보정·`venue_to_json` 교체 — 11)
- 탈퇴한 모임장(`hostId`·`hostNickname` null): 상세 모임장 행에 "탈퇴한 사용자", 신청 대신 마감 안내
- 404 화면(없는 경로·없는 정책 slug)
- Phase 5(출시 전 점검): 보안 헤더(CSP 등) 빌드 생성(`dist/_headers`, Supabase origin은 env에서), Zod JIT 끄기(CSP unsafe-eval 없이), SPA 폴백을 Pages 기본 동작으로(`_redirects` 삭제), `.nvmrc`, `robots.txt`,
  접근성 수정(날짜 칸 버튼 이름에 보이는 글자 포함, 글자 200%에서 로딩 스켈레톤 넘침, 약관 새 탭 링크 스크린리더 안내), 역할×동작 권한 매트릭스와 DB 테스트, 배포·운영 문서(env 표·Supabase·OAuth·스모크·롤백·백업·사고 대응)

## 아직 구현하지 않은 범위

다음 기능은 **동작하지 않습니다.** 화면에서도 완료된 것처럼 표시하지 않습니다.

- 실제 Supabase 연결의 나머지 확인 — 개발 프로젝트에서 Google 로그인 왕복과 핵심 흐름 일부는 확인했습니다(2026-11-26). 두 번째 계정 흐름(신청·승인 등)·신고·관리자 쓰기(공간 저장은 2026-12-02~03 확인)·오류 응답 형식·동시 신청 경쟁·운영 프로젝트는 미확인(카카오 로그인은 2026-12-04 공유용 사이트에서 성공 — 이메일 비동의 가입·화면 흐름 세부는 미확인)
- 운영 공간 제보 경로, 관리자의 카테고리 이름·순서 변경 화면(SQL Editor로 처리), 운영 이메일 등 정책 문서의 확정 전 값
- 이의제기 접수 화면(운영 이메일 미정 — `BLOCKED`)
- 이메일·푸시 알림(일정 변경·취소는 참가자에게 따로 알려야 한다고 화면에서 안내)
- 운영 배포(출시) — 개발용 Supabase에 연결된 공유용 사이트는 Cloudflare Pages에 배포했습니다(2026-11-26, `docs/DEPLOYMENT.md` §8). 운영 Supabase 프로젝트·정책 확정·사용자 승인이 필요(`BLOCKED`)

## 테스트 범위

- 단위: KST 날짜 유틸(시스템 시간대 UTC·America/Los_Angeles·Asia/Seoul·Pacific/Kiritimati), `kstDateTimeToIso`, URL 필터, 모임 상태,
  `sanitizeReturnTo`(외부 URL·`//`·`/\`·제어문자·로그인 경로 거부), 모임 Zod 스키마(길이·시작 30분~90일·소요·정원·홀덤·교차 규칙·서버 오류 매핑),
  오류 문구(모든 ErrorCode), 상세 CTA 상태표, 내 모임 분류, mock 규칙(정원·auto/manual·대기·중복·자기 모임·취소/마감/시작 후 거절·
  본인 취소 시 카운트 감소·대기자 자동 승격 없음·모임장 취소 시 meeting_cancelled·수정 규칙·생성 규칙·레이트 리밋·이용 제한·최초 설정·탈퇴),
  mock 어댑터(저장·인증·동시 중복 신청·오류 주입), seed 구성, 닉네임 예약어(포함/완전 일치),
  Supabase 어댑터(오류 매핑·Zod 응답 검증·필터/입력 → RPC 인자·세션 없을 때 RPC 미호출·service_role 키 가드·returnTo/콜백/Kakao 플래그·auth 이벤트), 데이터 팩토리 분기,
  `useAsyncData`·`AuthProvider`·`useMeetingList` 사용자 전환 시 이전 데이터 폐기·다시 요청,
  Phase 4: 외부 링크 https 필터(`javascript:`·`http:` 거부), 마크다운 파서, 공간·신고 폼 검증, 공간 선택·게임 연결 보존, mock 공간·신고·관리자 규칙(관리자 외 `NOT_ADMIN`),
  Supabase 공간·신고·관리자 인자·응답 검증·테이블 쓰기 오류 매핑, 콘솔 직접 호출 금지 검사
- 컴포넌트: Button·Chip·Dialog·MeetingRow·ExplorePage, 상세 CTA 상태별 렌더·신청 성공/실패 원복·더블클릭 1회·신청 취소·공유·신고 안내,
  MeetingForm 검증 오류·첫 오류 포커스·추가 설정 펼침·서버 오류 매핑, 참가자 관리 권한 없음·승인·거절·취소·출석, 내 모임 탭(키보드)·칩 전환,
  인증 가드·returnTo·최초 설정·로그아웃, `/auth/callback`(PKCE 교환·최초 설정 분기·실패 안내), 상세의 탈퇴한 모임장·작은 장르 사진(실패하면 플레이스홀더),
  ReportDialog(필수값·기타 본문·오류 매핑·성공 시에만 토스트), 관리자 권한 없음·탭·신고 처리·숨김 사유 필수, 공간 목록·상세(외부 링크 rel/https),
  정책 페이지(초안 배너·404·HTML 비해석), MeetingForm 공간 선택, 전역 오류 경계, 계정 상태 안내 띠(이용 제한·탈퇴 요청)
- E2E(Chromium, mock): 기존 탐색 시나리오 + 비로그인 상세 → 로그인 → 원래 상세 복귀 → 신청 → 새로고침 유지, 승인제 신청, 신청 실패 주입 후 재시도,
  모임 생성 → 상세 → 탐색 목록 노출, 게스트 신청 → 모임장 승인·거절 → 모임 취소 → 게스트 내 모임 확인,
  320px 상세 제목·인원·CTA 바 비겹침 및 가림 없음, 새 화면 6개 뷰포트 가로 오버플로 없음.
  Phase 4: 공간 목록 → 필터 → 상세 → 외부 링크 속성, 모임 신고 → 접수 토스트 → 재신고 중복 안내, 관리자 신고 상태 변경·모임 숨김 → 탐색에서 사라짐 → 해제,
  일반 계정 `/admin` 권한 없음, 정책 3개 + 초안 배너, 공간·정책·관리자 화면 6개 뷰포트 가로 오버플로 없음. 테스트마다 새 브라우저 컨텍스트 + mock 저장소 초기화

- DB(PGlite, `npm run test:db`): 마이그레이션·GRANT·RLS·RPC 규칙·카운트 불변식·seed·`db:bundle`, **어댑터 계약 테스트**(실제 어댑터 + PGlite로 SQL을 실행하는 가짜 클라이언트).
  결과와 한계는 `docs/TEST_PLAN.md` §5~§6

- Phase 5: 보안 헤더 생성(env 유무·잘못된 URL·헤더 조작 입력 거부), Zod jitless, 색 대비(토큰을 읽어 WCAG 비율 계산 — 알려진 예외 3쌍 기록), 소스 보안 감사(innerHTML·eval·service_role·console·storage·VITE_ 목록),
  역할×동작 매트릭스 DB 테스트(이용 제한·탈퇴 요청·관리자), E2E 접근성(axe serious·critical 0건, 키보드·포커스 트랩, 글자 200%), CSP 스모크(`npm run test:csp`), 빌드 변형(`npm run check:builds`). 결과: `docs/TEST_PLAN.md` §3·§9

- 출시 전 마무리: 단위 테스트 전체를 시스템 시간대 America/Los_Angeles로 한 번 더(`npm run test:tz` — CI의 `npm run test`는 UTC), E2E `e2e/timezone.spec.ts`(브라우저 시간대 LA·UTC + `page.clock`으로 KST 자정 직전·직후 고정 — 날짜 칸의 오늘, 날짜 필터, 목록·상세 시각, 모임 만들기 날짜·시간 저장과 수정 화면 왕복),
  관리자 취소의 판단 순서(없는·숨김 모임 `NOT_FOUND`가 `NOT_ADMIN`보다 먼저)를 mock·Supabase 어댑터 계약 테스트에서 같은 결과로 확인

- 공간 연락처·지도(2026-12-02): DB `venue-contact-map.test.ts`(check 제약을 프론트 검증과 같은 입력으로 비교 — 전화·좌표·지도 링크 접두사, 트리거 공백 정리, 감사 로그에 필드 이름만, 새 응답 키·비공개 공간 숨김, 교체 함수 = 원본 + 표시 줄, 권한), `bundle.test.ts`(`--after 20261130000100` = 마이그레이션 11(2026-12-03부터 11·12 두 파일)·한 트랜잭션), 계약 테스트(저장·조회·제약 detail이 mock과 같음),
  단위(전화·좌표·카카오 링크·지도 링크 허용 접두사·폼 검증·응답 매핑·키 가드 이름·환경 변수·SDK 로더 캐시/재시도/시간 초과·가짜 `window.kakao`로 지도 생성·마커·확대 끔·키 없음·좌표 없음·로드 실패·관리자 좌표 찾기), CSP 생성(키 있음·없음), E2E(전화·지도 링크 속성, 320px 줄바꿈·넘침 없음), CSP 스모크(키 없는 빌드에서 카카오 요청 0건), 빌드 변형(가짜 키 빌드·REST 키 이름·키 형식)

- 대전 권역 추가(2026-12-03): DB `regions-v2.test.ts`(마이그레이션 12 적용 후 10행·정렬 순서 = 프론트 상수, 다시 실행해도 10행·운영자가 바꾼 이름·정렬값 유지, 1~11 상태의 기존 모임·프로필·공간 그대로, 새 권역으로 공간 등록·모임 생성·선호 권역·필터·권역명 검색·공간 정렬), `bundle.test.ts`(`--after 20261202000100` = 마이그레이션 12 한 파일), 계약 테스트(새 권역 공간 정렬이 mock과 같음), 단위(권역 상수·포함 동네·관리자 폼 권역 도움말과 `aria-describedby`), E2E(지역 선택·공간 찾기 권역 칩 10개, 관리자 폼 도움말 6개 뷰포트 넘침 없음)
- 장르 썸네일(2026-12-03): 단위 `CategoryThumbnail.test.tsx`(6개 장르 모두 서로 다른 사진·`alt=""`·width/height·목록 lazy/상세 eager·object-cover·채도 70%, 저장소 파일이 480×320 WebP·48KB 이하, 불러오기 실패 시 플레이스홀더, 장르가 바뀌면 다시 시도), 목록 행·상세 썸네일, `check:dist`(장르 사진이 `/assets/` 파일로 나오고 JS·CSS에 `data:image/webp` 없음)

자동 테스트가 접근성·보안을 보장하지는 않습니다. 스크린리더 실기기 확인, hover 등 상태별 색 대비 전수 점검, Safari/iOS 실기기 확인은 아직 하지 않았습니다.
