import { useState, useOptimistic, startTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import notificationQueries from '../../notification/queries';
import useBooleanState from '../../../shared/hooks/useBooleanState';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { disablePush, enablePush, requestPushPermission } from '../../notification/push';
import { getOrCreateInstallationId } from '../../notification/localPush';

export default function useNotificationEnabledState() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [installationId] = useState(getOrCreateInstallationId);
  const statusQuery = notificationQueries.pushStatus(installationId);
  const { data, isPending, isError, isFetching, refetch } = useQuery(statusQuery);
  const isEnabled =
    data?.isActive === true &&
    data?.hasLocalSubscription === true &&
    'Notification' in window &&
    Notification.permission === 'granted';
  const [changing, { setTrue: startChanging, setFalse: endChanging }] = useBooleanState();
  const [optimisticEnabled, setOptimisticEnabled] = useOptimistic(isEnabled);

  async function disableNotifications() {
    try {
      await disablePush();
    } finally {
      await queryClient.invalidateQueries({ queryKey: statusQuery.queryKey });
    }
  }

  function handleToggleNotificationEnabled() {
    if (changing || isPending || isError || isFetching) return;

    startChanging();

    const nextEnabledState = !isEnabled;

    startTransition(async () => {
      try {
        if (nextEnabledState) {
          if (!(await requestPushPermission())) return;
          startTransition(() => {
            setOptimisticEnabled(true);
          });

          await enablePush();
          await queryClient.invalidateQueries({ queryKey: statusQuery.queryKey });
        } else {
          setOptimisticEnabled(false);
          await disableNotifications();
        }
      } catch (error) {
        toast.open(
          <StatusToast
            message={
              error instanceof Error
                ? error.message
                : '알림 설정을 변경하지 못했어요. 다시 시도해 주세요.'
            }
            status="error"
          />,
        );
      } finally {
        endChanging();
      }
    });
  }

  return {
    isEnabled: optimisticEnabled,
    changing,
    isLoading: isPending || isFetching,
    isError,
    refetch,
    handleToggleNotificationEnabled,
    disableNotifications,
  };
}
