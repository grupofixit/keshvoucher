// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import {
  API_BASE_URL,
  formatMT,
  formatMozPhoneLocal,
  generateIdempotencyKey,
} from '../lib/api';
import {
  Zap,
  Droplets,
  Tv,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Search,
  ArrowLeft,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';

type BillCategory = 'Energia' | 'Água' | 'TV' | 'Telecom';

interface BillProvider {
  id: string;
  code: string;
  name: string;
  category: BillCategory;
  reference_label: string;
  reference_placeholder: string;
  fee_cents?: number;
  min_amount_cents?: number;
}

interface LookupResult {
  customer_name: string;
  reference: string;
  fee_cents: number;
  address_hint?: string;
}

interface BillReceipt {
  payment_id?: string;
  provider_name: string;
  customer_name: string;
  reference: string;
  amount_cents: number;
  fee_cents: number;
  total_cents: number;
  token?: string;
  fingerprint?: string;
  created_at: string;
}

interface TxPinPolicy {
  require_pin_normal?: boolean;
}

function parseMTToCents(raw: string): number {
  const s = (raw || '').trim();
  const m = s
    .replace(/\s/g, '')
    .replace(',', '.')
    .match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : 0;
}

function normalizeCategory(raw?: string): BillCategory {
  const c = (raw || '').toUpperCase().trim();
  if (c.includes('ENERG') || c.includes('ELECTR') || c === 'CREDELEC') return 'Energia';
  if (c.includes('AGUA') || c.includes('ÁGUA') || c.includes('WATER') || c === 'FIPAG') return 'Água';
  if (c === 'TV' || c.includes('TELEVIS')) return 'TV';
  return 'Telecom';
}

const DEFAULT_MOZ_PROVIDERS: BillProvider[] = [
  {
    id: 'credelec_edm',
    code: 'CREDELEC_EDM',
    name: 'Credelec EDM',
    category: 'Energia',
    reference_label: 'Número do Contador (11 dígitos)',
    reference_placeholder: 'Ex: 04123456789',
    fee_cents: 0,
  },
  {
    id: 'agua_fipag',
    code: 'FIPAG',
    name: 'Água FIPAG',
    category: 'Água',
    reference_label: 'Número de Contrato FIPAG',
    reference_placeholder: 'Ex: 10293847',
    fee_cents: 500,
  },
  {
    id: 'dstv_mz',
    code: 'DSTV',
    name: 'DStv',
    category: 'TV',
    reference_label: 'Número Smartcard DStv',
    reference_placeholder: 'Ex: 4132987654',
    fee_cents: 0,
  },
  {
    id: 'gotv_mz',
    code: 'GOTV',
    name: 'GOtv',
    category: 'TV',
    reference_label: 'Número IUC GOtv',
    reference_placeholder: 'Ex: 2019283746',
    fee_cents: 0,
  },
  {
    id: 'zap_mz',
    code: 'ZAP',
    name: 'Zap',
    category: 'TV',
    reference_label: 'Cartão Cliente Zap',
    reference_placeholder: 'Ex: 7091827364',
    fee_cents: 0,
  },
  {
    id: 'vodacom_mz',
    code: 'VODACOM',
    name: 'Vodacom',
    category: 'Telecom',
    reference_label: 'Telemóvel (9 dígitos)',
    reference_placeholder: 'Ex: 841234567',
    fee_cents: 0,
  },
  {
    id: 'movitel_mz',
    code: 'MOVITEL',
    name: 'Movitel',
    category: 'Telecom',
    reference_label: 'Telemóvel (9 dígitos)',
    reference_placeholder: 'Ex: 861234567',
    fee_cents: 0,
  },
  {
    id: 'tmcel_mz',
    code: 'TMCEL',
    name: 'TMcel',
    category: 'Telecom',
    reference_label: 'Telemóvel (9 dígitos)',
    reference_placeholder: 'Ex: 821234567',
    fee_cents: 0,
  },
];

const CATEGORY_ORDER: BillCategory[] = ['Energia', 'Água', 'TV', 'Telecom'];

export const PayBillDemoSection: React.FC = () => {
  const { token, balanceCents, hideBalance, toggleHideBalance, refreshProfile } = useAuth();

  const [providers, setProviders] = useState<BillProvider[]>(DEFAULT_MOZ_PROVIDERS);
  const [selectedCategory, setSelectedCategory] = useState<BillCategory>('Energia');
  const [selectedProvider, setSelectedProvider] = useState<BillProvider>(DEFAULT_MOZ_PROVIDERS[0]);

  const [referenceInput, setReferenceInput] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupData, setLookupData] = useState<LookupResult | null>(null);

  const [amountInput, setAmountInput] = useState<string>('500');
  const [paying, setPaying] = useState<boolean>(false);
  const [idempKey, setIdempKey] = useState<string>(() => generateIdempotencyKey('bill'));

  const [pinPolicy, setPinPolicy] = useState<TxPinPolicy | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState<boolean>(false);

  const [receipt, setReceipt] = useState<BillReceipt | null>(null);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProvidersAndPolicy = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };

    fetch(`${API_BASE_URL}/api/v1/security/tx-pin`, { headers })
      .then(async (r) => {
        if (r.ok) setPinPolicy(await r.json());
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/v1/bills/providers`, { headers })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const raw: any[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.providers)
          ? data.providers
          : [];
        if (raw.length === 0) return;
        const mapped: BillProvider[] = raw.map((p) => {
          const cat = normalizeCategory(p.category);
          return {
            id: String(p.id || p.code),
            code: String(p.code || p.id).toUpperCase(),
            name: String(p.name || p.title || p.code),
            category: cat,
            reference_label:
              p.reference_label ||
              (cat === 'Energia'
                ? 'Número do Contador'
                : cat === 'Água'
                ? 'Número de Contrato'
                : cat === 'TV'
                ? 'Número do Cartão / Smartcard'
                : 'Telemóvel (9 dígitos)'),
            reference_placeholder:
              p.reference_placeholder ||
              (cat === 'Telecom' ? 'Ex: 841234567' : 'Ex: 04123456789'),
            fee_cents: Number(p.fee_cents ?? 0) || 0,
            min_amount_cents: Number(p.min_amount_cents ?? 1000) || 1000,
          };
        });
        setProviders(mapped);
        setSelectedProvider(mapped[0]);
        setSelectedCategory(mapped[0].category);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    void loadProvidersAndPolicy();
  }, [loadProvidersAndPolicy]);

  const providersByCategory = useMemo(() => {
    return providers.filter((p) => p.category === selectedCategory);
  }, [providers, selectedCategory]);

  const handleSelectProvider = (prov: BillProvider) => {
    setSelectedProvider(prov);
    setLookupData(null);
    setReceipt(null);
    setErrorMsg(null);
    setIdempKey(generateIdempotencyKey('bill'));
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cleanRef =
      selectedProvider.category === 'Telecom'
        ? formatMozPhoneLocal(referenceInput)
        : referenceInput.trim();
    if (!cleanRef || cleanRef === '—') {
      setErrorMsg('Introduza o número de contador, contrato ou telemóvel.');
      return;
    }

    setLookupLoading(true);
    setErrorMsg(null);
    setLookupData(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/bills/lookup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider_id: selectedProvider.id,
          provider_code: selectedProvider.code,
          reference: cleanRef,
          account_number: cleanRef,
          meter_number: cleanRef,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível validar a referência.');
      }
      setLookupData({
        customer_name:
          data.customer_name || data.client_name || data.holder_name || 'Titular Verificado',
        reference: data.reference || cleanRef,
        fee_cents: Number(data.fee_cents ?? selectedProvider.fee_cents ?? 0) || 0,
        address_hint: data.address || data.tariff || undefined,
      });
      setIdempKey(generateIdempotencyKey('bill'));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao validar referência.');
    } finally {
      setLookupLoading(false);
    }
  };

  const amountCents = parseMTToCents(amountInput);
  const feeCents = lookupData?.fee_cents ?? selectedProvider.fee_cents ?? 0;
  const totalCents = amountCents > 0 ? amountCents + feeCents : 0;

  const executeBillPayment = async (pinValue: string) => {
    if (!token || !lookupData) return;
    setPaying(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/bills/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempKey,
        },
        body: JSON.stringify({
          provider_id: selectedProvider.id,
          provider_code: selectedProvider.code,
          reference: lookupData.reference,
          account_number: lookupData.reference,
          meter_number: lookupData.reference,
          customer_name: lookupData.customer_name,
          amount_cents: amountCents,
          pin: pinValue || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Falha ao processar pagamento do serviço.');
      }

      setPinModalOpen(false);
      setReceipt({
        payment_id: data.payment_id || data.id || data.transaction_id,
        provider_name: data.provider_name || selectedProvider.name,
        customer_name: data.customer_name || lookupData.customer_name,
        reference: data.reference || lookupData.reference,
        amount_cents: Number(data.amount_cents ?? amountCents),
        fee_cents: Number(data.fee_cents ?? feeCents),
        total_cents: Number(data.total_cents ?? totalCents),
        token:
          data.token ||
          data.generated_token ||
          data.credelec_token ||
          data.voucher_code ||
          undefined,
        fingerprint: data.fingerprint || data.tx_fingerprint || undefined,
        created_at: data.created_at || new Date().toISOString(),
      });
      await refreshProfile();
    } catch (err: unknown) {
      setPinModalOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao pagar serviço.');
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!lookupData) {
      setErrorMsg('Valide primeiro o número de contador, contrato ou telemóvel.');
      return;
    }
    if (amountCents <= 0) {
      setErrorMsg('Introduza um valor válido em MT.');
      return;
    }
    if (totalCents > balanceCents) {
      setErrorMsg('Saldo Kesh insuficiente para concluir este pagamento.');
      return;
    }

    const needsPin = amountCents > 150000 || Boolean(pinPolicy?.require_pin_normal);
    if (needsPin) {
      setPinModalOpen(true);
      return;
    }
    void executeBillPayment('');
  };

  const handleCopyToken = async (tok: string) => {
    try {
      await navigator.clipboard.writeText(tok);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // ignore
    }
  };

  const resetFlow = () => {
    setReceipt(null);
    setLookupData(null);
    setReferenceInput('');
    setErrorMsg(null);
    setIdempKey(generateIdempotencyKey('bill'));
  };

  const getCategoryIcon = (cat: BillCategory) => {
    if (cat === 'Energia') return Zap;
    if (cat === 'Água') return Droplets;
    if (cat === 'TV') return Tv;
    return Smartphone;
  };

  return (
    <div className="space-y-5">
      {/* Header with subtle "Ambiente de Demonstração" pill */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg ring-1 ring-amber-400/20">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-emerald-100 text-[10px] font-bold tracking-wide">
            <Zap className="w-3 h-3 text-amber-300" />
            <span>Ambiente de Demonstração</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
            Pagar Serviços &amp; Recargas
          </h2>
          <p className="text-xs text-emerald-100/85">
            Credelec EDM, Água FIPAG, DStv/GOtv/Zap e recargas móveis diretas com saldo Kesh.
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 bg-black/20 rounded-2xl px-4 py-2.5 border border-white/10 shrink-0">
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
      </div>

      {/* Step 3: Crisp Receipt */}
      {receipt ? (
        <div className="max-w-lg mx-auto kesh-surface rounded-3xl p-6 sm:p-7 space-y-5 animate-kesh-pop">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase">
              Pagamento Concluído • Ambiente de Demonstração
            </span>
            <h3 className="text-xl font-black text-slate-900">{receipt.provider_name}</h3>
            <p className="text-3xl font-black text-emerald-700 tabular-nums">
              {formatMT(receipt.total_cents)} <span className="text-base font-bold">MT</span>
            </p>
          </div>

          {receipt.token && (
            <div className="rounded-2xl bg-slate-950 text-white p-4 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 block">
                Código / Token de Recarga
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base sm:text-lg font-black tracking-wider text-emerald-300 tabular-nums break-all">
                  {receipt.token}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyToken(receipt.token!)}
                  className="shrink-0 min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedToken ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 text-xs sm:text-sm">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500">Titular</span>
              <span className="font-bold text-slate-900 text-right">{receipt.customer_name}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500">Referência</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {receipt.reference}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500">Valor Base</span>
              <span className="font-bold text-slate-800 tabular-nums">
                {formatMT(receipt.amount_cents)} MT
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500">Taxa de Serviço</span>
              <span className="font-bold text-slate-800 tabular-nums">
                {formatMT(receipt.fee_cents)} MT
              </span>
            </div>
            {receipt.fingerprint && (
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Comprovativo</span>
                <span className="font-mono text-[11px] text-emerald-700 truncate max-w-[200px]">
                  {receipt.fingerprint}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={resetFlow}
            className="w-full min-h-[46px] py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold transition"
          >
            Novo Pagamento
          </button>
        </div>
      ) : (
        <div className="kesh-surface rounded-3xl p-5 sm:p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Clean Category Filter Pills */}
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Categoria do Serviço
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORY_ORDER.map((cat) => {
                const Icon = getCategoryIcon(cat);
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      const first = providers.find((p) => p.category === cat);
                      if (first) handleSelectProvider(first);
                    }}
                    className={`min-h-[44px] px-3 py-2.5 rounded-2xl border text-xs font-extrabold flex items-center justify-center gap-2 transition ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                        : 'bg-slate-50 hover:bg-emerald-50/60 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Responsive Provider Cards without mobile overflow */}
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Fornecedor
            </span>
            <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-2.5">
              {providersByCategory.map((prov) => {
                const active = selectedProvider.id === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => handleSelectProvider(prov)}
                    className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition flex flex-col justify-between min-w-0 ${
                      active
                        ? 'bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate block">
                      {prov.name}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums mt-1 block">
                      {prov.fee_cents && prov.fee_cents > 0
                        ? `Taxa: ${formatMT(prov.fee_cents)} MT`
                        : 'Sem taxa adicional'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            {/* Step 1: Validate Reference */}
            <form onSubmit={handleLookup} className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Validar {selectedProvider.name}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {selectedProvider.reference_label}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={referenceInput}
                    onChange={(e) => {
                      setReferenceInput(e.target.value);
                      setLookupData(null);
                    }}
                    placeholder={selectedProvider.reference_placeholder}
                    className="flex-1 min-w-0 min-h-[46px] px-4 py-2.5 rounded-2xl bg-white border border-slate-300 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="min-h-[46px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 shrink-0"
                  >
                    <Search className="w-4 h-4 text-amber-300" />
                    <span>{lookupLoading ? 'A validar...' : 'Validar'}</span>
                  </button>
                </div>
              </div>

              {lookupData && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1 animate-kesh-pop">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{lookupData.customer_name}</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-emerald-700 tabular-nums">
                      {lookupData.reference}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800 tabular-nums">
                    Taxa de serviço: <strong>{formatMT(lookupData.fee_cents)} MT</strong>
                    {lookupData.address_hint ? ` • ${lookupData.address_hint}` : ''}
                  </p>
                </div>
              )}
            </form>

            {/* Step 2: Choose Amount & Pay */}
            <form onSubmit={handleConfirmStep2} className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                      lookupData
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    2
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Montante &amp; Confirmação
                  </span>
                </div>
                {lookupData && (
                  <button
                    type="button"
                    onClick={() => setLookupData(null)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3 h-3" /> Alterar
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[100, 250, 500, 1000, 2000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className={`min-h-[34px] px-3 py-1.5 rounded-full text-xs font-extrabold tabular-nums border transition ${
                      amountInput === String(preset)
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {preset} MT
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Valor a pagar (MT)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="Ex: 500"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-white border border-slate-300 font-black text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Valor do serviço</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {formatMT(amountCents)} MT
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Taxa</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {formatMT(feeCents)} MT
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-100 font-extrabold text-sm">
                  <span className="text-slate-900">Total a Pagar</span>
                  <span className="text-emerald-700 tabular-nums">{formatMT(totalCents)} MT</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={!lookupData || paying || amountCents <= 0}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-lg shadow-emerald-600/20 transition disabled:opacity-50"
              >
                {paying
                  ? 'A processar...'
                  : `Confirmar Pagamento • ${formatMT(totalCents)} MT`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4-Digit Security PIN Confirmation Modal */}
      <PinConfirmModal
        isOpen={pinModalOpen}
        title="Autorizar Pagamento de Serviço"
        recipient={`${selectedProvider.name} (${lookupData?.reference || ''})`}
        amountCents={totalCents}
        purpose={`Serviço ${selectedProvider.name} — ${lookupData?.customer_name || ''}`}
        pinType="TX"
        token={token}
        onConfirmed={(verifiedPin) => executeBillPayment(verifiedPin)}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  );
};
