// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import { RecipientAutocompleteInput } from './RecipientAutocompleteInput';
import {
  API_BASE_URL,
  formatMT,
  generateIdempotencyKey,
  maskFullName,
} from '../lib/api';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  RefreshCw,
  AlertCircle,
  X,
} from 'lucide-react';

type EscrowStatus = 'FUNDED' | 'RELEASED' | 'DISPUTED' | 'REFUNDED' | string;

interface EscrowOrder {
  id: string;
  buyer_user_id?: string;
  seller_user_id?: string;
  buyer_name?: string;
  seller_name?: string;
  my_role?: 'BUYER' | 'SELLER' | string;
  amount_cents: number;
  title: string;
  conditions?: string;
  terms?: string;
  description?: string;
  status: EscrowStatus;
  dispute_reason?: string;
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

function getStatusBadge(status: EscrowStatus): { label: string; classes: string } {
  const s = (status || '').toUpperCase();
  if (s === 'FUNDED') {
    return {
      label: 'FUNDED • Retido',
      classes: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  if (s === 'RELEASED') {
    return {
      label: 'RELEASED • Libertado',
      classes: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (s === 'DISPUTED') {
    return {
      label: 'DISPUTED • Em Disputa',
      classes: 'bg-rose-100 text-rose-800 border-rose-300',
    };
  }
  if (s === 'REFUNDED') {
    return {
      label: 'REFUNDED • Devolvido',
      classes: 'bg-slate-200 text-slate-800 border-slate-300',
    };
  }
  return { label: s, classes: 'bg-slate-100 text-slate-700 border-slate-200' };
}

export const EscrowP2PSection: React.FC = () => {
  const { user, token, balanceCents, refreshProfile } = useAuth();

  const [escrows, setEscrows] = useState<EscrowOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Create & Fund Escrow Form
  const [sellerInput, setSellerInput] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [titleInput, setTitleInput] = useState<string>('');
  const [conditionsInput, setConditionsInput] = useState<string>('');
  const [createIdempKey, setCreateIdempKey] = useState<string>(() =>
    generateIdempotencyKey('escrow_new')
  );

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [busyEscrowId, setBusyEscrowId] = useState<string | null>(null);

  // PIN policy & modal state (used for Create/Fund AND Release)
  const [pinPolicy, setPinPolicy] = useState<TxPinPolicy | null>(null);
  const [pinContext, setPinContext] = useState<
    | { type: 'CREATE'; amountCents: number; seller: string; title: string }
    | { type: 'RELEASE'; escrow: EscrowOrder; idempKey: string }
    | null
  >(null);

  // Dispute modal
  const [disputeEscrow, setDisputeEscrow] = useState<EscrowOrder | null>(null);
  const [disputeReason, setDisputeReason] = useState<string>(
    'Produto ou serviço não entregue conforme combinado'
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadEscrows = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/escrows`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar as ordens de Escrow.');
      }
      const list: EscrowOrder[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.escrows)
        ? data.escrows
        : [];
      setEscrows(list);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar escrows.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadEscrows();
    if (token) {
      fetch(`${API_BASE_URL}/api/v1/security/tx-pin`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (r) => {
          if (r.ok) setPinPolicy(await r.json());
        })
        .catch(() => {});
    }
  }, [loadEscrows, token]);

  const executeCreateEscrow = async (pinValue: string) => {
    if (!token) return;
    const cents = parseMTToCents(amountInput);
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/escrows`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': createIdempKey,
        },
        body: JSON.stringify({
          seller_identifier: sellerInput.trim(),
          recipient_identifier: sellerInput.trim(),
          amount_cents: cents,
          title: titleInput.trim(),
          conditions: conditionsInput.trim(),
          terms: conditionsInput.trim(),
          description: conditionsInput.trim(),
          pin: pinValue || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível criar a custódia Escrow.');
      }
      setPinContext(null);
      setSellerInput('');
      setAmountInput('');
      setTitleInput('');
      setConditionsInput('');
      setCreateIdempKey(generateIdempotencyKey('escrow_new'));
      setSuccessMsg(`Escrow de ${formatMT(cents)} MT financiado e retido com segurança!`);
      await Promise.all([loadEscrows(), refreshProfile()]);
    } catch (err: unknown) {
      setPinContext(null);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar Escrow.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cents = parseMTToCents(amountInput);
    if (!sellerInput.trim()) {
      setErrorMsg('Informe o vendedor (@user, telefone ou ID Mãe).');
      return;
    }
    if (cents <= 0) {
      setErrorMsg('Informe um valor válido em MT.');
      return;
    }
    if (cents > balanceCents) {
      setErrorMsg('Saldo disponível insuficiente para financiar este Escrow.');
      return;
    }
    if (!titleInput.trim()) {
      setErrorMsg('Informe o título da compra/venda.');
      return;
    }

    const needsPin = cents > 150000 || Boolean(pinPolicy?.require_pin_normal);
    if (needsPin) {
      setPinContext({
        type: 'CREATE',
        amountCents: cents,
        seller: sellerInput.trim(),
        title: titleInput.trim(),
      });
      return;
    }
    void executeCreateEscrow('');
  };

  const executeReleaseEscrow = async (escrow: EscrowOrder, idempKey: string, pinValue: string) => {
    if (!token) return;
    setBusyEscrowId(escrow.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/escrows/${encodeURIComponent(escrow.id)}/release`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': idempKey,
          },
          body: JSON.stringify({ pin: pinValue }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível libertar os fundos.');
      }
      setPinContext(null);
      setSuccessMsg(`Fundos (${formatMT(escrow.amount_cents)} MT) libertados ao vendedor!`);
      await Promise.all([loadEscrows(), refreshProfile()]);
    } catch (err: unknown) {
      setPinContext(null);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao libertar fundos.');
    } finally {
      setBusyEscrowId(null);
    }
  };

  const handleRefundEscrow = async (escrow: EscrowOrder) => {
    if (!token) return;
    setBusyEscrowId(escrow.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/escrows/${encodeURIComponent(escrow.id)}/refund`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('escrow_ref'),
          },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível devolver os fundos ao comprador.');
      }
      setSuccessMsg(`Valor de ${formatMT(escrow.amount_cents)} MT devolvido ao comprador.`);
      await Promise.all([loadEscrows(), refreshProfile()]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao devolver fundos.');
    } finally {
      setBusyEscrowId(null);
    }
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !disputeEscrow) return;
    const target = disputeEscrow;
    setBusyEscrowId(target.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/escrows/${encodeURIComponent(target.id)}/dispute`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('escrow_disp'),
          },
          body: JSON.stringify({
            reason: disputeReason.trim() || 'Disputa aberta entre as partes',
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível abrir a disputa.');
      }
      setDisputeEscrow(null);
      setSuccessMsg('Disputa registada. Os fundos permanecem protegidos até decisão.');
      await loadEscrows();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao abrir disputa.');
    } finally {
      setBusyEscrowId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Lock className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">
              Garantia • Compra & Venda Segura
            </h2>
            <p className="text-xs text-emerald-100/85">
              O valor fica retido na custódia Kesh e só é libertado ao vendedor quando confirmar a entrega.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadEscrows()}
          disabled={loading}
          className="self-start sm:self-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Create & Fund Escrow Form */}
        <form onSubmit={handleCreateSubmit} className="kesh-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Criar Garantia</h3>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Vendedor (@user, Telefone ou ID Mãe)
            </label>
            <RecipientAutocompleteInput
              value={sellerInput}
              onChange={(val) => setSellerInput(val)}
              token={token}
              placeholder="Ex: @carlos, 841234567 ou 881920"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Valor (MT)</label>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Ex: 2500"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
            <span className="text-[11px] text-slate-400 tabular-nums mt-1 block">
              Disponível: {formatMT(balanceCents)} MT
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Título</label>
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Ex: Portátil ThinkPad / Encomenda"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Condições de Entrega
            </label>
            <textarea
              rows={3}
              value={conditionsInput}
              onChange={(e) => setConditionsInput(e.target.value)}
              placeholder="Ex: Entrega em mão após verificação do equipamento."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
          >
            {submitting ? 'A reter fundos...' : 'Financiar Escrow'}
          </button>
        </form>

        {/* Escrows List */}
        <div className="lg:col-span-2 space-y-3.5">
          {loading ? (
            <div className="space-y-3">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : escrows.length === 0 ? (
            <div className="kesh-surface py-12 px-6 text-center space-y-2">
              <ShieldCheck className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-sm font-extrabold text-slate-900">
                Nenhuma operação Escrow ativa
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Compre ou venda artigos online sem risco: o comprador deposita no Escrow e liberta os fundos ao receber.
              </p>
            </div>
          ) : (
            escrows.map((esc) => {
              const roleUpper = (esc.my_role || '').toUpperCase();
              const isBuyer =
                roleUpper === 'BUYER' ||
                (Boolean(user?.id) && esc.buyer_user_id === user?.id);
              const isSeller =
                roleUpper === 'SELLER' ||
                (Boolean(user?.id) && esc.seller_user_id === user?.id);
              const statusUpper = (esc.status || '').toUpperCase();
              const badge = getStatusBadge(statusUpper);
              const cond = esc.conditions || esc.terms || esc.description || '';
              const isBusy = busyEscrowId === esc.id;

              const counterpartyLabel = isBuyer
                ? `Vendedor: ${esc.seller_name ? maskFullName(esc.seller_name) : 'Conta Kesh'}`
                : `Comprador: ${esc.buyer_name ? maskFullName(esc.buyer_name) : 'Conta Kesh'}`;

              return (
                <div key={esc.id} className="kesh-surface p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            isBuyer
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          {isBuyer ? 'Comprador' : 'Vendedor'}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-slate-900">{esc.title}</h4>
                      <p className="text-xs text-slate-500">{counterpartyLabel}</p>
                    </div>

                    <div className="text-right">
                      <span className="text-xl font-black text-emerald-700 tabular-nums">
                        {formatMT(esc.amount_cents)} <span className="text-xs">MT</span>
                      </span>
                      {esc.created_at && (
                        <span className="block text-[10px] text-slate-400 tabular-nums">
                          {new Date(esc.created_at).toLocaleDateString('pt-MZ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {cond && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-xs text-slate-700">
                      <strong className="text-slate-900">Condições:</strong> {cond}
                    </div>
                  )}

                  {/* Actions on FUNDED escrow */}
                  {statusUpper === 'FUNDED' && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {isBuyer && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setPinContext({
                              type: 'RELEASE',
                              escrow: esc,
                              idempKey: generateIdempotencyKey('escrow_rel'),
                            })
                          }
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Libertar Fundos</span>
                        </button>
                      )}

                      {isSeller && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRefundEscrow(esc)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Devolver ao Comprador</span>
                        </button>
                      )}

                      {(isBuyer || isSeller) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setDisputeReason(
                              'Produto ou serviço não entregue conforme combinado'
                            );
                            setDisputeEscrow(esc);
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Abrir Disputa</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Dispute Modal */}
      {disputeEscrow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setDisputeEscrow(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Abrir Disputa • {disputeEscrow.title}
              </h3>
              <button
                type="button"
                onClick={() => setDisputeEscrow(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisputeSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Descreva o motivo da disputa
                </label>
                <textarea
                  rows={3}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeEscrow(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyEscrowId === disputeEscrow.id}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-50"
                >
                  {busyEscrowId === disputeEscrow.id ? 'A submeter...' : 'Confirmar Disputa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4-Digit Security PIN Modal for Funding or Releasing Escrow */}
      <PinConfirmModal
        isOpen={pinContext !== null}
        title={
          pinContext?.type === 'RELEASE'
            ? 'Libertar Fundos ao Vendedor'
            : 'Autorizar Custódia Escrow'
        }
        recipient={
          pinContext?.type === 'RELEASE'
            ? pinContext.escrow.seller_name || 'Vendedor Kesh'
            : pinContext?.seller || ''
        }
        amountCents={
          pinContext?.type === 'RELEASE'
            ? pinContext.escrow.amount_cents
            : pinContext?.amountCents || 0
        }
        purpose={
          pinContext?.type === 'RELEASE'
            ? `Libertar Escrow: ${pinContext.escrow.title}`
            : `Financiar Escrow: ${pinContext?.title || ''}`
        }
        pinType="TX"
        token={token}
        onConfirmed={(verifiedPin) => {
          if (!pinContext) return;
          if (pinContext.type === 'CREATE') {
            return executeCreateEscrow(verifiedPin);
          }
          return executeReleaseEscrow(pinContext.escrow, pinContext.idempKey, verifiedPin);
        }}
        onClose={() => setPinContext(null)}
      />
    </div>
  );
};
