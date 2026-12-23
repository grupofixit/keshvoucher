// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT } from '../lib/api';
import {
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  MapPin,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  X,
  Share2,
  UserCheck,
  Clock,
  Fingerprint,
  FileText,
  Radio,
} from 'lucide-react';

export interface DetailedTransaction {
  id: string;
  tx_type?: string;
  direction?: 'IN' | 'OUT' | 'CREDIT' | 'DEBIT' | string;
  counterparty?: string;
  counterparty_name?: string;
  counterparty_role?: string;
  purpose?: string;
  external_provider?: string;
  external_reference?: string;
  channel?: string;
  location_hint?: string;
  fingerprint?: string;
  tx_fingerprint?: string;
  amount_cents: number;
  fee_cents?: number;
  created_at: string;
}

type FilterMode = 'ALL' | 'IN' | 'OUT';

function isCreditTx(tx: DetailedTransaction): boolean {
  const dir = (tx.direction || tx.tx_type || '').toUpperCase();
  if (dir === 'IN' || dir === 'CREDIT' || dir === 'DEPOSIT' || dir === 'RECEIVE') return true;
  if (dir === 'OUT' || dir === 'DEBIT' || dir === 'PAYMENT' || dir === 'WITHDRAW') return false;
  return tx.amount_cents >= 0;
}

function getTxCounterparty(tx: DetailedTransaction): string {
  return tx.counterparty || tx.counterparty_name || 'Sistema KeshVoucher';
}

function getTxLocation(tx: DetailedTransaction): string {
  return tx.location_hint || 'Moçambique';
}

