// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { API_BASE_URL, formatMT } from '../../../lib/api';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Fingerprint,
  Printer,
  Share2,
  ShieldCheck,
  FileText,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface TransactionDetail {
  id: string;
  tx_type?: string;
  direction?: 'IN' | 'OUT' | string;
  amount_cents: number;
  fee_cents?: number;
  counterparty_name?: string;
  counterparty_kesh_id?: string;
  counterparty_phone?: string;
  purpose?: string;
  channel?: string;
  location_hint?: string;
  tx_fingerprint?: string;
  created_at: string;
  // Fallback fields when opened from a non-ledger notification
  notification_title?: string;
  notification_message?: string;
  notification_category?: string;
}

interface TrackingEvent {
  step_order: number;
  step_code: string;
  label: string;
  status: string;
  created_at: string;
}

function getReadableCategory(raw?: string): string {
  const cat = (raw || '').toUpperCase();
  if (cat === 'CARD_APPROVAL' || cat === 'CARD_PAYMENT_APPROVED') return 'Pagamento a Cartão';
  if (cat.includes('CARD')) return 'Cartão Virtual';
  if (cat.includes('PROXIMITY') || cat.includes('NFC')) return 'NFC / Aproximação';
  if (cat.includes('HANDSHAKE')) return 'Transferência';
  if (cat.includes('CREDIT') || cat.includes('DEPOSIT') || cat.includes('TOPUP')) return 'Entrada';
  if (cat.includes('DEBIT') || cat.includes('CASHOUT')) return 'Saída';
  if (cat.includes('KYC') || cat.includes('VERIF')) return 'Segurança & KYC';
  return 'Transação Kesh';
}

