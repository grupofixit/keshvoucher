// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT, generateIdempotencyKey } from '../lib/api';
import {
  RotateCcw,
  Layers,
  Users,
  Lock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Share2,
  ShieldAlert,
  Clock,
  Send,
  Copy,
  KeyRound,
  ArrowRightLeft,
  CalendarClock,
} from 'lucide-react';

type OpsTab = 'dlq' | 'batch' | 'subagents' | 'locked';

interface DLQWebhookItem {
  id: string;
  webhook_id?: string;
  event_type?: string;
  target_url?: string;
  attempts?: number;
  max_attempts?: number;
  last_status_code?: number;
  last_error?: string;
  created_at?: string;
  next_retry_at?: string;
  status?: string;
}

interface BatchIssueResult {
  batch_id?: string;
  id?: string;
  batch_name?: string;
  status?: string;
  quantity?: number;
  unit_amount_cents?: number;
  total_amount_cents?: number;
  encrypted_preview?: string;
  encrypted_payload?: string;
  ciphertext_preview?: string;
  algorithm?: string;
  vouchers?: Array<{
    serial_number?: string;
    masked_pin?: string;
    pin?: string;
    amount_cents?: number;
  }>;
  created_at?: string;
}

interface FloatTransferResult {
  transaction_id?: string;
  status?: string;
  sub_agent_wallet_id?: string;
  sub_agent_name?: string;
  amount_cents?: number;
  commission_cents?: number;
  commission_bps?: number;
  master_new_balance_cents?: number;
  sub_agent_new_balance_cents?: number;
  new_balance_cents?: number;
}

interface LockedVoucherResult {
  serial_number?: string;
  pin?: string;
  masked_pin?: string;
  amount_cents?: number;
  locked_merchant_wallet_id?: string;
  allowed_category?: string;
  recipient_phone?: string;
  expires_at?: string;
  status?: string;
}

interface ExpiringVoucherItem {
  id?: string;
  serial_number?: string;
  masked_pin?: string;
  remaining_amount_cents?: number;
  recipient_phone?: string;
  expires_at?: string;
  days_remaining?: number;
  status?: string;
}

