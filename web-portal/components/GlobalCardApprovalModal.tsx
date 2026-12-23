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

export const GlobalCardApprovalModal: React.FC = () => {
  const { token, refreshProfile } = useAuth();
  const [activeRequest, setActiveRequest] = useState<PendingCardRequest | null>(null);
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const decidingRef = useRef<boolean>(false);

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
    const timer = setInterval(() => {
      void pollPending();
    }, 3000);
    return () => clearInterval(timer);
  }, [token, pollPending]);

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
