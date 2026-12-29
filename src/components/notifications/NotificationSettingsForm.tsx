import { useId, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useDataAdapter } from '../../data';
import type { NotificationSettings } from '../../data/types';
import { useAsyncData } from '../../data/useAsyncData';
import { getErrorMessage } from '../../domain/errorMessages';
import { NOTIFICATION_SETTING_ITEMS } from '../../domain/notifications';
import { ErrorState } from '../ui/ErrorState';
import { Spinner } from '../ui/Spinner';
import { Switch } from '../ui/Switch';
import { useToast } from '../ui/Toast';

export interface NotificationSettingsFormProps {
  /** 저장된 설정이 바뀔 때(저장 성공 뒤) */
  onSaved?: (settings: NotificationSettings) => void;
}

/** 알림 켜기/끄기: 전체 스위치 + 종류별 스위치. 누르면 바로 저장한다 */
export function NotificationSettingsForm({ onSaved }: NotificationSettingsFormProps) {
  const adapter = useDataAdapter();
  const { userKey } = useAuth();
  const settings = useAsyncData(`notification-settings:${userKey}`, () => adapter.getNotificationSettings());
  if (settings.status === 'loading') {
    return <Spinner label="알림 설정을 불러오는 중이에요." size="1.25rem" />;
  }
  if (settings.status === 'error' || !settings.data) {
    return <ErrorState title="알림 설정을 불러오지 못했어요." onRetry={settings.retry} />;
  }
  return <SettingsSwitches key={userKey} initial={settings.data} onSaved={onSaved} />;
}

function SettingsSwitches({ initial, onSaved }: { initial: NotificationSettings } & NotificationSettingsFormProps) {
  const adapter = useDataAdapter();
  const toast = useToast();
  const groupLabelId = useId();
  const [settings, setSettings] = useState(initial);
  const saved = useRef(initial);
  // 빠르게 여러 번 눌러도 누른 순서대로 저장한다
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(0);

  const change = (patch: Partial<NotificationSettings>) => {
    const next = { ...settings, ...patch };
    const seq = ++latest.current;
    setSettings(next);
    queue.current = queue.current.then(async () => {
      try {
        await adapter.updateNotificationSettings(next);
        saved.current = next;
        onSaved?.(next);
      } catch (error) {
        // 뒤에 누른 것이 있으면 그 저장이 최종 상태를 정한다
        if (seq === latest.current) setSettings(saved.current);
        toast.show(getErrorMessage(error), { tone: 'error' });
      }
    });
  };

  return (
    <div data-testid="notification-settings">
      <Switch
        label="알림 받기"
        hint={settings.enabled ? '앱 안 알림 목록으로 알려 드려요.' : '꺼져 있어요. 꺼 둔 동안의 일은 알림으로 남지 않아요.'}
        checked={settings.enabled}
        onChange={(event) => change({ enabled: event.target.checked })}
      />
      <div role="group" aria-labelledby={groupLabelId} className="mt-3 border-t border-border pt-3">
        <p id={groupLabelId} className="text-sm font-bold text-ink">
          받을 알림
        </p>
        {NOTIFICATION_SETTING_ITEMS.map((item) => (
          <Switch
            key={item.group}
            label={item.label}
            hint={item.hint}
            checked={settings[item.group]}
            disabled={!settings.enabled}
            onChange={(event) => change({ [item.group]: event.target.checked })}
          />
        ))}
      </div>
    </div>
  );
}
