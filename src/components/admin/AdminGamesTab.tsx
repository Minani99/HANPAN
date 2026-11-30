import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { getErrorCode, isDataAdapterError } from '../../data/adapter';
import { useDataAdapter } from '../../data';
import type { CategoryId, Game } from '../../data/types';
import { useAsyncData } from '../../data/useAsyncData';
import { CATEGORIES, getCategoryName } from '../../domain/categories';
import {
  GAME_FIELD_MESSAGES,
  GAME_LIMITS,
  GAME_SERVER_FIELD_MAP,
  STORY_GAME_BADGE,
  emptyGameFormValues,
  firstGameErrorField,
  formatPlayTime,
  formatPlayers,
  gamePath,
  gameToFormValues,
  validateGameForm,
  type GameFormErrors,
  type GameFormField,
  type GameFormValues,
} from '../../domain/games';
import { charLength } from '../../domain/limits';
import { formatRatingAverage } from '../../domain/reviews';
import { focusFormField } from '../../lib/focusField';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Notice } from '../ui/Notice';
import { Select } from '../ui/Select';
import { Skeleton } from '../ui/Skeleton';
import { TextField } from '../ui/TextField';
import { Textarea } from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import { adminErrorMessage } from './adminShared';

type Editing = { id: string | null; values: GameFormValues } | null;

/**
 * 관리자 · 게임: 목록(비활성 포함) + 등록·수정 폼 + 활성/비활성 전환(삭제 대신, 확인 대화상자).
 * 쓰기는 공간 탭과 같은 방식 — games 테이블 직접 쓰기(RLS is_admin). 앞뒤 공백은 DB before 트리거가 지우고,
 * 감사 기록(admin.game_*)은 after 트리거가 바뀐 필드 이름만 남긴다.
 */
