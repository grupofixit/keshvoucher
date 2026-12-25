// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../../lib/api';
import { apiFetch } from '../../lib/http';

export interface SmartNfcSessionData {
  id: string;
  session_code: string;
  tap_code?: string;
  ephemeral_token?: string;
  display_name: string;
  operator_name?: string;
  role: string;
  mode: 'CARD_TAP' | 'RECEIVE' | 'CHARGE' | 'SEND' | string;
  amount_cents: number;
  purpose: string;
  status: 'WAITING' | 'PAIRED' | 'PROCESSING' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED' | string;
  sender_name?: string;
  received_amount_cents?: number;
  fingerprint?: string;
  expires_at: string;
}

export interface SmartNfcOpenOptions {
  tab?: 'tap' | 'charge' | 'receive';
  prefillAmountMT?: string;
  prefillPurpose?: string;
  prefillTapCode?: string;
}

export function openSmartNfcModal(options?: SmartNfcOpenOptions): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('kesh:open-smart-nfc', { detail: options || {} }));
}

function broadcastActiveTapSession(sessionId: string | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('kesh:nfc-tap-session', { detail: sessionId }));
}

/**
 * Envia cancelamento imediato com keepalive (funciona mesmo durante fecho de aba/modal/navegação).
 */
export function cancelNfcSessionKeepalive(sessionId: string | null | undefined): void {
  if (!sessionId || typeof window === 'undefined') return;
  const tok = localStorage.getItem('kesh_access_token');
  if (!tok) return;
  fetch(`${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sessionId)}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}` },
    keepalive: true,
  }).catch(() => {});
}

/**
 * Hook partilhado para sessões NFC efémeras (Cartão Virtual Horizontal e SmartNfcModal).
 * Garante:
 * - Renovação automática de JWT via apiFetch (sem falhas silenciosas 401)
 * - Heartbeat a cada 2.2s (?hb=1)
 * - Descarte instantâneo (< 50ms) ao fechar modal, pressionar Escape, trocar aba, minimizar ou desmontar
 * - Proteção contra corrida in-flight (se fechar antes do POST terminar, cancela mal chegue a resposta)
 */
export function useSmartNfcSession(onCompleted?: (s: SmartNfcSessionData) => void) {
  const [session, setSession] = useState<SmartNfcSessionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeIdRef = useRef<string | null>(null);
  const activeStatusRef = useRef<string>('');
  const wantActiveRef = useRef(false);
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  const stopSession = useCallback(() => {
    wantActiveRef.current = false;
    const sid = activeIdRef.current;
    const st = activeStatusRef.current;
    activeIdRef.current = null;
    activeStatusRef.current = '';
    broadcastActiveTapSession(null);
    setSession(null);
    setError(null);
    if (sid && st !== 'COMPLETED') {
      cancelNfcSessionKeepalive(sid);
    }
  }, []);

  const startTapReady = useCallback(async (autoEnable = false) => {
    wantActiveRef.current = true;
    setLoading(true);
    setError(null);
    if (activeIdRef.current && activeStatusRef.current !== 'COMPLETED') {
      cancelNfcSessionKeepalive(activeIdRef.current);
      activeIdRef.current = null;
    }
    const res = await apiFetch<SmartNfcSessionData>('/api/v1/proximity/tap-ready', {
      method: 'POST',
      body: JSON.stringify({ auto_enable: autoEnable }),
    });
    setLoading(false);
    if (!res.ok || !res.data?.id) {
      if (wantActiveRef.current) {
        setError(res.error || 'Não foi possível ativar o modo Tap NFC.');
      }
      return null;
    }
    if (!wantActiveRef.current) {
      // Fechado enquanto o POST estava em trânsito -> descartar imediatamente!
      cancelNfcSessionKeepalive(res.data.id);
      return null;
    }
    activeIdRef.current = res.data.id;
    activeStatusRef.current = res.data.status;
    setSession(res.data);
    broadcastActiveTapSession(res.data.id);
    return res.data;
  }, []);

  const startCharge = useCallback(
    async (amountCents: number, purpose: string, targetCode?: string) => {
      wantActiveRef.current = true;
      setLoading(true);
      setError(null);
      if (activeIdRef.current && activeStatusRef.current !== 'COMPLETED') {
        cancelNfcSessionKeepalive(activeIdRef.current);
        activeIdRef.current = null;
      }
      const res = await apiFetch<SmartNfcSessionData>('/api/v1/proximity/charge', {
        method: 'POST',
        body: JSON.stringify({
          amount_cents: amountCents,
          purpose,
          target_code: targetCode?.trim() || undefined,
        }),
      });
      setLoading(false);
      if (!res.ok || !res.data?.id) {
        if (wantActiveRef.current) {
          setError(res.error || 'Não foi possível iniciar a cobrança por aproximação.');
        }
        return null;
      }
      if (!wantActiveRef.current) {
        cancelNfcSessionKeepalive(res.data.id);
        return null;
      }
      activeIdRef.current = res.data.id;
      activeStatusRef.current = res.data.status;
      setSession(res.data);
      return res.data;
    },
    []
  );

  const startReceiveOpen = useCallback(async (expectedCents: number, purpose: string) => {
    wantActiveRef.current = true;
    setLoading(true);
    setError(null);
    if (activeIdRef.current && activeStatusRef.current !== 'COMPLETED') {
      cancelNfcSessionKeepalive(activeIdRef.current);
      activeIdRef.current = null;
    }
    const res = await apiFetch<SmartNfcSessionData>('/api/v1/proximity/receive', {
      method: 'POST',
      body: JSON.stringify({
        amount_cents: expectedCents,
        purpose: purpose || 'Recebimento por Aproximação',
      }),
    });
    setLoading(false);
    if (!res.ok || !res.data?.id) {
      if (wantActiveRef.current) {
        setError(res.error || 'Não foi possível iniciar receção NFC.');
      }
      return null;
    }
    if (!wantActiveRef.current) {
      cancelNfcSessionKeepalive(res.data.id);
      return null;
    }
    activeIdRef.current = res.data.id;
    activeStatusRef.current = res.data.status;
    setSession(res.data);
    broadcastActiveTapSession(res.data.id);
    return res.data;
  }, []);

  // Polling + Heartbeat a cada 2.2s enquanto a sessão estiver ativa
  useEffect(() => {
    const sid = session?.id;
    const st = session?.status;
    if (!sid || !st || !['WAITING', 'PAIRED', 'PROCESSING'].includes(st)) return;

    const poll = async () => {
      const res = await apiFetch<SmartNfcSessionData>(
        `/api/v1/proximity/sessions/${encodeURIComponent(sid)}?hb=1`
      );
      if (!res.ok || !res.data) return;
      activeStatusRef.current = res.data.status;
      setSession(res.data);
      if (res.data.status === 'COMPLETED') {
        broadcastActiveTapSession(null);
        onCompletedRef.current?.(res.data);
      }
    };

    const timer = setInterval(() => {
      void poll();
    }, 2200);

    return () => clearInterval(timer);
  }, [session?.id, session?.status]);

  // Cleanup garantido no unmount e pagehide (descarte instantâneo ao sair da página/aba)
  useEffect(() => {
    const onPageHide = () => {
      if (activeIdRef.current && activeStatusRef.current !== 'COMPLETED') {
        cancelNfcSessionKeepalive(activeIdRef.current);
        activeIdRef.current = null;
        broadcastActiveTapSession(null);
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      onPageHide();
    };
  }, []);

  return {
    session,
    loading,
    error,
    setError,
    startTapReady,
    startCharge,
    startReceiveOpen,
    stopSession,
  };
}
