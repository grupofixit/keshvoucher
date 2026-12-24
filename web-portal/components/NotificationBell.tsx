// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import {
  Bell,
  CheckCheck,
  ShieldCheck,
  ArrowDownLeft,
  ArrowUpRight,
  Info,
  CreditCard,
  Sparkles,
  RefreshCw,
  FileText,
} from 'lucide-react';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category?: string;
  is_read?: boolean;
  read?: boolean;
  created_at: string;
}

export type NotificationFilterCategory = 'ALL' | 'TRANSACTION' | 'SECURITY' | 'PROMO';

const FILTER_PILLS: { id: NotificationFilterCategory; label: string }[] = [
  { id: 'ALL', label: 'Todas' },
  { id: 'TRANSACTION', label: 'Transações' },
  { id: 'SECURITY', label: 'Segurança' },
  { id: 'PROMO', label: 'Promoções' },
];

function getRelativeTime(dateStr: string): string {
  if (!dateStr) return 'Agora';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 10) return 'Agora mesmo';
  if (diffSec < 60) return `há ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `há ${diffDay} d`;
  return date.toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short' });
}

function getCategoryStyle(category?: string) {
  const cat = (category || 'INFO').toUpperCase();
  if (cat === 'CARD_APPROVAL') {
    return {
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      icon: CreditCard,
      label: 'Pagamento a Cartão',
    };
  }
  if (cat.includes('CARD')) {
    return {
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      icon: CreditCard,
      label: 'Cartão Virtual',
    };
  }
  if (cat.includes('PROXIMITY') || cat.includes('NFC')) {
    return {
      bg: 'bg-teal-50 text-teal-700 border-teal-200/80',
      icon: Sparkles,
      label: 'NFC / Aproximação',
    };
  }
  if (cat.includes('HANDSHAKE')) {
    return {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      icon: ArrowDownLeft,
      label: 'Transferência',
    };
  }
  if (cat.includes('CREDIT') || cat.includes('IN') || cat.includes('DEPOSIT') || cat.includes('RECEIVE')) {
    return {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      icon: ArrowDownLeft,
      label: 'Entrada',
    };
  }
  if (cat.includes('DEBIT') || cat.includes('OUT') || cat.includes('PAY') || cat.includes('SEND')) {
    return {
      bg: 'bg-amber-50 text-amber-700 border-amber-200/80',
      icon: ArrowUpRight,
      label: 'Saída',
    };
  }
  if (cat.includes('TRANSACTION')) {
    return {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      icon: FileText,
      label: 'Transação',
    };
  }
  if (cat.includes('SEC') || cat.includes('AUTH') || cat.includes('VERIFY') || cat.includes('KYC')) {
    return {
      bg: 'bg-sky-50 text-sky-700 border-sky-200/80',
      icon: ShieldCheck,
      label: 'Segurança',
    };
  }
  if (cat.includes('UPGRADE') || cat.includes('PRO') || cat.includes('PROMO')) {
    return {
      bg: 'bg-purple-50 text-purple-700 border-purple-200/80',
      icon: Sparkles,
      label: 'Promoção',
    };
  }
  if (cat.includes('ERROR') || cat.includes('FAIL')) {
    return {
      bg: 'bg-rose-50 text-rose-700 border-rose-200/80',
      icon: Info,
      label: 'Alerta',
    };
  }
  return {
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: Info,
    label: 'Sistema',
  };
}

export const NotificationBell: React.FC = () => {
  const router = useRouter();
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<NotificationFilterCategory>('ALL');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTopNotifIdRef = useRef<string | null>(null);

  const normalizeRead = (n: NotificationItem) => Boolean(n.is_read ?? n.read);

  const fetchNotifications = useCallback(
    async (showSpinner = false, categoryOverride?: NotificationFilterCategory) => {
      if (!token) return;
      const activeCat = categoryOverride ?? selectedCategory;
      if (showSpinner) setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/notifications?category=${encodeURIComponent(activeCat)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        const list: NotificationItem[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.notifications)
          ? data.notifications
          : Array.isArray(data?.items)
          ? data.items
          : [];
        setItems(list);

        if (typeof data?.unread_count === 'number') {
          setUnreadCount(data.unread_count);
        } else if (activeCat === 'ALL') {
          setUnreadCount(list.filter((n) => !normalizeRead(n)).length);
        }

        // Quando chega uma nova notificação (ex.: Handshake/Crédito recebido), atualiza o saldo imediatamente no recetor
        if (activeCat === 'ALL' && list.length > 0) {
          const newest = list[0];
          const prevId = lastTopNotifIdRef.current;
          if (prevId !== null && newest.id !== prevId && !normalizeRead(newest)) {
            window.dispatchEvent(new Event('kesh:balance-sync'));
          }
          lastTopNotifIdRef.current = newest.id;
        }
      } catch {
        // Silencioso em background polling
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [token, selectedCategory]
  );

  // Polling a cada 8s (pausado quando a aba está em segundo plano) + atualização imediata após transações
  useEffect(() => {
    void fetchNotifications(false);
    const onRefresh = () => {
      void fetchNotifications(false);
    };
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void fetchNotifications(false);
      }
    };

    window.addEventListener('kesh:refresh-notifications', onRefresh);
    document.addEventListener('visibilitychange', onVisibility);

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchNotifications(false);
    }, 8000);

    return () => {
      window.removeEventListener('kesh:refresh-notifications', onRefresh);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [fetchNotifications]);

  // Fechar ao clicar fora ou pressionar Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleCategoryChange = (cat: NotificationFilterCategory) => {
    setSelectedCategory(cat);
    void fetchNotifications(true, cat);
  };

  const isMonetaryNotification = (item: NotificationItem): boolean => {
    const cat = (item.category || '').toUpperCase();
    const title = (item.title || '').toLowerCase();
    const msg = (item.message || '').toLowerCase();

    // Excluir notificações informativas/administrativas que não movimentam saldo
    if (
      cat.includes('KYC') ||
      cat.includes('VERIF') ||
      cat.includes('SEC') ||
      cat.includes('AUTH') ||
      cat === 'GROUP_CREATED' ||
      cat === 'GROUP_JOINED' ||
      cat === 'ESCROW_DISPUTE' ||
      title.includes('grupo criado') ||
      title.includes('novo membro') ||
      title.includes('cartão virtual emitido') ||
      title.includes('perfil kyc') ||
      title.includes('disputa') ||
      title.includes('upgrade') ||
      title.includes('bloqueio')
    ) {
      return false;
    }

    const hasMonetaryCat =
      cat === 'TRANSACTION' ||
      cat === 'TRANSACTION_SENT' ||
      cat === 'TRANSACTION_RECEIVED' ||
      cat === 'CREDIT' ||
      cat === 'DEBIT' ||
      cat === 'CARD_APPROVAL' ||
      cat === 'HANDSHAKE' ||
      cat === 'PROXIMITY' ||
      cat.startsWith('GROUP_') ||
      cat.startsWith('ESCROW_') ||
      cat === 'BILL_PAYMENT';

    return hasMonetaryCat && (msg.includes(' mt') || msg.includes('ksh-'));
  };

  const handleSelectNotification = async (item: NotificationItem) => {
    setOpen(false);
    void handleMarkRead(item);

    let targetId = `notif-${item.id}`;
    let payload: Record<string, any> = {
      id: targetId,
      amount_cents: 0,
      created_at: item.created_at,
      notification_title: item.title,
      notification_message: item.message,
      notification_category: item.category,
    };

    if (token && isMonetaryNotification(item)) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/wallet/transactions/detailed?limit=15`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const txList: any[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.transactions)
            ? data.transactions
            : [];
          if (txList.length > 0) {
            const fpMatch = item.message.match(/KSH-[A-F0-9]{8,}/i)?.[0]?.toUpperCase();
            const amtMatch = item.message.match(/(\d+(?:[.,]\d{1,2})?)\s*MT/i)?.[1];
            const parsedNotifCents = amtMatch
              ? Math.round(Number(amtMatch.replace(',', '.')) * 100)
              : null;
            const notifTs = new Date(item.created_at).getTime();

            let matched: any = null;
            if (fpMatch) {
              matched = txList.find(
                (tx) => (tx.fingerprint || tx.tx_fingerprint || '').toUpperCase() === fpMatch
              );
            }
            if (!matched && parsedNotifCents && parsedNotifCents > 0) {
              let minDiff = 15000;
              for (const tx of txList) {
                const txTs = new Date(tx.created_at).getTime();
                const diff = Math.abs(txTs - notifTs);
                if (!Number.isNaN(diff) && diff < minDiff && tx.amount_cents === parsedNotifCents) {
                  minDiff = diff;
                  matched = tx;
                }
              }
            }
            if (matched) {
              targetId = matched.id;
              payload = {
                ...matched,
                notification_title: item.title,
                notification_message: item.message,
                notification_category: item.category,
              };
            }
          }
        }
      } catch {
        // Fallback para vista de notificação
      }
    }

    try {
      sessionStorage.setItem(`kesh_tx_view_${targetId}`, JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
    router.push(`/transactions/${encodeURIComponent(targetId)}`);
  };

  const handleMarkRead = async (item: NotificationItem) => {
    if (!token || normalizeRead(item)) return;
    // Optimistic update
    setItems((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, is_read: true, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await fetch(`${API_BASE_URL}/api/v1/notifications/${item.id}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      void fetchNotifications(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!token || markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/notifications/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, is_read: true, read: true })));
        setUnreadCount(0);
      }
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void fetchNotifications(true);
        }}
        className={`relative p-2 rounded-xl border transition-all flex items-center justify-center ${
          open
            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm'
            : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-600 hover:text-slate-900'
        }`}
        title="Notificações KeshVoucher"
        aria-label="Notificações"
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'animate-pulse text-slate-900' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-md ring-2 ring-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-[340px] sm:w-[390px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl shadow-slate-900/15 overflow-hidden z-50">
          {/* Header + Category Filter Pills */}
          <div className="px-4 pt-3 pb-2.5 border-b border-slate-100 bg-slate-50/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Notificações
                </h3>
                {unreadCount > 0 && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white">
                    {unreadCount} {unreadCount === 1 ? 'nova' : 'novas'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void fetchNotifications(true)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
                  title="Atualizar"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll || unreadCount === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Marcar todas
                </button>
              </div>
            </div>

            {/* Compact Category Filter Pills */}
            <div
              role="tablist"
              aria-label="Filtrar notificações por categoria"
              className="flex items-center gap-1 overflow-x-auto pb-0.5"
            >
              {FILTER_PILLS.map((pill) => {
                const active = selectedCategory === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleCategoryChange(pill.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="py-10 px-6 text-center">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">Tudo em dia por aqui</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Receberá alertas de pagamentos, segurança e verificações em tempo real.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isRead = normalizeRead(item);
                const style = getCategoryStyle(item.category);
                const CatIcon = style.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleSelectNotification(item)}
                    className={`w-full text-left px-4 py-3.5 transition flex items-start gap-3 ${
                      isRead
                        ? 'bg-white hover:bg-slate-50/80'
                        : 'bg-emerald-50/40 hover:bg-emerald-50/70'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${style.bg}`}
                    >
                      <CatIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            isRead ? 'font-semibold text-slate-700' : 'font-extrabold text-slate-900'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!isRead && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5 line-clamp-2">
                        {item.message}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${style.bg}`}
                        >
                          {style.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {getRelativeTime(item.created_at)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
