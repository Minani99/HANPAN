# 보안 설계

상태: 앱 안 알림 권한 (2026-12-29 — §3.1·§3.4, 마이그레이션 14). 이전: 캐시 규칙 수정 (2026-12-22 — 배포 직후 `/assets/*`의 CSS·JS 자리에 SPA 폴백 HTML이 1년 캐시된 사고, `/assets/*`는 매번 재검증·해시 없는 파일은 1시간·자산 이름 세대 접두어 §7.2). 이전: 앱 안 의견 보내기 (2026-12-22 — 마이그레이션 13: 권한 표 §3, 결정·잔여 위험 §3.3, 입력 검증 §5, `VITE_FEEDBACK_URL`의 바뀐 용도 §6, 하루 10건 제한 §10, 로그 §11). 이전: 베타·앱 출시 준비 (2026-12-07 — 의견 보내기 외부 링크와 `VITE_FEEDBACK_URL` 검사 §6, 안드로이드 앱 서명 키·지문 §4, `_headers`의 `/og-image.png`·`/.well-known/assetlinks.json` 규칙과 빌드 점검 §7, 공개 변수 목록 §14). 이전: 카카오맵 실서버 확인 반영 (2026-12-03 — 고친 CSP 빌드를 공유 사이트에 배포한 뒤 지도·마커·주소 검색 동작, CSP 위반·콘솔 오류 없음, §7.1·§13). 이전: 카카오맵 CSP 호스트 수정 (2026-12-02 — 실제 키로 받은 로더 설정대로 `kakaocdn.net` 호스트, §7.1). 이전: 공간 연락처·지도 반영 (2026-12-02 — 카카오맵 JavaScript 키(공개·도메인 제한)와 서버 전용 키 이름 가드 §4, 지도 링크 허용 접두사·전화 링크 §6, 키가 있는 빌드에만 카카오 출처를 더하는 CSP와 SDK 점검 근거 §7.1, 마이그레이션 11). 이전: 모임 후기·평점 반영 (2026-11-30 — 후기 악용·개인정보·익명 집계·긍정 태그·작성자 id 결정 §3.2, 마이그레이션 10). 실제 Cloudflare Pages 응답 헤더 7종과 Redirect URL 허용 목록 밖 origin 동작을 2026-11-26 배포에서 확인한 결과를 §2·§7·§8·§13에 반영. 이전: 개발용 Supabase 첫 연결 반영 (2026-11-26 — 키 형식(publishable/secret) 확인, 실환경 확인 범위 §13). 이전: Phase 5 반영 (2026-11-25 — 관리자 권한에 계정 상태 반영(마이그레이션 9), 보안 헤더 빌드 생성·CSP 스모크 테스트, 역할×동작 매트릭스 보강(DB 테스트), 코드·산출물 감사). DB 규칙은 PGlite 테스트, 어댑터는 계약 테스트로 확인했다. 실제 Supabase는 개발 프로젝트에서 일부만 재확인했고(§13), Cloudflare Pages는 개발 프로젝트에 연결된 공유용 배포에서 응답 헤더를 확인했다(§7).

이 문서는 설계 의도와 점검 계획이다. 보안이 "검증 완료"되었다는 뜻이 아니다. 실제 점검 결과는 [TEST_PLAN](./TEST_PLAN.md)과 [CHANGELOG](./CHANGELOG.md)에 기록한다.
관련 문서: [DB_SCHEMA](./DB_SCHEMA.md) · [ARCHITECTURE](./ARCHITECTURE.md) · [DEPLOYMENT](./DEPLOYMENT.md) · [OPERATIONS](./OPERATIONS.md)

## 1. 전제

- 브라우저 번들과 anon(또는 publishable) 키는 공개된다. 누구나 PostgREST·RPC를 직접 호출할 수 있다고 가정한다.
- 따라서 **보호 경계는 Postgres(RLS, 권한, RPC 내부 검사, 제약조건)뿐**이다. 클라이언트 검사·버튼 비활성화는 사용성 목적이다.
- 별도 서버가 없다. service role 키를 쓰는 코드는 저장소에 없다.

## 2. 위협 모델 요약

