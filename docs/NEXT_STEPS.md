# 다음 할 일 — 출시 체크리스트

상태: 베타·앱 출시 준비 (2026-12-07 — 다음 순서 6(알파·베타 테스트)·7(안드로이드 Play 스토어 앱, 선택), 결정 #15~#18(앱 출시 경로·베타 DB·의견 창구·테스터 규모) 추가. 앱 쪽 준비만 했고 외부 설정·환경 변수는 바꾸지 않았다). 이전: 오래된 결정 정리 (2026-12-07 — 결정 #4 히어로 사진(`a3abefa`)·#6 보조 글자 hover 대비(`418f95a`)를 해결로). 이전: 카카오 로그인 켬 반영 (2026-12-04 — 다음 순서 5를 완료로, 남은 확인은 그 줄에). 이전: 개발 프로젝트 적용 결과 반영 (2026-12-03 — 다음 순서 0의 마이그레이션 11·12 적용, 카카오맵 키, 카페 12곳 입력을 완료로. 남은 일은 새 프론트 push, 월평동 공간 권역 이동, DEPLOYMENT §5.1 남은 확인). 이전: 대전 권역 추가 코드 반영 (2026-12-03 — 다음 순서 0에 마이그레이션 12 적용 → push). 이전: 공간 연락처·지도 코드 반영 (2026-12-02 — 다음 순서 0에 마이그레이션 11 적용 → push, 카카오맵 키 발급, 카페 정보 입력 추가). 이전: 모임 후기·평점 코드 반영 (2026-11-30 — 다음 순서 1번에 마이그레이션 10 적용 → push 추가). 이전: Cloudflare Pages 첫 배포·CI 첫 실행 반영 (2026-11-26 — 개발용 Supabase에 연결된 공유용 사이트 배포(운영 출시 아님), CI 첫 실행 성공, 다음 순서 갱신, 결정 #14 자동 배포·CI 연결 방식 추가). 이전: 개발용 Supabase 첫 연결 반영 (2026-11-26 — 개발 프로젝트·마이그레이션·Auth URL·Google OAuth·최초 관리자 지정·로컬 첫 연결(1차) 완료, 다음 순서 정리, 결정 #1에 Google 로그인 화면 표시 이름 연결). 출시 전 마무리 반영(2026-11-25 — 공개 Git 저장소 준비 완료, CI 워크플로 준비, 결정 항목 #11~#13 추가). Phase 5: 코드·문서 준비 완료, 실제 배포는 사용자 결정·외부 설정·승인 후. 관리자 권한의 계정 상태 문제는 마이그레이션 9로 결정·해결되어 결정 목록에서 뺐다

관련 문서: [ROADMAP](./ROADMAP.md) · [DEPLOYMENT](./DEPLOYMENT.md) · [OPERATIONS](./OPERATIONS.md) · [SECURITY](./SECURITY.md) · [TEST_PLAN](./TEST_PLAN.md)

아래 순서대로 진행한다. 개발은 mock 모드(`npm run dev:e2e`, 또는 `.env.local` 없이 `npm run dev`)로 계속할 수 있다. 실제 로그인·데이터는 2026-11-26부터 **개발용** Supabase 프로젝트로 확인할 수 있다(로컬 `.env.local`, 또는 같은 프로젝트에 연결된 Cloudflare Pages 공유용 사이트 — 운영 출시 아님, [DEPLOYMENT §8.1](./DEPLOYMENT.md#81-개발용-공유-사이트-운영-메모)). 운영 배포는 1번 결정과 2번 나머지·3번이 끝나야 가능하다.

## 1. 사용자 결정 필요

| # | 결정 | 막히는 것 | 참고 |
|---|---|---|---|
| 1 | **브랜드명·상표·도메인**(HANPAN은 가칭) | 운영 도메인, Redirect URL·Site URL 확정, OAuth 동의 화면 앱 이름·로고, **Google 로그인 계정 선택 화면에 보이는 이름**(현재 Supabase 주소가 보임 — 아래 "Google 로그인 화면의 표시 이름"), 정책 문서의 사업자 정보, HSTS `includeSubDomains`·`preload` 여부 | [PRD §1](./PRD.md#1-개요), [SECURITY §7](./SECURITY.md#7-보안-헤더와-csp), [DEPLOYMENT §4](./DEPLOYMENT.md#4-google-oauth) |
| 2 | **운영 이메일** | 문의·이의제기·개인정보 요청 창구, OAuth 동의 화면 지원 이메일, 정책 화면의 "확정 전" 값, 사고 때 이용자 연락 | [OPERATIONS §1](./OPERATIONS.md#1-기본-원칙) |
| 3 | **정책 확정과 법률 검토**: 이용약관·개인정보처리방침·운영정책 초안, 만 14세 미만 이용, 보관 기간(감사 로그·신고·백업), 사고 시 통지·신고 의무 | 정책 공개, 출시 | [TERMS_DRAFT](./policies/TERMS_DRAFT.md), [PRIVACY_DRAFT](./policies/PRIVACY_DRAFT.md), [OPERATIONS §2·§9·§10](./OPERATIONS.md#2-운영-규정) |
| 4 | ~~히어로 사진 라이선스~~ **해결(2026-12-03, `a3abefa`)**: 시안 사진 대신 운영자가 AI로 만든 보드게임 테이블 예시 사진을 쓴다(실제 모임·장소 사진 아님, 불러오지 못하면 중립 SVG). 시안에 내장된 사진의 권한 문제는 #12에 남아 있다 | — | [UI_SPEC §3.3](./UI_SPEC.md#33-시안-대비-의도적-차이), README "히어로 이미지 교체" |
| 5 | **입력·칩 테두리 대비**: `border` `#E5E8EB`는 흰 배경 1.23:1(WCAG 1.4.11 비텍스트 3:1 미달). 안: 입력란에만 진한 테두리 토큰(예: `#8B949E` 약 3.1:1), 또는 v3 그대로 유지(예외로 기록) | v3 모양 변경 여부 | [UI_SPEC §2.1·§3.3-B](./UI_SPEC.md#21-색상-tailwind-theme의-css-변수), `src/styles/contrast.test.ts` |
| 6 | ~~(Phase 5 발견) 보조 글자 hover 대비~~ **해결(2026-12-04, `418f95a`)**: UI 다듬기에서 `muted`를 `#707781` → `#5f6670`으로 어둡게 해 `hover` 위 4.33 → 5.56:1, `soft` 위 4.22 → 5.41:1, 흰 배경 5.80:1(`contrast.test.ts`가 통과 쌍으로 확인) | — | [UI_SPEC §2.1](./UI_SPEC.md#21-색상-tailwind-theme의-css-변수), `src/styles/contrast.test.ts` |
| 7 | **모임장의 외부 연락 수단 기재·참가비(회비·선입금) 정책** | 운영정책·약관 확정, 신고 기준 | [OPERATIONS §2.4](./OPERATIONS.md#24-상업적-권유스팸) |
| 8 | **글꼴 고정 방식**(아래 상세) — 정확한 버전 + SRI, 또는 자체 호스팅 | CSP에서 jsDelivr 제거 여부, 외부 의존 | 아래 "글꼴 결정" |
| 9 | **이 PC의 전역 `NODE_TLS_REJECT_UNAUTHORIZED=0` 제거 권장**: Node·npm의 TLS 인증서 검증이 꺼져 있어 중간자 공격에 취약하다(npm은 패키지 integrity로 내용은 확인하지만 다른 요청은 보호되지 않음). 회사 프록시 때문이면 `NODE_EXTRA_CA_CERTS`로 사내 인증서를 추가하는 방식 권장. 저장소 설정은 바꾸지 않았다 | 개발 환경 보안 | [SECURITY §12](./SECURITY.md#12-의존성) |
| 10 | 운영 설계 결정(출시 전 또는 직후): 신고 처리 목표 기간·이의제기 절차, 탈퇴 요청 없이 삭제된 계정의 미래 모임 처리, 카테고리 이름·순서 변경 화면, 모니터링 도구 도입 여부, 실제 공간 정보 수집·제보 경로 | 운영 | [OPERATIONS §3·§4·§7](./OPERATIONS.md#3-신고-처리-절차), [DB_SCHEMA §16](./DB_SCHEMA.md#16-미결-사항) |
| 11 | **저장소 라이선스**: 공개 저장소에 LICENSE 파일이 없다. LICENSE가 없으면 공개돼 있어도 기본적으로 저작권자가 모든 권리를 가진다(남이 보기는 해도 복제·수정·재배포할 권리는 없음). 안: 오픈소스 라이선스(MIT·Apache-2.0 등)를 붙인다 / 소스 공개만 하고 LICENSE 없이 둔다(권리 보유 문구를 README에 적을지) / 저장소를 비공개로 돌린다 | 외부 기여·재사용 허용 범위, 공개 유지 여부 | 저장소 루트(LICENSE 없음), 아래 #12와 함께 결정 |
| 12 | **디자인 시안 사진의 라이선스(공개 저장소에 이미 올라감)**: `hanpan_v3_design_lab.html`에 base64로 내장된 사진 4장(히어로 1장 — 보드게임 판 위의 손·말, 목록 썸네일 3장 — 칩·주사위, 카드, 타일 보드. 의뢰 메모에는 2장으로 적혀 있었으나 파일에는 서로 다른 JPEG 4개가 있음)과 그 시안을 찍은 `docs/screenshots/reference/lab-*.png` 6장. 출처·사용 권한을 확인하지 못했다(앱 화면에는 쓰지 않음 — README "히어로 이미지 교체"). 권한이 없거나 불분명하면 저장소에서 지워야 한다(사진을 뺀 시안으로 바꾸거나, 시안 파일·참고 스크린샷을 비공개 보관). **이미 푸시한 커밋(`6f4b396`) 기록에 남으므로** 새 커밋으로 지워도 과거 커밋·포크·캐시에서 볼 수 있다. 완전히 지우려면 기록을 다시 쓰고(`git filter-repo` 등) 강제 푸시해야 하며, 포크·복제본은 되돌릴 수 없다. `hanpan_v3_design_lab.html`은 루트 원본 문서라 이번 작업에서는 고치지 않았다 | 공개 유지, 저작권 위험 | README "히어로 이미지 교체", [UI_SPEC §3.3](./UI_SPEC.md#33-시안-대비-의도적-차이) |
| 13 | (선택) **Dependabot 도입 여부**(의존성 보안 경고·자동 업데이트 PR). 켜면 `.github/dependabot.yml`(npm·github-actions 주기)을 추가하고 PR마다 CI가 돈다. 파일은 만들지 않았다. 보안 경고(Dependabot alerts)만 저장소 설정에서 켜는 방법도 있다 | 의존성·actions 버전 갱신 방식 | [SECURITY §12](./SECURITY.md#12-의존성), README "CI" |
| 14 | **자동 배포와 CI 연결 방식**(검토): main에 push할 때마다 Cloudflare Pages가 자동으로 다시 배포하고, CI와 독립이라 CI가 실패해도 배포는 진행된다(2026-11-26 확인한 설정). 검토할 안: Cloudflare의 자동 배포 설정 조정(`미확인:` 고를 수 있는 항목), GitHub 브랜치 보호(main 직접 push를 막고 CI가 통과한 PR만 병합), 지금처럼 두기. 정하지 않았다 | CI를 통과하지 못한 커밋이 공유용 사이트(이후 운영 사이트)에 그대로 나갈 수 있음 | [DEPLOYMENT §7.1](./DEPLOYMENT.md#71-자동-배포와-미리-보기-배포), README "CI" |
| 15 | **앱 출시 경로**: 안드로이드 Play 스토어(TWA)를 낼지·언제(도메인 확정 뒤 권장 — 앱이 도메인에 묶인다), 개인/조직 개발자 계정과 등록비(일회성 유료, `미확인:` 현재 금액), 패키지 이름(스토어에 올린 뒤 못 바꿈), 서명 키를 누가 어디에 보관할지, 아이폰 App Store는 나중으로 미룰지(Mac·연회비·심사 거절 위험) | Play 출시, 연결 파일용 `TWA_*` 값 | [APP_RELEASE](./APP_RELEASE.md) |
| 16 | **베타 DB**: 베타를 지금의 개발용 Supabase(공유 사이트)로 할지, 운영 프로젝트를 먼저 만들어 할지. 베타 기간 데이터를 정식 출시 때 지울지 남길지(테스터 안내문에 적는다) | 베타 시작, 개인정보 처리 | [BETA_TEST §1](./BETA_TEST.md#1-단계), [DEPLOYMENT §8.1](./DEPLOYMENT.md#81-개발용-공유-사이트-운영-메모) |
| 17 | **의견 창구**: 의견 폼 도구와 그 주소(`VITE_FEEDBACK_URL`, https), 받은 의견의 보관·삭제 기간과 연락처를 받을지(개인정보) | 마이·푸터의 의견 보내기 링크 | [BETA_TEST §2·§5](./BETA_TEST.md#2-시작-전-체크-운영자) |
| 18 | **테스터 규모·모집**: 알파(지인 몇 명)·베타 인원, 모집 방법, 기간. Google 로그인은 테스트 사용자 100명 한도(카카오 로그인은 무관). Play 새 개인 계정의 비공개 테스트 요건(`미확인:` 인원·기간) | 베타 일정, Play 출시 일정 | [BETA_TEST §1](./BETA_TEST.md#1-단계), [APP_RELEASE §2.1](./APP_RELEASE.md#21-먼저-정할-것-사용자) |

### 글꼴 결정 (#8)

현재: `index.html`이 SUIT Variable(SIL OFL 1.1)을 jsDelivr의 `gh/sun-typeface/SUIT@2/...`(메이저 버전 범위)로 불러온다. 범위 지정이라 내용이 우리 변경 없이 바뀔 수 있고, 그래서 SRI(integrity)를 걸 수 없다. CSP는 이 글꼴 때문에 `style-src`·`font-src`에 **jsDelivr의 SUIT 저장소 경로(`https://cdn.jsdelivr.net/gh/sun-typeface/`)만** 허용한다(호스트 전체가 아님). Phase 5에서는 외부 파일을 받지 않는다는 원칙에 따라 바꾸지 않았다.

| 안 | 할 일 | 장점 | 단점 |
|---|---|---|---|
| A. 정확한 버전 + SRI | `SUIT@<정확한 릴리스>`로 고정(`미확인:` 실제 태그 이름) → CSS의 sha384 해시를 계산해 `<link integrity="sha384-…" crossorigin="anonymous">` | 저장소에 바이너리 없음, CDN 캐시, CSS 변조 감지 | SRI는 CSS만 보호(CSS가 부르는 woff2에는 걸 수 없음 — 정확한 버전 경로라 내용 고정을 jsDelivr에 기대), 외부 의존(가용성·이용자 IP가 jsDelivr로 감 — 개인정보처리방침 고지 검토), CSP에 jsDelivr 유지, 해시 계산 때 파일을 한 번 받아야 함 |
| B. 자체 호스팅 | woff2와 라이선스 원문(OFL.txt)을 저장소에 넣고 `src/styles/index.css`에 `@font-face { font-family: 'SUIT Variable'; src: url(...) format('woff2'); font-weight: 100 900; font-display: swap; }` → Vite가 해시 이름으로 `/assets/`에 넣음(1년 캐시) → `index.html`의 jsDelivr 링크 삭제 → CSP `style-src 'self'`, `font-src 'self'`(`scripts/lib/security-headers.mjs`의 `FONT_CDN_SOURCE` 제거) | 외부 요청 0, CSP 단순, 버전이 저장소에 고정, 이용자 IP가 제3자로 가지 않음 | 저장소·배포 크기 증가(`미확인:` woff2 크기), 갱신을 직접 해야 함, OFL 조건(라이선스 동봉, 글꼴만 따로 판매 금지, 수정 시 이름 규칙 — `미확인:` 예약 글꼴 이름 지정 여부) 확인 |

- `font-display` 확인 방법: 개발자 도구 → Network → `SUIT-Variable.css` 응답 본문의 `@font-face`에 `font-display`가 있는지 본다(다른 출처 CSS라 스크립트로는 읽을 수 없다). 없으면 브라우저 기본(`auto` — 대개 짧은 시간 글자를 숨김). 자체 호스팅이면 `swap`을 직접 지정한다. 현재 값은 `미확인`(파일을 받지 않았음).
- 어느 안이든 바꾼 뒤 `npm run test:csp`(글꼴이 200으로 받아지는지·위반 0건)와 `npm run screenshots`로 확인한다.

### Google 로그인 화면의 표시 이름 (#1 관련)

- 확인(2026-11-26, 개발 프로젝트, Google 게시 상태 "테스트 중"): Google 계정 선택 화면에 앱 이름 대신 **`<project-ref>.supabase.co(으)로 이동`**이 표시됐다. 이용자는 서비스 이름이 아니라 낯선 Supabase 주소를 보게 된다.
- 운영 전에 검토할 것: 사용자 정의 도메인(로그인 콜백이 서비스 도메인 아래로 오게 하는 방식), Google 인증 플랫폼의 브랜딩(앱 이름·로고·승인된 도메인)과 프로덕션 게시.
- `미확인:` 어떤 설정으로 이 표시가 바뀌는지, Supabase 요금제·비용, Google 검수가 필요한지. 해결 방법은 아직 정하지 않았다 — 브랜드·도메인(#1)과 운영 이메일(#2)이 정해진 뒤 함께 정한다.
- 막히는 것: 운영 출시 때 로그인 화면의 신뢰도(피싱으로 오해할 수 있음). 개발·프리뷰에는 지장 없다.

## 2. 외부 설정 (사용자 수행)

순서와 화면별 값은 [DEPLOYMENT](./DEPLOYMENT.md)를 그대로 따른다.

**완료**

1. ~~Git 원격 저장소 준비(Cloudflare Pages Git 연동용)~~ **완료**: 공개 GitHub 저장소 `Minani99/HANPAN`, 브랜치 `main`(첫 커밋 `6f4b396`). Pages Git 연동 때 이 저장소를 고른다. 공개 저장소라 #11·#12 결정이 필요하다.
   - **CI**: `.github/workflows/ci.yml` — **첫 실행 성공**(2026-11-26, 커밋 `461fb9d` main push): 모든 단계 성공, 약 8분(예상 20분), actions v5 3개 정상·주석(annotation)·경고 없음. `main` push·`main` 대상 PR·수동 실행에서 돌고 비밀 값이 필요 없다. 개별 테스트 수·flaky 여부는 미확인 — README "CI", [TEST_PLAN §11](./TEST_PLAN.md#11-ci-첫-실행-결과-github-actions-2026-11-26).
2. ~~**개발용** Supabase 프로젝트 생성~~ **완료(2026-11-26)**: 무료 플랜, 서울 리전, 생성 화면 Data access 설정은 [DEPLOYMENT §3.1](./DEPLOYMENT.md#31-프로젝트-생성). 키는 publishable 형식.
3. ~~마이그레이션 적용(seed 금지)~~ **완료(2026-11-26)**: `npm run db:bundle` 묶음(9개, seed 없음)을 SQL Editor에서 한 번에 실행, 확인 SQL 전부 기대값 → [§3.2](./DEPLOYMENT.md#32-마이그레이션-적용)
4. ~~Auth URL~~ **완료(2026-11-26)**: Site URL `http://localhost:5173`, Redirect URLs 5173·4173·Pages 배포 주소(`https://<프로젝트>.pages.dev`)의 `/auth/callback`(정확한 주소 3개) → [§3.3](./DEPLOYMENT.md#33-auth-url-설정). 목록에 없는 주소에서 로그인하면 Site URL로 돌아가는 것을 확인했다. 브랜치 미리 보기 주소는 등록하지 않았다(필요하면 고정 별칭 — [§7.1](./DEPLOYMENT.md#71-자동-배포와-미리-보기-배포)).
5. ~~Google OAuth 클라이언트(개발 프로젝트 콜백) → Supabase Google provider~~ **완료(2026-11-26)**: 게시 상태 "테스트 중"(테스트 사용자만 로그인, 한도 100명) → [§4](./DEPLOYMENT.md#4-google-oauth). 계정 선택 화면 표시 문제는 결정 #1("Google 로그인 화면의 표시 이름").
6. ~~첫 로그인 후 관리자 지정~~ **완료(2026-11-26)**: 한 문장 SQL(부여 + 감사 기록)로 지정, SQL Editor의 RLS 경고는 오탐 → [§3.4](./DEPLOYMENT.md#34-최초-관리자-지정)
7. ~~로컬에서 첫 연결 확인~~ **1차 완료(2026-11-26)**: 계정 1개로 탐색·Google 로그인 왕복·최초 설정·모임 만들기·상세·내 모임·관리자 조회 3탭 확인 → [DEPLOYMENT §6.1](./DEPLOYMENT.md#61-첫-연결-확인-결과-2026-11-26-개발-프로젝트). 나머지는 아래 다음 순서 1.
8. ~~Cloudflare 프리뷰~~ **완료(2026-11-26, 개발용 공유 사이트 — 운영 출시 아님)**: Workers 및 Pages → "기존 Git 리포지토리 가져오기" → GitHub(GitHub 앱의 저장소 허용 목록에 HANPAN 추가 필요했음) → 프로덕션 분기 `main`, 빌드 `npm run build`, 출력 `dist`, 환경 변수 3개 = 개발 프로젝트(프로덕션·미리 보기 공통) → 배포 주소를 Redirect URLs에 추가 → 응답 헤더·SPA 폴백·배포 사이트 Google 로그인 확인 → [DEPLOYMENT §7](./DEPLOYMENT.md#7-cloudflare-pages-설정)·[§8](./DEPLOYMENT.md#8-첫-프리뷰-배포-확인). 남은 확인은 아래 3절. main push마다 자동 배포되고 CI와 독립이다(결정 #14).

**다음 순서**

0. **공간 연락처·지도(마이그레이션 11)·대전 권역(마이그레이션 12) 반영** — 끝난 일(운영자 확인):
   - ~~마이그레이션 11 적용 → push~~ **완료(2026-12-02)**: 개발 프로젝트 SQL Editor에서 적용 → 코드 main push(공유 사이트 배포) → 카카오맵 CSP 호스트를 고친 빌드(`7031f4f`)까지 배포 → [DEPLOYMENT §3.2.2](./DEPLOYMENT.md#322-마이그레이션-11-적용--push-순서-공간-연락처지도-2026-12-02).
   - ~~카카오맵 키 발급~~ **완료(2026-12-02)**: Kakao Developers 앱(앱 이름 = 서비스 이름, 개발용 표시 없음)의 JavaScript 키를 Pages 환경 변수 `VITE_KAKAO_MAP_JS_KEY`에 넣고 재배포. 공유 사이트 공간 상세에 지도·마커, 지도 SDK·타일 요청 200, CSP 위반·콘솔 오류 없음, 관리자 "주소로 좌표 찾기" 동작 → [DEPLOYMENT §5.1](./DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02).
   - ~~카페 정보 입력~~ **완료(2026-12-02~03)**: 관리자 공간 탭으로 보드게임 카페 12곳 등록·정리 — 사실 정보만(대표 전화·주소·좌표·장소 링크·정보 확인일), 지도 서비스의 사진·리뷰·영업시간 문구는 넣지 않음 → [DEPLOYMENT §8.1](./DEPLOYMENT.md#81-개발용-공유-사이트-운영-메모).
   - ~~마이그레이션 12 적용~~ **완료(2026-12-03)**: `npm run db:bundle -- --after 20261202000100` 묶음(파일 1개, begin/commit)을 SQL Editor에서 실행, 확인 SQL regions 10행·정렬 = 프론트 `REGIONS`·모두 활성 → [DEPLOYMENT §3.2.3](./DEPLOYMENT.md#323-마이그레이션-12-적용--push-순서-대전-권역-추가-2026-12-03).

   남은 일:
   1. **새 프론트(권역 10개) 커밋 → main push** → Pages 자동 배포 확인 → 공유 사이트에서 헤더 지역 선택·공간 찾기 권역 칩 10개, 관리자 공간 폼의 "포함 동네" 도움말([DEPLOYMENT §3.2.3](./DEPLOYMENT.md#323-마이그레이션-12-적용--push-순서-대전-권역-추가-2026-12-03) 5단계). 새 권역을 쓰는 공간·모임은 이 배포 뒤에만 만든다.
   2. 배포 직후 둔산·탄방에 들어가 있는 월평동 공간 1곳을 관리자 공간 탭에서 '월평·갈마'로 옮긴다. 앞으로 넣는 공간도 [OPERATIONS §4.1](./OPERATIONS.md#41-권역-고르는-기준-2026-12-03) 권역 기준으로.
   3. [DEPLOYMENT §5.1](./DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02) 체크리스트의 남은 항목: 로컬 `npm run dev` 지도, SDK 로더 요청 1번·다른 화면 카카오 요청 0건, 마커 클릭 시 위반, 좌표 찾기의 결과 여럿·없음 문구, 미등록 도메인, 화면 높이, 스크린리더, 쿼터, 지도 스크린샷.
   4. 업주 수정·삭제 요청 창구(운영 이메일, 결정 #2)가 정해지면 운영정책의 "확정 전"을 고친다.
0-1. **후기·평점 반영**(2026-11-30 코드 — 운영자 전달로는 개발 프로젝트에 마이그레이션 10 적용 완료, 아래 4는 남음): **개발 프로젝트에 새 마이그레이션 적용 → 그다음 push(자동 배포)** 순서를 지킨다 — 코드가 먼저 배포되면 게임 페이지·관리자 후기/게임 탭이 오류가 난다. 절차·확인 SQL은 [DEPLOYMENT §3.2.1](./DEPLOYMENT.md#321-새-마이그레이션-적용--push자동-배포-순서-마이그레이션-10-2026-11-30).
   1. `npm run db:bundle -- --after 20261124000900` → `supabase/.bundle/migrations-after-20261124000900.sql`(파일 1개: `20261130000100_meeting_reviews.sql`, begin/commit으로 감쌈)
   2. 개발 프로젝트 SQL Editor에서 실행 → 확인 SQL 전부 기대값인지
   3. 커밋 → main push → Pages 자동 배포 확인
   4. 관리자 게임 탭에서 게임 등록 → 모임 만들기 게임 선택 → 모임이 끝난 뒤 두 번째 계정으로 후기 작성 → 게임 페이지 반영·모임장 칭찬 → 관리자 숨김(아래 1번 두 번째 계정 흐름과 함께)
1. **두 번째 계정 흐름**(개발 프로젝트): 두 번째 Google 계정을 테스트 사용자로 추가([§4](./DEPLOYMENT.md#4-google-oauth)) → 참가 신청(자동 확정·승인제·대기)·신청 취소 → 모임장 승인·거절·출석 → 신고 접수 → 관리자 신고 처리·모임 숨김·계정 제한·카테고리 활성 전환(공간 저장은 2026-12-02~03 확인) → 로그아웃·다른 탭 로그아웃·returnTo 복귀 → 프로필 수정 → 확인용 모임 취소. 같은 때 PostgREST 오류 응답 모양 curl([§6](./DEPLOYMENT.md#6-첫-연결-확인-순서-개발용-프로젝트에서-먼저) 8단계)과 `npm run build && npm run preview`(4173) 흐름도 확인한다. 탈퇴 요청은 되돌릴 수 없으니 버려도 되는 계정으로. 결과는 [TEST_PLAN §4.2](./TEST_PLAN.md#42-실서버-수동-확인-기록-개발용-supabase)·CHANGELOG에 기록.
2. **동시 신청 경쟁 테스트**(race-test, 개발 프로젝트에서만) → [TEST_PLAN §4.1](./TEST_PLAN.md#41-동시-신청-경쟁-테스트-실행-절차-개발용-supabase). 직접 연결 문자열이 필요하다(셸 변수로만).
3. **백업 절차 1회 시험**(개발 프로젝트에 `pg_dump` → `pg_restore`) → [OPERATIONS §8](./OPERATIONS.md#8-백업)
4. **공유 전 체크**(친구에게 공유용 사이트를 알리기 전): 체험자 Google 이메일을 테스트 사용자에 추가, 실제 모임 정보 입력(공간 12곳은 2026-12-02~03 입력), 알림 기능이 없다고 안내, 개인정보처리방침이 초안임을 알림 → [DEPLOYMENT §8.1](./DEPLOYMENT.md#81-개발용-공유-사이트-운영-메모)
5. ~~(선택) Kakao 로그인~~ **완료(2026-12-04, 개발 프로젝트·공유 사이트 — 사람이 실제로 확인)**: 카카오맵용 앱에서 카카오 로그인 ON·리다이렉트 URI → 개인 개발자 비즈 앱 전환(Supabase가 이메일을 항상 요청) → 동의항목 → Supabase Kakao provider → Pages `VITE_AUTH_KAKAO_ENABLED=true` 재배포 → 로그인 성공(Auth 로그) — [DEPLOYMENT §5](./DEPLOYMENT.md#5-kakao-oauth-선택). 남은 확인: 이메일 비동의 가입, 두 번째 카카오 계정, 같은 이메일의 Google 계정과 연결 여부, 앱 화면 흐름 세부, 아이폰 홈 화면 앱에서 로그인. 운영 프로젝트에는 출시 때 따로 설정한다.
6. **알파·베타 테스트** → [BETA_TEST](./BETA_TEST.md). 앱 쪽 준비는 끝났다(2026-12-07 — 마이·오류 화면의 앱 버전 표시, 의견 보내기 링크, 링크 미리보기). 순서: 결정 #16~#18 → BETA_TEST §2 시작 전 체크(개발 DB의 "[테스트]" 모임 정리, 테스터 로그인 준비, Pages에 `VITE_FEEDBACK_URL`·`VITE_SITE_URL`을 넣고 **재배포**, 정책 초안 안내, 관리자 계정 확인) → 위 1번 두 번째 계정 흐름을 BETA_TEST §4 시나리오로 확인 → 알파(지인 몇 명) → 베타(모집한 테스터) → BETA_TEST §6 종료 기준.
7. (선택) **안드로이드 Play 스토어 앱** → [APP_RELEASE](./APP_RELEASE.md). 앱 쪽 준비는 끝났다(빌드가 `TWA_*` 환경 변수로 `/.well-known/assetlinks.json`을 만듦, 매니페스트 바로가기). 순서: 결정 #1(도메인)·#15 → Play 개발자 계정(유료) → PWABuilder 또는 Bubblewrap으로 앱 만들기·서명 키 보관 → Pages Production에 `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS` → 재배포 → `curl`로 연결 파일 확인 → 내부 테스트 → 비공개 테스트(베타와 함께) → 프로덕션. 아이폰 App Store는 나중(APP_RELEASE §3).

## 3. 첫 프리뷰 배포 확인

[DEPLOYMENT §8](./DEPLOYMENT.md#8-첫-프리뷰-배포-확인)의 체크리스트 — **2026-11-26 첫 배포(개발용 공유 사이트)에서 확인한 결과**:

- [ ] 빌드 로그: 첫 빌드 성공(`NODE_VERSION` 없이). `미확인:` 로그의 Node 버전(`.nvmrc` 24.18.0 적용 여부). `_headers` 생성 줄·`_redirects` 경고 유무는 기록 없음
- [x] SPA 딥링크: `/meetings/<id>`·`/admin` 직접 요청 200 `text/html`(`_redirects` 없이 폴백 동작). `/venues/<id>`, 새로고침 화면, 없는 경로 → 앱 404 화면은 기록 없음
- [x] `curl -I`로 보안 헤더 7종·CSP connect-src(`'self'` + 개발 프로젝트 origin)·`/assets/*` 캐시 헤더(`public, max-age=31536000, immutable`), 배포 번들 seed 마커 0건
- [ ] 브라우저 콘솔: 홈·Google 로그인 왕복·내 모임에서 CSP 위반·오류 0건. 상세·모임 만들기·관리자 화면, SUIT 글꼴 로드는 기록 없음
- [x] 배포 주소의 `/auth/callback` 복귀(Redirect URLs에 추가한 뒤 — 추가 전에는 Site URL로 돌아감)

## 4. 운영 배포

1. 1번 결정 중 출시를 막는 항목(#1 도메인 — 또는 `pages.dev`로 시작, #2 운영 이메일, #3 정책 검토) 처리.
2. **운영** Supabase 프로젝트를 2번과 같은 순서로 준비(생성 화면 Data access는 개발 프로젝트와 같게, Redirect URLs는 정확한 주소만, seed 금지), 운영 Google OAuth 클라이언트(프로덕션 게시 — 테스트 상태로는 테스트 사용자만 로그인, 계정 선택 화면 표시 이름은 결정 #1).
3. Pages Production 환경 변수를 운영 프로젝트로 **바꾼다**(프리뷰와 섞이지 않게). 2026-11-26 현재는 프로덕션·미리 보기 모두 개발 프로젝트를 가리킨다(개발용 공유 사이트 — [DEPLOYMENT §7](./DEPLOYMENT.md#7-cloudflare-pages-설정)). Preview는 개발 프로젝트로 따로 둔다.
4. 자동 배포·CI 연결 방식(결정 #14)을 정하고, [DEPLOYMENT §11 배포 전 체크리스트](./DEPLOYMENT.md#11-배포-전-체크리스트) 전부 체크 → **사용자 승인**.
5. 운영 배포(Production 환경 변수 변경 후 재배포) → [§9 배포 직후 스모크](./DEPLOYMENT.md#9-배포-직후-스모크-체크리스트-운영) → 문제 시 [§10 롤백](./DEPLOYMENT.md#10-롤백).
6. 사용자 정의 도메인 연결 시 Supabase Site URL·Redirect URLs, Google 승인된 도메인 갱신, HSTS 정책 결정.
7. 출시 후: 주 1회 [OPERATIONS §7](./OPERATIONS.md#7-모니터링-최소안) 점검, 정기 백업([§8](./OPERATIONS.md#8-백업)), 분기 관리자 목록 확인.

## 5. 개발 쪽 남은 일 (실제 연결 후)

0. 공간 연락처·지도(마이그레이션 11) 실서버 확인 — **확인됨(2026-12-02~03, 운영자 확인)**: 관리자 공간 등록·수정(`table().insert/update`)에 새 컬럼이 저장된다(공간 12곳). 공간 상세에 지도가 뜨므로 공개 응답에 좌표가 온다. 카카오맵은 CSP를 `kakaocdn.net` 호스트로 고친 빌드(`7031f4f`)를 배포한 뒤 지도·마커, 지도 SDK·타일 200, CSP 위반·콘솔 오류 없음, 주소로 좌표 찾기를 확인했다(처음 넣은 `daumcdn.net` 때문에 첫 배포에서는 주소 검색이 막혔음). **남은 것**: 제약 위반 메시지의 제약 이름(`venues_phone_format` 등)이 어댑터 매핑대로 칸 오류가 되는지, 공개 RPC 응답의 새 키·비공개 공간 `null`을 직접 호출로 확인, DEPLOYMENT §5.1 체크리스트의 나머지(마커 클릭·좌표 찾기 결과 여럿/없음 문구·미등록 도메인·다른 화면 카카오 요청 0건 등).
0-1. 후기·평점(마이그레이션 10) 실서버 확인: publishable 키로 `meeting_reviews` 직접 조회 거부, 공개 RPC 응답에 작성자 id 없음, `games` 직접 insert/update(관리자)의 응답·제약 오류 메시지(`games_name_lower_key` → 이름 중복 문구, `games_players_order` 등)가 어댑터 매핑과 맞는지, `REVIEW_NOT_ELIGIBLE` 오류의 `details`가 detail로 오는지.
1. 실제 Supabase에서 PostgREST 오류 응답·`table().insert/update` 응답(`Prefer: return=representation`)·제약 오류 메시지 형식 확인 → 다르면 `src/data/supabase/errors.ts`·어댑터 수정(`BLOCKED:` — 개발 프로젝트는 준비됨, 위 2절 다음 순서 1에서 확인). 인자 직렬화와 응답 모양은 화면에서 부른 RPC(목록·상세·생성·내 모임·최초 설정·관리자 조회 3종)에서 정상이었다(2026-11-26).
2. 마이그레이션 6의 `drop function` 후 PostgREST 스키마 캐시 갱신: 새 프로젝트에 한 번에 적용하면 해당 없음(2026-11-26 개발 프로젝트). 기존 프로젝트에 추가 적용할 때는 `미확인:`. 관리자 테이블 감사 트리거 실행 역할 확인(`미확인:` — 공간 저장을 확인할 때 함께).
3. 스크린리더(VoiceOver/NVDA)·실기기 Safari 점검(`미확인:` 장비).
4. 1번 #5·#6·#8 결정에 따른 수정(토큰·글꼴).
