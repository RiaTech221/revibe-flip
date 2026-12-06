import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/httpClient';
import {
  DEFAULT_PLATFORM_STATUS,
  PlatformStatus,
  parsePlatformStatus,
} from '../utils/platformStatus';

interface PlatformStatusContextValue {
  status: PlatformStatus;
  loading: boolean;
  refreshStatus: () => Promise<PlatformStatus>;
  setStatus: (next: PlatformStatus) => void;
}

const PlatformStatusContext = createContext<PlatformStatusContextValue>({
  status: DEFAULT_PLATFORM_STATUS,
  loading: false,
  refreshStatus: async () => DEFAULT_PLATFORM_STATUS,
  setStatus: () => {},
});

const POLL_INTERVAL_MS = 15_000;
const EVENT_THROTTLE_MS = 3_000;

export const PlatformStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatusState] = useState<PlatformStatus>(DEFAULT_PLATFORM_STATUS);
  const [loading, setLoading] = useState(false);
  const statusRef = useRef<PlatformStatus>(DEFAULT_PLATFORM_STATUS);
  const inFlightRef = useRef(false);
  const lastEventRefreshRef = useRef(0);

  const setStatus = useCallback((next: PlatformStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const refreshStatus = useCallback(async (): Promise<PlatformStatus> => {
    if (inFlightRef.current) {
      return statusRef.current;
    }
    inFlightRef.current = true;
    setLoading(true);
    try {
      // Le serveur renvoie déjà Cache-Control: no-store ; ne pas envoyer d'en-tête
      // Cache-Control côté requête (rejeté par la politique CORS stricte en prévol OPTIONS).
      const res = await api.get('/content/status');
      const parsed = parsePlatformStatus(res.data?.data);
      setStatus(parsed);
      return parsed;
    } catch {
      // En cas d'échec réseau, ne bascule jamais en maintenance
      return statusRef.current;
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [setStatus]);

  useEffect(() => {
    refreshStatus();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshStatus();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshStatus();
      }
    };

    const handleMaintenanceEvent = () => {
      const now = Date.now();
      if (now - lastEventRefreshRef.current < EVENT_THROTTLE_MS) {
        return;
      }
      lastEventRefreshRef.current = now;
      refreshStatus();
    };

    const handleWindowFocus = () => {
      refreshStatus();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('revibe:maintenance-detected', handleMaintenanceEvent);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('revibe:maintenance-detected', handleMaintenanceEvent);
    };
  }, [refreshStatus]);

  return (
    <PlatformStatusContext.Provider value={{ status, loading, refreshStatus, setStatus }}>
      {children}
    </PlatformStatusContext.Provider>
  );
};

export const usePlatformStatus = () => useContext(PlatformStatusContext);
