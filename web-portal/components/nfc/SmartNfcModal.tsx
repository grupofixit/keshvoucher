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
 * Interface Única Partilhada Smart NFC (1:1 Anti-Colisão • C2C, C2B, B2C, B2B).
 * - Descarta instantaneamente qualquer sessão ao fechar o modal, pressionar Escape ou trocar de aba.
 * - Evita colisões em mercados densos através de Código Tap 4D efémero + QR Tap + Web NFC NDEF.
 */
export const SmartNfcModal: React.FC = () => {
  const { token, balanceCents, refreshProfile } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<'tap' | 'charge' | 'receive'>('tap');

  // Modo 1: Aproximar / Pagar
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

  // Escuta abertura global de qualquer ponto da app (Home, Transferir, POS, Cartão Virtual)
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

  // No modo "tap" (Aproximar / Pagar), liga automaticamente o Tap 1:1 do cliente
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
      throw new Error(res.error || 'Não foi possível concluir o envio NFC.');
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

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kesh.grupofixit.co.mz';
  const tapQrUrl = session?.ephemeral_token
    ? `${origin}/?tap=${encodeURIComponent(session.ephemeral_token)}`
    : session?.tap_code
    ? `${origin}/?tap=${encodeURIComponent(session.tap_code)}`
    : '';

  return (
    <>
      <div
        className="fixed inset-0 z-[125] bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        onClick={handleClose}
      >
        <div
          className="w-full max-w-lg bg-slate-900 text-white rounded-3xl border border-emerald-500/30 shadow-2xl overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 pt-5 pb-3 flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                <Wifi className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-black tracking-tight">Smart NFC • Tap 1:1</h2>
                <p className="text-[11px] text-slate-400">
                  Isolamento anti-colisão • Descartado ao fechar
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition"
              aria-label="Fechar Smart NFC"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Smart Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-2.5 bg-slate-950/60 text-xs font-black">
            <button
              type="button"
              onClick={() => setTab('tap')}
              className={`py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'tap'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Pagar / Tap
            </button>
            <button
              type="button"
              onClick={() => setTab('charge')}
              className={`py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'charge'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Cobrar
            </button>
            <button
              type="button"
              onClick={() => setTab('receive')}
              className={`py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition ${
                tab === 'receive'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Receber
            </button>
          </div>

          <div className="p-5 space-y-4">
            {error && (
              <div className="flex items-start justify-between gap-2 p-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {error.toLowerCase().includes('desativado') && (
                  <button
                    type="button"
                    onClick={() => void startTapReady(true)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-black text-[11px] shrink-0"
                  >
                    Ativar NFC
                  </button>
                )}
              </div>
            )}

            {/* ==================== ABA 1: PAGAR / APROXIMAR ==================== */}
            {tab === 'tap' && (
              <div className="space-y-4">
                {freePayReceipt ? (
                  <div className="p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
                    <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                    <h3 className="text-lg font-black text-emerald-300">Pagamento NFC Enviado!</h3>
                    <p className="text-3xl font-black tabular-nums">
                      {formatMT(freePayReceipt.amountCents)}{' '}
                      <span className="text-sm text-emerald-300">MT</span>
                    </p>
                    <p className="text-xs text-slate-300">
                      Para: <strong>{freePayReceipt.recipient}</strong>
                    </p>
                    {freePayReceipt.fingerprint && (
                      <p className="font-mono text-[10px] bg-black/40 text-emerald-200 px-2.5 py-1 rounded-lg break-all">
                        {freePayReceipt.fingerprint}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                    >
                      Concluir
                    </button>
                  </div>
                ) : matchedOpenReceiver ? (
                  <div className="p-4 rounded-2xl bg-white/5 border border-emerald-400/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-emerald-300">
                          Emparelhado 1:1 com
                        </span>
                        <p className="text-base font-black text-white">
                          {matchedOpenReceiver.display_name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMatchedOpenReceiver(null)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Trocar
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm font-black tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                      className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                    >
                      Confirmar com PIN
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Meu Código Tap 4D ao vivo (para o cobrador enviar cobrança direta 1:1) */}
                    <div className="rounded-2xl bg-slate-950/80 border border-emerald-500/25 p-4 text-center space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-black uppercase">
                        <ShieldCheck className="w-3.5 h-3.5" />O Meu Código Tap (1-para-1)
                      </div>
                      {loading ? (
                        <p className="text-sm text-slate-400 py-3">A gerar código efémero...</p>
                      ) : session?.tap_code ? (
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-1">
                          <div>
                            <p className="font-mono text-4xl font-black tracking-[0.25em] text-emerald-400 tabular-nums">
                              {session.tap_code}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              Mostre estes 4 dígitos ao caixa/amigo para receber o popup de pagamento
                            </p>
                          </div>
                          {tapQrUrl && <KeshQRCode value={tapQrUrl} sizePx={104} />}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void startTapReady(true)}
                          className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black"
                        >
                          Gerar Código Tap
                        </button>
                      )}
                    </div>

                    {/* Ou digitar / ler o Código 4D da cobrança no balcão */}
                    <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
                      <label className="block text-xs font-bold text-slate-200">
                        Ou introduza o Código 4D exibido no terminal/amigo:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={32}
                          value={counterCodeInput}
                          onChange={(e) => setCounterCodeInput(e.target.value)}
                          placeholder="Ex: 4829"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 font-mono text-lg font-black tracking-widest text-center text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          disabled={claiming || !counterCodeInput.trim()}
                          onClick={() => void handleClaimCode()}
                          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition disabled:opacity-50"
                        >
                          {claiming ? '...' : 'Pagar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrScanTarget('claim')}
                          className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-300 text-xs font-bold flex items-center gap-1 transition"
                          title="Ler QR da cobrança"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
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
                    <div className="p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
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
                        <p className="font-mono text-[10px] bg-black/40 text-emerald-200 px-2.5 py-1 rounded-lg break-all">
                          {session.fingerprint}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          stopSession();
                          setChargeAmountMT('');
                          setTargetCustomerCode('');
                        }}
                        className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                      >
                        Nova Cobrança
                      </button>
                    </div>
                  ) : (
                    <div className="text-center space-y-4 py-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black uppercase">
                        <Wifi className="w-3.5 h-3.5 animate-pulse" />
                        {session.status === 'PAIRED'
                          ? 'No ecrã do cliente — A aguardar PIN'
                          : 'A aguardar aproximação / código'}
                      </span>
                      <p className="text-4xl font-black tabular-nums">
                        {formatMT(session.amount_cents)}{' '}
                        <span className="text-lg text-emerald-400">MT</span>
                      </p>

                      {session.tap_code && (
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-4">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              Código Tap da Cobrança
                            </span>
                            <span className="font-mono text-4xl font-black tracking-[0.25em] text-emerald-400 tabular-nums">
                              {session.tap_code}
                            </span>
                            <p className="text-[11px] text-slate-400 mt-1">
                              O pagador digita estes 4 dígitos ou lê o QR ao lado
                            </p>
                          </div>
                          {tapQrUrl && <KeshQRCode value={tapQrUrl} sizePx={124} />}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black transition"
                      >
                        Cancelar Cobrança
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleStartChargeSubmit} className="space-y-3">
                    <p className="text-xs text-slate-300">
                      Cobre qualquer cliente ou amigo (C2C, Loja ou Agente). O pagador confirma com o seu PIN.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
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
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm font-black tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Motivo
                        </label>
                        <input
                          type="text"
                          value={chargePurpose}
                          onChange={(e) => setChargePurpose(e.target.value)}
                          placeholder="Ex: Produto / Conta"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Código Tap 4D do Cartão/Cliente (opcional — envia popup direto 1:1)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={targetCustomerCode}
                          onChange={(e) => setTargetCustomerCode(e.target.value)}
                          placeholder="Ex: 7314 (ou deixe vazio para gerar código)"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 font-mono text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setQrScanTarget('customer')}
                          className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-300 text-xs font-bold flex items-center gap-1 transition"
                          title="Ler QR Tap do cliente"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || parseMTToCents(chargeAmountMT) <= 0}
                      className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-black shadow-lg transition disabled:opacity-50"
                    >
                      {loading
                        ? 'A iniciar...'
                        : targetCustomerCode.trim()
                        ? 'Enviar Cobrança Direta ao Cliente'
                        : 'Iniciar Cobrança por Aproximação'}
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
                    <div className="p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-center space-y-3 animate-kesh-pop">
                      <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                      <h3 className="text-xl font-black text-emerald-300">Valor Recebido!</h3>
                      <p className="text-3xl font-black tabular-nums">
                        +{formatMT(session.received_amount_cents || session.amount_cents)}{' '}
                        <span className="text-base text-emerald-300">MT</span>
                      </p>
                      {session.sender_name && (
                        <p className="text-sm text-emerald-100">
                          De: <strong>{session.sender_name}</strong>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                      >
                        Concluir
                      </button>
                    </div>
                  ) : (
                    <div className="text-center space-y-4 py-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black uppercase">
                        <Wifi className="w-3.5 h-3.5 animate-pulse" /> A aguardar envio 1:1
                      </span>
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-4">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            O Meu Código Tap 4D
                          </span>
                          <span className="font-mono text-4xl font-black tracking-[0.25em] text-emerald-400 tabular-nums">
                            {session.tap_code}
                          </span>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Quem vai enviar digita estes 4 dígitos em Pagar / Tap
                          </p>
                        </div>
                        {tapQrUrl && <KeshQRCode value={tapQrUrl} sizePx={120} />}
                      </div>
                      <button
                        type="button"
                        onClick={stopSession}
                        className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black transition"
                      >
                        Parar e Descartar
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleStartReceiveSubmit} className="space-y-3">
                    <p className="text-xs text-slate-300">
                      Gera um código efémero 1:1 para receber um valor escolhido por quem envia (descartado mal feche esta janela).
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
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
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                          placeholder="Ex: Chapa / Divisão"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-black shadow-lg transition disabled:opacity-50"
                    >
                      {loading ? 'A ativar...' : 'Ativar Receção Agora'}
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
          title="Confirmar Envio NFC"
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
