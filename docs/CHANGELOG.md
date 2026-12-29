# 변경 기록

상태: 앱 안 알림과 켜기/끄기(마이그레이션 14 — 개발 프로젝트 적용 전)까지 기록 (2026-12-29). 이전: 배포 직후 자산이 HTML로 1년 캐시되던 문제 수정까지 기록 (2026-12-22). 이전: 앱 안 의견 보내기(푸터·마이 화면 대화상자, 관리자 의견 탭, 마이그레이션 13 — 개발 프로젝트 적용 전)까지 기록 (2026-12-22). 이전: 베타 준비(링크 미리보기·앱 버전 표시·의견 보내기 링크·안드로이드 앱 연결 준비)까지 기록 (2026-12-07). 이전: 개발 의존성 보안 패치·오래된 문서 정리까지 기록 (2026-12-07). 이전: 로그인 버튼 카카오·Google 브랜드 모양·날짜 선택 줄 높이 축소까지 기록 (2026-12-04). 이전: 카카오 로그인 켬(개발 프로젝트·공유 사이트, 문서)까지 기록 (2026-12-04). 이전: 앱 아이콘 "H + 포인트 점"·브랜드 점 색까지 기록 (2026-12-04). 이전: 홈 화면 앱(PWA)·날짜 선택 칸 크기 축소까지 기록 (2026-12-04). 이전: UI 다듬기 — 글자 크기·보조 글자 색·포인트 색까지 기록 (2026-12-04). 이전: 홈 히어로 사진까지 기록 (2026-12-03). 이전: 장르 예시 사진 썸네일·E2E 간헐 실패 2건(헤더 Tab 순서, 320px 하단 CTA 바) 수정까지 기록 (2026-12-03). 이전: 개발 프로젝트 마이그레이션 11·12 적용·카카오맵·공간 입력 결과까지 기록 (2026-12-03). 이전: 대전 권역 4개 추가(코드·테스트·문서)까지 기록 (2026-12-03). 이전: 공간 연락처·지도(2026-12-02). 이전: 모임 후기·평점(2026-11-30). 이전: Cloudflare Pages 첫 배포·GitHub Actions CI 첫 실행까지 기록 (2026-11-26)

형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따른다. 각 항목에는 실제로 끝난 작업과 실제로 실행한 검증만 적는다.

## [Unreleased]

### 추가 — 앱 안 알림과 켜기/끄기 (2026-12-29, 마이그레이션 14 — 개발 프로젝트 적용 전)

