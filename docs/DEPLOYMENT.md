# 배포·설정 가이드 (Supabase + Cloudflare Pages)

상태: 마이그레이션 14 적용 순서 추가 (2026-12-29 — §3.2.5, **적용 전**). 이전: 배포 직후 주의 추가 (2026-12-22 — 자산이 HTML로 응답·캐시된 사고와 확인 방법 §7.2, `/assets/*` 캐시 헤더 기대값 §8·§9). 이전: 앱 안 의견 보내기 (2026-12-22 — 마이그레이션 13 적용 → push 순서와 확인 SQL §3.2.4, `VITE_FEEDBACK_URL`은 이제 의견 보내기 대화상자 아래 "다른 테스터와 이야기하기(외부)" 링크 §2. 개발 프로젝트에는 아직 적용 전). 이전: 베타·앱 출시 준비 (2026-12-07 — §2에 `VITE_FEEDBACK_URL`(의견 보내기 링크)·`TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`(안드로이드 앱 연결 파일, 빌드 전용)과 `VITE_SITE_URL`의 링크 미리보기 용도 추가. 값은 아직 넣지 않았다 — 절차는 [BETA_TEST](./BETA_TEST.md)·[APP_RELEASE](./APP_RELEASE.md)). 이전: 카카오 로그인 켬 (2026-12-04 — 개발 프로젝트·공유 사이트, 실제 설정 순서와 함정 §5, Pages `VITE_AUTH_KAKAO_ENABLED=true` §2·§7). 이전: 개발 프로젝트 적용 결과 반영 (2026-12-03 — 마이그레이션 11(2026-12-02)·12(2026-12-03) 적용 결과 §3.2.2·§3.2.3, 카카오맵 키 설정·고친 CSP 빌드 확인 §5.1, 관리자 화면으로 공간 12곳 입력 §8.1). 이전: 대전 권역 추가 (2026-12-03 — 마이그레이션 12 적용 → push 순서와 확인 SQL §3.2.3, 권역 추가는 DB 행 먼저·새 코드 사용은 프론트 배포 뒤). 이전: 공간 연락처·지도 추가 (2026-12-02 — 마이그레이션 11 적용 → push 순서와 확인 SQL §3.2.2, 카카오맵 JavaScript 키 설정 순서·실제 키 확인 체크리스트 §5.1, 환경 변수 `VITE_KAKAO_MAP_JS_KEY` §2·§7). 이전: 모임 후기·평점 마이그레이션 적용 절차 추가 (2026-11-30 — `db:bundle --after`, 마이그레이션 10 적용 → push 순서와 확인 SQL, §3.2·§3.2.1). 이전: Cloudflare Pages 첫 배포 반영 (2026-11-26 — 개발용 Supabase에 연결된 공유용 사이트를 Pages에 배포(운영 출시 아님): 실제 연결 순서·빌드 설정·환경 변수(§7), 자동 배포 주의(§7.1), 배포 직후 확인 결과(§8), 공유용 사이트 메모(§8.1), Redirect URL 동작 확인(§3.3)). 이전: 개발 프로젝트 첫 연결 반영(2026-11-26 — 개발용 Supabase 프로젝트 생성, 마이그레이션 1~9 적용, Auth URL, Google OAuth(테스트 상태), 최초 관리자 지정, 로컬 개발 서버에서 핵심 흐름 일부 확인(§6.1)), Phase 5 정리(2026-11-25 — 보안 헤더 빌드 생성, SPA 폴백 방식 변경(`_redirects` 삭제), `.nvmrc`, 빌드 검증, 스모크·롤백 절차). 운영 Supabase·운영 배포는 `BLOCKED:`(운영 프로젝트의 Kakao provider도 그때 따로 설정)

> **현재 상태(2026-11-26, 2026-12-04 갱신):** **개발용** Supabase 프로젝트와 Google OAuth 클라이언트(게시 상태 "테스트 중")를 만들고, 로컬 개발 서버(`.env.local`)에서 로그인 왕복과 핵심 흐름 일부를 확인했다(§6.1). 같은 날 **개발용 Supabase에 연결된 공유·체험용 사이트**를 Cloudflare Pages에 배포했다(§7·§8). **운영 출시가 아니다**(§8.1). 2026-12-02~03에는 개발 프로젝트에 마이그레이션 11·12를 적용하고(§3.2.2·§3.2.3), Kakao Developers 앱의 카카오맵 JavaScript 키를 Pages에 넣어 공유 사이트에서 지도와 주소 검색을 확인했다(§5.1). 2026-12-04에는 개발 프로젝트에 Kakao provider를 켜고 공유 사이트에서 카카오 로그인에 성공했다(§5 — Supabase Auth 로그로 확인). 두 번째 계정이 필요한 흐름·동시 신청 경쟁은 아직 확인하지 않았다. **운영** Supabase 프로젝트와 운영 도메인은 아직 없다(`BLOCKED:`).
> 아래 외부 콘솔 단계는 모두 **사용자가 직접** 수행한다. 실제 운영 배포는 사용자 승인 후에만 한다.
> 앱 쪽 준비는 끝났다: env 2개(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)를 넣으면 Supabase 어댑터가 동작하고(개발 프로젝트에서 확인), `npm run build`가 환경에 맞는 보안 헤더(`dist/_headers`)를 만든다. Cloudflare Pages가 이 헤더를 응답에 그대로 붙이는 것도 첫 배포에서 확인했다(§8).
> 콘솔 메뉴 이름과 위치는 각 서비스가 바꿀 수 있다. 화면이 다르면 각 서비스 공식 문서를 기준으로 한다. 이 문서에서 `미확인:`으로 표시한 것은 실제 화면·배포에서 확인해야 한다.

