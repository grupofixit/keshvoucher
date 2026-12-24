// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../lib/api';

const INACTIVITY_LIMIT_MS = 5 * 60 * 1000; // 5 minutos
const ACTIVITY_CHECK_INTERVAL_MS = 30 * 1000; // 30 segundos
const PROACTIVE_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutos
const HIDE_BALANCE_STORAGE_KEY = 'kesh_hide_balance';
const HIDE_BALANCE_EVENT = 'kesh:hide-balance-changed';

export type BalanceStatus = 'loading' | 'ready' | 'error';

export interface UserProfile {
  id: string;
  username: string;
  kesh_id: string;
  full_name: string;
  email: string;
  phone_number: string;
  role: string;
  status: string;
  wallet_id: string;
  mfa_enabled: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  refreshToken: string | null;
  balanceCents: number;
  balanceStatus: BalanceStatus;
  hideBalance: boolean;
  toggleHideBalance: () => void;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (params: any) => Promise<void>;
  switchPersona: (role: string) => Promise<void>;
  activateUSSDAccount: (identifier: string, ussdPin: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readStoredHideBalance(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(HIDE_BALANCE_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [balanceCents, setBalanceCents] = useState<number>(0);
  const [balanceStatus, setBalanceStatus] = useState<BalanceStatus>('loading');
  const [hideBalance, setHideBalance] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const hasLoadedBalanceRef = useRef<boolean>(false);
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastRefreshRef = useRef<number>(Date.now());
  const refreshFnRef = useRef<() => Promise<string | null>>(async () => null);
  const logoutFnRef = useRef<() => Promise<void>>(async () => {});

  // Restaurar sessão e preferência de privacidade de saldo do localStorage
  useEffect(() => {
    setHideBalance(readStoredHideBalance());

    try {
      const savedToken = localStorage.getItem('kesh_access_token');
      const savedRefreshToken = localStorage.getItem('kesh_refresh_token');
      const savedUser = localStorage.getItem('kesh_user_profile');

      if (savedToken && savedUser) {
        setToken(savedToken);
        setRefreshToken(savedRefreshToken);
        setUser(JSON.parse(savedUser));
        setBalanceStatus('loading');
      }
    } catch {
      localStorage.removeItem('kesh_access_token');
      localStorage.removeItem('kesh_refresh_token');
      localStorage.removeItem('kesh_user_profile');
    }
    setLoading(false);
  }, []);

  // Sincronizar hideBalance entre componentes (UserCard, DashboardHeader, HomeDashboardSection) e abas
  useEffect(() => {
    const syncHideBalance = () => {
      setHideBalance(readStoredHideBalance());
    };

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === HIDE_BALANCE_STORAGE_KEY) {
        syncHideBalance();
      }
      if (
        e.key === 'kesh_access_token' ||
        e.key === 'kesh_refresh_token' ||
        e.key === 'kesh_user_profile'
      ) {
        try {
          const nextToken = localStorage.getItem('kesh_access_token');
          const nextRefresh = localStorage.getItem('kesh_refresh_token');
          const nextUserStr = localStorage.getItem('kesh_user_profile');
          setToken(nextToken);
          setRefreshToken(nextRefresh);
          setUser(nextUserStr ? JSON.parse(nextUserStr) : null);
        } catch {
          // ignore malformed storage entry
        }
      }
    };

    window.addEventListener(HIDE_BALANCE_EVENT, syncHideBalance);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(HIDE_BALANCE_EVENT, syncHideBalance);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Ouvir kesh:tokens-updated disparado pelo cliente HTTP centralizado (lib/http.ts)
  useEffect(() => {
    const onTokensUpdated = () => {
      try {
        const nextToken = localStorage.getItem('kesh_access_token');
        const nextRefresh = localStorage.getItem('kesh_refresh_token');
        const nextUserStr = localStorage.getItem('kesh_user_profile');
        if (nextToken) {
          setToken(nextToken);
          setRefreshToken(nextRefresh);
          lastRefreshRef.current = Date.now();
          if (nextUserStr) {
            setUser(JSON.parse(nextUserStr));
          }
        }
      } catch {
        // ignore parse errors
      }
    };

    window.addEventListener('kesh:tokens-updated', onTokensUpdated);
    return () => {
      window.removeEventListener('kesh:tokens-updated', onTokensUpdated);
    };
  }, []);

  const toggleHideBalance = useCallback(() => {
    setHideBalance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_BALANCE_STORAGE_KEY, next ? '1' : '0');
        window.dispatchEvent(
          new CustomEvent(HIDE_BALANCE_EVENT, { detail: { hideBalance: next } })
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleRefreshToken = async (): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    refreshInFlightRef.current = (async () => {
      const latestRefresh =
        (typeof window !== 'undefined' ? localStorage.getItem('kesh_refresh_token') : null) ||
        refreshToken;

      if (!latestRefresh) {
        await logoutFnRef.current();
        return null;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: latestRefresh }),
        });

        if (res.ok) {
          const data = await res.json();
          setToken(data.access_token);
          setRefreshToken(data.refresh_token);
          if (data.user) {
            setUser(data.user);
            localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
          }
          localStorage.setItem('kesh_access_token', data.access_token);
          localStorage.setItem('kesh_refresh_token', data.refresh_token);
          lastRefreshRef.current = Date.now();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('kesh:tokens-updated'));
          }
          return data.access_token as string;
        }

        // Caso lib/http.ts tenha acabado de rotacionar o token concorrentemente, verificar localStorage antes de encerrar sessão
        const storedAccessAfter =
          typeof window !== 'undefined' ? localStorage.getItem('kesh_access_token') : null;
        const storedRefreshAfter =
          typeof window !== 'undefined' ? localStorage.getItem('kesh_refresh_token') : null;
        if (storedRefreshAfter && storedRefreshAfter !== latestRefresh && storedAccessAfter) {
          setToken(storedAccessAfter);
          setRefreshToken(storedRefreshAfter);
          return storedAccessAfter;
        }

        await logoutFnRef.current();
        return null;
      } catch {
        // Em falha de rede temporária não destruir sessão caso o saldo já estivesse carregado, mas sinalizar erro se inicial
        if (!hasLoadedBalanceRef.current) {
          setBalanceStatus('error');
        }
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    return refreshInFlightRef.current;
  };

  const fetchMeWithToken = async (activeToken: string, allowRetryOn401: boolean) => {
    if (!hasLoadedBalanceRef.current) {
      setBalanceStatus('loading');
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });

      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setBalanceCents(typeof data.balance_cents === 'number' ? data.balance_cents : 0);
        hasLoadedBalanceRef.current = true;
        setBalanceStatus('ready');
        localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('kesh:refresh-notifications'));
        }
        return;
      }

      if (res.status === 401 && allowRetryOn401) {
        const newAccessToken = await handleRefreshToken();
        if (newAccessToken) {
          await fetchMeWithToken(newAccessToken, false);
        }
        return;
      }

      if (!hasLoadedBalanceRef.current) {
        setBalanceStatus('error');
      }
    } catch {
      if (!hasLoadedBalanceRef.current) {
        setBalanceStatus('error');
      }
    }
  };

  const refreshProfile = async () => {
    const activeToken =
      token || (typeof window !== 'undefined' ? localStorage.getItem('kesh_access_token') : null);
    if (!activeToken) return;
    await fetchMeWithToken(activeToken, true);
  };

  useEffect(() => {
    if (token) {
      lastActivityRef.current = Date.now();
      lastRefreshRef.current = Date.now();
      void refreshProfile();
    }
  }, [token]);

  // Atualização automática de saldo a cada 15s + sincronização imediata via Handshake/Notificação
  useEffect(() => {
    if (!token) return;

    const syncBalance = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refreshProfile();
    };

    const onBalanceSync = () => {
      void refreshProfile();
    };

    const onVisibility = () => {
      if (!document.hidden) {
        void refreshProfile();
      }
    };

    window.addEventListener('kesh:balance-sync', onBalanceSync);
    document.addEventListener('visibilitychange', onVisibility);
    const balanceTimer = window.setInterval(syncBalance, 15000);

    return () => {
      window.removeEventListener('kesh:balance-sync', onBalanceSync);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(balanceTimer);
    };
  }, [token]);

  // Monitorizar atividade do utilizador (idle timeout 5min + refresh proativo 10min)
  useEffect(() => {
    if (!token) return;

    const updateActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    events.forEach((evt) => window.addEventListener(evt, updateActivity, { passive: true }));

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      if (now - lastActivityRef.current > INACTIVITY_LIMIT_MS) {
        try {
          localStorage.setItem(
            'kesh_logout_reason',
            'Sessão encerrada após 5 minutos de inatividade por segurança.'
          );
        } catch {
          // Ignora erro de storage
        }
        void logoutFnRef.current();
        return;
      }

      if (now - lastRefreshRef.current >= PROACTIVE_REFRESH_INTERVAL_MS) {
        lastRefreshRef.current = now;
        void refreshFnRef.current();
      }
    }, ACTIVITY_CHECK_INTERVAL_MS);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, updateActivity));
      window.clearInterval(intervalId);
    };
  }, [token]);

  const applyNewAuthenticatedSession = (data: any) => {
    hasLoadedBalanceRef.current = typeof data.balance_cents === 'number';
    setBalanceCents(typeof data.balance_cents === 'number' ? data.balance_cents : 0);
    setBalanceStatus(typeof data.balance_cents === 'number' ? 'ready' : 'loading');
    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUser(data.user);
    localStorage.setItem('kesh_access_token', data.access_token);
    localStorage.setItem('kesh_refresh_token', data.refresh_token);
    localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
  };

  const login = async (identifier: string, password: string) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Credenciais inválidas');
    }

    applyNewAuthenticatedSession(data);
  };

  const register = async (params: any) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao realizar registo');
    }

    applyNewAuthenticatedSession(data);
  };

  const switchPersona = async (role: string) => {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Alternador de personas desativado em ambiente de produção.');
    }

    const res = await fetch(`${API_BASE_URL}/api/v1/auth/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha ao alternar persona');
    }

    applyNewAuthenticatedSession(data);
  };

  const activateUSSDAccount = async (identifier: string, ussdPin: string, newPassword: string) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/ussd-activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, ussd_pin: ussdPin, new_password: newPassword }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha na ativação da conta USSD');
    }

    applyNewAuthenticatedSession(data);
  };

  const logout = async () => {
    const currentToken =
      token || (typeof window !== 'undefined' ? localStorage.getItem('kesh_access_token') : null);
    if (currentToken) {
      try {
        await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // Ignora erro de rede no logout
      }
    }
    hasLoadedBalanceRef.current = false;
    setToken(null);
    setRefreshToken(null);
    setUser(null);
    setBalanceCents(0);
    setBalanceStatus('loading');
    localStorage.removeItem('kesh_access_token');
    localStorage.removeItem('kesh_refresh_token');
    localStorage.removeItem('kesh_user_profile');
  };

  refreshFnRef.current = handleRefreshToken;
  logoutFnRef.current = logout;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        refreshToken,
        balanceCents,
        balanceStatus,
        hideBalance,
        toggleHideBalance,
        loading,
        login,
        register,
        switchPersona,
        activateUSSDAccount,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider');
  }
  return context;
};