export function AdminGamesTab() {
  const adapter = useDataAdapter();
  const toast = useToast();
  const { userKey } = useAuth();
  const [editing, setEditing] = useState<Editing>(null);
  const [toggle, setToggle] = useState<Game | null>(null);
  const games = useAsyncData(`admin-games:${userKey}`, () => adapter.adminListGames());

  const confirmToggle = async () => {
    if (!toggle) return;
    await adapter.adminSetGameActive(toggle.id, !toggle.isActive);
    toast.show(toggle.isActive ? '게임을 비활성으로 바꿨어요.' : '게임을 다시 활성으로 바꿨어요.', { tone: 'success' });
    setToggle(null);
    await games.refresh().catch(() => games.retry());
  };

  return (
    <div data-testid="admin-games">
      <Notice tone="info">
        모임 만들기의 게임 선택과 게임 페이지(/games/…)에 쓰이는 목록이에요. 이미 등록된 이름과 겹치지 않게 공식 이름으로 적어 주세요. 게임은
        삭제하지 않고 비활성으로 바꿔요(이미 연결된 모임과 후기는 그대로, 게임 페이지와 새 모임 선택에서는 빠져요).
      </Notice>

      {editing ? (
        <GameEditor
          key={editing.id ?? 'new'}
          editing={editing}
          onCancel={() => setEditing(null)}
          onSaved={async (message) => {
            setEditing(null);
            toast.show(message, { tone: 'success' });
            await games.refresh().catch(() => games.retry());
          }}
        />
      ) : (
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setEditing({ id: null, values: emptyGameFormValues() })}>
            새 게임 등록
          </Button>
        </div>
      )}

      {games.status === 'loading' ? (
        <div aria-busy="true" className="mt-4 space-y-3">
          <p role="status" className="sr-only">
            게임 목록을 불러오는 중이에요.
          </p>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : null}
      {games.status === 'error' ? (
        <ErrorState title="게임 목록을 불러오지 못했어요." description={adminErrorMessage(games.error)} onRetry={games.retry} />
      ) : null}
      {games.status === 'success' && games.data ? (
        games.data.length === 0 ? (
          <EmptyState title="등록된 게임이 없어요." description="'새 게임 등록'으로 첫 게임을 등록해 주세요." />
        ) : (
          <ul role="list" className="mt-6 border-t border-border" data-testid="admin-game-list">
            {games.data.map((game) => {
              const info = [formatPlayers(game), formatPlayTime(game)].filter(Boolean).join(' · ');
              const average = formatRatingAverage(game.ratingSummary.average);
              return (
                <li
                  key={game.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border py-4"
                  data-testid="admin-game"
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={game.isActive ? 'success' : 'status'}>{game.isActive ? '활성' : '비활성'}</Badge>
                      <Badge tone="genre">{getCategoryName(game.categoryId)}</Badge>
                      {game.isStory ? <Badge tone="status">{STORY_GAME_BADGE}</Badge> : null}
                    </p>
                    {game.isActive ? (
                      <Link
                        to={gamePath(game.id)}
                        className="mt-1.5 block text-base leading-snug font-bold text-ink text-wrap-ko underline-offset-4 hover:underline"
                      >
                        {game.name}
                      </Link>
                    ) : (
                      <p className="mt-1.5 text-base leading-snug font-bold text-ink text-wrap-ko">{game.name}</p>
                    )}
                    <p className="mt-0.5 text-sm text-muted text-wrap-ko">
                      {info || '인원·시간 정보 없음'} ·{' '}
                      {average ? `평점 ${average} (후기 ${game.ratingSummary.count}개)` : '아직 별점 없음'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditing({ id: game.id, values: gameToFormValues(game) })}
                      aria-label={`${game.name} 수정`}
                    >
                      수정
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setToggle(game)}
                      aria-haspopup="dialog"
                      aria-label={`${game.name} ${game.isActive ? '비활성으로 전환' : '활성으로 전환'}`}
                    >
                      {game.isActive ? '비활성으로 전환' : '활성으로 전환'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      <ConfirmDialog
        open={toggle !== null}
        onClose={() => setToggle(null)}
        title={toggle?.isActive ? '비활성으로 바꿀까요?' : '다시 활성으로 바꿀까요?'}
        description={toggle?.name}
        confirmLabel={toggle?.isActive ? '비활성으로 전환' : '활성으로 전환'}
        confirmLoadingLabel="처리하는 중"
        cancelLabel="그대로 두기"
        tone={toggle?.isActive ? 'danger' : 'default'}
        onConfirm={confirmToggle}
        errorMessage={adminErrorMessage}
      >
        <p>
          {toggle?.isActive
            ? '게임 페이지와 모임 만들기의 게임 선택에서 빠져요. 이미 연결된 모임과 남겨진 후기는 그대로예요.'
            : '게임 페이지가 다시 열리고 모임 만들기에서 고를 수 있어요.'}
        </p>
      </ConfirmDialog>
    </div>
  );
}

function GameEditor({
  editing,
  onCancel,
  onSaved,
}: {
  editing: NonNullable<Editing>;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const adapter = useDataAdapter();
  const [values, setValues] = useState<GameFormValues>(editing.values);
  const [errors, setErrors] = useState<GameFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const set = <K extends GameFormField>(field: K, value: GameFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const related: GameFormField[] = field === 'minPlayers' || field === 'maxPlayers' ? ['minPlayers', 'maxPlayers'] : [field];
      if (!related.some((key) => prev[key])) return prev;
      const next = { ...prev };
      for (const key of related) delete next[key];
      return next;
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setFormError(null);
    const result = validateGameForm(values);
    if (!result.ok) {
      flushSync(() => setErrors(result.errors));
      const first = firstGameErrorField(result.errors);
      if (first) focusFormField(formRef.current, first);
      return;
    }
    setBusy(true);
    try {
      await adapter.adminSaveGame(editing.id, result.input);
      await onSaved(editing.id ? '게임 정보를 저장했어요.' : '게임을 등록했어요.');
    } catch (error) {
      const detail = getErrorCode(error) === 'VALIDATION_FAILED' && isDataAdapterError(error) ? error.detail : undefined;
      const field = detail ? GAME_SERVER_FIELD_MAP[detail] : undefined;
      if (field) {
        const message = detail === 'name_taken' ? GAME_FIELD_MESSAGES.nameTaken : serverFieldMessage(field);
        flushSync(() => setErrors({ [field]: message }));
        focusFormField(formRef.current, field);
      } else {
        setFormError(adminErrorMessage(error));
      }
      setBusy(false);
    }
  };

  const numberField = (field: 'minPlayers' | 'maxPlayers' | 'playMinutes', label: string, hint: string) => (
    <TextField
      data-field={field}
      label={label}
      inputMode="numeric"
      value={values[field]}
      onChange={(event) => set(field, event.target.value)}
      maxLength={4}
      hint={hint}
      error={errors[field]}
    />
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      aria-labelledby="game-editor-title"
      className="mt-6 rounded-lg border border-border px-4 py-5 md:px-6"
      data-testid="game-editor"
    >
      {/* 관리자 화면은 h1(관리자 도구) 아래 h2가 없으므로 h2 — 제목 단계를 건너뛰지 않게 */}
      <h2 id="game-editor-title" className="text-lg font-heavy text-ink">
        {editing.id ? '게임 정보 수정' : '새 게임 등록'}
      </h2>
      {formError ? (
        <Notice tone="danger" role="alert" title="저장하지 못했어요" className="mt-4">
          {formError}
        </Notice>
      ) : null}
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <TextField
          data-field="name"
          label="게임 이름"
          value={values.name}
          onChange={(event) => set('name', event.target.value)}
          maxLength={GAME_LIMITS.nameMax}
          hint={`${charLength(values.name.trim())}/${GAME_LIMITS.nameMax}자 · 스토리형 시나리오는 공식 이름 그대로 적어 주세요.`}
          error={errors.name}
          required
        />
        <Select
          data-field="categoryId"
          label="게임 장르"
          value={values.categoryId}
          onChange={(event) => set('categoryId', event.target.value as CategoryId | '')}
          error={errors.categoryId}
          required
        >
          <option value="">장르를 골라 주세요</option>
          {CATEGORIES.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        {numberField('minPlayers', '최소 인원 (선택)', '숫자만, 1~99명')}
        {numberField('maxPlayers', '최대 인원 (선택)', '숫자만, 1~99명')}
        {numberField('playMinutes', '플레이 시간(분) (선택)', '숫자만, 1~1440분')}
        <Checkbox
          data-field="isStory"
          label="스토리형(한 번만 플레이 — 머더미스터리·방탈출형 카드게임 등)"
          checked={values.isStory}
          onChange={(event) => set('isStory', event.target.checked)}
          hint="이미 플레이한 사람에게 모임 상세에서 내용이 겹칠 수 있다고 안내해요."
          containerClassName="self-end"
        />
        <Textarea
          data-field="description"
          label="설명 (선택)"
          rows={3}
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
          maxLength={GAME_LIMITS.descriptionMax}
          containerClassName="md:col-span-2"
          hint={`${charLength(values.description.trim())}/${GAME_LIMITS.descriptionMax}자 · 줄거리의 결말·반전은 적지 마세요. 다른 서비스의 소개문을 복사하지 마세요.`}
          error={errors.description}
        />
        <Checkbox
          data-field="isActive"
          label="활성 (게임 페이지와 모임 만들기에 보여요)"
          checked={values.isActive}
          onChange={(event) => set('isActive', event.target.checked)}
        />
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          취소
        </Button>
        <Button type="submit" variant="primary" loading={busy} loadingLabel="저장하는 중" data-testid="game-save">
          {editing.id ? '저장' : '등록'}
        </Button>
      </div>
    </form>
  );
}

function serverFieldMessage(field: GameFormField): string {
  switch (field) {
    case 'name':
      return GAME_FIELD_MESSAGES.name;
    case 'categoryId':
      return GAME_FIELD_MESSAGES.categoryId;
    case 'minPlayers':
    case 'maxPlayers':
      return GAME_FIELD_MESSAGES.players;
    case 'playMinutes':
      return GAME_FIELD_MESSAGES.playMinutes;
    case 'description':
      return GAME_FIELD_MESSAGES.description;
    default:
      return '입력한 내용을 다시 확인해 주세요.';
  }
}
