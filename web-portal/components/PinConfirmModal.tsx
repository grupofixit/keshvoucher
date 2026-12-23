// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL, formatMT } from '../lib/api';
import {
  ShieldCheck,
  X,
  Delete,
  Lock,
  AlertCircle,
  Loader2,
  User,
  CalendarClock,
  FileText,
  Banknote,
} from 'lucide-react';

export interface PinConfirmModalProps {
  isOpen: boolean;
  title: string;
  recipient: string;
  amountCents: number;
  purpose: string;
  pinType: 'TX' | 'SEND' | 'CARD';
  token: string | null;
  onConfirmed: (pin: string) => void | Promise<void>;
  onClose: () => void;
}

const PIN_TYPE_LABELS: Record<'TX' | 'SEND' | 'CARD', string> = {
  TX: 'PIN Geral de Transação',
  SEND: 'PIN de Envios',
  CARD: 'PIN de Cartão Virtual',
};

export const PinConfirmModal: React.FC<PinConfirmModalProps> = ({
  isOpen,
  title,
  recipient,
  amountCents,
  purpose,
  pinType,
  token,
  onConfirmed,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timestamp, setTimestamp] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setVerifying(false);
      setTimestamp(
        new Date().toLocaleString('pt-MZ', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }
  }, [isOpen]);

  const verifyAndConfirm = useCallback(
    async (pinValue: string) => {
      if (pinValue.length !== 4 || verifying) return;
      setVerifying(true);
      setError(null);
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/security/tx-pin/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            pin_type: pinType,
            pin: pinValue,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.valid !== true) {
          throw new Error(data.error || 'PIN incorreto. Tente novamente.');
        }
        await onConfirmed(pinValue);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Falha ao validar PIN.');
        setPin('');
      } finally {
        setVerifying(false);
      }
    },
    [pinType, token, onConfirmed, verifying]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (verifying) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        return next;
      });
    },
    [verifying]
  );

  const removeDigit = useCallback(() => {
    if (verifying) return;
    setError(null);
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
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-confirm-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden max-h-[95vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Header */}
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-5 sm:px-6 pt-5 pb-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 pr-10">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300 block">
                Confirmação Segura • KeshVoucher
              </span>
              <h2
                id="pin-confirm-modal-title"
                className="text-base sm:text-lg font-black tracking-tight leading-snug"
              >
                {title}
              </h2>
            </div>
          </div>
        </div>

        {/* Transaction Summary Card (PayPal/Capitec Style) */}
        <div className="px-5 sm:px-6 pt-4 pb-2 space-y-4">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" /> Para quem
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-slate-900 text-right truncate max-w-[60%]">
                {recipient}
              </span>
            </div>

            <div className="h-px bg-slate-200/70" />

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-emerald-600" /> Valor
              </span>
              <span className="text-lg sm:text-xl font-black text-emerald-700 tabular-nums">
                {formatMT(amountCents)} <span className="text-xs font-extrabold">MT</span>
              </span>
            </div>

            <div className="h-px bg-slate-200/70" />

            <div className="flex items-start justify-between gap-3">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5 shrink-0">
                <FileText className="w-3.5 h-3.5 text-slate-400" /> Finalidade
              </span>
              <span className="text-xs font-semibold text-slate-700 text-right leading-snug">
                {purpose}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-slate-400" /> Data/Hora
              </span>
              <span className="text-[11px] font-mono font-bold text-slate-600 tabular-nums">
                {timestamp}
              </span>
            </div>
          </div>

          {/* PIN Dots Display */}
          <div className="text-center space-y-2.5">
            <p className="text-xs font-bold text-slate-600 flex items-center justify-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              Introduza o seu <span className="text-slate-900">{PIN_TYPE_LABELS[pinType]}</span> (4 dígitos)
            </p>

            <div className="flex items-center justify-center gap-3.5 py-1">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 flex items-center justify-center transition-all duration-150 ${
                      filled
                        ? 'border-emerald-600 bg-emerald-50 shadow-sm scale-105'
                        : error
                        ? 'border-rose-300 bg-rose-50/60'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                        filled ? 'bg-slate-950 scale-100' : 'bg-slate-200 scale-75'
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

          {/* Numeric Keypad (Touch & Desktop Friendly) */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {keypadDigits.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                disabled={verifying}
                className="h-12 sm:h-13 rounded-2xl bg-slate-100 hover:bg-slate-200/80 active:scale-95 text-slate-900 font-black text-lg transition disabled:opacity-50"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
              }}
              disabled={verifying}
              className="h-12 sm:h-13 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-500 font-bold text-xs uppercase tracking-wider transition disabled:opacity-50"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              disabled={verifying}
              className="h-12 sm:h-13 rounded-2xl bg-slate-100 hover:bg-slate-200/80 active:scale-95 text-slate-900 font-black text-lg transition disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              onClick={removeDigit}
              disabled={verifying}
              className="h-12 sm:h-13 rounded-2xl bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center transition disabled:opacity-50"
              aria-label="Apagar dígito"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-2 pb-4">
            <button
              type="button"
              onClick={onClose}
              disabled={verifying}
              className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void verifyAndConfirm(pin)}
              disabled={pin.length !== 4 || verifying}
              className="flex-[1.6] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 disabled:text-slate-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition"
            >
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> A validar PIN...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" /> Confirmar & Aprovar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
