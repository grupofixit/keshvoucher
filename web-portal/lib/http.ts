// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import { useCallback, useRef } from 'react';
import { API_BASE_URL, generateIdempotencyKey } from './api';

export interface ApiFetchOptions extends RequestInit {
  token?: string | null;
  idempotencyKey?: string;
}

export interface ApiFetchResponse<T = any> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  code?: string;
  retryAfterSec?: number;
}

const AUTH_BYPASS_REFRESH_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/ussd-activate',
  '/api/v1/auth/switch-persona',
];

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Executa renovação single-flight de sessão JWT (evita corridas em rotação de Refresh Token).
 */
export async function refreshSessionSingleFlight(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const savedRefresh = localStorage.getItem('kesh_refresh_token');
      if (!savedRefresh) return null;

      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: savedRefresh }),
      });

      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data?.access_token) return null;

      localStorage.setItem('kesh_access_token', data.access_token);
      if (data.refresh_token) {
        localStorage.setItem('kesh_refresh_token', data.refresh_token);
      }
      if (data.user) {
        localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
      }
      window.dispatchEvent(new Event('kesh:tokens-updated'));
      return data.access_token as string;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

function shouldAttemptRefresh(url: string): boolean {
  return !AUTH_BYPASS_REFRESH_PATHS.some((p) => url.includes(p));
}

function parseRetryAfterSeconds(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const trimmed = headerVal.trim();
  if (/^\d+$/.test(trimmed)) {
    return parseInt(trimmed, 10);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const diff = Math.ceil((parsedDate - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

async function parseResponseBody(res: Response): Promise<any> {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { message: raw };
  }
}

/**
 * Cliente HTTP centralizado com:
 * - Renovação Single-Flight automática em respostas 401 e repetição única transparente
 * - Tratamento amigável de Rate Limit (HTTP 429)
 * - Propagação consistente de X-Idempotency-Key
 */
export async function apiFetch<T = any>(
  path: string,
  options?: ApiFetchOptions
): Promise<ApiFetchResponse<T>> {
  const url = resolveApiUrl(path);
  const { token, idempotencyKey, headers: initHeaders, ...restInit } = options || {};

  const buildHeaders = (overrideToken?: string | null): Headers => {
    const headers = new Headers(initHeaders);
    const hasBody = restInit.body !== undefined && restInit.body !== null;
    const isFormData = typeof FormData !== 'undefined' && restInit.body instanceof FormData;
    if (hasBody && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const effectiveToken =
      overrideToken !== undefined
        ? overrideToken
        : token !== undefined
        ? token
        : typeof window !== 'undefined'
        ? localStorage.getItem('kesh_access_token')
        : null;

    if (effectiveToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${effectiveToken}`);
    }

    if (idempotencyKey) {
      headers.set('X-Idempotency-Key', idempotencyKey);
    }

    return headers;
  };

  try {
    let res = await fetch(url, {
      ...restInit,
      headers: buildHeaders(),
    });

    if (res.status === 401 && shouldAttemptRefresh(url)) {
      const refreshedToken = await refreshSessionSingleFlight();
      if (refreshedToken) {
        const retryHeaders = buildHeaders(refreshedToken);
        retryHeaders.set('Authorization', `Bearer ${refreshedToken}`);
        res = await fetch(url, {
          ...restInit,
          headers: retryHeaders,
        });
      }
    }

    const data = await parseResponseBody(res);

    if (res.status === 429) {
      const retryAfterSec = parseRetryAfterSeconds(res.headers.get('Retry-After'));
      return {
        ok: false,
        status: 429,
        data: data as T,
        error: 'Muitas tentativas seguidas. Aguarde alguns segundos antes de tentar novamente.',
        code: 'RATE_LIMITED',
        retryAfterSec,
      };
    }

    if (!res.ok) {
      const errorMessage =
        (typeof data?.error === 'string' && data.error) ||
        (typeof data?.message === 'string' && data.message) ||
        `Erro HTTP ${res.status}`;
      const errorCode = typeof data?.code === 'string' ? data.code : undefined;

      return {
        ok: false,
        status: res.status,
        data: data as T,
        error: errorMessage,
        code: errorCode,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: data as T,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null as unknown as T,
      error: 'Falha de ligação ao servidor KeshVoucher. Verifique a sua internet e tente novamente.',
      code: 'NETWORK_ERROR',
    };
  }
}

/**
 * Hook React para operações financeiras idempotentes:
 * reutiliza exatamente a mesma X-Idempotency-Key em retentativas após falhas de rede/5xx
 * até que resetKey() seja invocado após sucesso ou alteração dos dados do formulário.
 */
export function useIdempotentAction(prefix = 'kesh'): {
  getKey: () => string;
  resetKey: () => void;
} {
  const keyRef = useRef<string | null>(null);
  const prefixRef = useRef<string>(prefix);
  prefixRef.current = prefix;

  const getKey = useCallback((): string => {
    if (!keyRef.current) {
      keyRef.current = generateIdempotencyKey(prefixRef.current);
    }
    return keyRef.current;
  }, []);

  const resetKey = useCallback((): void => {
    keyRef.current = null;
  }, []);

  return { getKey, resetKey };
}
