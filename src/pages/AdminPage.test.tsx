import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from '../auth/RequireAuth';
import { createMockAdapter } from '../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../data/mock/seed';
import { resetKakaoMapSdkForTests } from '../lib/kakaoMapSdk';
import { RETURN_TO_STORAGE_KEY } from '../lib/returnTo';
import { createFakeKakaoMaps, removeFakeKakao } from '../test/fakeKakaoMaps';
import { renderRoutes } from '../test/renderWithProviders';
import { AdminPage } from './AdminPage';

const routes: RouteObject[] = [
  { path: '/', element: <p>홈 화면</p> },
  { path: '/login', element: <p>로그인 화면</p> },
  { path: '/profile', element: <p>프로필 화면</p> },
  { path: '/meetings/:id', element: <p>모임 상세</p> },
  { path: '/venues/:id', element: <p>공간 상세</p> },
  { Component: RequireAuth, children: [{ path: '/admin', Component: AdminPage }] },
];

afterEach(() => {
  resetKakaoMapSdkForTests();
  removeFakeKakao();
});

function renderAdmin(sessionUserId: string | null, path = '/admin') {
  const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId });
  return renderRoutes(routes, { initialEntries: [path], adapter });
}

describe('AdminPage 접근', () => {
  it('비로그인: returnTo(/admin)를 저장하고 로그인으로', async () => {
    const { router } = renderAdmin(null);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY)).toBe('/admin');
    window.sessionStorage.clear();
  });

  it('일반 계정: 권한 없음 화면, 관리자 데이터 요청을 하지 않는다', async () => {
    const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId: DEV_ACCOUNT_IDS.userB });
    const listReports = vi.spyOn(adapter, 'adminListReports');
    renderRoutes(routes, { initialEntries: ['/admin'], adapter });
    expect(await screen.findByRole('heading', { level: 1, name: '접근 권한이 없어요.' })).toBeInTheDocument();
    expect(screen.getByText('관리자 도구는 운영자 계정만 쓸 수 있어요.')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(listReports).not.toHaveBeenCalled();
    // 클라이언트 확인을 건너뛰어도 데이터 계층이 NOT_ADMIN으로 막는다(mock — 실제 경계는 DB)
    await expect(adapter.adminListReports({}, { limit: 20, offset: 0 })).rejects.toMatchObject({ code: 'NOT_ADMIN' });
  });
});

