// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT, generateIdempotencyKey } from '../lib/api';
import {
  Wallet,
  Ticket,
  Gift,
  Tag,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Copy,
  Check,
  RefreshCw,
  Plus,
  Clock,
  X,
} from 'lucide-react';

export interface MyPocketSectionProps {
  onNavigate?: (tab: any) => void;
}

type PocketStatusTab = 'ACTIVE' | 'USED' | 'EXPIRED';
type PocketTypeFilter = 'ALL' | 'KESHPIN' | 'GIFT' | 'TICKET' | 'COUPON';

interface PocketVoucher {
  id?: string;
  serial_number: string;
  masked_pin?: string;
  voucher_type: string;
  initial_amount_cents: number;
  remaining_amount_cents: number;
  status: string;
  expires_at?: string;
  redeemed_at?: string;
  created_at?: string;
  expiring_soon?: boolean;
  hot_cancel_requested?: boolean;
  metadata?: Record<string, any>;
}

function isExpiringSoon(v: PocketVoucher): boolean {
  if (v.expiring_soon === true) return true;
  if ((v.status || '').toUpperCase() !== 'ACTIVE' || !v.expires_at) return false;
  const expMs = new Date(v.expires_at).getTime();
  if (Number.isNaN(expMs)) return false;
  const diff = expMs - Date.now();
  return diff > 0 && diff <= 7 * 24 * 60 * 60 * 1000;
}

function classifyStatusTab(status?: string): PocketStatusTab {
  const s = (status || '').toUpperCase();
  if (s === 'ACTIVE' || s === 'FROZEN') return 'ACTIVE';
  if (s === 'EXPIRED' || s === 'CANCELLED') return 'EXPIRED';
  return 'USED';
}

function matchesTypeFilter(voucherType: string, filter: PocketTypeFilter): boolean {
  if (filter === 'ALL') return true;
  const t = (voucherType || '').toUpperCase();
  if (filter === 'GIFT') return t === 'GIFT_CARD' || t === 'GIFT';
  if (filter === 'TICKET') return t === 'EVENT_TICKET' || t === 'TICKET';
  if (filter === 'COUPON') return t === 'COUPON';
  return t === 'STANDARD_KESH' || t === 'BET_PAYOUT' || t === 'PROMO_REWARD' || t === 'KESHPIN';
}

function getTypeLabel(voucherType?: string): string {
  const t = (voucherType || '').toUpperCase();
  if (t === 'GIFT_CARD' || t === 'GIFT') return 'Gift Voucher';
  if (t === 'EVENT_TICKET' || t === 'TICKET') return 'Ticket';
  if (t === 'COUPON') return 'Cupão';
  if (t === 'PROMO_REWARD') return 'Bónus Kesh';
  if (t === 'BET_PAYOUT') return 'Prémio KeshPin';
  return 'KeshPin';
}

function isTicketOrCoupon(voucherType?: string): boolean {
  const t = (voucherType || '').toUpperCase();
  return t === 'EVENT_TICKET' || t === 'TICKET' || t === 'COUPON';
}

function maskSerial(serial: string): string {
  if (!serial) return 'KSH-••••-••••••';
  const parts = serial.split('-');
  if (parts.length >= 3) {
    return `${parts[0]}-••••-••${parts[parts.length - 1].slice(-2)}`;
  }
  return 'KSH-••••-••••••';
}

