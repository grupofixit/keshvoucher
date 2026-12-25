// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT, generateIdempotencyKey } from '../lib/api';
import { KeshQRCode } from './qr/KeshQRCode';
import { KeshQRScannerModal, ParsedKeshQrIntent } from './qr/KeshQRScannerModal';
import {
  ArrowDownCircle,
  Smartphone,
  Ticket,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  History,
  Layers,
  Plus,
  Trash2,
  QrCode,
  Eye,
  EyeOff,
  Landmark,
  Copy,
  Check,
  Share2,
} from 'lucide-react';

interface TopupOrder {
  id: string;
  provider: string;
  source_phone: string;
  payment_reference: string;
  amount_cents: number;
  fee_cents: number;
  net_credited_cents: number;
  status: string;
  created_at: string;
  confirmed_at?: string;
}

interface WalletTx {
  id: string;
  tx_type: string;
  direction: 'CREDIT' | 'DEBIT';
  amount_cents: number;
  fee_cents: number;
  external_provider: string;
  external_reference: string;
  purpose?: string;
  counterparty: string;
  created_at: string;
}

type ProviderKey = 'MPESA' | 'EMOLA' | 'MKESH' | 'SIMOREDE';

const DEPOSIT_OPERATORS: Array<{
  id: ProviderKey;
  name: string;
  network: string;
  prefixHint: string;
  badgeStyle: string;
  activeBorder: string;
  dotColor: string;
}> = [
  {
    id: 'MPESA',
    name: 'M-Pesa',
    network: 'Vodacom • 84 / 85',
    prefixHint: '841234567',
    badgeStyle: 'bg-rose-50 text-rose-700 border-rose-200',
    activeBorder: 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-500/20',
    dotColor: 'bg-rose-600',
  },
  {
    id: 'EMOLA',
    name: 'e-Mola',
    network: 'Movitel • 86 / 87',
    prefixHint: '861234567',
    badgeStyle: 'bg-amber-50 text-amber-800 border-amber-200',
    activeBorder: 'border-amber-500 bg-amber-50/60 ring-2 ring-amber-500/20',
    dotColor: 'bg-amber-500',
  },
  {
    id: 'MKESH',
    name: 'mKesh',
    network: 'TMcel • 82 / 83',
    prefixHint: '821234567',
    badgeStyle: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    activeBorder: 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20',
    dotColor: 'bg-emerald-600',
  },
  {
    id: 'SIMOREDE',
    name: 'SIMOrede',
    network: 'Conta Móvel / Ponto 24',
    prefixHint: '841234567',
    badgeStyle: 'bg-sky-50 text-sky-800 border-sky-200',
    activeBorder: 'border-sky-600 bg-sky-50/60 ring-2 ring-sky-500/20',
    dotColor: 'bg-sky-600',
  },
];