function getTxFingerprint(tx: DetailedTransaction): string {
  return tx.fingerprint || tx.tx_fingerprint || '';
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('pt-MZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRoleLabel(role?: string): string {
  if (!role) return 'Utilizador Kesh';
  switch (role.toUpperCase()) {
    case 'SUPER_ADMIN':
      return 'Master FixIT';
    case 'MERCHANT_ADMIN':
    case 'BUSINESS':
      return 'Comerciante';
    case 'AGENT_POS':
    case 'AGENT':
      return 'Agente POS';
    case 'PRO':
      return 'Conta Pro';
    case 'CONSUMER':
    case 'PERSONAL':
      return 'Cliente Pessoal';
    default:
      return role;
  }
}

export const DetailedHistorySection: React.FC = () => {
  const { token, user } = useAuth();
  const [transactions, setTransactions] = useState<DetailedTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<DetailedTransaction | null>(null);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/transactions/detailed`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar o histórico detalhado.');
      }
      const list: DetailedTransaction[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.transactions)
        ? data.transactions
        : Array.isArray(data?.items)
        ? data.items
        : [];
      setTransactions(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao comunicar com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const credit = isCreditTx(tx);
      if (filter === 'IN' && !credit) return false;
      if (filter === 'OUT' && credit) return false;
      if (!q) return true;
      const haystack = [
        getTxCounterparty(tx),
        tx.counterparty_role,
        tx.tx_type,
        tx.channel,
        getTxLocation(tx),
        tx.purpose,
        tx.external_provider,
        tx.external_reference,
        getTxFingerprint(tx),
        tx.id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [transactions, search, filter]);

  const totals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of transactions) {
      const absAmount = Math.abs(tx.amount_cents || 0);
      if (isCreditTx(tx)) totalIn += absAmount;
      else totalOut += absAmount;
    }
    return { totalIn, totalOut };
  }, [transactions]);

  const handleCopy = async (text: string, key: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareWhatsApp = (tx: DetailedTransaction) => {
    const credit = isCreditTx(tx);
    const sign = credit ? '+' : '-';
    const absAmount = Math.abs(tx.amount_cents || 0);
    const fee = Math.abs(tx.fee_cents || 0);
    const fp = getTxFingerprint(tx);
    const text = [
      `🧾 *RECIBO RASTREÁVEL KESHVOUCHER*`,
      `────────────────────`,
      `• *Movimento:* ${credit ? 'Entrada (Crédito)' : 'Saída (Débito)'}`,
      `• *Valor:* ${sign}${formatMT(absAmount)} MT`,
      `• *Taxa:* ${formatMT(fee)} MT`,
      `• *Contraparte:* ${getTxCounterparty(tx)} (${getRoleLabel(tx.counterparty_role)})`,
      `• *Canal:* ${tx.channel || 'WEB'} • ${getTxLocation(tx)}`,
      `• *Motivo:* ${tx.purpose || tx.tx_type || 'Operação KeshVoucher'}`,
      `• *Data:* ${formatDateTime(tx.created_at)}`,
      `• *Titular:* ${user?.full_name || user?.username || '-'}`,
      fp ? `• *SHA-256 Fingerprint:*\n\`${fp}\`` : '',
      `────────────────────`,
      `Verificado pelo Ledger Imutável Grupo FixIT, Lda.`,
    ]
      .filter(Boolean)
      .join('\n');

    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Registos</p>
            <p className="text-lg font-black text-slate-900 tabular-nums">{transactions.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/70 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Entradas</p>
            <p className="text-lg font-black text-emerald-700 tabular-nums">
              +{formatMT(totals.totalIn)} <span className="text-xs font-extrabold">MT</span>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200/70 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Saídas</p>
            <p className="text-lg font-black text-rose-600 tabular-nums">
              -{formatMT(totals.totalOut)} <span className="text-xs font-extrabold">MT</span>
            </p>
          </div>
        </div>
      </div>

      {/* Main Ledger Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Toolbar: Search + Filter Pills + Refresh */}
        <div className="p-5 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar contraparte, canal, local, motivo ou SHA-256..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {([
              { key: 'ALL', label: 'Todas' },
              { key: 'IN', label: 'Entradas' },
              { key: 'OUT', label: 'Saídas' },
            ] as { key: FilterMode; label: string }[]).map((pill) => {
              const active = filter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilter(pill.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-300 transition"
              title="Atualizar histórico"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Content */}
        {error && (
          <div className="m-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        {loading && transactions.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            <p className="text-xs font-semibold">A carregar ledger auditável...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">Nenhuma transação encontrada</p>
            <p className="text-xs text-slate-400 mt-1">
              Ajuste os filtros ou realize uma operação para ver o rastreio criptográfico.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const credit = isCreditTx(tx);
              const absAmount = Math.abs(tx.amount_cents || 0);
              const fee = Math.abs(tx.fee_cents || 0);
              const fp = getTxFingerprint(tx);
              const shortFp = fp.length > 18 ? `${fp.slice(0, 10)}…${fp.slice(-6)}` : fp;

              return (
                <div
                  key={tx.id}
                  onClick={() => setSelectedTx(tx)}
                  className="p-4 sm:p-5 hover:bg-slate-50/90 transition cursor-pointer grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-center"
                >
                  {/* Quando + Icon */}
                  <div className="lg:col-span-3 flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        credit
                          ? 'bg-emerald-50 border-emerald-200/80 text-emerald-700'
                          : 'bg-rose-50 border-rose-200/80 text-rose-600'
                      }`}
                    >
                      {credit ? (
                        <ArrowDownLeft className="w-5 h-5" />
                      ) : (
                        <ArrowUpRight className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {getTxCounterparty(tx)}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {getRoleLabel(tx.counterparty_role)}
                        </span>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(tx.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Onde (Canal + Localização) */}
                  <div className="lg:col-span-2 min-w-0">
                    <p className="text-xs font-bold text-slate-700 flex items-center gap-1 truncate">
                      <Radio className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{tx.channel || 'WEB'}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{getTxLocation(tx)}</span>
                    </p>
                  </div>

                  {/* Motivo / Finalidade */}
                  <div className="lg:col-span-3 min-w-0">
                    <p className="text-xs font-semibold text-slate-700 line-clamp-1">
                      {tx.purpose || tx.tx_type || 'Movimento de Carteira'}
                    </p>
                    {fp && (
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200/80">
                          SHA-256: {shortFp}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleCopy(fp, tx.id, e)}
                          className="p-1 rounded-md hover:bg-emerald-50 text-slate-400 hover:text-emerald-700 transition"
                          title="Copiar tx_fingerprint SHA-256"
                        >
                          {copiedId === tx.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Valor + Taxa */}
                  <div className="lg:col-span-4 flex lg:flex-col items-center lg:items-end justify-between gap-1">
                    <p
                      className={`text-sm sm:text-base font-black tabular-nums ${
                        credit ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {credit ? '+' : '-'}
                      {formatMT(absAmount)} <span className="text-xs font-extrabold">MT</span>
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium tabular-nums">
                      Taxa: {formatMT(fee)} MT
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Traceable Receipt Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-6 relative">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="absolute right-4 top-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition"
                aria-label="Fechar recibo"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Recibo Rastreável KeshVoucher
              </div>
              <p
                className={`text-3xl font-black tabular-nums ${
                  isCreditTx(selectedTx) ? 'text-emerald-400' : 'text-white'
                }`}
              >
                {isCreditTx(selectedTx) ? '+' : '-'}
                {formatMT(Math.abs(selectedTx.amount_cents || 0))}{' '}
                <span className="text-lg font-extrabold text-slate-300">MT</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {selectedTx.purpose || selectedTx.tx_type || 'Operação verificada no Ledger'}
              </p>
            </div>

            {/* Details */}
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Quando
                  </span>
                  <span className="font-bold text-slate-800">
                    {formatDateTime(selectedTx.created_at)}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Taxa Aplicada
                  </span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {formatMT(Math.abs(selectedTx.fee_cents || 0))} MT
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-0.5">
                    <UserCheck className="w-3 h-3" /> Contraparte
                  </span>
                  <span className="font-bold text-slate-800 block">
                    {getTxCounterparty(selectedTx)}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-bold">
                    {getRoleLabel(selectedTx.counterparty_role)}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-0.5">
                    <MapPin className="w-3 h-3" /> Canal & Local
                  </span>
                  <span className="font-bold text-slate-800 block">
                    {selectedTx.channel || 'WEB'}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {getTxLocation(selectedTx)}
                  </span>
                </div>
              </div>

              {/* Full SHA-256 Fingerprint */}
              <div className="p-4 rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5" />
                    SHA-256 tx_fingerprint (Imutável)
                  </span>
                  {getTxFingerprint(selectedTx) && (
                    <button
                      type="button"
                      onClick={() => handleCopy(getTxFingerprint(selectedTx), 'modal-fp')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold transition"
                    >
                      {copiedId === 'modal-fp' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar
                        </>
                      )}
                    </button>
                  )}
                </div>
                <p className="font-mono text-[11px] break-all text-slate-300 leading-relaxed">
                  {getTxFingerprint(selectedTx) || 'Fingerprint não disponível para este registo.'}
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleShareWhatsApp(selectedTx)}
                  className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition"
                >
                  <Share2 className="w-4 h-4" />
                  Partilhar Recibo via WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