export const EnterpriseOpsSection: React.FC = () => {
  const { token, user, refreshProfile } = useAuth();
  const role = user?.role || 'CONSUMER';

  const [activeOpsTab, setActiveOpsTab] = useState<OpsTab>(() => {
    if (role === 'AGENT_POS') return 'subagents';
    if (role === 'MERCHANT_ADMIN') return 'locked';
    return 'dlq';
  });

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // DLQ Webhooks state
  const [dlqItems, setDlqItems] = useState<DLQWebhookItem[]>([]);
  const [dlqLoading, setDlqLoading] = useState(false);
  const [replayingId, setReplayingId] = useState<string | null>(null);

  // Batch Minting state
  const [batchName, setBatchName] = useState('Campanha FixIT Q4 2026');
  const [batchVoucherType, setBatchVoucherType] = useState('STANDARD_KESH');
  const [batchQty, setBatchQty] = useState('10');
  const [batchUnitMT, setBatchUnitMT] = useState('100');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchIssueResult | null>(null);

  // Sub-Agent Float Transfer state
  const [subAgentIdentifier, setSubAgentIdentifier] = useState('');
  const [floatAmountMT, setFloatAmountMT] = useState('500');
  const [commissionBps, setCommissionBps] = useState('150');
  const [floatLoading, setFloatLoading] = useState(false);
  const [floatResult, setFloatResult] = useState<FloatTransferResult | null>(null);

  // Merchant-Locked & WhatsApp state
  const [lockedAmountMT, setLockedAmountMT] = useState('250');
  const [lockedMerchantWalletId, setLockedMerchantWalletId] = useState('');
  const [allowedCategory, setAllowedCategory] = useState('SUPERMERCADO');
  const [recipientPhone, setRecipientPhone] = useState('+25884');
  const [expiresInDays, setExpiresInDays] = useState('30');
  const [lockedLoading, setLockedLoading] = useState(false);
  const [lockedResult, setLockedResult] = useState<LockedVoucherResult | null>(null);

  // Expiring vouchers alert state
  const [daysAhead, setDaysAhead] = useState('7');
  const [expiringItems, setExpiringItems] = useState<ExpiringVoucherItem[]>([]);
  const [expiringLoading, setExpiringLoading] = useState(false);

  const authHeaders = useCallback(
    (withIdempotency = false, prefix = 'ent') => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (withIdempotency) {
        headers['X-Idempotency-Key'] = generateIdempotencyKey(prefix);
      }
      return headers;
    },
    [token]
  );

  const loadDLQ = useCallback(async () => {
    if (!token || (role !== 'SUPER_ADMIN' && role !== 'AUDITOR')) return;
    setDlqLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/webhooks/dlq?limit=50`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao carregar fila DLQ de webhooks');
      }
      const list = Array.isArray(data) ? data : data.items || data.deliveries || [];
      setDlqItems(list);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao listar webhooks DLQ',
      });
    } finally {
      setDlqLoading(false);
    }
  }, [token, role, authHeaders]);

  const loadExpiring = useCallback(async () => {
    if (!token || (role !== 'SUPER_ADMIN' && role !== 'AUDITOR')) return;
    setExpiringLoading(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/admin/vouchers/expiring?days_ahead=${encodeURIComponent(daysAhead || '7')}`,
        { headers: authHeaders() }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao carregar alertas de expiração');
      }
      const list = Array.isArray(data) ? data : data.items || data.vouchers || [];
      setExpiringItems(list);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao consultar vouchers a expirar',
      });
    } finally {
      setExpiringLoading(false);
    }
  }, [token, role, daysAhead, authHeaders]);

  useEffect(() => {
    if (activeOpsTab === 'dlq') {
      loadDLQ();
    } else if (activeOpsTab === 'locked') {
      loadExpiring();
    }
  }, [activeOpsTab, loadDLQ, loadExpiring]);

  const handleReplayWebhook = async (deliveryId: string) => {
    setReplayingId(deliveryId);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/webhooks/${deliveryId}/replay`, {
        method: 'POST',
        headers: authHeaders(true, 'dlq_replay'),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao reprocessar webhook');
      }
      setFeedback({
        type: 'success',
        message: `Webhook ${deliveryId.slice(0, 8)}... reenfileirado para reprocessamento com sucesso.`,
      });
      await loadDLQ();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao reprocessar webhook',
      });
    } finally {
      setReplayingId(null);
    }
  };

  const handleBatchIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const qty = parseInt(batchQty, 10);
    const unitCents = Math.round(parseFloat(batchUnitMT) * 100);

    if (!batchName.trim()) {
      setFeedback({ type: 'error', message: 'Indique um nome para o lote.' });
      return;
    }
    if (isNaN(qty) || qty < 1 || qty > 500) {
      setFeedback({ type: 'error', message: 'A quantidade do lote deve estar entre 1 e 500 vouchers.' });
      return;
    }
    if (isNaN(unitCents) || unitCents <= 0) {
      setFeedback({ type: 'error', message: 'O valor unitário deve ser superior a 0 MT.' });
      return;
    }

    setBatchLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/batches/issue`, {
        method: 'POST',
        headers: authHeaders(true, 'batch'),
        body: JSON.stringify({
          batch_name: batchName.trim(),
          voucher_type: batchVoucherType,
          quantity: qty,
          unit_amount_cents: unitCents,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao emitir lote de vouchers');
      }
      setBatchResult(data);
      setFeedback({
        type: 'success',
        message: `Lote "${batchName}" emitido com ${qty} voucher(s) de ${formatMT(unitCents)} MT cada.`,
      });
      await refreshProfile();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro na emissão do lote',
      });
    } finally {
      setBatchLoading(false);
    }
  };

  const handleFloatTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountCents = Math.round(parseFloat(floatAmountMT) * 100);
    const bps = parseInt(commissionBps, 10) || 0;

    if (!subAgentIdentifier.trim()) {
      setFeedback({ type: 'error', message: 'Indique o telefone, username ou Kesh ID do sub-agente.' });
      return;
    }
    if (isNaN(amountCents) || amountCents <= 0) {
      setFeedback({ type: 'error', message: 'O valor da transferência deve ser superior a 0 MT.' });
      return;
    }
    if (bps < 0 || bps > 5000) {
      setFeedback({ type: 'error', message: 'A comissão em basis points deve estar entre 0 e 5000 bps (0% – 50%).' });
      return;
    }

    setFloatLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/agent/sub-agents/float-transfer`, {
        method: 'POST',
        headers: authHeaders(true, 'subfloat'),
        body: JSON.stringify({
          sub_agent_identifier: subAgentIdentifier.trim(),
          amount_cents: amountCents,
          commission_bps: bps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao transferir float para sub-agente');
      }
      setFloatResult(data);
      setFeedback({
        type: 'success',
        message: `Transferência de ${formatMT(amountCents)} MT concluída com comissão de ${bps} bps (${(bps / 100).toFixed(2)}%).`,
      });
      await refreshProfile();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha na transferência de float',
      });
    } finally {
      setFloatLoading(false);
    }
  };

  const handleIssueLocked = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountCents = Math.round(parseFloat(lockedAmountMT) * 100);
    const days = parseInt(expiresInDays, 10) || 30;

    if (isNaN(amountCents) || amountCents <= 0) {
      setFeedback({ type: 'error', message: 'O valor do voucher deve ser superior a 0 MT.' });
      return;
    }

    setLockedLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/issue-locked`, {
        method: 'POST',
        headers: authHeaders(true, 'locked'),
        body: JSON.stringify({
          amount_cents: amountCents,
          locked_merchant_wallet_id: lockedMerchantWalletId.trim() || undefined,
          allowed_category: allowedCategory.trim() || undefined,
          recipient_phone: recipientPhone.trim() || undefined,
          expires_in_days: days,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao emitir voucher Merchant-Locked');
      }
      setLockedResult(data);
      setFeedback({
        type: 'success',
        message: `Voucher Merchant-Locked de ${formatMT(amountCents)} MT emitido com sucesso.`,
      });
      await refreshProfile();
      if (role === 'SUPER_ADMIN' || role === 'AUDITOR') {
        await loadExpiring();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao emitir voucher restrito',
      });
    } finally {
      setLockedLoading(false);
    }
  };

  const buildWhatsAppShareUrl = (v: LockedVoucherResult): string => {
    const cleanPhone = (v.recipient_phone || recipientPhone || '').replace(/\D/g, '');
    const amountLabel = v.amount_cents ? `${formatMT(v.amount_cents)} MT` : `${lockedAmountMT} MT`;
    const categoryLabel = v.allowed_category || allowedCategory || 'Comerciante Autorizado';
    const text = [
      `🎁 *KeshVoucher Promocional (${categoryLabel})*`,
      `Valor: *${amountLabel}*`,
      v.serial_number ? `Série: ${v.serial_number}` : '',
      v.pin ? `KeshPin: *${v.pin}*` : v.masked_pin ? `PIN: ${v.masked_pin}` : '',
      v.expires_at ? `Válido até: ${new Date(v.expires_at).toLocaleDateString('pt-MZ')}` : '',
      '',
      'Use no comerciante indicado ou via *777# • KeshVoucher Moçambique',
    ]
      .filter(Boolean)
      .join('\n');

    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback({ type: 'success', message: `${label} copiado para a área de transferência.` });
    } catch {
      setFeedback({ type: 'error', message: `Não foi possível copiar ${label}.` });
    }
  };

  const tabs: Array<{ id: OpsTab; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dlq', label: 'DLQ Webhooks', desc: 'Fila morta & replay', icon: RotateCcw },
    { id: 'batch', label: 'Batch Minting', desc: 'Lotes até 500', icon: Layers },
    { id: 'subagents', label: 'Sub-Agentes (Float)', desc: 'Comissão em bps', icon: Users },
    { id: 'locked', label: 'Merchant-Locked & WhatsApp', desc: 'Promo & expiração', icon: Lock },
  ];

  const batchQtyNum = Math.max(0, Math.min(500, parseInt(batchQty, 10) || 0));
  const batchUnitCentsNum = Math.max(0, Math.round((parseFloat(batchUnitMT) || 0) * 100));
  const batchTotalCents = batchQtyNum * batchUnitCentsNum;

  const floatAmountCentsNum = Math.max(0, Math.round((parseFloat(floatAmountMT) || 0) * 100));
  const commissionBpsNum = Math.max(0, parseInt(commissionBps, 10) || 0);
  const commissionPreviewCents = Math.floor((floatAmountCentsNum * commissionBpsNum) / 10000);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white p-6 shadow-lg border border-indigo-800/40">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-200 border border-purple-400/30">
                Operações Pro
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                {role}
              </span>
            </div>
            <h2 className="text-xl font-black tracking-tight">Centro de Operações Enterprise KeshVoucher</h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Reprocessamento de webhooks em Dead-Letter Queue, emissão em lote criptografada (AES-256-GCM), distribuição de float para sub-agentes e vouchers Merchant-Locked com partilha via WhatsApp.
            </p>
          </div>
          <div className="text-right hidden md:block">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Unidade Monetária</p>
            <p className="text-lg font-black text-emerald-400">1 Kesh = 1 MT</p>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-[11px] font-bold opacity-70 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeOpsTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveOpsTab(tab.id);
                setFeedback(null);
              }}
              className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all ${
                isActive
                  ? 'bg-purple-600 text-white border-purple-600 shadow-lg shadow-purple-600/20'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300 hover:bg-purple-50/40'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-purple-600'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold truncate">{tab.label}</p>
                <p className={`text-[11px] truncate ${isActive ? 'text-purple-100' : 'text-slate-400'}`}>
                  {tab.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DLQ Webhooks */}
      {activeOpsTab === 'dlq' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Dead-Letter Queue (DLQ) de Webhooks</h3>
                <p className="text-[11px] text-slate-500">
                  Entregas falhadas após esgotar tentativas automáticas — reprocessamento manual auditável
                </p>
              </div>
            </div>
            <button
              onClick={loadDLQ}
              disabled={dlqLoading || (role !== 'SUPER_ADMIN' && role !== 'AUDITOR')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dlqLoading ? 'animate-spin' : ''}`} />
              Atualizar DLQ
            </button>
          </div>

          {role !== 'SUPER_ADMIN' && role !== 'AUDITOR' ? (
            <div className="p-6 text-center text-xs text-amber-700 bg-amber-50/50">
              <AlertTriangle className="w-6 h-6 mx-auto mb-2 text-amber-500" />
              Esta vista requer perfil <strong>SUPER_ADMIN</strong> ou <strong>AUDITOR</strong>.
            </div>
          ) : dlqLoading ? (
            <div className="p-10 text-center text-xs text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-500" />
              A carregar entregas na fila morta...
            </div>
          ) : dlqItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              <CheckCircle2 className="w-7 h-7 mx-auto mb-2 text-emerald-500" />
              Nenhuma entrega pendente na DLQ neste momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                    <th className="px-4 py-3">ID Entrega</th>
                    <th className="px-4 py-3">Evento</th>
                    <th className="px-4 py-3">Destino</th>
                    <th className="px-4 py-3">Tentativas</th>
                    <th className="px-4 py-3">Último Erro</th>
                    <th className="px-4 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {dlqItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                        {item.id.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                          {item.event_type || 'webhook.event'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 max-w-[220px] truncate">
                        {item.target_url || '—'}
                      </td>
                      <td className="px-4 py-3 text-[11px] font-bold text-slate-700">
                        {item.attempts ?? 0}
                        {item.max_attempts ? ` / ${item.max_attempts}` : ''}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-rose-600 max-w-[220px] truncate">
                        {item.last_status_code ? `HTTP ${item.last_status_code}: ` : ''}
                        {item.last_error || 'Falha de entrega'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleReplayWebhook(item.id)}
                          disabled={replayingId === item.id || role !== 'SUPER_ADMIN'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-[11px] font-bold transition"
                          title={role !== 'SUPER_ADMIN' ? 'Apenas SUPER_ADMIN pode reprocessar' : 'Reprocessar entrega'}
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${replayingId === item.id ? 'animate-spin' : ''}`} />
                          Reprocessar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Batch Minting */}
      {activeOpsTab === 'batch' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleBatchIssue}
            className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Emissão em Lote (Batch Minting)</h3>
                <p className="text-[11px] text-slate-500">
                  Emita até 500 vouchers Kesh de uma só vez com payload protegido em AES-256-GCM
                </p>
              </div>
            </div>

            {role !== 'SUPER_ADMIN' && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                A emissão administrativa de lotes requer perfil SUPER_ADMIN.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Nome do Lote</label>
                <input
                  type="text"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Ex.: Campanha Natal 2026"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tipo de Voucher</label>
                <select
                  value={batchVoucherType}
                  onChange={(e) => setBatchVoucherType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="STANDARD_KESH">STANDARD_KESH</option>
                  <option value="PROMO_REWARD">PROMO_REWARD</option>
                  <option value="CORPORATE_GIFT">CORPORATE_GIFT</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Quantidade (1–500)</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={batchQty}
                  onChange={(e) => setBatchQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor Unitário (MT)</label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={batchUnitMT}
                  onChange={(e) => setBatchUnitMT(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-semibold">Volume Total Estimado do Lote</span>
              <span className="font-black text-slate-900 text-sm">{formatMT(batchTotalCents)} MT</span>
            </div>

            <button
              type="submit"
              disabled={batchLoading || role !== 'SUPER_ADMIN'}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-extrabold transition shadow-md shadow-purple-600/20"
            >
              {batchLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
              {batchLoading ? 'A emitir lote criptografado...' : 'Emitir Lote AES-256-GCM'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Preview Criptografado (AES-256-GCM)
              </h4>
            </div>

            {!batchResult ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                Emita um lote para visualizar o identificador, totais e preview cifrado AES-256-GCM.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-emerald-700 font-semibold">Batch ID</span>
                    <span className="font-mono font-bold text-emerald-900">
                      {(batchResult.batch_id || batchResult.id || '—').slice(0, 16)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700 font-semibold">Estado</span>
                    <span className="font-extrabold text-emerald-800">{batchResult.status || 'COMPLETED'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700 font-semibold">Total Emitido</span>
                    <span className="font-black text-emerald-900">
                      {formatMT(batchResult.total_amount_cents ?? batchTotalCents)} MT
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700 font-semibold">Algoritmo</span>
                    <span className="font-mono font-bold text-emerald-800">
                      {batchResult.algorithm || 'AES-256-GCM'}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Payload Cifrado (Preview)</span>
                    {(batchResult.encrypted_preview || batchResult.encrypted_payload || batchResult.ciphertext_preview) && (
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            batchResult.encrypted_preview ||
                              batchResult.encrypted_payload ||
                              batchResult.ciphertext_preview ||
                              '',
                            'Preview criptografado'
                          )
                        }
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-600 hover:text-purple-800"
                      >
                        <Copy className="w-3 h-3" />
                        Copiar
                      </button>
                    )}
                  </div>
                  <pre className="p-3 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[10px] overflow-x-auto max-h-40 whitespace-pre-wrap break-all">
                    {batchResult.encrypted_preview ||
                      batchResult.encrypted_payload ||
                      batchResult.ciphertext_preview ||
                      JSON.stringify(batchResult.vouchers?.slice(0, 5) || batchResult, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Sub-Agentes (Float) */}
      {activeOpsTab === 'subagents' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleFloatTransfer}
            className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Transferência Master → Sub-Agente (Float)</h3>
                <p className="text-[11px] text-slate-500">
                  Distribua liquidez com comissão automática calculada em basis points (100 bps = 1%)
                </p>
              </div>
            </div>

            {role !== 'AGENT_POS' && role !== 'SUPER_ADMIN' && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                A transferência de float requer perfil AGENT_POS ou SUPER_ADMIN.
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Identificador do Sub-Agente (Telefone, Username ou Kesh ID)
                </label>
                <input
                  type="text"
                  value={subAgentIdentifier}
                  onChange={(e) => setSubAgentIdentifier(e.target.value)}
                  placeholder="Ex.: +258841234567 ou subagente.maputo"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor do Float (MT)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={floatAmountMT}
                    onChange={(e) => setFloatAmountMT(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Comissão (Basis Points — bps)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={commissionBps}
                    onChange={(e) => setCommissionBps(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Comissão ({(commissionBpsNum / 100).toFixed(2)}%)</p>
                <p className="font-black text-emerald-700">{formatMT(commissionPreviewCents)} MT</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase font-bold text-slate-400">Total com Comissão</p>
                <p className="font-black text-slate-900">
                  {formatMT(floatAmountCentsNum + commissionPreviewCents)} MT
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={floatLoading || (role !== 'AGENT_POS' && role !== 'SUPER_ADMIN')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold transition shadow-md shadow-emerald-600/20"
            >
              {floatLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {floatLoading ? 'A transferir float...' : 'Transferir Float ao Sub-Agente'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Comprovativo da Operação</h4>
            </div>

            {!floatResult ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                Execute uma transferência para visualizar o comprovativo e saldos atualizados.
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-semibold">Transação</span>
                  <span className="font-mono font-bold text-emerald-900">
                    {(floatResult.transaction_id || '—').slice(0, 14)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-semibold">Estado</span>
                  <span className="font-extrabold text-emerald-800">{floatResult.status || 'COMPLETED'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-semibold">Float Transferido</span>
                  <span className="font-black text-emerald-900">
                    {formatMT(floatResult.amount_cents ?? floatAmountCentsNum)} MT
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-semibold">Comissão</span>
                  <span className="font-bold text-emerald-900">
                    {formatMT(floatResult.commission_cents ?? commissionPreviewCents)} MT
                  </span>
                </div>
                {typeof floatResult.master_new_balance_cents === 'number' && (
                  <div className="flex justify-between pt-2 border-t border-emerald-200">
                    <span className="text-emerald-700 font-semibold">Novo Saldo Master</span>
                    <span className="font-black text-slate-900">
                      {formatMT(floatResult.master_new_balance_cents)} MT
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Merchant-Locked & WhatsApp + Expiring Alerts */}
      {activeOpsTab === 'locked' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <form
              onSubmit={handleIssueLocked}
              className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Emitir Voucher Merchant-Locked (Promocional)</h3>
                  <p className="text-[11px] text-slate-500">
                    Restrito a um comerciante/categoria específica com partilha instantânea via WhatsApp
                  </p>
                </div>
              </div>

              {role !== 'SUPER_ADMIN' && role !== 'MERCHANT_ADMIN' && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  A emissão de vouchers Merchant-Locked requer perfil SUPER_ADMIN ou MERCHANT_ADMIN.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor (MT)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={lockedAmountMT}
                    onChange={(e) => setLockedAmountMT(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Validade (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Categoria Permitida</label>
                  <input
                    type="text"
                    value={allowedCategory}
                    onChange={(e) => setAllowedCategory(e.target.value)}
                    placeholder="SUPERMERCADO, FARMACIA..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Telefone Destinatário (WhatsApp)</label>
                  <input
                    type="text"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="+25884XXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Wallet ID do Comerciante Bloqueado (opcional para Merchant)
                  </label>
                  <input
                    type="text"
                    value={lockedMerchantWalletId}
                    onChange={(e) => setLockedMerchantWalletId(e.target.value)}
                    placeholder="UUID da carteira do comerciante"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={lockedLoading || (role !== 'SUPER_ADMIN' && role !== 'MERCHANT_ADMIN')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold transition shadow-md shadow-indigo-600/20"
              >
                {lockedLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                {lockedLoading ? 'A emitir voucher restrito...' : 'Emitir Voucher Merchant-Locked'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Partilha Rápida via WhatsApp</h4>
              </div>

              {!lockedResult ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                  Emita um voucher Merchant-Locked para gerar o cartão e o link direto de partilha WhatsApp.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-indigo-700 font-semibold">Série</span>
                      <span className="font-mono font-bold text-indigo-950">{lockedResult.serial_number || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-indigo-700 font-semibold">KeshPin</span>
                      <span className="font-mono font-black text-indigo-950">
                        {lockedResult.pin || lockedResult.masked_pin || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-indigo-700 font-semibold">Valor</span>
                      <span className="font-black text-indigo-950">
                        {formatMT(lockedResult.amount_cents ?? Math.round(parseFloat(lockedAmountMT) * 100))} MT
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-indigo-700 font-semibold">Categoria</span>
                      <span className="font-bold text-indigo-800">
                        {lockedResult.allowed_category || allowedCategory || 'RESTRITO'}
                      </span>
                    </div>
                  </div>

                  <a
                    href={buildWhatsAppShareUrl(lockedResult)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition shadow-md shadow-emerald-600/20"
                  >
                    <Share2 className="w-4 h-4" />
                    Partilhar via WhatsApp
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Alerta de Vouchers a Expirar */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Alerta de Vouchers a Expirar</h3>
                  <p className="text-[11px] text-slate-500">
                    Monitorização proativa de vouchers ativos próximos da data de expiração
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={daysAhead}
                  onChange={(e) => setDaysAhead(e.target.value)}
                  className="w-20 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-center"
                  title="Dias à frente"
                />
                <span className="text-[11px] text-slate-500 font-semibold">dias</span>
                <button
                  onClick={loadExpiring}
                  disabled={expiringLoading || (role !== 'SUPER_ADMIN' && role !== 'AUDITOR')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${expiringLoading ? 'animate-spin' : ''}`} />
                  Verificar
                </button>
              </div>
            </div>

            {role !== 'SUPER_ADMIN' && role !== 'AUDITOR' ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Os alertas globais de expiração estão disponíveis para <strong>SUPER_ADMIN</strong> e <strong>AUDITOR</strong>.
              </div>
            ) : expiringLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Clock className="w-5 h-5 animate-pulse mx-auto mb-2 text-rose-500" />
                A consultar vouchers a expirar...
              </div>
            ) : expiringItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-500" />
                Nenhum voucher ativo expira nos próximos {daysAhead} dia(s).
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                      <th className="px-4 py-3">Série</th>
                      <th className="px-4 py-3">PIN Mascarado</th>
                      <th className="px-4 py-3">Saldo Restante</th>
                      <th className="px-4 py-3">Destinatário</th>
                      <th className="px-4 py-3">Expira em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {expiringItems.map((item, idx) => (
                      <tr key={item.id || item.serial_number || idx} className="hover:bg-rose-50/30 transition">
                        <td className="px-4 py-3 font-mono font-bold text-slate-800">{item.serial_number || '—'}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{item.masked_pin || '—'}</td>
                        <td className="px-4 py-3 font-black text-slate-900">
                          {formatMT(item.remaining_amount_cents ?? 0)} MT
                        </td>
                        <td className="px-4 py-3 text-slate-600">{item.recipient_phone || '—'}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold text-[10px]">
                            <Clock className="w-3 h-3" />
                            {item.expires_at ? new Date(item.expires_at).toLocaleDateString('pt-MZ') : '—'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
