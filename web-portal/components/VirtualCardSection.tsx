// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT } from '../lib/api';
import {
  CreditCard,
  Wifi,
  Snowflake,
  Copy,
  Check,
  Store,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ShieldCheck,
  ScanLine,
  RefreshCw,
  BadgeCheck,
  Crown,
  Sparkles,
  Building2,
  ArrowUpRight,
} from 'lucide-react';

interface AccountStatusData {
  user_id: string;
  account_type: string;
  verification_badge: string;
  bi_number: string;
  role: string;
  verified_at?: string;
}

interface CardTheme {
  name: string;
  label: string;
  gradient: string;
  border: string;
  accentText: string;
  glow: string;
  balanceText: string;
  icon: 'emerald' | 'pro' | 'gold' | 'navy' | 'crown';
}

function resolveCardTheme(role?: string, accountType?: string): CardTheme {
  const r = (role || '').toUpperCase();
  const t = (accountType || '').toUpperCase();

  // SUPER_ADMIN always gets Master Crown
  if (r === 'SUPER_ADMIN') {
    return {
      name: 'Kesh Master Crown',
      label: 'MASTER FIXIT • ADMIN',
      gradient: 'bg-gradient-to-br from-neutral-950 via-stone-900 to-amber-950',
      border: 'border-2 border-amber-400/70',
      accentText: 'text-amber-300',
      glow: 'bg-amber-400/20',
      balanceText: 'text-amber-300',
      icon: 'crown',
    };
  }
  if (r === 'AGENT_POS' || r === 'AGENT' || t === 'AGENT') {
    return {
      name: 'Kesh Agente Gold',
      label: 'REDE AGENTE POS',
      gradient: 'bg-gradient-to-br from-amber-600 via-amber-700 to-slate-900',
      border: 'border border-amber-300/40',
      accentText: 'text-amber-200',
      glow: 'bg-amber-300/25',
      balanceText: 'text-amber-100',
      icon: 'gold',
    };
  }
  if (
    r === 'MERCHANT_ADMIN' ||
    t === 'BUSINESS' ||
    t === 'VERIFIED_BUSINESS' ||
    t === 'ENTERPRISE'
  ) {
    return {
      name: 'Kesh Business Navy',
      label: 'CONTA EMPRESARIAL',
      gradient: 'bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950',
      border: 'border border-slate-300/35 ring-1 ring-white/20',
      accentText: 'text-sky-200',
      glow: 'bg-slate-200/15',
      balanceText: 'text-sky-200',
      icon: 'navy',
    };
  }
  if (t === 'PRO' || r === 'PRO') {
    return {
      name: 'Kesh Pro Obsidian',
      label: 'CONTA PRO',
      gradient: 'bg-gradient-to-br from-zinc-900 via-neutral-900 to-emerald-950',
      border: 'border border-emerald-400/60 ring-2 ring-emerald-400/40',
      accentText: 'text-emerald-300',
      glow: 'bg-emerald-400/20',
      balanceText: 'text-emerald-300',
      icon: 'pro',
    };
  }
  return {
    name: 'Kesh Emerald',
    label: 'CONTA PESSOAL',
    gradient: 'bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-950',
    border: 'border border-emerald-400/30',
    accentText: 'text-emerald-200',
    glow: 'bg-emerald-300/20',
    balanceText: 'text-amber-300',
    icon: 'emerald',
  };
}

function getVerificationBadgeInfo(badge?: string): { label: string; style: string } | null {
  switch ((badge || '').toUpperCase()) {
    case 'IDENTITY_VERIFIED':
      return {
        label: 'Identidade Verificada',
        style: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
      };
    case 'PRO_VERIFIED':
      return {
        label: 'Conta Pro',
        style: 'bg-emerald-400/25 text-emerald-200 border-emerald-300/60',
      };
    case 'BUSINESS_VERIFIED':
      return {
        label: 'Negócio Verificado',
        style: 'bg-sky-400/25 text-sky-100 border-sky-300/50',
      };
    default:
      return null;
  }
}

interface VirtualCardData {
  id: string;
  card_number: string;
  formatted_number: string;
  barcode_value: string;
  cardholder_name: string;
  nfc_tag: string;
  status: 'ACTIVE' | 'FROZEN' | 'BLOCKED';
}

interface CardApprovalReq {
  id: string;
  merchant_name: string;
  amount_cents: number;
  purpose: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'EXPIRED';
  expires_at: string;
  created_at: string;
}

