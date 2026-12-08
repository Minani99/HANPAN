# 앱 출시 준비 (안드로이드 Play 스토어 · 아이폰)

상태: 준비만 함 (2026-12-07 — 앱 코드 쪽 준비(안드로이드 앱 연결 파일 생성, 매니페스트 바로가기, 앱 버전 표시, 링크 미리보기)는 끝났다. Play 개발자 계정·서명 키·패키지 이름·도메인은 사용자 결정 전이고, 아무것도 가입·설치·배포하지 않았다)

> 이 문서의 외부 단계(개발자 계정 가입·결제, 서명 키 만들기, Play Console, Cloudflare 환경 변수)는 모두 **사용자가 직접** 한다. 콘솔 메뉴 이름·정책·요금은 바뀔 수 있으니 각 서비스 화면과 공식 문서를 기준으로 한다. `미확인:`은 실제로 확인하지 않은 것이다.
> 공개 저장소이므로 패키지 이름이 정해져도 서명 키 파일·비밀번호·지문 값·사이트 주소는 이 문서와 저장소에 적지 않는다(`<운영 도메인>`, `<패키지 이름>` 같은 자리표시자를 쓴다).

관련 문서: [NEXT_STEPS](./NEXT_STEPS.md)(결정 #1·#15) · [BETA_TEST](./BETA_TEST.md) · [DEPLOYMENT §2·§7](./DEPLOYMENT.md#2-환경-변수) · [SECURITY §7](./SECURITY.md#7-보안-헤더와-csp) · README "PWA(홈 화면 설치)"

## 0. 한눈에 보기

| 길 | 무엇 | 지금 |
|---|---|---|
| 홈 화면 앱(PWA) | 사이트를 휴대폰 홈 화면에 설치(안드로이드 크롬 "앱 설치", 아이폰 사파리 "홈 화면에 추가") | **됨**(2026-12-04 — README "PWA(홈 화면 설치)"). 스토어·계정 필요 없음 |
| 안드로이드 Play 스토어 | **TWA**(Trusted Web Activity): 사이트를 기기의 크롬으로 주소창 없이 여는 얇은 안드로이드 앱. 화면·기능은 사이트 그대로이고, 사이트를 배포하면 앱 업데이트 없이 바로 바뀐다 | 앱 쪽 준비 끝(§1). 계정·서명 키·패키지 이름·도메인은 사용자 결정(§2.1) |
| 아이폰 App Store | 네이티브 감싸기 앱 | **나중**(§3). 당분간 홈 화면 앱으로 안내 |

## 1. 앱에서 준비한 것 (2026-12-07)

- **안드로이드 앱 연결 파일**: 빌드 전용 환경 변수 `TWA_PACKAGE_NAME`·`TWA_SHA256_FINGERPRINTS`가 **둘 다** 있으면 `npm run build`가 `dist/.well-known/assetlinks.json`을 만든다(`vite.config.ts`, 규칙은 `scripts/lib/twa.mjs`). 내용은 "이 사이트의 모든 주소를 그 앱이 열어도 된다"는 선언(`delegate_permission/common.handle_all_urls`, `android_app` + 패키지 이름 + 서명 인증서 SHA-256 지문)이다.
  - 둘 다 비우면 파일을 만들지 않는다(지금 상태). 하나만 있거나 형식이 틀리면 **빌드가 멈춘다**(값은 출력하지 않음). 패키지 이름은 점으로 나눈 두 마디 이상(마디는 영문으로 시작, 영문·숫자·`_`), 지문은 `AA:BB:…` 32바이트(소문자로 넣어도 대문자로 맞춤), 여러 개면 쉼표로 — 최대 10개.
  - `VITE_`가 아니므로 번들(브라우저 코드)에 들어가지 않는다. `_headers`에 `Content-Type: application/json`·1시간 캐시 규칙이 붙는다(파일이 있을 때만 — 없으면 그 주소는 SPA 폴백 HTML).
  - `npm run check:dist`가 파일이 env와 같은지·JSON 구조를 확인하고, `npm run check:builds`가 예시 값(`com.example.hanpan`, 가짜 지문)으로 생성·실패 경우를 확인한다.
- **매니페스트 바로가기**(`public/manifest.webmanifest` `shortcuts`): 앱 아이콘을 길게 누르면 "모임 만들기"(`/meetings/new`)·"내 모임"(`/my/meetings`). 로그인하지 않았으면 로그인 화면을 거쳐 그 화면으로 돌아온다. 아이콘은 기존 192 아이콘을 같은 주소로 다시 쓴다(서비스 워커가 미리 받는 파일 그대로 — 캐시 버전을 올리지 않았다).
- **앱 버전 표시**: 마이 화면 맨 아래 "앱 정보"와 전역 오류 화면에 `HANPAN 베타 0.9.0 · 빌드 abc1234`(버전은 `package.json`, 빌드는 커밋 앞 7자리 — §4).
- **링크 미리보기**: `public/og-image.png`(1200×630) + `index.html`의 Open Graph 태그. `VITE_SITE_URL`이 https origin이면 빌드가 그림 주소를 절대 주소로 만든다([DEPLOYMENT §2](./DEPLOYMENT.md#2-환경-변수)). 스토어 등록 화면 자료는 아님(§2.6).

## 2. 안드로이드 (TWA)

### 2.1 먼저 정할 것 (사용자)

1. **도메인**([NEXT_STEPS #1](./NEXT_STEPS.md#1-사용자-결정-필요)): TWA 앱은 한 도메인에 묶인다. 연결 파일이 그 도메인의 `/.well-known/assetlinks.json`에 있어야 주소창 없이 열린다. `<프로젝트>.pages.dev`로 시작할 수도 있지만, 나중에 도메인을 바꾸면 앱을 새 도메인으로 다시 만들어 업데이트해야 한다(§2.7). 가능하면 운영 도메인을 정한 뒤에 만든다.
2. **패키지 이름**(예: `com.<이름>.<앱>` — 도메인을 거꾸로 쓴 모양이 관례): **스토어에 올린 뒤에는 바꿀 수 없다.** 다른 앱이 쓰는 이름과 겹치면 안 된다. 도메인 결정과 함께 정한다.
3. **앱 이름**: HANPAN은 가칭이다(결정 #1).
4. **Play 개발자 계정**: 개인 또는 조직. 등록비는 **일회성 유료**다 — `미확인:` 현재 금액(가입 화면에서 확인). 신원 확인 절차가 있다. 가입·결제는 사용자 결정이다.
   - `미확인:` 새 **개인** 계정은 프로덕션에 공개하기 전에 정해진 인원 이상의 테스터가 정해진 기간 동안 **비공개 테스트**에 참여해야 한다는 정책이 있었다. 현재 인원·기간은 Play Console 안내에서 확인한다(베타 테스트와 함께 계획 — [BETA_TEST](./BETA_TEST.md)).

### 2.2 앱 만들기 — 둘 중 하나

이 저장소에는 안드로이드 프로젝트를 넣지 않는다(서명 키 보호, 웹 코드와 분리 — 새 npm 의존성도 늘리지 않는다). 저장소 밖 별도 폴더에서 만든다.

| 방법 | 무엇 | 필요한 것 |
|---|---|---|
| **PWABuilder**(웹 도구) | 사이트 주소를 넣으면 매니페스트를 읽어 안드로이드 패키지(스토어용 `.aab`, 직접 설치용 `.apk`, 서명 키, assetlinks 예시)를 만들어 준다 | 브라우저만. 외부 서비스에 사이트 주소를 넣는 일이다. `미확인:` 현재 화면 구성·옵션 |
| **Bubblewrap CLI**(Google Chrome Labs) | `bubblewrap init --manifest https://<운영 도메인>/manifest.webmanifest` → `bubblewrap build` | **JDK와 Android SDK**(처음 실행 때 내려받기를 제안한다). 전역 설치 도구 — 이 저장소의 `package.json`에는 넣지 않는다 |

공통으로 넣을 값(우리 매니페스트와 맞춤): host = 운영 도메인, 시작 주소 `/`, 테마·배경 `#ffffff`, 아이콘 512·maskable 512(`public/icons/`), 표시 방식 standalone, 화면 방향 고정 없음. 알림 위임·위치 위임은 끈다(앱에 알림·위치 기능이 없다). `미확인:` 매니페스트 바로가기가 생성 도구를 거쳐 앱에 그대로 들어가는지.

### 2.3 서명 키와 지문

- **업로드 키**: 생성 도구가 만드는 keystore 파일(`.keystore`/`.jks`)과 비밀번호. **저장소·채팅·공유 폴더에 올리지 않는다.** 비밀번호 관리자 + 오프라인 백업 두 곳에 보관한다. 잃어버렸을 때의 재설정 절차는 `미확인:`(Play App Signing을 쓰면 업로드 키 재설정을 요청할 수 있는 것으로 안다).
- **Play App Signing**: Google이 실제 배포용 **앱 서명 키**를 보관하고, 개발자는 업로드 키로 서명해 올린다. 사용자 기기에 설치되는 앱은 Google의 앱 서명 키로 서명되므로, `assetlinks.json`에는 **Play Console에 표시되는 앱 서명 키 인증서의 SHA-256 지문**을 넣어야 한다(메뉴 위치 `미확인:` — 앱 무결성·앱 서명 화면). 직접 설치(`.apk`)로 시험할 때는 업로드 키 지문도 함께 넣는다(쉼표로 두 개).
- 지문 확인(JDK의 keytool): `keytool -list -v -keystore <keystore 파일> -alias <별칭>` → `SHA256:` 줄. Play Console이 assetlinks JSON 예시를 보여 주면 그 지문 값을 쓴다.

### 2.4 사이트에 연결 파일 올리기 (설정만으로)

1. Cloudflare Pages → 프로젝트 → 설정 → 환경 변수 → **Production**에 `TWA_PACKAGE_NAME` = `<패키지 이름>`, `TWA_SHA256_FINGERPRINTS` = `<지문>`(여러 개면 쉼표). 값은 저장소·문서에 적지 않는다. 미리 보기(Preview)에는 넣지 않는다(앱은 운영 도메인만 연다).
2. **재배포**(환경 변수는 다음 빌드부터 들어간다 — 대시보드에서 다시 배포하거나 다음 push).
3. 확인:

   ```sh
   curl -sI https://<운영 도메인>/.well-known/assetlinks.json   # 200, content-type: application/json, cache-control: public, max-age=3600
   curl -s  https://<운영 도메인>/.well-known/assetlinks.json   # package_name·sha256_cert_fingerprints가 넣은 값과 같은지
   ```

   - `<!doctype html>`이 오면 파일이 없는 것이다(SPA 폴백). 환경 변수 이름·적용 환경(Production)·빌드 로그를 확인한다. 하나만 넣었거나 형식이 틀리면 빌드가 실패한다.
   - `미확인:` Cloudflare Pages가 `.well-known` 폴더를 그대로 올리고 위 헤더로 응답하는지는 실제 배포에서 확인하지 않았다(로컬 `vite preview`·`check:dist`로만 확인).
   - Google의 Digital Asset Links API로도 확인할 수 있다: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://<운영 도메인>&relation=delegate_permission/common.handle_all_urls`
4. 앱을 설치했는데 맨 위에 주소 줄(크롬 맞춤 탭 모양)이 보이면 연결이 안 된 것이다 — 패키지 이름·지문(앱 서명 키인지 업로드 키인지)을 다시 본다.

### 2.5 테스트 트랙 → 출시

1. **내부 테스트**: 운영자·지인 몇 명의 기기에 설치(알파 — [BETA_TEST](./BETA_TEST.md) §1).
2. **비공개 테스트**: 모집한 베타 테스터. 새 개인 계정이면 위 정책의 인원·기간을 채운다(`미확인:`).
3. **프로덕션**: 심사 → 공개.

실제 기기 확인표(내부 테스트에서):

- [ ] 설치 후 주소 줄 없이 열린다(연결 파일 동작).
- [ ] Google 로그인·카카오 로그인이 앱 안에서 끝까지 된다. TWA는 WebView가 아니라 기기의 크롬으로 열리므로 Google의 WebView 로그인 차단 대상이 아닐 것으로 본다 — `미확인:` 실제 기기. 로그인 중 다른 도메인(Google·카카오·Supabase)으로 가는 동안 위에 작은 주소 줄이 보일 수 있다(정상).
- [ ] 카카오톡 앱이 있는 기기에서 카카오 로그인이 카카오톡으로 넘어갔다가 앱으로 돌아온다 — `미확인:`.
- [ ] 뒤로 가기, 공유 버튼(모임 링크), 오프라인 화면, 마이 → 앱 정보의 버전·빌드.
- [ ] 아이콘을 길게 눌러 바로가기 2개.

### 2.6 스토어 등록 자료

| 자료 | 상태 |
|---|---|
| 앱 아이콘 512×512 PNG | `public/icons/icon-512.png`(모서리 투명). `미확인:` Play 아이콘 규격(투명·모양 처리) — 맞지 않으면 꽉 찬 바탕 버전을 `scripts/make-app-icons.mjs`로 만든다 |
| 그래픽 이미지(feature graphic) 1024×500 | **없음**. 링크 미리보기 그림(`scripts/make-og-image.mjs`)과 같은 구성으로 만들 수 있다 |
| 휴대폰 스크린샷 | 없음. `미확인:` 최소 장수·비율. 실제 데이터 화면으로 찍고 다른 사람 닉네임이 보이지 않게 한다 |
| 짧은 설명·자세한 설명 | 없음(`미확인:` 글자 수 제한) |
| 개인정보처리방침 URL | `https://<운영 도메인>/policies/privacy` — **지금은 법률 검토 전 초안**([NEXT_STEPS #3](./NEXT_STEPS.md#1-사용자-결정-필요)). 공개 출시 전에 확정한다 |
| 데이터 보안(Data safety) 양식 | [PRIVACY_DRAFT](./policies/PRIVACY_DRAFT.md)의 수집 항목 기준으로 작성(광고·추적 없음) |
| 콘텐츠 등급 설문·대상 연령 | 만 14세 미만 이용 결정(#3)과 함께 |
| 카테고리 | 소셜 또는 엔터테인먼트(매니페스트 `categories`와 맞춤) |

### 2.7 도메인을 바꾸면

1. 새 도메인에도 같은 `TWA_*` 값으로 배포해 `/.well-known/assetlinks.json`이 나오게 한다.
2. 생성 도구의 host를 새 도메인으로 바꿔 새 버전을 빌드·업로드한다(패키지 이름·서명 키는 그대로).
3. 예전 도메인은 새 도메인으로 넘겨 둔다(업데이트하지 않은 기기는 예전 도메인을 연다).
4. Supabase Redirect URLs·Site URL, Google·카카오 로그인 설정도 새 도메인으로([DEPLOYMENT §3.3·§4·§5](./DEPLOYMENT.md#33-auth-url-설정)).

## 3. 아이폰

- **지금**: 사파리 공유 → "홈 화면에 추가"(마이 화면에 안내 문구가 있다 — README "PWA(홈 화면 설치)"). `미확인:` 홈 화면 앱에서 Google·카카오 로그인이 끝까지 되는지.
- **App Store(나중)**: 사이트를 감싼 네이티브 앱을 올리려면 Mac(Xcode)과 Apple Developer Program 가입(**연회비** — `미확인:` 금액)이 필요하다. 사이트를 그대로 감싸기만 한 앱은 심사 지침 4.2(최소 기능)로 **거절될 위험**이 크다. 앱에서만 되는 기능(예: 푸시 알림)이 생긴 뒤에 검토한다.

## 4. 버전 규칙

- `package.json`의 `version`이 앱에 보이는 버전이다. **0.x는 베타**("HANPAN 베타 0.9.0"), 1.0.0부터는 "베타"가 붙지 않는다(`src/lib/appInfo.ts`).
- 올리는 때(안): 테스터에게 알릴 만한 수정은 0.9.1처럼 셋째 자리, 기능 추가는 0.10.0처럼 둘째 자리. `npm version <버전> --no-git-tag-version`(`package.json`·`package-lock.json`을 함께 고친다).
- **빌드** = 커밋 앞 7자리: Cloudflare Pages가 주는 `CF_PAGES_COMMIT_SHA` → GitHub Actions의 `GITHUB_SHA` → 로컬 `git` → 알 수 없으면 `local`(`vite.config.ts`). 테스터 보고에 적힌 빌드로 `git show <7자리>`를 하면 어느 코드였는지 찾을 수 있다.
- TWA 앱 껍데기의 버전(versionCode·versionName)은 사이트 버전과 따로다. 앱 설정(아이콘·이름·도메인)을 바꿔 다시 올릴 때만 올린다.

## 5. 사용자 결정 (NEXT_STEPS #15)

- 앱 출시 경로: Play 스토어(TWA)를 낼지, 낸다면 언제(도메인 확정 뒤 권장), 개인/조직 계정, 등록비 결제.
- 패키지 이름·앱 이름(스토어에 올린 뒤 패키지 이름은 못 바꿈).
- 서명 키 보관 방법(누가, 어디에 백업).
- 아이폰 App Store는 나중으로 미룰지.