관련 문서: [ARCHITECTURE §11](./ARCHITECTURE.md#11-환경-변수) · [SECURITY](./SECURITY.md) · [DB_SCHEMA](./DB_SCHEMA.md) · [OPERATIONS](./OPERATIONS.md)(백업·장애 대응) · [NEXT_STEPS](./NEXT_STEPS.md)(출시 체크리스트) · [BETA_TEST](./BETA_TEST.md)(알파·베타 테스트) · [APP_RELEASE](./APP_RELEASE.md)(안드로이드·아이폰 앱)

## 0. 한눈에 보는 순서

| # | 단계 | 상태 |
|---|---|---|
| 1 | 준비물 확인(§1)과 환경 변수 값 정리(§2) | 개발 프로젝트 값은 정리함(로컬 `.env.local`, Pages 환경 변수 — §7). 운영 값은 `BLOCKED:` |
| 2 | Supabase: 개발용 프로젝트 → 마이그레이션 → Auth URL → (첫 로그인 후) 관리자 지정(§3) | **개발 프로젝트 완료(2026-11-26)** |
| 3 | Google OAuth(§4), 필요하면 Kakao(§5) | **Google 완료(2026-11-26, 개발 프로젝트·테스트 상태)**. **Kakao 완료(2026-12-04, 개발 프로젝트 — 비즈 앱 전환·동의항목·provider, 공유 사이트 로그인 성공 — §5)**. 카카오맵 JavaScript 키는 2026-12-02 설정(§5.1) |
| 4 | 로컬에서 개발용 프로젝트로 첫 연결 확인 + 동시 신청 경쟁 테스트(§6) | **일부 완료(2026-11-26, §6.1)**. 두 번째 계정 흐름·오류 응답 모양·`npm run preview`·동시 신청 경쟁은 미실행 |
| 5 | Cloudflare Pages 프로젝트·빌드 설정·환경 변수(§7) → 프리뷰 배포 확인(§8) | **개발용 공유 배포 완료(2026-11-26)**: Git 연동·main 자동 배포, 환경 변수 = 개발 프로젝트(§7), 응답 헤더·SPA 폴백·배포 사이트 Google 로그인 확인(§8). 빌드 로그의 Node 버전 등 일부 `미확인:`. 운영 출시 아님(§8.1) |
| 6 | 운영 Supabase 프로젝트를 같은 순서로 준비 → 운영 배포(사용자 승인) → 배포 직후 스모크(§9) | `BLOCKED:`. Pages Production 환경 변수는 지금 개발 프로젝트를 가리킨다 — 운영 출시 때 바꾼다(§7) |
| 7 | 문제가 생기면 롤백(§10). 백업·장애 대응은 [OPERATIONS §8~§9](./OPERATIONS.md#8-백업) | 백업 절차 시험 미실행 |

## 1. 준비물

| 항목 | 상태 |
|---|---|
| Supabase 계정·프로젝트(운영용 1, 개발·프리뷰용 1 권장) | **개발용 1개 생성**(2026-11-26, 무료 플랜, 리전 Northeast Asia (Seoul) `ap-northeast-2`). 운영용은 `BLOCKED:` 미생성. `미확인:` 무료 플랜 프로젝트 수·비활성 일시중지 정책 |
| Google Cloud 프로젝트(OAuth 클라이언트) | **개발용 생성**(2026-11-26, 게시 상태 "테스트 중" — §4). 운영용은 `BLOCKED:`(앱 이름·지원 이메일 미정 — [NEXT_STEPS #1·#2](./NEXT_STEPS.md#1-사용자-결정-필요)) |
| Kakao Developers 앱(선택) | **생성**(2026-12-02, 앱 이름 = 서비스 이름 — 개발용 표시 없음). 카카오맵(공간 상세 지도·관리자 좌표 찾기)용 JavaScript 키를 Pages 환경 변수에 넣었다(§5.1·§7). 카카오 로그인은 2026-12-04 켬: 카카오 로그인 ON·리다이렉트 URI(Supabase 콜백), 개인 개발자 비즈 앱 전환, 동의항목(닉네임 필수·프로필 사진·이메일 선택), 개발 프로젝트 Kakao provider 켬(§5) |
| Git 원격 저장소(Cloudflare Pages Git 연동 시) | 준비됨: 공개 GitHub 저장소 `Minani99/HANPAN`, 프로덕션 브랜치 `main`. CI 워크플로(`.github/workflows/ci.yml`) 첫 실행 성공(2026-11-26, 커밋 `461fb9d` main push, 약 8분 — README "CI"). Cloudflare Pages가 이 저장소에 연동됨(§7) |
| Cloudflare 계정 | **준비됨**(2026-11-26). Pages 프로젝트 `hanpan`(Git 연동 — §7) |
| 운영 도메인 | `BLOCKED:` 브랜드·도메인 미정. 그 전에는 `<프로젝트>.pages.dev` 사용(2026-11-26 공유용 사이트가 이 주소 — §7) |
| 운영 이메일(OAuth 동의 화면 지원 이메일, 문의 창구) | `BLOCKED:` |

## 2. 환경 변수

| 이름 | 필수 | 공개/비밀 | 운영(Production) 값 출처 | 프리뷰(Preview) 값 출처 |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | 운영 필수 | 공개(번들·CSP 헤더에 들어감) | 운영 Supabase 프로젝트 → Project Settings → API의 Project URL (`https://<ref>.supabase.co`, 경로 없이) | **개발용** Supabase 프로젝트의 Project URL |
| `VITE_SUPABASE_ANON_KEY` | 운영 필수 | 공개(번들에 들어감 — RLS가 보호 경계) | 운영 프로젝트의 publishable 키(`sb_publishable_…` — §3.1. 레거시 anon 키도 받지만 은퇴 예정) | 개발용 프로젝트의 publishable 키 |
| `VITE_AUTH_KAKAO_ENABLED` | 선택(기본 꺼짐) | 공개 | Kakao provider 설정을 끝낸 운영 프로젝트면 `true` | 개발용 프로젝트 설정에 맞춤 |
| `VITE_SITE_URL` | 선택 | 공개 | 운영 주소(모임 공유 링크용. OAuth와 무관). **https origin(경로 없이)이면 링크 미리보기 `og:image`를 절대 주소로 만들고 `og:url`을 넣는다**(2026-12-07). 비우거나 http면 그림 주소가 상대 주소로 남아 메신저 미리보기에 그림이 안 나올 수 있다(빌드는 계속, 로그 한 줄) | 비움(현재 주소 사용) 또는 프리뷰 주소 |
| `VITE_KAKAO_MAP_JS_KEY` | 선택(비우면 지도 없음 — 주소·외부 지도 링크만) | 공개(번들에 들어감 — 등록한 사이트 도메인에서만 동작, CSP에 카카오 출처가 추가됨) | Kakao Developers 앱의 **JavaScript 키**(§5.1). REST API 키·Admin 키는 절대 넣지 않는다 | 같은 키(미리 보기 주소를 플랫폼 Web 사이트 도메인에 등록해야 지도가 뜬다) 또는 비움 |
| `VITE_FEEDBACK_URL` | 선택(비우면 링크 없음) | 공개(번들에 들어감) | 테스터끼리 이야기하는 외부 공간 주소(단체 대화방·게시판 등, **https만**). 있으면 앱 안 "의견 보내기" 대화상자 아래에 "다른 테스터와 이야기하기(외부)" 링크(새 창). **의견 자체는 앱 안에서 DB에 저장되므로 이 값과 무관하다**(2026-12-22 — 마이그레이션 13, 이전의 마이·푸터 외부 링크는 앱 안 버튼으로 바뀜) — [BETA_TEST §2](./BETA_TEST.md#2-시작-전-체크-운영자) | 같은 값 또는 비움 |
| `TWA_PACKAGE_NAME` | 선택(안드로이드 앱을 낼 때만) | 비밀 아님(스토어에 공개되는 값). **빌드 전용** — `VITE_`가 아니라 번들에 들어가지 않는다 | 안드로이드 앱 패키지 이름 `kr.hanpan.app`(2026-12-22 결정 — 스토어에 공개되는 값). `TWA_SHA256_FINGERPRINTS`와 **함께** 넣으면 빌드가 `/.well-known/assetlinks.json`을 만든다 — [APP_RELEASE §2.4](./APP_RELEASE.md#24-사이트에-연결-파일-올리기-설정만으로) | 비움(앱은 운영 도메인만 연다) |
| `TWA_SHA256_FINGERPRINTS` | 선택(위와 함께) | 비밀 아님(연결 파일로 공개됨). 그래도 **저장소·문서에는 적지 않는다** | Play Console의 앱 서명 키 인증서 SHA-256 지문(`AA:BB:…` 32바이트). 직접 설치 시험용 업로드 키 지문은 쉼표로 더한다 | 비움 |
| `NODE_VERSION` | 선택 | 비밀 아님 | 보통 비움(`.nvmrc`의 `24.18.0`을 씀). `.nvmrc`를 못 읽는 빌드 이미지면 `24.18.0` | 같음 |

- **프리뷰 배포에는 개발용 Supabase 프로젝트를 쓴다.** 프리뷰에서 운영 DB에 테스트 모임·신고가 쌓이거나 운영 사용자 데이터가 노출되지 않게 한다. 프리뷰 env를 비우면 앱은 빈 상태(`unconfigured`)로 뜨고 로그인할 수 없다.
- **2026-11-26 현재 Pages 환경 변수**(개발용 공유 사이트 — §7): 개발 프로젝트 값 3개(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`(publishable), `VITE_AUTH_KAKAO_ENABLED=false`)를 넣었고, 생성 화면 설명에 따르면 프로덕션·미리 보기 환경 모두에 적용된다. `VITE_AUTH_KAKAO_ENABLED`는 2026-12-04 `true`로 저장하고 재배포했다(§5 7단계). 그래서 지금은 위 표의 운영(Production) 열과 달리 **main 배포도 개발 프로젝트**를 쓴다. 운영 출시 때 Production 값을 운영 프로젝트로 바꾼다(§11).
- **Pages 빌드는 항상 운영 모드(`vite build`, mode=production)다.** mock(개발용 예시 데이터)은 `npm run dev`·`--mode e2e`에서만 동적 import 되므로 Pages 빌드에는 들어갈 수 없다(`npm run check:seed`가 seed 흔적을 찾으면 실패). 프리뷰에서 예시 데이터를 보여 주는 방법은 없다.
- service role/secret 키, DB 비밀번호, OAuth client secret은 **어떤 환경 변수에도 넣지 않는다.** 넣으면 키 가드가 빌드를 멈춘다(이름에 `SERVICE_ROLE`이 들어간 `VITE_` 변수, service_role JWT, `sb_secret_` 키 — `npm run check:builds`로 확인).
- 카카오 REST API 키·Admin 키·Client Secret도 `VITE_` 변수에 넣지 않는다. 이름에 `KAKAO`와 `REST`·`ADMIN`·`SECRET`이 함께 든 `VITE_` 변수(예: `VITE_KAKAO_REST_API_KEY`)가 있으면 빌드가 멈춘다. 다만 키 값의 모양은 JavaScript 키와 같아서, REST 키를 `VITE_KAKAO_MAP_JS_KEY`에 넣는 실수는 가드가 막지 못한다 — §5.1 2단계에서 **JavaScript 키**인지 꼭 확인한다.
- `VITE_KAKAO_MAP_JS_KEY` 형식(영문·숫자·`_`·`-`, 128자 이하)이 틀리면 `npm run build`가 실패한다(보안 헤더 생성 단계). 값이 있으면 CSP에 카카오 출처가 더해진다([SECURITY §7.1](./SECURITY.md#71-카카오맵-sdk와-csp-2026-12-02)).
- `VITE_SUPABASE_URL`이 https가 아니거나 경로·이상한 문자가 있으면 `npm run build`가 실패한다(보안 헤더 생성 단계 — [SECURITY §7](./SECURITY.md#7-보안-헤더와-csp)).
- `VITE_FEEDBACK_URL`에 값이 있는데 https 주소가 아니면(`javascript:`·`http:`·공백·사용자 정보 등) `npm run build`가 실패한다(vite build 단계, 값은 출력하지 않음). 개발 서버는 경고만 하고 링크를 숨긴다.
- `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`는 둘 다 비우거나 둘 다 넣는다. 하나만 있거나 형식이 틀리면 `npm run build`가 실패한다(vite build 단계). 둘 다 있으면 `dist/.well-known/assetlinks.json`과 그 경로의 `_headers` 규칙(`Content-Type: application/json`, 1시간 캐시)이 생긴다. Production에만 넣는다([APP_RELEASE §2.4](./APP_RELEASE.md#24-사이트에-연결-파일-올리기-설정만으로)). `미확인:` Pages가 `.well-known` 폴더를 그대로 응답하는지(배포 후 `curl`로 확인).
- 앱 정보의 빌드 표시(커밋 앞 7자리)는 Pages가 빌드 때 주는 `CF_PAGES_COMMIT_SHA`를 쓴다(따로 넣을 환경 변수 없음 — 없으면 `git` 또는 `local`). `미확인:` 실제 Pages 빌드에서 이 값이 들어오는지(배포 후 마이 → 앱 정보로 확인).
- `VITE_` 값은 빌드할 때 번들과 `_headers`에 들어간다(`TWA_*`는 빌드 결과 파일에). 값을 바꾸면 **재배포**해야 한다.
- Pages 환경 변수에 `NODE_ENV=production`을 넣지 않는다. npm이 devDependencies(TypeScript·Vite 등 빌드 도구)를 설치하지 않아 빌드가 실패한다.
- 로컬: `.env.example`을 `.env.local`로 복사해 두 값만 넣는다(Git 제외 파일). `.env.example`에는 `VITE_SITE_URL=http://localhost:5173`도 들어 있어 복사하면 그 값도 쓰인다.
- `.env.local`이 있으면 `npm run dev`는 **실제 Supabase(그 프로젝트)**로 동작한다. 예시 데이터·개발용 테스트 계정이 필요하면 `npm run dev:e2e`(항상 mock)를 쓴다.
- `.env.local`은 단위 테스트(`npm run test`, Vitest)에도 읽힌다. CI에는 이 파일이 없으므로 `VITE_` 값에 따라 결과가 바뀌는 테스트는 `vi.stubEnv`로 값을 고정한다([TEST_PLAN §1](./TEST_PLAN.md#1-테스트-레벨과-명령)).

## 3. Supabase 설정

개발용 프로젝트에서 먼저 끝까지 해 보고, 운영 프로젝트는 같은 순서로 다시 한다.

### 3.1 프로젝트 생성

1. Supabase 대시보드에서 새 프로젝트 생성. 리전은 서울 — 2026-11-26 개발 프로젝트 생성 화면에 **Northeast Asia (Seoul) `ap-northeast-2`**가 있었고 그것을 골랐다(무료 플랜).
2. 생성 화면의 **Data access** 설정(2026-11-26 개발 프로젝트에서 쓴 값. 운영 프로젝트도 같은 값 권장):

   | 항목 | 값 | 이유 |
   |---|---|---|
   | Enable Data API | **켬** | 앱은 Data API(PostgREST)로 RPC·기준 데이터를 부른다 |
   | Grant API access to new tables automatically | **끔** | 마이그레이션이 권한을 직접 정한다(일괄 revoke 후 필요한 것만 grant) |
   | Enable RLS on new tables automatically | **끔** | 마이그레이션이 모든 테이블에 RLS를 직접 켠다 |

   이 상태에서 마이그레이션이 정상 동작했다(§3.2 확인 SQL 결과 기대값 그대로). `미확인:` 두 자동 옵션을 켠 채 만든 프로젝트에서의 결과 — 켰다면 §3.2 확인 SQL로 권한·RLS를 반드시 다시 본다. 화면 문구·위치는 바뀔 수 있다.
3. DB 비밀번호는 비밀번호 관리자에 보관한다. 저장소·채팅에 붙이지 않는다.
4. Project Settings → API(키 메뉴 이름은 바뀔 수 있음)에서 **Project URL**과 **공개용 키**를 확인한다.
   - 2026-11-26 새 프로젝트의 키 형식: **`sb_publishable_…`(공개)**와 **`sb_secret_…`(비밀)**. publishable 키를 `VITE_SUPABASE_ANON_KEY`에 넣어 앱이 정상 동작했다(키 가드가 막지 않음 — [SECURITY §4](./SECURITY.md#4-비밀키-관리)).
   - 대시보드에 "Legacy API keys will be retired in early 2027" 안내가 있었다. 레거시 anon/service_role(JWT) 키 대신 publishable 키를 쓴다.
   - secret 키는 복사해 두지 않는다. `VITE_` 변수에 넣으면 키 가드가 빌드를 멈춘다(§2).
5. API 설정에서 최대 반환 행 수를 낮게(예: 100) 조정할지 검토한다([SECURITY §10](./SECURITY.md#10-레이트-리밋과-부하)).
6. 운영자 계정에 2단계 인증을 켠다.

### 3.2 마이그레이션 적용

두 방법 중 하나로 통일한다. 섞어 쓰면 적용 이력이 어긋난다. **`supabase/seed.sql`(개발용 예시 데이터)은 운영 프로젝트에서 절대 실행하지 않는다.**

**A. SQL Editor(도구 설치 불필요, 권장)**
1. 빈 프로젝트에 처음 적용할 때: `npm run db:bundle` → `supabase/.bundle/all-migrations.sql`(Git 제외)을 열어 전체를 SQL Editor에 붙여 넣고 실행한다. 마이그레이션 파일(`supabase/migrations/*.sql`, 현재 13개)을 파일명 순서로 이어 붙인 것이며 seed는 들어 있지 않다(DB 테스트 `bundle.test.ts`가 빈 DB에 한 번에 적용되는지 확인).
   - **2026-11-26 개발 프로젝트**: 이 묶음(9개, seed 없음)을 SQL Editor에서 한 번에 실행해 성공했다. 아래 확인 SQL 결과도 모두 기대값이었다.
   - 실무 팁: Claude 데스크톱 앱의 내장 브라우저에서는 SQL Editor에 붙여 넣기가 되지 않았다. 일반 브라우저에서 대시보드를 열어 붙여 넣고 실행했다.
2. 이미 적용한 프로젝트에 새 마이그레이션이 추가됐을 때: 묶음 전체를 다시 실행하지 말고(테이블 생성 등이 실패한다) **새 파일만** 파일명 순서대로 실행한다. 마지막으로 적용한 파일의 타임스탬프를 주면 그 뒤 파일만 묶어 준다(2026-11-30 추가):
   ```bash
   npm run db:bundle -- --after 20261124000900
   # → supabase/.bundle/migrations-after-20261124000900.sql (Git 제외)
   ```
   - 그 타임스탬프보다 **뒤의** 파일만 들어가고(포함 파일 목록이 맨 위 주석과 콘솔에 나온다), 전체를 `begin; … commit;`으로 감싼다 — 중간에 실패하면 모두 되돌아간다. 새 마이그레이션들을 마이그레이션 1~9 뒤에 한 트랜잭션으로 적용해도 성공하는지는 DB 테스트(`supabase/tests/bundle.test.ts`)가 확인한다(새 enum 값을 같은 트랜잭션에서 쓰는 등의 문제 없음).
   - 타임스탬프 형식이 틀리면(14자리 아님) 실패하고, 그 뒤 파일이 없으면 "이후의 마이그레이션 파일이 없습니다"로 실패한다. 그 타임스탬프의 파일이 없으면 경고만 낸다.
   - 출력 경로를 직접 주려면 `node scripts/bundle-migrations.mjs --after 20261124000900 <경로>`. 예: Phase 3까지(5개) 적용한 프로젝트는 `20261124000600_venues_read.sql` → `20261124000700_admin_tools.sql` → `20261124000800_nickname_rules_v2.sql` → `20261124000900_admin_requires_active.sql`, Phase 4까지(8개) 적용한 프로젝트는 `20261124000900_admin_requires_active.sql`만.
   - 마이그레이션 6은 `list_public_meetings`를 drop 후 다시 만든다. 새 프로젝트에 1~9를 한 번에 적용한 경우(2026-11-26 개발 프로젝트)는 해당 없다. **기존 프로젝트에 6을 추가 적용**했을 때 PostgREST 스키마 캐시가 바로 갱신되는지는 `미확인:` — 적용 직후 탐색 목록이 뜨는지 확인한다.
3. 적용한 파일명과 날짜를 운영 기록에 남긴다(SQL Editor는 이력을 관리하지 않는다). 개발 프로젝트 기록: 2026-11-26 마이그레이션 1~9.
   - 다음에 적용할 파일(2026-11-30 기준): `20261130000100_meeting_reviews.sql`(모임 후기·평점) — 순서는 아래 §3.2.1.
4. 운영 프로젝트에 새 마이그레이션을 적용하기 **직전에 백업**(`pg_dump`)을 받는다([OPERATIONS §8](./OPERATIONS.md#8-백업)). 마이그레이션은 앞으로만 진행한다(§10).

**B. Supabase CLI**
```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```
- `미확인:` 설치되는 CLI 버전의 옵션. 운영 프로젝트에 seed를 포함하는 옵션은 쓰지 않는다.

적용 후 확인(SQL Editor):
```sql
select c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';      -- 모든 행이 true여야 함
select count(*) as tables, count(*) filter (where not c.relrowsecurity) as no_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';      -- 15, 0 (마이그레이션 14까지. 1~9만이면 11, 10~12면 12, 13이면 13)
select count(*) from public.meetings;                 -- 운영 출시 전 0
select code, sort_order from public.regions order by sort_order;   -- 10행(마이그레이션 12까지), etc_daejeon = 90
select count(*) from public.categories;               -- 6
select public._is_reserved_nickname('한판승부') as relaxed,          -- false
       public._is_reserved_nickname('운영진모임') as blocked;        -- true (마이그레이션 8)
select prosrc like '%status = ''active''%' as admin_requires_active
from pg_proc where oid = 'public.is_admin()'::regprocedure;  -- true (마이그레이션 9)
select count(*) from pg_trigger
where tgname = 'on_auth_user_created' and not tgisinternal;  -- 1 (가입 트리거)
select has_table_privilege('anon', 'public.meetings', 'INSERT');   -- false (쓰기는 RPC만)
```

2026-11-26 개발 프로젝트 결과(모두 기대값 — 당시 마이그레이션 1~9 기준이라 권역 6행): public 테이블 11개·RLS 없는 테이블 0개, regions 6행, categories 6행, meetings 0행, `_is_reserved_nickname('운영진모임')` true·`('한판승부')` false, `is_admin()` 본문에 active 조건 있음, `on_auth_user_created` 트리거 1개, anon의 `public.meetings` INSERT 권한 false.

### 3.2.1 새 마이그레이션 적용 → push(자동 배포) 순서 (마이그레이션 10, 2026-11-30)

Pages는 main push마다 자동 배포된다(§7.1). 새 화면(게임 페이지·후기·관리자 후기/게임 탭·모임 폼 게임 선택)은 새 RPC를 부르므로 **DB를 먼저, 코드를 나중에** 올린다. 코드가 먼저 배포되면 상세의 게임 평점·칭찬, 내 모임 후기 배지, 모임 폼 게임 선택은 조용히 빠지고(부가 정보라 실패를 삼킨다), 게임 페이지·관리자 후기/게임 탭은 오류 화면이 된다.

1. 로컬에서 `npm run verify` 통과 확인(커밋 전).
2. `npm run db:bundle -- --after 20261124000900` → `supabase/.bundle/migrations-after-20261124000900.sql`에 `20261130000100_meeting_reviews.sql` **한 파일만** 들어 있는지 맨 위 주석으로 확인. (또는 `supabase/migrations/20261130000100_meeting_reviews.sql`을 그대로 붙여 넣어도 된다 — 이 경우 begin/commit 없이 실행된다.)
3. **개발 프로젝트** SQL Editor에 붙여 넣고 실행 → 아래 확인 SQL. 실패하면 begin/commit 덕분에 아무것도 바뀌지 않는다 — 오류 메시지를 기록하고 멈춘다.
4. PostgREST가 새 함수를 바로 보는지: Supabase는 DDL 뒤 스키마 캐시를 자동으로 다시 읽는다고 안내하지만 `미확인:` — 화면에서 `/games/<id>`가 "불러오지 못했어요"로 나오면 SQL Editor에서 `notify pgrst, 'reload schema';`를 한 번 실행한다.
5. 적용 기록(파일명·날짜)을 남긴다.
6. 그다음 커밋·**main push** → Pages 자동 배포(CI와 별개) → 배포가 끝나면 공유용 사이트에서 확인: 관리자 게임 탭에서 게임 1개 등록 → 그 장르로 모임 만들기(게임 선택) → (끝난 모임이 필요하므로) 지난 모임 후기는 실제 모임이 끝난 뒤 두 번째 계정으로 확인. 지금 바로 확인할 수 있는 것: 게임 페이지(평점 없음 상태)·관리자 후기 탭(빈 상태)·모임 상세 게임 링크.
7. 운영 프로젝트(출시 후)도 같은 순서: 백업(`pg_dump`) → 새 파일 적용 → 확인 SQL → 코드 배포.

확인 SQL(마이그레이션 10, 개발 프로젝트):
```sql
select to_regclass('public.meeting_reviews') is not null as reviews_table,           -- true
       (select relrowsecurity from pg_class where oid = 'public.meeting_reviews'::regclass) as reviews_rls,  -- true
       has_table_privilege('anon', 'public.meeting_reviews', 'SELECT') as anon_select,             -- false
       has_table_privilege('authenticated', 'public.meeting_reviews', 'SELECT') as auth_select;    -- false
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'games' and column_name in ('is_story', 'description');  -- 2행
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'reports' and column_name = 'target_review_id';          -- 1행
select array_agg(tag order by sort_order) from public._review_host_tags();
-- {punctual,clear_rules,good_vibes,clear_notice,newbie_friendly,want_again}
select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('get_game', 'list_public_games', 'list_game_reviews', 'get_host_praise',
  'upsert_meeting_review', 'has_played_game', 'admin_list_reviews')
order by 1;  -- get_game·get_host_praise·list_game_reviews·list_public_games만 anon true
select count(*) from pg_trigger where tgname = 'games_before_write' and not tgisinternal;   -- 1
select count(*) from public.meeting_reviews;                                               -- 0(새로 적용 직후)
```
추가 확인(publishable 키로 직접 — 브라우저 개발자 도구나 curl, 키·주소를 문서에 적지 않는다): `GET /rest/v1/meeting_reviews?select=id`가 권한 오류(401/403, 42501)인지, `POST /rest/v1/rpc/list_game_reviews` 응답 원소에 `authorNickname`만 있고 사용자 id가 없는지.

### 3.2.2 마이그레이션 11 적용 → push 순서 (공간 연락처·지도, 2026-12-02)

이 절을 쓸 때(2026-12-02) 개발 프로젝트에는 마이그레이션 10까지 적용돼 있었다(운영자 전달). **같은 날 마이그레이션 11을 적용하고 코드를 배포했다 — 아래 [결과].** 새 코드는 공간 응답에 새 키가 없어도 화면이 깨지지 않게 했지만(없으면 null — 전화·지도 링크가 안 보일 뿐), **관리자 공간 저장은 새 컬럼을 보내므로 DB를 먼저** 올린다. 코드가 먼저 배포되면 관리자 공간 등록·수정이 실패한다(PostgREST가 모르는 컬럼 오류).

1. 로컬에서 `npm run verify` 통과 확인(커밋 전).
2. `npm run db:bundle -- --after 20261130000100` → `supabase/.bundle/migrations-after-20261130000100.sql`의 맨 위 주석으로 포함 파일을 확인. 2026-12-03부터는 `20261202000100_venue_contact_map.sql`과 마이그레이션 12 `20261203000100_regions_v2.sql` **두 파일**이 함께 들어간다(한 트랜잭션으로 적용돼도 성공 — `bundle.test.ts`. 12만 따로 적용하려면 이 단계에서는 11 파일만 붙여 넣고 §3.2.3을 따른다). 마이그레이션 파일을 그대로 붙여 넣으면 begin/commit 없이 실행된다.
3. **개발 프로젝트** SQL Editor에서 실행 → 아래 확인 SQL. 실패하면 begin/commit 덕분에 아무것도 바뀌지 않는다 — 오류를 기록하고 멈춘다. 기존 공간 행은 새 컬럼이 모두 null이라 제약에 걸리지 않는다.
4. 필요하면 `notify pgrst, 'reload schema';`(§3.2.1 4단계와 같은 이유 — 관리자 공간 저장이 "column … not found"로 실패할 때).
5. 적용 기록(파일명·날짜)을 남긴다.
6. 커밋·main push → Pages 자동 배포 → 공유용 사이트에서: 관리자 공간 탭에서 공간 하나에 대표 전화·좌표·네이버/카카오 링크를 넣고 저장 → 공간 상세에 전화(`tel:`)·외부 지도 링크가 보이는지. 카카오맵 키를 넣었다면 §5.1 체크리스트.
7. 운영 프로젝트(출시 후)도 같은 순서: 백업(`pg_dump`) → 새 파일 적용 → 확인 SQL → 코드 배포.

확인 SQL(마이그레이션 11, 개발 프로젝트):
```sql
select array_agg(column_name::text order by column_name) from information_schema.columns
where table_schema = 'public' and table_name = 'venues'
  and column_name in ('phone', 'latitude', 'longitude', 'naver_place_url', 'kakao_place_url');
-- {kakao_place_url,latitude,longitude,naver_place_url,phone}
select array_agg(conname::text order by conname) from pg_constraint
where conrelid = 'public.venues'::regclass and conname in ('venues_phone_format', 'venues_coordinates_pair',
  'venues_latitude_range', 'venues_longitude_range', 'venues_naver_place_url_format', 'venues_kakao_place_url_format');
-- 6개
select count(*) from public.venues where phone is not null or latitude is not null;   -- 0(적용 직후)
select array_agg(k order by k) from (select v from public.venues v limit 1) s, jsonb_object_keys(public.venue_to_json(s.v)) as k;
-- 공간이 하나라도 있으면 기존 키 + kakaoPlaceUrl·latitude·longitude·naverPlaceUrl·phone
select has_function_privilege('anon', 'public.venue_to_json(public.venues)', 'EXECUTE') as anon_exec,   -- true
       has_function_privilege('anon', 'public._venues_before_write()', 'EXECUTE') as anon_trigger;      -- false
```
추가 확인(publishable 키로 직접, 키·주소는 문서에 적지 않는다): `POST /rest/v1/rpc/get_venue`(공개 공간 id) 응답에 새 키가 있고, 비공개 공간 id는 `null`인지.

**[결과] 개발 프로젝트(2026-12-02, 운영자 확인)**

- 마이그레이션 11을 SQL Editor에서 적용한 뒤 코드(커밋 `f308587`)를 main push → 공유 사이트(Cloudflare Pages)에 배포했다. 위 확인 SQL의 개별 결과값은 기록 없음.
- 같은 날 Pages 환경 변수에 `VITE_KAKAO_MAP_JS_KEY`를 넣었다(§5.1). 키를 넣은 `f308587` 배포에서는 CSP의 카카오 리소스 호스트가 틀려(`daumcdn.net`) 관리자 "주소로 좌표 찾기"가 실패했고, `kakaocdn.net`으로 고친 빌드(커밋 `7031f4f`)를 다시 배포한 뒤 공간 상세 지도·마커와 좌표 찾기가 동작했다(§5.1 체크리스트).
- 2026-12-02~03 관리자 공간 탭으로 보드게임 카페 12곳을 등록·정리했다 — 관리자 공간 등록·수정(새 컬럼 포함)이 실서버에서 저장된다(§8.1). 공간 상세에 지도가 뜨므로 공개 공간 응답(`get_venue`)에 좌표 키가 실려 온다(화면으로 본 것 — 위 추가 확인의 직접 호출 기록은 없음).
- `미확인:` 제약 위반 시 오류 메시지 형식과 칸 오류 연결(§6.1), 비공개 공간 id의 `null` 응답.

### 3.2.3 마이그레이션 12 적용 → push 순서 (대전 권역 추가, 2026-12-03)

마이그레이션 12(`20261203000100_regions_v2.sql`)는 regions에 4행(월평·갈마 15, 도안 60, 용전·가양 70, 송촌·중리 80)을 `on conflict (code) do nothing`으로 넣기만 한다. 기존 6개 권역의 코드·이름·정렬값과 그 권역을 쓰는 모임·프로필·공간은 바뀌지 않는다. 권역 추가의 배포 순서 근거는 [DB_SCHEMA §3](./DB_SCHEMA.md#3-기준-데이터-마이그레이션에-포함).

- **DB를 먼저** 적용해도 구 프론트는 깨지지 않는다(목록에서 모르는 권역을 빼고 콘솔 경고만, 선택지는 프론트 상수라 새 권역이 안 보일 뿐).
- **새 권역을 쓰는 공간·모임·프로필은 새 프론트가 배포된 뒤에** 만든다. 구 프론트는 응답에 모르는 권역 코드가 있으면 그 목록 전체를 오류로 처리한다. 프론트 배포 전에 SQL Editor로 새 권역 공간을 넣거나 기존 공간의 권역을 바꾸지 않는다.
- 코드가 먼저 배포되면 새 권역 선택지가 보이지만 저장이 실패한다(DB에 행이 없어 `VALIDATION_FAILED`). 그래서 DB → 코드 순서를 지킨다.

1. 로컬에서 `npm run verify` 통과 확인(커밋 전).
2. 마이그레이션 11까지 적용한 프로젝트: `npm run db:bundle -- --after 20261202000100` → `supabase/.bundle/migrations-after-20261202000100.sql`(Git 제외)에 `20261203000100_regions_v2.sql` **한 파일만** 들어 있는지 맨 위 주석으로 확인(또는 마이그레이션 파일을 그대로 붙여 넣어도 된다 — 이때는 begin/commit 없이 실행). 마이그레이션 11을 아직 적용하지 않았다면 §3.2.2 대신 `--after 20261130000100`으로 11·12를 함께 묶는다(한 트랜잭션으로 적용돼도 성공하는지 `bundle.test.ts`가 확인).
3. **개발 프로젝트** SQL Editor에서 실행 → 아래 확인 SQL. 두 번 실행해도 행이 늘지 않는다(멱등).
4. 적용 기록(파일명·날짜)을 남긴다.
5. 커밋·main push → Pages 자동 배포 → 공유용 사이트에서: 헤더 지역 선택·공간 찾기 권역 칩에 새 권역 4개가 정렬값 순서로 보이는지, 관리자 공간 폼의 권역 아래 "포함 동네: …" 도움말. 그다음 운영자가 둔산·탄방에 잘못 넣은 월평동 공간이 있으면 관리자 공간 탭에서 권역을 "월평·갈마"로 고친다.
6. 운영 프로젝트(출시 후)도 같은 순서: 백업(`pg_dump`) → 새 파일 적용 → 확인 SQL → 코드 배포 → 새 권역 사용.

확인 SQL(마이그레이션 12, 개발 프로젝트):
```sql
select code, name, sort_order, is_active from public.regions order by sort_order;
-- 10행: dunsan_tanbang 10, wolpyeong_galma 15, gung_bongmyeong 20, eunhaeng_daeheung 30, noeun_jijok 40,
--       gwanjeo_gasuwon 50, doan 60, yongjeon_gayang 70, songchon_jungni 80, etc_daejeon 90 (모두 is_active true)
select count(*) from public.venues where region_code in ('wolpyeong_galma', 'doan', 'yongjeon_gayang', 'songchon_jungni');
-- 0(코드 배포 전까지 0이어야 한다)
```

**[결과] 개발 프로젝트(2026-12-03, 운영자 확인)**: 마이그레이션 11까지 적용된 상태에서 `npm run db:bundle -- --after 20261202000100` 묶음(`20261203000100_regions_v2.sql` 한 파일, begin/commit)을 SQL Editor에서 실행했다(2~3단계). 확인 SQL 첫 문장: regions **10행**, 정렬 순서가 프론트 상수 `REGIONS`와 같고 모두 `is_active = true`. 둘째 문장(새 권역 공간 수)은 기록 없음. 새 프론트(권역 10개)는 이 결과 기록과 함께 push한다(5단계). 배포가 끝나면 둔산·탄방에 들어가 있는 월평동 공간 1곳을 관리자 공간 탭에서 "월평·갈마"로 옮긴다(§8.1).

### 3.2.4 마이그레이션 13 적용 → push 순서 (의견 보내기, 2026-12-22)

마이그레이션 13(`20261208000100_feedback.sql`)은 새 테이블 `feedback`(RLS 켬·권한 없음)과 RPC 3개(`submit_feedback`·`admin_list_feedback`·`admin_update_feedback`)를 **추가만** 한다. 기존 테이블·함수·데이터는 바꾸지 않는다([DB_SCHEMA §2.7·§9.23·§9.24](./DB_SCHEMA.md#27-의견-보내기-마이그레이션-13)). 이 절을 쓸 때(2026-12-22) 개발 프로젝트에는 마이그레이션 12까지 적용돼 있고 **13은 아직 적용 전**이다.

- **DB를 먼저** 올린다. 코드가 먼저 배포되면 푸터·마이 화면의 "의견 보내기"가 보내기 단계에서 실패하고(대화상자 안 공통 오류 문구 — 입력은 남는다), 관리자 "의견" 탭은 오류 화면이 된다. 다른 화면은 영향이 없다.
- DB만 먼저 적용된 상태(구 프론트)에서는 아무 변화가 없다(구 프론트는 새 RPC를 부르지 않는다).
- 이 파일은 `create table`을 하므로 **두 번 실행하면 실패**한다("already exists" — begin/commit 덕분에 두 번째 실행은 아무것도 바꾸지 않는다). 이미 적용했는지 모르면 먼저 확인 SQL 첫 문장만 실행해 본다.

1. 로컬에서 `npm run verify` 통과 확인(커밋 전).
2. 마이그레이션 12까지 적용한 프로젝트: `npm run db:bundle -- --after 20261203000100` → `supabase/.bundle/migrations-after-20261203000100.sql`(Git 제외)에 `20261208000100_feedback.sql` **한 파일만** 들어 있는지 맨 위 주석으로 확인(또는 마이그레이션 파일을 그대로 붙여 넣어도 된다 — 이때는 begin/commit 없이 실행). 마이그레이션 1~12 뒤에 한 트랜잭션으로 적용돼도, 파일만 실행해도 성공하는지 `bundle.test.ts`가 확인한다.
3. **개발 프로젝트** SQL Editor에서 실행 → 아래 확인 SQL. 실패하면 아무것도 바뀌지 않는다 — 오류 메시지를 기록하고 멈춘다.
4. 필요하면 `notify pgrst, 'reload schema';`(§3.2.1 4단계와 같은 이유 — 새 프론트 배포 뒤 의견 보내기가 계속 실패하거나 관리자 "의견" 탭이 "불러오지 못했어요"일 때).
5. 적용 기록(파일명·날짜)을 남긴다.
6. 커밋·**main push** → Pages 자동 배포 → 공유용 사이트에서: 테스트 계정(카카오 등)으로 로그인 → 아무 화면의 푸터 "의견 보내기" → 종류·내용을 넣고 보내기 → "의견을 보냈어요. 고마워요!" → 관리자 계정으로 마이 → 관리자 도구 → "의견" 탭(`/admin?tab=feedback`)에 그 의견이 보이는지(보낸 화면 경로·앱 버전 포함) → "확인함"을 눌러 "확인함" 목록으로 옮겨지는지. 비로그인으로 푸터 "의견 보내기"를 누르면 로그인 화면으로 가고, 로그인 뒤 보던 화면으로 돌아오는지.
7. 운영 프로젝트(출시 후)도 같은 순서: 백업(`pg_dump`) → 새 파일 적용 → 확인 SQL → 코드 배포.

확인 SQL(마이그레이션 13, 개발 프로젝트):
```sql
select to_regclass('public.feedback') is not null as feedback_table,                                    -- true
       (select relrowsecurity from pg_class where oid = 'public.feedback'::regclass) as feedback_rls,  -- true
       has_table_privilege('anon', 'public.feedback', 'SELECT') as anon_select,                        -- false
       has_table_privilege('authenticated', 'public.feedback', 'SELECT') as auth_select,               -- false
       has_table_privilege('authenticated', 'public.feedback', 'INSERT') as auth_insert;               -- false
select count(*) as policies from pg_policy where polrelid = 'public.feedback'::regclass;              -- 0
select count(*) as checks from pg_constraint where conrelid = 'public.feedback'::regclass and contype = 'c';  -- 8
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('submit_feedback', 'admin_list_feedback', 'admin_update_feedback')
order by 1;  -- 3행: admin_list_feedback·admin_update_feedback·submit_feedback, 모두 definer true · anon false · auth true
select count(*) from public.feedback;                                                                   -- 0(새로 적용 직후)
```
추가 확인(publishable 키로 직접 — 키·주소는 문서에 적지 않는다): `GET /rest/v1/feedback?select=id`가 권한 오류(401/403, 42501)인지. 6단계 뒤 의견이 들어왔는지는 본문을 열지 않고 `select category, page_path, app_version, status, created_at from public.feedback order by created_at desc limit 5;`로 본다.

### 3.2.5 마이그레이션 14 적용 → main 병합 순서 (앱 안 알림, 2026-12-29)

마이그레이션 14(`20261229000100_notifications.sql`)는 테이블 2개, 트리거 2개, 본인 RPC 5개를 **추가만** 한다([DB_SCHEMA §2.8·§9.25](./DB_SCHEMA.md#28-앱-안-알림-마이그레이션-14)). 이 절을 쓸 때 개발 프로젝트에는 13까지 적용돼 있고 **14는 적용 전**이다.

- **DB를 먼저** 올린다. 코드가 먼저 배포되면 알림 화면과 알림 설정이 오류로 보이고 헤더 종에 숫자가 나오지 않는다. 다른 화면은 영향이 없다.
- DB만 먼저 적용된 상태(구 프론트)에서는 화면 변화가 없다. 그동안의 신청·변경 알림은 쌓여 새 화면이 배포되면 보인다.
- 적용 전에 있던 신청·변경의 알림은 만들어지지 않는다.
- `create table`을 하므로 **두 번 실행하면 실패**한다("already exists", 바뀌는 것은 없다).

1. `npm run db:bundle -- --after 20261208000100` → `supabase/.bundle/migrations-after-20261208000100.sql`에 `20261229000100_notifications.sql` **한 파일만** 있는지 확인.
2. **개발 프로젝트** SQL Editor에서 실행 → 아래 확인 SQL. 실패하면 메시지를 기록하고 멈춘다.
3. `notify pgrst, 'reload schema';` 실행(새 RPC를 API가 바로 알도록).
4. main에 병합 → Pages 자동 배포 → 공유 사이트에서 계정 2개로: 한 계정이 신청 → 모임장 계정의 헤더 종에 숫자 → 알림을 누르면 참가자 관리로 이동 → 마이 화면에서 "알림 받기"를 끄고 다시 신청·취소해도 새 알림이 없는지.
5. 운영 프로젝트(출시 후)도 같은 순서: 백업 → 적용 → 확인 SQL → 코드 배포.

확인 SQL(마이그레이션 14):
```sql
select c.relname, c.relrowsecurity as rls,                                      -- 2행, 모두 true
       has_table_privilege('anon', c.oid, 'SELECT') as anon_select,             -- false
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,    -- false
       (select count(*) from pg_policy where polrelid = c.oid) as policies      -- 0
from pg_class c where c.oid in ('public.notifications'::regclass, 'public.notification_settings'::regclass);
select tgname from pg_trigger where tgname in ('meeting_participants_notify', 'meetings_notify') order by 1;  -- 2행
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like '%notif%'
order by 1;  -- 8행, 모두 definer true · anon false. auth는 _로 시작하는 3개만 false, 나머지 5개 true
```

### 3.3 Auth URL 설정

Authentication → URL Configuration(이름은 바뀔 수 있음):

| 항목 | 운영 프로젝트 | 개발 프로젝트(프리뷰·로컬) |
|---|---|---|
| Site URL | `https://<운영 도메인>`(도메인 전에는 `https://<프로젝트>.pages.dev`) | `http://localhost:5173` |
| Redirect URLs | `https://<운영 도메인>/auth/callback` (도메인 전에는 `https://<프로젝트>.pages.dev/auth/callback`) — **정확한 주소만, 와일드카드 없음** | `http://localhost:5173/auth/callback`, `http://localhost:4173/auth/callback`(`npm run preview`), Pages 배포 주소 `https://<프로젝트>.pages.dev/auth/callback`(2026-11-26 — 개발용 공유 사이트, §7), 필요하면 미리 보기 고정 별칭(아래) |

- **2026-11-26 개발 프로젝트에 등록한 값**: Site URL `http://localhost:5173`, Redirect URLs `http://localhost:5173/auth/callback`·`http://localhost:4173/auth/callback`, 그리고 Pages 배포 뒤 추가한 `https://<프로젝트>.pages.dev/auth/callback`(정확한 주소 3개, 와일드카드 없음). 이 설정으로 `http://localhost:5173`(개발 서버, §6.1)과 Pages 배포 사이트(§8)에서 Google 로그인 왕복이 됐다. 4173(`npm run preview`)에서의 로그인과 브랜치 미리 보기 주소(등록하지 않음 — §7.1)는 확인 범위에 없다.
- provider 켜짐 여부는 publishable 키로 Auth 설정 엔드포인트를 조회해 확인할 수 있다.

  ```bash
  curl -s "https://<project-ref>.supabase.co/auth/v1/settings" -H "apikey: <publishable 키>"
  ```

  2026-11-26 개발 프로젝트 결과: google `true`, kakao `false`, email `true`. 2026-12-04 대시보드에서 Kakao provider를 켰다(§5 — 이 curl은 다시 돌리지 않았다).

- 앱은 `redirectTo`를 **현재 접속한 주소의 origin** + `/auth/callback`으로 보낸다(`VITE_SITE_URL`을 쓰지 않음). 로그인할 주소마다 `…/auth/callback`이 목록에 있어야 한다. 목록에 없으면 Supabase가 Site URL로 돌려보낸다.
  - **2026-11-26 확인**: Pages 배포 주소를 Redirect URLs에 넣기 **전에** 배포 사이트에서 Google 로그인을 하자, Supabase가 Site URL(`http://localhost:5173/?code=…`)로 돌려보냈다. 배포 주소를 추가한 **뒤에는** 배포 사이트의 `/auth/callback`으로 돌아와 로그인됐다(§8).
  - 이때 code가 Site URL 쪽 앱의 `/`에 쿼리로 남는다. 하지만 PKCE라 로그인을 시작한 origin이 아닌 곳에서는 이 code를 세션으로 교환할 수 없다(code verifier는 로그인을 시작한 origin에만 있다).
- 프리뷰 주소 와일드카드의 위험과 대안:
  - 위험: `https://*.pages.dev/**`처럼 넓은 패턴은 **다른 사람의 Pages 프로젝트**도 허용해, 로그인 결과(인가 코드)가 남의 주소로 갈 수 있다. PKCE라 코드만으로는 세션을 만들 수 없지만 허용할 이유가 없다.
  - 대안 1(권장): 프리뷰용 브랜치 하나(예: `preview`)를 정하고 그 고정 별칭 `https://preview.<프로젝트>.pages.dev/auth/callback`만 개발 프로젝트에 등록한다.
  - 대안 2: 꼭 필요하면 **개발 프로젝트에만** 이 프로젝트의 하위 도메인으로 좁힌 패턴(예: `https://*.<프로젝트>.pages.dev/auth/callback`)을 쓴다. `미확인:` Supabase가 지원하는 와일드카드 문법(`*`·`**`의 의미)은 공식 문서로 확인.
  - 운영 프로젝트에는 와일드카드를 넣지 않는다.
- 이메일 로그인(매직 링크·비밀번호)은 쓰지 않는다. Authentication → Sign In / Providers에서 Email provider를 끌지 검토한다 — 개발 프로젝트는 켜진 상태(email `true`) 그대로다(`미확인:` 끄면 대시보드의 사용자 초대 기능에 영향이 있는지).

### 3.4 최초 관리자 지정

대상자가 먼저 서비스에 한 번 로그인한 뒤, SQL Editor에서 실행한다. 앱에는 관리자 지정 기능이 없다.

```sql
-- 1) 사용자 id 확인
select id, created_at from auth.users where email = '<관리자 이메일>';

-- 2) 관리자 부여 + 수동 기록
insert into public.admin_roles (user_id, role, granted_by, note)
values ('<user-id>', 'admin', null, '최초 운영자 지정');
insert into public.audit_logs (actor_id, action, target_type, target_id, meta)
values (null, 'admin.role_grant', 'user', '<user-id>', '{"via":"sql_editor"}');

-- 해제
delete from public.admin_roles where user_id = '<user-id>';
insert into public.audit_logs (actor_id, action, target_type, target_id, meta)
values (null, 'admin.role_revoke', 'user', '<user-id>', '{"via":"sql_editor"}');
```

**대안: 한 문장으로 지정 + 기록(2026-11-26 개발 프로젝트에서 사용)** — 사용자 id를 복사하지 않고, 부여와 감사 기록을 한 문장(같은 트랜잭션)으로 넣는다.

```sql
with u as (select id from auth.users where email = '<관리자 이메일>'),
r as (insert into public.admin_roles (user_id, role, granted_by, note)
      select id, 'admin', null, '최초 운영자 지정' from u returning user_id)
insert into public.audit_logs (actor_id, action, target_type, target_id, meta)
select null, 'admin.role_grant', 'user', r.user_id::text, jsonb_build_object('via', 'sql_editor')
from r returning target_id;
```

- 결과가 `target_id` 1행이면 성공이다. **0행**이면 이메일이 맞지 않아 아무것도 넣지 않은 것이다(대상자가 아직 로그인하지 않았거나 오타).
- 이미 관리자인 사용자에게 다시 실행하면 `admin_roles_pkey` 중복 오류로 문장 전체가 실패한다(감사 기록도 남지 않음 — PGlite로 확인).
- **SQL Editor 경고 대처**: 실행할 때 "Potential issue detected — This query creates a table without enabling Row Level Security … public.admin_roles" 경고가 뜰 수 있다(2026-11-26 실제로 뜸). 이 쿼리는 테이블을 만들지 않는 insert인데 잘못 감지한 것이다. `admin_roles`는 마이그레이션에서 이미 RLS가 켜져 있으므로 **"Run without RLS"**를 눌러 그대로 실행한다. 이 버튼은 RLS를 끄는 것이 아니라 경고를 무시하고 실행하는 것이다. 걱정되면 실행 전후에 확인한다:

  ```sql
  select relrowsecurity from pg_class where oid = 'public.admin_roles'::regclass;  -- true
  ```

  `create table`이 들어 있는 SQL에서 같은 경고가 뜨면 오탐이 아닐 수 있으니 그때는 실행하지 말고 내용을 다시 본다.

- 지정 후 대상자가 새로고침하면 세션 사용자의 `isAdmin`이 `true`가 된다(`get_my_profile`이 `admin_roles`를 본다). JWT claim은 쓰지 않으므로 재로그인은 필요 없다. 2026-11-26 개발 프로젝트: 지정 후 `/admin`의 신고·카테고리·사용자 탭 조회를 확인했다(§6.1).
- 관리자 권한은 active 계정에서만 동작한다(마이그레이션 9 — [SECURITY §3.1](./SECURITY.md#31-역할--동작-매트릭스와-근거-테스트-phase-5)). 관리자 계정을 이용 제한하거나 탈퇴 요청되면 즉시 권한이 멈추고, 제한을 풀면 돌아온다. 관리자 자격을 완전히 빼려면 위 "해제"를 실행한다.

## 4. Google OAuth

공통: 공급자 콘솔의 리디렉션 URI는 **Supabase 콜백** `https://<project-ref>.supabase.co/auth/v1/callback`이다(앱의 `/auth/callback`이 아님). client secret은 Supabase provider 설정 화면에만 입력한다. 개발·운영 프로젝트마다 따로 만든다(ref가 다르다).

아래 순서는 **2026-11-26 개발 프로젝트에서 실제로 한 순서**다(Google Cloud 콘솔 "Google 인증 플랫폼", 한국어 화면). 메뉴 이름은 바뀔 수 있다.

1. Google Cloud 콘솔에서 프로젝트를 만든다.
2. Google 인증 플랫폼 → 개요 → **"시작하기"**:
   1. 앱 정보: 앱 이름, 사용자 지원 이메일. **운영용 앱 이름·지원 이메일·로고는 사용자 결정 사항**(브랜드·운영 이메일 미정 — `BLOCKED:` [NEXT_STEPS #1·#2](./NEXT_STEPS.md#1-사용자-결정-필요)).
   2. 대상: **외부**
   3. 연락처 정보
   4. 완료: 사용자 데이터 정책 동의 → **만들기**
3. **대상 → 테스트 사용자 → "Add users"**로 로그인할 계정(본인)을 추가한다. 게시 상태가 "테스트 중"이면 여기 추가한 계정만 로그인할 수 있다.
4. **클라이언트 → 만들기** → 애플리케이션 유형 **"웹 애플리케이션"** → **승인된 리디렉션 URI: `https://<project-ref>.supabase.co/auth/v1/callback`** → 만들기.
   - 승인된 JavaScript 원본은 **비워 둬도 됐다**(2026-11-26 확인 — 비운 채로 로그인 왕복 성공).
5. Supabase → Authentication → **Sign In / Providers → Google**: Enable을 켜고 Client ID·Client Secret을 넣은 뒤 저장한다. client secret은 이 화면에만 입력한다(저장소·채팅·`VITE_` 변수 금지).
6. 범위는 기본(openid, email, profile)만 쓴다. 따로 추가하지 않는다.
7. 앱은 별도 설정 없이 Google 버튼을 보여준다(env 2개가 있으면 활성).

게시 상태와 운영 전 확인:
- 2026-11-26 게시 상태는 **"테스트 중"**: 테스트 사용자로 등록한 계정만 로그인할 수 있고, 테스트 사용자 한도는 100명이다. 일반 사용자가 로그인하려면 프로덕션으로 게시해야 한다. `미확인:` 프로덕션 게시 때 Google 검수(앱 인증)가 필요한지와 걸리는 기간.
- **계정 선택 화면의 표시**: Google 계정 선택 화면에 앱 이름 대신 **`<project-ref>.supabase.co(으)로 이동`**이 표시됐다(2026-11-26, 테스트 상태). 이용자가 낯선 주소를 보게 되므로 운영 전에 사용자 정의 도메인이나 브랜딩(앱 이름·로고·승인된 도메인) 설정을 검토한다. `미확인:` 어떤 설정으로 이 표시가 바뀌는지, 비용·검수가 필요한지 — [NEXT_STEPS #1](./NEXT_STEPS.md#1-사용자-결정-필요)("Google 로그인 화면의 표시 이름")과 함께 결정한다.
- 브랜딩의 승인된 도메인, 개인정보처리방침·서비스 약관 URL(`/policies/privacy`, `/policies/terms` — 법률 검토 전 초안임에 유의)은 위 "시작하기" 단계에 없었다. 운영 도메인이 정해진 뒤 설정한다(`BLOCKED:`).

## 5. Kakao OAuth (선택)

**개발 프로젝트 설정 상태(2026-12-04, 사람이 실제로 확인)**: 아래 순서로 카카오 로그인을 켜고, 같은 날 공유 사이트에서 카카오 로그인에 성공했다(Supabase Auth 로그에 `Login` 기록). 키·시크릿 값은 이 공개 저장소에 적지 않는다.
- 확인 안 됨: 이메일에 동의하지 않고 가입, 두 번째 카카오 계정, 같은 이메일의 Google 계정과 연결되는지, 앱 화면 흐름의 세부(최초 설정 화면 등 — Auth 로그만 확인), 아이폰 홈 화면 앱에서 로그인.

아래는 2026-12-04에 실제로 한 순서다(Kakao Developers 한국어 화면 — 메뉴 이름은 바뀔 수 있다). 카카오맵(§5.1)용으로 만든 앱을 썼다.

1. Kakao Developers → 내 애플리케이션 → 앱 선택(없으면 애플리케이션 추가).
2. **카카오 로그인 ON**, **리다이렉트 URI** `https://<project-ref>.supabase.co/auth/v1/callback` 등록(Google과 같은 Supabase 콜백 — 앱의 `/auth/callback`이 아님). 2026-12-04에는 REST API 키 설정 화면에서 등록했다.
3. **개인 개발자 비즈 앱 전환**(본인인증·앱 아이콘 필요).
   - 이유: Supabase(GoTrue)의 Kakao provider는 scope `account_email profile_image profile_nickname`을 **항상** 요청하고, 앱 쪽에서 줄일 수 없다. 비즈 앱이 아니면 이메일(`account_email`) 권한이 없어 로그인이 `invalid_scope: Invalid scope: account_email`로 실패했다(2026-12-04 실제로 겪음).
4. **동의항목 설정** — Supabase가 요청하는 세 항목이 모두 있어야 한다:

   | 동의항목 | 설정 |
   |---|---|
   | 닉네임 `profile_nickname` | **필수 동의** |
   | 프로필 사진 `profile_image` | **선택 동의** |
   | 카카오계정(이메일) `account_email` | **선택 동의** |

   - 예전 이 문서의 "프로필 사진은 요청하지 않는다"는 틀렸다. 앱이 범위를 정할 수 없으므로 세 항목 모두 동의항목에 있어야 한다.
   - 앱은 제공자의 이름·프로필 사진을 화면에 쓰지 않는다(가입 트리거가 메타데이터를 서비스 DB에 복사하지 않는다 — `supabase/tests/schema.test.ts`의 `handle_new_user` 테스트). 처리 항목은 [PRIVACY_DRAFT §2](./policies/PRIVACY_DRAFT.md#2-처리하는-개인정보-항목).
5. **클라이언트 시크릿**: "카카오 로그인"용 코드를 쓴다("비즈니스 인증"용 코드가 아니다).
6. Supabase → Authentication → Sign In / Providers → **Kakao**: Enable을 켜고 저장한다.
   - **Client ID = REST API 키**(JavaScript 키가 아니다 — 카카오맵 키(§5.1)와 헷갈리지 않는다).
   - **Client Secret = 5단계의 카카오 로그인용 코드**. 이 화면에만 입력한다(저장소·채팅·`VITE_` 변수 금지).
   - "Allow users without an email"도 켜도록 운영자에게 안내했다(화면으로 다시 확인하지는 않았다).
7. Cloudflare Pages 환경 변수 `VITE_AUTH_KAKAO_ENABLED=true` 저장 → **재배포**(배포 다시 시도 — `VITE_` 값은 빌드 때 들어간다, §2). 로컬은 `.env.local`. 위 1~6이 끝난 뒤에만 켠다. `true`가 아니면 카카오 버튼이 보이지 않고, 어댑터도 카카오 로그인 요청을 보내지 않는다(`SERVICE_UNCONFIGURED`).

**함정과 증상**(2026-12-04 실제로 겪은 것)

| 증상 | 원인 | 해결 |
|---|---|---|
| `invalid_scope: Invalid scope: account_email` | 비즈 앱이 아니라 이메일 권한이 없다(Supabase가 이메일을 항상 요청) | 3단계 개인 개발자 비즈 앱 전환 → 4단계 동의항목 |
| 화면에 `500: Unable to exchange external code`, Supabase Auth 로그에 `oauth2: "invalid_client" "Bad client credentials"` | Supabase Kakao provider의 Client ID(REST API 키여야 함) 또는 Client Secret("카카오 로그인"용 코드여야 함) 중 하나라도 틀림 | 두 값을 다시 붙여 넣고 저장(2026-12-04 이렇게 해결) |

### 5.1 카카오맵(지도) 설정 (선택, 2026-12-02)

공간 상세의 지도와 관리자 공간 탭의 "주소로 좌표 찾기"에 쓴다. **키가 없어도 앱은 정상 동작한다** — 지도 영역 없이 텍스트 주소·대표 전화·네이버/카카오 외부 지도 링크만 보이고, 관리자 폼은 위도·경도를 직접 입력하라고 안내한다. 카카오 로그인(§5)과는 별개다(같은 앱을 써도 된다). 콘솔 메뉴 이름은 바뀔 수 있다.

**개발용 공유 사이트 설정 상태(2026-12-02, 운영자 확인)**: Kakao Developers 앱을 만들고(앱 이름 = 서비스 이름, 개발용 표시 없음) JavaScript 키를 Pages 환경 변수 `VITE_KAKAO_MAP_JS_KEY`에 넣어 재배포했다(아래 5단계). 공유 사이트에서 지도가 뜨므로 그 출처는 사이트 도메인에 등록돼 있다(3단계 — 등록한 주소는 이 공개 저장소에 적지 않는다). 로컬 `.env.local`의 키와 `localhost` 등록 여부, Pages 미리 보기 적용 범위, 4단계의 "사용 설정" 필요 여부는 기록 없음.

1. [Kakao Developers](https://developers.kakao.com) → 내 애플리케이션 → 애플리케이션 추가(이미 카카오 로그인용 앱이 있으면 그 앱).
2. 앱 설정 → **앱 키** → **JavaScript 키**를 복사한다. REST API 키·Admin 키·네이티브 앱 키가 아니다(값 모양이 같아 가드가 구분하지 못한다 — §2).
3. 앱 설정 → **플랫폼** → Web → **사이트 도메인**에 지도를 띄울 출처를 정확히 등록한다(스킴·포트 포함, 경로 없음):
   - `http://localhost:5173`(개발 서버 `npm run dev`·`npm run dev:e2e`)
   - `http://localhost:4173`(`npm run preview` — 다만 http 페이지에서는 SDK가 이미지를 http로 불러 CSP에 막힐 수 있다. 로컬 지도 확인은 5173, CSP 확인은 https 배포에서 — [SECURITY §7.1](./SECURITY.md#71-카카오맵-sdk와-csp-2026-12-02))
   - 공유 사이트 주소 `https://<프로젝트>.pages.dev`(실제 주소는 이 공개 저장소에 적지 않는다), 운영 도메인이 생기면 그 주소
   - 브랜치 미리 보기 주소(`https://<해시>.<프로젝트>.pages.dev`)는 등록하지 않으면 미리 보기에서는 지도가 뜨지 않는다(링크는 정상). 필요할 때만 등록한다.
4. `미확인:` 카카오맵 API를 쓰려면 콘솔에서 별도 "사용 설정"(제품 설정의 카카오맵 활성화 등)이 필요한지 — 콘솔에서 확인해 이 줄을 고친다. 무료 쿼터·초과 시 동작도 `미확인:`.
5. 키 넣기 — **JavaScript 키만**:
   - 로컬: `.env.local`에 `VITE_KAKAO_MAP_JS_KEY=<JavaScript 키>`(개발 서버를 다시 시작). 단위 테스트는 이 값과 무관하게 돈다(테스트가 `vi.stubEnv`로 고정, E2E·스크린샷·CSP 스모크·빌드 변형은 키를 비운다).
   - Cloudflare Pages: 설정 → 환경 변수에 `VITE_KAKAO_MAP_JS_KEY`를 추가하고 **재배포**(값은 빌드 때 번들과 `_headers`에 들어간다 — §2). 프로덕션·미리 보기 적용 범위를 확인한다.
   - REST API 키·Admin 키·Client Secret은 어디에도 `VITE_` 변수로 넣지 않는다(이름에 `KAKAO`+`REST`/`ADMIN`/`SECRET`이면 빌드 실패).
6. 배포 후 응답 헤더 확인: `curl -sI "<주소>/" | grep -i content-security-policy` → `script-src`에 `https://dapi.kakao.com https://t1.kakaocdn.net`, `img-src`에 `https://t1.kakaocdn.net https://mts.kakaocdn.net https://map.kakaocdn.net https://image.kakaocdn.net`, `connect-src`에 `https://dapi.kakao.com`이 있는지(`daumcdn.net`이 남아 있으면 옛 빌드다). 빌드 로그에 `[headers] VITE_KAKAO_MAP_JS_KEY가 있어 CSP에 카카오맵 SDK 출처…` 줄이 있는지.

> **운영 주의 — 카카오가 리소스 호스트를 바꾸면 지도가 막힌다.** CSP는 확인한 카카오 호스트만 허용한다. 2026-12-02 첫 배포에서 로더가 리소스를 `daumcdn.net`이 아닌 `kakaocdn.net`에서 불러와 "주소로 좌표 찾기"가 실패했다(같은 날 수정 — [SECURITY §7.1](./SECURITY.md#71-카카오맵-sdk와-csp-2026-12-02)). 지도나 좌표 찾기가 갑자기 안 되면 공간 상세 콘솔의 CSP 위반("Refused to load …")에서 막힌 호스트를 확인하고, `scripts/lib/security-headers.mjs`의 `KAKAO_MAP_*_SOURCES`·테스트·SECURITY §7.1을 함께 고쳐 다시 배포한다. 와일드카드로 넓히지 않는다.

**실제 키로 확인할 체크리스트**(2026-12-02: 실제 키로 로더 설정을 받아 리소스 호스트를 확인했고, 고친 CSP 빌드(커밋 `7031f4f`)를 공유 사이트에 배포한 뒤 지도·마커·SDK/타일 응답·콘솔·주소 검색을 확인했다 — `[x]` 항목, 운영자 확인. `[ ]` 항목은 아직이다. 결과는 TEST_PLAN §4.2·CHANGELOG에 기록)

- [ ] 로컬 `npm run dev`(5173, `.env.local`에 키 — mock이면 `npm run dev:e2e`): `/venues/seed-venue-01`에 지도가 뜨고 마커 1개, 확대 수준이 골목·건물 단위(레벨 3)인지. 마우스 휠로 페이지가 스크롤되고 지도가 확대되지 않는지, 끌어서 이동은 되는지.
- [x] 리소스 호스트(2026-12-02, 실제 키로 받은 로더 설정): 본 스크립트 `t1.kakaocdn.net/mapjsapi/js/main/4.5.31/kakao.js`·`…/libs/services/1.1.5/services.js`, 이미지 `t1.kakaocdn.net/mapjsapi/images/`, 기본 지도 타일 **`mts.kakaocdn.net`**(스카이뷰 `map.kakaocdn.net`, 하이브리드 `image.kakaocdn.net`), 주소 검색 `dapi.kakao.com` → CSP에 반영. 처음 넣은 `daumcdn.net` 호스트는 틀렸다(위 운영 주의).
- [x] 고친 CSP로 배포한 뒤 공간 상세 Network 탭(2026-12-02, 공유 사이트): 지도 SDK·타일 요청이 모두 200, CSP에 막힌 요청 없음.
- [ ] 같은 Network 탭에서 SDK 로더(`dapi.kakao.com/v2/maps/sdk.js?appkey=…&autoload=false&libraries=services`) 요청이 1번뿐인지(기록 없음), 다른 화면(홈·모임 상세·공간 목록)에서는 카카오 요청이 0건인지.
- [x] https 배포(공유 사이트)의 공간 상세(2026-12-02): 지도 타일·마커가 실제로 보인다. 콘솔에 CSP 위반·오류 없음 — SDK의 `eval` 시험이 남길 것으로 예상한 위반 보고 1건(`'unsafe-eval'` 관련, SECURITY §7.1)도 보이지 않았다(이유 `미확인:`).
- [ ] 마커를 클릭했을 때 `javascript:` 관련 위반이 생기지 않는지.
- [x] 관리자 공간 탭(2026-12-02, 공유 사이트): "주소로 좌표 찾기" → 실제 카카오 주소 검색으로 위도·경도가 채워진다.
- [ ] 같은 버튼: 결과가 여럿인 주소에서 "첫 번째 좌표를 넣었어요" 안내, 없는 주소에서 오류 문구(Network: `dapi.kakao.com/v2/local/search/address.json`).
- [ ] 사이트 도메인에 **등록하지 않은** 출처(예: 미리 보기 주소)에서 열었을 때 지도 대신 "지도를 불러오지 못했어요" 안내만 나오고 주소·외부 링크·나머지 화면은 그대로인지(SDK 401 → `error`).
- [ ] 휴대폰(390px 안팎)에서 지도 높이 220px 안팎, 데스크톱 300px 안팎, 회전·창 크기 변경 후에도 마커가 가운데인지.
- [ ] 스크린리더로 지도 영역이 "<공간 이름> 위치 지도"로 읽히고, 그 아래 주소·외부 지도 링크로 같은 정보를 얻을 수 있는지.
- [ ] 콘솔 사용량(쿼터) 화면에서 호출 수가 보이는지, 공유 사이트 트래픽에 비해 여유가 있는지(`미확인:` 쿼터).
- [ ] 지도가 보이는 화면 스크린샷을 `docs/screenshots/venues-map/`에 추가(아직 없음 — 2026-12-02 코드 작업 때는 키가 없어 찍지 못했다).

## 6. 첫 연결 확인 순서 (개발용 프로젝트에서 먼저)

2026-11-26 개발 프로젝트에서 처음 실행했다. 단계별 결과는 아래 **[결과]** 표시와 §6.1. 남은 단계도 이 순서로 확인하고 결과를 CHANGELOG와 [TEST_PLAN §4.2](./TEST_PLAN.md#42-실서버-수동-확인-기록-개발용-supabase)에 남긴다.

1. §3.2 마이그레이션 적용(1~9) + 적용 후 확인 SQL. **[결과] 확인됨**
2. `.env.local`에 env 2개 → `npm run dev` → 화면 상단에 "개발용 예시 데이터" 띠가 **없고**, 탐색 목록이 빈 상태로 뜨는지(브라우저 콘솔에 오류·키 가드 경고가 없는지). **[결과] 확인됨** — 빈 목록, 화면 콘솔 오류 0건
3. `/login` → Google → 공급자 화면 → `/auth/callback` → 최초 설정(`/profile?onboarding=1`)으로 오는지. 주소창에 `code=`가 남지 않는지. **[결과] 확인됨**
4. SQL Editor: `select id, nickname from public.profiles;` — 닉네임이 `플레이어` + 숫자이고 실명·이메일이 복사되지 않았는지. `select * from public.user_private;` — `terms_agreed_at`이 비어 있는지. **[결과] 일부** — 가입 트리거가 프로필을 임시 닉네임으로 자동 생성함. `user_private` 확인은 기록 없음(`미확인:`)
5. 최초 설정(닉네임 `한판승부` 같은 값으로 예약어 완화도 확인) → returnTo로 돌아오는지 → 프로필 화면에 반영되는지. **[결과] 일부** — 최초 설정 저장(`update_my_profile`) 확인. 예약어 함수는 SQL로 확인(§3.2). returnTo 복귀·프로필 수정 화면은 `미확인:`
6. 모임 만들기 → 상세 → 다른 계정(또는 시크릿 창의 다른 Google 계정)으로 신청 → 모임장 참가자 관리에서 승인 → 신청 취소 → 모임 취소. **[결과] 일부** — 모임 만들기·상세·내 모임 확인. 다른 계정이 필요한 신청 이후는 `미확인:`. 두 번째 계정은 Google 테스트 사용자로 먼저 추가해야 한다(§4)
7. 로그아웃 → 보호된 화면이 로그인을 요구하는지, 다른 탭도 로그아웃되는지. **[결과] `미확인:`**
8. publishable(또는 anon) 키로 PostgREST를 직접 호출해 쓰기 거부와 오류 응답 모양을 확인한다(공개 값이지만 명령 기록을 공유하지 않는다). **[결과] `미확인:`**

   ```bash
   # 세션 없이 쓰기 RPC → 권한 오류(code 42501 예상, HTTP 401/403)
   curl -s -X POST "https://<project-ref>.supabase.co/rest/v1/rpc/apply_to_meeting" \
     -H "apikey: <publishable 키>" -H "Authorization: Bearer <publishable 키>" -H "Content-Type: application/json" \
     -d '{"p_meeting_id":"00000000-0000-4000-8000-000000000000"}'
   # 공개 목록 RPC에 잘못된 정렬값 → {"code":"P0001","message":"VALIDATION_FAILED","details":"sort",...} 예상
   curl -s -X POST "https://<project-ref>.supabase.co/rest/v1/rpc/list_public_meetings" \
     -H "apikey: <publishable 키>" -H "Authorization: Bearer <publishable 키>" -H "Content-Type: application/json" \
     -d '{"p_sort":"oldest"}'
   ```

   응답의 `code`·`message`·`details` 필드가 어댑터 가정(P0001 + message=코드 + details=사유)과 같은지 확인한다([DB_SCHEMA §10](./DB_SCHEMA.md#10-에러-코드)). 다르면 `src/data/supabase/errors.ts`를 고친다. `미확인:` publishable 키(JWT 아님)를 `Authorization: Bearer`에 넣어도 되는지 — 인증 오류가 나면 `Authorization` 줄을 빼고 `apikey`만으로 다시 시도해 결과를 기록한다.
9. §3.4로 관리자 지정 → 새로고침 후 세션 사용자의 관리자 여부(`get_my_profile.isAdmin`)가 `true`인지 확인. **[결과] 확인됨** — `/admin` 신고·카테고리·사용자 탭 조회
10. **동시 신청 경쟁 테스트**(개발용 프로젝트에서만, 운영 금지) — 자세한 절차·판정은 [TEST_PLAN §4.1](./TEST_PLAN.md#41-동시-신청-경쟁-테스트-실행-절차-개발용-supabase). **[결과] 미실행**
    ```bash
    # Git Bash. 연결 문자열은 대시보드 Connect 화면의 직접 연결(또는 세션 풀러) 값 — 셸에서만 쓰고 파일·기록에 남기지 않는다
    RACE_TEST_DATABASE_URL='postgresql://postgres:<DB 비밀번호>@<호스트>:5432/postgres' node scripts/race-test.ts --confirm-dev-db
    ```
11. `npm run build && npm run preview` → `http://localhost:4173`에서 같은 흐름을 한 번 더(운영 빌드 + 생성된 보안 헤더 적용 — CSP 위반이 콘솔에 없는지). `http://localhost:4173/auth/callback`을 개발 프로젝트 Redirect URLs에 넣어야 한다(2026-11-26 등록함). **[결과] 미실행**

### 6.1 첫 연결 확인 결과 (2026-11-26, 개발 프로젝트)

환경: 개발용 Supabase 프로젝트(무료 플랜, 서울 리전) + 로컬 개발 서버(`npm run dev`, `.env.local`에 Project URL·publishable 키) + Google 로그인 1개 계정(테스트 사용자). 화면 콘솔 오류 0건. 사용한 계정이 하나라 다른 사람 입장의 흐름은 확인하지 못했다.

**확인됨**

| 영역 | 확인한 것 | 관련 RPC·설정 |
|---|---|---|
| 마이그레이션 | 묶음(9개, seed 없음) 한 번에 적용, 확인 SQL 전부 기대값(§3.2) | SQL Editor |
| 키 | publishable 키(`sb_publishable_…`)로 앱 정상 동작, 키 가드 오탐 없음 | `VITE_SUPABASE_ANON_KEY` |
| Auth 설정 | provider: google `true`, kakao `false`, email `true`(2026-11-26). Kakao는 2026-12-04 대시보드에서 켰다 — §5 | `/auth/v1/settings` |
| 탐색 목록 | 처음엔 빈 목록, 모임을 만든 뒤 날짜 필터로 조회됨 | `list_public_meetings` |
| Google 로그인 왕복 | 계정 선택 → Supabase 콜백 → `/auth/callback` → 최초 설정 화면, 주소창에 `code` 남지 않음 | Redirect URLs(§3.3), Google 클라이언트(§4) |
| 가입 트리거 | 첫 로그인 때 프로필 자동 생성(임시 닉네임) | `on_auth_user_created` |
| 최초 설정 | 저장 성공 | `update_my_profile` |
| 관리자 | SQL로 지정(§3.4 대안) 후 `/admin` 신고 탭·카테고리 탭(6개)·사용자 탭 조회 | `admin_list_report_items`, `admin_list_categories`, `admin_search_users` |
| 모임 만들기 | 생성 성공, 상세의 시각이 KST로 정확, 인원 1/6(모임장 포함) | `create_meeting` |
| 상세·내 모임 | 조회 성공 | `get_meeting`, `list_my_meetings` |

화면이 정상으로 떴으므로 위 RPC들의 인자 직렬화와 응답 모양은 어댑터의 응답 검증(Zod)을 통과했다. 오류 응답의 모양은 오류를 일으켜 보지 않아 확인하지 못했다.

**미확인**

| 항목 | 이유·메모 |
|---|---|
| 참가 신청·취소, 승인·거절, 출석, 대기 | 두 번째 계정 필요(Google 테스트 사용자로 추가 — §4) |
| 신고 접수 | 두 번째 계정 또는 다른 사람의 모임 필요 |
| 관리자 공간 저장 | **저장 성공은 2026-12-02~03 확인**(공유 사이트 관리자 공간 탭으로 공간 12곳 등록·수정 — §8.1). 제약 오류 메시지 형식은 여전히 `BLOCKED:`(어댑터의 detail 추출이 메시지 형식에 기댄다) |
| 카테고리 활성 전환, 모임 숨김, 계정 제한 | 관리자 쓰기 — 아직 하지 않음 |
| 프로필 수정 화면, 탈퇴 요청 | 아직 하지 않음. 탈퇴 요청은 앱에서 되돌릴 수 없으므로(관리자 상태 변경도 탈퇴 요청 계정은 불가) 관리자 계정이 아닌 별도 계정으로 시험한다 |
| 로그아웃·다른 탭 로그아웃, returnTo 복귀 | 아직 하지 않음(§6 7·5단계) |
| PostgREST 오류 응답 모양 | §6 8단계 curl 미실행 |
| 동시 신청 경쟁(race-test) | 미실행 — [TEST_PLAN §4.1](./TEST_PLAN.md#41-동시-신청-경쟁-테스트-실행-절차-개발용-supabase) |
| 마이그레이션 6 `drop function` 뒤 스키마 캐시 | **새 프로젝트에서는 해당 없음**(1~9를 한 번에 적용). 기존 프로젝트에 추가 적용할 때는 여전히 `미확인:`(§3.2) |
| `npm run preview`(4173) 흐름·CSP | 미실행(§6 11단계) |
| Kakao 로그인 | **2026-12-04 켬, 공유 사이트에서 로그인 성공**(Supabase Auth 로그 `Login` — §5). 이메일 비동의 가입·두 번째 카카오 계정·같은 이메일의 Google 계정과 연결 여부·앱 화면 흐름 세부·아이폰 홈 화면 앱은 미확인. 카카오맵(지도·주소 검색)은 2026-12-02 설정·확인 — §5.1 |
| 운영 배포 | 운영 프로젝트 없음(`BLOCKED:`). 개발용 공유 사이트(Cloudflare Pages)는 같은 날 배포·확인 — §8 |

**남은 확인용 데이터**: 개발 프로젝트에 확인용 모임 **"[테스트] 실서버 연결 확인 모임" 1개**가 남아 있다. 운영이 아닌 개발 프로젝트라 두어도 된다(운영 배포 직후 스모크에서 만드는 테스트 모임은 §9대로 바로 정리한다). 정리하려면 모임장 계정으로 참가자 관리 화면 → **모임 취소**(또는 관리자 도구 모임 탭 → 취소). 모임 취소도 아직 실서버에서 확인하지 않은 동작이므로 두 번째 계정 흐름을 확인할 때 함께 하면 된다. 취소한 모임 행은 지워지지 않고 취소 상태로 남는다.

## 7. Cloudflare Pages 설정

아래 순서와 값은 **2026-11-26 첫 배포에서 실제로 한 것**이다(한국어 화면 — 메뉴 이름은 바뀔 수 있다). 이 배포는 개발용 Supabase에 연결된 공유용 사이트다(운영 출시 아님 — §8.1).

1. Cloudflare 대시보드 → **Workers 및 Pages** → Pages → **"기존 Git 리포지토리 가져오기"** → GitHub → 저장소 선택.
   - 실무 팁: 이 계정에는 GitHub 앱 **Cloudflare Workers and Pages**가 이미 설치돼 있었고, 저장소 접근이 **"Only select repositories"**로 다른 저장소만 허용돼 있었다. 그래서 저장소 목록에 HANPAN이 나타나지 않았다. GitHub의 앱 설정에서 이 앱이 접근할 저장소에 HANPAN을 추가로 허용하자 목록에 나타났다.
2. 프로젝트 이름: `hanpan`. 이 이름의 `pages.dev` 하위 도메인이 이미 있어서 Cloudflare가 무작위 접미사를 붙인 주소(`hanpan-<무작위 접미사>.pages.dev`)를 줬다. 이 문서의 `<프로젝트>.pages.dev`는 이 주소를 가리킨다. 실제 주소는 공개 저장소에 적지 않는다.
3. 빌드 설정(2026-11-26 사용 값: 프로덕션 분기 `main`, 프레임워크 미리 설정 "없음", 빌드 명령 `npm run build`, 출력 `dist`):

| 항목 | 값 |
|---|---|
| 프로덕션 분기 | `main` |
| 프레임워크 프리셋(미리 설정) | 없음(None) |
| 빌드 명령 | `npm run build` (= 타입 검사 → vite build → `dist/_headers` 생성). 더 엄격하게: `npm run build && npm run check:seed && npm run check:dist` |
| 빌드 출력 디렉터리 | `dist` |
| 루트 디렉터리 | `/`(저장소 루트) |
| Node 버전 | 저장소의 `.nvmrc`(`24.18.0`, 로컬에서 확인한 버전). 빌드 이미지가 `.nvmrc`를 읽지 않으면 환경 변수 `NODE_VERSION=24.18.0`. `package.json`의 `engines`는 `>=22.22.0` |

   - 2026-11-26 첫 빌드는 `NODE_VERSION`을 넣지 않은 채 성공했다. `미확인:` 빌드 로그의 실제 Node 버전과 `.nvmrc` 적용 여부(빌드 이미지가 24.18.0을 설치했는지). 다음 배포 때 빌드 로그 앞부분에서 확인해 기록하고, `.nvmrc`가 적용되지 않았으면 `NODE_VERSION`으로 지원되는 24.x 지정을 검토한다(로컬 확인 버전과 다르면 기록).
   - `미확인:` 빌드 이미지가 `package-lock.json`을 보고 `npm ci`로 설치하는지(로그 확인). Playwright 브라우저는 설치되지 않는다(빌드에 필요 없음).
4. 환경 변수(2026-11-26, 프로젝트 생성 화면에서 입력 — 값은 개발 프로젝트):
   - `VITE_SUPABASE_URL` = 개발 프로젝트 Project URL, `VITE_SUPABASE_ANON_KEY` = 개발 프로젝트 publishable 키, `VITE_AUTH_KAKAO_ENABLED` = `false`.
   - `VITE_AUTH_KAKAO_ENABLED`(2026-12-04 변경): `true`로 저장하고 배포를 다시 시도했다(§5 7단계). 같은 날 공유 사이트에서 카카오 로그인 성공.
   - 생성 화면 설명에 따르면 이 값은 **프로덕션과 미리 보기 환경 모두**에 적용된다. 그래서 main 배포와 다른 브랜치의 미리 보기 배포가 모두 개발 Supabase를 쓴다(§7.1).
   - `VITE_SITE_URL`은 넣지 않았다. 모임 공유 링크는 현재 origin(배포 주소)으로 만들어진다. `NODE_VERSION`도 넣지 않았다(위 3).
   - `VITE_KAKAO_MAP_JS_KEY`(2026-12-02 추가): 같은 날 카카오맵 JavaScript 키를 넣고 재배포했다(순서는 §5.1, 값은 문서에 적지 않는다). 프로덕션·미리 보기 적용 범위는 기록 없음. 비우면 공간 상세에 지도 없이 외부 지도 링크만 보인다.
   - 운영 출시 때는 §2 표대로 Production을 운영 프로젝트 값으로 바꾸고 Preview(개발 프로젝트)와 **따로** 둔다. 값을 바꾸면 재배포해야 반영된다(§2).
5. 정적 파일 규칙(빌드 출력 루트에 둔다):
   - `_headers`: 저장소에 없다. `npm run build`가 env에 맞춰 생성한다(CSP connect-src = Supabase origin). 정책과 이유는 [SECURITY §7](./SECURITY.md#7-보안-헤더와-csp).
   - SPA 폴백: **`_redirects`를 두지 않는다**(Phase 0의 `public/_redirects`를 Phase 5에 삭제). 근거:
     - Cloudflare Pages는 빌드 출력 최상위에 `404.html`이 **없으면** SPA로 보고, 맞는 파일이 없는 경로에 루트 `index.html`을 200으로 준다.
     - `_redirects`의 `/* /index.html 200`은 Pages가 무한 루프 규칙으로 판단해 무시하고 빌드 로그에 경고를 남긴다.
     - 그래서 `dist/404.html`이 생기지 않게 한다. `scripts/write-headers.mjs`(빌드 마지막 단계)와 `npm run check:dist`가 `404.html`이 있으면 실패한다. `check:dist`는 `_redirects`가 다시 생겨도 실패한다.
     - 결과: 없는 주소도 200 + 앱의 404 화면("페이지를 찾을 수 없어요")이 된다(HTTP 404 상태 코드는 나오지 않음 — SPA의 한계).
     - **2026-11-26 확인**: `_redirects` 없이 `/meetings/<id>`·`/admin` 직접 요청이 200 `text/html`이었다 — SPA 폴백 동작(§8). `미확인:` 없는 주소가 앱의 404 화면이 되는지는 아직 보지 않았다.
   - `robots.txt`: 전체 허용, `/admin`·`/auth/`만 Disallow(보안 수단이 아님 — 권한은 서버가 막는다).
6. 사용자 정의 도메인 연결은 도메인 확정 후(`BLOCKED:`). 연결 후 Supabase Site URL·Redirect URLs와 Google 승인된 도메인을 함께 갱신한다. HSTS `includeSubDomains`·`preload`는 그때 결정한다.

### 7.1 자동 배포와 미리 보기 배포

Git 연동이라 push가 곧 배포다. 2026-11-26 설정 그대로일 때:

- **main에 push할 때마다 Cloudflare가 자동으로 다시 배포한다**(프로덕션 배포 = 공유용 사이트 주소).
- **CI(GitHub Actions)와 Cloudflare 배포는 서로 독립이다.** CI가 실패해도 배포는 진행된다.
  - 결정 필요 — 검토 중이며 정하지 않았다([NEXT_STEPS #14](./NEXT_STEPS.md#1-사용자-결정-필요)): Cloudflare의 자동 배포 설정 조정(`미확인:` 고를 수 있는 항목), GitHub 브랜치 보호(main 직접 push를 막고 CI가 통과한 PR만 병합), 지금처럼 두기.
  - 정할 때까지는 push 전에 로컬에서 `npm run verify`를 돌리고, push 뒤 CI와 Pages 배포 결과를 함께 본다. 깨진 배포는 §10대로 이전 배포로 되돌린다.
- **main이 아닌 브랜치를 push하면 미리 보기 배포가 생긴다.**
  - 환경 변수가 같으므로(§7 4단계) 미리 보기도 **개발 Supabase**를 쓴다. 같은 DB라 미리 보기에서 만든 데이터는 공유용 사이트에도 보인다.
  - 미리 보기 주소는 Redirect URLs에 없어서 로그인하면 Site URL(`http://localhost:5173`)로 돌아간다(§3.3에서 확인한 동작). 미리 보기에서 로그인이 필요하면 §3.3의 고정 별칭 방식(대안 1)을 따른다. 와일드카드는 넣지 않는다.

### 7.2 배포 직후 주의 — 스타일·스크립트가 HTML로 올 때 (2026-12-22)

**무슨 일이 생길 수 있나**: Pages는 없는 파일에 SPA 폴백(`index.html`, 200 `text/html`)을 주고 `_headers`의 경로 규칙을 그 응답에도 붙인다. 배포가 엣지에 퍼지는 몇 초 동안 새 HTML이 아직 없는 `/assets/…` 파일을 부르면 그 자리에 HTML이 온다 → 스타일이 통째로 빠지거나(CSS) 화면이 뜨지 않는다(JS). 2026-12-22 6cc7cbc 배포 직후 실제로 겪었고, 그때는 `/assets/*`가 1년 `immutable`이라 그 HTML이 브라우저에 1년 캐시돼 새로고침으로도 풀리지 않았다(원인·수정은 [SECURITY §7.2](./SECURITY.md#72-배포-직후-cssjs-자리에-html이-캐시된-사고와-캐시-규칙-2026-12-22)).

**지금 규칙**: `/assets/*`는 `public, max-age=0, must-revalidate`(매번 재검증)라 잘못 받은 응답은 다음 요청에서 바로잡힌다. 해시 없는 공개 파일(`/icons/*`·`/og-image.png`)은 1시간. 자산 이름은 `assets/g2-…`(예전 주소를 캐시한 브라우저도 새 주소를 받는다). 서비스 워커는 자산 응답이 HTML이면 HTTP 캐시를 건너뛰고 한 번 다시 받는다.

**배포 직후 확인**(값은 문서에 적지 않는다):
```bash
# 1) 지금 HTML이 부르는 CSS 이름
curl -s "<주소>/" | grep -o '/assets/g2-[^"]*\.css'
# 2) 그 CSS가 CSS로, 재검증 규칙으로 오는지 — content-type: text/css, cache-control: public, max-age=0, must-revalidate
curl -sI "<주소>/assets/<1에서 나온 이름>.css" | grep -iE "^(content-type|cache-control)"
# 3) 없는 자산 주소는 폴백 HTML이지만 오래 캐시되지 않는지 — content-type: text/html, cache-control: public, max-age=0, must-revalidate
curl -sI "<주소>/assets/g2-no-such-file-0000.js" | grep -iE "^(content-type|cache-control)"
```

**이용자 화면이 깨졌다는 연락을 받으면**:
1. 위 1·2로 서버가 지금 정상인지 본다(배포가 다 퍼지기 전이면 1~2분 뒤 다시).
2. 서버가 정상이면 이용자에게 새로고침을 안내한다. 이 규칙이 들어간 뒤에는 새로고침으로 풀린다.
3. 그래도 그대로면(이 수정 전 배포에서 캐시된 브라우저 등) 강력 새로고침(PC: Ctrl+Shift+R) 또는 브라우저의 이 사이트 데이터 삭제를 안내한다.
- 배포 전에 열어 둔 탭에서 다른 화면으로 옮기면 "화면을 불러오지 못했어요."와 [새로고침]이 나올 수 있다(지난 배포의 화면 코드가 없어짐). 새로고침하면 새 화면 코드를 받는다 — 정상 동작이다([SECURITY §7.2](./SECURITY.md#72-배포-직후-cssjs-자리에-html이-캐시된-사고와-캐시-규칙-2026-12-22)).

## 8. 첫 프리뷰 배포 확인

**2026-11-26 첫 배포에서 확인했다.** 확인한 배포는 Pages의 프로덕션 배포(main)지만, 환경 변수가 개발 프로젝트를 가리키므로(§7) 이 절의 "프리뷰"(개발 프로젝트에 연결된 배포) 확인에 해당한다. `<주소>` = `https://<프로젝트>.pages.dev`. 방법은 `curl -I`(응답 헤더)와 브라우저. 결과는 CHANGELOG와 [TEST_PLAN §4.2](./TEST_PLAN.md#42-실서버-수동-확인-기록-개발용-supabase)에도 남겼다. **[결과]**에 "기록 없음"이라고 적은 것은 아직 확인하지 않은 것이다.

- [ ] 빌드 로그: Node 버전, `[headers] dist/_headers 작성 (connect-src에 https://<ref>.supabase.co 포함)` 줄, `_redirects` 관련 경고 없음, 실패 없음.
  **[결과] 일부** — 첫 빌드 성공(`NODE_VERSION` 없이). 생성된 헤더가 응답에 붙었으므로(아래) 헤더 생성 단계는 돌았다. `미확인:` 로그의 Node 버전·`.nvmrc` 적용 여부(§7). `[headers]` 줄과 경고 유무는 기록 없음.
- SPA 딥링크 — 주소창에 직접 입력 + 새로고침(F5) 모두 앱 화면이 뜨는지:
  - [x] `<주소>/meetings/<실제 모임 id>` — **[결과]** 직접 요청 200 `text/html`(`_redirects` 없이 SPA 폴백 동작)
  - [ ] `<주소>/venues/<실제 공간 id>`(운영 DB에 공간이 없으면 개발 프로젝트에 하나 등록) — **[결과]** 기록 없음
  - [x] `<주소>/admin`(로그인한 관리자로 새로고침 → 관리자 도구, 비로그인 → 로그인 화면) — **[결과]** 직접 요청 200 `text/html`. 로그인 상태별 화면은 기록 없음
  - [ ] `<주소>/no-such-page` → 앱의 404 화면 — **[결과]** 기록 없음
- [x] 응답 헤더:
  ```bash
  curl -sI "<주소>/" | grep -iE "content-security-policy|x-frame-options|strict-transport|permissions-policy|referrer-policy|x-content-type|cross-origin-opener"
  curl -sI "<주소>/meetings/00000000-0000-4000-8000-000000000000" | grep -i content-security-policy
  curl -sI "<주소>/assets/<빌드된 파일 이름>.js" | grep -i cache-control   # 2026-12-22부터 public, max-age=0, must-revalidate(그 전 1년 immutable — §7.2)
  ```
  CSP의 connect-src에 프리뷰용(개발) Supabase origin이 있는지.
  **[결과]** `/` 200. 보안 헤더 7종(CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options, Cross-Origin-Opener-Policy, Strict-Transport-Security)이 설계([SECURITY §7](./SECURITY.md#7-보안-헤더와-csp))대로 붙었다. CSP connect-src = `'self'` + 개발 Supabase origin. `/assets/*.js`는 `Cache-Control: public, max-age=31536000, immutable`. HTML은 `public, max-age=0, must-revalidate`(Cloudflare 기본 — `_headers`에는 HTML 캐시 규칙이 없다). 딥링크 응답의 CSP는 따로 기록하지 않았다.
- [x] (추가) 배포 번들에 개발용 seed가 섞이지 않았는지 — **[결과]** `HANPAN_DEV_SEED_MARKER` 0건.
- [ ] 브라우저 개발자 도구 콘솔에 CSP 위반("Refused to …")이 없는지 — 홈·상세·로그인 → Google 왕복·모임 만들기·관리자.
  **[결과] 일부** — 홈 목록·Google 로그인 왕복·내 모임에서 CSP 위반·오류 0건. 상세·모임 만들기·관리자 화면은 기록 없음.
- [ ] SUIT 글꼴이 적용되는지(Network 탭에서 jsDelivr CSS·woff2가 200). — **[결과]** 기록 없음
- [x] 로그인 → Google → 프리뷰 주소의 `/auth/callback`으로 돌아오는지(Redirect URLs에 프리뷰 주소 등록 필요 — §3.3).
  **[결과]** Redirect URLs에 `<주소>/auth/callback`을 넣기 **전**에는 Site URL(`http://localhost:5173/?code=…`)로 돌아갔다(§3.3). 넣은 **뒤** 테스트 사용자 계정으로 Google 로그인 왕복 성공, 홈 목록·내 모임 정상.

### 8.1 개발용 공유 사이트 운영 메모

2026-11-26부터 `<프로젝트>.pages.dev`의 사이트는 **개발용 Supabase에 연결된 공유·체험용**이다. **운영 출시가 아니다.**

- 데이터는 개발 프로젝트의 것이다(로컬 `.env.local`로 띄운 `npm run dev`, 미리 보기 배포와 같은 DB).
- 로그인: Google 게시 상태가 "테스트 중"이라 **테스트 사용자로 등록한 계정만** 로그인할 수 있다(최대 100명 — §4). 카카오 로그인은 2026-12-04 켰다(§5).
- 운영 출시에는 여전히 운영 Supabase 프로젝트, 정책 확정(이용약관·개인정보처리방침 — 법률 검토), 사용자 승인이 필요하다([NEXT_STEPS §4](./NEXT_STEPS.md#4-운영-배포)). Pages Production 환경 변수를 운영 프로젝트로 바꾸는 것도 그때 한다(§7).
- main에 push할 때마다 이 사이트가 다시 배포되고, CI 결과와 무관하다(§7.1).

**친구에게 공유하기 전 체크**

- [ ] 체험자의 Google 이메일을 테스트 사용자에 추가한다(Google 인증 플랫폼 → 대상 → 테스트 사용자 — §4 3단계). 이메일은 문서·저장소에 적지 않는다.
- [x] 공간 정보를 넣어 둔다 — 2026-12-02~03 보드게임 카페 12곳(아래 "운영 데이터"). 공간은 관리자 도구 공간 탭으로 등록한다([OPERATIONS §4](./OPERATIONS.md#4-공간-정보-등록-기준)).
- [ ] 실제 모임을 넣어 둔다.
- [ ] 알림은 앱 안에서만 보이고 이메일·푸시는 없다고 안내한다(급한 일정 변경·취소는 모임장이 따로 알려야 한다).
- [ ] 개인정보처리방침이 법률 검토 전 **초안**이라는 점을 알린다(`/policies/privacy` — 초안 배너).

**운영 데이터(2026-12-02~03)**

- 공유 사이트 관리자 화면으로 보드게임 카페 12곳을 등록·정리했다. 관리자 공간 등록·수정이 실서버에서 저장되는 것도 이로써 확인했다(제약 오류 문구는 §6.1대로 미확인).
- 넣은 것은 사실 정보뿐이다: 대표 전화·주소(프랜차이즈 공식 매장 목록 또는 지도 서비스의 장소 정보), 좌표(카카오 장소·주소 검색 결과), 네이버 지도·카카오맵 장소 링크, 정보 확인일. 지도 서비스의 사진·리뷰·영업시간 문구는 넣지 않았다([OPERATIONS §4](./OPERATIONS.md#4-공간-정보-등록-기준)).
- 개별 상호·전화번호는 이 공개 저장소에 적지 않는다(개수만 기록).
- 월평동 공간 1곳은 권역 추가 전에 넣어 둔산·탄방에 들어가 있다. 새 프론트(권역 10개) 배포 직후 관리자 공간 탭에서 "월평·갈마"로 옮긴다([§3.2.3](#323-마이그레이션-12-적용--push-순서-대전-권역-추가-2026-12-03), [OPERATIONS §4.1](./OPERATIONS.md#41-권역-고르는-기준-2026-12-03)).

## 9. 배포 직후 스모크 체크리스트 (운영)

운영 배포는 사용자 승인 후에만 한다. 배포 직후 운영 주소에서 15분 안에 끝낼 수 있는 범위:

- [ ] 홈이 뜨고 "개발용 예시 데이터" 띠가 **없다**. 빈 목록이면 빈 상태 안내가 보인다.
- [ ] 로그인 왕복: Google → `/auth/callback` → (처음이면) 최초 설정 → 원래 화면. 주소창에 `code=`가 남지 않는다.
- [ ] 모임 생성 → 상세 화면.
- [ ] 다른 계정으로 신청(승인제 모임) → 모임장 계정에서 승인 → 신청자 화면에 "참가 확정".
- [ ] 신고 1건 접수 → "신고가 접수됐어요" → 관리자 계정 `/admin` 신고 탭에 보임 → 처리 상태 저장. (테스트 모임·신고는 끝나고 관리자가 숨김·취소·기각 처리하고 운영 기록에 남긴다)
- [ ] 일반 계정으로 `/admin` → "접근 권한이 없어요".
- [ ] 헤더 확인: §8의 `curl -sI` 3개(운영 주소, connect-src에 운영 Supabase origin).
- [ ] 스타일·스크립트가 HTML로 오지 않는지: §7.2의 `curl` 3개(CSS는 `text/css`, `/assets/*`는 `public, max-age=0, must-revalidate`). 화면이 깨져 보이면 1~2분 뒤 새로고침해 다시 본다.
- [ ] 딥링크 새로고침: `/meetings/<id>`, `/venues/<id>`, `/admin`.
- [ ] 로그아웃 후 보호 화면이 로그인을 요구한다.
- 하나라도 실패하면 §10 롤백을 검토한다.

## 10. 롤백

**앱(Cloudflare Pages)**
- Pages 프로젝트 → 배포(Deployments) 목록에서 직전 정상 운영 배포를 골라 "이 배포로 롤백"(Rollback to this deployment). 정적 파일만 바뀌므로 즉시 반영된다. `미확인:` 메뉴 이름.
- 롤백한 배포는 그 배포 당시의 환경 변수 값이 들어간 빌드다. 환경 변수만 잘못 바꾼 경우에는 값을 고친 뒤 **재배포**(재빌드)해야 반영된다.
- 원인 커밋을 되돌리거나 고친 뒤 다시 배포한다. main에 push하면 자동으로 다시 배포된다(§7.1) — 롤백한 뒤에도 다음 push가 새 배포를 만든다.

**DB(Supabase) — 마이그레이션은 앞으로만 진행한다**
- 되돌리는(down) 마이그레이션은 만들지 않는다. 운영 DB에서 즉석 SQL로 되돌리지 않는다.
- 원칙:
  1. 운영에 새 마이그레이션을 적용하기 **직전에** `pg_dump` 백업을 받는다([OPERATIONS §8](./OPERATIONS.md#8-백업)).
  2. 마이그레이션은 가능하면 **추가만**(새 함수·컬럼 추가, 기존 시그니처 유지) 하도록 작성해, 앱을 이전 배포로 롤백해도 DB와 맞게 한다. 함수 시그니처를 바꾸거나 지우는 마이그레이션(예: 마이그레이션 6의 `list_public_meetings` drop·재생성)은 앱 배포와 같이 적용하고, 롤백 시 앱과 DB가 맞는지 먼저 확인한다.
  3. 문제가 생기면 **수정 마이그레이션을 새로 작성**해 개발 프로젝트에서 DB 테스트(`npm run test:db`)와 수동 확인 후 운영에 적용한다(fix-forward).
  4. 데이터가 손상됐을 때만 백업에서 복원한다. 복원하면 백업 이후의 데이터(가입·모임·신청)가 사라진다 — 영향 범위를 기록하고 이용자 공지를 검토한다. 복원 절차는 개발 프로젝트에서 먼저 시험한다.
  5. 운영 DB에서 즉석 수정 SQL을 실행했다면 같은 내용을 마이그레이션 파일로 남기고 운영 기록에 적는다.
- `미확인:` Supabase 플랜별 자동 백업·시점 복구(PITR) 제공 범위([OPERATIONS §8](./OPERATIONS.md#8-백업)).

## 11. 배포 전 체크리스트

- [ ] `npm run verify` 통과(타입·린트·단위·DB(계약 포함)·빌드·seed 점검·산출물 점검) — 결과를 CHANGELOG에 기록
- [ ] 카카오맵을 켤 거라면: Pages 환경 변수 `VITE_KAKAO_MAP_JS_KEY`(JavaScript 키), 플랫폼 Web 사이트 도메인에 운영 주소 등록, §5.1 실제 키 체크리스트. 켜지 않으면 비워 둔다(CSP 그대로)
- [ ] `npm run test:e2e`, `npm run test:csp`, `npm run check:builds` 통과(배포할 커밋의 GitHub Actions CI 통과로 대신할 수 있다 — `npm run test:tz` 포함). CI와 Pages 배포는 독립이라 CI 결과가 배포를 막지 않는다(§7.1)
- [ ] 자동 배포·CI 연결 방식 결정(§7.1, [NEXT_STEPS #14](./NEXT_STEPS.md#1-사용자-결정-필요))
- [ ] `dist/`에 실제 비밀 키 값이 없음 — `npm run check:dist`(role이 anon이 아닌 JWT·`sb_secret_` 키 값이 있으면 실패)
- [ ] 운영 Supabase: 마이그레이션 적용, 모든 테이블 RLS 활성, seed 미적용
- [ ] Auth Site URL·Redirect URLs(운영은 정확한 주소만), Google(·Kakao) 로그인 왕복 확인
- [ ] Kakao를 켤 거라면(§5): Kakao 앱 리다이렉트 URI에 **운영** 프로젝트의 Supabase 콜백 추가(ref가 다르다), 운영 Supabase Kakao provider(Client ID = REST API 키, Client Secret = "카카오 로그인"용 코드), 동의항목 3개, Production `VITE_AUTH_KAKAO_ENABLED=true` 후 재배포
- [ ] 관리자 1명 이상 지정, 관리자 화면 접근 확인
- [ ] 프리뷰 배포 확인(§8) 전부 통과(2026-11-26 개발용 공유 배포에서 대부분 확인 — 남은 항목은 §8)
- [ ] 프로덕션 환경 변수가 운영 프로젝트를 가리킴(프리뷰와 섞이지 않음). 2026-11-26 현재는 프로덕션·미리 보기 모두 개발 프로젝트다(§7) — 바꾼 뒤 재배포
- [ ] `BLOCKED:` 운영 이메일 확정, 정책 문서 운영자·법률 검토
- [ ] 백업 절차 1회 시험([OPERATIONS §8](./OPERATIONS.md#8-백업))
- [ ] 출시 전 결정 항목([NEXT_STEPS §1](./NEXT_STEPS.md#1-사용자-결정-필요)) 처리
- [ ] 사용자 승인

## 12. 백업·장애 대응

[OPERATIONS §8 백업](./OPERATIONS.md#8-백업), [§9 장애·사고 체크리스트](./OPERATIONS.md#9-장애사고-체크리스트), [§7 모니터링](./OPERATIONS.md#7-모니터링-최소안)으로 옮겼다(Phase 5).
