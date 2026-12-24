// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import { PinConfirmModal } from './PinConfirmModal';

interface PendingCardRequest {
  id: string;
  merchant_name: string;
  amount_cents: number;
  purpose: string;
  status: string;
  expires_at: string;
  created_at: string;
}

/**
 * Emite alerta sonoro suave de 2 tons (Web Audio API) + vibração háptica
 * quando chega um novo pedido pendente de aprovação do Cartão Virtual.
 */
export function notifyNewCardApprovalAlert(): void {
  if (typeof window === 'undefined') return;

  try {
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    // Vibração indisponível ou bloqueada pelo navegador
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, start: 0, duration: 0.14 }, // C5
      { freq: 783.99, start: 0.13, duration: 0.24 }, // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Autoplay bloqueado pelo navegador — silenciar erro
  }
}

export const GlobalCardApprovalModal: React.FC = () => {
  const { token, refreshProfile } = useAuth();
  const [activeRequest, setActiveRequest] = useState<PendingCardRequest | null>(null);
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const decidingRef = useRef<boolean>(false);
  const lastAlertedRequestIdRef = useRef<string | null>(null);

  const pollPending = useCallback(async () => {
    if (!token || decidingRef.current) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const list: PendingCardRequest[] = await res.json();
      if (!Array.isArray(list)) return;

      const nextPending = list.find((r) => !dismissedIdsRef.current.has(r.id)) || null;
      setActiveRequest((prev) => {
        if (prev && list.some((r) => r.id === prev.id)) return prev;
        return nextPending;
      });
    } catch {
      // Silencioso em background polling
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      setActiveRequest(null);
      return;
    }

    void pollPending();

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void pollPending();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void pollPending();
    }, 3000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [token, pollPending]);

  // Tocar chime suave de 2 tons + vibrar apenas quando chegar um NOVO pedido pendente (ID diferente)
  useEffect(() => {
    if (!activeRequest?.id) return;
    if (activeRequest.id !== lastAlertedRequestIdRef.current) {
      lastAlertedRequestIdRef.current = activeRequest.id;
      notifyNewCardApprovalAlert();
    }
  }, [activeRequest?.id]);

  const handleDecide = async (decision: 'APPROVED' | 'DECLINED', pin?: string) => {
    if (!activeRequest || !token) return;
    decidingRef.current = true;
    const reqId = activeRequest.id;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/${reqId}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          decision,
          ...(pin ? { pin } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao processar decisão do cartão virtual.');
      }
      dismissedIdsRef.current.add(reqId);
      setActiveRequest(null);
      await refreshProfile();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('kesh:card-approval-updated'));
      }
    } finally {
      decidingRef.current = false;
    }
  };

  if (!activeRequest) return null;

  return (
    <PinConfirmModal
      isOpen={Boolean(activeRequest)}
      title="Confirmar Pagamento"
      recipient={activeRequest.merchant_name}
      amountCents={activeRequest.amount_cents}
      purpose={activeRequest.purpose || 'Pagamento com Cartão Virtual Kesh'}
      pinType="CARD"
      token={token}
      onConfirmed={(pin) => handleDecide('APPROVED', pin)}
      onDecline={() => handleDecide('DECLINED')}
      declineLabel="Recusar"
      onClose={() => {
        dismissedIdsRef.current.add(activeRequest.id);
        setActiveRequest(null);
      }}
    />
  );
};
