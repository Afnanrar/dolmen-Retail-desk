import { useCallback, useEffect, useState } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

export interface NetworkStatus {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  isOffline: boolean;
  recheck: () => Promise<boolean>;
}

function deriveOffline(state: NetInfoState): boolean {
  if (state.isConnected === false) return true;
  if (state.isInternetReachable === false) return true;
  return false;
}

export function useNetworkStatus(): NetworkStatus {
  const [isConnected, setIsConnected] = useState(true);
  const [isInternetReachable, setIsInternetReachable] = useState<
    boolean | null
  >(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(state.isConnected !== false);
      setIsInternetReachable(state.isInternetReachable);
    });
    void NetInfo.fetch().then((state) => {
      setIsConnected(state.isConnected !== false);
      setIsInternetReachable(state.isInternetReachable);
    });
    return () => unsubscribe();
  }, []);

  const recheck = useCallback(async () => {
    const state = await NetInfo.fetch();
    const offline = deriveOffline(state);
    setIsConnected(state.isConnected !== false);
    setIsInternetReachable(state.isInternetReachable);
    return !offline;
  }, []);

  return {
    isConnected,
    isInternetReachable,
    isOffline: !isConnected || isInternetReachable === false,
    recheck,
  };
}