// Código de barras SVG nítido determinístico (zero dependências externas)
const MinimalBarcodeSVG: React.FC<{ value: string }> = ({ value }) => {
  const bars: JSX.Element[] = [];
  let x = 8;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const pattern = [
      (code % 3) + 1,
      ((code >> 2) % 2) + 1,
      ((code >> 3) % 3) + 1,
      ((code >> 5) % 2) + 1,
    ];
    pattern.forEach((w, idx) => {
      if (idx % 2 === 0) {
        bars.push(<rect key={`${i}-${idx}`} x={x} y={6} width={w * 1.4} height={48} fill="#0f172a" />);
      }
      x += w * 1.4 + 1.5;
    });
  }
  return (
    <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200 inline-block shadow-inner">
      <svg viewBox={`0 0 ${Math.max(x + 8, 160)} 60`} className="w-60 h-14 mx-auto">
        {bars}
      </svg>
      <p className="text-center font-mono text-xs font-black tracking-[0.22em] text-slate-800 mt-1">
        {value}
      </p>
    </div>
  );
};

export const VirtualCardSection: React.FC = () => {
  const { user, token, balanceCents, refreshProfile } = useAuth();
  const isMerchantOrAgent =
    user?.role === 'AGENT_POS' || user?.role === 'MERCHANT_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [tab, setTab] = useState<'mycard' | 'charge'>('mycard');
  const [card, setCard] = useState<VirtualCardData | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<CardApprovalReq[]>([]);
  const [merchantRequests, setMerchantRequests] = useState<CardApprovalReq[]>([]);

  const [copiedNum, setCopiedNum] = useState(false);
  const [togglingFreeze, setTogglingFreeze] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Account verification & upgrade state
  const [accountStatus, setAccountStatus] = useState<AccountStatusData | null>(null);
  const [upgradeTarget, setUpgradeTarget] = useState<'PRO' | 'BUSINESS' | 'VERIFIED_BUSINESS'>('PRO');
  const [biOrNuit, setBiOrNuit] = useState('');
  const [requestingUpgrade, setRequestingUpgrade] = useState(false);

  // Merchant charge form
  const [scanInput, setScanInput] = useState('');
  const [chargeMT, setChargeMT] = useState('150');
  const [chargePurpose, setChargePurpose] = useState('Pagamento presencial em loja');
  const [sendingReq, setSendingReq] = useState(false);

  const loadAccountStatus = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: AccountStatusData = await res.json();
        setAccountStatus(data);
        if (data.bi_number) setBiOrNuit(data.bi_number);
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadCard = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setCard(await res.json());
    } catch {
      // Ignore
    }
  }, [token]);

  const loadPendingApprovals = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPendingApprovals(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadMerchantRequests = useCallback(async () => {
    if (!token || !isMerchantOrAgent) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/requests/merchant`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMerchantRequests(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    }
  }, [token, isMerchantOrAgent]);

  useEffect(() => {
    loadCard();
    loadPendingApprovals();
    loadAccountStatus();
    if (isMerchantOrAgent) loadMerchantRequests();
  }, [loadCard, loadPendingApprovals, loadAccountStatus, loadMerchantRequests, isMerchantOrAgent]);

  const handleRequestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setRequestingUpgrade(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/upgrade-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_account_type: upgradeTarget,
          bi_or_nuit: biOrNuit.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao submeter pedido de upgrade.');
      setAccountStatus(data);
      setFeedback({
        type: 'success',
        text: `Pedido de upgrade para ${upgradeTarget.replace('_', ' ')} submetido com sucesso!`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao submeter pedido.',
      });
    } finally {
      setRequestingUpgrade(false);
    }
  };

  // Polling estilo Capitec a cada 3s para aprovações pendentes & estado na loja
  useEffect(() => {
    const timer = setInterval(() => {
      loadPendingApprovals();
      if (isMerchantOrAgent && tab === 'charge') loadMerchantRequests();
    }, 3000);
    return () => clearInterval(timer);
  }, [loadPendingApprovals, loadMerchantRequests, isMerchantOrAgent, tab]);

  const handleToggleFreeze = async () => {
    setTogglingFreeze(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/toggle-freeze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao alterar estado do cartão.');
      setCard(data);
      setFeedback({
        type: 'success',
        text: data.status === 'FROZEN' ? 'Cartão congelado com sucesso.' : 'Cartão reativado com sucesso!',
      });
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao atualizar cartão.' });
    } finally {
      setTogglingFreeze(false);
    }
  };

  const handleDecide = async (reqId: string, decision: 'APPROVED' | 'DECLINED') => {
    setDecidingId(reqId);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/${reqId}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao processar aprovação.');

      setFeedback({
        type: 'success',
        text:
          decision === 'APPROVED'
            ? `Pagamento aprovado! Novo saldo: ${formatMT(data.new_balance_cents)} MT.`
            : 'Pedido recusado com segurança.',
      });
      await Promise.all([loadPendingApprovals(), refreshProfile()]);
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Falha na decisão.' });
    } finally {
      setDecidingId(null);
    }
  };

  const handleSendChargeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountCents = Math.round(Number(chargeMT) * 100);
    if (!amountCents || amountCents <= 0) {
      setFeedback({ type: 'error', text: 'Introduza um valor válido em MT.' });
      return;
    }
    setSendingReq(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/request-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          card_identifier: scanInput.trim(),
          amount_cents: amountCents,
          purpose: chargePurpose,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar pedido.');

      setFeedback({
        type: 'success',
        text: `Pedido enviado para aprovação do cliente (${formatMT(data.amount_cents)} MT). Aguardando confirmação estilo Capitec...`,
      });
      setScanInput('');
      await loadMerchantRequests();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao enviar pedido.' });
    } finally {
      setSendingReq(false);
    }
  };

  const copyCardNumber = async () => {
    if (!card) return;
    await navigator.clipboard.writeText(card.card_number);
    setCopiedNum(true);
    setTimeout(() => setCopiedNum(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Urgent Capitec-style In-App Approval Banner */}
      {pendingApprovals.map((req) => (
        <div
          key={req.id}
          className="bg-slate-950 text-white rounded-3xl p-5 sm:p-6 border-2 border-amber-400 shadow-2xl animate-kesh-pop"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                <ShieldCheck className="w-3.5 h-3.5" />
                Pedido de Aprovação (Estilo Capitec)
              </span>
              <h3 className="text-lg font-black mt-1">
                {req.merchant_name} solicitou{' '}
                <span className="text-emerald-400">{formatMT(req.amount_cents)} MT</span>
              </h3>
              <p className="text-xs text-slate-300">Finalidade: {req.purpose}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => handleDecide(req.id, 'DECLINED')}
                disabled={decidingId === req.id}
                className="px-4 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <XCircle className="w-4 h-4" /> Recusar
              </button>
              <button
                onClick={() => handleDecide(req.id, 'APPROVED')}
                disabled={decidingId === req.id}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-lg transition"
              >
                <CheckCircle2 className="w-4 h-4" /> Aprovar Agora
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Main Card Container */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="flex border-b border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => { setTab('mycard'); setFeedback(null); }}
            className={`flex-1 py-3.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
              tab === 'mycard' ? 'bg-white text-emerald-700 border-b-2 border-emerald-600' : 'text-slate-500'
            }`}
          >
            <CreditCard className="w-4 h-4" /> Meu Cartão Virtual Kesh
          </button>

          {isMerchantOrAgent && (
            <button
              type="button"
              onClick={() => { setTab('charge'); setFeedback(null); }}
              className={`flex-1 py-3.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
                tab === 'charge' ? 'bg-white text-emerald-700 border-b-2 border-emerald-600' : 'text-slate-500'
              }`}
            >
              <ScanLine className="w-4 h-4" /> Cobrar por Cartão (Agente / Loja)
            </button>
          )}
        </div>

        <div className="p-6">
          {feedback && (
            <div
              className={`mb-5 p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: MEU CARTÃO VIRTUAL */}
          {tab === 'mycard' && card && (() => {
            const theme = resolveCardTheme(accountStatus?.role || user?.role, accountStatus?.account_type);
            const badgeInfo = getVerificationBadgeInfo(accountStatus?.verification_badge);

            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
                  {/* Role-Styled Metallic Digital Card */}
                  <div
                    className={`relative rounded-3xl p-6 sm:p-7 text-white shadow-2xl overflow-hidden transition-all ${
                      card.status === 'FROZEN'
                        ? 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 border border-slate-500/40 opacity-90'
                        : `${theme.gradient} ${theme.border}`
                    }`}
                  >
                    {/* Subtle silver shimmer for Business Navy */}
                    {theme.icon === 'navy' && card.status !== 'FROZEN' && (
                      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent pointer-events-none" />
                    )}
                    <div
                      className={`absolute -right-10 -top-10 w-44 h-44 rounded-full blur-2xl pointer-events-none ${theme.glow}`}
                    />
                    <div className="flex items-start justify-between gap-2 mb-5 relative">
                      <div>
                        <span className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-1 ${theme.accentText}`}>
                          {theme.icon === 'crown' && <Crown className="w-3.5 h-3.5" />}
                          {theme.icon === 'pro' && <Sparkles className="w-3.5 h-3.5" />}
                          {theme.icon === 'navy' && <Building2 className="w-3.5 h-3.5" />}
                          {theme.label}
                        </span>
                        <span className="text-lg font-black tracking-tight block mt-0.5">
                          {theme.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Wifi className={`w-5 h-5 rotate-90 ${theme.accentText}`} />
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            card.status === 'ACTIVE'
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : 'bg-sky-400/20 text-sky-200'
                          }`}
                        >
                          {card.status === 'ACTIVE' ? 'ATIVO' : 'CONGELADO'}
                        </span>
                      </div>
                    </div>

                    {/* Verification Badge on Card */}
                    <div className="mb-4 relative">
                      {badgeInfo ? (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full border backdrop-blur-sm ${badgeInfo.style}`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          {badgeInfo.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full border bg-white/10 text-white/80 border-white/20">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Conta Não Verificada
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between mb-6 relative">
                      <p className="font-mono text-xl sm:text-2xl font-bold tracking-[0.14em]">
                        {card.formatted_number}
                      </p>
                      <button
                        onClick={copyCardNumber}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
                        title="Copiar número do cartão"
                      >
                        {copiedNum ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex items-end justify-between relative">
                      <div>
                        <span className="text-[10px] uppercase text-white/70 block">Titular</span>
                        <span className="text-sm font-bold">{card.cardholder_name}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-white/70 block">Saldo Disponível</span>
                        <span className={`text-xl font-black ${theme.balanceText}`}>
                          {formatMT(balanceCents)} MT
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Barcode + Freeze Controls */}
                  <div className="text-center space-y-5">
                    <p className="text-xs text-slate-600 font-medium">
                      Apresente este <strong>código de barras</strong>, o <strong>número do cartão</strong> ou aproxime via <strong>NFC</strong> ao agente/loja.
                      Receberá um pedido instantâneo para <strong>aprovar nesta tela</strong> (estilo Capitec).
                    </p>

                    <MinimalBarcodeSVG value={card.barcode_value} />

                    <div className="flex flex-wrap justify-center gap-3">
                      <button
                        onClick={handleToggleFreeze}
                        disabled={togglingFreeze}
                        className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition ${
                          card.status === 'ACTIVE'
                            ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                        }`}
                      >
                        <Snowflake className="w-4 h-4" />
                        {card.status === 'ACTIVE' ? 'Congelar Cartão' : 'Descongelar Cartão'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Compact Account Type & Verification Upgrade Bar */}
                <form
                  onSubmit={handleRequestUpgrade}
                  className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <BadgeCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900">
                        Tipo de Conta & Selo de Verificação
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Atual:{' '}
                        <span className="font-bold text-slate-700">
                          {accountStatus?.account_type || 'PERSONAL'}
                        </span>
                        {badgeInfo ? ` • ${badgeInfo.label}` : ' • Submeta BI/NUIT para verificar'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <select
                      value={upgradeTarget}
                      onChange={(e) =>
                        setUpgradeTarget(e.target.value as 'PRO' | 'BUSINESS' | 'VERIFIED_BUSINESS')
                      }
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      aria-label="Tipo de conta desejado"
                    >
                      <option value="PRO">Conta Pro (Obsidian)</option>
                      <option value="BUSINESS">Negócio (Business Navy)</option>
                      <option value="VERIFIED_BUSINESS">Negócio Verificado</option>
                    </select>

                    <input
                      type="text"
                      value={biOrNuit}
                      onChange={(e) => setBiOrNuit(e.target.value)}
                      placeholder="Nº BI ou NUIT"
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-800 w-full sm:w-40 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      required
                    />

                    <button
                      type="submit"
                      disabled={requestingUpgrade}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50 transition whitespace-nowrap"
                    >
                      {requestingUpgrade ? 'A enviar...' : 'Pedir Upgrade'}
                      <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                    </button>
                  </div>
                </form>
              </div>
            );
          })()}

          {/* TAB 2: AGENTE / LOJA COBRAR POR CARTÃO */}
          {tab === 'charge' && isMerchantOrAgent && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleSendChargeRequest} className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Faça scan do código de barras (<code>KVC-...</code>) ou digite o número de 16 dígitos (<code>5077...</code>).
                  O cliente receberá uma notificação de aprovação instantânea.
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Código de Barras / Número do Cartão</label>
                  <input
                    type="text"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Ex: KVC-12345678 ou 5077 1234 5678 9012"
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-mono text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valor (MT)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={chargeMT}
                      onChange={(e) => setChargeMT(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Finalidade</label>
                    <input
                      type="text"
                      value={chargePurpose}
                      onChange={(e) => setChargePurpose(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sendingReq}
                  className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black shadow-lg disabled:opacity-50 transition"
                >
                  {sendingReq ? 'A enviar pedido...' : 'Enviar Pedido de Aprovação'}
                </button>
              </form>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-extrabold uppercase text-slate-500 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5" /> Pedidos Enviados (Tempo Real)
                  </h3>
                  <button onClick={loadMerchantRequests} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {merchantRequests.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">Nenhum pedido enviado ainda.</p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {merchantRequests.map((r) => (
                      <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-slate-800">{r.purpose}</p>
                          <p className="text-[10px] text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {formatMT(r.amount_cents)} MT
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                            r.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'DECLINED' || r.status === 'EXPIRED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.status === 'APPROVED'
                            ? '✓ APROVADO'
                            : r.status === 'PENDING'
                            ? 'Aguardando...'
                            : r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
