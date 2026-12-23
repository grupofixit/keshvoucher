// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { API_BASE_URL } from '../lib/api';

const INACTIVITY_LIMIT_MS = 5 * 60 * 1000; // 5 minutos
const ACTIVITY_CHECK_INTERVAL_MS = 30 * 1000; // 30 segundos
const PROACTIVE_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutos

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
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (params: any) => Promise<void>;
  switchPersona: (role: string) => Promise<void>;
  activateUSSDAccount: (identifier: string, ussdPin: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [balanceCents, setBalanceCents] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  const lastActivityRef = useRef<number>(Date.now());
  const lastRefreshRef = useRef<number>(Date.now());
  const refreshFnRef = useRef<() => Promise<void>>(async () => {});
  const logoutFnRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    // Restaurar sessão do localStorage
    const savedToken = localStorage.getItem('kesh_access_token');
    const savedRefreshToken = localStorage.getItem('kesh_refresh_token');
    const savedUser = localStorage.getItem('kesh_user_profile');

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setRefreshToken(savedRefreshToken);
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.clear();
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (token) {
      lastActivityRef.current = Date.now();
      lastRefreshRef.current = Date.now();
      refreshProfile();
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
        logoutFnRef.current();
        return;
      }

      if (now - lastRefreshRef.current >= PROACTIVE_REFRESH_INTERVAL_MS) {
        lastRefreshRef.current = now;
        refreshFnRef.current();
      }
    }, ACTIVITY_CHECK_INTERVAL_MS);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, updateActivity));
      window.clearInterval(intervalId);
    };
  }, [token]);

  const refreshProfile = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setBalanceCents(data.balance_cents || 0);
        localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('kesh:refresh-notifications'));
        }
      } else if (res.status === 401 && refreshToken) {
        // Tentar renovar token
        await handleRefreshToken();
      }
    } catch {
      // Offline fallback
    }
  };

  const handleRefreshToken = async () => {
    if (!refreshToken) {
      logout();
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (res.ok) {
        const data = await res.json();
        setToken(data.access_token);
        setRefreshToken(data.refresh_token);
        setUser(data.user);
        localStorage.setItem('kesh_access_token', data.access_token);
        localStorage.setItem('kesh_refresh_token', data.refresh_token);
        localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
      } else {
        logout();
      }
    } catch {
      logout();
    }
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

    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUser(data.user);
    localStorage.setItem('kesh_access_token', data.access_token);
    localStorage.setItem('kesh_refresh_token', data.refresh_token);
    localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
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

    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUser(data.user);
    localStorage.setItem('kesh_access_token', data.access_token);
    localStorage.setItem('kesh_refresh_token', data.refresh_token);
    localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
  };

  const switchPersona = async (role: string) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha ao alternar persona');
    }

    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUser(data.user);
    localStorage.setItem('kesh_access_token', data.access_token);
    localStorage.setItem('kesh_refresh_token', data.refresh_token);
    localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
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

    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUser(data.user);
    localStorage.setItem('kesh_access_token', data.access_token);
    localStorage.setItem('kesh_refresh_token', data.refresh_token);
    localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
  };

  const logout = async () => {
    if (token) {
      try {
        await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignora erro de rede no logout
      }
    }
    setToken(null);
    setRefreshToken(null);
    setUser(null);
    setBalanceCents(0);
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

