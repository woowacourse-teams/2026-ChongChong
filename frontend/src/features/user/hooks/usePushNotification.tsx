import { useState, useOptimistic, useTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import notificationQueries from '../../notification/queries';
import { useToast } from '../../../shared/providers/ToastProvider';
import StatusToast from '../../../shared/ui/toasts/StatusToast';
import { disablePush, enablePush, requestPushPermission } from '../../notification/push';
import { getOrCreateInstallationId } from '../../notification/localPush';

interface NotificationActiveData {
  isActive: boolean;
  hasLocalSubscription: boolean;
}

function isPushNotificationActive(data: NotificationActiveData | undefined) {
  return (
    data?.isActive === true &&
    data?.hasLocalSubscription === true &&
    'Notification' in window &&
    Notification.permission === 'granted'
  );
}

export default function usePushNotification() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [installationId] = useState(getOrCreateInstallationId);
  const statusQuery = notificationQueries.pushStatus(installationId);
  const { data, isPending, isError, isFetching, refetch } = useQuery(statusQuery);
  const [active, setActive] = useOptimistic(isPushNotificationActive(data));
  const [isChanging, startTransition] = useTransition();
  const isUpdating = isPending || isFetching || isChanging;

  async function disablePushNotification() {
    try {
      await disablePush();
    } finally {
      await queryClient.invalidateQueries({ queryKey: statusQuery.queryKey });
    }
  }

  function togglePushNotification() {
    startTransition(async () => {
      try {
        if (!active) {
          if (!(await requestPushPermission())) return;
          startTransition(() => {
            setActive(true);
          });

          await enablePush();
          await queryClient.invalidateQueries({ queryKey: statusQuery.queryKey });
        } else {
          setActive(false);
          await disablePushNotification();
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
      }
    });
  }

  return {
    active,
    isUpdating,
    isError,
    refetch,
    togglePushNotification,
    disablePushNotification,
  };
}
