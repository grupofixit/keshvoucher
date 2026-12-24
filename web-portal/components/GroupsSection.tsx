// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import {
  API_BASE_URL,
  formatMT,
  formatKeshIdDigits,
  generateIdempotencyKey,
  maskFullName,
} from '../lib/api';
import {
  Users,
  Plus,
  KeyRound,
  Copy,
  Check,
  ArrowDownCircle,
  ArrowUpCircle,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';

type GroupType = 'FAMILY' | 'FRIENDS' | 'WORK' | 'OTHER';
type WithdrawRule = 'ALL' | 'APPROVAL_REQUIRED';

interface GroupSummary {
  id: string;
  name: string;
  group_type?: GroupType | string;
  type?: GroupType | string;
  withdraw_rule?: WithdrawRule | string;
  withdrawal_rule?: WithdrawRule | string;
  invite_code: string;
  balance_cents: number;
  member_count?: number;
  my_role?: string;
}

interface GroupMember {
  user_id: string;
  full_name?: string;
  name?: string;
  username?: string;
  kesh_id?: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | string;
  joined_at?: string;
}

interface GroupWithdrawRequest {
  id: string;
  group_id?: string;
  requester_user_id: string;
  requester_name?: string;
  amount_cents: number;
  reason?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  created_at?: string;
}

interface GroupDetail extends GroupSummary {
  members: GroupMember[];
  pending_requests: GroupWithdrawRequest[];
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

function groupTypeLabel(t?: string): string {
  const norm = (t || '').toUpperCase();
  if (norm === 'FAMILY') return 'Família';
  if (norm === 'FRIENDS') return 'Amigos';
  if (norm === 'WORK') return 'Trabalho';
  return 'Outro';
}

function ruleLabel(r?: string): string {
  return (r || '').toUpperCase() === 'ALL'
    ? 'Todos podem levantar'
    : 'Requer aprovação do admin';
}

export const GroupsSection: React.FC = () => {
  const { user, token, balanceCents, refreshProfile } = useAuth();

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  // Create group form
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newType, setNewType] = useState<GroupType>('FAMILY');
  const [newRule, setNewRule] = useState<WithdrawRule>('APPROVAL_REQUIRED');
  const [creating, setCreating] = useState<boolean>(false);

  // Join by invite code
  const [inviteInput, setInviteInput] = useState<string>('');
  const [joining, setJoining] = useState<boolean>(false);

  // Deposit / Withdraw inside group detail
  const [activeActionTab, setActiveActionTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositSource, setDepositSource] = useState<'WALLET' | 'VOUCHER'>('WALLET');
  const [forMemberUserId, setForMemberUserId] = useState<string>('');
  const [keshPinInput, setKeshPinInput] = useState<string>('');
  const [voucherChangeResult, setVoucherChangeResult] = useState<{
    pin: string;
    serial: string;
  } | null>(null);
  const [depositAmountMT, setDepositAmountMT] = useState<string>('200');
  const [depositNote, setDepositNote] = useState<string>('Contribuição para o grupo');
  const [depositIdempKey, setDepositIdempKey] = useState<string>(() =>
    generateIdempotencyKey('grpdep')
  );

  const [withdrawAmountMT, setWithdrawAmountMT] = useState<string>('150');
  const [withdrawReason, setWithdrawReason] = useState<string>('Despesa partilhada');

  const [submittingOp, setSubmittingOp] = useState<boolean>(false);
  const [decidingReqId, setDecidingReqId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // PIN policy & modal
  const [pinPolicy, setPinPolicy] = useState<TxPinPolicy | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/groups`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar as carteiras de grupo.');
      }
      const list: GroupSummary[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.groups)
        ? data.groups
        : [];
      setGroups(list);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar grupos.');
    } finally {
      setLoadingList(false);
    }
  }, [token]);

  const loadGroupDetail = useCallback(
    async (groupId: string) => {
      if (!token) return;
      setLoadingDetail(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/groups/${encodeURIComponent(groupId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Não foi possível abrir os detalhes do grupo.');
        }
        const grp = data.group || data;
        const members: GroupMember[] = Array.isArray(data.members)
          ? data.members
          : Array.isArray(grp.members)
          ? grp.members
          : [];
        const rawReqs: GroupWithdrawRequest[] = Array.isArray(data.pending_requests)
          ? data.pending_requests
          : Array.isArray(data.withdraw_requests)
          ? data.withdraw_requests
          : Array.isArray(data.requests)
          ? data.requests
          : Array.isArray(grp.pending_requests)
          ? grp.pending_requests
          : [];
        setGroupDetail({
          ...grp,
          members,
          pending_requests: rawReqs.filter(
            (r) => (r.status || 'PENDING').toUpperCase() === 'PENDING'
          ),
        });
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar grupo.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadGroups();
    if (token) {
      fetch(`${API_BASE_URL}/api/v1/security/tx-pin`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (r) => {
          if (r.ok) setPinPolicy(await r.json());
        })
        .catch(() => {});
    }
  }, [loadGroups, token]);

  useEffect(() => {
    if (selectedGroupId) {
      void loadGroupDetail(selectedGroupId);
    } else {
      setGroupDetail(null);
    }
  }, [selectedGroupId, loadGroupDetail]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newName.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/groups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newName.trim(),
          group_type: newType,
          type: newType,
          withdraw_rule: newRule,
          withdrawal_rule: newRule,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Falha ao criar carteira de grupo.');
      }
      const created = data.group || data;
      setNewName('');
      setShowCreateForm(false);
      setSuccessMsg(`Grupo "${created.name || newName}" criado!`);
      await loadGroups();
      if (created?.id) setSelectedGroupId(created.id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar grupo.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !inviteInput.trim()) return;
    const cleanCode = inviteInput.trim().toUpperCase();
    setJoining(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/groups/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          invite_code: cleanCode,
          code: cleanCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Código de convite inválido ou expirado.');
      }
      setInviteInput('');
      setSuccessMsg(data?.message || 'Entrou na carteira de grupo com sucesso!');
      await loadGroups();
      const joinedId = data?.group?.id || data?.group_id;
      if (joinedId) setSelectedGroupId(joinedId);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao aderir ao grupo.');
    } finally {
      setJoining(false);
    }
  };

  const depositCents = parseMTToCents(depositAmountMT);

  const executeDeposit = async (pinValue: string) => {
    if (!token || !groupDetail) return;
    setSubmittingOp(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setVoucherChangeResult(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/groups/${encodeURIComponent(groupDetail.id)}/deposit`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': depositIdempKey,
          },
          body: JSON.stringify({
            amount_cents: depositCents,
            purpose: depositNote.trim() || 'Depósito no grupo',
            note: depositNote.trim() || 'Depósito no grupo',
            pin: pinValue,
            for_member_user_id: forMemberUserId || undefined,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível depositar no grupo.');
      }
      setPinModalOpen(false);
      setDepositIdempKey(generateIdempotencyKey('grpdep'));
      setSuccessMsg(`Depositou ${formatMT(depositCents)} MT no grupo.`);
      await Promise.all([loadGroupDetail(groupDetail.id), loadGroups(), refreshProfile()]);
    } catch (err: unknown) {
      setPinModalOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Falha no depósito.');
    } finally {
      setSubmittingOp(false);
    }
  };

  const executeVoucherDeposit = async () => {
    if (!token || !groupDetail) return;
    setSubmittingOp(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setVoucherChangeResult(null);
    try {
      const cleanPin = keshPinInput.replace(/\D/g, '');
      const res = await fetch(
        `${API_BASE_URL}/api/v1/groups/${encodeURIComponent(groupDetail.id)}/deposit-voucher`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': depositIdempKey,
          },
          body: JSON.stringify({
            kesh_pin: cleanPin,
            amount_cents: depositCents,
            purpose: depositNote.trim() || 'Depósito KeshPin no grupo',
            for_member_user_id: forMemberUserId || undefined,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível depositar com KeshPin.');
      }
      setDepositIdempKey(generateIdempotencyKey('grpdep'));
      setKeshPinInput('');
      if (data?.change_voucher?.issued && data?.change_voucher?.pin) {
        setVoucherChangeResult({
          pin: data.change_voucher.pin,
          serial: data.change_voucher.serial_number || '',
        });
      }
      setSuccessMsg(`Depositou ${formatMT(depositCents)} MT no grupo via KeshPin.`);
      await Promise.all([loadGroupDetail(groupDetail.id), loadGroups(), refreshProfile()]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha no depósito via KeshPin.');
    } finally {
      setSubmittingOp(false);
    }
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (depositCents <= 0) {
      setErrorMsg('Informe um valor válido em MT.');
      return;
    }
    if (depositSource === 'VOUCHER') {
      const cleanPin = keshPinInput.replace(/\D/g, '');
      if (cleanPin.length !== 16) {
        setErrorMsg('Informe um KeshPin válido de 16 dígitos.');
        return;
      }
      void executeVoucherDeposit();
      return;
    }
    if (depositCents > balanceCents) {
      setErrorMsg('Saldo disponível insuficiente na sua carteira pessoal.');
      return;
    }
    // Depósito em carteira de grupo exige sempre PIN de 4 dígitos
    setPinModalOpen(true);
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !groupDetail) return;
    const withdrawCents = parseMTToCents(withdrawAmountMT);
    if (withdrawCents <= 0) {
      setErrorMsg('Informe um valor válido em MT para levantar.');
      return;
    }
    if (withdrawCents > groupDetail.balance_cents) {
      setErrorMsg('O saldo partilhado do grupo é insuficiente.');
      return;
    }

    setSubmittingOp(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/groups/${encodeURIComponent(groupDetail.id)}/withdraw`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('grpwd'),
          },
          body: JSON.stringify({
            amount_cents: withdrawCents,
            reason: withdrawReason.trim() || 'Levantamento de grupo',
            purpose: withdrawReason.trim() || 'Levantamento de grupo',
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível processar o levantamento.');
      }
      const status = (data?.status || '').toUpperCase();
      if (status === 'PENDING' || status === 'PENDING_APPROVAL') {
        setSuccessMsg('Pedido de levantamento enviado para aprovação de um administrador.');
      } else {
        setSuccessMsg(
          data?.message || `Levantamento de ${formatMT(withdrawCents)} MT concluído!`
        );
      }
      await Promise.all([loadGroupDetail(groupDetail.id), loadGroups(), refreshProfile()]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao solicitar levantamento.');
    } finally {
      setSubmittingOp(false);
    }
  };

  const handleDecideRequest = async (reqId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!token || !groupDetail) return;
    setDecidingReqId(reqId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/groups/requests/${encodeURIComponent(reqId)}/decide`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('grpdec'),
          },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível registar a decisão.');
      }
      setSuccessMsg(
        decision === 'APPROVED'
          ? 'Pedido aprovado e saldo transferido!'
          : 'Pedido de levantamento recusado.'
      );
      await Promise.all([loadGroupDetail(groupDetail.id), loadGroups(), refreshProfile()]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao decidir pedido.');
    } finally {
      setDecidingReqId(null);
    }
  };

  const copyInviteCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const myRoleInDetail =
    groupDetail?.my_role ||
    groupDetail?.members.find((m) => m.user_id === user?.id)?.role ||
    'MEMBER';
  const isGroupAdmin =
    myRoleInDetail.toUpperCase() === 'OWNER' || myRoleInDetail.toUpperCase() === 'ADMIN';

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Carteiras de Grupo</h2>
            <p className="text-xs text-emerald-100/85">
              Xitique digital, despesas de família, amigos ou trabalho com regras transparentes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectedGroupId ? (
            <button
              type="button"
              onClick={() => {
                setSelectedGroupId(null);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Todos os Grupos</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-md transition"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Grupo</span>
            </button>
          )}
        </div>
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

      {/* ==================== GROUP DETAIL VIEW ==================== */}
      {selectedGroupId ? (
        loadingDetail || !groupDetail ? (
          <div className="kesh-surface p-8 text-center space-y-2">
            <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-500">A carregar carteira do grupo...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            {/* Left Column: Group Summary + Deposit / Withdraw */}
            <div className="lg:col-span-2 space-y-5">
              <div className="kesh-surface p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase">
                        {groupTypeLabel(groupDetail.group_type || groupDetail.type)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-extrabold">
                        {ruleLabel(groupDetail.withdraw_rule || groupDetail.withdrawal_rule)}
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 mt-1.5">
                      {groupDetail.name}
                    </h3>
                  </div>

                  {/* Copyable Invite Code */}
                  <button
                    type="button"
                    onClick={() => copyInviteCode(groupDetail.invite_code)}
                    className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-mono font-extrabold text-slate-800 inline-flex items-center gap-2 tabular-nums transition"
                    title="Copiar código de convite"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{groupDetail.invite_code}</span>
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </div>

                {/* Shared Balance Box */}
                <div className="rounded-2xl bg-slate-950 text-white p-5 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300 block">
                      Saldo Partilhado
                    </span>
                    <div className="text-3xl font-black tabular-nums mt-0.5">
                      {formatMT(groupDetail.balance_cents || 0)}{' '}
                      <span className="text-base text-amber-300">MT</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadGroupDetail(groupDetail.id)}
                    className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                    title="Atualizar saldo do grupo"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {/* Action Tabs: Depositar | Levantar */}
                <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setActiveActionTab('deposit')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      activeActionTab === 'deposit'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    <span>Depositar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveActionTab('withdraw')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      activeActionTab === 'withdraw'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>Levantar</span>
                  </button>
                </div>

                {activeActionTab === 'deposit' ? (
                  <form onSubmit={handleDepositSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setDepositSource('WALLET')}
                        className={`py-2 rounded-lg text-xs font-extrabold transition ${
                          depositSource === 'WALLET'
                            ? 'bg-white text-emerald-700 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        Da Carteira (MT)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDepositSource('VOUCHER')}
                        className={`py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                          depositSource === 'VOUCHER'
                            ? 'bg-white text-emerald-700 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Com KeshPin</span>
                      </button>
                    </div>

                    {depositSource === 'VOUCHER' && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          KeshPin (16 dígitos)
                        </label>
                        <input
                          type="text"
                          value={keshPinInput}
                          onChange={(e) => setKeshPinInput(e.target.value)}
                          placeholder="XXXX-XXXX-XXXX-XXXX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Valor a Depositar (MT)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={depositAmountMT}
                          onChange={(e) => setDepositAmountMT(e.target.value)}
                          placeholder="Ex: 200"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Contribuir para
                        </label>
                        <select
                          value={forMemberUserId}
                          onChange={(e) => setForMemberUserId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">Mim mesmo (Quota própria)</option>
                          {groupDetail.members
                            .filter((m) => m.user_id !== user?.id)
                            .map((m) => (
                              <option key={m.user_id} value={m.user_id}>
                                {m.full_name || maskFullName(m.full_name || 'Membro')}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nota
                      </label>
                      <input
                        type="text"
                        value={depositNote}
                        onChange={(e) => setDepositNote(e.target.value)}
                        placeholder="Ex: Quota mensal"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {voucherChangeResult && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                        <p className="font-extrabold">Troco gerado em novo KeshPin:</p>
                        <p className="font-mono font-bold text-sm">{voucherChangeResult.pin}</p>
                        {voucherChangeResult.serial && (
                          <p className="text-[11px] text-amber-700">
                            Série: {voucherChangeResult.serial}
                          </p>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingOp}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-md transition disabled:opacity-50"
                    >
                      {submittingOp
                        ? 'A depositar...'
                        : depositSource === 'VOUCHER'
                        ? 'Depositar com KeshPin'
                        : 'Depositar (Exige PIN)'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleWithdrawSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Valor a Levantar (MT)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={withdrawAmountMT}
                          onChange={(e) => setWithdrawAmountMT(e.target.value)}
                          placeholder="Ex: 150"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Motivo
                        </label>
                        <input
                          type="text"
                          value={withdrawReason}
                          onChange={(e) => setWithdrawReason(e.target.value)}
                          placeholder="Ex: Compra de mantimentos"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submittingOp}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold shadow-md transition disabled:opacity-50"
                    >
                      {submittingOp ? 'A processar...' : 'Levantar para Minha Carteira'}
                    </button>
                  </form>
                )}
              </div>

              {/* Pending Withdrawal Requests */}
              <div className="kesh-surface p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-500" />
                    Pedidos de Levantamento Pendentes ({groupDetail.pending_requests.length})
                  </h4>
                </div>

                {groupDetail.pending_requests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Não há pedidos pendentes de aprovação neste grupo.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {groupDetail.pending_requests.map((req) => {
                      const canDecide = isGroupAdmin && req.requester_user_id !== user?.id;
                      const isDeciding = decidingReqId === req.id;

                      return (
                        <div
                          key={req.id}
                          className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                                {req.requester_name
                                  ? maskFullName(req.requester_name)
                                  : 'Membro do Grupo'}
                              </span>
                              <span className="text-sm font-black text-emerald-700 tabular-nums">
                                {formatMT(req.amount_cents)} MT
                              </span>
                            </div>
                            {req.reason && (
                              <p className="text-[11px] text-slate-600">{req.reason}</p>
                            )}
                            {req.requester_user_id === user?.id && (
                              <span className="text-[10px] font-bold text-amber-800">
                                Criado por si • aguarda outro administrador (4-olhos)
                              </span>
                            )}
                          </div>

                          {canDecide && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isDeciding}
                                onClick={() => void handleDecideRequest(req.id, 'APPROVED')}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 transition disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aprovar</span>
                              </button>
                              <button
                                type="button"
                                disabled={isDeciding}
                                onClick={() => void handleDecideRequest(req.id, 'REJECTED')}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1 transition disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Recusar</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Members List */}
            <div className="kesh-surface p-5 space-y-3.5">
              <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Membros ({groupDetail.members.length})
              </h4>

              <div className="divide-y divide-slate-100">
                {groupDetail.members.map((m) => {
                  const rawName = m.full_name || m.name || m.username || 'Membro';
                  const displayName = m.user_id === user?.id ? `${rawName} (Eu)` : maskFullName(rawName);
                  const idDigits = formatKeshIdDigits(m.kesh_id);
                  const roleUp = (m.role || 'MEMBER').toUpperCase();

                  return (
                    <div key={m.user_id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {displayName}
                        </p>
                        {idDigits !== '—' && (
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                            ID {idDigits}
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          roleUp === 'OWNER'
                            ? 'bg-amber-100 text-amber-900'
                            : roleUp === 'ADMIN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {roleUp}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      ) : (
        /* ==================== GROUPS LIST + CREATE + JOIN ==================== */
        <div className="space-y-5">
          {/* Create Form (collapsible) */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateGroup}
              className="kesh-surface p-5 sm:p-6 space-y-4 animate-kesh-pop"
            >
              <h3 className="text-sm font-extrabold text-slate-900">Nova Carteira de Grupo</h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome do Grupo
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ex: Família Matsinhe"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tipo</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as GroupType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="FAMILY">Família</option>
                    <option value="FRIENDS">Amigos</option>
                    <option value="WORK">Trabalho</option>
                    <option value="OTHER">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Regra de Levantamento
                  </label>
                  <select
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value as WithdrawRule)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="APPROVAL_REQUIRED">Requer aprovação do admin</option>
                    <option value="ALL">Todos podem levantar</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-50"
                >
                  {creating ? 'A criar...' : 'Criar Carteira'}
                </button>
              </div>
            </form>
          )}

          {/* Join by Invite Code Bar */}
          <form
            onSubmit={handleJoinGroup}
            className="kesh-surface p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="flex items-center gap-2.5 flex-1">
              <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Entrar com código de convite (ex: GRP-XXXXXX)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs sm:text-sm uppercase tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
            <button
              type="submit"
              disabled={joining}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition disabled:opacity-50"
            >
              {joining ? 'A entrar...' : 'Entrar no Grupo'}
            </button>
          </form>

          {/* Groups Grid */}
          {loadingList ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="kesh-surface py-12 px-6 text-center space-y-3">
              <Users className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-sm font-extrabold text-slate-900">
                Ainda não participa em nenhum grupo
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Crie uma carteira partilhada para família, xitique ou equipa, ou entre com um código GRP-XXXXXX.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Grupo</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className="kesh-surface p-5 text-left hover:border-emerald-400 transition space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase">
                      {groupTypeLabel(g.group_type || g.type)}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                      {g.invite_code}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">{g.name}</h3>
                    <p className="text-[11px] text-slate-500">
                      {ruleLabel(g.withdraw_rule || g.withdrawal_rule)}
                      {typeof g.member_count === 'number' ? ` • ${g.member_count} membro(s)` : ''}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">Saldo</span>
                    <span className="text-xl font-black text-emerald-700 tabular-nums">
                      {formatMT(g.balance_cents || 0)} <span className="text-xs">MT</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PIN Confirm Modal for Group Deposits */}
      <PinConfirmModal
        isOpen={pinModalOpen}
        title="Autorizar Depósito no Grupo"
        recipient={groupDetail?.name || 'Carteira de Grupo'}
        amountCents={depositCents}
        purpose={depositNote}
        pinType="TX"
        token={token}
        onConfirmed={(verifiedPin) => executeDeposit(verifiedPin)}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  );
};
