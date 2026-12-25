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

export const WalletCashInSection: React.FC = () => {
  const { token, balanceCents, refreshProfile } = useAuth();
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
  const [provider, setProvider] = useState<'MPESA' | 'EMOLA' | 'MKESH' | 'SIMOREDE'>('MPESA');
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
    loadHistory();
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
            text: 'KeshPin carregado automaticamente do link/QR! Clique em "Depositar na Minha Carteira" para creditar os fundos.',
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
      setFeedback({ type: 'error', text: 'O valor mínimo para depósito é 10.00 MT.' });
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
        text: `Pedido criado (${data.payment_reference})! Líquido após taxas: ${formatMT(data.net_credited_cents)} MT. Confirme abaixo para concluir no ambiente dev.`,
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
        text: `Depósito confirmado! Novo saldo na carteira: ${formatMT(data.new_balance_cents)} MT.`,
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
      setFeedback({ type: 'error', text: 'Introduza entre 2 e 5 KeshPins para combinar.' });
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
      setFeedback({ type: 'error', text: 'Existem KeshPins duplicados na lista. Cada PIN deve ser único.' });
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
      if (!res.ok) throw new Error(data.error || 'Falha ao combinar KeshPins.');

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
            ? `${cleanPins.length} KeshPins combinados com sucesso! Total creditado: ${formatMT(totalCents)} MT.${newBalanceCents !== undefined ? ` Novo saldo: ${formatMT(newBalanceCents)} MT.` : ''}`
            : `${cleanPins.length} KeshPins combinados num único KeshPin de ${formatMT(totalCents)} MT${newSerial ? ` (${newSerial})` : ''}!`,
      });
      setMergePins(['', '']);
      await Promise.all([refreshProfile(), loadHistory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao combinar KeshPins.';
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
      case 'FAILED':
        return <span className="badge badge-error">{status}</span>;
      default:
        return <span className="badge bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Balance Summary */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <ArrowDownCircle className="w-6 h-6 text-emerald-600" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Depósito na Conta (Cash-In / Top-Up)</h2>
            <p className="text-xs text-slate-500">
              Carregue a sua carteira Kesh com proteção de idempotência e registo em partidas dobradas.
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Saldo Disponível</span>
          <span className="text-2xl font-black text-emerald-600">{formatMT(balanceCents)} MT</span>
        </div>
      </div>

      {/* Deposit Forms */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="flex flex-wrap border-b border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => {
              setMode('provider');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 text-xs sm:text-sm font-bold transition ${
              mode === 'provider'
                ? 'bg-white text-purple-700 border-b-2 border-purple-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>M-Pesa / e-Mola</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('voucher');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 text-xs sm:text-sm font-bold transition ${
              mode === 'voucher'
                ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Ticket className="w-4 h-4" />
            <span>Depositar KeshPin</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('convert');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 text-xs sm:text-sm font-bold transition ${
              mode === 'convert'
                ? 'bg-white text-amber-700 border-b-2 border-amber-500'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Gerar KeshPin</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('merge');
              setFeedback(null);
              setMergeResult(null);
            }}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 text-xs sm:text-sm font-bold transition ${
              mode === 'merge'
                ? 'bg-white text-indigo-700 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Combinar (Merge) Vários KeshPins</span>
          </button>
        </div>

        <div className="p-6">
          {feedback && (
            <div
              className={`mb-4 p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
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

          {mode === 'provider' ? (
            <form onSubmit={handleInitiateProviderTopup} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Canal de Pagamento</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'MPESA' | 'EMOLA' | 'MKESH' | 'SIMOREDE')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="MPESA">M-Pesa (Vodacom)</option>
                  <option value="EMOLA">e-Mola (Movitel)</option>
                  <option value="MKESH">mKesh (TMcel)</option>
                  <option value="SIMOREDE">Conta Móvel / SIMOrede</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Telefone de Origem</label>
                <input
                  type="text"
                  value={sourcePhone}
                  onChange={(e) => setSourcePhone(e.target.value)}
                  placeholder="841234567"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Montante (MT)</label>
                <input
                  type="number"
                  min="10"
                  step="1"
                  value={amountMT}
                  onChange={(e) => setAmountMT(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div className="md:col-span-3 flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Protegido por X-Idempotency-Key e cálculo de taxas em centavos inteiros.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-md transition"
                >
                  {submitting ? 'A iniciar...' : 'Iniciar Depósito'}
                </button>
              </div>
            </form>
          ) : mode === 'voucher' ? (
            <form onSubmit={handleVoucherTopup} className="space-y-4 max-w-lg">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    KeshPin de 16 Dígitos
                  </label>
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Ler QR do Talão / Presente</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={pin}
                  onChange={(e) => setPin(formatPinInput(e.target.value))}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-md transition"
                >
                  {submitting ? 'A validar...' : 'Depositar na Minha Carteira'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition"
                >
                  <QrCode className="w-4 h-4 text-amber-300" />
                  <span>Escanear QR</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMergeVouchers} className="space-y-5 max-w-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-800">
                    Combinar de 2 a 5 KeshPins num único saldo
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Agrupe múltiplos vouchers de 16 dígitos numa única operação atómica protegida por X-Idempotency-Key.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMergePin}
                  disabled={mergePins.length >= 5}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 text-xs font-bold transition self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar PIN ({mergePins.length}/5)</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {mergePins.map((p, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 text-xs font-bold text-slate-400 text-right">{idx + 1}.</span>
                    <input
                      type="text"
                      value={p}
                      onChange={(e) => handleMergePinChange(idx, e.target.value)}
                      placeholder="XXXX-XXXX-XXXX-XXXX"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                    {mergePins.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMergePin(idx)}
                        className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
                        title="Remover PIN"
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
                  className={`p-3.5 rounded-xl border text-left transition ${
                    mergeTarget === 'WALLET'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-800">Creditar na Carteira Kesh</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Soma todos os vouchers e deposita o total em MT na sua conta.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMergeTarget('VOUCHER')}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    mergeTarget === 'VOUCHER'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-800">Gerar 1 KeshPin Consolidado</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Emite um novo KeshPin único de 16 dígitos com o valor total combinado.
                  </p>
                </button>
              </div>

              {mergeResult && (
                <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900">
                      Resultado da Combinação ({mergeResult.count} vouchers)
                    </span>
                    <span className="text-sm font-black text-indigo-700">
                      {formatMT(mergeResult.totalCents)} MT
                    </span>
                  </div>
                  {mergeResult.newPin && (
                    <p className="text-xs font-mono font-bold text-slate-800">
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

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Operação em centavos inteiros (MT) com X-Idempotency-Key.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-md transition"
                >
                  {submitting
                    ? 'A combinar...'
                    : mergeTarget === 'WALLET'
                    ? 'Combinar'
                    : 'Gerar PIN'}
                </button>
              </div>
            </form>
          )}

          {mode === 'convert' && (
            <form onSubmit={handleConvertToPin} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-600 block">
                  Montante a converter em KeshPin (MT)
                </label>
                <div className="flex flex-wrap gap-2">
                  {[50, 100, 250, 500, 1000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setConvertAmountMT(String(val))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        convertAmountMT === String(val)
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val} MT
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={convertAmountMT}
                    onChange={(e) => setConvertAmountMT(e.target.value)}
                    placeholder="Outro valor em MT"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                    required
                  />
                  <input
                    type="text"
                    value={convertRecipientPhone}
                    onChange={(e) => setConvertRecipientPhone(e.target.value)}
                    placeholder="Telemóvel destinatário (opcional, 9 dígitos)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={convertIsPrivate}
                    onChange={(e) => setConvertIsPrivate(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900">KeshPin Privado (Emissor Oculto)</span>
                    <p className="text-[11px] text-slate-500">
                      Não expõe quem gerou o voucher ao público.
                    </p>
                  </div>
                </label>
              </div>

              {convertedPin && (
                <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex flex-col sm:flex-row items-center gap-4">
                  <div className="shrink-0">
                    <KeshQRCode
                      value={`${
                        typeof window !== 'undefined'
                          ? window.location.origin
                          : 'https://kesh.grupofixit.co.mz'
                      }/?redeem_pin=${encodeURIComponent(
                        convertedPin.pin.replace(/\D/g, '')
                      )}`}
                      size={108}
                    />
                  </div>
                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-extrabold uppercase text-emerald-800">
                        KeshPin Gerado ({formatMT(convertedPin.amount_cents)} MT)
                      </span>
                      <span className="text-[11px] font-mono text-emerald-700">
                        {convertedPin.serial_number}
                      </span>
                    </div>
                    <p className="text-xl sm:text-2xl font-mono font-black text-slate-950 tracking-widest">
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
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                      >
                        {copiedConvertedPin ? 'Copiado ✓' : 'Copiar PIN'}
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
                        className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition"
                      >
                        Enviar PIN + Link no WhatsApp
                      </a>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Debita da carteira e emite KeshPin de 16 dígitos (Luhn).
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black shadow-md transition"
                >
                  {submitting ? 'A gerar...' : 'Gerar KeshPin'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* History Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Topup Orders */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-purple-600" />
              Histórico de Depósitos (Cash-In)
            </h3>
            <button
              onClick={loadHistory}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition"
              title="Atualizar"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {topups.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Nenhum pedido de depósito registado ainda.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {topups.map((order) => (
                <div
                  key={order.id}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">{order.provider}</span>
                      {getStatusBadge(order.status)}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 truncate">{order.payment_reference}</p>
                    <p className="text-[10px] text-slate-400">
                      Taxa: {formatMT(order.fee_cents)} MT • Líquido: {formatMT(order.net_credited_cents)} MT
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs font-black text-slate-800">{formatMT(order.amount_cents)} MT</p>
                    {order.status === 'PENDING' && (
                      <button
                        onClick={() => handleConfirmTopup(order.id)}
                        disabled={confirmingId === order.id}
                        className="mt-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition disabled:opacity-50"
                      >
                        {confirmingId === order.id ? 'Confirmando...' : 'Confirmar (Dev)'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Ledger Statement */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-600" />
              Extrato da Carteira (Livro-Razão)
            </h3>
            <span className="text-[10px] font-bold text-slate-400 uppercase">{transactions.length} movimentos</span>
          </div>

          {transactions.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Nenhum movimento encontrado nesta carteira.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {transactions.map((tx) => {
                const isCredit = tx.direction === 'CREDIT';
                return (
                  <div
                    key={tx.id}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isCredit ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{tx.purpose || tx.tx_type}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {tx.tx_type} • {tx.counterparty || tx.external_provider}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={`text-xs font-black ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {isCredit ? '+' : '-'}
                        {formatMT(tx.amount_cents)} MT
                      </p>
                      {tx.fee_cents > 0 && (
                        <p className="text-[10px] text-slate-400">Taxa: {formatMT(tx.fee_cents)} MT</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Leitor de QR Code para KeshPin (Talão POS / Gift Voucher) */}
      <KeshQRScannerModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Ler QR do KeshPin / Presente"
        subtitle="Aponte a câmara ao QR do talão do Agente ou Gift Voucher, ou carregue uma captura de ecrã."
        onDetected={(intent: ParsedKeshQrIntent) => {
          if (intent.kind === 'REDEEM_PIN') {
            setMode('voucher');
            setPin(formatPinInput(intent.pin));
            setFeedback({
              type: 'success',
              text: 'QR lido com sucesso! Confirme clicando em "Depositar na Minha Carteira".',
            });
          } else {
            setFeedback({
              type: 'error',
              text: 'Este QR não corresponde a um KeshPin de depósito. Use "Pagar / Transferir" para QRs de pagamento.',
            });
          }
        }}
      />
    </div>
  );
};