export default function TransactionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  const [tx, setTx] = useState<TransactionDetail | null>(null);
  const [tracking, setTracking] = useState<TrackingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (!rawId) return;

    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        // 1. Check sessionStorage cache first (instant render when coming from notification click)
        let cached: TransactionDetail | null = null;
        try {
          const stored = sessionStorage.getItem(`kesh_tx_view_${rawId}`);
          if (stored) {
            cached = JSON.parse(stored);
            setTx(cached);
          }
        } catch {
          // ignore storage error
        }

        const token = typeof window !== 'undefined' ? localStorage.getItem('kesh_access_token') : null;
        if (!token) {
          if (!cached) setError('Inicie sessão para ver os detalhes desta transação.');
          setLoading(false);
          return;
        }

        // If this is a pure notification view (no ledger tx id), stop here
        if (rawId.startsWith('notif-')) {
          if (!cached) setError('Notificação não encontrada.');
          setLoading(false);
          return;
        }

        // 2. Fetch fresh detailed transactions list to locate this exact ID
        const res = await fetch(`${API_BASE_URL}/api/v1/wallet/transactions/detailed?limit=50`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const list: any[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.transactions)
            ? data.transactions
            : [];
          const found = list.find((item) => item.id === rawId);
          if (found) {
            setTx((prev) => ({
              ...prev,
              ...found,
            }));
          } else if (!cached) {
            setError('Transação não encontrada no seu histórico.');
          }
        }

        // 3. Fetch tracking timeline
        const trRes = await fetch(`${API_BASE_URL}/api/v1/wallet/transactions/${encodeURIComponent(rawId)}/tracking`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (trRes.ok) {
          const trData = await trRes.json();
          const events: TrackingEvent[] = Array.isArray(trData)
            ? trData
            : Array.isArray(trData?.events)
            ? trData.events
            : [];
          setTracking(events);
        }
      } catch {
        setError('Erro ao carregar os detalhes da transação.');
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, [rawId]);

  const handleCopyFingerprint = async () => {
    const val = tx?.tx_fingerprint || tx?.id;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  };

  const isIncoming = tx?.direction === 'IN';
  const senderLabel = isIncoming
    ? tx?.counterparty_name || 'Remetente Kesh'
    : 'Você';
  const receiverLabel = isIncoming
    ? 'Você'
    : tx?.counterparty_name || 'Destinatário Kesh';

  const whatsappText = tx
    ? encodeURIComponent(
        `Recibo KeshVoucher\nValor: ${formatMT(tx.amount_cents || 0)} MT\nEmissor: ${senderLabel}\nRecetor: ${receiverLabel}\nMotivo: ${
          tx.purpose || tx.notification_title || 'Transação Kesh'
        }\nRef: ${tx.tx_fingerprint || tx.id}`
      )
    : '';

  return (
    <div className="min-h-screen bg-[#f6f8f7] py-6 px-4 sm:py-10 sm:px-6 font-sans">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir
            </button>
            {tx && (
              <a
                href={`https://wa.me/?text=${whatsappText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition"
              >
                <Share2 className="w-3.5 h-3.5" /> Partilhar
              </a>
            )}
          </div>
        </div>

        {/* Main Receipt Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-900/5 overflow-hidden">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-500">A carregar resumo da transação...</p>
            </div>
          ) : error && !tx ? (
            <div className="py-14 px-6 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900">{error}</p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Ir ao Início
              </Link>
            </div>
          ) : tx ? (
            <>
              {/* Clean Receipt Header */}
              <div className="px-6 pt-7 pb-6 border-b border-slate-100 text-center space-y-3">
                <div
                  className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                    isIncoming
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/80'
                      : 'bg-slate-900 text-white'
                  }`}
                >
                  {isIncoming ? (
                    <ArrowDownLeft className="w-6 h-6" />
                  ) : (
                    <ArrowUpRight className="w-6 h-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70">
                    <CheckCircle2 className="w-3 h-3" />
                    {getReadableCategory(tx.tx_type || tx.notification_category)}
                  </span>

                  {tx.amount_cents > 0 ? (
                    <p className="text-3xl sm:text-4xl font-black text-slate-950 tracking-tight tabular-nums pt-1">
                      {isIncoming ? '+' : '-'} {formatMT(tx.amount_cents)}{' '}
                      <span className="text-base font-bold text-emerald-700">MT</span>
                    </p>
                  ) : (
                    <h1 className="text-lg font-extrabold text-slate-900 pt-1">
                      {tx.notification_title || 'Notificação KeshVoucher'}
                    </h1>
                  )}
                </div>

                {tx.notification_message && (
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    {tx.notification_message}
                  </p>
                )}
              </div>

              {/* Structured Details Table */}
              <div className="px-6 py-5 divide-y divide-slate-100 text-xs sm:text-sm">
                {tx.amount_cents > 0 && (
                  <>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Emissor</span>
                      <span className="font-bold text-slate-900 text-right">{senderLabel}</span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Recetor</span>
                      <span className="font-bold text-slate-900 text-right">{receiverLabel}</span>
                    </div>
                  </>
                )}

                {(tx.purpose || tx.notification_title) && (
                  <div className="py-3 flex items-start justify-between gap-4">
                    <span className="text-slate-500 font-medium flex items-center gap-1.5 shrink-0">
                      <FileText className="w-3.5 h-3.5 text-slate-400" /> Motivo
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {tx.purpose || tx.notification_title}
                    </span>
                  </div>
                )}

                {typeof tx.fee_cents === 'number' && tx.fee_cents > 0 && (
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium">Taxa</span>
                    <span className="font-bold text-slate-700 tabular-nums">
                      {formatMT(tx.fee_cents)} MT
                    </span>
                  </div>
                )}

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium">Canal</span>
                  <span className="font-bold text-slate-800">{tx.channel || 'KeshVoucher'}</span>
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> Data / Hora
                  </span>
                  <span className="font-mono text-xs text-slate-700">
                    {new Date(tx.created_at).toLocaleString('pt-MZ')}
                  </span>
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-slate-400" /> Referência
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFingerprint}
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 hover:text-emerald-800 font-bold"
                  >
                    <span className="truncate max-w-[180px]">{tx.tx_fingerprint || tx.id}</span>
                    {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Tracking Timeline (if available) */}
              {tracking.length > 0 && (
                <div className="px-6 py-5 bg-slate-50/70 border-t border-slate-100 space-y-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Rastreio da Transação
                  </h2>
                  <ol className="space-y-2.5 border-l-2 border-emerald-200 pl-4 ml-1.5">
                    {tracking.map((ev, idx) => (
                      <li key={`${ev.step_code}-${idx}`} className="relative">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 absolute -left-[21px] top-1 ring-4 ring-slate-50" />
                        <p className="text-xs font-bold text-slate-800">{ev.label}</p>
                        <p className="text-[10px] font-mono text-slate-400">
                          {new Date(ev.created_at).toLocaleTimeString('pt-MZ')}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Footer */}
              <div className="px-6 py-3.5 bg-slate-900 text-slate-300 text-[11px] flex items-center justify-between">
                <span>Grupo FixIT, Limitada • KeshVoucher</span>
                <span className="font-mono text-emerald-400">1 Kesh = 1 MT</span>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
