// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthContext';
import {
  API_BASE_URL,
  formatMT,
  formatKeshIdDigits,
  formatMozPhoneLocal,
  formatUserHandle,
  maskFullName,
} from '../lib/api';
import {
  Eye,
  EyeOff,
  Copy,
  Check,
  ArrowDownCircle,
  Send,
  Wifi,
  CreditCard,
  Wallet,
  Zap,
  Sparkles,
  Plus,
  Ticket,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

export interface HomeDashboardSectionProps {
  onNavigate: (tab: any, presetRecipient?: string) => void;
}

interface QuickRecipient {
  key: string;
  identifier: string;
  displayName: string;
  initials: string;
  subLabel: string;
  isFavorite?: boolean;
}

interface PocketPreviewItem {
  id?: string;
  serial_number: string;
  voucher_type?: string;
  remaining_amount_cents: number;
  initial_amount_cents?: number;
  status: string;
  expires_at?: string;
  expiring_soon?: boolean;
}

interface RecentTransactionItem {
  id: string;
  tx_type?: string;
  direction?: string;
  counterparty?: string;
  counterparty_name?: string;
  counterparty_role?: string;
  purpose?: string;
  amount_cents: number;
  fee_cents?: number;
  channel?: string;
  fingerprint?: string;
  tx_fingerprint?: string;
  created_at: string;
}

const HIDE_BALANCE_KEY = 'kesh_hide_balance';
const HIDE_BALANCE_EVENT = 'kesh:hide-balance-changed';

function isNonPersonalRole(role?: string): boolean {
  const r = (role || '').toUpperCase().trim();
  return (
    r === 'AGENT' ||
    r === 'AGENT_POS' ||
    r === 'MERCHANT' ||
    r === 'MERCHANT_ADMIN' ||
    r === 'SYSTEM_ESCROW' ||
    r === 'SYSTEM_REVENUE' ||
    r === 'PROMO_ISSUER' ||
    r === 'BUSINESS' ||
    r === 'VERIFIED_BUSINESS' ||
    r === 'ENTERPRISE'
  );
}

function isExpiringWithin7Days(expiresAt?: string, flag?: boolean): boolean {
  if (flag === true) return true;
  if (!expiresAt) return false;
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return false;
  const diffMs = expMs - Date.now();
  return diffMs > 0 && diffMs <= 7 * 24 * 60 * 60 * 1000;
}

function computeInitials(name: string): string {
  const parts = name.replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatCounterparty(name?: string, role?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'Conta Kesh';
  if (isNonPersonalRole(role) || (role || '').toUpperCase() === 'SUPER_ADMIN') {
    return clean;
  }
  return maskFullName(clean);
}

export const HomeDashboardSection: React.FC<HomeDashboardSectionProps> = ({ onNavigate }) => {
  const router = useRouter();
  const { user, token, balanceCents } = useAuth();

  const [hideBalance, setHideBalance] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<'id' | 'handle' | null>(null);

  // Arcade discrete banner state
  const [availableSpins, setAvailableSpins] = useState<number>(0);

  // Quick Send state
  const [quickRecipients, setQuickRecipients] = useState<QuickRecipient[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState<boolean>(true);

  // Pocket preview state
  const [activeVouchers, setActiveVouchers] = useState<PocketPreviewItem[]>([]);
  const [loadingPocket, setLoadingPocket] = useState<boolean>(true);

  // Recent transactions state
  const [recentTxs, setRecentTxs] = useState<RecentTransactionItem[]>([]);
  const [loadingTxs, setLoadingTxs] = useState<boolean>(true);
  const [txError, setTxError] = useState<boolean>(false);

  // Sync balance privacy from localStorage & custom event
  useEffect(() => {
    try {
      setHideBalance(localStorage.getItem(HIDE_BALANCE_KEY) === '1');
    } catch {
      // ignore storage errors
    }

    const handleSync = (evt: Event) => {
      const custom = evt as CustomEvent<{ hidden?: boolean }>;
      if (typeof custom.detail?.hidden === 'boolean') {
        setHideBalance(custom.detail.hidden);
      } else {
        try {
          setHideBalance(localStorage.getItem(HIDE_BALANCE_KEY) === '1');
        } catch {
          // ignore
        }
      }
    };

    const handleStorage = (evt: StorageEvent) => {
      if (evt.key === HIDE_BALANCE_KEY) {
        setHideBalance(evt.newValue === '1');
      }
    };

    window.addEventListener(HIDE_BALANCE_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(HIDE_BALANCE_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleHideBalance = () => {
    setHideBalance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_BALANCE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(HIDE_BALANCE_EVENT, { detail: { hidden: next } }));
      }
      return next;
    });
  };

  const loadDashboardData = useCallback(async () => {
    if (!token) return;
    const authHeaders = { Authorization: `Bearer ${token}` };

    // 1. Arcade spins (discrete banner only when > 0)
    const phoneQuery = user?.phone_number ? `?phone=${encodeURIComponent(user.phone_number)}` : '';
    fetch(`${API_BASE_URL}/api/v1/arcade/status${phoneQuery}`, { headers: authHeaders })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const spins =
          Number(
            data?.total_spins_available ??
              data?.available_spins ??
              data?.spins_available ??
              data?.daily_spins_remaining ??
              0
          ) || 0;
        setAvailableSpins(spins > 0 ? spins : 0);
      })
      .catch(() => setAvailableSpins(0));

    // 2. Quick Send: recent personal CONSUMER recipients + favorite contacts
    setLoadingRecipients(true);
    Promise.allSettled([
      fetch(`${API_BASE_URL}/api/v1/wallet/recent-recipients`, { headers: authHeaders }),
      fetch(`${API_BASE_URL}/api/v1/contacts`, { headers: authHeaders }),
    ])
      .then(async ([recRes, contRes]) => {
        const merged: QuickRecipient[] = [];
        const seen = new Set<string>();

        const pushRecipient = (raw: any, fromContact: boolean) => {
          if (!raw || merged.length >= 6) return;
          const role = raw.role || raw.owner_type || raw.counterparty_role || 'CONSUMER';
          // Strictly exclude Agents & Merchants from Quick Send
          if (!fromContact && isNonPersonalRole(role)) return;
          if (fromContact && isNonPersonalRole(role)) return;

          const idDigits = formatKeshIdDigits(raw.kesh_id);
          const localPhone = formatMozPhoneLocal(raw.phone_number || raw.phone);
          const handle = formatUserHandle(raw.username, raw.kesh_id, raw.phone_number || raw.phone);

          const rawIdent = (raw.identifier || raw.contact_identifier || '').trim();
          const identifier =
            rawIdent && !rawIdent.toUpperCase().startsWith('KSH-')
              ? rawIdent
              : raw.username && !/^\+?258\d{9}$/.test(raw.username) && !/^8\d{8}$/.test(raw.username)
              ? `@${String(raw.username).replace(/^@/, '')}`
              : idDigits !== '—'
              ? idDigits
              : localPhone !== '—'
              ? localPhone
              : '';

          if (!identifier) return;

          const dedupKeys = [
            raw.user_id,
            raw.contact_user_id,
            idDigits !== '—' ? idDigits : '',
            localPhone !== '—' ? localPhone : '',
            identifier.toLowerCase(),
          ].filter(Boolean);

          if (dedupKeys.some((k) => seen.has(String(k)))) return;
          dedupKeys.forEach((k) => seen.add(String(k)));

          const nickname = (raw.nickname || raw.alias || '').trim();
          const rawName = (raw.full_name || raw.name || raw.display_name || '').trim();
          const displayName = nickname || (rawName ? maskFullName(rawName) : handle);
          const subLabel = idDigits !== '—' ? idDigits : handle;

          merged.push({
            key: `${identifier}-${merged.length}`,
            identifier,
            displayName,
            initials: computeInitials(nickname || rawName || handle),
            subLabel,
            isFavorite: Boolean(raw.is_favorite),
          });
        };

        let recentList: any[] = [];
        if (recRes.status === 'fulfilled' && recRes.value.ok) {
          const d = await recRes.value.json().catch(() => []);
          recentList = Array.isArray(d) ? d : Array.isArray(d?.recipients) ? d.recipients : [];
        }

        let contactsList: any[] = [];
        if (contRes.status === 'fulfilled' && contRes.value.ok) {
          const d = await contRes.value.json().catch(() => []);
          contactsList = Array.isArray(d) ? d : Array.isArray(d?.contacts) ? d.contacts : [];
        }

        // Favorites first if marked, then recent personal recipients, then remaining contacts up to 6
        contactsList.filter((c) => c?.is_favorite).forEach((c) => pushRecipient(c, true));
        recentList.forEach((r) => pushRecipient(r, false));
        contactsList.filter((c) => !c?.is_favorite).forEach((c) => pushRecipient(c, true));

        setQuickRecipients(merged.slice(0, 6));
      })
      .finally(() => setLoadingRecipients(false));

    // 3. Active KeshPins preview (up to 3)
    setLoadingPocket(true);
    fetch(`${API_BASE_URL}/api/v1/vouchers/pocket`, { headers: authHeaders })
      .then(async (res) => {
        if (!res.ok) {
          setActiveVouchers([]);
          return;
        }
        const data = await res.json();
        const rawList: PocketPreviewItem[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.vouchers)
          ? data.vouchers
          : Array.isArray(data?.active)
          ? data.active
          : Array.isArray(data?.items)
          ? data.items
          : [];
        const actives = rawList
          .filter((v) => (v.status || '').toUpperCase() === 'ACTIVE')
          .slice(0, 3);
        setActiveVouchers(actives);
      })
      .catch(() => setActiveVouchers([]))
      .finally(() => setLoadingPocket(false));

    // 4. Latest 5 transactions
    setLoadingTxs(true);
    setTxError(false);
    fetch(`${API_BASE_URL}/api/v1/wallet/transactions/detailed?limit=5`, { headers: authHeaders })
      .then(async (res) => {
        if (!res.ok) throw new Error('failed');
        const data = await res.json();
        const list: RecentTransactionItem[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.transactions)
          ? data.transactions
          : [];
        setRecentTxs(list.slice(0, 5));
      })
      .catch(() => {
        setTxError(true);
        setRecentTxs([]);
      })
      .finally(() => setLoadingTxs(false));
  }, [token, user?.phone_number]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const keshIdDigits = formatKeshIdDigits(user?.kesh_id);
  const userHandle = formatUserHandle(user?.username, user?.kesh_id, user?.phone_number);

  const copyValue = async (val: string, field: 'id' | 'handle') => {
    if (!val || val === '—') return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSelectQuickRecipient = (identifier: string) => {
    try {
      sessionStorage.setItem('kesh_prefill_recipient', identifier);
    } catch {
      // ignore storage errors
    }
    onNavigate('storepay', identifier);
  };

  const handleOpenNfc = () => {
    try {
      sessionStorage.setItem('kesh_prefill_pay_method', 'radar');
    } catch {
      // ignore
    }
    onNavigate('storepay');
  };

  const handleOpenTransaction = (tx: RecentTransactionItem) => {
    try {
      sessionStorage.setItem(`kesh_tx_view_${tx.id}`, JSON.stringify(tx));
    } catch {
      // ignore
    }
    router.push(`/transactions/${encodeURIComponent(tx.id)}`);
  };

  const quickActions = [
    { label: 'Depositar', icon: ArrowDownCircle, onClick: () => onNavigate('cashin'), primary: true },
    { label: 'Transferir', icon: Send, onClick: () => onNavigate('storepay'), primary: false },
    { label: 'NFC', icon: Wifi, onClick: handleOpenNfc, primary: false },
    { label: 'Cartão', icon: CreditCard, onClick: () => onNavigate('card'), primary: false },
    { label: 'My Pocket', icon: Wallet, onClick: () => onNavigate('pocket'), primary: false },
    { label: 'Serviços', icon: Zap, onClick: () => onNavigate('bills'), primary: false },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Balance & Quick Actions Hero Card */}
      <section
        aria-label="Saldo e ações rápidas"
        className="kesh-card-gradient rounded-3xl p-5 sm:p-7 text-white shadow-xl shadow-slate-950/15 ring-1 ring-amber-400/20 relative overflow-hidden"
      >
        <div className="absolute -right-16 -top-16 w-60 h-60 rounded-full bg-amber-400/15 pointer-events-none blur-3xl" />
        <div className="absolute left-1/3 -bottom-24 w-72 h-72 rounded-full bg-emerald-400/10 pointer-events-none blur-3xl" />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            {/* Balance + Eye toggle */}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-100/75 block">
                Saldo Kesh
              </span>
              <div className="flex items-center gap-3 mt-1">
                <div className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums">
                  {hideBalance ? (
                    <span aria-label="Saldo oculto">••••••</span>
                  ) : (
                    <>
                      {formatMT(balanceCents)}{' '}
                      <span className="text-lg sm:text-xl font-extrabold text-amber-300">MT</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleHideBalance}
                  aria-label={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
                  title={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-emerald-100 hover:text-white transition"
                >
                  {hideBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Copyable 6-digit ID Mãe + @handle */}
            <div className="flex flex-wrap items-center gap-2">
              {keshIdDigits !== '—' && (
                <button
                  type="button"
                  onClick={() => copyValue(keshIdDigits, 'id')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/35 hover:bg-slate-950/50 border border-white/15 text-xs font-mono font-bold text-emerald-50 tabular-nums transition"
                  title="Copiar ID Mãe de 6 dígitos"
                >
                  <span className="text-emerald-200/80 font-sans font-semibold">ID Mãe:</span>
                  <span>{keshIdDigits}</span>
                  {copiedField === 'id' ? (
                    <Check className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-emerald-200/80" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => copyValue(userHandle, 'handle')}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-mono font-bold text-amber-200 tabular-nums transition"
                title="Copiar @handle"
              >
                <span>{userHandle}</span>
                {copiedField === 'handle' ? (
                  <Check className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-amber-200/80" />
                )}
              </button>
            </div>
          </div>

          {/* 6 Crisp Quick Action Buttons */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className={`min-h-[68px] px-2.5 py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 transition active:scale-95 border ${
                    act.primary
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-300/60 shadow-lg shadow-emerald-950/25'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${act.primary ? 'text-slate-950' : 'text-amber-300'}`}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-extrabold tracking-tight whitespace-nowrap">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Discrete Kesh Arcade Banner (ONLY when available spins > 0) */}
      {availableSpins > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-emerald-50/70 to-amber-50 border border-amber-200/90 px-4 py-3 flex items-center justify-between gap-3 shadow-sm animate-kesh-pop">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-700 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
              Tem{' '}
              <span className="font-black text-emerald-700 tabular-nums">{availableSpins}</span>{' '}
              {availableSpins === 1 ? 'giro grátis' : 'giros grátis'} no Kesh Arcade
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('arcade')}
            className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition shadow-sm"
          >
            <span>Jogar</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Middle Grid: Quick Send + Active KeshPins Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 3. Enviar Rápido (Quick Send — Personal Consumers & Favorites only) */}
        <section className="kesh-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Enviar Rápido</h2>
              <p className="text-[11px] text-slate-500">
                Contactos favoritos e últimos destinatários pessoais
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contacts')}
              className="text-xs font-extrabold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-0.5 transition"
            >
              <span>Contactos</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-start gap-3 overflow-x-auto pb-1 hide-scrollbar">
            {loadingRecipients ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1.5 w-16 shrink-0 animate-pulse">
                  <div className="w-12 h-12 rounded-full bg-slate-200" />
                  <div className="w-12 h-2.5 rounded bg-slate-200" />
                </div>
              ))
            ) : (
              <>
                {quickRecipients.map((rec) => (
                  <button
                    key={rec.key}
                    type="button"
                    onClick={() => handleSelectQuickRecipient(rec.identifier)}
                    className="group flex flex-col items-center gap-1.5 w-[68px] shrink-0 text-center focus:outline-none"
                    title={`Enviar para ${rec.displayName} (${rec.identifier})`}
                  >
                    <div className="relative w-12 h-12 rounded-full bg-emerald-50 group-hover:bg-emerald-600 border border-emerald-200 group-hover:border-emerald-600 text-emerald-800 group-hover:text-white font-black text-xs flex items-center justify-center transition shadow-sm">
                      <span>{rec.initials}</span>
                      {rec.isFavorite && (
                        <span
                          className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-white"
                          aria-label="Favorito"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 truncate w-full leading-tight">
                      {rec.displayName}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums truncate w-full leading-none">
                      {rec.subLabel}
                    </span>
                  </button>
                ))}

                {/* + Contacto Button */}
                <button
                  type="button"
                  onClick={() => onNavigate('contacts')}
                  className="group flex flex-col items-center gap-1.5 w-[68px] shrink-0 text-center"
                >
                  <div className="w-12 h-12 rounded-full border-2 border-dashed border-slate-300 group-hover:border-emerald-500 bg-slate-50 group-hover:bg-emerald-50 text-slate-500 group-hover:text-emerald-700 flex items-center justify-center transition">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-600 group-hover:text-emerald-700 leading-tight">
                    + Contacto
                  </span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* 4. Meus KeshPins Ativos (Preview) */}
        <section className="kesh-surface p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">Meus KeshPins Ativos</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pocket')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-extrabold transition"
            >
              Ver Pocket
            </button>
          </div>

          {loadingPocket ? (
            <div className="space-y-2">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : activeVouchers.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-4 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                Ainda não tem KeshPins ativos no seu Pocket.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('cashin')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Gerar KeshPin</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {activeVouchers.map((v) => {
                const expiring = isExpiringWithin7Days(v.expires_at, v.expiring_soon);
                const amount = v.remaining_amount_cents ?? v.initial_amount_cents ?? 0;
                return (
                  <div
                    key={v.serial_number}
                    onClick={() => onNavigate('pocket')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onNavigate('pocket');
                    }}
                    className="kesh-voucher-ticket px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:border-emerald-500 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                          {hideBalance ? 'KSH-••••-••••••' : v.serial_number}
                        </span>
                        {expiring && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-extrabold">
                            <AlertTriangle className="w-3 h-3" />
                            Expira em breve
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-black text-emerald-700 tabular-nums shrink-0">
                      {hideBalance ? '•••• MT' : `${formatMT(amount)} MT`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 5. Últimas Transações */}
      <section className="kesh-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Últimas Transações</h2>
            <p className="text-[11px] text-slate-500">Toque numa operação para ver o recibo SHA-256</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-extrabold inline-flex items-center gap-1 transition"
          >
            <span>Ver tudo</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loadingTxs ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : txError ? (
          <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-4 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-rose-800">
              Não foi possível carregar o extrato recente.
            </span>
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-extrabold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Tentar de novo</span>
            </button>
          </div>
        ) : recentTxs.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-500">
              Ainda não existem movimentos registados na sua carteira.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('cashin')}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
            >
              Depositar
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTxs.map((tx) => {
              const dir = (tx.direction || tx.tx_type || '').toUpperCase();
              const isIncoming = dir === 'IN' || dir === 'CREDIT' || dir === 'DEPOSIT' || dir === 'RECEIVE';
              const counterparty = formatCounterparty(
                tx.counterparty || tx.counterparty_name,
                tx.counterparty_role
              );
              const dateLabel = tx.created_at
                ? new Date(tx.created_at).toLocaleString('pt-MZ', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => handleOpenTransaction(tx)}
                  className="w-full py-3 px-2 -mx-2 rounded-2xl hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isIncoming
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                          : 'bg-slate-100 text-slate-700 border border-slate-200/70'
                      }`}
                    >
                      {isIncoming ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {counterparty}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {tx.purpose || 'Movimento Kesh'}
                        {dateLabel ? ` • ${dateLabel}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-black tabular-nums ${
                        isIncoming ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {hideBalance
                        ? '•••• MT'
                        : `${isIncoming ? '+' : '-'}${formatMT(Math.abs(tx.amount_cents || 0))} MT`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
