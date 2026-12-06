import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import api, { setMaintenanceDetectedListener } from '../api';
import {
  DEFAULT_PLATFORM_STATUS,
  PlatformStatus,
  parsePlatformStatus,
} from '../utils/platformStatus';

interface PlatformStatusContextValue {
  status: PlatformStatus;
  loading: boolean;
  refreshStatus: () => Promise<PlatformStatus>;
}

const PlatformStatusContext = createContext<PlatformStatusContextValue>({
  status: DEFAULT_PLATFORM_STATUS,
  loading: false,
  refreshStatus: async () => DEFAULT_PLATFORM_STATUS,
});

const POLL_INTERVAL_MS = 15_000;
const EVENT_THROTTLE_MS = 3_000;

export const PlatformStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<PlatformStatus>(DEFAULT_PLATFORM_STATUS);
  const [loading, setLoading] = useState(false);
  const statusRef = useRef<PlatformStatus>(DEFAULT_PLATFORM_STATUS);
  const inFlightRef = useRef(false);
  const lastEventRefreshRef = useRef(0);

  const refreshStatus = useCallback(async (): Promise<PlatformStatus> => {
    if (inFlightRef.current) {
      return statusRef.current;
    }
    inFlightRef.current = true;
    setLoading(true);
    try {
      const res = await api.get('/content/status');
      const parsed = parsePlatformStatus(res.data?.data);
      statusRef.current = parsed;
      setStatus(parsed);
      return parsed;
    } catch {
      // En cas d'échec réseau, ne bascule jamais en maintenance
      return statusRef.current;
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        refreshStatus();
      }
    }, POLL_INTERVAL_MS);

    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshStatus();
      }
    });

    setMaintenanceDetectedListener(() => {
      const now = Date.now();
      if (now - lastEventRefreshRef.current < EVENT_THROTTLE_MS) {
        return;
      }
      lastEventRefreshRef.current = now;
      refreshStatus();
    });

    return () => {
      clearInterval(intervalId);
      sub.remove();
      setMaintenanceDetectedListener(null);
    };
  }, [refreshStatus]);

  return (
    <PlatformStatusContext.Provider value={{ status, loading, refreshStatus }}>
      {children}
    </PlatformStatusContext.Provider>
  );
};

export const usePlatformStatus = () => useContext(PlatformStatusContext);