export const MyPocketSection: React.FC<MyPocketSectionProps> = ({ onNavigate }) => {
  const { token } = useAuth();

  const [vouchers, setVouchers] = useState<PocketVoucher[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [statusTab, setStatusTab] = useState<PocketStatusTab>('ACTIVE');
  const [typeFilter, setTypeFilter] = useState<PocketTypeFilter>('ALL');
  const [privacyHidden, setPrivacyHidden] = useState<boolean>(false);
  const [copiedSerial, setCopiedSerial] = useState<string | null>(null);

  const [actionLoadingSerial, setActionLoadingSerial] = useState<string | null>(null);
  const [hotCancelModalSerial, setHotCancelModalSerial] = useState<string | null>(null);
  const [hotCancelReason, setHotCancelReason] = useState<string>('KeshPin perdido ou extraviado');

  const loadPocket = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/pocket`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar o My Pocket.');
      }

      let list: PocketVoucher[] = [];
      if (Array.isArray(data)) {
        list = data;
      } else if (Array.isArray(data?.vouchers)) {
        list = data.vouchers;
      } else if (Array.isArray(data?.items)) {
        list = data.items;
      } else {
        const active = Array.isArray(data?.active) ? data.active : [];
        const used = Array.isArray(data?.used) ? data.used : [];
        const expired = Array.isArray(data?.expired) ? data.expired : [];
        list = [...active, ...used, ...expired];
      }

      setVouchers(list);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar My Pocket.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadPocket();
  }, [loadPocket]);

  const counts = useMemo(() => {
    const res = { ACTIVE: 0, USED: 0, EXPIRED: 0 };
    vouchers.forEach((v) => {
      res[classifyStatusTab(v.status)] += 1;
    });
    return res;
  }, [vouchers]);

  const filteredVouchers = useMemo(() => {
    return vouchers.filter(
      (v) => classifyStatusTab(v.status) === statusTab && matchesTypeFilter(v.voucher_type, typeFilter)
    );
  }, [vouchers, statusTab, typeFilter]);

  const handleCopySerial = async (serial: string) => {
    try {
      await navigator.clipboard.writeText(serial);
      setCopiedSerial(serial);
      setTimeout(() => setCopiedSerial(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleMarkUsed = async (serial: string) => {
    if (!token) return;
    setActionLoadingSerial(serial);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/vouchers/${encodeURIComponent(serial)}/mark-used`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('pocket_used'),
          },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível marcar como usado.');
      }
      setFeedbackMsg(data?.message || `${serial} marcado como usado.`);
      await loadPocket();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao marcar item como usado.');
    } finally {
      setActionLoadingSerial(null);
    }
  };

  const handleSubmitHotCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !hotCancelModalSerial) return;
    const serial = hotCancelModalSerial;
    setActionLoadingSerial(serial);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/vouchers/${encodeURIComponent(serial)}/hot-cancel-request`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('hotcancel_req'),
          },
          body: JSON.stringify({
            reason: hotCancelReason.trim() || 'KeshPin perdido ou extraviado',
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível enviar pedido de bloqueio.');
      }
      setHotCancelModalSerial(null);
      setFeedbackMsg(
        data?.message || `Pedido de bloqueio submetido para ${serial} (Maker-Checker).`
      );
      await loadPocket();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao pedir bloqueio.');
    } finally {
      setActionLoadingSerial(null);
    }
  };

  const statusTabs: { id: PocketStatusTab; label: string; count: number }[] = [
    { id: 'ACTIVE', label: 'Ativos', count: counts.ACTIVE },
    { id: 'USED', label: 'Usados', count: counts.USED },
    { id: 'EXPIRED', label: 'Expirados', count: counts.EXPIRED },
  ];

  const typePills: { id: PocketTypeFilter; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'ALL', label: 'Todos', icon: Wallet },
    { id: 'KESHPIN', label: 'KeshPin', icon: Ticket },
    { id: 'GIFT', label: 'Gift', icon: Gift },
    { id: 'TICKET', label: 'Tickets', icon: Ticket },
    { id: 'COUPON', label: 'Cupões', icon: Tag },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">My Pocket</h2>
            <p className="text-xs text-emerald-100/85">
              Os seus KeshPins, Gift Vouchers, Tickets e Cupões num só cofre privado.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPrivacyHidden((p) => !p)}
            aria-label={privacyHidden ? 'Mostrar valores e séries' : 'Ocultar valores e séries'}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold text-white inline-flex items-center gap-1.5 transition"
          >
            {privacyHidden ? <Eye className="w-4 h-4 text-amber-300" /> : <EyeOff className="w-4 h-4" />}
            <span>{privacyHidden ? 'Mostrar' : 'Ocultar'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadPocket()}
            disabled={loading}
            aria-label="Atualizar My Pocket"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Card */}
      <div className="kesh-surface overflow-hidden">
        {/* Status Tabs */}
        <div className="flex border-b border-slate-100 bg-slate-50/70">
          {statusTabs.map((tab) => {
            const active = statusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`flex-1 py-3.5 px-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
                  active
                    ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                    active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Type Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
            {typePills.map((pill) => {
              const Icon = pill.icon;
              const active = typeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTypeFilter(pill.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 border transition ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-50 hover:bg-emerald-50/70 text-slate-600 border-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {feedbackMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 animate-kesh-pop">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-kesh-pop">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Vouchers Grid / Empty State */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredVouchers.length === 0 ? (
            <div className="rounded-3xl bg-slate-50/80 border border-dashed border-slate-200 py-12 px-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center mx-auto">
                <Ticket className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Ainda não tem vouchers nesta secção
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Gere um KeshPin a partir do seu saldo para guardar no My Pocket ou enviar a qualquer pessoa.
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('cashin')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Gerar KeshPin</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredVouchers.map((v) => {
                const expiring = isExpiringSoon(v);
                const isActive = (v.status || '').toUpperCase() === 'ACTIVE';
                const canMarkUsed = isActive && isTicketOrCoupon(v.voucher_type);
                const canHotCancel = isActive && !isTicketOrCoupon(v.voucher_type);
                const amountCents =
                  statusTab === 'ACTIVE'
                    ? v.remaining_amount_cents ?? v.initial_amount_cents
                    : v.initial_amount_cents ?? v.remaining_amount_cents;
                const isBusy = actionLoadingSerial === v.serial_number;

                return (
                  <div
                    key={v.serial_number}
                    className="kesh-voucher-ticket p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider">
                          {getTypeLabel(v.voucher_type)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {expiring && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                              <AlertTriangle className="w-3 h-3" />
                              Expira em breve
                            </span>
                          )}
                          {v.status === 'FROZEN' && (
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold">
                              Congelado
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between gap-3">
                        <div className="text-2xl font-black text-slate-900 tabular-nums">
                          {privacyHidden ? (
                            '•••• MT'
                          ) : (
                            <>
                              {formatMT(amountCents || 0)}{' '}
                              <span className="text-sm font-extrabold text-emerald-700">MT</span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopySerial(v.serial_number)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-mono text-xs font-bold tabular-nums transition"
                          title="Copiar número de série"
                        >
                          <span>{privacyHidden ? maskSerial(v.serial_number) : v.serial_number}</span>
                          {copiedSerial === v.serial_number ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        {v.masked_pin && (
                          <span className="font-mono tabular-nums">
                            {privacyHidden ? '****-****-****-••••' : v.masked_pin}
                          </span>
                        )}
                        {v.expires_at && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            Validade: {new Date(v.expires_at).toLocaleDateString('pt-MZ')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    {(canMarkUsed || canHotCancel) && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        {canMarkUsed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkUsed(v.serial_number)}
                            className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'A guardar...' : 'Marcar Usado'}</span>
                          </button>
                        )}

                        {canHotCancel && (
                          <button
                            type="button"
                            disabled={isBusy || Boolean(v.hot_cancel_requested)}
                            onClick={() => {
                              setHotCancelReason('KeshPin perdido ou extraviado');
                              setHotCancelModalSerial(v.serial_number);
                            }}
                            className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>
                              {v.hot_cancel_requested ? 'Bloqueio Pendente' : 'Pedir Bloqueio'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Hot-Cancel Request Confirmation Modal */}
      {hotCancelModalSerial && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setHotCancelModalSerial(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Pedir Bloqueio (Hot-Cancel)</h3>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {hotCancelModalSerial}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHotCancelModalSerial(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitHotCancel} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Motivo do bloqueio
                </label>
                <input
                  type="text"
                  value={hotCancelReason}
                  onChange={(e) => setHotCancelReason(e.target.value)}
                  placeholder="Ex: Perdi o talão impresso"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  O pedido entra em análise Maker-Checker para congelar e reembolsar o saldo caso o KeshPin ainda não tenha sido consumido.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setHotCancelModalSerial(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingSerial === hotCancelModalSerial}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition disabled:opacity-50"
                >
                  {actionLoadingSerial === hotCancelModalSerial
                    ? 'A enviar...'
                    : 'Pedir Bloqueio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
