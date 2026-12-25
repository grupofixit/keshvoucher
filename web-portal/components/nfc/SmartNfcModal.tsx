// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Wifi,
  X,
  QrCode,
  CheckCircle2,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { formatMT, generateIdempotencyKey } from '../../lib/api';
import { apiFetch } from '../../lib/http';
import { PinConfirmModal } from '../PinConfirmModal';
import { KeshQRCode } from '../qr/KeshQRCode';
import { KeshQRScannerModal, ParsedKeshQrIntent } from '../qr/KeshQRScannerModal';
import {
  useSmartNfcSession,
  SmartNfcOpenOptions,
  SmartNfcSessionData,
} from './useSmartNfcSession';
import { triggerImmediateNfcChargePopup } from '../GlobalNfcChargeModal';

function parseMTToCents(str: string): number {
  const clean = (str || '').replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return 0;
  const [w, f = ''] = clean.split('.');
  return parseInt(w, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
}

/**
 * Renderiza os 4 dígitos do Código Tap com visual premium de terminal Contactless / Apple Pay.
 */
const TapCodeDigitsCard: React.FC<{
  code: string;
  label: string;
  helper: string;
  qrUrl?: string;
}> = ({ code, label, helper, qrUrl }) => {
  const digits = code.trim().split('');
  return (
    <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950/60 to-slate-950 border border-emerald-500/30 p-4 sm:p-5 shadow-inner space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Ativo 1:1
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="w-full sm:flex-1 space-y-2.5 text-center sm:text-left">
          {/* 4 Individual Hardware Keycaps */}
          <div className="flex items-center justify-center sm:justify-start gap-2">
            {digits.map((d, idx) => (
              <span
                key={idx}
                className="w-12 h-14 sm:w-13 sm:h-15 rounded-2xl bg-slate-900/95 border border-amber-400/35 shadow-lg shadow-black/40 flex items-center justify-center font-mono text-2xl sm:text-3xl font-black text-amber-300 tabular-nums"
              >
                {d}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">{helper}</p>
        </div>

        {qrUrl && (
          <div className="shrink-0 p-1.5 rounded-2xl bg-white shadow-md">
            <KeshQRCode value={qrUrl} sizePx={104} className="!p-1.5 !rounded-xl !shadow-none !border-0" />
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Interface Única Partilhada Smart NFC (1:1 Anti-Colisão • C2C, C2B, B2C, B2B).
 * - Descarta instantaneamente qualquer sessão ao fechar o modal, pressionar Escape ou trocar de aba.
 * - Evita colisões em mercados densos através de Código Tap 4D efémero + QR Tap + Web NFC NDEF.
 */
export const SmartNfcModal: React.FC = () => {
  const { token, balanceCents, refreshProfile } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<'tap' | 'charge' | 'receive'>('tap');

  // Modo 1: Aproximar / Tap
  const [counterCodeInput, setCounterCodeInput] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [matchedOpenReceiver, setMatchedOpenReceiver] = useState<SmartNfcSessionData | null>(null);
  const [freePayAmountMT, setFreePayAmountMT] = useState('');
  const [freePayPurpose, setFreePayPurpose] = useState('Pagamento por aproximação Kesh');
  const [pendingFreePayPin, setPendingFreePayPin] = useState(false);
  const [freePayReceipt, setFreePayReceipt] = useState<{
    recipient: string;
    amountCents: number;
    fingerprint: string;
  } | null>(null);

  // Modo 2: Cobrar (C2C, Agente, Loja)
  const [chargeAmountMT, setChargeAmountMT] = useState('');
  const [chargePurpose, setChargePurpose] = useState('');
  const [targetCustomerCode, setTargetCustomerCode] = useState('');

  // Modo 3: Receber Livre
  const [receiveExpectedMT, setReceiveExpectedMT] = useState('');
  const [receiveNote, setReceiveNote] = useState('');

  // Leitor QR auxiliar dentro do Smart NFC
  const [qrScanTarget, setQrScanTarget] = useState<'claim' | 'customer' | null>(null);
  const [webNfcAvailable, setWebNfcAvailable] = useState(false);

  const {
    session,
    loading,
    error,
    setError,
    startTapReady,
    startCharge,
    startReceiveOpen,
    stopSession,
  } = useSmartNfcSession(() => {
    void refreshProfile();
  });

  const handleClose = useCallback(() => {
    stopSession();
    setIsOpen(false);
    setCounterCodeInput('');
    setMatchedOpenReceiver(null);
    setFreePayAmountMT('');
    setFreePayReceipt(null);
    setPendingFreePayPin(false);
    setQrScanTarget(null);
  }, [stopSession]);

  // Escuta abertura global de qualquer ponto da app (Home, Enviar, Cabeçalho, Barra Lateral, Cartão Virtual)
  useEffect(() => {
    setWebNfcAvailable(typeof window !== 'undefined' && 'NDEFReader' in window);

    const onOpen = (e: Event) => {
      const opts = ((e as CustomEvent<SmartNfcOpenOptions>).detail || {}) as SmartNfcOpenOptions;
      const nextTab = opts.tab || 'tap';
      setTab(nextTab);
      if (opts.prefillAmountMT) setChargeAmountMT(opts.prefillAmountMT);
      if (opts.prefillPurpose) setChargePurpose(opts.prefillPurpose);
      setMatchedOpenReceiver(null);
      setFreePayReceipt(null);
      setCounterCodeInput(opts.prefillTapCode || '');
      setTargetCustomerCode('');
      setIsOpen(true);
      if (opts.prefillTapCode) {
        const codeToClaim = opts.prefillTapCode;
        setTimeout(() => {
          void handleClaimCode(codeToClaim);
        }, 80);
      }
    };

    const onPaymentDone = () => {
      // Quando o utilizador aceita uma cobrança no GlobalNfcChargeModal, fecha o modo espera
      stopSession();
      setIsOpen(false);
    };

    window.addEventListener('kesh:open-smart-nfc', onOpen);
    window.addEventListener('kesh:nfc-payment-completed', onPaymentDone);
    return () => {
      window.removeEventListener('kesh:open-smart-nfc', onOpen);
      window.removeEventListener('kesh:nfc-payment-completed', onPaymentDone);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopSession]);

  // Fechar com Escape descartando a sessão instantaneamente
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, handleClose]);

  // No modo "tap" (Aproximar / Tap), liga automaticamente o Tap 1:1 do cliente
  useEffect(() => {
    if (!isOpen || !token) return;
    if (tab === 'tap') {
      void startTapReady(false);
    } else {
      stopSession();
    }
  }, [isOpen, tab, token, startTapReady, stopSession]);

  // Leitura Web NFC física em Android Chrome (NDEFReader) quando disponível
  useEffect(() => {
    if (!isOpen || !webNfcAvailable) return;
    let abortCtrl: AbortController | null = null;
    try {
      const NDEF = (window as unknown as { NDEFReader: any }).NDEFReader;
      const reader = new NDEF();
      abortCtrl = new AbortController();
      reader
        .scan({ signal: abortCtrl.signal })
        .then(() => {
          reader.onreading = (event: any) => {
            const decoder = new TextDecoder();
            for (const record of event.message?.records || []) {
              const text = decoder.decode(record.data);
              if (text) {
                if (tab === 'charge') {
                  setTargetCustomerCode(text.replace(/^kesh:\/\/tap\//i, '').trim());
                } else {
                  void handleClaimCode(text);
                }
                break;
              }
            }
          };
        })
        .catch(() => {});
    } catch {
      // Web NFC indisponível ou sem permissão
    }
    return () => {
      abortCtrl?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tab, webNfcAvailable]);

  const handleClaimCode = async (rawCode?: string) => {
    const code = (rawCode ?? counterCodeInput).trim();
    if (!code) {
      setError('Digite os 4 dígitos do código Tap ou leia o QR.');
      return;
    }
    setClaiming(true);
    setError(null);
    const res = await apiFetch<SmartNfcSessionData>('/api/v1/proximity/claim', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    setClaiming(false);
    if (!res.ok || !res.data) {
      setError(res.error || 'Código Tap não encontrado ou expirado.');
      return;
    }

    if (res.data.mode === 'CHARGE') {
      // Emparelhado 1:1 -> abre imediatamente o popup de confirmação por PIN!
      triggerImmediateNfcChargePopup({
        id: res.data.id,
        session_code: res.data.session_code,
        tap_code: res.data.tap_code,
        display_name: res.data.display_name,
        operator_name: res.data.operator_name,
        amount_cents: res.data.amount_cents,
        purpose: res.data.purpose,
        expires_at: res.data.expires_at,
      });
      return;
    }

    // Sessão RECEIVE / CARD_TAP (valor livre definido pelo pagador)
    setMatchedOpenReceiver(res.data);
    if (res.data.amount_cents > 0) {
      setFreePayAmountMT(String(res.data.amount_cents / 100));
    }
    if (res.data.purpose) {
      setFreePayPurpose(res.data.purpose);
    }
  };

  const handleExecuteFreePay = async (pin: string) => {
    if (!matchedOpenReceiver) return;
    const cents = parseMTToCents(freePayAmountMT);
    const res = await apiFetch<any>('/api/v1/proximity/send', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey('pxsnd'),
      body: JSON.stringify({
        receiver_session_id: matchedOpenReceiver.id,
        amount_cents: cents,
        purpose: freePayPurpose.trim() || 'Pagamento por aproximação Kesh',
        pin,
      }),
    });
    if (!res.ok) {
      throw new Error(res.error || 'Não foi possível concluir o envio por aproximação.');
    }
    setPendingFreePayPin(false);
    setFreePayReceipt({
      recipient: matchedOpenReceiver.display_name,
      amountCents: res.data?.amount_cents ?? cents,
      fingerprint: res.data?.fingerprint || '',
    });
    setMatchedOpenReceiver(null);
    await refreshProfile();
  };

  const handleStartChargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseMTToCents(chargeAmountMT);
    if (cents <= 0) {
      setError('Informe um valor a cobrar superior a 0 MT.');
      return;
    }
    await startCharge(
      cents,
      chargePurpose.trim() || 'Cobrança por aproximação Kesh',
      targetCustomerCode
    );
  };

  const handleStartReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = receiveExpectedMT.trim() ? parseMTToCents(receiveExpectedMT) : 0;
    await startReceiveOpen(cents, receiveNote.trim() || 'Recebimento por aproximação Kesh');
  };

  const handleQrDetected = (intent: ParsedKeshQrIntent) => {
    const modeTarget = qrScanTarget;
    setQrScanTarget(null);
    const extracted =
      intent.kind === 'NFC_TAP'
        ? intent.tapCode
        : intent.kind === 'PAY_RECIPIENT'
        ? intent.code
        : intent.raw;
    if (modeTarget === 'customer') {
      setTargetCustomerCode(extracted);
    } else {
      setCounterCodeInput(extracted);
      void handleClaimCode(extracted);
    }
  };

  if (!isOpen) return null;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://kesh.grupofixit.co.mz';
  const tapQrUrl = session?.ephemeral_token
    ? `${origin}/?tap=${encodeURIComponent(session.ephemeral_token)}`
    : session?.tap_code
    ? `${origin}/?tap=${encodeURIComponent(session.tap_code)}`
    : '';

  return (
    <>
      <div
        className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label="Smart NFC KeshVoucher"
        onClick={handleClose}
      >
        <div
          className="w-full sm:max-w-lg bg-slate-900 text-white rounded-t-3xl sm:rounded-3xl border border-emerald-500/30 shadow-2xl overflow-hidden max-h-[94vh] overflow-y-auto safe-bottom animate-slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile grab handle */}
          <div className="sm:hidden pt-2.5 flex justify-center">
            <span className="w-10 h-1 rounded-full bg-white/20" />
          </div>

          {/* Header */}
          <div className="px-5 pt-4 pb-3.5 flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                <Wifi className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-black tracking-tight truncate">
                  Smart NFC • Tap 1:1
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  Emparelhamento exclusivo sem colisões • Encerra ao fechar
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition shrink-0"
              aria-label="Fechar Smart NFC"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Clean Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-2 bg-slate-950/70 border-b border-white/5 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setTab('tap')}
              className={`min-h-[42px] px-2 py-2 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'tap'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Aproximar / Tap</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('charge')}
              className={`min-h-[42px] px-2 py-2 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'charge'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Cobrar</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('receive')}
              className={`min-h-[42px] px-2 py-2 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'receive'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Receber</span>
            </button>
          </div>

          <div className="p-5 space-y-4">
            {error && (
              <div className="flex items-start justify-between gap-2 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {error.toLowerCase().includes('desativado') && (
                  <button
                    type="button"
                    onClick={() => void startTapReady(true)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-[11px] shrink-0"
                  >
                    Ativar NFC
                  </button>
                )}
              </div>
            )}

            {/* ==================== ABA 1: APROXIMAR / TAP ==================== */}
            {tab === 'tap' && (
              <div className="space-y-4">
                {freePayReceipt ? (
                  <div className="p-5 rounded-3xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
                    <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                    <h3 className="text-lg font-black text-emerald-300">Pagamento Concluído!</h3>
                    <p className="text-3xl font-black tabular-nums">
                      {formatMT(freePayReceipt.amountCents)}{' '}
                      <span className="text-sm text-emerald-300">MT</span>
                    </p>
                    <p className="text-xs text-slate-300">
                      Destinatário: <strong>{freePayReceipt.recipient}</strong>
                    </p>
                    {freePayReceipt.fingerprint && (
                      <p className="font-mono text-[10px] bg-black/40 text-emerald-200 px-2.5 py-1.5 rounded-xl break-all">
                        Comprovativo: {freePayReceipt.fingerprint}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full min-h-[46px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                    >
                      Concluir
                    </button>
                  </div>
                ) : matchedOpenReceiver ? (
                  <div className="p-4 rounded-3xl bg-white/5 border border-emerald-400/30 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold text-emerald-300 block">
                          Ligação 1:1 estabelecida com
                        </span>
                        <p className="text-base font-black text-white truncate">
                          {matchedOpenReceiver.display_name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMatchedOpenReceiver(null)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-300 hover:text-white shrink-0"
                      >
                        Alterar
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Valor a Pagar (MT)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={freePayAmountMT}
                          onChange={(e) => setFreePayAmountMT(e.target.value)}
                          placeholder="Ex: 150"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-base font-black tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Motivo
                        </label>
                        <input
                          type="text"
                          value={freePayPurpose}
                          onChange={(e) => setFreePayPurpose(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const c = parseMTToCents(freePayAmountMT);
                        if (c <= 0) {
                          setError('Indique um valor superior a 0 MT.');
                          return;
                        }
                        if (c > balanceCents) {
                          setError('Saldo insuficiente na carteira.');
                          return;
                        }
                        setError(null);
                        setPendingFreePayPin(true);
                      }}
                      className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black transition"
                    >
                      Confirmar com PIN
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Passo 1: Meu Código Tap 4D ao vivo */}
                    {loading ? (
                      <div className="rounded-3xl bg-slate-950/80 border border-emerald-500/25 p-6 text-center space-y-2">
                        <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin mx-auto" />
                        <p className="text-xs font-semibold text-slate-300">
                          A preparar o seu código de aproximação...
                        </p>
                      </div>
                    ) : session?.tap_code ? (
                      <TapCodeDigitsCard
                        code={session.tap_code}
                        label="1. O Meu Código Tap (1-para-1)"
                        helper="Mostre estes 4 dígitos ou o QR ao caixa/amigo para receber o pedido de pagamento no seu ecrã."
                        qrUrl={tapQrUrl}
                      />
                    ) : (
                      <div className="rounded-3xl bg-slate-950/80 border border-emerald-500/25 p-5 text-center space-y-3">
                        <p className="text-xs text-slate-300">
                          Gere um código descartável de 4 dígitos para receber um pedido de pagamento.
                        </p>
                        <button
                          type="button"
                          onClick={() => void startTapReady(true)}
                          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                        >
                          Gerar Código Tap
                        </button>
                      </div>
                    )}

                    {/* Passo 2: Digitar ou ler o Código 4D da cobrança */}
                    <div className="rounded-3xl bg-white/5 border border-white/10 p-4 space-y-3">
                      <label className="block text-xs font-extrabold text-slate-200">
                        2. Ou digite o Código de 4 dígitos exibido no terminal / amigo
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={32}
                          value={counterCodeInput}
                          onChange={(e) => setCounterCodeInput(e.target.value)}
                          placeholder="Ex: 4829"
                          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-slate-950 border border-white/15 font-mono text-lg font-black tracking-[0.22em] text-center text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="grid grid-cols-2 sm:flex gap-2">
                          <button
                            type="button"
                            disabled={claiming || !counterCodeInput.trim()}
                            onClick={() => void handleClaimCode()}
                            className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition disabled:opacity-50"
                          >
                            {claiming ? 'A ligar...' : 'Pagar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrScanTarget('claim')}
                            className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                            title="Ler QR da cobrança"
                          >
                            <QrCode className="w-4 h-4 shrink-0" />
                            <span>Ler QR</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ==================== ABA 2: COBRAR (C2C, AGENTE, LOJA) ==================== */}
            {tab === 'charge' && (
              <div className="space-y-4">
                {session && session.mode === 'CHARGE' ? (
                  session.status === 'COMPLETED' ? (
                    <div className="p-5 rounded-3xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
                      <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                      <h3 className="text-xl font-black text-emerald-300">Pagamento Recebido!</h3>
                      <p className="text-3xl font-black tabular-nums">
                        +{formatMT(session.received_amount_cents || session.amount_cents)}{' '}
                        <span className="text-base text-emerald-300">MT</span>
                      </p>
                      {session.sender_name && (
                        <p className="text-sm text-emerald-100">
                          Pago por: <strong>{session.sender_name}</strong>
                        </p>
                      )}
                      {session.fingerprint && (
                        <p className="font-mono text-[10px] bg-black/40 text-emerald-200 px-2.5 py-1.5 rounded-xl break-all">
                          Comprovativo: {session.fingerprint}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          stopSession();
                          setChargeAmountMT('');
                          setTargetCustomerCode('');
                        }}
                        className="w-full min-h-[46px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                      >
                        Nova Cobrança
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="text-center space-y-2 py-1">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-black uppercase">
                          <Wifi className="w-3.5 h-3.5 animate-pulse" />
                          {session.status === 'PAIRED'
                            ? 'Enviado ao cliente • A aguardar PIN'
                            : 'A aguardar pagamento'}
                        </span>
                        <p className="text-4xl font-black tabular-nums">
                          {formatMT(session.amount_cents)}{' '}
                          <span className="text-lg text-emerald-400">MT</span>
                        </p>
                      </div>

                      {session.tap_code && (
                        <TapCodeDigitsCard
                          code={session.tap_code}
                          label="Código Tap da Cobrança"
                          helper="Peça ao cliente para digitar estes 4 dígitos em Aproximar / Tap ou ler o QR ao lado."
                          qrUrl={tapQrUrl}
                        />
                      )}

                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full min-h-[46px] py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black transition"
                      >
                        Cancelar Cobrança
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleStartChargeSubmit} className="space-y-3.5">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Cobre um valor exato a qualquer cliente ou amigo. Quem paga revê os dados e autoriza com o seu PIN.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Valor a Cobrar (MT)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={chargeAmountMT}
                          onChange={(e) => setChargeAmountMT(e.target.value)}
                          placeholder="Ex: 250"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-base font-black tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Descrição / Produto
                        </label>
                        <input
                          type="text"
                          value={chargePurpose}
                          onChange={(e) => setChargePurpose(e.target.value)}
                          placeholder="Ex: Compra na loja"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Código Tap 4 dígitos do Cliente (opcional — envia direto ao ecrã dele)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={targetCustomerCode}
                          onChange={(e) => setTargetCustomerCode(e.target.value)}
                          placeholder="Ex: 7314 (ou deixe em branco)"
                          className="flex-1 min-w-0 min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 font-mono text-sm font-bold text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setQrScanTarget('customer')}
                          className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-300 text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition"
                          title="Ler QR Tap do cliente"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>QR</span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || parseMTToCents(chargeAmountMT) <= 0}
                      className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black shadow-lg transition disabled:opacity-50"
                    >
                      {loading
                        ? 'A iniciar...'
                        : targetCustomerCode.trim()
                        ? 'Enviar Cobrança Direta ao Cliente'
                        : 'Gerar Cobrança por Aproximação'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* ==================== ABA 3: RECEBER VALOR ABERTO ==================== */}
            {tab === 'receive' && (
              <div className="space-y-4">
                {session && session.mode === 'RECEIVE' ? (
                  session.status === 'COMPLETED' ? (
                    <div className="p-5 rounded-3xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
                      <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                      <h3 className="text-xl font-black text-emerald-300">Valor Recebido!</h3>
                      <p className="text-3xl font-black tabular-nums">
                        +{formatMT(session.received_amount_cents || session.amount_cents)}{' '}
                        <span className="text-base text-emerald-300">MT</span>
                      </p>
                      {session.sender_name && (
                        <p className="text-sm text-emerald-100">
                          Enviado por: <strong>{session.sender_name}</strong>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full min-h-[46px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                      >
                        Concluir
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {session.tap_code && (
                        <TapCodeDigitsCard
                          code={session.tap_code}
                          label="Código Tap para Receber"
                          helper="Quem vai enviar digita estes 4 dígitos na aba Aproximar / Tap ou lê o QR ao lado."
                          qrUrl={tapQrUrl}
                        />
                      )}
                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full min-h-[46px] py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black transition"
                      >
                        Encerrar Receção
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleStartReceiveSubmit} className="space-y-3.5">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Gera um código temporário de 4 dígitos para receber um pagamento presencial (descartado assim que fechar esta janela).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Valor sugerido (MT, opcional)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={receiveExpectedMT}
                          onChange={(e) => setReceiveExpectedMT(e.target.value)}
                          placeholder="Livre"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-sm font-bold text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Nota (opcional)
                        </label>
                        <input
                          type="text"
                          value={receiveNote}
                          onChange={(e) => setReceiveNote(e.target.value)}
                          placeholder="Ex: Transporte / Divisão"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black shadow-lg transition disabled:opacity-50"
                    >
                      {loading ? 'A ativar...' : 'Gerar Código para Receber'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <KeshQRScannerModal
        isOpen={qrScanTarget !== null}
        onClose={() => setQrScanTarget(null)}
        onDetected={handleQrDetected}
      />

      {pendingFreePayPin && matchedOpenReceiver && (
        <PinConfirmModal
          isOpen
          title="Confirmar Envio por Aproximação"
          recipient={matchedOpenReceiver.display_name}
          amountCents={parseMTToCents(freePayAmountMT)}
          purpose={freePayPurpose || 'Pagamento por aproximação Kesh'}
          pinType="SEND"
          token={token}
          onConfirmed={handleExecuteFreePay}
          onClose={() => setPendingFreePayPin(false)}
        />
      )}
    </>
  );
};
