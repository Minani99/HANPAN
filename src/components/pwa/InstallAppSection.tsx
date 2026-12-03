import { promptInstall, useInstallMode } from '../../lib/pwa';
import { Button } from '../ui/Button';

export const IOS_INSTALL_GUIDE = "사파리의 공유 버튼(아이폰은 화면 아래쪽, 아이패드는 위쪽)을 누르고 '홈 화면에 추가'를 고르세요.";

/**
 * 마이 화면의 '홈 화면에 앱 추가' 안내(다른 마이 섹션과 같은 모양 — 보조 버튼만, Primary 없음).
 * - 설치 창을 띄울 수 있는 브라우저(안드로이드 크롬 등): '앱 설치' 보조 버튼 → 브라우저 설치 창
 * - iOS 사파리: 공유 메뉴 안내 문구
 * - 이미 앱으로 실행 중이거나(standalone) 둘 다 아니면 그리지 않는다.
 */
export function InstallAppSection() {
  const mode = useInstallMode();
  if (mode !== 'prompt' && mode !== 'ios') return null;
  return (
    <section aria-labelledby="install-app" className="mt-12 border-t border-border pt-7" data-testid="install-app" data-mode={mode}>
      <h2 id="install-app" className="text-lg font-heavy text-ink">
        홈 화면에 앱 추가
      </h2>
      {mode === 'prompt' ? (
        <>
          <p className="mt-1.5 text-sm text-text">홈 화면에서 앱처럼 바로 열 수 있어요.</p>
          <Button variant="secondary" className="mt-4" onClick={() => promptInstall()}>
            앱 설치
          </Button>
        </>
      ) : (
        <p className="mt-1.5 text-sm leading-relaxed text-text text-wrap-ko">{IOS_INSTALL_GUIDE}</p>
      )}
    </section>
  );
}
