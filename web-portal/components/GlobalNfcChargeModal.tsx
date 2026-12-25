// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { formatMT, generateIdempotencyKey } from '../lib/api';
import { apiFetch } from '../lib/http';
import { PinConfirmModal } from './PinConfirmModal';
import { notifyNewCardApprovalAlert } from './GlobalCardApprovalModal';

export interface PendingNfcCharge {
  id: string;
  session_code: string;
  tap_code?: string;
  display_name: string;
  operator_name?: string;
  amount_cents: number;
  purpose: string;
  expires_at: string;
}

interface PaidReceipt {
  merchant: string;
  amountCents: number;
  fingerprint: string;
}

export function triggerImmediateNfcChargePopup(charge: PendingNfcCharge): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('kesh:nfc-charge-claimed', { detail: charge }));
}

/**
 * Popup global 1-para-1 de cobrança por aproximação (C2C, B2C, C2B, B2B).
 * Recebe APENAS cobranças emparelhadas especificamente com a carteira deste utilizador
 * (via Código Tap 4D do Cartão Virtual / Smart NFC ou leitura Web NFC / QR Tap),
 * eliminando qualquer risco de pagar a loja errada num mercado com dezenas de agentes e clientes.
 */
export const GlobalNfcChargeModal: React.FC = () => {
  const { token, refreshProfile } = useAuth();
  const [activeCharge, setActiveCharge] = useState<PendingNfcCharge | null>(null);
  const [receipt, setReceipt] = useState<PaidReceipt | null>(null);
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const lastAlertedIdRef = useRef<string | null>(null);
  const activeTapSessionRef = useRef<string | null>(null);

  const pollCharges = useCallback(async () => {
    if (!token || busyRef.current) return;
    const hb = activeTapSessionRef.current;
    const qs = hb ? `?hb_session=${encodeURIComponent(hb)}` : '';
    const res = await apiFetch<PendingNfcCharge[]>(`/api/v1/proximity/charges${qs}`);
    if (!res.ok || !Array.isArray(res.data)) return;

    const list = res.data;
    const next = list.find((c) => !dismissedIdsRef.current.has(c.id)) || null;
    setActiveCharge((prev) => {
      if (prev && list.some((c) => c.id === prev.id)) return prev;
      return next;
    });
  }, [token]);

  useEffect(() => {
    if (!token) {
      setActiveCharge(null);
      return;
    }

    void pollCharges();

    const onTapSession = (e: Event) => {
      const sid = (e as CustomEvent<string | null>).detail || null;
      activeTapSessionRef.current = sid;
      if (sid) void pollCharges();
    };

    const onClaimed = (e: Event) => {
      const claimed = (e as CustomEvent<PendingNfcCharge>).detail;
      if (claimed?.id) {
        dismissedIdsRef.current.delete(claimed.id);
        setActiveCharge(claimed);
      }
    };

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void pollCharges();
      }
    };

    window.addEventListener('kesh:nfc-tap-session', onTapSession);
    window.addEventListener('kesh:nfc-charge-claimed', onClaimed);
    document.addEventListener('visibilitychange', onVisibility);

    const timer = setInterval(() => {
      // Continua a fazer polling rápido quando existe sessão Tap ativa (mesmo em teste multi-janela)
      if (!activeTapSessionRef.current && typeof document !== 'undefined' && document.hidden) {
        return;
      }
      void pollCharges();
    }, 1800);

    return () => {
      window.removeEventListener('kesh:nfc-tap-session', onTapSession);
      window.removeEventListener('kesh:nfc-charge-claimed', onClaimed);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [token, pollCharges]);

  useEffect(() => {
    if (!activeCharge?.id) return;
    if (activeCharge.id !== lastAlertedIdRef.current) {
      lastAlertedIdRef.current = activeCharge.id;
      notifyNewCardApprovalAlert();
    }
  }, [activeCharge?.id]);

  const handleAccept = async (pin: string) => {
    if (!activeCharge || !token) return;
    busyRef.current = true;
    const charge = activeCharge;
    try {
      const res = await apiFetch<any>(
        `/api/v1/proximity/charges/${encodeURIComponent(charge.id)}/accept`,
        {
          method: 'POST',
          idempotencyKey: generateIdempotencyKey('pxchg'),
          body: JSON.stringify({ pin }),
        }
      );
      if (!res.ok) {
        throw new Error(res.error || 'Não foi possível concluir o pagamento por aproximação.');
      }
      dismissedIdsRef.current.add(charge.id);
      setActiveCharge(null);
      setReceipt({
        merchant: charge.display_name,
        amountCents: res.data?.amount_cents ?? charge.amount_cents,
        fingerprint: res.data?.fingerprint || res.data?.tx_fingerprint || '',
      });
      await refreshProfile();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('kesh:nfc-payment-completed'));
      }
    } finally {
      busyRef.current = false;
    }
  };

  const handleReject = async () => {
    if (!activeCharge) return;
    const charge = activeCharge;
    busyRef.current = true;
    try {
      await apiFetch(`/api/v1/proximity/charges/${encodeURIComponent(charge.id)}/reject`, {
        method: 'POST',
      });
    } catch {
      // falha de rede não deve bloquear fecho da recusa
    } finally {
      dismissedIdsRef.current.add(charge.id);
      setActiveCharge(null);
      busyRef.current = false;
    }
  };

  return (
    <>
      {activeCharge && (
        <PinConfirmModal
          isOpen
          title="Pagamento por Aproximação"
          recipient={activeCharge.display_name}
          operatorName={activeCharge.operator_name}
          amountCents={activeCharge.amount_cents}
          purpose={activeCharge.purpose || 'Pagamento por aproximação Kesh'}
          pinType="SEND"
          token={token}
          onConfirmed={handleAccept}
          onDecline={handleReject}
          declineLabel="Rejeitar"
          onClose={() => {
            void handleReject();
          }}
        />
      )}

      {receipt && (
        <div className="fixed inset-0 z-[145] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-xs bg-white rounded-3xl p-6 text-center shadow-2xl space-y-3 animate-kesh-pop">
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="absolute top-3 right-3 p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <h3 className="text-lg font-black text-slate-900">Pagamento concluído</h3>
            <p className="text-3xl font-black text-slate-900 tabular-nums">
              {formatMT(receipt.amountCents)} <span className="text-base text-emerald-600">MT</span>
            </p>
            <p className="text-sm text-slate-600">
              Pago a <strong>{receipt.merchant}</strong>
            </p>
            {receipt.fingerprint && (
              <p className="font-mono text-[10px] bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg break-all">
                {receipt.fingerprint}
              </p>
            )}
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black transition"
            >
              Concluir
            </button>
          </div>
        </div>
      )}
    </>
  );
};