describe('AdminPage 관리자', () => {
  it('탭 8개(키보드 이동), 기본은 신고 탭(접수 상태)', async () => {
    const user = userEvent.setup();
    const { router } = renderAdmin(DEV_ACCOUNT_IDS.admin);
    const tablist = await screen.findByRole('tablist', { name: '관리 항목' });
    // 마이그레이션 10: 후기·게임 탭, 마이그레이션 13: 의견 탭 추가
    expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '신고',
      '모임',
      '후기',
      '사용자',
      '공간',
      '게임',
      '카테고리',
      '의견',
    ]);
    expect(within(tablist).getByRole('tab', { name: '신고' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('admin-report-list')).toHaveTextContent('[예시] 칩만 쓰는 비금전 홀덤 친목 모임');

    within(tablist).getByRole('tab', { name: '신고' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(within(tablist).getByRole('tab', { name: '모임' })).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toBe('?tab=meetings');
    expect(await screen.findByTestId('admin-meeting-list')).toBeInTheDocument();
  });

  it('신고 상태 변경 + 메모 저장 → 접수 목록에서 빠진다', async () => {
    const user = userEvent.setup();
    const { adapter } = renderAdmin(DEV_ACCOUNT_IDS.admin);
    const item = await screen.findByTestId('admin-report');
    await user.selectOptions(within(item).getByTestId('admin-report-status'), 'resolved');
    await user.type(within(item).getByLabelText('관리자 메모 (신고자에게 보이지 않아요)'), '숨김 처리');
    await user.click(within(item).getByTestId('admin-report-save'));
    expect(await screen.findByText('신고 처리 상태를 저장했어요.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('admin-report')).not.toBeInTheDocument());
    const saved = (adapter as ReturnType<typeof createMockAdapter>).snapshot().reports.find((r) => r.id === 'seed-report-01');
    expect(saved).toMatchObject({ status: 'resolved', adminNote: '숨김 처리', handledBy: DEV_ACCOUNT_IDS.admin });
  });

  it('모임 숨김은 사유가 있어야 확인 버튼이 눌린다', async () => {
    const user = userEvent.setup();
    renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=meetings');
    const rows = await screen.findAllByTestId('admin-meeting');
    const target = rows.find((row) => row.textContent?.includes('[예시] 퇴근하고 코드네임 한 판'));
    if (!target) throw new Error('대상 모임 행 없음');
    await user.click(within(target).getByRole('button', { name: '숨기기' }));
    const dialog = screen.getByRole('dialog', { name: '이 모임을 숨길까요?' });
    const confirm = within(dialog).getByRole('button', { name: '숨기기' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('숨김 사유 (필수)'), '스팸 신고 확인');
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(await screen.findByText('모임을 숨겼어요.')).toBeInTheDocument();
  });

  it('게임 탭: 비활성 포함 목록, 등록(검증·첫 오류 포커스·이름 중복), 비활성 전환은 확인 대화상자', async () => {
    const user = userEvent.setup();
    const { adapter } = renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=games');
    const rows = await screen.findAllByTestId('admin-game');
    expect(rows.some((row) => row.textContent?.includes('[예시] 안개 낀 기차역') && row.textContent.includes('비활성'))).toBe(true);
    expect(rows.find((row) => row.textContent?.includes('[예시] 저택의 마지막 밤'))).toHaveTextContent('스토리형 · 한 번만 플레이');

    await user.click(screen.getByRole('button', { name: '새 게임 등록' }));
    const editor = screen.getByTestId('game-editor');
    await user.click(within(editor).getByTestId('game-save'));
    expect(within(editor).getByLabelText('게임 이름')).toHaveFocus();
    expect(within(editor).getByLabelText('게임 이름')).toHaveAccessibleDescription(expect.stringContaining('게임 이름을 1~60자로 적어 주세요.'));

    await user.type(within(editor).getByLabelText('게임 이름'), '코드네임');
    await user.selectOptions(within(editor).getByLabelText('게임 장르'), 'party');
    await user.click(within(editor).getByTestId('game-save'));
    expect(await within(editor).findByText('같은 이름의 게임이 이미 있어요.')).toBeInTheDocument();

    await user.clear(within(editor).getByLabelText('게임 이름'));
    await user.type(within(editor).getByLabelText('게임 이름'), '  [[테스트] 새 시나리오  ');
    await user.selectOptions(within(editor).getByLabelText('게임 장르'), 'murder_mystery');
    await user.type(within(editor).getByLabelText('최소 인원 (선택)'), '6');
    await user.type(within(editor).getByLabelText('최대 인원 (선택)'), '4');
    await user.click(within(editor).getByTestId('game-save'));
    expect(within(editor).getByLabelText('최소 인원 (선택)')).toHaveFocus();
    await user.clear(within(editor).getByLabelText('최대 인원 (선택)'));
    await user.type(within(editor).getByLabelText('최대 인원 (선택)'), '7');
    await user.click(within(editor).getByLabelText(/스토리형/));
    await user.click(within(editor).getByTestId('game-save'));
    expect(await screen.findByText('게임을 등록했어요.')).toBeInTheDocument();
    const mock = adapter as ReturnType<typeof createMockAdapter>;
    expect(mock.snapshot().games.find((game) => game.name === '[테스트] 새 시나리오')).toMatchObject({
      categoryId: 'murder_mystery',
      minPlayers: 6,
      maxPlayers: 7,
      isStory: true,
      isActive: true,
    });

    const codenames = (await screen.findAllByTestId('admin-game')).find((row) => row.textContent?.includes('코드네임'))!;
    await user.click(within(codenames).getByRole('button', { name: '코드네임 비활성으로 전환' }));
    const dialog = screen.getByRole('dialog', { name: '비활성으로 바꿀까요?' });
    await user.click(within(dialog).getByRole('button', { name: '비활성으로 전환' }));
    expect(await screen.findByText('게임을 비활성으로 바꿨어요.')).toBeInTheDocument();
    expect(mock.snapshot().games.find((game) => game.id === 'seed-game-01')?.isActive).toBe(false);
  });

  it('후기 탭: 전체/숨김만, 숨김은 사유 필수(확인 대화상자) → 숨김만 목록에 나오고 해제할 수 있다', async () => {
    const user = userEvent.setup();
    const { adapter } = renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=reviews');
    const rows = await screen.findAllByTestId('admin-review');
    const spoiler = rows.find((row) => row.textContent?.includes('마지막 장면에서 범인이'));
    if (!spoiler) throw new Error('스포일러 후기 행 없음');
    expect(spoiler).toHaveTextContent('[예시] 저택의 마지막 밤');
    expect(spoiler).toHaveTextContent('[예시] 저택의 마지막 밤 시나리오 모임');
    expect(spoiler).toHaveTextContent('작성자 예시사용자A');
    expect(spoiler).toHaveTextContent('칭찬: 분위기를 잘 이끌어요 · 또 같이 하고 싶어요');
    expect(within(spoiler).getByRole('img', { name: '별점 5점' })).toBeInTheDocument();

    await user.click(within(spoiler).getByRole('button', { name: '숨기기' }));
    const dialog = screen.getByRole('dialog', { name: '이 후기를 숨길까요?' });
    const confirm = within(dialog).getByRole('button', { name: '숨기기' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('숨김 사유 (필수)'), '스포일러 표시 확인 필요');
    await user.click(confirm);
    expect(await screen.findByText('후기를 숨겼어요.')).toBeInTheDocument();
    const mock = adapter as ReturnType<typeof createMockAdapter>;
    expect(mock.snapshot().reviews.find((review) => review.id === 'seed-review-04')).toMatchObject({
      isHidden: true,
      hiddenReason: '스포일러 표시 확인 필요',
      hiddenBy: DEV_ACCOUNT_IDS.admin,
    });

    await user.click(screen.getByRole('button', { name: '숨김만' }));
    const hidden = await screen.findAllByTestId('admin-review');
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toHaveTextContent('숨김 사유: 스포일러 표시 확인 필요');
    await user.click(within(hidden[0]!).getByRole('button', { name: '숨김 해제' }));
    await user.click(within(screen.getByRole('dialog', { name: '숨김을 해제할까요?' })).getByRole('button', { name: '숨김 해제' }));
    expect(await screen.findByText('숨긴 후기가 없어요.')).toBeInTheDocument();
  });

  it('공간 탭: 키가 없으면 좌표 찾기 버튼 대신 직접 입력 안내, 전화·좌표·지도 링크 검증(첫 오류 포커스) → 저장', async () => {
    vi.stubEnv('VITE_KAKAO_MAP_JS_KEY', '');
    const user = userEvent.setup();
    const { adapter } = renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=venues');
    await screen.findAllByTestId('admin-venue');
    await user.click(screen.getByRole('button', { name: '새 공간 등록' }));
    const editor = screen.getByTestId('venue-editor');
    expect(within(editor).queryByTestId('venue-geocode-button')).not.toBeInTheDocument();
    expect(within(editor).getByTestId('venue-geocode-manual')).toHaveTextContent('위도·경도를 직접 적어 주세요');

    await user.type(within(editor).getByLabelText('공간 이름'), '새 예시 카페');
    await user.selectOptions(within(editor).getByLabelText('권역'), 'dunsan_tanbang');
    await user.type(within(editor).getByLabelText('주소'), '대전 서구 예시로 5 (가상 주소)');
    await user.click(within(editor).getByLabelText('보드게임 카페'));
    await user.type(within(editor).getByLabelText('대표 전화 (선택)'), '1588-0000');
    await user.type(within(editor).getByLabelText('위도 (선택)'), '36.35');
    await user.click(within(editor).getByTestId('venue-save'));
    // 화면 순서상 첫 오류(경도 — 위도와 함께)로 포커스
    expect(within(editor).getByLabelText('경도 (선택)')).toHaveFocus();
    expect(within(editor).getByLabelText('경도 (선택)')).toHaveAccessibleDescription(expect.stringContaining('위도와 경도는 함께'));
    expect(within(editor).getByLabelText('대표 전화 (선택)')).toHaveAccessibleDescription(expect.stringContaining('숫자 9~12자리'));

    await user.type(within(editor).getByLabelText('경도 (선택)'), '127.38');
    await user.clear(within(editor).getByLabelText('대표 전화 (선택)'));
    await user.type(within(editor).getByLabelText('대표 전화 (선택)'), '042-000-0000');
    await user.type(within(editor).getByLabelText('네이버 지도 링크 (선택)'), 'https://map.naver.com.evil.example/1');
    await user.click(within(editor).getByTestId('venue-save'));
    expect(within(editor).getByLabelText('네이버 지도 링크 (선택)')).toHaveFocus();
    expect(within(editor).getByLabelText('네이버 지도 링크 (선택)')).toHaveAccessibleDescription(
      expect.stringContaining('네이버 지도 장소 링크만'),
    );

    await user.clear(within(editor).getByLabelText('네이버 지도 링크 (선택)'));
    await user.type(within(editor).getByLabelText('네이버 지도 링크 (선택)'), 'https://naver.me/hanpanNew');
    await user.type(within(editor).getByLabelText('카카오맵 링크 (선택)'), 'https://place.map.kakao.com/hanpan-new');
    await user.click(within(editor).getByTestId('venue-save'));
    expect(await screen.findByText('공간을 등록했어요.')).toBeInTheDocument();
    const mock = adapter as ReturnType<typeof createMockAdapter>;
    expect(mock.snapshot().venues.find((venue) => venue.name === '새 예시 카페')).toMatchObject({
      phone: '042-000-0000',
      latitude: 36.35,
      longitude: 127.38,
      naverPlaceUrl: 'https://naver.me/hanpanNew',
      kakaoPlaceUrl: 'https://place.map.kakao.com/hanpan-new',
    });
  });

  it('공간 탭: 권역 아래 포함 동네 도움말(대표 전화 도움말과 같은 마크업·aria-describedby) — 권역을 바꾸면 문구가 바뀐다', async () => {
    vi.stubEnv('VITE_KAKAO_MAP_JS_KEY', '');
    const user = userEvent.setup();
    renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=venues');
    const rows = await screen.findAllByTestId('admin-venue');

    // 기존 공간 수정: 그 공간의 권역(궁동·봉명) 문구로 시작
    await user.click(within(rows.find((row) => row.textContent?.includes('보드게임 카페 C'))!).getByRole('button', { name: '보드게임 카페 C 수정' }));
    let editor = screen.getByTestId('venue-editor');
    expect(within(editor).getByLabelText('권역')).toHaveAccessibleDescription('포함 동네: 궁동·봉명동·어은동·장대동(충남대·KAIST·유성온천 주변)');
    await user.click(within(editor).getByRole('button', { name: '취소' }));

    await user.click(screen.getByRole('button', { name: '새 공간 등록' }));
    editor = screen.getByTestId('venue-editor');
    const region = within(editor).getByLabelText('권역');
    expect(within(region).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '권역을 골라 주세요',
      '둔산·탄방',
      '월평·갈마',
      '궁동·봉명',
      '은행·대흥',
      '노은·지족',
      '관저·가수원',
      '도안',
      '용전·가양',
      '송촌·중리',
      '그 외 대전',
    ]);
    expect(region).toHaveAccessibleDescription('권역을 고르면 포함 동네를 보여 드려요.');

    await user.selectOptions(region, 'wolpyeong_galma');
    expect(region).toHaveAccessibleDescription('포함 동네: 월평동·갈마동·만년동');
    const hint = document.getElementById(region.getAttribute('aria-describedby') ?? '');
    expect(hint).toHaveTextContent('포함 동네: 월평동·갈마동·만년동');
    // 같은 폼의 대표 전화 도움말과 같은 요소·클래스(FieldMessages의 hint)
    const phone = within(editor).getByLabelText('대표 전화 (선택)');
    const phoneHint = document.getElementById(phone.getAttribute('aria-describedby') ?? '');
    expect(phoneHint).not.toBeNull();
    expect(hint?.tagName).toBe(phoneHint?.tagName);
    expect(hint?.className).toBe(phoneHint?.className);
    expect(hint?.id).toBe(`${region.id}-hint`);

    await user.selectOptions(region, 'doan');
    expect(region).toHaveAccessibleDescription('포함 동네: 도안동·용계동·학하동');
    await user.selectOptions(region, 'etc_daejeon');
    expect(region).toHaveAccessibleDescription('포함 동네: 위 권역에 없는 대전 지역');

    // 권역을 비우고 저장 → 오류가 생겨도 도움말은 남고, aria-describedby = 도움말 + 오류
    await user.selectOptions(region, '');
    await user.click(within(editor).getByTestId('venue-save'));
    expect(region.getAttribute('aria-describedby')?.split(' ')).toEqual([`${region.id}-hint`, `${region.id}-error`]);
    expect(region).toHaveAccessibleDescription(expect.stringContaining('권역을 고르면 포함 동네를 보여 드려요.'));
    expect(region).toHaveAccessibleDescription(expect.stringContaining('권역을 골라 주세요.'));
  });

  it('공간 탭: 키가 있으면 "주소로 좌표 찾기" → 첫 결과 좌표를 채우고, 결과가 여럿이면 확인 안내, 없으면 오류', async () => {
    vi.stubEnv('VITE_KAKAO_MAP_JS_KEY', 'test-key');
    const fake = createFakeKakaoMaps({
      geocode: (address) =>
        address.includes('없는')
          ? [[], 'ZERO_RESULT']
          : [
              [
                { x: '127.3786', y: '36.3518' },
                { x: '127.4', y: '36.4' },
              ],
              'OK',
            ],
    });
    fake.installReady();
    const user = userEvent.setup();
    renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=venues');
    const rows = await screen.findAllByTestId('admin-venue');
    const target = rows.find((row) => row.textContent?.includes('보드게임 카페 C'))!;
    await user.click(within(target).getByRole('button', { name: '보드게임 카페 C 수정' }));
    const editor = screen.getByTestId('venue-editor');
    expect(within(editor).queryByTestId('venue-geocode-manual')).not.toBeInTheDocument();

    await user.click(within(editor).getByTestId('venue-geocode-button'));
    expect(await within(editor).findByTestId('venue-geocode-message')).toHaveTextContent('검색 결과 2개 중 첫 번째 좌표');
    expect(within(editor).getByTestId('venue-geocode-message')).toHaveAttribute('role', 'status');
    expect(within(editor).getByLabelText('위도 (선택)')).toHaveValue('36.3518');
    expect(within(editor).getByLabelText('경도 (선택)')).toHaveValue('127.3786');
    expect(fake.calls.geocode).toEqual(['대전 유성구 예시로 56 (가상 주소)']);

    await user.clear(within(editor).getByLabelText('주소'));
    await user.click(within(editor).getByTestId('venue-geocode-button'));
    expect(within(editor).getByTestId('venue-geocode-message')).toHaveTextContent('주소를 먼저 적어 주세요.');
    await user.type(within(editor).getByLabelText('주소'), '없는 주소');
    await user.click(within(editor).getByTestId('venue-geocode-button'));
    await waitFor(() => expect(within(editor).getByTestId('venue-geocode-message')).toHaveTextContent('이 주소로 좌표를 찾지 못했어요.'));
    expect(within(editor).getByTestId('venue-geocode-message')).toHaveAttribute('role', 'alert');
  });

  it('사용자 탭: 본인은 바꿀 수 없고, 제한은 영구 제재가 아니라는 안내', async () => {
    renderAdmin(DEV_ACCOUNT_IDS.admin, '/admin?tab=users');
    expect(await screen.findByText(/이용 제한은 영구 제재가 아니며 이의제기를 검토해요/)).toBeInTheDocument();
    const rows = await screen.findAllByTestId('admin-user');
    const self = rows.find((row) => row.textContent?.includes('예시관리계정'));
    expect(self).toHaveTextContent('내 계정은 바꿀 수 없어요');
  });
});