| 자산 / 위협 | 공격 예 | 대응 | 상태 |
|---|---|---|---|
| 모임 데이터 변조 | 다른 사람 모임을 PostgREST로 직접 update/delete | 테이블 DML 권한 revoke, 쓰기는 RPC만, RPC가 `auth.uid()`로 모임장 확인 | PGlite DB 테스트 통과(`permissions.test.ts`). 실환경: 개발 프로젝트에서 anon의 meetings INSERT 권한 없음만 SQL로 확인(2026-11-26), PostgREST 직접 호출은 미확인 |
| 정원 초과·중복 신청 | 동시 요청, 재전송, 직접 insert | 모임 행 `for update` 잠금, `unique (meeting_id, user_id)`, `confirmed_count <= max` check | 순차·제약은 DB 테스트 통과. 진짜 동시성은 실DB 필요(`scripts/race-test.ts` 미실행 — 개발 프로젝트 준비됨) |
| 관리자 권한 탈취 | 클라이언트에서 role 값 조작, admin_roles insert | admin_roles에 anon/authenticated 권한·정책 없음, `is_admin()`(admin_roles 행 + active 계정)만 사용, 부여는 SQL Editor | DB 테스트 통과(JWT claim·`is_admin` 키로 불가) |
| 개인정보 노출 | 참가자 목록·이메일·계정 상태·신고 내용 조회 | profiles는 공개 컬럼만 grant(`status` 제외 — 본인은 `get_my_profile`), 참가자 행은 본인·모임장·관리자만, 이메일은 auth.users에만, reports는 신고자·관리자만(`admin_note`·`handled_by` 제외) | DB 테스트 통과 |
| XSS | 모임 소개에 스크립트·악성 링크 | React 기본 이스케이프, `dangerouslySetInnerHTML` 금지, 사용자 텍스트 자동 링크 없음, CSP(`script-src 'self'`, unsafe-inline·unsafe-eval 없음) | 소스 감사 단위 테스트(§14), 빌드 결과 CSP 스모크 위반 0건(§7). 실제 Pages 응답에 CSP를 포함한 헤더 7종이 설계대로 붙는 것을 확인(2026-11-26, [DEPLOYMENT §8](./DEPLOYMENT.md#8-첫-프리뷰-배포-확인)) |
| 세션 탈취 | XSS로 localStorage 토큰 탈취 | XSS 방지 + CSP. supabase-js 기본 저장소가 localStorage임을 위험으로 기록 | 잔여 위험 |
| Open redirect | `returnTo=//evil.example` | 내부 경로 검증(`src/lib/returnTo.ts`), OAuth `redirectTo`는 `{현재 origin}/auth/callback` 고정, Supabase Redirect URL 허용 목록 | 단위 테스트 통과. 개발 프로젝트 Redirect URLs는 정확한 로컬 주소 2개만 등록(2026-11-26, 와일드카드 없음). 운영은 `BLOCKED:` |
| 스팸·남용 | 모임·신고 대량 생성 | RPC 레이트 리밋(§10), 목록 페이지 크기 제한(1~50) | DB 테스트 통과 |
| 개발 데이터 유출 | 예시 데이터가 운영에 노출 | mock 동적 import, `check:seed`(`scripts/seed-needles.json`의 마커 검색), seed.sql 운영 적용 금지, `db:bundle`은 seed 제외 | `npm run verify`에 포함, Supabase env를 넣은 빌드에서도 통과 확인 |
| 비밀키 유출 | service role 키를 `VITE_` 변수나 Git에 넣음 | §4 규칙, `.gitignore`, 키 가드(빌드 중단 + 런타임 거부) | 키 가드 단위 테스트 통과. Git·운영 규칙은 사람이 지킴 |
| 클릭재킹 | iframe에 서비스 삽입 | `frame-ancestors 'none'`, `X-Frame-Options: DENY` | 빌드 때 `_headers` 생성(§7), 미리보기 응답 헤더 확인(CSP 스모크). 실제 Pages 응답에서도 두 헤더 확인(2026-11-26) |
| 후기 악용(마이그레이션 10) | 참가하지 않은 모임에 후기, 같은 모임에 여러 개, 보복성 낮은 점수로 모임장 공격, 비방·연락처·광고 한 줄 평 | 자격(확정·결석 아님·종료 후 14일·취소/숨김 아님·active)을 RPC가 검사, `unique (meeting_id, reviewer_id)`, **사람에게 숫자 평점 없음**(모임장은 긍정 태그 익명 집계만), 운영자 숨김(사유 필수·감사 기록), 후기 작성자 신고(§3.2) | DB 테스트(`reviews.test.ts` 자격 매트릭스·입력 검증·숨김 집계), 계약 테스트 |
| 후기 작성자 식별·역추적 | 공개 응답에서 작성자 user id를 모아 다른 활동과 연결, 칭찬 태그를 남긴 사람 추적 | 후기 테이블 grant 없음(RPC만), 공개 RPC 출력에 작성자 id 없음(닉네임만), 칭찬은 개수만 공개, 신고는 후기 id로 접수(§3.2) | DB 테스트(공개 출력 키·id 미포함 검사) |
| 관리자 화면 우회 | `/admin` 직접 접근, SessionUser.isAdmin을 개발자 도구로 바꿈, 관리자 RPC·테이블 직접 호출 | 화면 확인은 사용성용. 모든 관리자 조회 RPC(`admin_*`)는 `is_admin()` 아니면 `NOT_ADMIN`, 공간·카테고리 쓰기는 RLS `is_admin()`(insert 42501, update 0행). 관리자 메뉴는 헤더·내비에 노출하지 않음 | DB 테스트·계약 테스트 통과(`venues-admin.test.ts`, 계약 '관리자'). E2E로 일반 계정 권한 없음 화면 확인 |
| 관리자 쓰기 추적 누락 | 공간·카테고리를 테이블 직접 DML로 바꿔 기록이 남지 않음 | after 트리거 `_audit_admin_table_change`(security definer)가 actor·바뀐 필드 이름을 audit_logs에 기록(SQL Editor 수정도 actor null로 기록). `created_by`는 before 트리거가 요청자로 고정 | DB 테스트 통과 |
| 외부 링크 악용 | 공간 링크에 `javascript:`·피싱 주소, 새 창의 `window.opener` 악용 | DB check `^https://`, 관리자 폼 Zod(https만), 응답 검증에서 https 아닌 링크 버림, 렌더 직전 `safeExternalUrl`(https·호스트 필수·user:pass 거부·500자), `target="_blank" rel="noopener noreferrer"` | 단위·컴포넌트·E2E 통과 |
| 정책 문서 렌더 XSS | 마크다운에 HTML·스크립트 삽입 | 자체 부분집합 파서 — HTML 해석 없음, React 요소만(`dangerouslySetInnerHTML` 없음), 내부 경로만 링크 | 컴포넌트 테스트(스크립트 태그가 요소가 되지 않음) |

## 3. 역할별 권한 매트릭스

상세 GRANT·RLS는 [DB_SCHEMA §7~8](./DB_SCHEMA.md#7-권한-grant). 아래 표의 각 칸은 PGlite DB 테스트(`npm run test:db`, [TEST_PLAN §5](./TEST_PLAN.md#5-db-테스트-목록-pglite))로 확인했다(2026-11-25 Phase 4 기준 DB 테스트 216개 통과 — 어댑터 계약 테스트 26개 포함). 실제 Supabase에서는 개발 프로젝트에서 RLS·anon 권한 일부만 SQL로 재확인했다(2026-11-26, §13). 역할별 거부를 실제 PostgREST로 확인하는 일은 남아 있다.

| 동작 / 데이터 | 방문자(anon) | 로그인 사용자 | 모임장(본인 모임) | 관리자 | DB 구현 |
|---|---|---|---|---|---|
| 모임 목록·상세(숨김 제외) | O | O | O | O | `list_public_meetings`·`get_meeting`(security invoker), meetings select |
| 숨김 모임 조회 | X | X | O(상세만) | O(상세만) | meetings RLS. 공개 목록에는 아무에게도 안 나옴 |
| 참가자 목록(닉네임·신청 메시지) | X | 본인 행만 | O | O | `list_meeting_participants`(아니면 `NOT_HOST`), meeting_participants RLS |
| 공개 프로필(닉네임·권역·소개·관심 장르·가입일) | O | O | O | O | profiles 컬럼 단위 grant |
| 계정 상태(`profiles.status`) | X | 본인만(`get_my_profile`) | - | O(`admin_search_users`) | status 컬럼 grant 없음 |
| `user_private`(약관 동의·탈퇴 요청 시각) | X | 본인만 | - | X(정책 없음) | RLS `user_id = auth.uid()` |
| 이메일 | X | 본인 세션 정보만 | X | X(Supabase 대시보드에서만) | public 스키마에 저장 안 함 |
| 모임 생성 | X | O(active·온보딩 완료, 레이트 리밋) | - | O(같은 규칙) | `create_meeting` |
| 모임 수정·모집 마감 | X | X(`NOT_HOST`) | O(시작 전, restricted 불가) | X | `update_meeting`, `set_meeting_recruiting` |
| 모임 취소 | X | X(`NOT_HOST`) | O(시작 전, restricted도 허용) | O(종료 전) | `cancel_meeting` |
| 참가 신청 | X | O(active·온보딩 완료) | 본인 모임 불가(`OWN_MEETING`) | O(일반 사용자로서) | `apply_to_meeting` |
| 본인 신청 취소 | X | O(시작 전, restricted도 허용) | 본인 모임 불가 | O | `cancel_my_application` |
| 승인·거절·출석 체크 | X | X(`NOT_HOST`) | O(restricted 불가) | X | `decide_participant`, `mark_attendance` |
| 신고 접수 | X | O(온보딩 완료, restricted도 허용) | O | O | `submit_report` |
| 신고 조회 | X | 본인 신고(`admin_note`·`handled_by` 제외) | - | 전체(`admin_list_reports`) | reports 컬럼 grant + RLS |
| 신고 처리, 모임 숨김, 계정 제한 | X | X(`NOT_ADMIN`) | X | O | `admin_*` |
| 공간 공개 조회 | 공개만 | 공개만 | 공개만 | 공개만(공개 화면) | `list_public_venues`·`get_venue`(invoker + `is_public` 명시) |
| 관리자 목록(모임 전체·신고 화면용·공간 비공개 포함·카테고리 비활성 포함) | X(42501) | X(`NOT_ADMIN`) | X | O | `admin_list_meetings`·`admin_list_report_items`·`admin_list_venues`·`admin_list_categories` |
| 공간·카테고리·게임 쓰기 | X | X(RLS 거부: insert 42501, update·delete 0행) | X | O(직접 DML, RLS, 감사 트리거) | `is_admin()` 정책 + `venues_before_write`·`*_audit` 트리거 |
| 권역(regions) 쓰기 | X | X | X | X(마이그레이션·SQL Editor만) | grant 없음 |
| 감사 로그 조회 | X | X(0행) | X | O | audit_logs RLS |
| 게임 페이지·평점·후기 목록·모임장 칭찬(마이그레이션 10) | O | O | O | O | `get_game`·`list_public_games`·`list_game_reviews`·`get_host_praise`(definer + 숨김·비활성 명시 필터, 작성자 id 없음) |
| 후기 작성·수정 | X | 자격 있을 때(확정·결석 아님·종료 후 14일, active) | 본인 모임은 게임 별점만(칭찬 태그 불가) | 일반 사용자 규칙 | `upsert_meeting_review` |
| 후기 삭제 | X | 자기 후기, 기간 안(restricted도 허용) | 같음 | 같음 | `delete_my_meeting_review` |
| 후기 테이블 직접 select·DML | X(42501) | X(42501) | X | X(RPC만) | meeting_reviews grant·정책 없음 |
| 후기 숨김·관리자 후기 목록·비활성 포함 게임 목록 | X(42501) | X(`NOT_ADMIN`) | X | O | `admin_set_review_hidden`·`admin_list_reviews`·`admin_list_games` |
| 의견 보내기(마이그레이션 13) | X(42501) | O(최초 설정 완료, restricted도 허용, 탈퇴 요청 X, 24시간 10건) | O | O | `submit_feedback` |
| 의견 테이블 직접 select·DML(본인 의견 포함) | X(42501) | X(42501) | X | X(RPC만) | feedback grant·정책 없음 |
| 의견 목록·상태 변경 | X(42501) | X(`NOT_ADMIN`) | X | O(작성자는 닉네임만, 상태 변경은 audit) | `admin_list_feedback`·`admin_update_feedback` |
| 앱 안 알림·알림 설정(마이그레이션 14) | X(42501) | 본인 것만(restricted 허용, 탈퇴 요청 X) | 본인 것만 | 본인 것만 | `list_my_notifications` 등 5개, 두 테이블 grant·정책 없음 |
| 관리자 지정·해제 | X | X | X | X(SQL Editor만) | admin_roles grant·정책 없음 |
| 테이블 직접 insert/update/delete(모임·참가·프로필·신고) | X | X | X | X(RPC만) | grant 없음 → 42501 |

- 방문자의 로그인 필요 RPC 호출은 EXECUTE 권한이 없어 42501로 실패한다(`AUTH_REQUIRED`가 아님). 로그인 역할인데 JWT sub가 없으면 `AUTH_REQUIRED`.
- 관리자 여부는 `admin_roles` 행 **그리고 계정 상태 active**로만 판단한다(`is_admin()`, 마이그레이션 9). JWT claim(`app_metadata` 등)이나 `update_my_profile`의 `is_admin` 같은 키로는 관리자가 될 수 없다(테스트로 확인).
- 탈퇴 요청(`deletion_requested`) 계정은 모든 쓰기 RPC가 `ACCOUNT_DELETION_REQUESTED`로 거부한다. 관리자 RPC는 `is_admin()`이 false가 되어 `NOT_ADMIN`으로 거부한다(마이그레이션 9).
- 프론트 어댑터는 세션이 없으면 로그인 필요 RPC를 아예 부르지 않는다(보호 경계가 아니라 불필요한 42501을 피하려는 것). 어댑터가 실제 SQL 함수와 같은 오류 코드를 받는지는 계약 테스트(`supabase/tests/adapter-contract.test.ts`)로 확인했다.

### 3.1 역할 × 동작 매트릭스와 근거 테스트 (Phase 5)

PGlite DB 테스트(`supabase/tests/`) 기준. O = 허용, X = 거부(괄호는 오류 코드). 근거는 `파일 › 테스트 이름(앞부분)`. 2026-11-25 실행: DB 테스트 **13개 파일 232개 통과**(Phase 5 검수 반영 후).
"일반 사용자"는 active·최초 설정 완료, "모임장"은 본인 모임 기준. 이용 제한·탈퇴 요청 행의 빈 칸은 Phase 5에 `account-status.test.ts`를 추가해 채웠다.

| 역할 \ 동작 | 조회(목록·상세) | 모임 생성 | 모임 수정·모집 마감 | 모임 취소 | 신청 | 본인 신청 취소 | 승인·거절 | 출석 체크 | 신고 | 관리자 기능 |
|---|---|---|---|---|---|---|---|---|---|---|
| 비로그인(anon) | O — `public-read › anon 목록·상세` | X(42501) — `permissions › 비로그인(anon)`(쓰기·로그인 RPC EXECUTE 거부) | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음 | X(42501) — 같음, `venues-admin › 관리자 조회 RPC … anon 42501` |
| 일반 사용자 | O — `public-read`(숨김 모임은 X) | O — `meetings › 모임과 모임장 참가 행을 만들고` | 남의 모임 X(`NOT_HOST`) — `permissions › update/cancel/set_recruiting/decide/…` | 남의 모임 X(`NOT_HOST`) — 같음 | O — `participation › auto + 자리 있음 → confirmed` | O — `participation › 확정 취소 시 카운트 감소` | X(`NOT_HOST`) — `permissions › update/cancel/…`, `게스트(참가자)도 모임장 권한 RPC를 쓸 수 없다` | X(`NOT_HOST`) — 같음, `participation › 종료 7일 이후 … 모임장 아님 NOT_HOST` | O — `reports-admin › 모임·사용자 신고 접수` | X(`NOT_ADMIN`) — `permissions › 일반 계정은 admin_* RPC에서 NOT_ADMIN`, 공간·카테고리 쓰기 RLS |
| 모임장(본인 모임) | O(숨김 처리된 본인 모임 상세 포함) — `public-read › 숨김 모임 노출 범위` | O | O(시작 전) — `meetings › 모임장은 전체 필드를 갱신`, `open ↔ closed 전환` | O(시작 전) — `meetings › 게스트 pending/confirmed/waitlisted → meeting_cancelled` | 본인 모임 X(`OWN_MEETING`) — `participation › 자기 모임 OWN_MEETING` | 본인 모임 X(`OWN_MEETING`) — `participation › 신청 없음 NOT_APPLIED, 모임장 OWN_MEETING` | O — `participation › 거절 → rejected`, `pending은 자리를 차지하지 않는다` | O(시작 후~종료 7일) — `participation › 진행 중·종료 7일 이내 허용` | 본인·본인 모임 X(`CANNOT_REPORT_SELF`) — `reports-admin › 자기 자신·자기 모임 신고` | X(`NOT_ADMIN`) |
| 관리자(active) | O(숨김 모임 상세 포함) — `public-read › 숨김 모임 노출 범위` | O(일반 규칙) — `account-status › 관리자 행` | 남의 모임 X(`NOT_HOST`) — `account-status › 관리자 행` | O(종료 전) — `meetings › 관리자는 종료 전까지 가능`, `account-status › 관리자 행` | O(일반 규칙) — `account-status › 관리자 행` | O(일반 규칙) | X(`NOT_HOST`) — `account-status › 관리자 행` | X(`NOT_HOST`) — `account-status › 관리자 행` | O — `account-status › 관리자 행` | O — `reports-admin › 관리자 RPC`, `venues-admin`, `permissions › 공간·카테고리·게임 … 관리자는 쓸 수 있다` |
| 이용 제한(restricted) | O — `account-status › 조회는 계정 상태와 무관` | X(`ACCOUNT_RESTRICTED`) — `meetings › 계정 상태` | X(`ACCOUNT_RESTRICTED`) — `meetings › 이용 제한된 모임장은 수정·모집 마감 불가` | O(시작 전) — `meetings › 이용 제한된 모임장도 취소는 할 수 있다`, `account-status › 모임장: 출석 체크` | X(`ACCOUNT_RESTRICTED`) — `participation › 이용 제한 ACCOUNT_RESTRICTED`, `reports-admin › admin_set_user_status` | O — `participation › 이용 제한 계정도 본인 신청은 취소` | X(`ACCOUNT_RESTRICTED`) — `participation › 이용 제한된 모임장은 승인 불가` | X(`ACCOUNT_RESTRICTED`) — `account-status › 모임장: 출석 체크` | O — `reports-admin › 이용 제한 계정도 신고 가능` | X(`NOT_ADMIN`) — `account-status › 이용 제한 › 관리자 기능`. **관리자 역할이 있어도 X** — `account-status › 관리자 계정의 상태` |
| 탈퇴 요청(deletion_requested) | O — `account-status › 조회는 계정 상태와 무관` | X(`ACCOUNT_DELETION_REQUESTED`) — `meetings › 계정 상태`, `profile-account › 멱등이며 이후 쓰기 RPC` | X(같은 코드) — `account-status › 탈퇴 요청 후: … 모임장 RPC 5종` | X(같은 코드) — 같음(시작 전 주최 모임은 탈퇴 요청 때 자동 취소) | X(같은 코드) — `profile-account › 멱등이며 이후 쓰기 RPC` | X(같은 코드) — 같음 | X(같은 코드) — `account-status › 탈퇴 요청 후` | X(같은 코드) — 같음 | X(같은 코드) — `reports-admin › … 탈퇴 요청은 불가` | X(`NOT_ADMIN`) — `account-status › 탈퇴 요청 › 관리자 기능`. **관리자 역할이 있어도 X** — `account-status › 관리자 계정의 상태` |

- 이용 제한 계정은 탈퇴 요청을 할 수 있다(`account-status › 탈퇴 요청은 할 수 있다`). 프로필 수정은 이용 제한·탈퇴 요청 모두 불가(`profile-account › 이용 제한 계정은 프로필을 바꿀 수 없다`, `멱등이며 …`).
- 프론트 어댑터 경로(실제 어댑터 → SQL)는 계약 테스트(`adapter-contract.test.ts`)가 비로그인·일반·관리자·탈퇴 요청을 다시 확인한다. 이용 제한·탈퇴 요청 상태 관리자는 Supabase 어댑터와 mock이 같은 결과(관리자 메서드 `NOT_ADMIN`, 세션 `isAdmin` false, 숨김 모임 null)인지 단언한다.
- **관리자 계정의 상태(Phase 5 검수에서 결정·반영)**: Phase 5 점검에서 관리자 RPC·관리자 테이블 쓰기가 `admin_roles` 행만 보고 계정 상태를 보지 않는 것을 발견했다(이용 제한·탈퇴 요청 상태 관리자도 관리자 기능 사용 가능). 새 마이그레이션 `20261124000900_admin_requires_active.sql`이 `is_admin()`을 "admin_roles 행 + `profiles.status = 'active'`"로 바꿨다(기존 파일은 그대로, `create or replace` — 정책은 함수를 OID로 참조하므로 다시 만들 필요 없음). 이 함수를 쓰는 모든 곳이 따라 바뀐다: 관리자 RPC → `NOT_ADMIN`, venues·categories·games 쓰기 RLS 거부, 숨김 모임·비공개 공간·남의 신고·감사 로그 조회 불가, 관리자 취소 불가, `get_my_profile().isAdmin` false. active로 되돌리면 `admin_roles` 행이 그대로라 바로 복구된다. mock도 같은 규칙(`hasAdminPower`). 관리자는 자기 계정을 이용 제한할 수 없으므로(`admin_set_user_status`가 본인 대상 거부 — `VALIDATION_FAILED`/`user_id`) 실수로 자기 권한을 잃지 않는다. 테스트: `account-status › 관리자 계정의 상태`(DB), `adapter-contract › … 상태인 관리자`(Supabase 어댑터 = mock), `src/data/mock/phase4.test.ts`, E2E(`e2e/a11y.spec.ts` — 이용 제한된 관리자 `/admin` 권한 없음).

### 3.2 후기·평점 (마이그레이션 10)

- **사람에게 숫자 평점을 매기지 않는다.** 모임장에게는 긍정 칭찬 태그(허용 목록 6개 — 시간 약속·룰 설명·분위기·공지·초보 배려·또 함께)만 고를 수 있고, 공개되는 것은 모임장별 "칭찬 N"과 태그별 개수뿐이다. 이유:
  - 보복 평점: 신고·거절·출석 처리에 대한 앙갚음으로 낮은 점수를 주는 일을 구조적으로 막는다(낮은 점수 자체가 없다).
  - 명예훼손: 사람에 대한 부정 평가는 사실 확인이 어렵고, 공개되면 운영자가 진위를 판단하기 전에 피해가 생긴다. 부정 경험은 **신고**(운영자만 확인, 신고자 비공개)로 받는다 — 후기 대화상자에 "불편했던 점은 신고로 알려 주세요(운영자만 확인)"와 신고 버튼을 둔다.
  - 신규 모임장 진입 장벽: 점수가 없으면 "0점·별점 없음"이 처음 모임을 여는 사람에게 불리하게 보이지 않는다. 칭찬이 없으면 표시하지 않는다.
- **익명 집계**: 칭찬 태그는 누가 남겼는지 공개 RPC가 내보내지 않는다(`get_host_praise`는 개수만). 모임장 본인의 자기 칭찬은 RPC가 거부하고, 소유자 권한으로 넣은 행이 있어도 집계에서 뺀다(`reviewer_id <> host_id`). 표본이 아주 적은 모임장(칭찬 1~2개)은 같은 모임 참가자 수가 적으면 누가 남겼는지 추측될 수 있다 — 개수만 보이고 태그가 긍정뿐이라 피해가 작다고 판단했다(잔여 위험으로 기록).
- **게임 평가만 공개**: 별점·난이도·한 줄 평은 게임(시나리오)에 대한 평가로 게임 페이지에 공개된다. 공개 목록은 한 줄 평이 있는 후기만, 집계는 별점이 있는 모든 비숨김 후기. 숨긴 후기·숨긴 모임의 후기는 목록과 집계(평점·칭찬) 모두에서 빠진다. 스포일러 표시 후기는 화면이 가려 두고 사용자가 펼친다(가림은 사용성 기능이지 접근 제어가 아니다 — 응답에는 본문이 들어 있다).
- **작성자 id 노출 결정 — 안 2(후기 id로 신고)를 택했다.** 공개 출력(`list_game_reviews`)에는 `reviewer_id`를 넣지 않고 닉네임만 넣는다. 신고는 `submit_review_report(p_review_id, …)`가 후기 id를 받아 서버에서 작성자를 찾는다.
  - 안 1(공개 출력에 작성자 id 포함)은 닉네임이 이미 공개라 위험이 낮지만, 사용자 id는 닉네임과 달리 바뀌지 않는 식별자라 여러 후기·다른 화면의 활동을 기계적으로 묶는 데 쓰일 수 있다. 신고 한 기능을 위해 모든 방문자에게 id를 줄 이유가 없다.
  - 안 2의 걱정(reports 스키마 변경 — enum 추가)은 **enum을 늘리지 않는 방식**으로 피했다: 신고는 기존 `target_type = 'user'`(대상 = 작성자)로 접수하고, 어떤 후기인지는 새 nullable 컬럼 `reports.target_review_id`(FK, on delete set null)에 남긴다. 같은 트랜잭션에서 새 enum 값을 쓰면 실패하는 문제가 아예 생기지 않고, 마이그레이션 10을 마이그레이션 1~9 뒤에 한 트랜잭션으로 적용해도 성공한다(`bundle.test.ts`). 접수 규칙은 내부에서 기존 `submit_report`를 그대로 호출해 같다(이용 제한 허용·자기 신고 거부·하루 10건 공유·같은 작성자 미처리 신고 중복 거부). 숨긴·한 줄 평 없는(공개되지 않은) 후기는 `NOT_FOUND`.
  - 신고자에게는 `target_review_id` 컬럼 grant가 없다. 관리자 신고 목록(`admin_list_report_items`)에만 `reviewId`·`reviewComment`가 나온다.
  - 모임장 신고(후기 대화상자의 신고 버튼)는 모임장 id가 이미 모임 상세에 공개돼 있으므로 기존 `submit_report('user', hostId)`를 쓴다.
- **후기 테이블 권한**: RLS 켬, anon·authenticated grant 없음(`revoke all` 명시) — 직접 select·insert·update·delete는 모두 42501. 공개 조회 RPC는 그래서 security definer이고, 함수 안에서 숨김·비활성 필터와 출력 키를 고정한다(DB 테스트가 키 목록과 id 미포함을 검사).
- **개인정보**: 후기에 이메일·실명은 없다. 한 줄 평에 연락처를 쓰지 않도록 입력란 안내와 운영정책(§10 후기 운영 기준)으로 알리고, 들어 있으면 운영자가 숨긴다. 감사 로그 meta에는 한 줄 평·태그 내용을 남기지 않는다(`review.update`는 바뀐 필드 이름만). 계정 삭제 시 후기는 cascade로 지워지고, 탈퇴 요청 단계에서는 닉네임이 "탈퇴한 사용자"로 바뀐 채 남는다([PRIVACY_DRAFT](./policies/PRIVACY_DRAFT.md) §3에 공개 범위 추가).
- **자격과 남용**: 작성 자격은 RPC가 다시 검사한다(확정·결석 아님·종료 후 14일·취소/숨김 아님·active). 출석 체크(모임장 입력, 종료 7일까지)로 결석 처리된 사람은 후기를 쓸 수 없다 — 모임장이 출석 기록을 악용해 불리한 후기를 막을 수는 있지만 사람 평점이 없으므로 얻는 것이 작고, 출석 악용은 기존 노쇼 규정(운영정책 §3)으로 다룬다.
- **스토리형 안내**: `has_played_game`은 로그인 사용자 본인의 참가 기록만 본다(다른 사람의 플레이 여부는 알 수 없다).

### 3.3 의견 보내기 (마이그레이션 13, 2026-12-22)

베타 테스트 의견을 외부 폼 대신 앱 안에서 DB(`feedback`)에 저장한다([DB_SCHEMA §2.7·§9.23·§9.24](./DB_SCHEMA.md#27-의견-보내기-마이그레이션-13)). 근거 테스트: `supabase/tests/feedback.test.ts`(권한·검증·한도·계정 상태·관리자·audit·cascade), `supabase/tests/adapter-contract-feedback.test.ts`(Supabase 어댑터 = mock), `src/components/feedback/*.test.tsx`·`src/components/admin/AdminFeedbackTab.test.tsx`(화면), `e2e/feedback.spec.ts`.

- **테이블 권한**: RLS 켬, 정책 없음, anon·authenticated `revoke all` — 직접 select·insert·update·delete는 모두 42501. 보내기는 `submit_feedback`, 읽기·처리는 관리자 RPC로만 한다. **보낸 사람도 자기 의견을 다시 읽을 수 없다**(읽는 경로를 만들지 않아 남의 의견을 볼 여지도 없다 — 테스트: 일반 사용자의 관리자 RPC `NOT_ADMIN`, 직접 select 42501).
- **보내는 사람**: 로그인·최초 설정 완료. 이용 제한 계정은 신고처럼 허용(제한 사유에 대한 의견도 받을 수 있게), 탈퇴 요청 계정은 `ACCOUNT_DELETION_REQUESTED`로 거부. 화면은 비로그인이면 로그인 화면으로, 최초 설정 전이면 설정 화면으로 보낸다(편의 — 경계는 RPC).
- **저장 범위 최소화**: 종류·본문·보낸 화면 경로·짧은 앱 버전만. 연락처 칸은 두지 않고 대화상자에 "전화번호 같은 개인정보는 적지 말아 주세요"를 안내한다. 경로는 서버가 첫 `?`·`#` 뒤를 잘라 **경로만** 저장한다 — 로그인 콜백의 인가 코드, 검색어·필터 같은 쿼리 값이 남지 않게(프론트도 `location.pathname`만 보낸다). 앱 버전은 `0.9.0 abc1234` 같은 짧은 값(허용 문자·40자 check). 기기·브라우저 정보(User-Agent)·IP는 저장하지 않는다.
- **관리자 화면**: 작성자는 닉네임만(이메일·사용자 id 없음), 탈퇴 요청 계정은 "탈퇴한 사용자". 본문은 React 텍스트로만 렌더(줄바꿈은 CSS `white-space: pre-wrap`), 경로는 링크로 만들지 않고 글자로 보여 준다. 관리자 메모(≤200)는 보낸 사람에게 보이지 않는다.
- **감사 로그**: 상태 변경만 `admin.feedback_status`(from·to·관리자 메모)로 남기고, 의견 본문은 감사 로그에 복사하지 않는다. 보내기 자체는 audit를 남기지 않는다(본문이 개인정보를 담을 수 있어서 — 의견 행의 `created_at`이 기록이다).
- **삭제·보관**: 계정을 지우면 의견도 cascade로 지워진다. 보관 기간은 제안 1년([개인정보처리방침 초안](./policies/PRIVACY_DRAFT.md) — 확정 전), 자동 삭제 작업은 없다(잔여 위험: 운영자가 정리하지 않으면 1년을 넘겨 남는다 — [DB_SCHEMA §16](./DB_SCHEMA.md#16-미결-사항)).
- **스팸**: 사용자별 롤링 24시간 10건(advisory lock으로 동시 요청 직렬화, §10). 계정을 여러 개 만들어 보내는 것은 막지 못한다 — 로그인 수단(카카오·Google) 가입 절차와 관리자 계정 제한으로 대응한다.

### 3.4 앱 안 알림 (마이그레이션 14, 2026-12-29)

근거 테스트: `supabase/tests/notifications.test.ts`. 구조는 [DB_SCHEMA §2.8·§9.25](./DB_SCHEMA.md#28-앱-안-알림-마이그레이션-14).

- **테이블 권한**: `notifications`·`notification_settings` 모두 RLS 켬, 정책 없음, `revoke all`. 본인 RPC 5개로만 읽고 바꾸며, 사용자 id를 인자로 받지 않는다. 관리자용 조회 RPC도 없다.
- **만드는 쪽**: 내부 트리거 함수만 알림을 만든다. `_notify*` 3개는 anon·authenticated가 실행할 수 없어 남에게 알림을 만들어 보낼 수 없다.
- **내보내지 않는 것**: 신청한 사람의 id(`actor_id`), 신청 메시지, 취소 사유. 숨김 모임의 제목·id는 모임장·관리자에게만 준다.
- **존재 노출 방지**: 남의 알림 id로 읽음 처리를 불러도 오류 없이 아무 일도 하지 않는다.
- **양 제한**: 읽지 않은 같은 알림은 합치고 90일이 지난 것은 지워, 신청·취소 반복으로 알림이 불어나지 않는다.

## 4. 비밀키 관리

| 값 | 위치 | 금지 |
|---|---|---|
| Supabase URL, anon/publishable 키 | `.env.local`(로컬), Cloudflare 환경 변수 | - (공개 값이지만 저장소에는 `.env.example`의 빈 값만) |
| 카카오맵 JavaScript 키(`VITE_KAKAO_MAP_JS_KEY`) | `.env.local`(로컬), Cloudflare 환경 변수 | - (공개 값 — 번들에 들어간다. Kakao Developers에 등록한 사이트 도메인에서만 동작. 저장소에는 빈 값만) |
| 카카오 REST API 키·Admin 키·Client Secret | Kakao Developers 콘솔에만(Client Secret은 Supabase Kakao provider 설정에만) | `VITE_` 변수, 저장소, 브라우저 |
| service role / secret 키 | Supabase 대시보드에만. 필요 시 운영자 로컬에서 일회성 사용 | `VITE_` 변수, 저장소, 이슈·채팅, 브라우저 |
| DB 비밀번호·연결 문자열 | 운영자 비밀번호 관리자 | 저장소, 스크립트 기본값 |
| Google/Kakao client secret | Supabase Auth provider 설정 화면에만 | 저장소, 프론트엔드 |
| 안드로이드 앱 서명 키(업로드 keystore)·비밀번호 | 운영자 비밀번호 관리자 + 오프라인 백업([APP_RELEASE §2.3](./APP_RELEASE.md#23-서명-키와-지문)). 배포 서명 키는 Play App Signing(Google 보관) | 저장소, 이슈·채팅, 공유 폴더, 환경 변수 |
| 앱 서명 인증서 SHA-256 지문·패키지 이름(`TWA_SHA256_FINGERPRINTS`·`TWA_PACKAGE_NAME`) | Cloudflare 환경 변수(Production)에만. **빌드 전용**(`VITE_`가 아니라 번들에 들어가지 않음) — 빌드가 `/.well-known/assetlinks.json`을 만든다 | 저장소·문서(공개되는 값이지만 저장소에는 적지 않는다) |

- `.gitignore`가 `.env`, `.env.*`(`.env.example` 제외), `*.local`을 제외한다. 커밋 전 `service_role`, `sb_secret_`, `eyJ`(JWT 접두) 문자열을 검색한다(키 가드 코드 `src/data/supabase/keyGuard.ts`와 테스트에는 이 문자열이 일부러 들어 있다 — 실제 키 값인지 확인).
- 키 가드(`src/data/supabase/keyGuard.ts`): 브라우저에 노출되는 `VITE_` 변수 이름에 `SERVICE_ROLE`이 있거나, `VITE_SUPABASE_ANON_KEY`가 JWT `role=service_role` 또는 `sb_secret_` 키로 보이면
  - `npm run build`: 빌드를 멈춘다(`vite.config.ts`). 개발 서버는 경고만 한다.
  - 앱: 개발 콘솔에 경고하고 Supabase 클라이언트를 만들지 않는다(`unconfigured`, 빈 상태).
  - 메시지에는 변수 이름·사유만 있고 키 값은 없다. JWT 서명은 검증하지 않는다(payload만 읽음) — 가드는 실수 방지용이며 키가 이미 노출됐다면 재발급해야 한다.
  - `vite.config.ts`는 `VITE_` 변수 **이름**만 번들에 넣는다(`__HANPAN_PUBLIC_ENV_NAMES__`). `import.meta.env` 전체를 참조하면 쓰지 않는 `VITE_` 값까지 번들에 들어가므로 그렇게 하지 않는다.
- 카카오 키 가드(2026-12-02, 같은 파일): `VITE_` 변수 이름에 `KAKAO`와 `REST`·`ADMIN`·`SECRET`이 함께 있으면(예: `VITE_KAKAO_REST_API_KEY`, `VITE_KAKAO_ADMIN_KEY`) `npm run build`가 멈춘다(개발 서버는 경고). 메시지에는 변수 이름만 있다.
  - **이름으로만** 판단한다. 카카오 앱 키는 JavaScript 키·REST API 키·Admin 키 모두 같은 모양(32자리 16진수)이라 값으로는 구분할 수 없다. 그래서 REST 키를 `VITE_KAKAO_MAP_JS_KEY`에 잘못 넣는 실수는 막지 못한다 — DEPLOYMENT의 카카오 설정 순서에서 "JavaScript 키"만 복사하라고 안내하고, 실제 키 확인 체크리스트에 넣었다.
  - 앱은 카카오 키를 `VITE_KAKAO_MAP_JS_KEY` 하나만 읽는다. JavaScript 키는 공개를 전제로 한 키이고, 남용은 Kakao Developers의 플랫폼(Web) **사이트 도메인 등록**이 막는다(등록하지 않은 출처에서는 SDK가 401). 쿼터 초과에 대비해 콘솔의 사용량을 본다(`미확인:` 무료 쿼터 수치).
- 키 형식(2026-11-26 개발 프로젝트에서 확인): 새 프로젝트의 API 키는 **`sb_publishable_…`(공개)**와 **`sb_secret_…`(비밀)**이다. 브라우저에는 publishable 키만 둔다.
  - publishable 키를 `VITE_SUPABASE_ANON_KEY`에 넣었을 때 키 가드가 막지 않고(JWT가 아니고 `sb_secret_` 접두도 아님) 앱이 정상 연결됐다 — 실제 키로 확인한 가드 동작은 이 "오탐 없음"이다.
  - secret 키 거부(`sb_secret_` 접두)는 가짜 값으로만 확인했다(단위 테스트·`npm run check:builds`). 실제 secret 키는 앱·`VITE_` 변수에 넣어 시험하지 않는다.
  - 대시보드 안내: "Legacy API keys will be retired in early 2027". 레거시 anon/service_role(JWT) 키 대신 publishable 키를 쓴다. 키 가드는 두 형식(JWT `role=service_role`, `sb_secret_`)을 계속 검사한다.
- Supabase·Cloudflare·Google Cloud·Kakao Developers 운영자 계정에 2단계 인증을 켤 것을 권장한다.

## 5. 입력 검증

- 클라이언트: Zod 스키마(`src/domain`)로 형식·길이·범위를 검사해 즉시 안내한다. 한도 상수는 한 파일에 모은다.
- 서버: 모든 RPC가 같은 규칙을 다시 검사한다([DB_SCHEMA §9](./DB_SCHEMA.md#9-함수rpc-명세)). 정의되지 않은 jsonb 키는 무시한다. 동적 SQL(`execute format(...)`)에 사용자 입력을 넣지 않는다.
- DB 제약조건(check, unique, FK)이 마지막 방어선이다.
- 클라이언트와 서버 규칙 불일치를 막기 위해 경계값(제목 1/2/60/61자, 정원 1/2/30/31명, 시작 30분 전후 등)을 DB 테스트와 단위 테스트에서 같은 값으로 검사한다.
- 검색어 `q`: 프론트 `normalizeQuery`가 공백을 정리하고 50자로 자른다. RPC 인자(`p_q`)로 넘기며 DB도 50자로 자르고 `\`·`%`·`_`를 이스케이프한 뒤 `ilike ... escape '\'`(PostgREST 필터 문법을 쓰지 않음).
- 라우트 파라미터(`:id`)가 uuid 형식이 아니면 Supabase 어댑터는 요청하지 않는다(조회는 "모임을 찾을 수 없어요", 쓰기는 `NOT_FOUND`).
- 서버 응답도 검증한다: 어댑터가 Zod로 응답 모양을 확인하고 어긋나면 `UNKNOWN`으로 실패한다(`imageUrl`은 `https://`만 허용).
- 의견 보내기(마이그레이션 13): 종류는 허용 목록 3개(`bug`·`idea`·`other`), 본문은 앞뒤 공백 제거 후 1~1000자, 경로는 `?`·`#` 뒤를 자른 뒤 `/`로 시작·200자·공백/제어 문자 없음, 앱 버전은 40자·영문·숫자·`.`·`-`·공백·`·`만, 관리자 메모 ≤200. 프론트(`src/domain/feedback.ts`)와 서버(`submit_feedback`·`admin_update_feedback`)와 DB check가 같은 규칙이고, 경로·버전 정리 결과가 같은지 DB 테스트가 비교한다. 프론트는 저장할 수 없는 경로·버전이면 null로 보낸다(의견이 그 때문에 실패하지 않게 — 서버는 그래도 다시 검사한다).

## 6. XSS와 외부 링크

- 사용자 입력은 React 텍스트 노드로만 렌더링한다. `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` 금지(린트 규칙 추가 권장).
- 모임 소개·유의사항의 URL을 자동으로 링크로 만들지 않는다.
- 외부 링크(공간 홈페이지·예약 링크·지도 서비스 장소 링크) 정책(Phase 4 구현, 지도 링크는 마이그레이션 11):
  1. 저장: DB check `^https://`·500자. 관리자 폼(Zod)도 https만 받는다.
     - **지도 서비스 장소 링크는 도메인을 고정한다**(지도 링크처럼 보이는 피싱 주소 방지). 아래 접두사로 시작하는 주소만 저장된다(DB check `venues_naver_place_url_format`·`venues_kakao_place_url_format` = 프론트 `src/lib/externalUrl.ts`의 `NAVER_PLACE_URL_PREFIXES`·`KAKAO_PLACE_URL_PREFIXES` — 같은 입력에 같은 결과인지 DB 테스트가 비교):
       - 네이버: `https://map.naver.com/`, `https://m.place.naver.com/`, `https://pcmap.place.naver.com/`, `https://naver.me/`
       - 카카오: `https://place.map.kakao.com/`, `https://map.kakao.com/`, `https://kko.to/`
       - 원문이 접두사로 시작해야 하므로(대소문자 그대로, 끝의 `/` 포함) `https://map.naver.com.evil.example/`·`https://user@map.naver.com/`·`https://map.naver.com:8443/`·대문자 호스트는 거부된다. 공백·제어 문자도 거부(URL 파서가 조용히 지우기 전에).
       - `naver.me`·`kko.to`는 단축 주소라 최종 목적지를 미리 알 수 없다(각 서비스의 단축 주소이고, 앱은 따라가 보지 않는다). 운영자가 직접 확인해 넣는 값이다.
     - 카카오 길찾기·지도 보기 링크는 저장하지 않고 좌표로 만든다: `https://map.kakao.com/link/to/{이름},{위도},{경도}`(이름은 `encodeURIComponent`). API 키가 필요 없는 공개 링크다.
     - 대표 전화는 `tel:` + 숫자만으로 링크를 만든다(`src/domain/venues.ts` `venuePhoneHref` — 형식이 틀리면 링크 없음). 새 창이 아니고 외부 사이트도 아니라 `ExternalLink`를 쓰지 않는다.
  2. 응답 검증(`src/data/supabase/mapping.ts`): https가 아닌 값이 오면 링크만 버린다(null) — 화면 전체를 실패시키지 않는다. 지도 링크는 허용 접두사도 다시 확인하고, 전화 형식·좌표 쌍/범위가 틀린 값도 그 값만 버린다.
  3. 렌더(`src/components/ui/ExternalLink.tsx` → `src/lib/externalUrl.ts`): `new URL()`로 다시 확인해 https·호스트 있음·사용자 정보(user:pass@) 없음일 때만 `<a>`를 만든다. 아니면 아무것도 렌더하지 않는다(`javascript:`·`data:`·`http:`·`//` 모두 차단).
  4. `target="_blank" rel="noopener noreferrer"`, 문구에 "(외부)" + 외부 아이콘 + 스크린리더 "(새 창에서 열림)".
  5. 예약 링크는 공간에 `bookingUrl`이 있을 때만 보여준다(확인된 공식 링크만 등록 — OPERATIONS §4). 지도 버튼은 화면에서도 `venueMapLinks`가 허용 접두사를 다시 확인한 뒤 `ExternalLink`로 만든다.
- **다른 테스터와 이야기하기 링크**(2026-12-07 의견 보내기 링크로 추가, 2026-12-22 용도 변경): 의견은 이제 앱 안에서 저장한다(§3.3). 운영자가 정한 `VITE_FEEDBACK_URL`(테스터 단체 대화방·게시판 등)이 있을 때만 앱 안 "의견 보내기" 대화상자 아래에 "다른 테스터와 이야기하기(외부)"를 보여 준다. 마이 화면·푸터의 외부 링크는 앱 안 "의견 보내기" 버튼으로 바뀌었다.
  1. 빌드 검사(`vite.config.ts` → `src/lib/feedbackUrl.ts`): 앞뒤 공백만 정리하고, 가운데 공백·제어 문자가 있거나 https·호스트·사용자 정보 없음·500자 이하(위 3번과 같은 `safeExternalUrl`)를 통과하지 못하면 **빌드 실패**(`javascript:`·`data:`·`http:`·`//` 포함, 값은 출력하지 않음). 개발 서버는 경고만 하고 앱은 링크를 숨긴다.
  2. 렌더: 같은 `ExternalLink`(https 재확인, 새 창, `rel="noopener noreferrer"`, "(외부)" + 아이콘 + "(새 창에서 열림)").
  3. CSP 영향 없음: 링크를 눌러 새 창으로 이동하는 것은 `connect-src`·`form-action` 대상이 아니다. 폼 페이지를 iframe으로 넣지 않는다(`default-src 'none'` 그대로).
  4. `noreferrer`라 외부 공간에 어느 화면에서 왔는지 전해지지 않는다. 화면 경로·앱 버전이 필요한 의견은 앱 안 "의견 보내기"로 받는다(자동으로 함께 저장).
- 정책 문서(`/policies/:slug`)는 `src/lib/markdown.ts`의 작은 부분집합 파서로 React 요소만 만든다. HTML은 해석하지 않고 글자로 남기며, 링크는 `/`로 시작하는 내부 경로만 만든다.

## 7. 보안 헤더와 CSP

Phase 5에서 확정(2026-11-25). `_headers`는 저장소에 두지 않고 **빌드할 때 생성**한다 — CSP의 Supabase 주소가 환경(운영·프리뷰)마다 다르기 때문이다.

- 생성: `npm run build` = `tsc -b && vite build && node scripts/write-headers.mjs` → `dist/_headers`. 순수 함수는 `scripts/lib/security-headers.mjs`(단위 테스트 `scripts/security-headers.test.ts`).
- env는 Vite와 같은 방식(`loadEnv`: 실행 환경 > `.env.[mode].local` > `.env.local` …)으로 읽으므로 번들에 들어간 값과 같다.
- `VITE_SUPABASE_URL` 처리: 앞뒤 공백만 정리하고, **가운데에 줄바꿈·공백·세미콜론·쉼표·따옴표·역슬래시·제어 문자가 있으면 거부**(URL 파서가 탭·줄바꿈을 조용히 지우기 전에 막는다). `https://호스트[:포트]`(끝의 `/` 하나 허용)만 받고, 경로·쿼리·해시·사용자 정보가 있거나 http면 **빌드 실패**(exit 1, 입력값은 출력하지 않음). 헤더에는 다시 조립한 origin만 들어간다. 값이 없으면 connect-src는 `'self'`만이고 콘솔에 알린다(앱은 `unconfigured`).
- 헤더 값에 줄바꿈이 있거나 한 줄이 2,000자(Pages 한도)를 넘으면 파일을 만들지 않는다.
- 빌드 결과에 최상위 `404.html`이 있으면 같은 스크립트가 빌드를 실패시킨다(Pages SPA 폴백 조건 — [DEPLOYMENT §7](./DEPLOYMENT.md#7-cloudflare-pages-설정)).
- 점검: `npm run check:dist`(verify에 포함)가 `_headers`가 현재 env로 만든 값과 같은지, 보안 헤더가 다 있는지, `index.html`·`offline.html`에 인라인 script·style·이벤트 속성이 없는지, 비밀 키 값이 없는지, PWA 파일·매니페스트 값·`manifest-src`·`worker-src`·`/sw.js` no-cache를 확인한다(2026-12-04). 2026-12-07부터 링크 미리보기 태그·그림(1200×630)·`/og-image.png` 캐시 규칙, `VITE_SITE_URL`에 따른 절대/상대 주소, 안드로이드 앱 연결 파일(있으면 JSON 구조·`TWA_*` env와 일치·`application/json` 헤더, env가 없는데 파일이 있으면 실패)도 확인한다.
- 링크 미리보기(`vite.config.ts`, `scripts/lib/open-graph.mjs`): `VITE_SITE_URL`이 https origin일 때만 `og:image`를 절대 주소로 바꾸고 `og:url`을 넣는다. 값은 URL 파서로 다시 조립한 origin만 쓰고, 공백·따옴표·꺾쇠 등이 있으면 쓰지 않으며, 넣을 때 HTML 속성 이스케이프를 한다. 쓸 수 없는 값이면 상대 주소를 그대로 두고 로그 한 줄만 남긴다(빌드 계속 — 입력값은 출력하지 않음).
- 안드로이드 앱 연결 파일(`scripts/lib/twa.mjs`): `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`가 모두 있을 때만 `/.well-known/assetlinks.json`을 만든다. 패키지 이름·지문 형식을 검사하고 하나만 있거나 틀리면 빌드 실패(값은 출력하지 않음). 파일이 있을 때만 `_headers`에 그 경로의 JSON 형식 규칙을 더한다(없으면 그 주소는 SPA 폴백 HTML이라 JSON 헤더를 붙이지 않는다).

생성 결과(Supabase 설정이 있을 때 — 없으면 connect-src가 `'self'`만):

```
/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' https://cdn.jsdelivr.net/gh/sun-typeface/; font-src https://cdn.jsdelivr.net/gh/sun-typeface/; img-src 'self'; connect-src 'self' https://<project-ref>.supabase.co; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000
/assets/*
  Cache-Control: public, max-age=0, must-revalidate
/sw.js
  Cache-Control: no-cache
/manifest.webmanifest
  Content-Type: application/manifest+json
  Cache-Control: public, max-age=3600
/icons/*
  Cache-Control: public, max-age=3600
/og-image.png
  Cache-Control: public, max-age=3600
```

`TWA_*` env로 `dist/.well-known/assetlinks.json`이 만들어진 빌드에는 다음 규칙이 더 붙는다:

```
/.well-known/assetlinks.json
  Content-Type: application/json
  Cache-Control: public, max-age=3600
```

| 항목 | 값 | 이유 |
|---|---|---|
| `default-src` | `'none'` | 기준 초안의 `'self'`보다 좁힘. 아래에 적지 않은 종류(frame·media·object 등)는 앱이 쓰지 않는다 |
| `script-src` | `'self'` | 번들 JS만. `index.html`·빌드 결과에 인라인 스크립트 없음(`check:dist`가 확인). eval 없음 — Zod JIT는 꺼 둠(아래) |
| `style-src` | `'self'` + SUIT 경로 | 번들 CSS + SUIT 글꼴 CSS. 호스트 전체가 아니라 `/gh/sun-typeface/` 경로만(버전 표기가 바뀌어도 맞게 저장소 경로까지). 인라인 `<style>`·style 속성 없음 |
| `font-src` | SUIT 경로만 | 글꼴 파일은 jsDelivr의 SUIT 경로에서만. 자체 호스팅으로 바꾸면 `'self'`로 바꾼다([NEXT_STEPS](./NEXT_STEPS.md) 글꼴 결정) |
| `img-src` | `'self'` | 기준 초안의 `data:`를 뺐다 — 빌드 결과에 data: 이미지 사용처가 없다(supabase-js의 MFA QR 코드 경로만 있고 앱은 쓰지 않음). 모임 사진(`imageUrl`)은 DB가 항상 null. 사진이 없는 모임의 장르 예시 사진(2026-12-03)은 번들 파일(`/assets/*.webp` — `'self'`)이고 data: 인라인이 아니다(`check:dist`가 확인). 사진 저장소를 도입하면 그 origin을 추가한다 |
| `connect-src` | `'self'` (+ Supabase origin) | Supabase REST·Auth만(https). Realtime(`wss:`)·Storage는 쓰지 않는다. `'self'`는 modulepreload 폴리필(구형 브라우저의 fetch)용 |
| `manifest-src` | `'self'` | 홈 화면 앱(PWA) 매니페스트 `/manifest.webmanifest`만(2026-12-04 — `default-src 'none'`이라 따로 연다) |
| `worker-src` | `'self'` | 서비스 워커 `/sw.js`만(운영 빌드에서 `src/lib/pwa.ts`가 등록). blob: 워커·다른 출처 워커 없음. 워커는 같은 출처 GET만 다루고 HTML·API·다른 출처는 캐시하지 않는다(README "PWA(홈 화면 설치)") |
| `frame-ancestors` / `X-Frame-Options` | `'none'` / `DENY` | 클릭재킹 방지. XFO는 frame-ancestors를 모르는 오래된 브라우저용 |
| `base-uri` / `form-action` / `object-src` | `'self'` / `'self'` / `'none'` | `<base>` 주입·외부 폼 전송·플러그인 금지(앱 폼은 JS로 처리) |
| `X-Content-Type-Options` | `nosniff` | MIME 추측 금지 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 다른 사이트에는 origin만. 외부 링크는 `noreferrer`도 붙인다 |
| `Permissions-Policy` | 카메라·마이크·위치·결제·USB 끔 | 쓰지 않는 권한. 공유(Web Share)·클립보드 쓰기는 기본값 유지 |
| `Cross-Origin-Opener-Policy` | `same-origin` | 다른 출처 창과 `window` 참조를 끊는다. OAuth는 팝업이 아니라 **전체 페이지 이동**이라 충돌 없음(CSP 스모크에서 Google 버튼 → 가짜 공급자 주소로 이동 확인) |
| `Strict-Transport-Security` | `max-age=31536000` | HTTPS만. `includeSubDomains`·`preload`는 운영 도메인이 정해진 뒤 결정(되돌리기 어렵다) |
| `/assets/*` `Cache-Control` | `public, max-age=0, must-revalidate`(2026-12-22부터 — 그 전 1년 `immutable`) | Vite가 내용 해시를 붙인 파일만 있는 폴더지만 **매번 재검증**한다(ETag가 같으면 304). 배포 직후 없는 파일에 오는 SPA 폴백 HTML이 이 주소로 오래 캐시되지 않게 — §7.2. 다시 찾아올 때의 속도는 서비스 워커의 자산 캐시 우선이 맡는다. `index.html`은 Pages 기본 캐시(재검증)를 따른다 |
| `/sw.js` `Cache-Control` | `no-cache` | 서비스 워커 스크립트를 매번 서버에 확인해 배포하면 바로 새 워커를 받는다 |
| `/manifest.webmanifest` | `Content-Type: application/manifest+json`, 1시간 캐시 | 매니페스트 형식을 알리고 이름·아이콘 변경이 곧 반영되게 짧게 캐시 |
| `/icons/*` `Cache-Control` | 1시간(2026-12-22부터 — 그 전 7일) | 홈 화면 아이콘(해시 없는 이름). 해시 없는 공개 파일은 1시간 이하(§7.2 — 새 파일을 더할 때 폴백 HTML이 남는 시간을 묶는다). 서비스 워커가 미리 받아 두므로 홈 화면 앱은 빨리 뜬다. `/offline.html`(오프라인 화면)은 별도 규칙 없이 `/*`의 보안 헤더를 그대로 받는다 |
| `/og-image.png` `Cache-Control` | 1시간(2026-12-22부터 — 그 전 7일) | 링크 미리보기 그림(해시 없는 이름 — 바꾸면 `index.html`의 `?v=N`을 올린다, 2026-12-07). 앞으로 더할 `/screenshots/*`(매니페스트 스크린샷)도 같은 기준 |
| `/.well-known/assetlinks.json` | `Content-Type: application/json`, 1시간 캐시 | 안드로이드 앱(TWA) 연결 파일이 있는 빌드에만. 지문을 바꾸면 곧 반영되게 짧게 캐시(2026-12-07) |

인라인 코드 점검과 결정(2026-11-25):
- `index.html`·빌드 결과: 인라인 `<script>`·`<style>`·style 속성·`on*` 속성 없음(모듈 스크립트·CSS는 모두 파일). → `'unsafe-inline'`·해시 불필요.
- React `style` prop(아이콘 크기 `Icon`, `Spinner`, 하단 바 높이 `--bottom-nav-offset`, 대화상자 스크롤 잠금)은 CSSOM(`element.style`)으로 들어가 style-src의 대상이 아니다. CSP 스모크의 대조군이 실제로 확인한다: 아이콘의 `style.width`가 적용되고 위반 0건, 반대로 `setAttribute('style', …)`과 인라인 `<script>`는 막히고 위반으로 감지됨.
- **Zod 4 JIT**: 객체 스키마를 만들 때 `new Function("")`으로 eval 가능 여부를 시험한다. 예외는 Zod가 삼키지만 브라우저는 CSP 위반(script-src, blocked `eval`)으로 기록한다 — CSP 스모크가 실제로 검출했다(`schemas-*.js`). `src/lib/zodConfig.ts`가 `config({ jitless: true })`를 main.tsx의 **첫 import**로 실행해 시험 자체를 하지 않게 했다(검사 결과는 같고 속도만 조금 느림. 단위 테스트 `src/lib/zodConfig.test.ts`가 첫 import 위치를 고정). `'unsafe-eval'`은 넣지 않는다.
- react-router `ScrollRestoration`의 인라인 스크립트는 SSR(프레임워크 모드)에서만 렌더되고 SPA 모드에서는 `null`이다.

CSP 스모크 테스트 — `npm run test:csp`(`playwright.csp.config.ts`, `e2e/csp.spec.ts`, 5개):
- `scripts/csp-preview.mjs`가 빌드 2종을 임시 폴더(`node_modules/.tmp/hanpan-csp/`, 끝나면 삭제)에 만들고 `vite preview`로 띄운다. `vite.config.ts`의 미리보기 플러그인이 생성된 `_headers`를 Cloudflare Pages처럼 응답에 붙인다(`npm run preview`도 같음). 개발 서버는 HMR 인라인 스크립트가 있어 쓰지 않는다.
  - mock 빌드(`--mode e2e`): 홈·탐색(필터·검색)·지역 선택·상세·신청 대화상자(신청까지)·모임 만들기(검증 오류 → 생성)·내 모임·참가자 관리·프로필 저장·공간 목록/상세·게임 페이지(난이도 막대·스포일러 펼침·404)·관리자 탭 7개(마우스·화살표)·공간 등록 폼·정책 3개·로그인·404.
  - 운영 빌드 + 가짜 env(`https://example-ref.supabase.co`, 가짜 anon JWT): 헤더의 connect-src에 그 origin, `list_public_meetings` 요청이 막히지 않음(테스트가 가로채 응답 — 외부로 나가지 않음), 공간·상세·게임 페이지(404)·정책·로그인, Google 버튼 → 전체 페이지 이동.
- 위반 감지: `securitypolicyviolation` 이벤트(문서마다 init script) + 콘솔 "Refused to …". 대조군이 감지 장치를 먼저 확인한다. SUIT 글꼴 CSS·woff2가 경로를 좁힌 정책 안에서 200으로 받아지는 것도 확인(글꼴 CDN에 접속할 수 없으면 그 확인만 건너뛰고 표시).
- 결과(2026-11-25): **5개 통과, 위반 0건**. Zod jitless를 끈 상태로 돌리면 5개 중 3개가 위반으로 실패하는 것을 확인했다(검출력 확인).
- 실제 Cloudflare Pages(2026-11-26, 개발 프로젝트에 연결된 공유용 배포): 생성된 `_headers`가 그대로 붙어 보안 헤더 7종(CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options, Cross-Origin-Opener-Policy, Strict-Transport-Security)이 설계대로 응답에 있었고 CSP connect-src = `'self'` + 개발 Supabase origin이었다([DEPLOYMENT §8](./DEPLOYMENT.md#8-첫-프리뷰-배포-확인)). 브라우저 콘솔 CSP 위반은 홈 목록·Google 로그인 왕복·내 모임에서 0건(같은 날). 남은 확인: 상세·모임 만들기·관리자·게임 페이지 화면의 콘솔 기록, 딥링크 응답의 CSP 헤더(기록 없음).

### 7.1 카카오맵 SDK와 CSP (2026-12-02)

`VITE_KAKAO_MAP_JS_KEY`가 **있는 빌드에서만** 카카오 출처를 더한다. 키가 없으면 정책은 위와 한 글자도 다르지 않다(`scripts/security-headers.test.ts`, `npm run check:builds`의 no-env·fake-supabase 변형). 키 형식(영문·숫자·`_`·`-` 128자 이하)이 틀리면 빌드가 멈춘다. 키 값은 헤더에 들어가지 않는다.

| 지시어 | 더하는 값 | 근거(실제 키로 받은 로더 설정, 2026-12-02) |
|---|---|---|
| `script-src` | `https://dapi.kakao.com` `https://t1.kakaocdn.net` | 로더 `https://dapi.kakao.com/v2/maps/sdk.js?appkey=…&autoload=false&libraries=services`(앱이 `<script>`로 지연 로드) → `RESOURCE_DOMAIN.STATIC` = `t1.kakaocdn.net`의 본 스크립트 `//t1.kakaocdn.net/mapjsapi/js/main/4.5.31/kakao.js`, `//t1.kakaocdn.net/mapjsapi/js/libs/services/1.1.5/services.js` |
| `img-src` | `https://t1.kakaocdn.net` `https://mts.kakaocdn.net` `https://map.kakaocdn.net` `https://image.kakaocdn.net` | 마커·컨트롤·로고·범위 밖 타일(`white.png`)은 STATIC의 `mapjsapi/images/`(`t1.kakaocdn.net`). 타일은 로더의 `URI_FUNC`: 기본 지도 ROADMAP·ROADMAP_HD와 각종 오버레이 `mts.kakaocdn.net/api/v1/tile/…png`, 스카이뷰 `map.kakaocdn.net/map_skyview…`, 하이브리드(실시간 도로) `image.kakaocdn.net/mapserver/file/realtimeroad…` |
| `connect-src` | `https://dapi.kakao.com` | services.js(1.1.5)가 `XMLHttpRequest`로 `https://dapi.kakao.com/v2/local/geo/…`·`/v2/local/search/…`(주소 검색 — 관리자 "주소로 좌표 찾기")만 부른다 |

- 지금 화면은 기본 지도(ROADMAP)만 쓰므로 실제로 받는 이미지는 `t1`·`mts`다. `map`·`image`(스카이뷰·하이브리드)는 지도 유형 전환을 넣어도 막히지 않게 함께 넣었다(이미지 출처라 스크립트 실행 위험은 없다).
- 넣지 않은 것: `ssl.kakaocdn.net`(`RESOURCE_DOMAIN.TUNNELING` — 페이지가 `kakao.maps.TUNNELING`을 켤 때만 쓰인다. 앱은 켜지 않는다), `spi.map.kakao.com`(`STATIC_MAP` — 정적 지도 `StaticMap`의 `imageservice` 이미지에만 쓰인다. 앱은 쓰지 않는다), `rv.map.kakao.com`·로드뷰 스크립트(로드뷰 — 쓰지 않는다). 예전 호스트 `daumcdn.net`은 4.5.31·services 1.1.5 어디에도 나오지 않아 모두 뺐다.
- 와일드카드(`*.kakaocdn.net`)는 쓰지 않았다. 확인한 호스트만 적었고, 목록은 `scripts/lib/security-headers.mjs`의 `KAKAO_MAP_*_SOURCES` 상수 한 곳에 있다.
- `style-src`는 넓히지 않았다(`style-src-attr 'unsafe-inline'` 없음). `script-src 'unsafe-inline'`·`'unsafe-eval'`은 넣지 않는다.

**경위와 확인 방법** — 다운로드한 파일은 임시 폴더에만 두고 실행하지 않았으며, 끝난 뒤 지웠다.

1. 처음 구현(커밋 `f308587`)에서는 가짜 키로 로더를 받을 수 없어(401 — `wrong appKey(dummy) format` / `appKey(…) does not exist`) 공개 CDN의 옛 파일(`t1.daumcdn.net/mapjsapi/js/main/4.4.25/kakao.js`)을 근거로 `daumcdn.net` 호스트를 넣었다. 기본 타일 호스트는 `미확인`이었다.
2. 배포된 공유 사이트에서 관리자 "주소로 좌표 찾기"가 "지도 서비스에 연결하지 못해…"로 실패했다. 등록된 실제 JavaScript 키로 로더를 받아 보니(2026-12-02, 운영자 확인) 로더가 리소스를 **`kakaocdn.net`**에서 불러오고 있었고(`RESOURCE_DOMAIN={STATIC:"t1.kakaocdn.net", STATIC_MAP:"spi.map.kakao.com", TUNNELING:"ssl.kakaocdn.net"}`, 페이지에 삽입된 본 스크립트 `https://t1.kakaocdn.net/mapjsapi/js/main/4.5.31/kakao.js`), CSP가 `t1.daumcdn.net`만 허용해 본 스크립트가 막혔다. 위 표대로 바꿨다. **기본 지도 타일 호스트(`mts.kakaocdn.net`)는 이 로더 설정으로 확인됐다**(이전의 `미확인` 해소).
3. 로더가 고른 파일 두 개를 공개 CDN에서 받아 grep했다: `https://t1.kakaocdn.net/mapjsapi/js/libs/services/1.1.5/services.js`(6,436바이트), `https://t1.kakaocdn.net/mapjsapi/js/main/4.5.31/kakao.js`(103,665바이트).

| 확인한 것 | 결과 | 판단 |
|---|---|---|
| services.js(1.1.5)의 출처 | `DOMAIN = PROTOCOL + "//dapi.kakao.com"`(PROTOCOL은 https: 또는 http:), `URL = { GEO: DOMAIN + "/v2/local/geo/", SEARCH: DOMAIN + "/v2/local/search/" }`, 요청은 `XMLHttpRequest`(옛 IE는 `XDomainRequest`) GET뿐. 다른 호스트·`createElement`·`eval`·`innerHTML` 0건. 프로토콜은 페이지가 https이거나 TUNNELING이면 https | connect-src는 `dapi.kakao.com` 하나로 충분 |
| kakao.js(4.5.31)의 호스트 | 이미지 기본 경로 = `https://` + (TUNNELING이면 `ssl.kakaocdn.net/`) + STATIC + `/mapjsapi/images/`, 타일 = 같은 접두사 + `URI_FUNC` 결과. `STATIC_MAP`은 정적 지도 `imageservice`에만, `rv.map.kakao.com`·`t1.kakaocdn.net/roadviewjscore/…`는 로드뷰에만 | 지도 + 마커 1개 + 주소 검색에 필요한 호스트만 넣음 |
| `eval(` | 1건: `try{eval("document.namespaces")}catch(e){}`(옛 IE VML 감지, SDK 로드 때 1번 실행) — 4.4.25와 같음 | CSP가 막고 SDK가 예외를 삼킨다 → 기능 영향 없음. 대신 브라우저 콘솔에 **`unsafe-eval` 위반 보고 1건**이 남을 것으로 예상했다. 2026-12-02 고친 CSP 빌드(`7031f4f`)를 배포한 공유 사이트의 공간 상세 콘솔에서는 CSP 위반이 보이지 않았다(운영자 확인 — 보고가 없었던 이유는 `미확인:`). `'unsafe-eval'`은 넣지 않는다 |
| `new Function`·`document.write` | kakao.js·services.js 모두 0건 | - |
| style 속성 | `element.style.*`·`style.cssText`(CSSOM)는 CSP 대상 아님. `setAttribute("style", …)` 2건은 폴리라인 화살표 SVG `marker`에만. style 속성이 든 HTML 문자열을 `innerHTML`로 넣는 곳은 지도·마커 경로에 없음 | `style-src-attr 'unsafe-inline'` 불필요. 앞으로 도형·로드뷰·인포윈도우를 쓰면 다시 본다 |
| `javascript:` | 기본 마커 이미지의 클릭 영역 `<area href="javascript:void(0)">` — 4.4.25와 같음 | 마커가 `clickable`이면 SDK가 클릭에 `preventDefault`를 부른다 → 이동이 없어 위반 없음. 앱은 `clickable: true`를 명시했다(`VenueMap`). `미확인:` 배포에서 마커 클릭 시 위반 0건 |
| 프로토콜 | 페이지가 https일 때만 `https://`로 이미지·타일을 부르고, http 페이지에서는 `http://`를 쓴다. 로더의 스크립트 주소는 프로토콜 상대(`//t1.kakaocdn.net/…`) | 운영(https)은 문제 없음. **`http://localhost`에서 `npm run preview`(CSP 적용)로 지도를 보면 http 요청이 막힐 수 있다** — 로컬 지도 확인은 CSP가 없는 `npm run dev`, CSP 확인은 https 배포에서 |

- **운영 주의**: 카카오가 리소스 호스트를 바꾸면(이번 `daumcdn.net` → `kakaocdn.net`처럼) CSP가 새 호스트를 막아 지도·주소 검색이 멈춘다. 지도·좌표 찾기가 갑자기 실패하면 공간 상세의 콘솔 CSP 위반("Refused to load …")에서 막힌 호스트를 보고, 로더(`sdk.js`)의 `RESOURCE_DOMAIN`·`URI_FUNC`로 확인한 뒤 상수·테스트·이 표를 함께 고쳐 다시 배포한다([DEPLOYMENT §5.1](./DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02)).
- 테스트: `npm run test:csp`는 키 없는 빌드 그대로(공간 상세에서 전화·외부 지도 링크만 보이고 카카오 요청 0건, 위반 0건). `npm run check:builds`의 `fake-kakao-map` 변형이 키 있는 빌드의 `_headers`(카카오 출처 — `daumcdn` 없음)와 `check:dist`를 확인한다. 실제 SDK가 이 정책 안에서 지도를 끝까지 그리는지는 실제 키·https 배포에서만 확인할 수 있다 — 2026-12-02 공유 사이트에서 지도·마커·주소 검색을 확인했다(DEPLOYMENT §5.1 체크리스트).
- 개인정보: 지도를 불러오면 이용자 브라우저가 카카오 서버에 접속한다(IP 등). 개인정보처리방침 초안의 위탁·국외 이전 표에 Kakao(지도 표시)를 추가했다(법률 검토 전).

### 7.2 배포 직후 CSS·JS 자리에 HTML이 캐시된 사고와 캐시 규칙 (2026-12-22)

**무슨 일이 있었나**: 6cc7cbc 배포 직후 공유 사이트를 연 브라우저에서 `/assets/index-….css`가 **HTML로 응답**됐다(MIME 오류 — `X-Content-Type-Options: nosniff`라 브라우저가 CSS로 쓰지 않음, 스타일 전부 빠짐). 그 응답에 `/assets/*` 규칙 `Cache-Control: public, max-age=31536000, immutable`이 붙어 **브라우저 HTTP 캐시에 1년** 남았다. 몇 분 뒤 서버는 정상 CSS를 줬지만(`cache: 'no-store'` 요청은 text/css) 일반 요청은 계속 HTML이었고 새로고침으로도 풀리지 않았다.

**원인**: Cloudflare Pages는 없는 파일에 SPA 폴백(index.html, 200 `text/html`)을 주고, `_headers`의 경로 규칙을 그 응답에도 붙인다(없는 파일 이름으로 `curl -I`해 확인). 배포가 엣지에 퍼지는 몇 초 동안 새 HTML과 아직 없는 자산이 섞이면 그 순간의 HTML이 자산 주소로 캐시된다. 서비스 워커(`public/sw.js`)는 HTML을 자산 캐시에 넣지 않았지만, 워커의 `fetch`도 오염된 HTTP 캐시를 그대로 받았다.

**고친 것**:
- `/assets/*` → `public, max-age=0, must-revalidate`(매번 재검증 — 잘못 받은 응답도 다음 요청에서 바로 바로잡힌다). **immutable·0보다 큰 max-age 금지**: `npm run check:dist`와 `scripts/security-headers.test.ts`가 막는다(어느 경로든 immutable 금지, 그 밖의 `Cache-Control`은 1시간 이하 — `cacheControlProblem`).
- 해시 없는 공개 파일(`/icons/*`, `/og-image.png`, 앞으로 더할 `/screenshots/*`) → 1시간. 이미 있는 파일은 폴백을 받을 일이 거의 없지만 새 파일을 더할 때 같은 일이 생길 수 있어 잘못 받은 응답이 남는 시간을 1시간 이하로 묶는다. 내용을 바꿀 때 주소의 `?v=N`을 올리는 규칙은 그대로다.
- **이미 오염된 브라우저를 풀려고 자산 주소를 한 번 모두 바꿨다**: 빌드 파일 이름에 세대 접두어(`assets/g2-[name]-[hash]` — `scripts/lib/asset-names.mjs`, `vite.config.ts`). 내용이 같아 해시가 그대로인 CSS·청크도 주소가 바뀐다. `check:dist`가 모든 자산 이름의 접두어를 확인한다. 오염된 주소를 또 버려야 할 때만 세대를 올린다(재검증 규칙에서는 저절로 풀리므로 보통은 올릴 일이 없다).
- 서비스 워커: `/assets/*` 응답이 HTML이면 HTTP 캐시를 건너뛰고(`cache: 'reload'`) **한 번만** 다시 받는다. 정상 응답이면 그것을 쓰고 저장하며(HTTP 캐시의 잘못된 사본도 덮인다), 그래도 HTML이면 예전처럼 그 응답을 그대로 돌려주고 저장하지 않는다. `VERSION` `hanpan-v3`(예전 이름 자산 캐시를 지운다). `e2e/pwa.spec.ts`가 확인한다(재시도를 뺀 워커로 실패하는 것도 확인).

**남은 동작(고치지 않음 — 확인만)**: 배포 전에 열어 둔 탭이 배포 뒤 없어진 화면 코드(lazy 청크)를 부르면 그 응답이 HTML이라 모듈을 못 읽고, 라우트 오류 화면 "화면을 불러오지 못했어요. / 잠시 후 다시 시도해 주세요. 문제가 계속되면 페이지를 새로고침해 주세요. / [새로고침]"이 본문에 나온다(헤더·하단 내비·푸터는 그대로, 주소는 바뀐 화면 주소). "새로고침"을 누르면 새 HTML이 새 청크를 불러 정상으로 돌아온다. 2026-12-22 mock 빌드 미리보기에서 그 청크 요청을 HTML(200)로 바꿔 390·1280px로 확인했다. 자동 새로고침(`vite:preloadError`)은 넣지 않았다.

## 8. 인증·세션·리디렉션

- Supabase Auth, OAuth PKCE. 콜백 경로는 `/auth/callback` 하나로 고정한다.
- Supabase Redirect URLs 허용 목록에는 운영 도메인과 로컬 주소만 정확히 등록한다. 프리뷰 도메인 와일드카드는 개발용 프로젝트에서만 쓴다.
- `redirectTo`는 `window.location.origin + '/auth/callback'`이다(`VITE_SITE_URL` 미사용). 허용 목록에 없는 origin이면 Supabase가 Site URL로 돌려보낸다 — 2026-11-26 Pages 배포 주소를 Redirect URLs에 넣기 전에 확인했다(Site URL `http://localhost:5173/?code=…`로 돌아감, [DEPLOYMENT §3.3](./DEPLOYMENT.md#33-auth-url-설정)). 그 code는 PKCE라 로그인을 시작한 origin이 아니면 세션으로 교환되지 않는다.
- PKCE: `detectSessionInUrl: false`로 자동 감지를 끄고 콜백 화면에서 `exchangeCodeForSession(code)`를 한 번만 호출한다. 처리 전에 `code`·`error`·토큰류 파라미터를 `history.replaceState`로 주소와 방문 기록에서 지운다. 공급자 오류 설명(`error_description`)은 화면·로그에 그대로 쓰지 않는다.
- 세션은 supabase-js 기본 저장소(localStorage)에 있다(§2 세션 탈취 잔여 위험).
- `returnTo`: `sessionStorage`에만 저장. `/`로 시작하고 `//`로 시작하지 않으며, 백슬래시·제어문자가 없고, `/login`·`/auth/callback`이 아닌 경우만 허용. 그 외는 `/`. 사용 즉시 삭제.
- 로그아웃·사용자 전환 시 사용자 context를 바꾸고, 화면 조회 훅은 사용자 키가 바뀌면 이전 사용자의 응답을 즉시 버리고 다시 불러온다(`useAsyncData`, 테스트로 고정). 다른 탭의 로그아웃 이벤트도 처리한다. 오프라인이라 전역 로그아웃이 실패하면 이 기기 세션만이라도 지운다.
- 가입 트리거는 OAuth 메타데이터를 profiles로 복사하지 않는다. 단, `auth.users.raw_user_meta_data`에는 공급자가 준 이름·사진 URL 등이 Supabase에 의해 저장될 수 있다 → [PRIVACY_DRAFT](./policies/PRIVACY_DRAFT.md)에 고지.
- 개발용 테스트 계정 선택은 mock 어댑터 안에만 있고 프로덕션 번들에 포함되지 않는다(`check:seed`로 확인).

## 9. 관리자 권한 부여

1. 대상자가 서비스에 한 번 로그인해 `auth.users`에 계정이 생긴다.
2. 운영자가 Supabase 대시보드 SQL Editor에서 사용자 id를 확인하고 `admin_roles`에 insert 한다(SQL은 [DEPLOYMENT §3.4](./DEPLOYMENT.md#34-최초-관리자-지정)).
3. 같은 세션에서 `audit_logs`에 수동 기록을 남긴다(누가, 언제, 왜).
4. 해제는 `delete from admin_roles where user_id = ...`.
5. 관리자 계정을 이용 제한하거나 관리자가 탈퇴를 요청하면 그 즉시 관리자 권한이 멈춘다(`is_admin()`이 active만 인정 — 마이그레이션 9). 영구히 빼려면 위 4번으로 `admin_roles`에서 지운다. 관리자는 자기 계정을 이용 제한할 수 없다.

- 앱에는 관리자를 지정하는 화면·RPC가 없다. 클라이언트 입력으로 관리자가 될 수 있는 경로를 만들지 않는다.
- `/admin` 화면(Phase 4)의 관리자 확인(`SessionUser.isAdmin`)과 프로필의 "관리자 도구" 링크 노출은 **사용성용**이다. 권한의 경계는 서버다: 관리자 조회 RPC는 `is_admin()`(admin_roles 행 + active 계정)으로 `NOT_ADMIN`, 숨김·계정 제한·신고 처리 RPC도 같고, 공간·카테고리 쓰기는 RLS가 막는다. 코드 주석(`src/pages/AdminPage.tsx`, `src/components/admin/adminShared.tsx`)에도 같은 원칙을 적었다.
- 관리자 쓰기는 모두 audit_logs에 남는다: RPC(`admin.report_update`·`admin.meeting_hidden`·`admin.user_status`·`meeting.cancel`(by_admin)) + 테이블 직접 쓰기 트리거(`admin.venue_*`·`admin.category_*`·`admin.game_*`).
- 관리자 수는 최소로 유지하고 분기마다 목록을 확인한다(제안).

## 10. 레이트 리밋과 부하

| 대상 | 방법 | 상태 |
|---|---|---|
| 모임 생성·신고·의견 보내기 | RPC 내부 집계(24시간 5개·진행 예정 10개, 신고 24시간 10건, 의견 24시간 10건 — 마이그레이션 13, `RATE_LIMITED`/`feedback_24h` → "의견은 하루 10건까지 보낼 수 있어요.") | 설계(DB 테스트로 확인) |
| 목록 조회 | 페이지 20개(RPC가 1~50으로 보정), 검색어 50자. Supabase API의 최대 반환 행 수 설정을 낮게(예: 100) 조정 권장 | `미확인:` 기본값 |
| 로그인 시도 | Supabase Auth 자체 제한 | `미확인:` 플랜별 수치 |
| 전체 요청 | Cloudflare 레이트 리밋 규칙 | `미확인:` 무료 플랜 제공 범위 |

공개 키로 profiles 전체 조회(닉네임·소개 수집)가 가능하다. 공개 필드만 있으므로 MVP에서는 허용하되, 소개란에 연락처를 적지 않도록 안내한다.

## 11. 로그와 개인정보

- 클라이언트 콘솔·오류 메시지에 토큰, 인가 코드, 이메일, 신청 메시지, 신고 본문, 의견 본문을 남기지 않는다.
- 콘솔 출력 점검(Phase 4, 2026-11-25): 앱 코드는 `console.*`를 직접 쓰지 않고 개발 모드 전용 `devWarn`/`devError`(`src/lib/devConsole.ts`, 운영 빌드에서는 `import.meta.env.DEV`가 false로 치환돼 출력 없음)만 쓴다. `src/lib/devConsole.test.ts`가 `src/`의 직접 호출을 검사한다. 사용처 5곳:
  | 위치 | 내용 | 개인정보·비밀 값 |
  |---|---|---|
  | `main.tsx` | 데이터 어댑터 준비 실패(오류 객체) | 키 값 없음(어댑터 오류는 원본 메시지 미보관) |
  | `data/supabase/client.ts` | 키 가드 경고(변수 이름·사유) | 키 값 없음 |
  | `data/supabase/mapping.ts` | 프론트가 모르는 카테고리·권역 코드 | 기준 데이터 코드만 |
  | `pages/RouteErrorPage.tsx` | 라우트 오류 객체 | 개발 모드에서만 |
  | `components/layout/AppErrorBoundary.tsx` | 전역 오류 + 컴포넌트 스택 | 개발 모드에서만 |
- 오류 화면(라우트·전역 오류 경계)은 오류 원문·스택을 보여주지 않고 코드별 문구만 보여준다.
- `audit_logs.meta`에는 상태값·필드 이름·시각만 기록한다.
- 외부 오류 수집·분석 도구는 도입하지 않는다(도입 시 개인정보처리방침 갱신 필요).
- `미확인:` Supabase·Cloudflare가 자체 보관하는 요청 로그(IP 등)의 범위와 기간.

## 12. 의존성

- 의존성은 최소로 유지하고 `package-lock.json`을 커밋한다. 배포 전 `npm audit` 결과를 확인해 기록한다. 기록(2026-11-25): Phase 5에서 `@axe-core/playwright`를 설치할 때 npm이 "found 0 vulnerabilities"(274개 패키지)를 출력했다. `npm audit`을 따로 실행해 보관한 기록은 없다 — 배포 직전에 다시 실행한다.
- Phase 5에 추가한 개발 의존성: `@axe-core/playwright` 4.14.1(정확한 버전, 하위 의존성 `axe-core` 4.14.1, 라이선스 MPL-2.0 — 개발·테스트에서만 쓰고 배포 번들에 들어가지 않음). registry.npmjs.org에서 받았고 `package-lock.json`에 sha512 integrity가 있다. 목적: 접근성 자동 점검(`e2e/a11y.spec.ts`).
- 이 PC는 `NODE_TLS_REJECT_UNAUTHORIZED=0`이 전역으로 켜져 있어 npm·Node의 TLS 인증서 검증이 꺼진 상태다. 저장소 설정은 바꾸지 않았다. integrity 값이 패키지 내용을 확인하지만, 전역 설정은 제거를 권장한다([NEXT_STEPS](./NEXT_STEPS.md)).
- 새 의존성 추가 시 목적·대안을 ROADMAP 또는 PR에 남긴다.

## 13. 미검증 항목

- RLS·GRANT: PGlite DB 테스트로 확인(§3). 실제 Supabase 개발 프로젝트(2026-11-26, SQL Editor): public 테이블 11개 모두 RLS 켜짐, `has_table_privilege('anon','public.meetings','INSERT')` false. publishable 키로 PostgREST를 직접 호출해 수정·삭제·관리자 데이터 조회가 거부되는지는 미확인([DEPLOYMENT §6](./DEPLOYMENT.md#6-첫-연결-확인-순서-개발용-프로젝트에서-먼저) 8단계).
- 어댑터 ↔ PostgREST 계층: 계약 테스트는 SQL 함수까지만 검증한다. 개발 프로젝트에서 화면이 부른 RPC의 인자 직렬화·정상 응답은 확인했다(2026-11-26). 오류 응답 필드(`code`/`message`/`details`)·JWT 오류 코드·테이블 insert/update 응답은 아직 확인하지 않았다.
- 동시 신청 경쟁: 미실행. 개발용 프로젝트는 준비됨(`scripts/race-test.ts`, 직접 연결 문자열 필요).
- 실제 OAuth 흐름: Google 왕복은 개발 프로젝트에서 확인(2026-11-26 — 콜백 뒤 주소창에 code 남지 않음). 허용 목록 밖 origin에서 로그인하면 Site URL로 돌아가는 동작도 같은 날 Pages 배포에서 확인(§8). Kakao는 2026-12-04 공유 사이트에서 로그인 성공(Supabase Auth 로그 `Login` — 이메일 비동의 가입·화면 흐름 세부는 미확인, [DEPLOYMENT §5](./DEPLOYMENT.md#5-kakao-oauth-선택)).
- CSP: 빌드 결과 + 생성 헤더로 주요 화면 위반 0건(§7, `npm run test:csp`). 실제 Cloudflare Pages가 `_headers`를 그대로 적용하는 것은 2026-11-26 첫 배포에서 확인(헤더 7종). 콘솔 CSP 위반은 홈·Google 왕복·내 모임에서 0건, 그 밖의 화면은 기록 없음.
- 카카오맵(2026-12-02): 실제 키로 받은 로더 설정으로 리소스 호스트(`t1`·`mts`·`map`·`image.kakaocdn.net`, 기본 타일 `mts`)는 확인했다(§7.1 — 처음 넣은 `daumcdn.net` 호스트 때문에 배포에서 주소 검색이 막혔고 같은 날 고쳤다). 고친 CSP 빌드(`7031f4f`)를 공유 사이트(https)에 배포한 뒤 공간 상세 지도·마커 표시, 지도 SDK·타일 요청 모두 200, CSP 위반·콘솔 오류 없음, 관리자 "주소로 좌표 찾기"(실제 카카오 주소 검색)를 확인했다(운영자 확인 — [DEPLOYMENT §5.1](./DEPLOYMENT.md#51-카카오맵지도-설정-선택-2026-12-02)). SDK의 `eval` 시험이 남길 것으로 예상한 위반 보고는 보이지 않았다(이유 `미확인:`). 마커 클릭 시 위반 여부, 도메인 미등록 시 401 동작은 `미확인:`.
- 후기·평점(마이그레이션 10): PGlite DB 테스트·계약 테스트로만 확인. 개발 프로젝트에 마이그레이션 10을 적용한 뒤 publishable 키로 `meeting_reviews` 직접 select가 거부되는지, 공개 RPC 응답에 작성자 id가 없는지, 두 계정으로 후기 작성 → 게임 페이지 반영 → 관리자 숨김을 확인해야 한다([NEXT_STEPS](./NEXT_STEPS.md)).
- (해결, Phase 5 검수) 관리자 권한이 계정 상태를 보지 않던 문제 — 마이그레이션 9로 active 계정만 관리자(§3.1). 개발 프로젝트에 적용하고 `is_admin()` 본문의 active 조건을 확인했다(2026-11-26). 이용 제한한 관리자의 권한 정지를 실서버에서 시험하지는 않았다.
- (해결) `profiles.status`는 공개 grant에서 빠졌다(Phase 2). 본인은 `get_my_profile`, 관리자는 `admin_search_users`로만 본다.
- Supabase 대시보드의 보안 점검 기능(Advisors 등)으로 RLS 누락 경고 확인: 프로젝트 생성 후 수행(개발 프로젝트의 결과는 아직 기록 없음). 참고: SQL Editor가 실행 전에 띄우는 RLS 경고는 테이블을 만들지 않는 insert에도 뜨는 오탐이 있었다([DEPLOYMENT §3.4](./DEPLOYMENT.md#34-최초-관리자-지정)).
- 외부 보안 점검·침투 테스트: 계획 없음.

## 14. 코드·산출물 감사 (Phase 5, 2026-11-25)

자동 검사로 고정했다: 소스는 `src/lib/securityAudit.test.ts`(단위 테스트, `npm run test`), 빌드 결과는 `scripts/check-dist.mjs`(`npm run check:dist`, verify에 포함).

**src(테스트 제외, 주석 제거 후)** — 모두 통과

| 검사 | 결과 |
|---|---|
| `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, 문자열 `setTimeout` | 0건 |
| `service_role`·`sb_secret_` | `data/supabase/keyGuard.ts`에만(가드 코드·안내 문구) |
| `console.*` | `lib/devConsole.ts`에만(`import.meta.env.DEV` 조건) |
| `localStorage` | `data/mock/`에만(개발·e2e 전용, 운영 번들에 없음 — `check:seed`). supabase 모드에서 앱이 직접 저장하는 데이터 없음 |
| `sessionStorage` | `lib/returnTo.ts`에만(로그인 후 복귀 경로) |
| `target="_blank"` | 외부 링크는 `ExternalLink`(https·`noopener noreferrer`)만. 그 밖에는 최초 설정 화면의 약관·방침 **내부** 링크 2개(새 탭 — 입력 중인 설정 보존. 스크린리더용 "(새 창에서 열림)"을 Phase 5에 추가) |
| `VITE_` 공개 변수 | 코드 = `src/vite-env.d.ts` = `.env.example` = README·ARCHITECTURE §11·DEPLOYMENT 표: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTH_KAKAO_ENABLED`, `VITE_SITE_URL`, `VITE_KAKAO_MAP_JS_KEY`(2026-12-02), `VITE_FEEDBACK_URL`(2026-12-07). 문서의 `VITE_SUPABASE_SERVICE_ROLE_KEY`·`VITE_KAKAO_REST_API_KEY`·`VITE_KAKAO_ADMIN_KEY`는 "넣으면 빌드가 멈추는 예"로만 등장. 빌드 전용 `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`는 `VITE_`가 아니라 번들에 들어가지 않는다(`npm run check:builds`가 번들에 없음을 확인) |

**dist(운영 빌드, `grep -F`)** — 우리 코드가 아니라 라이브러리 코드에서만 나온다

| 패턴 | 위치 | 판단 |
|---|---|---|
| `dangerouslySetInnerHTML` | 메인 청크(React DOM의 prop 처리), 라우터 청크(react-router `ScrollRestoration`의 SSR 스크립트) | 앱은 쓰지 않음. ScrollRestoration은 SPA 모드에서 `null`을 렌더 |
| `innerHTML` | 메인 청크(React DOM) | `dangerouslySetInnerHTML` 지원 코드. 앱은 쓰지 않음 |
| `Function(` | 메인 청크(Zod의 eval 가능 여부 시험) | jitless로 실행되지 않음. 실행돼도 CSP가 막음(§7) |
| `eval(`·`new Function`·`document.write`·`insertAdjacentHTML`·`outerHTML` | 없음 | - |
| `console.` | React DOM·스케줄러(`console.error` — 잡히지 않은 렌더 오류 보고), supabase-js(경고), 라우터 | 앱 코드의 출력은 운영 빌드에서 제거됨. 라이브러리 경고에는 토큰·개인정보를 넣지 않는다(`미확인:` supabase-js 경고 문구 전수 확인은 하지 않음) |
| `localStorage`·`sessionStorage` | supabase-js(세션 저장 — §8 잔여 위험), react-router `ScrollRestoration`(sessionStorage에 스크롤 위치), returnTo 청크(우리 코드), 정책 화면 청크(개인정보처리방침 본문의 낱말) | 앱 데이터 저장 없음. 스크롤 위치는 개인정보가 아님 |
| `service_role`·`sb_secret_` | supabase 청크(키 가드 코드) | 실제 키 값 없음 — `check:dist`가 `sb_secret_` 키 형태와 role이 anon이 아닌 JWT를 찾으면 실패 |
