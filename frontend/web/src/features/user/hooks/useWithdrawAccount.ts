import { useMutation, useQueryClient } from '@tanstack/react-query';
import { withdrawAccount } from '../api';
import { clearAccessToken } from '../../login/accessToken';
import { clearLocalPushSubscription } from '../../notification/localPush';

export default function useWithdrawAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: withdrawAccount,
    onSuccess: async () => {
      clearAccessToken();
      queryClient.clear();
      await clearLocalPushSubscription().catch(console.error);
    },
  });
}