export const WalletCashInSection: React.FC = () => {
  const { token, balanceCents, hideBalance, toggleHideBalance, refreshProfile } = useAuth();
  const [mode, setMode] = useState<'provider' | 'voucher' | 'merge' | 'convert'>('provider');

  // Form convert wallet balance -> KeshPin
  const [convertAmountMT, setConvertAmountMT] = useState('100');
  const [convertRecipientPhone, setConvertRecipientPhone] = useState('');
  const [convertIsPrivate, setConvertIsPrivate] = useState(false);
  const [convertedPin, setConvertedPin] = useState<{
    pin: string;
    serial_number: string;
    amount_cents: number;
    expires_at?: string;
  } | null>(null);
  const [copiedConvertedPin, setCopiedConvertedPin] = useState(false);

  // Form provider cash-in
  const [provider, setProvider] = useState<ProviderKey>('MPESA');
  const [sourcePhone, setSourcePhone] = useState('841234567');
  const [amountMT, setAmountMT] = useState('500');

  // Form voucher cash-in
  const [pin, setPin] = useState('');
  const [qrOpen, setQrOpen] = useState(false);

  // Form merge multiple KeshPins (2 to 5)
  const [mergePins, setMergePins] = useState<string[]>(['', '']);
  const [mergeTarget, setMergeTarget] = useState<'WALLET' | 'VOUCHER'>('WALLET');
  const [mergeResult, setMergeResult] = useState<{
    totalCents: number;
    count: number;
    target: 'WALLET' | 'VOUCHER';
    newBalanceCents?: number;
    newPin?: string;
    newSerial?: string;
  } | null>(null);

  // Status & Lists
  const [submitting, setSubmitting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [topups, setTopups] = useState<TopupOrder[]>([]);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setLoadingHistory(true);
    try {
      const [tRes, txRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/v1/wallet/topups`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE_URL}/api/v1/wallet/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (tRes.ok) {
        const data = await tRes.json();
        setTopups(Array.isArray(data) ? data : []);
      }
      if (txRes.ok) {
        const data = await txRes.json();
        setTransactions(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setLoadingHistory(false);
    }
  }, [token]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Pre-fill KeshPin quando o utilizador abre um link ?redeem_pin= do WhatsApp ou escaneia um QR
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const prefillPin = sessionStorage.getItem('kesh_prefill_redeem_pin');
      if (prefillPin && prefillPin.trim()) {
        sessionStorage.removeItem('kesh_prefill_redeem_pin');
        const digits = prefillPin.replace(/\D/g, '').slice(0, 16);
        if (digits) {
          const parts = digits.match(/.{1,4}/g);
          setMode('voucher');
          setPin(parts ? parts.join('-') : digits);
          setFeedback({
            type: 'success',
            text: 'KeshPin carregado automaticamente! Toque em "Depositar na Minha Carteira" para creditar os fundos.',
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleInitiateProviderTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountCents = Math.round(Number(amountMT) * 100);
    if (!amountCents || amountCents < 1000) {
      setFeedback({ type: 'error', text: 'O valor mínimo para depósito é 10,00 MT.' });
      return;
    }

    setSubmitting(true);
    try {
      const idempKey = generateIdempotencyKey('topup');
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/topup/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempKey,
        },
        body: JSON.stringify({
          provider,
          source_phone: sourcePhone,
          amount_cents: amountCents,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao iniciar depósito.');

      setFeedback({
        type: 'success',
        text: `Pedido criado (${data.payment_reference})! Valor líquido: ${formatMT(data.net_credited_cents)} MT. Confirme abaixo no histórico de pedidos para creditar o saldo.`,
      });
      await loadHistory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar pedido.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmTopup = async (orderId: string) => {
    setConfirmingId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/topup/${orderId}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ external_reference: `DEV_CB_${Date.now()}` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao confirmar depósito.');

      setFeedback({
        type: 'success',
        text: `Depósito confirmado com sucesso! Novo saldo: ${formatMT(data.new_balance_cents)} MT.`,
      });
      await Promise.all([refreshProfile(), loadHistory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao confirmar depósito.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setConfirmingId(null);
    }
  };

  const handleVoucherTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanPin = pin.replace(/[^0-9]/g, '');
    if (cleanPin.length !== 16) {
      setFeedback({ type: 'error', text: 'Introduza um KeshPin válido de 16 dígitos.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/topup/voucher`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin: cleanPin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao depositar KeshPin.');

      setFeedback({
        type: 'success',
        text: `KeshPin ${data.voucher_serial} depositado! Creditado ${formatMT(data.amount_cents)} MT. Novo saldo: ${formatMT(data.new_balance_cents)} MT.`,
      });
      setPin('');
      await Promise.all([refreshProfile(), loadHistory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao depositar KeshPin.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const formatPinInput = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16);
    const parts = raw.match(/.{1,4}/g);
    return parts ? parts.join('-') : raw;
  };

  const handleMergePinChange = (index: number, value: string) => {
    setMergePins((prev) => prev.map((p, i) => (i === index ? formatPinInput(value) : p)));
  };

  const handleAddMergePin = () => {
    if (mergePins.length < 5) {
      setMergePins((prev) => [...prev, '']);
    }
  };

  const handleRemoveMergePin = (index: number) => {
    if (mergePins.length > 2) {
      setMergePins((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleMergeVouchers = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setMergeResult(null);

    const cleanPins = mergePins
      .map((p) => p.replace(/[^0-9]/g, ''))
      .filter((p) => p.length > 0);

    if (cleanPins.length < 2 || cleanPins.length > 5) {
      setFeedback({ type: 'error', text: 'Introduza entre 2 e 5 KeshPins para juntar.' });
      return;
    }

    const invalidIdx = cleanPins.findIndex((p) => p.length !== 16);
    if (invalidIdx !== -1) {
      setFeedback({
        type: 'error',
        text: `O KeshPin #${invalidIdx + 1} deve conter exatamente 16 dígitos.`,
      });
      return;
    }

    if (new Set(cleanPins).size !== cleanPins.length) {
      setFeedback({ type: 'error', text: 'Existem KeshPins repetidos na lista. Cada PIN deve ser único.' });
      return;
    }

    setSubmitting(true);
    try {
      const idempKey = generateIdempotencyKey('merge');
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/merge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempKey,
        },
        body: JSON.stringify({
          pins: cleanPins,
          credit_to_wallet: mergeTarget === 'WALLET',
          target: mergeTarget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao juntar KeshPins.');

      const totalCents: number =
        data.total_amount_cents ?? data.merged_amount_cents ?? data.amount_cents ?? 0;
      const newPin: string | undefined =
        data.consolidated_voucher?.pin ?? data.new_pin ?? data.pin;
      const newSerial: string | undefined =
        data.consolidated_voucher?.serial_number ?? data.voucher_serial ?? data.serial_number;
      const newBalanceCents: number | undefined = data.new_balance_cents;

      setMergeResult({
        totalCents,
        count: cleanPins.length,
        target: mergeTarget,
        newBalanceCents,
        newPin,
        newSerial,
      });

      setFeedback({
        type: 'success',
        text:
          mergeTarget === 'WALLET'
            ? `${cleanPins.length} KeshPins consolidados com sucesso! Total creditado: ${formatMT(totalCents)} MT.${newBalanceCents !== undefined ? ` Novo saldo: ${formatMT(newBalanceCents)} MT.` : ''}`
            : `${cleanPins.length} KeshPins consolidados num único KeshPin de ${formatMT(totalCents)} MT${newSerial ? ` (${newSerial})` : ''}!`,
      });
      setMergePins(['', '']);
      await Promise.all([refreshProfile(), loadHistory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao juntar KeshPins.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertToPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setConvertedPin(null);
    const amountNum = Number(convertAmountMT);
    if (!amountNum || amountNum <= 0) {
      setFeedback({ type: 'error', text: 'Introduza um valor válido em MT.' });
      return;
    }
    const amountCents = Math.round(amountNum * 100);
    if (amountCents > balanceCents) {
      setFeedback({ type: 'error', text: 'Saldo insuficiente na carteira.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/convert-to-pin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('convert_pin'),
        },
        body: JSON.stringify({
          amount_cents: amountCents,
          recipient_phone: convertRecipientPhone.trim() || undefined,
          is_private: convertIsPrivate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao converter saldo em KeshPin.');

      setConvertedPin({
        pin: data.pin,
        serial_number: data.serial_number,
        amount_cents: data.amount_cents || amountCents,
        expires_at: data.expires_at,
      });
      setFeedback({
        type: 'success',
        text: `KeshPin de ${formatMT(data.amount_cents || amountCents)} MT gerado com sucesso!`,
      });
      await Promise.all([refreshProfile(), loadHistory()]);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao converter saldo em KeshPin.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="badge badge-success">Confirmado</span>;
      case 'PENDING':
        return <span className="badge badge-pending">Pendente</span>;
      case 'EXPIRED':
        return <span className="badge badge-error">Expirado</span>;
      case 'FAILED':
        return <span className="badge badge-error">Falhou</span>;
      default:
        return <span className="badge bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  const selectedOperator =
    DEPOSIT_OPERATORS.find((op) => op.id === provider) || DEPOSIT_OPERATORS[0];

  return (
    <div className="space-y-6">
      {/* Refined FinTech Top Summary Card */}
      <section className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white shadow-lg ring-1 ring-amber-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-amber-400/15 pointer-events-none blur-3xl" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur border border-white/20 flex items-center justify-center shrink-0">
            <ArrowDownCircle className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Depositar &amp; Gerir KeshPins
            </h2>
            <p className="text-xs text-emerald-100/85">
              Carregue via Mobile Money, resgate talões, emita novos KeshPins ou junte vários num só saldo.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between sm:justify-end gap-3 bg-black/20 rounded-2xl px-4 py-2.5 border border-white/10 shrink-0">
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 block">
              Saldo Disponível
            </span>
            <span className="text-xl sm:text-2xl font-black text-white tabular-nums">
              {hideBalance ? (
                '••••••'
              ) : (
                <>
                  {formatMT(balanceCents)} <span className="text-amber-300 text-sm">MT</span>
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleHideBalance}
            aria-label={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
            title={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-emerald-100 hover:text-white transition"
          >
            {hideBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>
      </section>

      {/* Main Action Card with 4 Clean Segmented Tabs */}
      <div className="kesh-surface rounded-3xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-2 bg-slate-100/80 border-b border-slate-200/70">
          <button
            type="button"
            onClick={() => {
              setMode('provider');
              setFeedback(null);
            }}
            className={`min-h-[44px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              mode === 'provider'
                ? 'bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Smartphone className={`w-4 h-4 shrink-0 ${mode === 'provider' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="truncate">1. Mobile Money</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('voucher');
              setFeedback(null);
            }}
            className={`min-h-[44px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              mode === 'voucher'
                ? 'bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Ticket className={`w-4 h-4 shrink-0 ${mode === 'voucher' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="truncate">2. Depositar KeshPin</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('convert');
              setFeedback(null);
            }}
            className={`min-h-[44px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              mode === 'convert'
                ? 'bg-white text-amber-800 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <ArrowUpRight className={`w-4 h-4 shrink-0 ${mode === 'convert' ? 'text-amber-600' : 'text-slate-400'}`} />
            <span className="truncate">3. Gerar KeshPin</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('merge');
              setFeedback(null);
              setMergeResult(null);
            }}
            className={`min-h-[44px] px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              mode === 'merge'
                ? 'bg-white text-indigo-800 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Layers className={`w-4 h-4 shrink-0 ${mode === 'merge' ? 'text-indigo-600' : 'text-slate-400'}`} />
            <span className="truncate">4. Juntar PINs</span>
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {feedback && (
            <div
              className={`mb-5 p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-fade-in ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* ==================== MODE 1: MOBILE MONEY / SIMOREDE ==================== */}
          {mode === 'provider' && (
            <form onSubmit={handleInitiateProviderTopup} className="space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-2">
                  Escolha a Operadora ou Rede Bancária
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {DEPOSIT_OPERATORS.map((op) => {
                    const active = provider === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setProvider(op.id)}
                        className={`p-3.5 rounded-2xl border text-left transition min-h-[72px] flex flex-col justify-between ${
                          active
                            ? op.activeBorder
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-slate-900">{op.name}</span>
                          <span className={`w-2.5 h-2.5 rounded-full ${op.dotColor}`} />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 mt-1 flex items-center gap-1">
                          {op.id === 'SIMOREDE' && <Landmark className="w-3 h-3 shrink-0" />}
                          <span>{op.network}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Telemóvel de Origem ({selectedOperator.name})
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={sourcePhone}
                    onChange={(e) => setSourcePhone(e.target.value)}
                    placeholder={selectedOperator.prefixHint}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Montante a Depositar (MT)
                    </label>
                    <div className="flex gap-1">
                      {[100, 500, 1000, 2500].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAmountMT(String(preset))}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold tabular-nums border transition ${
                            amountMT === String(preset)
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="10"
                    step="1"
                    value={amountMT}
                    onChange={(e) => setAmountMT(e.target.value)}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-300 text-base font-black tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  Confirmação instantânea e crédito direto na sua carteira Kesh (1 Kesh = 1 MT).
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 transition"
                >
                  {submitting ? 'A iniciar...' : `Depositar via ${selectedOperator.name}`}
                </button>
              </div>
            </form>
          )}

          {/* ==================== MODE 2: DEPOSITAR KESHPIN ==================== */}
          {mode === 'voucher' && (
            <form onSubmit={handleVoucherTopup} className="space-y-4 max-w-xl">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-extrabold text-slate-700">
                    Código KeshPin de 16 Dígitos
                  </label>
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold transition"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Ler QR do Talão / Presente</span>
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(formatPinInput(e.target.value))}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="w-full min-h-[50px] px-4 py-3 rounded-2xl border border-slate-300 text-base sm:text-lg font-mono font-bold tracking-widest tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Introduza os 16 dígitos do seu talão ou Voucher Presente para creditar o valor total na carteira.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 transition"
                >
                  {submitting ? 'A validar PIN...' : 'Depositar na Minha Carteira'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition"
                >
                  <QrCode className="w-4 h-4 text-amber-300" />
                  <span>Ler QR</span>
                </button>
              </div>
            </form>
          )}

          {/* ==================== MODE 3: GERAR KESHPIN ==================== */}
          {mode === 'convert' && (
            <form onSubmit={handleConvertToPin} className="space-y-5 max-w-2xl">
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Converter Saldo da Carteira num KeshPin de 16 Dígitos
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Ideal para enviar dinheiro por SMS/WhatsApp, levantar num agente ou pagar sem expor a sua conta.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[50, 100, 250, 500, 1000, 2500].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setConvertAmountMT(String(val))}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold tabular-nums border transition ${
                        convertAmountMT === String(val)
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50/70'
                      }`}
                    >
                      {val} MT
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Valor do KeshPin (MT)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={convertAmountMT}
                      onChange={(e) => setConvertAmountMT(e.target.value)}
                      placeholder="Ex: 100"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-300 text-base font-black text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Telemóvel do Destinatário (opcional)
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={convertRecipientPhone}
                      onChange={(e) => setConvertRecipientPhone(e.target.value)}
                      placeholder="Ex: 841234567"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-mono text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={convertIsPrivate}
                    onChange={(e) => setConvertIsPrivate(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900">KeshPin Privado (Emissor Oculto)</span>
                    <p className="text-[11px] text-slate-500">
                      Quem resgatar o código recebe o valor normalmente sem visualizar quem gerou o voucher.
                    </p>
                  </div>
                </label>
              </div>

              {convertedPin && (
                <div className="p-5 rounded-3xl bg-emerald-50/90 border-2 border-emerald-300 flex flex-col sm:flex-row items-center gap-5 animate-kesh-pop">
                  <div className="shrink-0">
                    <KeshQRCode
                      value={`${
                        typeof window !== 'undefined'
                          ? window.location.origin
                          : 'https://kesh.grupofixit.co.mz'
                      }/?redeem_pin=${encodeURIComponent(
                        convertedPin.pin.replace(/\D/g, '')
                      )}`}
                      size={112}
                    />
                  </div>
                  <div className="flex-1 space-y-2 text-center sm:text-left min-w-0">
                    <div className="flex items-center justify-center sm:justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                        KeshPin Emitido • {formatMT(convertedPin.amount_cents)} MT
                      </span>
                      <span className="text-[11px] font-mono font-bold text-emerald-700">
                        {convertedPin.serial_number}
                      </span>
                    </div>
                    <p className="text-lg sm:text-2xl font-mono font-black text-slate-950 tracking-widest tabular-nums break-all">
                      {convertedPin.pin}
                    </p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(convertedPin.pin);
                          setCopiedConvertedPin(true);
                          setTimeout(() => setCopiedConvertedPin(false), 1800);
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                      >
                        {copiedConvertedPin ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedConvertedPin ? 'Copiado' : 'Copiar PIN'}</span>
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Recebeste um KeshPin de ${formatMT(convertedPin.amount_cents)} MT!\nPIN: ${
                            convertedPin.pin
                          }\nSérie: ${convertedPin.serial_number}\nResgatar agora: ${
                            typeof window !== 'undefined'
                              ? window.location.origin
                              : 'https://kesh.grupofixit.co.mz'
                          }/?redeem_pin=${encodeURIComponent(
                            convertedPin.pin.replace(/\D/g, '')
                          )}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Enviar no WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  Debita do saldo disponível e gera um código oficial de 16 dígitos.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black shadow-md transition"
                >
                  {submitting ? 'A gerar KeshPin...' : 'Gerar KeshPin Agora'}
                </button>
              </div>
            </form>
          )}

          {/* ==================== MODE 4: JUNTAR VÁRIOS KESHPINS (MERGE) ==================== */}
          {mode === 'merge' && (
            <form onSubmit={handleMergeVouchers} className="space-y-5 max-w-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Juntar de 2 a 5 KeshPins num único saldo
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Some vários códigos pequenos de troco e deposite na carteira ou gere um único KeshPin maior.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMergePin}
                  disabled={mergePins.length >= 5}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 text-xs font-extrabold transition self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar PIN ({mergePins.length}/5)</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {mergePins.map((p, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 text-xs font-extrabold text-slate-400 text-right tabular-nums">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={p}
                      onChange={(e) => handleMergePinChange(idx, e.target.value)}
                      placeholder="XXXX-XXXX-XXXX-XXXX"
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-mono font-bold tracking-widest tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                    {mergePins.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMergePin(idx)}
                        className="min-h-[46px] min-w-[46px] rounded-2xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 flex items-center justify-center transition"
                        title="Remover PIN"
                        aria-label={`Remover PIN ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setMergeTarget('WALLET')}
                  className={`p-4 rounded-2xl border text-left transition ${
                    mergeTarget === 'WALLET'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">Depositar na Carteira Kesh</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Soma todos os PINs e credita o valor total diretamente na sua conta.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMergeTarget('VOUCHER')}
                  className={`p-4 rounded-2xl border text-left transition ${
                    mergeTarget === 'VOUCHER'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">Emitir 1 KeshPin Único</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Substitui os códigos antigos por um novo KeshPin de 16 dígitos com a soma total.
                  </p>
                </button>
              </div>

              {mergeResult && (
                <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 space-y-1.5 animate-kesh-pop">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900">
                      PINs Consolidados ({mergeResult.count} vouchers)
                    </span>
                    <span className="text-sm font-black text-indigo-700 tabular-nums">
                      {formatMT(mergeResult.totalCents)} MT
                    </span>
                  </div>
                  {mergeResult.newPin && (
                    <p className="text-xs font-mono font-bold text-slate-900">
                      Novo KeshPin: {mergeResult.newPin}
                    </p>
                  )}
                  {mergeResult.newSerial && (
                    <p className="text-[11px] font-mono text-slate-500">
                      Série: {mergeResult.newSerial}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  Operação segura sem perda de centavos.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-md transition"
                >
                  {submitting
                    ? 'A juntar PINs...'
                    : mergeTarget === 'WALLET'
                    ? 'Juntar e Depositar'
                    : 'Juntar num Novo PIN'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Polished History Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Topup Orders */}
        <div className="kesh-surface rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              Pedidos de Depósito
            </h3>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 transition"
              title="Atualizar histórico"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {topups.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 py-8 px-4 text-center">
              <p className="text-xs font-semibold text-slate-400">
                Ainda não existem pedidos de depósito Mobile Money registados.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {topups.map((order) => (
                <div
                  key={order.id}
                  className="p-3.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900">{order.provider}</span>
                      {getStatusBadge(order.status)}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {order.payment_reference}
                    </p>
                    <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                      Taxa: {formatMT(order.fee_cents)} MT • Líquido: {formatMT(order.net_credited_cents)} MT
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs sm:text-sm font-black text-slate-900 tabular-nums">
                      {hideBalance ? '•••• MT' : `${formatMT(order.amount_cents)} MT`}
                    </p>
                    {order.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmTopup(order.id)}
                        disabled={confirmingId === order.id}
                        className="mt-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold transition disabled:opacity-50"
                      >
                        {confirmingId === order.id ? 'A confirmar...' : 'Confirmar'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Wallet Movements */}
        <div className="kesh-surface rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-600" />
              Movimentos Recentes
            </h3>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tabular-nums">
              {transactions.length} registos
            </span>
          </div>

          {transactions.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 py-8 px-4 text-center">
              <p className="text-xs font-semibold text-slate-400">
                Nenhum movimento encontrado nesta carteira.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {transactions.map((tx) => {
                const isCredit = tx.direction === 'CREDIT';
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          isCredit
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200/80 text-slate-700'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {tx.purpose || 'Movimento de Carteira'}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {tx.counterparty || tx.external_provider || 'KeshVoucher'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p
                        className={`text-xs sm:text-sm font-black tabular-nums ${
                          isCredit ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {hideBalance
                          ? '•••• MT'
                          : `${isCredit ? '+' : '-'}${formatMT(tx.amount_cents)} MT`}
                      </p>
                      {tx.fee_cents > 0 && !hideBalance && (
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          Taxa: {formatMT(tx.fee_cents)} MT
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Leitor de QR Code para KeshPin (Talão POS / Voucher Presente) */}
      <KeshQRScannerModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Ler QR do KeshPin / Presente"
        subtitle="Aponte a câmara ao QR do talão ou Voucher Presente, ou carregue uma imagem."
        onDetected={(intent: ParsedKeshQrIntent) => {
          setQrOpen(false);
          if (intent.kind === 'REDEEM_PIN') {
            setMode('voucher');
            setPin(formatPinInput(intent.pin));
            setFeedback({
              type: 'success',
              text: 'QR lido com sucesso! Toque em "Depositar na Minha Carteira" para concluir.',
            });
          } else {
            setFeedback({
              type: 'error',
              text: 'Este QR não corresponde a um KeshPin de depósito. Use "Enviar & Receber" para QRs de pagamento.',
            });
          }
        }}
      />
    </div>
  );
};
