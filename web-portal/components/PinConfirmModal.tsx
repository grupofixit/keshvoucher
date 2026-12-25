// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { formatMT } from '../lib/api';
import { apiFetch } from '../lib/http';
import {
  ShieldCheck,
  X,
  Delete,
  Lock,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export interface PinConfirmModalProps {
  isOpen: boolean;
  title: string;
  recipient: string;
  /** Nome do agente/operador (mostrado apenas se diferente do destinatário). */
  operatorName?: string;
  amountCents: number;
  purpose: string;
  pinType: 'TX' | 'SEND' | 'CARD';
  token: string | null;
  onConfirmed: (pin: string) => void | Promise<void>;
  onDecline?: () => void | Promise<void>;
  declineLabel?: string;
  onClose: () => void;
}

const PIN_TYPE_LABELS: Record<'TX' | 'SEND' | 'CARD', string> = {
  TX: 'PIN de Segurança (4 dígitos)',
  SEND: 'PIN de Envio (4 dígitos)',
  CARD: 'PIN do Cartão Virtual (4 dígitos)',
};

export const PinConfirmModal: React.FC<PinConfirmModalProps> = ({
  isOpen,
  title,
  recipient,
  operatorName,
  amountCents,
  purpose,
  pinType,
  token,
  onConfirmed,
  onDecline,
  declineLabel = 'Recusar',
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoSubmittedPinRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setVerifying(false);
      autoSubmittedPinRef.current = null;
    }
  }, [isOpen]);

  const verifyAndConfirm = useCallback(
    async (pinValue: string) => {
      if (pinValue.length !== 4 || verifying) return;
      setVerifying(true);
      setError(null);
      try {
        const res = await apiFetch<{ valid?: boolean; error?: string }>(
          '/api/v1/security/tx-pin/verify',
          {
            method: 'POST',
            token,
            body: JSON.stringify({
              pin_type: pinType,
              pin: pinValue,
            }),
          }
        );

        if (!res.ok || res.data?.valid !== true) {
          throw new Error(res.error || res.data?.error || 'PIN incorreto. Tente novamente.');
        }
        await onConfirmed(pinValue);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Falha ao validar o PIN.');
        setPin('');
        autoSubmittedPinRef.current = null;
      } finally {
        setVerifying(false);
      }
    },
    [pinType, token, onConfirmed, verifying]
  );

  // Auto-submit cleanly once 4 digits are entered
  useEffect(() => {
    if (!isOpen || pin.length !== 4 || verifying) return;
    if (autoSubmittedPinRef.current === pin) return;
    autoSubmittedPinRef.current = pin;
    const t = window.setTimeout(() => {
      void verifyAndConfirm(pin);
    }, 110);
    return () => window.clearTimeout(t);
  }, [isOpen, pin, verifying, verifyAndConfirm]);

  const appendDigit = useCallback(
    (digit: string) => {
      if (verifying) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        return prev + digit;
      });
    },
    [verifying]
  );

  const removeDigit = useCallback(() => {
    if (verifying) return;
    setError(null);
    autoSubmittedPinRef.current = null;
    setPin((prev) => prev.slice(0, -1));
  }, [verifying]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Backspace') {
        removeDigit();
      } else if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === 'Enter' && pin.length === 4) {
        void verifyAndConfirm(pin);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, removeDigit, appendDigit, pin, verifyAndConfirm]);

  if (!isOpen) return null;

  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="fixed inset-0 z-[145] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-confirm-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden max-h-[94vh] overflow-y-auto safe-bottom animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Clean Header */}
        <div className="px-5 pt-3.5 sm:pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h2
              id="pin-confirm-modal-title"
              className="text-sm sm:text-base font-extrabold text-slate-900 truncate"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Summary */}
        <div className="px-5 pt-3.5 pb-2 space-y-3.5">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Destinatário</span>
              <span className="text-xs sm:text-sm font-extrabold text-slate-900 text-right truncate max-w-[70%]">
                {recipient}
              </span>
            </div>

            {operatorName &&
              operatorName.trim() !== '' &&
              operatorName.trim() !== recipient.trim() && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">Atendido por</span>
                  <span className="text-xs font-bold text-slate-700 text-right truncate max-w-[70%]">
                    {operatorName}
                  </span>
                </div>
              )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Montante</span>
              <span className="text-lg font-black text-emerald-700 tabular-nums">
                {formatMT(amountCents)} <span className="text-xs font-bold">MT</span>
              </span>
            </div>

            {purpose && (
              <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-slate-200/60">
                <span className="text-[11px] font-semibold text-slate-400 shrink-0">Motivo</span>
                <span className="text-[11px] font-medium text-slate-600 text-right leading-snug">
                  {purpose}
                </span>
              </div>
            )}
          </div>

          {/* Crisp 4-Dot PIN Circles */}
          <div className="text-center space-y-2">
            <p className="text-xs font-semibold text-slate-600 flex items-center justify-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>{PIN_TYPE_LABELS[pinType]}</span>
            </p>

            <div className="flex items-center justify-center gap-3.5 py-1.5">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border-2 flex items-center justify-center transition-all duration-150 ${
                      filled
                        ? 'border-emerald-600 bg-emerald-50 shadow-sm scale-105'
                        : error
                        ? 'border-rose-300 bg-rose-50/60'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                        filled ? 'bg-emerald-700 scale-100' : 'bg-slate-300 scale-75'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {error && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Comfortable Touch Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            {keypadDigits.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                disabled={verifying}
                className="min-h-[48px] h-12 rounded-2xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-900 active:scale-95 text-slate-900 font-black text-lg tabular-nums transition disabled:opacity-50"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
                autoSubmittedPinRef.current = null;
              }}
              disabled={verifying}
              className="min-h-[48px] h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-500 font-bold text-xs uppercase tracking-wider transition disabled:opacity-50"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              disabled={verifying}
              className="min-h-[48px] h-12 rounded-2xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-900 active:scale-95 text-slate-900 font-black text-lg tabular-nums transition disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              onClick={removeDigit}
              disabled={verifying}
              className="min-h-[48px] h-12 rounded-2xl bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center transition disabled:opacity-50"
              aria-label="Apagar dígito"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-1.5 pb-4">
            {onDecline ? (
              <button
                type="button"
                onClick={() => void onDecline()}
                disabled={verifying}
                className="flex-1 min-h-[46px] py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm transition disabled:opacity-50"
              >
                {declineLabel}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={verifying}
                className="flex-1 min-h-[46px] py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition disabled:opacity-50"
              >
                Cancelar
              </button>
            )}
            <button
              type="button"
              onClick={() => void verifyAndConfirm(pin)}
              disabled={pin.length !== 4 || verifying}
              className={`flex-[1.6] min-h-[46px] py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
                pin.length === 4
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 ring-2 ring-emerald-400/40'
                  : 'bg-slate-200 text-slate-400'
              }`}
            >
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> A validar...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" /> Confirmar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