- **알림 6가지**: 모임장에게 새 신청·신청 취소, 신청자에게 승인·거절, 신청 중인 사람에게 일정·장소 변경과 모임 취소. 헤더 종(읽지 않은 수)과 `/notifications` 목록. 이메일·푸시는 보내지 않는다.
- **켜기/끄기**: 전체 스위치와 종류별 스위치 3개(마이 화면, 알림 화면의 "알림 설정"). 기본은 모두 켬, 끈 동안의 일은 알림으로 남지 않는다.
- **DB**: 새 테이블 2개·트리거 2개·본인 RPC 5개([DB_SCHEMA §2.8·§9.25](./DB_SCHEMA.md#28-앱-안-알림-마이그레이션-14), [SECURITY §3.4](./SECURITY.md#34-앱-안-알림-마이그레이션-14-2026-12-29)). 보관 90일. 적용 순서는 **DB 먼저, 그다음 main 병합**([DEPLOYMENT §3.2.5](./DEPLOYMENT.md#325-마이그레이션-14-적용--main-병합-순서-앱-안-알림-2026-12-29)).
- **문구**: 모임 수정·취소·거절 화면과 약관·운영정책·개인정보처리방침 초안의 "알림이 없다"는 설명을 실제 동작에 맞게 고쳤다. mock 저장 버전 v5 → v6.
- 검증: 단위 654개, DB(PGlite) 318개, E2E 121개, CSP·PWA 9개, 시간대, 빌드 검사 38/38 통과. **실제 Supabase에서는 아직 확인하지 않았다.**

### 수정 — 배포 직후 스타일·스크립트가 HTML로 1년 캐시되던 문제, 링크 미리보기 테스트의 경쟁 상태 (2026-12-22)

- **무엇이 있었나**: 6cc7cbc 배포 직후 공유 사이트를 연 브라우저에서 `/assets/index-….css`가 HTML(SPA 폴백)로 와 스타일이 모두 빠졌고, `/assets/*`의 `public, max-age=31536000, immutable`이 그 응답에도 붙어 브라우저 HTTP 캐시에 1년 남았다(서버가 정상 CSS를 준 뒤에도 새로고침으로 풀리지 않음). Pages는 없는 파일에 SPA 폴백을 주고 `_headers` 규칙을 그 응답에도 붙인다 — 배포가 엣지에 퍼지는 몇 초 동안 새 HTML + 아직 없는 자산 조합이 생긴다. 자세히는 [SECURITY §7.2](./SECURITY.md#72-배포-직후-cssjs-자리에-html이-캐시된-사고와-캐시-규칙-2026-12-22).
- **캐시 규칙**(`scripts/lib/security-headers.mjs`): `/assets/*` → `public, max-age=0, must-revalidate`(매번 재검증 — ETag 304, 재방문 속도는 서비스 워커의 자산 캐시 우선). `/icons/*`·`/og-image.png` 7일 → 1시간(해시 없는 공개 파일은 1시간 이하 — 새 파일을 더할 때 폴백 HTML이 남는 시간을 묶는다. 앞으로 더할 `/screenshots/*`도 같은 기준). 새 `cacheControlProblem`: 어느 경로든 immutable 금지, `/assets/*`는 max-age 0 + must-revalidate, 그 밖은 1시간 이하.
- **오염된 브라우저 풀기 — 자산 이름 한 번 모두 바꿈**: 새 `scripts/lib/asset-names.mjs`(`ASSET_NAME_PREFIX` `g2`), `vite.config.ts` `build.rolldownOptions.output`이 JS 진입점·청크·CSS·이미지 모두 `assets/g2-[name]-[hash]…`. 내용이 같아 해시가 그대로인 CSS(`index-XaovNrYl.css` → `g2-index-XaovNrYl.css`)·청크도 주소가 바뀐다. `/assets/` 경로는 그대로.
- **서비스 워커**(`public/sw.js`): `/assets/*` 응답이 HTML이면 `cache: 'reload'`로 **한 번만** 다시 받는다(정상이면 그것을 돌려주고 저장 — HTTP 캐시의 잘못된 사본도 덮임, 그래도 HTML이면 예전처럼 그대로 돌려주고 저장 안 함). `VERSION` `hanpan-v2` → `hanpan-v3`(예전 이름 자산 캐시 정리).
- **회귀 방지**: `check:dist` 3번이 `_headers`의 모든 `Cache-Control`을 위 규칙으로 검사(예전 "immutable이 있어야 함" 검사를 뒤집음), 7번이 `dist/assets/`의 모든 파일 이름이 `g2-`로 시작하는지와 장르·히어로 사진 파일(`isBuiltAssetOf`)을 확인. `scripts/security-headers.test.ts` +2(캐시 규칙·점검 함수 13가지 값, 자산 이름 틀).
- **CI 실패 수정**(b856c26 "CSP 스모크" 단계): `e2e/pwa.spec.ts` 링크 미리보기 테스트가 `og:title`을 `page.title()`과 비교했는데 앱이 뜨면 제목이 "모임 찾기 | HANPAN."으로 바뀌어 경쟁 상태였다. 이제 `request.get('/')`로 받은 **HTML 원문**을 DOMParser로 읽어 `<title>`·메타 태그를 비교한다(미리보기 수집기가 읽는 것과 같은 원문). 매니페스트 테스트의 description도 같은 원문에서 읽는다. 다른 메타 검사는 앱이 바꾸지 않는 값이라 경쟁 없음(앱이 실행 중 바꾸는 것은 `document.title`뿐 — `src/lib/useDocumentTitle.ts`).
- **테스트**: `e2e/pwa.spec.ts` 새 테스트 1(서비스 워커가 보내는 요청을 `context.route`로 가로채 첫 응답만 HTML로 → 다시 받은 CSS를 돌려주고 저장, 정말 없는 파일은 HTML 그대로·저장 안 함, 파일마다 요청 정확히 2번), 캐시 기대값(아이콘·그림 1시간, 캐시 이름 v3). `e2e/csp.spec.ts`: 진입 스크립트 이름 `g2-index-…`, `/assets/*` `public, max-age=0, must-revalidate`·JavaScript 형식.
- **오래 열어 둔 탭(확인만, 고치지 않음)**: 배포 뒤 없어진 lazy 청크를 부르면 라우트 오류 화면 "화면을 불러오지 못했어요." + [새로고침](헤더·하단 내비·푸터는 그대로). 새로고침하면 정상. mock 빌드 미리보기에서 공간 화면 청크 요청을 HTML(200)로 바꿔 390·1280px로 확인(임시 스크립트, 저장소에 넣지 않음).
- **문서**: [SECURITY §7·§7.2](./SECURITY.md#72-배포-직후-cssjs-자리에-html이-캐시된-사고와-캐시-규칙-2026-12-22)(생성 결과·표·사고 기록), [DEPLOYMENT §7.2](./DEPLOYMENT.md)(배포 직후 주의·`curl` 확인·이용자 안내, §8·§9 기대값), README(PWA 캐시 줄·`hanpan-v3`), TEST_PLAN(캐시 헤더 행, 결과 §17), NEXT_STEPS(예전 확인 기록에 바뀐 값 표시), `scripts/make-app-icons.mjs`·`make-og-image.mjs` 주석.
- **검증(실제 실행)**:
  - `npm run verify` 통과(두 번째 실행) — 단위 78개 파일 648, DB 19개 파일 306, build, check:seed, check:dist(빌드 자산 59개 모두 `g2-`). 첫 실행은 이번 변경과 무관한 시간 초과 2건(전체 실행 부하에서 `src/data/index.test.ts` "supabase 어댑터(동적 import)" 5초 초과와 그 여파로 다음 테스트 1건, `AdminPage.test.tsx` 공간 탭 5054ms)으로 실패 — 두 파일만 돌리면 14개 통과(동적 import 405ms).
  - `npm run test:csp` 9 통과(CSP 5·PWA 4), `npm run test:pwa` 3번 연속 4 통과, `npm run check:builds` 38/38 통과.
  - 검출력: 서비스 워커에서 다시 받기를 뺀 사본으로 새 PWA 테스트가 실패(받은 형식 `text/html`), `check:dist`가 망가뜨린 `dist` 사본 5가지(`/assets/*` immutable, 매니페스트 7일, must-revalidate 없음, 접두어 없는 CSS, 접두어 없는 장르 사진)를 모두 실패로 잡고 대조군은 통과(임시 사본, 저장소 밖).
  - 미확인: 실제 Pages에서 새 헤더·`g2-` 이름 — push 뒤 [DEPLOYMENT §7.2](./DEPLOYMENT.md)의 `curl` 3개로 확인한다. 이미 오염된 브라우저가 새 배포에서 풀리는지(주소가 바뀌므로 풀릴 것으로 본다).

### 기능 — 앱 안 의견 보내기: 푸터·마이 화면 대화상자, 관리자 의견 탭, 마이그레이션 13 (2026-12-22)

베타 테스트 결정(안드로이드 TWA + 홈 화면 앱, 패키지 이름 `kr.hanpan.app`, 베타 DB = 지금의 개발 프로젝트, 의견 창구 = 앱 안 DB 저장, 테스터 로그인 = 카카오 위주)에 맞춰 외부 폼 링크 대신 앱 안에서 의견을 받는다. **마이그레이션 13은 개발 프로젝트에 아직 적용하지 않았고 push하지 않았다** — 적용 → push 순서는 [DEPLOYMENT §3.2.4](./DEPLOYMENT.md#324-마이그레이션-13-적용--push-순서-의견-보내기-2026-12-22). v3 디자인은 바꾸지 않았다(새 화면 요소는 기존 대화상자·라디오·글상자·칩·배지·푸터 링크 모양을 그대로 씀).

- **DB(마이그레이션 13 `20261208000100_feedback.sql`)**: 새 테이블 `feedback`(종류 bug/idea/other, 본문 1~1000자, 보낸 화면 경로 200자·버전 40자(선택), 상태 new/read/done, 관리자 메모 200자, 처리 시각·처리자) — check 제약 8개, RLS 켬·정책 0개·anon/authenticated 테이블 권한 없음(RPC만). `submit_feedback`(로그인·최초 설정 완료, 이용 제한 계정 허용·탈퇴 요청 거부, 경로는 쿼리·해시를 잘라 경로만, 하루 10건 `RATE_LIMITED` `feedback_24h` — advisory lock), `admin_list_feedback`(상태 필터·최신순·페이지·total, 이메일·사용자 id 없이 닉네임만 — 탈퇴 요청 작성자는 null), `admin_update_feedback`(상태·메모, 확인함·처리 완료면 처리 시각·처리자, 새 의견으로 되돌리면 지움, audit `admin.feedback_status` {from, to, note} — 의견 본문은 남기지 않음). 보낼 때는 audit 없음. 계정을 지우면 의견도 cascade로 지워진다. 연락처·User-Agent는 받지 않는다.
- **어댑터**: `DataAdapter`에 `submitFeedback`·`adminListFeedback`·`adminUpdateFeedback`(`ADMIN_FEEDBACK_PAGE_SIZE` 20), Supabase(인자 변환·응답 Zod 검증), mock(`src/data/mock/feedbackRules.ts` — DB와 같은 판단 순서·오류 코드, 저장 키 `hanpan.mock.v5`, 예시 의견 2개), 설정 없음(unconfigured). 프론트 규칙은 `src/domain/feedback.ts`(종류·상태 문구, 한도, 경로·버전 정리 — 저장할 수 없는 값은 null로 보내 의견 보내기가 실패하지 않게).
- **화면**: 새 `FeedbackDialog`(의견 종류 라디오 3개·내용 글상자 1000자·개인정보 안내, 보내면 "의견을 보냈어요. 고마워요!" 토스트, 오류는 대화상자 안 `role=alert`·입력 유지, 첫 오류 칸으로 포커스)와 `FeedbackButton`. 모든 화면 푸터 링크 줄 끝 "의견 보내기"(링크 모양 버튼 — 비로그인이면 지금 화면을 returnTo로 저장하고 로그인 화면, 최초 설정 전이면 설정 화면, 설정 화면 자신에서는 아무것도 하지 않음)와 마이 화면 "앱 정보"의 "의견 보내기" 버튼. 보낸 화면 경로(쿼리·해시 없이)와 앱 버전("0.9.0 abc1234")은 자동으로 함께 저장한다. 관리자 도구에 "의견" 탭(`/admin?tab=feedback` — 상태 칩 새 의견·확인함·처리 완료·전체, 종류·상태 배지·본문(줄바꿈 유지)·보낸 사람·시각·화면 경로·앱 버전, 메모 200자, "확인함"/"처리 완료"(확인 대화상자)/"다시 새 의견으로", 더 보기 20개씩, 목록에서 빠지면 요약으로 포커스).
- **`VITE_FEEDBACK_URL`의 용도 변경**: 이제 푸터·마이 화면에 외부 링크를 두지 않고, 값이 있으면 의견 보내기 대화상자 아래 "다른 테스터와 이야기하기(외부)"(새 창·`noopener noreferrer`)만 보인다. 검증 규칙(https만, 틀리면 운영 빌드 실패)은 그대로이고 주석·오류 문구 끝부분만 바꿨다. `RATE_LIMIT_MESSAGES`에 `feedback_24h` 추가.
- **문서**: [DB_SCHEMA](./DB_SCHEMA.md)(§2.7 테이블, §9.23·§9.24 RPC, 권한·RLS·오류·audit·FK·결정), [DEPLOYMENT §3.2.4](./DEPLOYMENT.md#324-마이그레이션-13-적용--push-순서-의견-보내기-2026-12-22)(적용 → push 순서, 확인 SQL·기대값, `TWA_PACKAGE_NAME` 값), [SECURITY](./SECURITY.md)(§3.3 의견, 입력 검증, 한도, 로그), 개인정보처리방침 초안·앱 안 문서(처리 목적·수집 항목 "의견 보내기"·공개 범위·보관 기간 1년(제안)·계정 삭제 시 함께 삭제), [UI_SPEC](./UI_SPEC.md)(§4.12 의견 보내기 대화상자, 푸터·앱 정보·관리자 의견 탭), [BETA_TEST](./BETA_TEST.md)(결정 반영, 시작 전 체크·안내문·시나리오 15·16·처리 흐름), [NEXT_STEPS](./NEXT_STEPS.md)(결정 #15~#18 갱신, 다음 순서 0-0 마이그레이션 13 적용 → push), [APP_RELEASE](./APP_RELEASE.md)(경로·패키지 이름 `kr.hanpan.app` 결정 — 서명 키·지문·도메인은 남음), [OPERATIONS §6.1](./OPERATIONS.md)(의견 탭), [ARCHITECTURE](./ARCHITECTURE.md)(폴더 구조·env), [TEST_PLAN](./TEST_PLAN.md)(§5·§6·§7, 결과 §16), README, `.env.example`.
- **안 쓰는 파일(지우지 않음, 이전 기록 그대로)**: `src/components/ui/index.ts`, `public/images/.gitkeep`.
- **검증(실제 실행)**:
  - `npm run verify` 통과 — 단위 78개 파일 646(새 파일: `FeedbackDialog.test.tsx` 13, `AdminFeedbackTab.test.tsx` 8, `src/domain/feedback.test.ts` 5, `SiteFooter.test.tsx` 3 → 6), DB 19개 파일 306(새 파일: `feedback.test.ts` 11, `adapter-contract-feedback.test.ts` 1, `bundle.test.ts` +2), build, check:seed, check:dist. 첫 실행은 이번 변경과 무관한 `AdminPage.test.tsx` 공간 탭 테스트 하나가 전체 실행 부하에서 5042ms로 5초 제한을 넘어 실패했다(그 파일만 돌리면 11개 통과, 그 테스트 3238ms). 고치지 않고 다시 실행해 통과.
  - `npx playwright test e2e/a11y.spec.ts e2e/explore.spec.ts e2e/meetings.spec.ts e2e/feedback.spec.ts --project=chromium` 46 통과(새 `feedback.spec.ts` 1 — 비로그인 푸터 → 로그인 → 같은 화면 → 보내기 → 관리자 의견 탭 확인함, a11y에 의견 대화상자(보통·오류)·관리자 의견 탭·처리 완료 확인 대화상자 axe 추가).
  - `npm run test:csp` 8 통과(로그인 흐름에 의견 대화상자 검증 오류 → 보내기 추가, 관리자 탭 8개).
  - `npm run db:bundle -- --after 20261203000100` → `supabase/.bundle/migrations-after-20261203000100.sql`(Git 제외)에 `20261208000100_feedback.sql` 1개만, begin … commit.
  - 임시 스크린샷(저장소에 넣지 않음, e2e 모드 mock 개발 서버): 의견 대화상자 390·1280px(보통·오류), 관리자 의견 탭 390·1280px(새 의견·전체·처리 완료 확인) — 푸터 버튼·처리 버튼 44px, 라디오 줄·보내기 52px, 가로 넘침 0. 관리자 탭 줄은 768px 미만에서 "사용자"·"카테고리"가 두 줄로 접히는데 탭 7개일 때도 같았다(이번 변경 전부터).
  - 다시 돌리지 않은 것: `npm run test:e2e` 전체, `npm run test:tz`, `npm run check:builds`, `npm run screenshots`.
  - 미확인: 마이그레이션 13의 개발 프로젝트 적용·확인 SQL, 적용 뒤 공유 사이트에서 보내기 → 관리자 탭 확인(PostgREST 경유).

### 기능 — 베타 준비: 링크 미리보기, 앱 버전 표시, 의견 보내기 링크, 안드로이드 앱 연결 준비 (2026-12-07)

알파·베타 테스트와 안드로이드 Play 스토어 앱을 낼 수 있게 앱 쪽만 준비했다. 유료 가입·외부 계정 설정·배포 환경 변수 변경은 하지 않았고, 값이 정해지면 Cloudflare Pages 환경 변수만 넣어 재배포하면 켜진다. v3 디자인은 바꾸지 않았다(새 화면 요소는 기존 섹션·푸터 링크 모양을 따름).

- **버전 0.9.0**: `package.json`·`package-lock.json`의 version 0.1.0 → 0.9.0(`npm version --no-git-tag-version`). `vite.config.ts` define `__APP_VERSION__`(package.json)·`__APP_COMMIT__`(커밋 앞 7자리 — `CF_PAGES_COMMIT_SHA` → `GITHUB_SHA` → `git rev-parse` → `local`, 단위 테스트는 `local`), `src/lib/appInfo.ts`가 "HANPAN 베타 0.9.0 · 빌드 abc1234"(0.x만 "베타"). 마이 화면 맨 아래 "앱 정보" 섹션(최초 설정 화면에는 없음)과 전역 오류 화면 맨 아래에 표시.
- **의견 보내기 링크**: 새 공개 env `VITE_FEEDBACK_URL`(선택). `src/lib/feedbackUrl.ts` — 앞뒤 공백 정리, https·호스트·사용자 정보 없음·500자 이하(외부 링크 `safeExternalUrl`과 같은 규칙 — 같은 결과인지 단위 테스트로 비교), 가운데 공백·제어 문자 거부. 값이 있는데 틀리면 운영 빌드 실패(`javascript:`·`http:` 등 — 개발 서버는 경고, 앱은 링크 숨김). 있으면 마이 "앱 정보"와 푸터 링크 줄 끝에 "의견 보내기(외부)"(`ExternalLink` — 새 창·`noopener noreferrer`). `ExternalLink`에 `tone="quiet"`(푸터 링크 모양) 추가. 이 파일은 `vite.config.ts`도 불러 써서 다른 파일을 import하지 않는다(설정 로더가 확장자 없는 import를 경고했음).
- **링크 미리보기(Open Graph)**: `public/og-image.png`(1200×630, 47,692B — 흰 바탕, 워드마크 "HANPAN."(마침표만 브랜드 점 색)·"대전 보드게임 모임"·보조 문구, 오른쪽에 앱 아이콘. 히어로 사진은 넣지 않음). 새 스크립트 `scripts/make-og-image.mjs`(Playwright Chromium 캔버스, 새 의존성 없음, 색은 `index.css` 토큰, 아이콘은 `icon-512.png`를 줄여 씀, 한글은 시스템 글꼴, 글자가 아이콘과 겹치면 실패). `index.html`에 og:type·site_name·title·description(= description)·image(`?v=1`)·image:width·height·alt·locale `ko_KR`, twitter:card `summary_large_image`. 운영 빌드에서 `VITE_SITE_URL`이 https origin이면 `og:image`를 절대 주소로 바꾸고 `og:url`을 넣는다(`scripts/lib/open-graph.mjs`, 속성 이스케이프). 아니면 상대 주소 그대로 + 빌드 로그 한 줄. `_headers`에 `/og-image.png` 7일 캐시.
- **안드로이드 앱(TWA) 연결 준비**: 빌드 전용 env `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`(번들에 들어가지 않음). 둘 다 있으면 `dist/.well-known/assetlinks.json`(`delegate_permission/common.handle_all_urls`) 생성, 없으면 파일 없음, 하나만 있거나 형식이 틀리면 빌드 실패(값은 출력하지 않음 — `scripts/lib/twa.mjs`). 파일이 있을 때만 `_headers`에 그 경로의 `Content-Type: application/json`·1시간 캐시(없으면 그 주소는 SPA 폴백 HTML이라 붙이지 않음). 매니페스트 `shortcuts` 2개(모임 만들기 `/meetings/new`, 내 모임 `/my/meetings` — 아이콘은 기존 192 아이콘 주소 그대로라 서비스 워커 미리 받기 목록·`VERSION`은 그대로).
- **점검 추가**: `check:dist` 9번(Open Graph 태그·그림 1200×630·`?v=N`·`VITE_SITE_URL`에 따른 절대/상대 주소와 og:url·`/og-image.png` 캐시 규칙), 10번(assetlinks.json이 `TWA_*` env와 같은지·JSON 구조·헤더, env 없는데 파일이 있으면 실패), 8번에 매니페스트 바로가기(앱 안 경로·아이콘 주소 버전). `check:builds`에 `release-env` 성공 변형(예시 사이트 주소·의견 주소·`com.example.hanpan`·가짜 지문 00:01:…:1F)과 실패 변형 4개(`javascript:`·`http:` 의견 주소, TWA 값 하나만, 31바이트 지문). `scripts/csp-preview.mjs`는 로컬 `.env.local`과 무관하게 베타·앱 값을 비운다.
- **문서**: 새 [APP_RELEASE](./APP_RELEASE.md)(TWA — PWABuilder·Bubblewrap, 패키지 이름은 못 바꿈·도메인 결정과 함께, 서명 키 보관·Play App Signing·지문 → Pages `TWA_*` → 재배포 → curl 확인, 개발자 계정 일회성 등록비·새 개인 계정 비공개 테스트 요건은 `미확인:`, 내부 → 비공개 → 프로덕션, 스토어 자료, 로그인은 크롬 기반이라 WebView 차단 대상 아님 `미확인:`, 도메인 변경 시 재연결, 아이폰은 홈 화면 추가 — App Store는 나중), 새 [BETA_TEST](./BETA_TEST.md)(알파·베타 정의, 시작 전 체크, 테스터 안내문, 계정 2개 시나리오 14개, 버그 등급·처리, 종료 기준). DEPLOYMENT §2 환경 변수 표, SECURITY §4·§6·§7·§14, ARCHITECTURE §11·§12, UI_SPEC §3.2 푸터·§4.6 앱 정보, README(버전·문서·환경 변수·PWA), NEXT_STEPS 다음 순서 6·7과 결정 #15~#18, TEST_PLAN 빌드 변형 행, `.env.example`.
- **안 쓰는 파일(지우지 않음, 이전 기록 그대로)**: `src/components/ui/index.ts`, `public/images/.gitkeep`.
- **검증(실제 실행)**:
  - `npm run verify` 통과 — 단위 75개 파일 617(새 파일: `src/lib/appInfo.test.ts`·`feedbackUrl.test.ts`, `src/components/layout/SiteFooter.test.tsx`, `src/pages/ProfilePage.test.tsx`, `scripts/app-release.test.ts`), DB 17개 파일 292, build, check:seed, check:dist(로컬 `.env.local` — og:image 상대 주소, 앱 연결 파일 없음).
  - `npm run check:builds` 38/38 통과(새: no-env의 상대 주소·파일 없음·의견 주소 없음, `release-env` 빌드·check:seed·check:dist·절대 주소·번들에 의견 주소·assetlinks 내용·헤더·번들에 TWA 값 없음, 실패 변형 4개).
  - check:dist가 망가진 결과를 잡는지 임시 스크립트로 확인(저장소에 넣지 않음): assetlinks 삭제·변조·JSON 깨짐·헤더 삭제, env 없이 파일만 남음, og:url 삭제·env 없는데 og:url, 그림 크기, `?v` 없음, og:description 불일치, twitter:card 삭제, 바로가기 외부 주소·아이콘 버전 불일치, `/og-image.png` 헤더 삭제 — 15건 모두 실패로 잡고 대조군 2건은 통과.
  - `npx playwright test e2e/a11y.spec.ts e2e/explore.spec.ts --project=chromium` 32 통과, `VITE_FEEDBACK_URL`을 넣고 `e2e/a11y.spec.ts` 17 통과. `npm run test:csp` 8 통과(pwa 3 포함 — 새 테스트: 링크 미리보기 태그·그림 크기·캐시, 매니페스트 바로가기), `npm run test:pwa` 3 통과.
  - 임시 스크린샷(저장소에 넣지 않음): `og-image.png`, `VITE_FEEDBACK_URL`을 넣은 e2e 모드 마이 화면 390·1280px — 앱 정보 버전 줄 13px muted, 의견 보내기 링크 44px 높이·새 창·`noopener noreferrer`, 푸터 링크는 muted·밑줄 없음, 가로 넘침 없음.
  - 미확인: 실제 Cloudflare Pages에서 `CF_PAGES_COMMIT_SHA`가 들어오는지, `.well-known` 폴더 응답, 메신저(카카오톡 등) 미리보기 표시, TWA 실제 기기 로그인.

### 정리 — 개발 의존성 보안 패치, 오래된 문서 정리 (2026-12-07)

- **의존성**: `npm audit`의 개발 의존성 2건을 `npm audit fix`(`--force` 없이)로 고쳤다 — `cross-spawn` 7.0.6 → 7.1.2(critical, Windows 명령·인자 주입), `minimatch` 11.0.9 → 11.0.10(low). `package-lock.json`은 이 두 패키지 항목만 바뀌었고 `package.json`은 그대로. 이후 `npm audit` 0건, `npm audit --omit=dev` 0건.
- **문서**: UI_SPEC §2.3 글자 크기 표를 `418f95a`(UI 다듬기) 값으로(목록 제목 모바일 16px `text-base-plus`, 메타 13/14px, 첫 줄 참여 조건·남은 자리 13px, 인원 모바일 15px, 상세 제목 위 줄·공간 유형·권역 13px), §3.2 히어로·§3.3 #5를 `a3abefa`(AI 예시 사진, 없어진 `public/images/hero.jpg` 구성 설명 삭제)로. NEXT_STEPS 결정 #4(히어로 사진 — `a3abefa`)·#6(보조 글자 hover 대비 — `418f95a`로 hover 5.56:1·soft 5.41:1)을 해결로. TEST_PLAN §3 색 대비 행을 현재 값(통과 30쌍, 알려진 예외 1쌍 border/surface)으로.
- **점검(고칠 것 없음)**: 운영 빌드 경고 0건(`npm run build`). mock 데이터 운영 빌드 미리보기(`scripts/csp-preview.mjs` — 실제 Supabase에 접속하지 않음)에서 홈·모임 상세·공간 목록·공간 상세·로그인·마이·내 모임 콘솔 오류·경고 0건(서비스 워커 허용). 안 쓰는 파일(지우지 않음): `src/components/ui/index.ts`(어디서도 import하지 않는 묶음 파일), `public/images/.gitkeep`(히어로가 `src/assets/hero/`로 옮겨 간 뒤 빈 폴더 자리표시).
- **검증(실제 실행)**: `npm run verify` 통과(단위 70개 파일 584, DB 17개 파일 292, build, check:seed, check:dist).

### 변경 — 로그인 버튼 카카오·Google 브랜드 모양, 날짜 선택 줄 높이 축소 (2026-12-04)

- **로그인 소셜 버튼**(새 `src/components/auth/SocialLoginButton.tsx`, `LoginPage`): 각 제공자의 브랜드 버튼 모양으로 바꾸고 순서를 카카오(켜졌을 때) 위·Google 아래로. 동작은 `Button` 그대로(Promise 중복 방지·loading·`focusableWhenDisabled`) — `Button`에 `kakao`·`google` variant를 더했다(className 덮어쓰기 없이 variant별 클래스 표). 둘 다 lg 52px·전체 폭·모서리 12px(새 토큰 `--radius-social`), 아이콘 20px 왼쪽 고정(`aria-hidden`)·글자 가운데, 이름 "카카오로 계속하기"·"Google로 계속하기" 그대로.
  - 카카오: 바탕 `#FEE500`·hover `#F0D800`, 말풍선 심볼 검정(같은 모양으로 그린 인라인 SVG — 공식 심볼 파일 아님), 글자 검정 85%. Google: 흰 바탕·hover soft, 1px 테두리 `#747775`, 글자 `#1F1F1F`, 공식 4색 G(인라인 SVG, 모양·색 그대로). 색 토큰 `--color-kakao`·`-kakao-hover`·`-kakao-label`·`-google-border`·`-google-label`.
  - 서비스 설정 전(`unavailable`): 기존 비활성 회색 모양 + 아이콘 `opacity-40 grayscale`, `aria-disabled`(포커스 가능). 포커스 링은 전역 스타일 그대로 — 두 버튼에서 보이는 것을 임시 스크린샷으로 확인.
  - 출시 전 카카오·Google 공식 리소스·브랜드 가이드로 최종 확인할 것(UI_SPEC §4.6 `미확인:`).
- **날짜 선택 줄 높이**(`DateStrip`): 데스크톱 줄 `md:min-h-19` → `md:min-h-14`, 칸 `md:min-h-17` → `md:min-h-14`(칸 56px, 줄은 아래 구분선 1px 포함 57px — 이전 76px). 모바일 칸 `min-h-14` → `min-h-13`(52×52px, 터치 44px 이상). `py-1.5`·가로 스크롤 영역 위아래 여백(포커스 링용)·글자 크기·색·선택 상태·구분선은 그대로.
- **테스트**: 단위 +12 — 새 `SocialLoginButton.test.tsx` 4(이름·`aria-hidden` 아이콘·브랜드 클래스, 중복 실행 방지, 비활성 `aria-disabled`·회색·아이콘 흐림), 새 `LoginPage.test.tsx` 3(카카오가 Google보다 앞, 꺼지면 Google만, unconfigured에서 둘 다 `aria-disabled`), `contrast.test.ts` +5쌍(카카오 글자 합성 `#262200`/`#FEE500` 12.52:1·hover 11.34:1, Google 글자 흰 배경 16.48:1·soft 15.37:1, Google 테두리 4.53:1 그래픽). 날짜 칸 높이를 기대값으로 검사하는 테스트는 없었다.
- **검증(실제 실행)**: `npm run verify` 통과(단위 70개 파일 584 — +12, DB 17개 파일 292, build, check:seed, check:dist), `npx playwright test e2e/explore.spec.ts e2e/a11y.spec.ts --project=chromium` 32개 통과, 카카오 버튼까지 axe로 보려고 `VITE_AUTH_KAKAO_ENABLED=true`로 `e2e/a11y.spec.ts` 17개 다시 통과. 임시 스크린샷·측정(저장소에 넣지 않음): 로그인 390·1280px(버튼 52px·모서리 12px·아이콘 왼쪽 21px·글자 가운데, 키보드 포커스 링 두 버튼 모두 보임), 서비스 설정 전 빌드의 비활성 모양, 날짜 줄 1280px 칸 121×56·줄 57px, 390px 칸 52×52·8칸 가로 스크롤·문서 가로 넘침 0px. `screenshots` 프로젝트는 기준 이미지와 비교하지 않고 docs 이미지를 새로 찍는 방식이라 돌리지 않았다. 전체 `test:e2e`·`test:csp`·`check:builds`는 돌리지 않았다(CI).

### 검증 — 카카오 로그인 켬 (2026-12-04, 사람이 실제로 확인)

- **한 일**(개발 프로젝트·공유 사이트 — 순서와 함정은 DEPLOYMENT §5): Kakao Developers 앱(카카오맵용 앱)에서 카카오 로그인 ON, 리다이렉트 URI `https://<project-ref>.supabase.co/auth/v1/callback` 등록(REST API 키 설정 화면) → 개인 개발자 비즈 앱 전환(본인인증·앱 아이콘) → 동의항목: 닉네임 `profile_nickname` 필수, 프로필 사진 `profile_image` 선택, 카카오계정(이메일) `account_email` 선택 → Supabase Kakao provider 켬(Client ID = REST API 키, Client Secret = "카카오 로그인"용 코드). "Allow users without an email"도 켜도록 운영자에게 안내했다(화면으로 다시 확인하지는 않았다). Pages 환경 변수 `VITE_AUTH_KAKAO_ENABLED=true` 저장 → 재배포.
- **겪은 문제**: (1) Supabase(GoTrue)의 Kakao provider는 scope `account_email profile_image profile_nickname`을 항상 요청해(앱이 줄일 수 없음) 비즈 앱이 아닐 때 `invalid_scope: Invalid scope: account_email`로 실패 → 개인 개발자 비즈 앱 전환 뒤 동의항목 설정으로 해결. (2) 화면에 `500: Unable to exchange external code`, Supabase Auth 로그에 `oauth2: "invalid_client" "Bad client credentials"` → Client ID(REST API 키)·Client Secret("카카오 로그인"용 코드)을 다시 붙여 넣어 해결.
- **결과**: 공유 사이트에서 카카오 로그인 성공(Supabase Auth 로그에 `Login` 기록). 앱은 제공자의 이름·프로필 사진을 화면에 쓰지 않는다(`supabase/tests/schema.test.ts`의 가입 트리거 메타데이터 테스트).
- **확인 안 됨**: 이메일 비동의로 가입, 두 번째 카카오 계정, 같은 이메일의 Google 계정과 연결 여부, 앱 화면 흐름 세부(최초 설정 화면 등 — Auth 로그만 확인), 아이폰 홈 화면 앱에서 로그인. 운영 프로젝트는 여전히 없다(`BLOCKED:`).
- **문서**: DEPLOYMENT(상태·현재 상태·§0 표·§1 Kakao 앱 행·§2 Pages 환경 변수 메모·§3.3 provider 결과·**§5를 실제 순서와 함정으로 다시 씀**(예전 4단계 "프로필 사진은 요청하지 않는다"와 미확인 2줄 해소)·§6.1 표·§7 환경 변수·§8.1·§11 체크리스트), PRIVACY_DRAFT §2(Kakao 항목: 회원번호·닉네임(필수)·프로필 사진 주소(선택)·이메일(선택) → 인증 시스템에 저장, 화면에 쓰지 않음, "사진" 문구를 사진 파일/프로필 이미지 주소로 정리)와 앱의 개인정보처리방침 초안 `src/content/policies/privacy.md`(원본 초안을 고치면 함께 고치는 규칙), README(Supabase 상태·설정 4단계·아직 확인하지 않은 범위), NEXT_STEPS 다음 순서 5, SECURITY §13. 테스트는 정책 화면 테스트만 돌렸다(`npx vitest run src/pages/PolicyPage.test.tsx src/components/content` 9개 통과 — 정책 본문에 내부 표기가 없는지).

### 변경 — 앱 아이콘 "H + 포인트 점"·브랜드 점 색 (2026-12-04)

- **아이콘**(`scripts/make-app-icons.mjs`를 고쳐 다시 생성): 사용자가 고른 시안 1번 — 잉크 바탕에 도형으로 그린 흰 H(막대 3개)와 오른쪽 아래 브랜드 점. 글꼴("H." Arial)을 쓰지 않아 OS마다 모양이 달라지던 문제도 없어졌다. 시안(100×100) 좌표 그대로 두고 H와 점을 합친 덩어리의 가운데를 정가운데로 옮기며, 사각형 가장자리는 픽셀 격자에 맞춘다. 192·512(any)는 둥근 모서리·바깥 투명, maskable 512는 바탕을 끝까지 채우고 마크를 80%로 줄여 안전 영역 안(검사 유지), apple-touch-icon 180은 투명 없음. `public/favicon.svg`도 같은 디자인으로 스크립트가 만든다(32×32 좌표, 사각형을 16px 기준 1픽셀 격자에 맞춤). 색은 `src/styles/index.css`의 토큰을 읽는다.
- **브랜드 점 색**: `--color-brand-dot` `#e0603a`(로고·아이콘의 마침표 점 전용 그래픽 색, 글자 색으로 쓰지 않음 — 흰 배경 3.56:1, ink 4.85:1). 새 `BrandWordmark`로 헤더 워드마크와 앱 오류 화면(`AppErrorBoundary`)의 "HANPAN." 마침표만 이 색으로 칠한다(보이는 글자·헤더 링크 이름 "HANPAN 홈"은 그대로). 오프라인 화면(`offline.html`·`offline.css`)의 워드마크도 같은 색. 푸터 "HANPAN. — …"은 워드마크가 아닌 문장이라 그대로. `contrast.test.ts`에 그래픽 3:1 확인 2쌍(흰 배경·ink).
- **아이콘 갱신이 기기에 반영되게**: 아이콘 주소에 `?v=2`(매니페스트 icons·`index.html` apple-touch-icon·`sw.js` PRECACHE_URLS) — 파일 이름은 그대로라 생성 스크립트·`_headers`의 `/icons/*` 규칙·파일 목록 검사가 바뀌지 않는다. `sw.js` `VERSION` `hanpan-v2`(예전 v1 캐시는 activate 때 삭제). `check:dist` 8번이 세 곳의 아이콘 주소·`?v=N`이 같은지 확인(어긋나게 만든 복사본으로 실패하는 것 확인).
- **테스트**: 단위 +3(새 `BrandWordmark.test.tsx` 1, contrast +2), `security-headers.test.ts`에 매니페스트 아이콘 주소의 `?v=N`과 7일 캐시 확인. `e2e/pwa.spec.ts`: 버전이 붙은 아이콘 주소·`Cache-Control`, 미리 받은 아이콘 주소, 예전 v1 캐시를 만들어 둔 뒤 새 워커가 지우는지(삭제를 막으면 실패하는 것 확인).
- **검증(실제 실행)**: `npm run verify` 통과(단위 68개 파일 572 — +3, DB 17개 파일 292, build, check:seed, check:dist — PWA 아이콘 주소 4개 `?v=2`), `npm run test:pwa` 2개 통과, `npx playwright test e2e/a11y.spec.ts --project=chromium` 17개 통과(헤더 포함 axe). 아이콘 4종·파비콘을 원래 크기와 16·32px 축소본으로, 헤더(390·1280px)·오프라인 화면을 임시 스크린샷으로 확인(저장소에 넣지 않음). 전체 `test:e2e`·`test:csp`·`check:builds`·`screenshots`는 돌리지 않았다(CI).
- **확인 안 됨**: 실제 안드로이드·아이폰 홈 화면에서 아이콘이 새것으로 바뀌는지(설치된 앱의 아이콘 갱신 시점은 OS가 정한다).

### 추가 — 홈 화면 앱(PWA) (2026-12-04)

- **매니페스트·아이콘**: `public/manifest.webmanifest`(id·start_url·scope `/`, `standalone`, `lang ko`, 이름 "HANPAN. — 대전 보드게임 모임"·짧은 이름 "HANPAN", 설명·색은 `index.html`과 같게, 방향 고정 없음). 아이콘 4개(`public/icons/` — 192·512 any, maskable 512, apple-touch-icon 180)는 새 스크립트 `scripts/make-app-icons.mjs`(Playwright Chromium 캔버스, 의존성 없음)로 그렸다 — 파비콘처럼 잉크 바탕에 흰 "H."(Arial 900), any는 둥근 정사각형, maskable·apple은 바탕을 끝까지 채우고 maskable은 80% 안전 영역 안. `index.html`에 매니페스트·apple-touch-icon 링크와 `mobile-web-app-capable`·`apple-mobile-web-app-*`(상태 표시줄 `default`) 메타.
- **서비스 워커**(`public/sw.js`, 직접 작성): 캐시 `hanpan-v1-offline`(설치 때 오프라인 화면·CSS·아이콘·매니페스트·파비콘)·`hanpan-v1-static`(`/assets/*`, 80개 상한). 같은 출처 GET만 다루고 다른 출처·GET이 아닌 요청은 통과. 페이지 이동은 항상 네트워크·HTML 캐시 안 함, 실패할 때만 `public/offline.html`(인라인 없이 `offline.css`). `/assets/*`는 캐시 우선(200·basic이고 HTML이 아닌 응답만 저장 — Cloudflare Pages SPA 폴백이 배포 뒤 없어진 예전 해시 파일에 돌려주는 index.html(200)을 `/assets/` 키로 담지 않는다. 아직 배포 전이라 캐시 이름 `hanpan-v1`은 그대로), 그 밖은 네트워크 우선 + 미리 받은 사본. activate 때 다른 이름의 캐시 삭제, `skipWaiting`·`clients.claim`.
- **등록·설치 안내**: `src/lib/pwa.ts` — 운영 빌드에서만 로드 뒤 `/sw.js` 등록(실패해도 조용히), 앱 시작 때 `beforeinstallprompt` 보관·`appinstalled` 처리(`main.tsx`). 마이 화면에 "홈 화면에 앱 추가"(`InstallAppSection` — 설치 창을 띄울 수 있으면 보조 버튼 "앱 설치", iOS 사파리는 공유 메뉴 안내, 이미 앱이거나 둘 다 아니면 숨김).
- **헤더·CSP**: CSP에 `manifest-src 'self'`·`worker-src 'self'`. `/sw.js` `no-cache`, `/manifest.webmanifest` `application/manifest+json`·1시간, `/icons/*` 7일. `check:dist` 8번(PWA 파일·매니페스트 값·index.html 링크·헤더), 4번에 `offline.html` 인라인 코드 검사. SECURITY §7·README "PWA(홈 화면 설치)".
- **테스트**: Playwright 기본 `serviceWorkers: 'block'`(E2E·CSP 설정 모두). 새 `e2e/pwa.spec.ts`(mock 빌드 미리보기, `serviceWorkers: 'allow'` — `npm run test:pwa`, test:csp에도 포함): 매니페스트 링크·필수 값, 아이콘 4개 200·실제 픽셀 크기, 서비스 워커 activated·제어, 캐시에 HTML·다른 출처 없음, 없는 `/assets/` 파일에 온 HTML(200)은 응답만 돌려주고 저장 안 함(HTML 제외 조건을 빼면 실패하는 것 확인), 오프라인 새로고침 → 오프라인 화면(CSS 적용) → 온라인으로 다시 시도. 단위 +10(새 파일 `pwa.test.ts` 4 — 등록 조건·iOS 사파리 판별, `InstallAppSection.test.tsx` 5 — 설치 창·appinstalled·iOS·숨김·standalone, `security-headers.test.ts` +1).
- **검증(실제 실행)**: `npm run verify` 통과(단위 67개 파일 569 — +10, DB 17개 파일 292, build, check:seed, check:dist — PWA 파일 8/8), `npm run test:csp` 7개 통과(CSP 5 + PWA 2 — HTML 제외 수정 뒤 `npm run test:pwa` 2개 다시 통과), `npx playwright test e2e/a11y.spec.ts` 17개 통과. 전체 `test:e2e`·`check:builds`·`screenshots`는 돌리지 않았다(CI).
- **확인 안 됨**: 아이폰 홈 화면 앱에서 구글·카카오 로그인(실제 기기 확인 필요), 실제 안드로이드·아이폰 설치와 설치 창, Cloudflare Pages에서의 `/offline.html`·매니페스트 Content-Type 처리. 마이 화면 설치 안내는 데스크톱 Chromium E2E에서 나타나지 않아(설치 이벤트 없음) 단위 테스트로만 확인했다.

### 변경 — 날짜 선택 칸 크기 축소 (2026-12-04)

- **크기**(`src/components/meeting/DateStrip.tsx`): 모바일 칸 59×72px → **52×56px**(터치 영역 44px 이상), 요일·날짜 사이 6 → 4px, 위아래 여백 8 → 6px. 데스크톱 칸 최소 높이 90 → **68px**, 줄 최소 높이 100 → **76px**(칸은 줄 높이에 맞춰 늘어나 실제 약 75px). 글자 크기·색·선택 상태(ink 배경)·8칸 구성은 그대로. UI_SPEC §3.2 날짜 스트립 줄만 고쳤다.
- **검증(실제 실행)**: `npm run verify` 통과(단위 67개 파일 569, DB 17개 파일 292, build, check:seed, check:dist), `npm run test:pwa` 2개 통과, `npx playwright test e2e/explore.spec.ts e2e/timezone.spec.ts --project=chromium` 21개 통과(날짜 필터·6개 화면 폭 가로 넘침·320px 포함). 임시 측정(저장소에 넣지 않음): 320·390px에서 칸 52×56px·8칸 가로 스크롤·문서 가로 넘침 0px, 1280px에서 줄 76px·넘침 0px. 전체 `test:e2e`·`test:csp`·`check:builds`·`screenshots`는 돌리지 않았다(CI).

### 변경 — UI 다듬기: 글자 크기·보조 글자 색·포인트 색 (2026-12-04)

- **색 토큰**(`src/styles/index.css`): `--color-muted`를 `#707781` → `#5f6670`으로 어둡게(흰 배경 4.52 → **5.80:1**, soft 4.22 → **5.41:1**, hover 4.33 → **5.56:1** — 예전 미달 예외 2개가 없어짐). 포인트(테라코타) `--color-point` `#b4441f`(흰 배경 **5.55:1**, hover 5.32:1)·`--color-point-soft` `#fdf1ec`(point 글자 **5.01:1**)를 더했다 — "사람이 더 필요해요 / 곧 마감" 신호 전용, 장식에 쓰지 않고 항상 문구와 함께. 글자 크기 토큰 `--text-base-plus`(16px, 모바일 목록 제목)를 더했다.
- **포인트 색 쓰는 곳**(모집 중인 모임만): `Badge`에 `tone="point"`(`bg-point-soft text-point`)를 더하고, 목록 행 `AvailabilityLabel`의 '최소 인원 모집 중' 배지를 point로, 남은 자리가 2 이하(`domain/meetingPhase.ts`의 `FEW_SEATS_LEFT = 2`·`isFewSeatsLeft`)면 'N자리 남음'을 `text-point font-semibold`로. 상세 `PeopleSummary`(모바일 줄·데스크톱 패널)도 같은 규칙으로 'N자리 남음'·'최소 N명 · M명 더 모여야 해요'를 강조한다(`peopleDetailItems` — `peopleDetails`는 글자만 돌려주는 그대로). 장르 배지·칩·CTA·히어로, 정원 마감·모집 마감·진행 중·종료·취소됨 배지는 무채색 그대로.
- **글자 크기**: 목록 행 제목 모바일 15 → 16px(데스크톱 20 그대로), 일정·장소 모바일 12 → 13px·데스크톱 13 → 14px, 첫 줄 참여 조건 12 → 13px(배지는 12px 그대로), 인원 '1/8명' 모바일 13 → 15px(데스크톱 21 그대로), 'N자리 남음' 12 → 13px. 상세: 제목 위 줄(진행 수준·참가 조건) 12 → 13px, 공간 정보 상자의 '유형 · 권역' 12 → 13px. 레이아웃·구조는 그대로다.
- **테스트**: 단위 +8 — 새 파일 `Badge.test.tsx`(point tone)·`PeopleSummary.test.tsx`(강조 규칙 2), `meetingPhase` `isFewSeatsLeft` 경계 2·3과 모집 중이 아닐 때, `MeetingRow` 포인트 색 조건 7가지, `contrast.test.ts`(muted/soft·muted/hover를 알려진 예외에서 통과 쌍으로 옮기고 point/흰·point/hover·point/point-soft 추가).
- **검증(실제 실행)**: `npm run verify` 통과(단위 65개 파일 559 — +8, DB 17개 파일 292, build, check:seed, check:dist), `npx playwright test e2e/a11y.spec.ts e2e/meetings.spec.ts` 30개 통과(axe `color-contrast` 포함), `e2e/explore.spec.ts`의 320px 행·모바일 하단 내비 테스트 3개 통과. 임시 스크린샷(저장소에 넣지 않음)으로 320·375·1280px 목록에서 가로 넘침 0px 확인. 전체 `test:e2e`·`test:csp`·`check:builds`·`screenshots`는 돌리지 않았다(CI). UI_SPEC §2.3 타이포 표·NEXT_STEPS 결정 #6(muted hover 대비)·TEST_PLAN의 대비 기록은 고치지 않았다(이번 범위 밖).

### 변경 — 홈 히어로 사진(AI 예시 사진) (2026-12-03)

- **화면**: 홈 상단 히어로 오른쪽 그림을 회색조 SVG에서 운영자가 만든 AI 예시 사진으로 바꿨다(`HeroArt`). `<img alt="" srcset="…640w, …1280w" sizes="(min-width: 761px) 540px, 1px" width="1280" height="853" loading="lazy" decoding="async">`, object-cover, 저채도 `saturate-62 contrast-96`(시안에서 실제로 적용되는 `.hero-picture img { filter: saturate(.62) contrast(.96) }` — 기본 규칙 `saturate(.86)`을 뒤 규칙이 덮어씀, 이전 코드와 같은 값). 크기·레이아웃·사선 마스크·색 토큰은 그대로다. 불러오지 못하면(onError) 기존 회색조 SVG로 바꾼다(SVG 코드 유지). 그림 영역은 md 미만에서 숨겨져(`hidden md:block`) lazy 이미지를 내려받지 않는다.
- **이미지**: 2026-12-03 운영자가 OpenAI 이미지 생성으로 만든 보드게임 테이블 사진 1장(격자 원목 보드·나무 말·큐브, 주사위 3개, 간식 그릇·물잔, 엎은 카드, 잎·흰 꽃 — 글자·사람·손·현금 없음, 장르 썸네일과 같은 날 같은 방식). 원본(1536×1024)은 저장소 밖에 두고 축소본만 넣었다: `src/assets/hero/hero-640.webp` 640×427 39,460B, `hero-1280.webp` 1280×853 130,182B(둘 다 품질 0.80). Vite가 해시 파일명으로 `/assets/`에 내보낸다(CSP img-src `'self'`).
- **스크립트**: `scripts/make-category-thumbs.mjs`에 `--hero`를 더했다(같은 Playwright Chromium canvas 방식, 새 의존성 없음 — 원본 폴더의 `hero` 파일 하나에서 1x 640w ≤ 60KB·2x 1280w ≤ 150KB). 바꾼 스크립트로 장르 썸네일을 다시 만들어 기존 6장과 해시가 같은 것을, 히어로는 두 번 실행해 같은 파일이 나오는 것을 확인했다.
- **정리**: `vite.config.ts`의 `public/images/hero.jpg` 감지·`__HERO_IMAGE_URL__` define과 `src/vite-env.d.ts`의 타입 선언을 지웠다(코드 정리 — `public/images/.gitkeep`은 그대로). `check:dist` 7번에 히어로 사진(`src/assets/hero/*.webp`)이 `dist/assets/`에 해시 파일로 있는지 확인을 더했다(JS·CSS의 `data:image/webp` 검사는 그대로). CSP `img-src` 이유 문구에서 `public/images`를 뺐다.
- **정책·문서**: 운영정책 §9 "예시 이미지" — 홈 상단 사진과 사진이 없는 모임의 장르별 기본 이미지가 AI 예시 이미지라고 알린다. README "히어로 이미지 교체"(출처·축소본·다시 만들기)·디자인 메모·폴더 구조.
- **테스트**: 단위 +2(새 파일 `HeroArt.test.tsx` — 사진 렌더(srcset·sizes·lazy·object-cover·채도·대비), 실패하면 SVG).
- **검증(실제 실행)**: `npm run verify` 통과(단위 63개 파일 551 — +2, DB 17개 파일 292, build, check:seed, check:dist — 장르 썸네일 6개·히어로 사진 2개), `npx playwright test e2e/explore.spec.ts e2e/a11y.spec.ts` 32개 통과(홈 axe·키보드·글자 200%·넘침 포함). 임시 Playwright 스크립트(저장소에 넣지 않음)로 확인: 그림 영역 폭 761px 336·1024px 460·1280px 이상 539(높이 275), 1280px에서 사진 로드(1x 화면은 640w, 2x 화면은 1280w — 이 확인은 채도 86%였을 때 했고, 뒤에 시안 실제 값 62%·대비 96%로 바꿔 `npx vitest run src/components/explore`·`npm run build`만 다시 돌림), 390px에서는 사진 파일 요청 없음(같은 페이지를 1280px로 넓히면 그때 받음). 이번에는 범위를 줄여 `npm run test:tz`·`npm run test:e2e` 전체·`npm run test:csp`·`npm run check:builds`·`npm run screenshots`는 돌리지 않았다(푸시 뒤 CI). UI_SPEC §3.3-5·NEXT_STEPS 결정 #4·TEST_PLAN·ARCHITECTURE의 히어로 관련 문구는 아직 옛 내용이다(이번 범위 밖).

### 수정 — E2E 헤더 Tab 순서 테스트의 간헐 실패 (2026-12-03)

- **증상**: CI(GitHub Actions, ubuntu)에서 커밋 `57e3568`·`f308587`·`7031f4f`의 E2E(mock)가 1건 실패했다(재시도 포함, 1 failed / 77 passed). 실패한 테스트는 `e2e/a11y.spec.ts`의 "1280px 헤더 Tab 순서와 포커스 링"이고 오류는 `로그인: 포커스` toBeFocused, Received: inactive. 로컬에서는 통과했다.
- **원인**: 헤더의 로그인 링크는 세션 확인이 끝난 뒤(`authStatus === 'ready'`)에만 그려진다. 테스트는 페이지 이동 직후(제목만 보이면) 바로 Tab을 연달아 눌렀다. 느린 환경에서는 로그인 링크가 그려지기 전에 Tab이 지역 선택을 지나 본문으로 넘어가 로그인 링크를 건너뛰었다(로그인 링크 미렌더와 Tab 입력의 경쟁).
- **수정**: 테스트가 Tab을 누르기 전에 헤더 로그인 링크가 보일 때까지 기다린다. 테스트만 고쳤고 제품 코드는 그대로다. 같은 경쟁이 생길 수 있는 다른 E2E도 찾아봤다. 다른 곳은 Tab을 연달아 누르지 않거나, 요소에 직접 `focus()`를 주거나, 자동으로 기다리는 `click`·`toBeVisible`을 쓴다. 390px 헤더 테스트는 로그인 링크가 md 미만에서 숨겨져 있어 해당 없다.
- **재현과 확인(실제 실행)**: CPU 4배 감속과 mock 어댑터 모듈 지연으로는 재현되지 않았다(제목 표시도 함께 늦어진다). 임시 코드로 mock 세션 확인 지연을 300ms → 3000ms로 늘리자 수정 전 4/4 실패(CI와 같은 오류), 수정 후 4/4 통과. 임시 코드는 지웠다. 수정 후 헤더 Tab 테스트 2개를 `--repeat-each 5`로 돌려 10개 통과, `npm run test:e2e` 78개 통과.

### 수정 — E2E 320px 하단 CTA 바 테스트의 간헐 실패 (2026-12-03)

- **증상**: 상세 썸네일 `eager` 보완 뒤 로컬 `npm run test:e2e`에서 1건 실패(1 failed / 77 passed). 실패한 테스트는 `e2e/meetings.spec.ts`의 "320px: 제목·인원·하단 CTA 바가 겹치지 않고, CTA 바가 본문을 가리지 않는다"이고, 인원 블록과 CTA 바가 겹친다는 단언(`overlaps(peopleBox, bar)` Received: true)에서 멈췄다. 그 테스트만 `--repeat-each 10`으로 돌리면 10/10 통과했다. 썸네일·`eager`와는 관계없다.
- **원인**: `html`에 `scroll-behavior: smooth`(움직임 줄이기 설정이 없을 때)가 있어 테스트의 `scrollIntoView({ block: 'start' })`가 부드럽게 움직인다. 테스트는 스크롤 직후 바로 위치를 쟀다. 측정이 스크롤 도중에 잡히면 인원 블록이 바를 지나가는 순간이라 겹친다고 판정했다(측정과 부드러운 스크롤의 경쟁). 임시 진단(320×640, 저장소에 넣지 않음): 인원 블록 top/bottom이 스크롤 직후 825/910, 1초 뒤 0/85, CTA 바 563/640. 같은 테스트의 `window.scrollTo`는 바로 끝났다(직후와 1초 뒤 `scrollY`가 같음).
- **수정**: 그 줄만 `scrollIntoView({ block: 'start', behavior: 'instant' })`로 바꿨다. 테스트만 고쳤고 제품 코드·CSS는 그대로다. 다른 E2E의 스크롤도 찾아봤다. `explore.spec.ts`의 `window.scrollTo`는 위 진단에서 바로 끝난 것과 같은 호출(맨 아래로 이동)이고, `a11y.spec.ts`의 `scrollIntoViewIfNeeded` 뒤에는 가로 위치만 잰다(세로 스크롤 영향 없음).
- **재현과 확인(실제 실행)**: 임시 코드로 스크롤과 측정 사이에 90ms를 기다리게 하자 수정 전 4/4 실패(같은 오류), 같은 대기에서 수정 후 4/4 통과. 20ms·50ms·150ms 대기에서는 수정 전에도 통과했다. 측정이 스크롤 도중의 짧은 구간에 걸릴 때만 실패한다. 임시 코드는 지웠다. 수정 후 그 테스트를 `--repeat-each 10 --workers 4`로 돌려 10개 통과, `npm run test:e2e` 78개 통과.

### 추가 — 장르 예시 사진 썸네일 (2026-12-03)

사진이 없는 모임의 회색 장르 플레이스홀더가 메신저 기본 아이콘처럼 보인다는 운영자 의견에 따라, 운영자가 OpenAI 이미지 생성으로 만든 장르별 사진 6장을 목록·상세 썸네일로 쓴다. v3 시안의 목록 썸네일(사진, `.thumb {border-radius:7px; filter:saturate(.70)}`)에 더 가까워졌다. 썸네일 크기·비율·레이아웃·색 토큰은 그대로다.

- **이미지**: `src/assets/categories/{party,deduction,strategy,murder_mystery,mahjong_etc,holdem_social}.webp` — 원본 1536×1024를 480×320(3:2) WebP 품질 0.80으로 줄였다. 장당 19.6~25.5KB(합계 135,786바이트). 원본은 저장소 밖에 두고, 재인코딩이라 원본 메타데이터는 남지 않는다. 출처 기록은 README "장르 썸네일 이미지"(2026-12-03 운영자 제작, 글자·로고·특정 게임 구성물·사람·현금을 넣지 않도록 지시).
- **변환 스크립트**: `scripts/make-category-thumbs.mjs <원본 폴더>` — 새 의존성 없이 이미 있는 Playwright Chromium의 canvas로 가운데 3:2 자르기 → 절반씩 단계 축소 → WebP(장당 40KB를 넘으면 품질을 0.75까지 낮춤). 장르 id 이름의 파일 6개만 읽고 시그니처(WebP·PNG·JPEG)·크기를 확인한다. 같은 원본이면 같은 결과(두 번 실행해 해시 동일).
- **화면**: 새 `CategoryThumbnail` — `<img alt="" width="480" height="320" loading="lazy|eager" decoding="async">`(`loading` prop 기본 `lazy` — 목록 행은 lazy, 첫 화면에 바로 보이는 상세 썸네일만 `eager`), 컨테이너를 꽉 채우는 `object-cover`, 모임 사진과 같은 `saturate-70`, 장식(장르는 글로 함께 보임). 목록 행(`MeetingRow`)과 상세 썸네일(`detail-thumbnail` 유지)의 `CategoryPlaceholder`를 바꿨다. 불러오기에 실패하면(onError) `CategoryPlaceholder`(장식)로 대체한다 — 플레이스홀더는 대체용으로 남겼다. Vite가 해시 파일명으로 `/assets/`에 내보내 1년 immutable 캐시를 탄다(CSP img-src `'self'`).
- **점검**: `check:dist`에 7번 — 장르 썸네일이 `dist/assets/`에 파일로 있고 JS·CSS에 `data:image/webp`가 없는지(data: 인라인이면 CSP img-src에 막힌다). `security-headers.mjs`의 img-src 설명 문구.
- **표시·출처**: 운영정책 §9에 "모임 기본 이미지"(AI로 만든 장르별 예시 이미지이며 실제 모임·장소 사진이 아님), README의 "외부·AI 생성 이미지는 쓰지 않습니다"와 `CategoryPlaceholder` 상단 주석을 실제에 맞게 고쳤다.
- **테스트**: 단위 +7(새 파일 `CategoryThumbnail.test.tsx` 6 — 장르별 사진·`alt=""`·width/height·lazy·object-cover·채도, `loading` 기본 lazy·eager 전달, 6개 장르가 서로 다른 사진, 저장소 파일이 480×320 WebP·48KB 이하, 실패하면 플레이스홀더, 실패 뒤 장르가 바뀌면 다시 시도 / `MeetingRow` +1 — 실패하면 플레이스홀더). 기존 목록·상세 썸네일 테스트를 사진 기준으로 바꿨다(목록은 lazy, 상세는 eager와 실패 대체까지).
- **검증(실제 실행)**: `npm run verify` 통과(단위 62개 파일 548 — +6, DB 17개 파일 292, build, check:seed, check:dist — 장르 썸네일 6개), `npm run test:tz` 548, `npm run test:e2e` 78, `npm run test:csp` 5개·위반 0건, `npm run check:builds` 24/24. 상세 썸네일 `eager` 보완 뒤 `npm run verify`(단위 **549** — +1)를 다시 돌려 통과했다. 같은 때 `npm run test:e2e`는 처음에 1건 실패했다(썸네일과 무관한 320px 하단 CTA 바 테스트 — 위 "수정 — E2E 320px 하단 CTA 바"). 그 테스트를 고친 뒤 78개 통과했다. 임시 Playwright 스크린샷(저장소에 넣지 않음)으로 1280·390px 목록과 상세에서 표시 크기(183×105·80×92·86×96)·radius 7px·`saturate(0.7)`·자연 크기 480×320을 확인했다. `npm run screenshots`는 다시 돌리지 않았다(목록·상세 썸네일이 든 기존 스크린샷은 다음 촬영 때 회색 플레이스홀더 → 사진으로 바뀐다).
- **문서**: README(디자인 구현 메모·"장르 썸네일 이미지"·폴더 구조·테스트 범위), UI_SPEC(§1·§3.2 목록 행·§4.2·§5 이미지 없음), PRD FR-03, SECURITY §7 img-src, TEST_PLAN(§1 산출물·§3 이미지 대체 텍스트·§15), 운영정책 §9.

### 검증 — 개발 프로젝트 마이그레이션 11·12 적용, 카카오맵, 공간 입력 (2026-12-02~03, 사람이 실제로 확인)

운영자가 개발 프로젝트와 공유용 사이트(Cloudflare Pages)에서 직접 하고 확인한 결과다(운영자 전달). **운영 출시가 아니다.** 이 기록에서 앱 코드·테스트는 고치지 않았다(문서만). 자세한 결과는 DEPLOYMENT §3.2.2·§3.2.3·§5.1·§8.1, TEST_PLAN §4.2.

- **마이그레이션 11**(2026-12-02): 개발 프로젝트 SQL Editor에서 적용한 뒤 코드(`f308587`)를 main push → 공유 사이트 배포. 확인 SQL의 개별 결과값은 기록 없음.
- **카카오맵**: Kakao Developers 앱을 만들고(앱 이름 = 서비스 이름, 개발용 표시 없음) JavaScript 키를 Pages 환경 변수 `VITE_KAKAO_MAP_JS_KEY`에 넣었다(값은 문서에 적지 않음). 첫 배포는 CSP 호스트가 틀려 주소 검색이 막혔고(아래 "수정 — 카카오맵 CSP 호스트"), 고친 빌드 `7031f4f`를 배포한 뒤: 공간 상세에 지도·마커 표시, 지도 SDK·타일 요청 모두 200, CSP 위반·콘솔 오류 없음, 관리자 "주소로 좌표 찾기"가 실제 카카오 주소 검색으로 좌표를 채움. SECURITY §7.1이 예상한 `eval` 위반 보고는 보이지 않았다(이유 미확인).
- **마이그레이션 12**(2026-12-03): `npm run db:bundle -- --after 20261202000100` 묶음(`20261203000100_regions_v2.sql` 한 파일, begin/commit)을 SQL Editor에서 실행. 확인 SQL: regions 10행, 정렬 순서 = 프론트 `REGIONS`, 모두 `is_active = true`. 새 프론트(권역 10개)는 이 기록과 함께 push한다.
- **운영 데이터**(2026-12-02~03): 공유 사이트 관리자 화면으로 보드게임 카페 12곳을 등록·정리 — 관리자 공간 등록·수정(새 컬럼 포함)이 실서버에서 저장됨. 사실 정보만 넣었다(대표 전화·주소: 프랜차이즈 공식 매장 목록 또는 지도 서비스 장소 정보, 좌표: 카카오 장소·주소 검색 결과, 네이버 지도·카카오맵 장소 링크, 정보 확인일). 지도 서비스의 사진·리뷰·영업시간 문구는 넣지 않았다. 월평동 공간 1곳이 둔산·탄방에 있어 새 프론트 배포 직후 관리자 화면에서 '월평·갈마'로 옮긴다.
- **미확인**: DEPLOYMENT §5.1 체크리스트의 나머지(로컬 개발 서버 지도, SDK 로더 1번·다른 화면 카카오 요청 0건, 마커 클릭 시 위반, 좌표 찾기 결과 여럿/없음 문구, 미등록 도메인, 화면 높이, 스크린리더, 쿼터, 지도 스크린샷), 관리자 공간 저장의 제약 위반 오류 메시지 형식, 공개 RPC 새 키·비공개 공간 `null` 직접 호출, Pages 미리 보기의 키 적용 범위.
- **문서**: README, DB_SCHEMA(검증 줄), DEPLOYMENT(상태·§0·§1·§3.2.2·§3.2.3 결과·§5.1 설정 상태와 체크리스트·§6.1·§7·§8.1 운영 데이터), NEXT_STEPS(다음 순서 0을 완료/남은 일로, §5), TEST_PLAN(§4·§4.2·§13·§14), ROADMAP, SECURITY(§7.1·§13), 이 파일의 마이그레이션 10·11·12 항목의 "아직 적용하지 않았다" 문장.
- **검증(실제 실행)**: 문서만 바꿔 `npm run lint` 통과, `git diff --check` 통과, 바꾼 문서의 줄바꿈 LF·상대 링크 앵커 확인. 앱 코드·테스트는 그대로라 다른 테스트는 다시 돌리지 않았다(대전 권역 항목의 검증 결과 그대로).

### 추가 — 대전 권역 4개 (2026-12-03)

월평동 공간을 넣을 권역이 없어 둔산·탄방에 잘못 들어간 일이 있어 권역을 6개 → 10개로 늘렸다. 기존 6개 권역의 코드·이름·정렬값은 그대로다(모임·프로필·공간이 FK로 참조). 개발 프로젝트에는 2026-12-03 적용했다(`--after 20261202000100` 묶음 1개 파일, 확인 SQL: regions 10행·정렬 = `REGIONS`·모두 활성 — 위 "검증", DEPLOYMENT §3.2.3). 새 프론트는 적용 뒤 이 변경과 함께 push한다.

- **DB — 마이그레이션 12** `20261203000100_regions_v2.sql`(기존 1~11 미수정): regions에 `wolpyeong_galma` 월평·갈마 15, `doan` 도안 60, `yongjeon_gayang` 용전·가양 70, `songchon_jungni` 송촌·중리 80. `insert … on conflict (code) do nothing` 한 문장뿐 — 다시 실행해도 10행, 운영자가 바꾼 이름·정렬값·활성 여부를 덮어쓰지 않는다. 1~11 뒤에 파일 그대로·한 트랜잭션 모두 성공.
- **프론트 상수**: `RegionCode`에 4개, `REGIONS` 10개(정렬값 순 배열), 권역별 포함 동네 `REGION_AREAS`·`getRegionAreas()`(`src/domain/regions.ts`). mock 공간 정렬은 하드코딩한 6개 목록 대신 `REGIONS`의 정렬값을 쓴다(DB `regions.sort_order`와 같은 순서).
- **화면**: 관리자 공간 폼의 권역 칸 아래 도움말 "포함 동네: 월평동·갈마동·만년동"(고르기 전에는 "권역을 고르면 포함 동네를 보여 드려요.") — 대표 전화 등 다른 칸과 같은 `hint`(같은 `<p>` 클래스, `aria-describedby`로 연결). 헤더 지역 선택·공간 찾기 권역 칩·모임/프로필 권역 선택은 상수에서 그리므로 자동으로 10개. 새 색·토큰·레이아웃·의존성 없음.
- **배포 순서 정리**: 새 권역 행만 추가하는 마이그레이션은 프론트보다 먼저 적용해도 된다(구 프론트는 목록에서 모르는 코드를 빼고 경고만). 새 코드를 쓰는 모임·프로필·공간 행이 생기기 전에 프론트가 배포돼 있어야 한다(구 프론트는 응답의 모르는 코드를 계약 위반으로 처리). DB_SCHEMA §3의 "프론트 상수를 먼저 배포한다"를 이 순서로 고쳤다.
- **운영**: OPERATIONS §4.1 "권역 고르는 기준"(동네 표, 애매하면 도로명 주소의 법정동, 표에 없으면 그 외 대전, 잘못 넣은 공간은 관리자 화면에서 고침), 운영정책 §9에 같은 표(이용자용 요약).
- **테스트**: DB 새 파일 `regions-v2.test.ts` 9개(적용 후 10행·정렬 = `REGIONS`, 재실행 멱등·운영자 변경 유지, 파일이 insert 한 문장뿐, 1~11 상태의 기존 모임·프로필·공간·권역 6행 그대로, 운영자가 먼저 넣은 같은 코드 유지, 트랜잭션 유무, 새 권역 공간·모임·선호 권역·필터·권역명 검색, 공개·관리자 공간 목록 정렬), `bundle.test.ts` +1(`--after 20261202000100` = 12 한 파일, 운영자가 바꾼 이름 유지, 두 번 실행 10행)·기존 기대값 갱신, 계약 테스트 +1(새 권역 공간 정렬이 mock과 같음·새 코드 응답 검증·권역 불일치 거부), `schema.test.ts`(마이그레이션 12개·권역 10개·4·12 재실행 멱등). 단위 +5(새 파일 `regions.test.ts` 3 — 상수·포함 동네·동네 중복 없음, `AdminPage` +1 — 도움말 문구 변경·`aria-describedby`·대표 전화 도움말과 같은 요소/클래스·오류와 함께 연결, mock `phase4` +1 — 새 권역 정렬·모임 생성·필터·검색), mock·Supabase 어댑터·매핑 테스트 기대값을 10개 기준으로. E2E: 지역 선택 대화상자·공간 찾기 권역 칩 10개 순서, 관리자 공간 폼 도움말을 6개 뷰포트 넘침 검사에 포함(테스트 개수는 그대로).
- **검증(실제 실행)**: `npm run verify` 통과(단위 61개 파일 542 — +5, DB 17개 파일 292 — +11, build, check:seed, check:dist), `npm run test:tz` 542, `npm run test:e2e` 78, `npm run db:bundle -- --after 20261202000100`(새 파일 1개만, begin … commit). CSP 스모크·빌드 변형·스크린샷은 다시 돌리지 않았다(지역 선택 대화상자·공간 찾기 칩·관리자 폼·운영정책 화면의 기존 스크린샷은 칩·도움말·표가 늘어 다음 촬영 때 바뀐다).
- **문서**: DB_SCHEMA(§0 마이그레이션 표·§3 권역/카테고리 표 분리·포함 동네·배포 순서), DEPLOYMENT(§3.2 묶음 개수·확인 SQL 10행, §3.2.2의 `--after 20261130000100` 결과가 이제 11·12 두 파일, §3.2.3 마이그레이션 12 순서·확인 SQL), OPERATIONS §4.1, 운영정책 §9, UI_SPEC(§4.1·§4.7·§4.8), TEST_PLAN(§5·§6·§7·§14), NEXT_STEPS, README.

### 수정 — 카카오맵 CSP 호스트 (2026-12-02)

- **증상**: 커밋 `f308587` 배포(공유 사이트)에서 관리자 "주소로 좌표 찾기"가 "지도 서비스에 연결하지 못해…"로 실패.
- **원인**: 처음 CSP는 가짜 키로 로더를 받을 수 없어 공개 CDN의 옛 파일(4.4.25, `daumcdn.net`)을 근거로 했다. 등록된 실제 키로 받은 로더(운영자 확인)는 리소스를 `kakaocdn.net`에서 불러온다(`RESOURCE_DOMAIN.STATIC` = `t1.kakaocdn.net`, 본 스크립트 4.5.31) → `script-src`가 본 스크립트를 막았다.
- **수정**(`scripts/lib/security-headers.mjs`, 키가 있는 빌드만): `script-src` `https://dapi.kakao.com https://t1.kakaocdn.net`, `img-src` `https://t1.kakaocdn.net https://mts.kakaocdn.net https://map.kakaocdn.net https://image.kakaocdn.net`, `connect-src` `https://dapi.kakao.com`. `daumcdn.net` 전부 삭제. `ssl.kakaocdn.net`(TUNNELING 옵션 전용)·`spi.map.kakao.com`(정적 지도 전용)은 쓰지 않는 기능이라 넣지 않았다. 와일드카드·`unsafe-*` 없음, 키가 없는 빌드의 정책은 그대로.
- **확인**: services.js 1.1.5·kakao.js 4.5.31을 받아 grep(실행하지 않음, 끝나고 삭제) — services는 `dapi.kakao.com`(`/v2/local/geo/`·`/v2/local/search/`)만 XHR로 부른다. 기본 타일 호스트(`mts.kakaocdn.net`) `미확인` 해소.
- **테스트·문서**: `security-headers.test.ts`(기대 호스트 갱신 + 옛 호스트·미사용 호스트 없음 +1), `check-builds.mjs`(`fake-kakao-map` CSP 기대값), CSP 스모크의 카카오 요청 감지에 `kakaocdn.net` 추가. SECURITY §7.1 근거 표, DEPLOYMENT §5.1(헤더 확인값, 체크리스트, 호스트 변경 운영 주의), ARCHITECTURE §1, NEXT_STEPS, TEST_PLAN.
- **검증(실제 실행)**: `npm run verify` 통과(단위 537 — +1, DB 281, build, check:seed, check:dist), `npm run check:builds` 24/24, `npm run test:csp` 5개·위반 0건. 스크린샷은 바뀌지 않아 다시 찍지 않았다(키 없는 화면 그대로).
- **배포 결과(2026-12-02, 공유 사이트, 운영자 확인)**: 이 빌드(`7031f4f`)를 배포한 뒤 공간 상세에 지도·마커가 보였고, 지도 SDK·타일 요청이 모두 200, CSP 위반·콘솔 오류 없음. 관리자 "주소로 좌표 찾기"가 실제 카카오 주소 검색으로 동작했다. 남은 확인은 DEPLOYMENT §5.1 체크리스트의 `[ ]` 항목(위 "검증").

### 추가 — 공간 연락처·지도 (2026-12-02)

공간(보드게임 카페)에 운영자가 직접 확인한 **사실 정보**(대표 전화·좌표)와 네이버 지도·카카오맵 **장소 링크**를 넣고, 공간 상세에 카카오맵 지도를 붙였다(키가 있을 때만). 지도 서비스의 사진·리뷰·별점·메뉴·영업시간 원문, 지도 캡처, 대량 자동 수집은 넣지 않는다. 개발 프로젝트에는 2026-12-02 적용하고 공유 사이트에 배포했다. 카카오맵 JavaScript 키도 같은 날 Pages 환경 변수에 넣었고, CSP 호스트를 고친 빌드(위 "수정")를 배포한 뒤 지도·주소 검색을 확인했다(위 "검증", DEPLOYMENT §3.2.2·§5.1).

- **DB — 마이그레이션 11** `20261202000100_venue_contact_map.sql`(기존 1~10 미수정): venues `phone`·`latitude`·`longitude`·`naver_place_url`·`kakao_place_url` + check 제약 6개(전화: 숫자·하이픈, 숫자 9~12자리 / 좌표: 둘 다 또는 둘 다 없음, 위도 33~39·경도 124~132 / 링크: 허용 접두사로 시작하는 https·500자·공백 없음). `_venues_before_write` 교체(새 텍스트 컬럼도 공백 제거·빈 값 null), `venue_to_json` 교체(새 키 5개, 기존 키 유지) — 두 함수 모두 원본 + `-- (마이그레이션 11)` 표시 줄만 다르다(DB 테스트가 비교). 감사 트리거는 그대로(새 컬럼도 이름만 기록 — 테스트로 확인). 1~10 뒤에 한 트랜잭션으로 적용해도 성공.
- **지도 링크 도메인 고정**: 네이버 `map.naver.com`·`m.place.naver.com`·`pcmap.place.naver.com`·`naver.me`, 카카오 `place.map.kakao.com`·`map.kakao.com`·`kko.to`(모두 `https://…/` 접두사). DB check = 프론트 `src/lib/externalUrl.ts` — 같은 입력에 같은 결과인지 DB 테스트가 비교.
- **데이터 계층**: `Venue`·`VenueInput` 새 필드, Supabase 응답 검증(형식이 틀린 값은 그 값만 null, 키가 없는 이전 응답도 null), `toVenueRow`, 제약 이름 → 필드(`venues_coordinates_pair` → `coordinates` 등), mock 규칙(DB와 같은 detail), mock 예시 공간 5곳에 가짜 값(`042-000-0000`·`010-0000-0000`·`0507-0000-0000`, 대전 시내 대략 좌표, `hanpan-example-…` 장소 링크) — 저장 키 `hanpan.mock.v3` → `v4`.
- **카카오맵**: `src/lib/kakaoMapSdk.ts`(npm 의존성 없이 `<script>` 지연 로드 — `autoload=false`·`libraries=services`, 한 번만·Promise 캐시, 실패·15초 시간 초과면 캐시를 지워 다시 시도, 주소 검색), `src/components/venue/VenueMap.tsx`(키와 좌표가 모두 있을 때만, 마커 1개·레벨 3·휠 확대 끔 + `setZoomable(false)`·`role="region"` "{이름} 위치 지도"·높이 220/300px·실패하면 작은 안내), 환경 변수 `VITE_KAKAO_MAP_JS_KEY`(공개 JavaScript 키). 키 가드: 이름에 `KAKAO`와 `REST`·`ADMIN`·`SECRET`이 함께 든 `VITE_` 변수가 있으면 빌드 중단(이름으로만 — 값은 JavaScript 키와 같은 모양).
- **화면**: 공간 상세에 전화(`tel:` 숫자만)·지도·외부 링크 한 줄(공식 홈페이지·예약·"네이버 지도에서 보기(외부)"·"카카오맵 길찾기(외부)" — 좌표가 없으면 "카카오맵에서 보기(외부)", 둘 다 없으면 없음)·안내 둘째 줄 "지도·연락처 정보는 운영자가 확인한 날 기준이에요.". 모임 상세 공간 카드에 지도 링크(전화·지도는 넣지 않음, 링크가 없으면 줄도 없음). 관리자 공간 폼에 대표 전화·위도·경도·네이버/카카오 링크(형식 안내·검증 문구·첫 오류 포커스)와 "주소로 좌표 찾기"(키가 있을 때만 — 첫 결과, 여러 개면 확인 안내, 없으면 오류 / 키가 없으면 직접 입력 안내). 아이콘 `phone` 추가. 새 색·토큰·의존성 없음.
- **보안 헤더**: `VITE_KAKAO_MAP_JS_KEY`가 있는 빌드에서만 CSP에 `script-src` `https://dapi.kakao.com https://t1.daumcdn.net`, `img-src` `https://t1.daumcdn.net https://s1.daumcdn.net https://map0~3.daumcdn.net`, `connect-src` `https://dapi.kakao.com`. 키가 없으면 정책 그대로. 와일드카드·`unsafe-*`·`style-src-attr` 없음. 키 형식이 틀리면 빌드 실패. 근거: SDK 파일(kakao.js 4.4.25·services.js 1.0.2)을 받아 호스트·`eval`·style 속성·`javascript:` 사용처를 확인(로더는 가짜 키로 401 — 받을 수 없어 기본 타일 호스트는 `미확인:`) — SECURITY §7.1.
- **정책·운영**: 운영정책 §9 "공간 정보 기준"(무엇을 어디서 확인하는지·확인일·출처 링크·넣지 않는 것·지도는 카카오맵 제공·업주 수정/삭제 요청 — 운영 이메일 확정 전), OPERATIONS §4(0507 가상번호 주의는 운영 문서에만), 개인정보처리방침 초안 위탁 표에 Kakao(지도 표시), 이용약관 초안 '공간 정보' 정의.
- **테스트**: 단위 +42(SDK 로더·가짜 `window.kakao` 지도 컴포넌트·도메인·URL 접두사·매핑·키 가드·CSP 키 있음/없음·페이지), DB +14(`venue-contact-map.test.ts` 12, `bundle.test.ts` +2) + 계약 테스트 보강, E2E +1(320px 링크 줄바꿈), CSP 스모크 보강(카카오 요청 0건), 빌드 변형 15 → 24, 스크린샷 +3(`docs/screenshots/venues-map/`).
- **검증(실제 실행)**: `npm run verify` 통과(단위 536, DB 281, build, check:seed, check:dist), `npm run test:tz` 536, `npm run test:e2e` 78, `npm run test:csp` 5, `npm run check:builds` 24/24, `npm run screenshots` 38장, `npm run db:bundle -- --after 20261130000100`(새 파일 1개만). 기존 스크린샷 변화는 TEST_PLAN §13.
- **판단**: 네이버 링크의 `lat`·`lng` 쿼리로 좌표를 채우는 보조 기능은 넣지 않았다(요즘 공유 링크·단축 주소에는 거의 없음). 모임 상세 카드에는 지도 링크만(전화·지도는 공간 상세에서).
- **문서**: DB_SCHEMA(§0·§2.3·§9.17·§9.18·§12·§17), SECURITY(§4·§6·§7.1·§13·§14), DEPLOYMENT(§2·§3.2.2·§5.1 카카오 설정 순서·실제 키 체크리스트·§7·§11), ARCHITECTURE(§1·§3·§4.2·§11·§12·D11·D12), UI_SPEC(§4.2·§4.7·§4.8), TEST_PLAN(§1·§5·§6·§7·§13), OPERATIONS §4, NEXT_STEPS, README. README·DB_SCHEMA의 "개발 프로젝트에 마이그레이션 10 미적용" 문구를 운영자 전달(2026-12-02, 10까지 적용)대로 고쳤다.

### 추가 — 모임 후기·평점 (2026-11-30)

끝난 모임의 확정 참가자(모임장 포함)가 14일 안에 후기를 남긴다. 후기 한 건 = 게임·시나리오 평가(공개) + 모임장 칭찬 태그(긍정만, 익명 집계). **사람에게 숫자 평점은 두지 않는다**(보복 평점·명예훼손·신규 모임장 진입 장벽 — SECURITY §3.2). 개발 프로젝트에는 이 기록 시점에 적용하지 않았다(이후 적용 — 운영자 전달, 2026-12-02 기준 마이그레이션 10까지).

- **DB — 마이그레이션 10** `20261130000100_meeting_reviews.sql`(기존 1~9 미수정): `meeting_reviews`(RLS 켬·anon/authenticated 권한 없음 — RPC만, check 제약·unique·인덱스 4개), games `is_story`·`description`(≤300) + before 트리거 `_games_before_write`(공백 제거·id·created_at 유지), 칭찬 태그 허용 목록 `_review_host_tags()`, `reports.target_review_id`, `_meeting_input` 교체(게임 활성 + **게임 카테고리 = 모임 카테고리** → 아니면 `VALIDATION_FAILED`/game_id), `admin_list_report_items` 교체(reviewId·reviewComment). 교체한 두 함수는 원본 본문 + `-- (마이그레이션 10)` 표시 줄만 다르다(DB 테스트가 비교). 새 RPC: `upsert_meeting_review`·`delete_my_meeting_review`·`get_my_meeting_review`·`list_my_review_meeting_ids`·`has_played_game`·`submit_review_report`·`get_game`·`list_public_games`·`list_game_reviews`·`get_host_praise`·`admin_list_reviews`·`admin_set_review_hidden`·`admin_list_games`. 새 오류 코드 `REVIEW_NOT_ELIGIBLE`(detail `not_participant|not_ended|window_closed|cancelled|absent|hidden`). 감사 `review.create|update|delete`, `admin.review_hidden`. enum은 추가하지 않았다 — 마이그레이션 1~9 뒤에 한 트랜잭션으로 적용해도 성공.
- **후기 작성자 신고**: 공개 출력에 작성자 id를 넣지 않고(닉네임만) 후기 id를 받는 `submit_review_report`로 접수(내부에서 기존 `submit_report('user', 작성자)`를 호출 — 같은 규칙, 어떤 후기인지는 `target_review_id`).
- **어댑터**: `DataAdapter` 메서드 15개(mock·Supabase·unconfigured). Supabase 어댑터는 `games` 테이블 직접 쓰기(관리자)·제약 이름 → 필드(`games_name_lower_key` → `name_taken` 등)·Zod 응답 검증(모르는 카테고리 게임·모르는 칭찬 태그는 버림). mock 규칙은 `src/data/mock/reviewRules.ts`(DB와 같은 판단 순서).
- **mock 데이터(저장 키 `hanpan.mock.v3`)**: 게임 8개(스토리형 3 — `[예시] 저택의 마지막 밤`·`[예시] 방탈출 카드 시나리오`·비활성 `[예시] 안개 낀 기차역`), 기존 모임 5개 게임 연결(01·02·04·09·14), 끝난 모임 4개(17 — A가 아직 후기를 안 쓴 E2E 대상, 18 — 스토리형·스포일러 후기, 19 — 기간 지남, 20 — A 결석), 예시 후기 8개. 예시사용자B 설명을 "예정 신청 없음(지난 모임 후기 있음)"으로 바꿨다.
- **화면**: 후기 대화상자(`ReviewDialog` — 게임 평가 섹션: `StarRating` 라디오 그룹·난이도 칩·한 줄 평 200자·스포일러 체크 / 모임장 칭찬 섹션: 칩 다중 선택·"불편했던 점은 신고로 알려 주세요(운영자만 확인)"·모임장 신고 / 수정 모드 "후기 삭제"(확인 대화상자) / 신고·삭제 확인은 같은 자리에서 바꿔 보여 줌), 게임 페이지 `/games/:id`(VenueDetailPage 구성 — 배지·정보·설명·평점 요약·난이도 분포·한 줄 평 목록·스포일러 가림/보기·더 보기·후기 신고·404), 모임 상세(게임 링크 + "★ 4.3 (12)", 모임장 칭찬 요약, 끝난 모임 CTA "후기 남기기/후기 수정" + KST 마감일, 자격 없음 이유, 모임장 보조 후기 버튼, 스토리형 이미 플레이 안내), 모임 만들기·수정의 게임 선택(장르의 활성 게임 + "목록에 없어요 — 직접 입력", 장르 바꾸면 해제, 수정 시 현재 연결된 게임 유지), 내 모임 완료 탭("후기 작성함" 배지 / "후기 남기기" 링크), 관리자 후기 탭(전체/숨김만, 숨김 사유 필수)·게임 탭(비활성 포함, 등록·수정·활성 전환), 신고 탭의 "후기 신고" 표시. 아이콘 `star`·`star-filled`·`star-half`(ink 단색, 평균 별점은 반 칸까지). 새 색·토큰·의존성 없음.
- **정책·운영**: 운영정책 §10 "후기 운영 기준"(누가·언제, 스포일러 표시 의무, 금지 내용, 숨김 기준, 칭찬 태그가 긍정만인 이유), 개인정보처리방침 초안(화면·docs)에 후기 공개 범위, OPERATIONS §6.1(후기·게임 탭)·§6.2(후기 숨김 절차·점검 쿼리).
- **스크립트**: `npm run db:bundle -- --after <타임스탬프>` — 그 뒤 마이그레이션만 `supabase/.bundle/migrations-after-<타임스탬프>.sql`로(begin … commit, Git 제외).
- **테스트**: DB `reviews.test.ts` 31개·`adapter-contract-reviews.test.ts`(mock = 실제 SQL, 메서드 15개)·`bundle.test.ts` +3, 단위·컴포넌트 +51, E2E `reviews.spec.ts` 8개 + a11y·CSP 대상 추가, 스크린샷 `docs/screenshots/reviews/` 6장.
- **검증(실제 실행)**: `npm run verify` 통과(단위 494, DB 267, build, check:seed, check:dist), `npm run test:tz` 494, `npm run test:e2e` 77, `npm run test:csp` 5, `npm run check:builds` 15/15, `npm run screenshots` 35장, `npm run db:bundle -- --after 20261124000900`(새 파일 1개만). 기존 스크린샷 23장은 글자(예시 날짜 등)만 바뀌었다 — TEST_PLAN §12.
- **문서**: PRD(FR-22~27), DB_SCHEMA(§2.1·§2.6·§7·§8·§9.4·§9.19~§9.22·§10·§12·§13·§16·§17), UI_SPEC(§3.3 #14~16·§4.2·§4.3·§4.4·§4.8·§4.11·§6), SECURITY(§3.2·위협 모델·권한 표), OPERATIONS, TEST_PLAN(§4·§5·§6·§7·§12), ROADMAP(후기·평점 절, 공개 게임 목록은 '나중'), DEPLOYMENT(§3.2 `--after`·§3.2.1 적용 → push 순서·확인 SQL), NEXT_STEPS, ARCHITECTURE, README.
- **옛 문구 정리**: SECURITY의 실제 Pages 헤더·"허용 목록 밖 origin이면 Site URL로" `미확인`을 2026-11-26 배포 확인 결과로, ARCHITECTURE의 "첫 프리뷰 때 확인"(SPA 폴백·CSP)을 확인 결과로, ROADMAP의 실DB 검증·race-test·백업 시험 `BLOCKED: 실DB 필요`를 "개발 프로젝트 준비됨, 미실행"으로.

### 검증 — Cloudflare Pages 첫 배포 (2026-11-26, 사람이 실제로 확인)

개발용 Supabase에 연결된 **공유·체험용 사이트**를 Cloudflare Pages에 처음 배포했다. **운영 출시가 아니다.** 앱 코드는 고치지 않았다. 자세한 결과는 DEPLOYMENT §7·§8·§8.1, TEST_PLAN §4.2.

- **연결**: Workers 및 Pages → Pages "기존 Git 리포지토리 가져오기" → GitHub. GitHub 앱 "Cloudflare Workers and Pages"가 "Only select repositories"로 다른 저장소만 허용하고 있어, 앱 설정에서 HANPAN을 추가로 허용한 뒤 목록에 나타났다.
- **빌드 설정**: 프로젝트 이름 `hanpan`(같은 이름의 하위 도메인이 있어 Cloudflare가 무작위 접미사를 붙인 `pages.dev` 주소를 줌 — 문서에는 `<프로젝트>.pages.dev`로 적음), 프로덕션 분기 `main`, 프레임워크 미리 설정 "없음", 빌드 명령 `npm run build`, 출력 `dist`.
- **환경 변수 3개**: `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`(publishable)·`VITE_AUTH_KAKAO_ENABLED=false` — 값은 개발 프로젝트, 생성 화면 설명에 따르면 프로덕션·미리 보기 환경 모두에 적용. `VITE_SITE_URL`(공유 링크는 현재 origin)·`NODE_VERSION`은 넣지 않음. 첫 빌드 성공. 빌드 로그의 Node 버전·`.nvmrc` 적용 여부는 미확인.
- **배포 직후(`curl -I`·브라우저)**: `/` 200, 보안 헤더 7종(CSP·X-Content-Type-Options·Referrer-Policy·Permissions-Policy·X-Frame-Options·COOP·HSTS) 설계대로, CSP connect-src = `'self'` + 개발 Supabase origin. `/meetings/<id>`·`/admin` 직접 요청 200 `text/html` — `_redirects` 없이 SPA 폴백 동작. `/assets/*.js` `Cache-Control: public, max-age=31536000, immutable`, HTML `public, max-age=0, must-revalidate`(Cloudflare 기본). 배포 번들 `HANPAN_DEV_SEED_MARKER` 0건.
- **Auth**: 개발 프로젝트 Redirect URLs에 `https://<프로젝트>.pages.dev/auth/callback` 추가. 추가 **전** 배포 사이트에서 로그인하자 Site URL(`http://localhost:5173/?code=…`)로 돌아옴 — "목록에 없으면 Site URL" 동작 확인(code가 그 `/`에 쿼리로 남지만 PKCE라 다른 origin에서 교환 불가). 추가 **후** 배포 사이트에서 Google 로그인 왕복 성공(테스트 사용자 계정), 홈 목록·내 모임 정상, 브라우저 콘솔 CSP 위반·오류 0건.
- **미확인**: 빌드 로그의 Node 버전·`[headers]` 줄·경고 유무, `/venues/<id>`·없는 경로의 앱 404 화면·새로고침 화면, 상세·모임 만들기·관리자 화면의 콘솔, SUIT 글꼴 로드, 브랜치 미리 보기 배포, Pages 롤백 메뉴.

### 검증 — GitHub Actions CI 첫 실행 (2026-11-26)

- 커밋 `461fb9d`(main push): **모든 단계 성공, 약 8분**(문서의 예상 약 20분). 단계별: checkout·Node 7초, `npm ci` 5초, verify 2분 10초, test:tz(LA) 25초, Playwright 설치 21초, E2E 4분 20초, CSP 18초, check:builds 4초 — TEST_PLAN §11.
- actions v5 세 개(`checkout`·`setup-node`·`upload-artifact`) 정상, 주석(annotation)·경고 없음.
- **미확인**: 개별 테스트 수와 flaky 여부(로그를 보려면 로그인 필요). `.github/workflows/ci.yml`은 고치지 않았다(주석의 "첫 실행 때 확인" 그대로).

### 발견 — Pages 배포 운영상 주의 (2026-11-26)

- main에 push할 때마다 Cloudflare가 자동으로 다시 배포한다. CI와 Cloudflare 배포는 서로 독립이라 CI가 실패해도 배포는 진행된다. 대안(Cloudflare 자동 배포 설정, 브랜치 보호 등)은 검토 중 — NEXT_STEPS 결정 #14, DEPLOYMENT §7.1.
- main이 아닌 브랜치를 push하면 미리 보기 배포가 생기고 같은 환경 변수(개발 Supabase)를 쓴다. 그 주소는 Redirect URLs에 없어 로그인하면 Site URL로 돌아간다(필요하면 DEPLOYMENT §3.3 고정 별칭).
- 공유용 사이트는 Google 테스트 사용자로 등록한 계정만 로그인할 수 있다(최대 100명). 운영 출시는 여전히 운영 Supabase 프로젝트·정책 확정·사용자 승인이 필요하다.

### 추가 — 문서 (Pages 첫 배포·CI 첫 실행 기록, 2026-11-26)

- DEPLOYMENT: 상태·§0·§1, §2(현재 Pages 환경 변수), §3.3(등록 값·Redirect URL 동작 `미확인:` 갱신), §6.1(운영 배포 행), §7(실제 연결 순서·GitHub 앱 저장소 허용 팁·빌드 설정·환경 변수·SPA 폴백 확인), §7.1(자동 배포·미리 보기 배포) 신설, §8(체크리스트 결과), §8.1(개발용 공유 사이트 메모·공유 전 체크) 신설, §10(자동 배포와 롤백), §11.
- NEXT_STEPS: CI 문구, 완료 항목(Auth URL·Cloudflare 프리뷰), 다음 순서(두 번째 계정 흐름 → race-test → 백업 시험 → 공유 전 체크 → (선택) Kakao), §3 결과, §4 운영 배포, 결정 #14(자동 배포·CI 연결 방식).
- ROADMAP: 현재 상태, Phase 2 실제 Supabase 연결·OAuth 왕복 항목, Phase 5 프리뷰 배포 항목.
- TEST_PLAN: §1 CI 행, §4 상태 열, §4.2 배포 사이트 기록, §10 안내, §11 CI 첫 실행 결과.
- README: 현재 상태 표(배포·CI), CI 절의 첫 실행 결과, Supabase 연결 요약 7, 아직 구현하지 않은 범위의 배포 항목. OPERATIONS: §7·§9 A(자동 배포·롤백).
- 공개 저장소 점검: 프로젝트 ref·URL, 키 값, OAuth Client ID, 이메일, Cloudflare 계정 ID, 실제 `pages.dev` 하위 도메인, 이 PC 경로를 넣지 않았다(자리표시자 `<프로젝트>.pages.dev`·`<project-ref>`).

### 검증 — 개발용 Supabase 첫 연결 (2026-11-26, 사람이 실제로 확인)

처음으로 실제 Supabase(개발용 프로젝트)에 연결했다. 앱 코드·마이그레이션 1~9는 고치지 않았다(테스트 1개 고정만 — 아래 "수정"). 운영 프로젝트·Cloudflare Pages·배포는 아직 없다(이 기록 시점 — Pages는 같은 날 뒤에 배포, 위 "검증 — Cloudflare Pages 첫 배포"). 자세한 결과는 DEPLOYMENT §6.1, TEST_PLAN §4.2.

- **개발 프로젝트**: 무료 플랜, 리전 Northeast Asia (Seoul) `ap-northeast-2`. 생성 화면 Data access — "Enable Data API" 켬, "Grant API access to new tables automatically" 끔, "Enable RLS on new tables automatically" 끔. 이 상태에서 마이그레이션이 정상 동작했다(권한·RLS는 마이그레이션이 직접 설정).
- **API 키 형식**: `sb_publishable_…`(공개)·`sb_secret_…`(비밀). publishable 키를 `VITE_SUPABASE_ANON_KEY`에 넣어 앱이 정상 동작했다(키 가드 오탐 없음). 대시보드 안내 "Legacy API keys will be retired in early 2027".
- **마이그레이션**: `npm run db:bundle` 결과(9개, seed 없음)를 SQL Editor에서 한 번에 실행해 성공. 확인 쿼리: public 테이블 11개·RLS 없는 테이블 0개, regions 6행·categories 6행·meetings 0행, `_is_reserved_nickname('운영진모임')` true·`('한판승부')` false, `is_admin()` 본문에 active 조건, `on_auth_user_created` 트리거 1개, `has_table_privilege('anon','public.meetings','INSERT')` false.
- **Auth**: Site URL `http://localhost:5173`, Redirect URLs `http://localhost:5173/auth/callback`·`http://localhost:4173/auth/callback`. `/auth/v1/settings`(publishable 키): google true, kakao false, email true.
- **Google OAuth**(Google 인증 플랫폼, 한국어 화면): 프로젝트 → 개요 "시작하기"(앱 정보·대상 외부·연락처·완료) → 테스트 사용자 추가 → 웹 애플리케이션 클라이언트(승인된 리디렉션 URI = Supabase 콜백, JavaScript 원본은 비워 둠) → Supabase Google provider. 게시 상태 "테스트 중"(테스트 사용자만, 한도 100명).
- **최초 관리자 지정**: `admin_roles`와 `audit_logs`를 한 문장(CTE)으로 넣음 — DEPLOYMENT §3.4에 대안 SQL로 추가.
- **앱 동작(로컬 개발 서버 + `.env.local`, 화면 콘솔 오류 0건)**: 탐색 목록(`list_public_meetings` — 빈 목록, 생성 후 날짜 필터), Google 로그인 왕복(계정 선택 → Supabase 콜백 → `/auth/callback` → 최초 설정, 주소창에 code 없음), 가입 트리거의 프로필 자동 생성(임시 닉네임), 최초 설정 저장(`update_my_profile`), 관리자 지정 후 `/admin` 신고·카테고리(6개)·사용자 탭, 모임 만들기(`create_meeting` — 상세 시각 KST 정확, 인원 1/6), 상세(`get_meeting`), 내 모임(`list_my_meetings`).
- **미확인**: 참가 신청·취소·승인·거절·출석·대기(두 번째 계정 필요), 신고 접수, 관리자 공간 저장(테이블 직접 insert/update 응답·제약 오류 메시지 형식 — 여전히 `BLOCKED:`), 카테고리 활성 전환·모임 숨김·계정 제한, 프로필 수정 화면·탈퇴 요청, 로그아웃·returnTo 복귀, PostgREST 오류 응답 모양, 동시 신청 경쟁(race-test), `npm run preview`(4173), Kakao, 프리뷰·운영 배포. 마이그레이션 6 `drop function` 뒤 스키마 캐시는 새 프로젝트에서는 해당 없음(기존 프로젝트에 추가 적용할 때는 미확인).
- 개발 프로젝트에 확인용 모임 "[테스트] 실서버 연결 확인 모임" 1개가 남아 있다(운영 아님, 정리는 모임 취소 — DEPLOYMENT §6.1).

### 수정 — 테스트 (2026-11-26)

- `src/pages/MeetingDetailPage.test.tsx` "공유: Web Share API가 없으면 링크를 복사하고 안내한다": 로컬 `.env.local`의 `VITE_SITE_URL` 때문에 실패하던 것을 테스트 안에서 `vi.stubEnv('VITE_SITE_URL', '')`로 고정(CI처럼 값이 없을 때 현재 origin). Vite는 test 모드에서도 `.env.local`을 읽는다.
- 검증(실제 실행, `.env.local`이 있는 상태): 이 파일 25개 통과, `npm run test` **52개 파일 438개 통과**. lint·verify는 이번에 실행하지 않았다.

### 발견 — 개발용 Supabase 첫 연결 (2026-11-26)

- SQL Editor가 관리자 지정 SQL(테이블을 만들지 않는 insert)에 "Potential issue detected — This query creates a table without enabling Row Level Security … public.admin_roles" 경고를 띄웠다. 오탐이다(admin_roles는 이미 RLS 켜짐). "Run without RLS"는 RLS를 끄는 버튼이 아니라 경고를 무시하고 실행하는 버튼이다 — DEPLOYMENT §3.4.
- Claude 데스크톱 앱의 내장 브라우저에서는 SQL Editor에 붙여 넣기가 되지 않았다. 일반 브라우저에서 실행 — DEPLOYMENT §3.2.
- Google 계정 선택 화면에 앱 이름 대신 `<project-ref>.supabase.co(으)로 이동`이 표시됐다. 운영 전 사용자 정의 도메인·브랜딩 검토 필요(해결 방법 미확인) — NEXT_STEPS 결정 #1.
- 로컬 `.env.local`은 `npm run dev`를 실제 Supabase로 바꾸고(예시 데이터는 `npm run dev:e2e`), 단위 테스트의 `VITE_` 값에도 영향을 준다 — README, TEST_PLAN §1.

### 추가 — 문서 (개발용 Supabase 첫 연결 기록, 2026-11-26)

- DEPLOYMENT: 상태·§0(단계별 상태 표)·§1(개발 프로젝트·Google 생성), §2(publishable 키, `.env.local`과 `npm run dev`·테스트), §3.1(리전·Data access 설정·키 형식 확인 — `미확인:` 갱신), §3.2(실행 결과·붙여 넣기 팁·확인 SQL 추가·마이그레이션 6 스키마 캐시), §3.3(등록 값·`/auth/v1/settings`), §3.4(한 문장 지정 SQL·SQL Editor 경고 대처), §4(Google 인증 플랫폼 실제 순서, JavaScript 원본·테스트 사용자 `미확인:` 갱신, 계정 선택 화면 표시), §6(단계별 결과)·§6.1(확인됨/미확인 표, 남은 확인용 모임).
- NEXT_STEPS: 외부 설정의 완료 항목(날짜)과 다음 순서(두 번째 계정 흐름 → race-test → 백업 시험 → Cloudflare 프리뷰 → (선택) Kakao), 결정 #1에 "Google 로그인 화면의 표시 이름", §4·§5 갱신.
- TEST_PLAN: §1 `.env.local` 주의, §2 실DB·수동 열, §4 상태 열, §4.1 준비(마이그레이션 1~9), §4.2 실서버 수동 확인 기록, §5.1.
- README: 현재 상태 표(데이터·Supabase), 빠른 시작·명령어(`npm run dev`와 `.env.local`, `npm run dev:e2e`), Supabase 연결 요약, 환경 변수, 아직 구현하지 않은 범위.
- SECURITY: 키 형식(publishable/secret)과 키 가드 실제 키 동작, §2·§3·§13 실환경 확인 범위.
- 공개 저장소 점검: 프로젝트 ref·키 값·OAuth Client ID·이메일 주소·닉네임·이 PC 경로를 넣지 않았다(자리표시자 `<project-ref>` 등).

### 추가 — 출시 전 마무리 (CI·시간대·문서, 2026-11-25)

커밋·푸시하지 않았다(GitHub에 올린 것 없음). 새 의존성 없음. 마이그레이션 1~9·루트 원본 문서 4개·v3 디자인(토큰·레이아웃·모양)은 고치지 않았다.

- **GitHub Actions CI** `.github/workflows/ci.yml`: `main` push·`main` 대상 PR·수동 실행. `permissions: contents: read`, 같은 ref의 이전 실행 취소(`concurrency`), `timeout-minutes: 40`, secrets 없음(Supabase env 없이 빌드 → unconfigured). ubuntu-24.04(UTC)에서 checkout(`persist-credentials: false`) → setup-node(`.nvmrc`, npm 캐시) → `npm ci` → `npm run verify` → `npm run test:tz` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → `npm run test:csp` → `npm run check:builds`, 실패 시 `playwright-report/`·`test-results/`를 artifact(7일). actions는 `actions/checkout@v5`·`actions/setup-node@v5`·`actions/upload-artifact@v5` — 이 PC에서 버전을 확인할 수 없어 주석에 "첫 실행 때 확인"으로 표시.
- CI 환경 점검(스크립트를 읽고 로컬에서 확인): Windows 경로·`cmd` 문법·로컬 캐시 경로 가정 없음(스크립트는 `node:path`·`process.execPath`·`node_modules/.tmp`), 순서가 중요한 `readdirSync`는 모두 정렬, 상대 import 923개가 디스크 대소문자와 일치(Linux는 대소문자 구분), Git 인덱스 경로 303개도 디스크와 대소문자 일치, `package-lock.json`에 Linux x64용 네이티브 패키지(rolldown·tailwind oxide·lightningcss) 있음, `npm ls --all` exit 0(오류 없음 — `UNMET OPTIONAL`은 다른 플랫폼 바이너리·선택 peer뿐), lockfile 루트 의존성 = package.json.
- Playwright 설정 CI 보정(로컬 값은 그대로): `playwright.config.ts` — CI에서 테스트 제한 60초·`expect` 10초(로컬에서 20~25초 걸리는 테스트가 있어 느린 러너에서 기본 30초에 걸릴 수 있음). `playwright.csp.config.ts` — CI에서 1회 재시도(글꼴 CDN 응답도 확인), HTML 리포트(`playwright-report/csp`), 출력 폴더 `test-results/csp`(E2E 결과와 겹치지 않게). `reuseExistingServer`(E2E는 CI에서 끔, CSP는 항상 끔)·포트(5179, 4179·4180 — 사용자 미리보기 5173과 겹치지 않음)는 그대로 맞다.
- **시간대**: `npm run test:tz`(`scripts/test-tz.mjs`) — 단위·컴포넌트 테스트를 다른 시스템 시간대로 한 번 더(기본 America/Los_Angeles, 인자로 여러 개). 자식 프로세스에 TZ를 직접 넘기고 적용 여부를 먼저 확인(모르는 이름은 실패), `src/test/setup.ts`가 `HANPAN_TEST_TZ`와 실제 시간대를 비교. E2E `e2e/timezone.spec.ts`(6개 = 3개 × LA·UTC 브라우저): `page.clock`으로 KST 자정 직전·직후에 고정해 날짜 칸의 오늘·날짜 필터·목록/상세 시각·모임 만들기 날짜·시간 저장(상세 `datetime`·수정 화면 왕복)을 KST로 확인.
- 문서: README 첫머리(소개·현재 상태 표 — MVP·배포 전·mock 데이터·Supabase 미연결·CI, 빠른 시작, 문서 링크 표), 명령어 표(`test:tz`, E2E 시간대), "CI" 절(무엇을 돌리는지·첫 push 뒤 Actions 탭에서 확인할 것, 배지 없음), 폴더 구조. NEXT_STEPS(Git 원격 저장소 완료 — `Minani99/HANPAN`·`main`, CI 준비, 결정 #11 저장소 라이선스·#12 디자인 시안 사진 라이선스·#13 Dependabot), DEPLOYMENT(§1 Git 저장소 준비됨, §11 CI), TEST_PLAN(§1 시간대·CI 행, §2 #4, §6, §7-12, §10 결과).
- 공개 저장소 점검: README·docs에서 개인 정보(이름·이메일·회사)·이 PC 경로(`C:\Users\...`)를 grep — 해당 없음(예시 주소 `race-…@example.invalid`, `NODE_TLS_REJECT_UNAUTHORIZED` 권고 문구는 그대로).

### 수정 — 출시 전 마무리 (2026-11-25)

- **mock `adminCancelMeeting` 판단 순서를 DB `cancel_meeting`과 같게**: 계정 확인(로그인·탈퇴 요청) → 모임 존재(없거나 볼 수 없는 숨김 모임이면 `NOT_FOUND`) → 권한(관리자가 아니면 `NOT_ADMIN`). 전에는 일반 사용자가 없는 모임을 관리자 취소하면 mock은 `NOT_ADMIN`, Supabase 어댑터는 `NOT_FOUND`였다(`src/data/mock/rules.ts`).
- 테스트: 계약 테스트 "일반 사용자는 관리자 메서드가 전부 NOT_ADMIN"에 없는 모임·숨김 모임의 관리자 취소가 Supabase 어댑터(실제 SQL)와 mock에서 모두 `NOT_FOUND`인지 단언 추가(테스트 수 28 그대로, 비교 도우미 `codeOf`를 파일 위로 옮김). `src/data/mock/phase4.test.ts`에 같은 단언(비로그인은 `AUTH_REQUIRED`). 고치기 전 mock으로 두 테스트가 `NOT_ADMIN`으로 실패하는 것을 확인한 뒤 되돌림.

### 발견 — 출시 전 마무리 (2026-11-25)

- **시간대 버그는 없었다**: 앱 코드는 이미 모든 날짜·시각 계산을 `Intl.DateTimeFormat`(`timeZone: 'Asia/Seoul'`)로 해서 기기 시간대에 기대지 않는다. 단위 테스트 전체가 UTC·America/Los_Angeles에서 통과했고, 새 E2E도 LA·UTC 브라우저에서 통과했다. `src/` 앱 코드의 시간대 의존 API(`getHours`·`setHours`·`toLocaleString` 등) 사용 0건.
- **테스트 실행 방법의 함정**: Windows Git Bash에서 `TZ=America/Los_Angeles npm run test`는 MSYS가 `/`가 든 TZ 값을 Windows 프로그램에 넘기지 않아 아무 표시 없이 KST로 돈다(`TZ=UTC`는 넘어간다). 그래서 `npm run test:tz`를 만들었다. 이전 문서의 "`TZ=America/Los_Angeles`에서도 통과" 확인은 이 방식이었다면 실제로는 KST였을 수 있다(date.test.ts 안의 시간대 전환 테스트는 별개로 유효).
- mock과 DB의 남은 차이(고치지 않음): (1) 일반 사용자가 **자기가 연 모임**에 `adminCancelMeeting`을 부르면 DB는 모임장 취소로 성공(시작 전), mock은 `NOT_ADMIN`. 화면은 관리자에게만 관리자 취소를 보여 주므로 실제 경로는 없다. (2) 취소 사유 200자 초과 검사 순서: DB는 모임 확인 전, mock(`cancelMeeting`)은 마지막.
- 디자인 시안 사진: `hanpan_v3_design_lab.html`에 내장된 사진은 서로 다른 JPEG **4장**(히어로 1 + 썸네일 3)이다. 출처 미확인 — NEXT_STEPS #12.

### 검증 — 출시 전 마무리 (2026-11-25, 실제 실행)

- `npm run verify` 통과: test **52개 파일 438개**, test:db **13개 파일 232개**, build, check:seed, check:dist.
- `npm run test:tz -- UTC America/Los_Angeles`: **438개 × 2 통과**(자식 프로세스 시간대 확인 포함).
- `npm run test:e2e` **69개 통과**(63 + 시간대 6). `npm run test:csp` **5개 통과**. `npm run check:builds` **15/15 통과**.
- CI 설정 경로: `CI=true TZ=UTC`로 test:e2e(69)·test:csp(5) 통과, HTML 리포트·trace 폴더가 서로 덮어쓰지 않음. 같은 설정 + `--workers=2`(CI 러너와 같은 worker 수) E2E 69개 3.9분, 가장 긴 테스트 20.0초.
- `npm run screenshots`는 돌리지 않았다(화면 모양 변경 없음).
- **미검증**: GitHub Actions에서의 실제 실행(푸시 전), actions 메이저 버전(v5) 존재·Node 런타임 경고, Linux 러너의 글꼴·속도에 따른 E2E 시간.

### 수정 — Phase 5 검수 반영 (2026-11-25)

- **관리자 권한에 계정 상태 반영(선택지 b)**: 새 마이그레이션 `supabase/migrations/20261124000900_admin_requires_active.sql` — `is_admin()`을 "admin_roles 행 + `profiles.status = 'active'`"로 `create or replace`(시그니처·stable·security definer·search_path 그대로, 권한 revoke/grant 다시 명시, RLS 정책은 함수를 OID로 참조하므로 다시 만들지 않음). 기존 마이그레이션 1~8은 고치지 않음. 결과: 이용 제한·탈퇴 요청 상태 관리자는 관리자 RPC `NOT_ADMIN`, venues·categories·games 쓰기 RLS 거부, 숨김 모임·비공개 공간·남의 신고·감사 로그 조회 불가, 관리자 취소 불가, `get_my_profile().isAdmin` false. active로 되돌리면 바로 복구. 관리자는 자기 계정을 이용 제한할 수 없어(`admin_set_user_status` 본인 대상 거부) 실수로 권한을 잃지 않는다.
- mock도 같은 규칙: `src/data/mock/rules.ts`의 `hasAdminPower()`(관리자 역할 + active)로 관리자 메서드(`NOT_ADMIN`)·숨김 모임·비공개 공간 이름·세션/프로필 `isAdmin`을 판단. `adminCancelMeeting`은 DB `cancel_meeting`처럼 계정 확인(탈퇴 요청 → `ACCOUNT_DELETION_REQUESTED`)을 관리자 확인보다 먼저 한다.
- 테스트: `account-status.test.ts`의 "현재 동작 기록"을 새 규칙으로 교체(11 → 14개 — 상태별 권한 상실·active 복구·비관리자와 같은 결과·자기 제한 불가), `schema.test.ts` 마이그레이션 목록 9개, 계약 테스트에 Supabase 어댑터 = mock 단언 2개(26 → 28), `src/data/mock/phase4.test.ts` 2개.
- **axe moderate 정리(모양 변경 없음)**: 개발용 안내 띠와 계정 상태 안내 띠를 이름 붙은 `<aside>`(개발 환경 안내·계정 상태 안내)로 감쌈(`region`), 공간 등록 폼 제목 h3 → h2, 내 모임 행 제목 h3 → h2(`MeetingRow`의 `headingLevel` — 기본 3, className 그대로)(`heading-order`). `e2e/a11y.spec.ts`에 390·1280px `region`·`heading-order` 0건 단언 2개(이용 제한된 관리자의 안내 띠·`/admin` 권한 없음 포함). axe 스캔 화면에서 그 밖의 moderate·minor 0건.
- 문서: SECURITY(§3·§3.1·§9·§13), DB_SCHEMA(마이그레이션 표·§9.1), OPERATIONS(§6 관리자 제한 시 권한 즉시 정지·해제는 admin_roles 삭제, §7 쿼리 6), DEPLOYMENT(마이그레이션 9개·적용 순서·확인 SQL·§3.4), NEXT_STEPS(결정 목록에서 이 항목 제거), TEST_PLAN, ROADMAP, README.
- 검증(실제 실행): `npm run verify` 통과 — test **52개 파일 438개**, test:db **13개 파일 232개**, build, check:seed, check:dist. `npm run test:e2e` **63개 통과**. `npm run test:csp` 5개, `npm run check:builds` 15/15, `npm run screenshots` 29개 통과.

### 추가 — Phase 5 (출시 전 QA·접근성·보안 점검, Cloudflare Pages 배포 준비, 2026-11-25)

실제 배포는 하지 않았다. 외부 계정 생성·`wrangler`·Supabase CLI 설치·로그인 없음. 마이그레이션 1~8·루트 원본 문서 4개는 고치지 않았다.

- 보안 헤더 빌드 생성: `scripts/lib/security-headers.mjs`(순수 함수 — CSP·보안 헤더·`_headers` 생성·해석, `VITE_SUPABASE_URL` → origin 검증: https만, 경로·쿼리·사용자 정보·줄바꿈·세미콜론·따옴표 등 거부), `scripts/write-headers.mjs`(`npm run build`의 마지막 단계 → `dist/_headers`. Supabase 설정이 없으면 connect-src `'self'`만 + 콘솔 알림, 잘못된 URL·`404.html` 있으면 빌드 실패). 기준 초안보다 좁힘: `default-src 'none'`, `img-src`에서 `data:` 제외, 글꼴은 jsDelivr 호스트 전체가 아니라 SUIT 저장소 경로만, `font-src`에서 `'self'` 제외. 항목별 이유는 SECURITY §7.
- `vite preview`가 빌드 결과의 `_headers`를 Cloudflare Pages처럼 응답에 붙임(`vite.config.ts` 미리보기 플러그인).
- **CSP 수정**: Zod 4가 스키마 생성 때 `new Function("")`으로 eval 가능 여부를 시험해 CSP 위반(script-src, blocked eval)이 기록되던 문제를 CSP 스모크로 찾아, `src/lib/zodConfig.ts`(`config({ jitless: true })`)를 `main.tsx` 첫 import로 추가. `'unsafe-eval'`은 넣지 않음.
- CSP 스모크 테스트 `npm run test:csp`(`playwright.csp.config.ts`, `e2e/csp.spec.ts` 5개, `scripts/csp-preview.mjs`, `e2e/csp-teardown.ts`): mock 빌드·가짜 Supabase env 운영 빌드를 임시 폴더에 만들고 생성 헤더로 주요 화면 위반 0건 확인, 대조군(인라인 script·style 속성 차단 감지, React style prop은 적용), 글꼴 로드, Google 버튼 전체 페이지 이동.
- SPA 폴백: `public/_redirects` 삭제(Pages가 `/* /index.html 200`을 무한 루프 규칙으로 무시) → `404.html`이 없을 때의 Pages SPA 기본 동작 사용. 실제 동작은 첫 프리뷰 때 확인(DEPLOYMENT §8).
- 산출물 점검 `npm run check:dist`(`scripts/check-dist.mjs`, verify에 추가): `404.html`·`_redirects` 없음, `_headers`가 현재 env와 일치, `index.html` 인라인 script·style·이벤트 속성 없음, `sb_secret_` 키 값·role이 anon이 아닌 JWT 없음, `robots.txt`.
- 빌드 변형 검증 `npm run check:builds`(`scripts/check-builds.mjs`, `scripts/lib/build-variant.mjs`): 임시 폴더에 env 없음·가짜 Supabase env(`https://example-ref.supabase.co` + 가짜 anon JWT) 운영 빌드 → check:seed·check:dist, service_role JWT·`sb_secret_`·`VITE_SUPABASE_SERVICE_ROLE_KEY` 이름(키 가드)·http URL·경로 URL(헤더 생성)은 빌드 실패.
- `.nvmrc`(24.18.0), `public/robots.txt`(전체 허용, `/admin`·`/auth/`만 Disallow — 보안 수단 아님).
- 개발 의존성 `@axe-core/playwright` 4.14.1(정확한 버전, integrity 확인).
- 접근성: `e2e/a11y.spec.ts`(15개) — axe 390·1280px(CSP 스모크와 같은 화면, serious·critical 0건), 키보드(건너뛰기 링크, 헤더 Tab 순서·포커스 링, 지역 선택·신청 대화상자 포커스 트랩·순환·ESC·복귀, 관리자 탭 화살표 키), 글자 200%(루트 32px) 390·1280px 가로 넘침·주요 컨트롤. 스크린샷 `docs/screenshots/phase5/*-text200.png` 5장.
- 접근성 수정(화면 모양 변경 없음):
  - 날짜 칸 버튼·날짜 해제 칩: `aria-label`이 보이는 글자를 포함하지 않던 문제(axe serious `label-content-name-mismatch`, WCAG 2.5.3) → 보이는 글자 + `VisuallyHidden` 설명으로 이름 구성. 버튼에 `relative`(숨긴 설명이 가로 스크롤 영역 밖으로 빠져 문서 가로 넘침을 만들던 것 방지 — 기존 320·375·390px 오버플로 E2E가 잡음).
  - 글자 200%에서 목록 로딩 스켈레톤 막대(고정 rem 폭)가 390px에서 14px 넘침 → `max-w-full`.
  - 최초 설정의 약관·방침 새 탭 링크에 스크린리더용 "(새 창에서 열림)".
- 색 대비 단위 테스트 `src/styles/contrast.test.ts`: index.css 토큰을 읽어 18쌍 계산(글자 4.5:1, 포커스 3:1) + 알려진 예외 3쌍 비율 기록(muted/soft 4.22, muted/hover 4.33, border/surface 1.23 — 토큰 변경 없음, 사용자 결정 필요).
- 소스 보안 감사 `src/lib/securityAudit.test.ts`: innerHTML·eval·new Function 등 0건, `service_role`·`sb_secret_`은 키 가드에만, console은 devConsole에만, localStorage는 mock에만, sessionStorage는 returnTo에만, 외부 새 창 링크는 ExternalLink에만, `VITE_` 이름 목록이 코드·`vite-env.d.ts`·`.env.example`·README·ARCHITECTURE·DEPLOYMENT에서 같음. dist 감사 결과는 SECURITY §14.
- 권한: SECURITY §3.1 역할 × 동작 매트릭스(근거 테스트 파일·케이스), DB 테스트 `supabase/tests/account-status.test.ts`(11개 — 이용 제한·탈퇴 요청·관리자 행의 빈 칸).
- 문서: DEPLOYMENT 전면 정리(따라 하는 순서, env 표, Supabase·Auth URL·와일드카드 위험, Google·Kakao, Pages 빌드 설정·Node 버전, SPA 폴백 근거, 첫 프리뷰 확인, 배포 직후 스모크, 롤백, 배포 전 체크리스트), OPERATIONS(§7 모니터링 — 외부 도구 미사용·후보만, §8 백업 — `pg_dump` 절차·암호화 보관, §9 장애·사고 체크리스트 — 다운·키 노출·개인정보 유출·스팸·금전성 도박), SECURITY(§3.1·§7·§12·§13·§14), TEST_PLAN(§1·§3 결과·§4.1 동시 신청 경쟁 실행 절차·§5·§7·§9), UI_SPEC(§2.1 계산값·§8 접근성 규칙), ARCHITECTURE, README, ROADMAP, NEXT_STEPS(출시 체크리스트, 글꼴 결정), DB_SCHEMA(링크).
- 기존 테스트 수정: `ExplorePage.test.tsx`(날짜 칸 이름 — aria-label 대신 보이는 글자 + 숨긴 설명), `e2e/helpers.ts`(`waitForPage` 타임아웃 인자, `ZOOM_200_CSS`), `e2e/screenshots.spec.ts`(phase5 5장, 캡처 대기 20초, 홈·내 모임은 목록 행이 보인 뒤 캡처), `playwright.config.ts`(csp.spec 제외).

### 발견 — Phase 5 (고치지 않고 보고)

- 관리자 RPC·관리자 테이블 쓰기는 `is_admin()`(admin_roles)만 보고 계정 상태를 보지 않는다 — 이용 제한·탈퇴 요청 상태 관리자도 관리자 기능 사용 가능. → 검수 결정으로 마이그레이션 9에서 해결(위 "수정 — Phase 5 검수 반영").
- v3 토큰 대비: muted 글자가 soft·hover 배경 위 4.5:1 미달, 입력·칩 테두리 1.23:1(NEXT_STEPS §1 #5·#6).
- axe moderate(통과 기준 밖): mock 전용 개발용 안내 띠가 랜드마크 밖(`region`), 공간 등록 폼·내 모임의 제목 순서(`heading-order`). → 검수 때 고침.
- 스크린샷 재생성 후 스테이징본과 다른 PNG 10장(픽셀 비교):
  - 9장(phase1 home 6·participants-1280, phase4 admin-1280·venue-detail-390): mock 예시 데이터의 시각(실행 시각 기준) 글자만 다름 — 모임 시작 시각·신청 시각·신고 접수 시각의 작은 영역. 날짜 칸 등 이번에 고친 부분의 모양은 바뀌지 않음.
  - `my-meetings-390`: 스테이징본은 목록 **로딩 스켈레톤**이 찍혀 있었다(Phase 4 캡처 스크립트가 제목만 기다림). 캡처 스크립트가 목록 행을 기다리도록 고쳐 불러온 화면으로 다시 찍음(높이 969 → 900px).
  - 새 PNG 5장: `docs/screenshots/phase5/*-text200.png`.

### 검증 — Phase 5 (2026-11-25, 실제 실행)

- `npm run verify` 통과: typecheck → lint → `test` **52개 파일 436개** → `test:db` **13개 파일 227개** → build(+ `dist/_headers`, connect-src `'self'`) → check:seed(dist 54개 파일) → check:dist.
- `npm run test:e2e` **61개 통과**(46 + a11y 15). `npm run screenshots` **29개 통과**(24 + phase5 5). `npm run test:csp` **5개 통과**(위반 0건). `npm run check:builds` **15/15 통과**.
- CSP 스모크 검출력: Zod jitless를 끈 빌드에서 5개 중 3개가 CSP 위반으로 실패하는 것을 확인한 뒤 되돌림.
- **미검증(`BLOCKED:`)**: 실제 Cloudflare Pages(헤더 적용·SPA 딥링크·Node 버전), 실제 Supabase·OAuth, 동시 신청 경쟁(`scripts/race-test.ts`), 백업 복원 시험, 스크린리더·실기기 Safari.

### 추가 — Phase 4 (공간·신고·관리자·정책, 2026-11-25)

- 마이그레이션 3개(기존 파일은 고치지 않음):
  - `20261124000600_venues_read.sql`: `venue_to_json`·`list_public_venues(p_region, p_type)`·`get_venue(p_venue_id)`(security invoker, 공개 공간만 — 관리자도), `list_public_meetings`에 `p_venue_id uuid default null` 추가(기존 함수 drop 후 재생성 — 오버로드로 이름 지정 호출이 모호해지는 것 방지, 기존 인자 호출 호환).
  - `20261124000700_admin_tools.sql`: `admin_list_meetings`(숨김·취소·종료 포함, 검색·숨김만·페이지), `admin_list_report_items`(신고 + 대상 제목/닉네임·신고자 닉네임), `admin_list_venues`(비공개 포함), `admin_list_categories`(비활성 포함) — 모두 `NOT_ADMIN`. 공간 쓰기 보정 트리거 `_venues_before_write`(공백 정리, `created_by` 요청자 고정, 수정 시 `created_by`·`created_at` 유지). 관리자 테이블(venues·categories·games) 쓰기 감사 트리거 `_audit_admin_table_change`(security definer, 바뀐 필드 이름만 기록).
  - `20261124000800_nickname_rules_v2.sql`: 닉네임 예약어 포함 금지에 `운영진` 추가(프론트 `isReservedNickname`도 같은 규칙).
- 데이터 계약(`src/data/types.ts`·`adapter.ts`): `Venue`·`VenueFilters`·`VenueInput`, `ReportInput`·`ReportReason`·`ReportStatus`, `AdminReport`·`AdminMeeting`·`AdminUser`·`AdminCategory`, `Meeting.gameId?`·`MeetingInput.gameId?`·`MeetingFilters.venueId?`. 메서드 `listVenues`·`getVenue`·`submitReport` + 관리자 12종(`adminListReports`·`adminUpdateReport`·`adminListMeetings`·`adminSetMeetingHidden`·`adminCancelMeeting`·`adminSearchUsers`·`adminSetUserStatus`·`adminListVenues`·`adminSaveVenue`·`adminSetVenuePublic`·`adminListCategories`·`adminSetCategoryActive`). mock·supabase·unconfigured 모두 구현.
- Supabase 어댑터: 공간·신고·관리자 RPC 매핑과 Zod 응답 검증(https가 아닌 외부 링크는 버림), 관리자 공간·카테고리 쓰기는 테이블 직접 DML(`SupabaseClientLike.table`) — 제약 위반 → `VALIDATION_FAILED`(제약 이름에서만 detail), 42501 → `NOT_ADMIN`, RLS 0행 update는 `is_admin()`으로 `NOT_ADMIN`/`NOT_FOUND` 구분. 모임 수정 시 `game_id` 보존(17개 키).
- mock: 예시 공간 11곳(가상 이름·'예시로' 가상 주소·example.com 링크, 기존 모임 venueName과 같은 id로 연결 — 숨김 예시 모임의 권역을 공간과 맞춤), 예시 신고 3건, 카테고리 활성 상태. 공간·신고·관리자 규칙(관리자 dev 계정만, 나머지 `NOT_ADMIN`), 공간 선택 규칙(공개·권역 일치), 비활성 카테고리 거부, 게임 연결 유지, 관리자 모임 취소 규칙을 DB와 맞춤(종료 후 `MEETING_STARTED`/ended). 저장 키 `hanpan.mock.v2`.
- 화면: `/venues`(권역·유형 칩 ↔ URL, 구분선 행, 정보 확인일, 빈 상태), `/venues/:id`(https 외부 링크·고정 안내·예정 모임), 모임 폼 공간 선택·비활성 카테고리 숨김, 모임 상세 장소명 링크·예약 링크(외부)·신고 대화상자(이 모임/모임장), 참가자 관리 참가자 신고, `/admin`(신고·모임·사용자·공간·카테고리 탭, 관리자만 — 서버가 경계), 프로필의 관리자 도구 링크(관리자만), `/policies/:slug`(초안 배너 + 의존성 없는 마크다운 부분집합 렌더러, 확정 전 값). 플레이스홀더 화면 제거.
- 공통: `ExternalLink`(https만·새 창·noopener noreferrer), `ReportDialog`, `Markdown`, `AppErrorBoundary`(전역 오류 경계), 라우트 오류 화면의 데이터 오류 문구, `ConfirmDialog.errorMessage`, `devWarn`/`devError`(콘솔 출력 개발 모드 전용), 아이콘 `external-link`·`shield`.
- Phase 3 후속: `useMeetingList`가 사용자 키(로그인·로그아웃) 변경 시 다시 요청, 수정 시 `game_id` 보존, 닉네임 예약어 `운영진`.
- 테스트: DB `venues-admin.test.ts`(21), 계약 테스트 8개 추가(26), 가짜 PGlite 클라이언트에 setof RPC·테이블 insert/update 지원, 단위·컴포넌트(외부 링크, 마크다운, ReportDialog, AdminPage, Venues/VenueDetail, PolicyPage, useMeetingList, 콘솔 검사, mock 규칙, Supabase Phase 4, 공간 선택 폼, 전역 오류 경계, 도메인 검증), E2E `e2e/phase4.spec.ts`(17), 스크린샷 `docs/screenshots/phase4/` 5장. 기존 테스트 중 바뀐 계약에 맞춰 고친 것: 마이그레이션 목록·함수 권한 허용 목록(schema), `toMeeting`의 `gameId`, payload 키(game_id), 저장 키 v2, 상세 신고 테스트(곧 연결 → 실제 접수), `venue_id` 서버 오류 매핑.
- 문서: DB_SCHEMA(§0·§2.3·§7·§9.12·§9.15~§9.18·§12·§16·§17), UI_SPEC(§3.3 #11~#13, §4.2·§4.3·§4.7~§4.10), SECURITY(위협 모델·권한 매트릭스·외부 링크 정책·관리자 경계·콘솔 점검), OPERATIONS(§6.1 관리자 도구 절차, §7 점검 쿼리), TEST_PLAN, ROADMAP, README, ARCHITECTURE, DEPLOYMENT(새 마이그레이션 적용 순서), NEXT_STEPS.

### 수정 — Phase 4 검수 반영 (2026-11-25)

- 공간 찾기 필터: 모바일에서 숨겨져 있던 줄 라벨("권역"·"유형")을 각 줄 맨 앞(스크롤 영역 안)에 보이게 함 — 모바일 13px·고정폭 없음·오른쪽 여백, 데스크톱은 기존 64px 고정폭 그대로. 칩 그룹 이름은 `aria-label` 대신 `aria-labelledby`로 보이는 라벨에 연결(그룹 이름 "공간 유형" → "유형"). `venues-390.png` 다시 생성.
- Supabase `adminCancelMeeting`: 공용 RPC `cancel_meeting`의 `NOT_HOST`를 `NOT_ADMIN`으로 바꿔 던짐(cause 보존, 다른 코드는 그대로) → mock과 같은 코드. 계약 테스트의 "동작 차이" 주석을 지우고 두 구현의 코드가 같은지 단언.
- 계정 상태 안내 띠 `AccountStatusBanner` 화면 테스트 추가(이용 제한·탈퇴 요청 문구, active·비로그인은 띠 없음 — 세션 확인 완료 후 확인). ROADMAP 해당 항목 체크.
- 검증(실제 실행): `npm run verify` 통과 — test **48개 파일 387개**, test:db **12개 파일 216개**, build, check:seed(dist 53개 파일). `npm run test:e2e` **46개 통과**. `npm run screenshots` **24개 통과**.

### 검증 — Phase 4 (2026-11-25, 실제 실행)

- `npm run verify` 통과: typecheck → lint → `test` **47개 파일 381개 통과** → `test:db` **12개 파일 216개 통과**(계약 26·`venues-admin` 21 포함) → build → `check:seed` 통과(dist 53개 파일).
- `npm run test:e2e`(Chromium, mock) **45개 통과**(기존 28 + Phase 4 17). `npm run screenshots` **24개 캡처 통과**(phase4 5장 추가, 나머지 재생성).
- **미검증(`BLOCKED:`)**: 실제 Supabase에서 PostgREST 테이블 insert/update 응답·제약 오류 메시지 형식(관리자 공간 저장의 detail 추출이 메시지 형식에 의존), 감사 트리거·`drop function` 후 스키마 캐시, 실제 OAuth. (계정 상태 안내 띠 화면 테스트는 아래 검수 반영에서 추가)

### 추가 — Phase 3 (모임 핵심 흐름 연결 · Supabase 어댑터, 2026-11-24)

- `src/data/supabase/`: Supabase DataAdapter·AuthAdapter 전체 구현(동적 import, 별도 청크).
  - `client.ts`: `createClient(url, anonKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })`, 어댑터가 쓰는 최소 클라이언트 계약(`SupabaseClientLike`) — 어댑터는 클라이언트를 주입받는다.
  - `keyGuard.ts`: 공개 env 이름에 `SERVICE_ROLE`, JWT `role=service_role`, `sb_secret_` 키를 거부. 앱은 경고 후 `unconfigured`, `vite.config.ts`는 빌드 중단(개발 서버는 경고). 번들에는 `VITE_` 변수 이름만 주입.
  - `adapter.ts`: 16개 RPC + 기준 데이터 select. 세션이 없으면 로그인 필요 RPC 미호출(`getMyParticipation`·`getMyProfile` null, 나머지 `AUTH_REQUIRED`), uuid가 아닌 id 미요청.
  - `rpcArgs.ts`(필터 → 인자, KST 날짜 범위·빈 값 생략 / 모임 입력 전체 키·오프셋 ISO / 프로필 부분 수정), `mapping.ts`(Zod 응답 검증 → 계약 불일치 `UNKNOWN`, 시각 UTC 정규화), `errors.ts`(P0001·42501·PGRST3xx·네트워크·Auth 분류, 원본 메시지·details 미보관).
  - `auth.ts`: returnTo 저장 + `redirectTo = location.origin + '/auth/callback'`, Kakao는 `VITE_AUTH_KAKAO_ENABLED=true`일 때만, 콜백 code 교환·`error` 처리·`history.replaceState`로 code 제거, `get_my_profile`로 세션 사용자, auth 이벤트(SIGNED_IN·SIGNED_OUT·TOKEN_REFRESHED·USER_UPDATED) 처리, 오프라인 로그아웃은 local로.
- `src/data/index.ts`: env가 있으면 Supabase 어댑터(개발 서버 포함, e2e 모드는 계속 mock). mock 분기·`check:seed` 규칙은 그대로.
- `useAsyncData`: 키(사용자)가 바뀌면 이전 키의 응답을 즉시 버림(A → B → A 전환 때 옛 응답 재표시 방지). `AuthProvider`·`useAsyncData` 사용자 전환 테스트 추가.
- `supabase/migrations/20261124000500_nickname_rules.sql`: 닉네임 예약어 완화 — 포함 금지(관리자·운영자·운영팀·admin·hanpan) + 완전 일치 금지(한판·탈퇴한사용자), 공백·`_`·`-` 제거 후 소문자 비교. 프론트 `isReservedNickname`도 같은 규칙. 이전 목록의 `운영진`은 빠졌다.
- `Meeting.hostId`·`hostNickname`을 `string | null`로. 상세 모임장 행 "탈퇴한 사용자", hostId null이면 CTA "모집 마감"(서버 `MEETING_NOT_OPEN`/`host_missing`과 일치). mock 규칙·seed 생성도 반영.
- 모임 상세: 사진이 없을 때 16:6 대형 회색 배너 제거 → 목록 썸네일 비율의 작은 장르 플레이스홀더(데스크톱 183×105 제목 왼쪽, 모바일 86×96 장르 배지 위). 스크린샷 다시 생성.
- 권역 정렬값을 DB와 일치(`etc_daejeon` 90).
- `tsconfig.json` references에 `tsconfig.db.json` 추가(`npm run typecheck`가 DB 테스트·`scripts/**/*.ts` 검사), `eslint.config.js` 대상에 `supabase/tests/**`·`scripts/**/*.ts` 추가.
- `scripts/bundle-migrations.mjs` + `npm run db:bundle` → `supabase/.bundle/all-migrations.sql`(Git 제외, seed 미포함).
- 테스트: 어댑터 계약 테스트 `supabase/tests/adapter-contract.test.ts`(18개, 가짜 클라이언트 `fake-supabase-client.ts`가 PGlite로 실제 SQL 함수 실행), `bundle.test.ts`, 닉네임 규칙 DB 테스트, Supabase 어댑터 단위 테스트(errors·mapping·rpcArgs·client/keyGuard·auth·adapter), 데이터 팩토리, `/auth/callback` 화면, 프로필 스키마, 상세(탈퇴한 모임장·작은 플레이스홀더), 상세 CTA.
- 문서: DB_SCHEMA(마이그레이션 5, §9.12, §16, §17 어댑터 규칙), ARCHITECTURE(§4.1 어댑터, 인증·캐시·오류·키 가드), SECURITY(§2·§3·§4·§5·§8·§10·§13 현재 SQL 기준 정리), DEPLOYMENT(env 2개, Redirect URLs, Google·Kakao, db:bundle, 첫 연결 확인 순서, 관리자 지정), TEST_PLAN(§6 계약 테스트), ROADMAP, README, UI_SPEC(상세 플레이스홀더), NEXT_STEPS.

### 검증 — Phase 3 (2026-11-24, 실제 실행)

- `npm run verify` 통과: typecheck(앱·테스트·설정·DB) → lint → `test` **33개 파일 303개 통과** → `test:db` **11개 파일 187개 통과**(계약 18·bundle 1 포함) → build → `check:seed` 통과(dist 41개 파일).
- `npm run test:e2e`(Chromium, mock) **28개 통과**. `npm run screenshots` **19개 캡처 통과**(`detail-390`·`detail-1280` 포함 전체 재생성).
- 임시 `.env.local`(가짜 `VITE_SUPABASE_URL=https://example.supabase.co`·가짜 anon JWT)로 `npm run build`: supabase 어댑터가 별도 청크로 포함(`list_public_meetings` 문자열 확인), `check:seed` 통과·mock 마커 없음. 같은 방식으로 service_role JWT·`VITE_SUPABASE_SERVICE_ROLE_KEY` 이름을 넣으면 빌드가 멈추는 것 확인. 확인 후 `.env.local` 삭제.
- 계약 테스트 변이 확인: RPC 인자 이름·jsonb 키를 일부러 틀리면 실패하는 것을 확인하고 되돌림.
- **미검증(`BLOCKED:`)**: 실제 Supabase 연결(PostgREST HTTP 계층·오류 응답 필드·인자 직렬화), 실제 Google/Kakao OAuth 왕복·토큰 갱신·탭 간 이벤트, 실DB GRANT·RLS·트리거, 동시 신청 경쟁(`scripts/race-test.ts`).

### 추가 — Phase 2 (DB·권한, 2026-11-24)

- `supabase/migrations/` 4개: enum·테이블·제약·인덱스·RLS 활성화 / 일괄 revoke·컬럼 단위 grant·RLS 정책 / 내부 함수·트리거·조회·쓰기·관리자 RPC·함수별 EXECUTE / 권역·카테고리 기준 데이터(멱등). `supabase/seed.sql`(개발 전용 마커).
- `supabase/tests/`: PGlite 하네스(Supabase 스텁, 템플릿 clone, 역할·claims 전환)와 DB 테스트 9개 파일(스키마·권한 매트릭스·공개 조회·권한 우회·모임·참가·프로필/탈퇴·신고/관리자·seed).
- `scripts/race-test.ts`(실제 Postgres 동시성 테스트, 실행은 `BLOCKED:`).
- 결정: `remaining_seats` STORED 생성 컬럼 + `list_public_meetings` RPC, `profiles.status` 공개 grant 제외, `meetings.host_id` nullable(`on delete set null`), 숨김 모임 노출 범위 등(DB_SCHEMA §16).

### 검증 — Phase 2

- TEST_PLAN §5 기록 기준: `npm run test:db` 9개 파일 166개 통과(2026-11-24). 이 문서를 쓴 Phase 3 작업에서는 그 위에 테스트를 추가해 187개로 다시 실행했다(위 Phase 3 검증).

### 추가 — Phase 1 (프론트엔드 · mock)

- Vite + React 19 + TypeScript(strict) + React Router 8 + Tailwind CSS 4 + Zod 4 + Vitest + Playwright + ESLint 구성, 디자인 토큰·SUIT 폰트·공통 UI·레이아웃.
- 탐색(날짜·장르·모집 중·권역·검색·정렬, URL 쿼리 동기화), 모임 상세(CTA 상태표 전체, 신청·취소), 모임 만들기·수정, 내 모임, 참가자 관리, 로그인·`/auth/callback`·보호 라우트·returnTo, 최초 설정·프로필·탈퇴 요청.
- 데이터 계약 `DataAdapter`·`AuthAdapter`·`DataAdapterError`, mock(규칙 흉내·localStorage 저장·개발용 테스트 계정·오류 주입)·unconfigured 구현, `check:seed`.
- 6개 뷰포트 스크린샷과 v3 시안 비교 자료(`docs/screenshots/`).

### 검증 — Phase 1

- Phase 3 시작 시점에 전달받은 기준: `npm run verify` 통과(단위 218·DB 166), E2E 28개 통과. Phase 1 당시 실행 기록은 이 문서에 따로 남아 있지 않다.

### 추가 — Phase 0 (문서)

- `docs/PRD.md`: 서비스 정의, 역할, MVP 범위, 기능 요구사항 FR-01~21, 비기능 요구사항, 미결 사항.
- `docs/ARCHITECTURE.md`: 구성도, 폴더 구조, 데이터 어댑터 3모드(supabase/mock/unconfigured), 라우트, 인증·returnTo 흐름, KST 처리, URL 쿼리, 오류 처리, 환경 변수, 결정 기록.
- `docs/DB_SCHEMA.md`: enum 11종, 테이블 11개, 제약·인덱스, 기준 데이터, 파생 상태, 참가 상태 전이, GRANT·RLS 매트릭스, 함수·RPC 18종 명세(지정된 16종 + 보조 `is_meeting_host`, 제안 `admin_list_reports`), 에러 코드, 레이트 리밋, 감사 로그, FK 삭제 동작, PGlite 테스트 하네스.
- `docs/UI_SPEC.md`: v3 토큰·타이포·컴포넌트 수치, 시안 대비 의도적 차이 9건과 추가 제안, 화면별 구성, 상세 CTA 상태표, 상태 목록, 오류 문구.
- `docs/SECURITY.md`: 위협 모델, 역할별 권한, 비밀키 관리, 입력 검증, XSS, CSP·보안 헤더 초안, 리디렉션 검증, 관리자 부여 절차, 미검증 항목.
- `docs/TEST_PLAN.md`: 필수 테스트 14개의 레벨별 매핑, 뷰포트·접근성 점검표, BLOCKED 항목, DB·E2E 시나리오.
- `docs/DEPLOYMENT.md`: Supabase·OAuth(Google/Kakao)·Cloudflare Pages 설정 절차, 환경 변수 표, 배포 전 체크리스트, 백업·장애 대응.
- `docs/OPERATIONS.md`: 운영 규정, 신고 처리 절차, 공간 정보 등록 기준, 개인정보 요청·탈퇴 처리, 모니터링 최소안.
- `docs/ROADMAP.md`, `docs/BACKLOG.md`, `docs/NEXT_STEPS.md`.
- `docs/policies/TERMS_DRAFT.md`, `docs/policies/PRIVACY_DRAFT.md`: 운영자·법률 검토 전 초안.

### 검증 — Phase 0

- 문서 작업만 했다. 코드 빌드·테스트는 이 항목에 해당하지 않는다(실행하지 않음).
