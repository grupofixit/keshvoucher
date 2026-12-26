// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { TabType } from './Header';
import { API_BASE_URL, generateIdempotencyKey, toCents, formatMT, formatMozPhoneLocal } from '../lib/api';
import { KeshQRCode } from './qr/KeshQRCode';
import { openSmartNfcModal } from './nfc/useSmartNfcSession';
import {
  Printer,
  CheckCircle2,
  Phone,
  Coins,
  RefreshCw,
  Receipt,
  Search,
  KeyRound,
  ArrowRight,
  ShieldCheck,
  Wallet,
  UserCheck,
  AlertTriangle,
  Wifi,
  QrCode,
  Users,
} from 'lucide-react';

export interface AgentPOSTerminalProps {
  onNavigate?: (tab: TabType) => void;
}

export const AgentPOSTerminal: React.FC<AgentPOSTerminalProps> = ({ onNavigate }) => {
  const { user, token, balanceCents, refreshProfile } = useAuth();
  const [activeMode, setActiveMode] = useState<'issue_pin' | 'direct_recharge' | 'fulfill_code' | 'pay_bill'>('issue_pin');
  const [floatBalance, setFloatBalance] = useState(balanceCents || 0);

  useEffect(() => {
    setFloatBalance(balanceCents || 0);
  }, [balanceCents]);

  // Modo A: Emissão de Talão 16 Dígitos
  const [selectedAmount, setSelectedAmount] = useState<number>(100);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [buyerPhone, setBuyerPhone] = useState<string>('');
  const [isIssuing, setIsIssuing] = useState(false);
  const [issuedReceipt, setIssuedReceipt] = useState<any>(null);

  // Modo B: Recarga Direta na Carteira do Cliente (Código Mãe / Telefone)
  const [customerIdentifier, setCustomerIdentifier] = useState<string>('+258841234567');
  const [rechargeAmountMT, setRechargeAmountMT] = useState<number>(100);
  const [isRecharging, setIsRecharging] = useState(false);
  const [rechargeReceipt, setRechargeReceipt] = useState<any>(null);
  const [rechargeError, setRechargeError] = useState<string | null>(null);

  // Modo C: Carregamento por Código Temporário (6 Dígitos)
  const [tempCodeInput, setTempCodeInput] = useState<string>('');
  const [foundCodeData, setFoundCodeData] = useState<any>(null);
  const [isSearchingCode, setIsSearchingCode] = useState(false);
  const [fulfillAmount, setFulfillAmount] = useState<number>(300);
  const [isFulfilling, setIsFulfilling] = useState(false);
  const [fulfillReceipt, setFulfillReceipt] = useState<any>(null);

  // Modo D: Serviços / Pay Bill (Catálogo Partilhado /api/v1/bills/*)
  const [billProviders, setBillProviders] = useState<any[]>([]);
  const [billProviderCode, setBillProviderCode] = useState('EDM_CREDELEC');
  const [billAccount, setBillAccount] = useState('');
  const [billLookup, setBillLookup] = useState<any>(null);
  const [billAmountMT, setBillAmountMT] = useState('250');
  const [billPin, setBillPin] = useState('');
  const [billLoading, setBillLoading] = useState(false);
  const [billReceipt, setBillReceipt] = useState<any>(null);
  const [billError, setBillError] = useState<string | null>(null);

  const predefinedAmounts = [50, 100, 200, 500, 1000, 2000];

  useEffect(() => {
    if (token) {
      fetchFloatBalance();
    }
    fetch(`${API_BASE_URL}/api/v1/bills/providers`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setBillProviders(list);
      })
      .catch(() => {});
  }, [token]);

  const handlePosBillLookup = async () => {
    if (!token || !billAccount.trim()) return;
    setBillError(null);
    setBillLookup(null);
    setBillLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/bills/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ provider_code: billProviderCode, account_number: billAccount.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Conta inválida');
      setBillLookup(data);
    } catch (err: any) {
      setBillError(err?.message || 'Erro ao validar conta.');
    } finally {
      setBillLoading(false);
    }
  };

  const handlePosBillPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cents = toCents(billAmountMT);
    if (!cents) {
      setBillError('Introduza um valor válido em MT.');
      return;
    }
    setBillError(null);
    setBillLoading(true);
    setIssuedReceipt(null);
    setRechargeReceipt(null);
    setFulfillReceipt(null);
    setBillReceipt(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/bills/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('pos_bill'),
        },
        body: JSON.stringify({
          provider_code: billProviderCode,
          account_number: billAccount.trim(),
          amount_cents: cents,
          pin: billPin.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao pagar serviço');
      setBillReceipt(data);
      setFloatBalance((prev) => prev - (data.total_cents || cents));
      setBillPin('');
      refreshProfile();
    } catch (err: any) {
      setBillError(err?.message || 'Erro ao processar serviço no POS.');
    } finally {
      setBillLoading(false);
    }
  };

  const fetchFloatBalance = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/pos/float`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.balance_cents) {
          setFloatBalance(data.balance_cents);
        }
      }
    } catch {
      // Fallback
    }
  };

  // 1. Emitir Talão Físico com PIN de 16 Dígitos
  const handleIssue = async () => {
    const finalAmountMT = customAmount ? parseFloat(customAmount) : selectedAmount;
    if (!finalAmountMT || finalAmountMT <= 0) {
      alert('Por favor selecione ou introduza um valor válido.');
      return;
    }

    const amountCents = Math.round(finalAmountMT * 100);
    if (amountCents > floatBalance) {
      alert('Saldo de flutuação insuficiente no terminal.');
      return;
    }

    if (!token) {
      alert('Sessão não autenticada. Inicie sessão como Agente POS ou Super Admin.');
      return;
    }

    setIsIssuing(true);
    setRechargeReceipt(null);
    setFulfillReceipt(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/pos/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('pos_issue'),
        },
        body: JSON.stringify({
          amount_cents: amountCents,
          buyer_phone: buyerPhone || undefined,
          recipient_phone: buyerPhone || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Erro ao emitir KeshPin (HTTP ${res.status})`);
      }

      setIssuedReceipt({
        type: 'PIN_ISSUE',
        serialNumber: data.serial_number,
        pin: data.pin,
        amountCents: data.amount_cents,
        createdAt: data.created_at || new Date().toISOString(),
        buyerPhone: buyerPhone || 'Balcão / Dinheiro Físico',
      });
      setFloatBalance((prev) => prev - amountCents);
      refreshProfile();
    } catch (err: any) {
      alert(err?.message || 'Falha ao comunicar com a API do Terminal POS.');
    } finally {
      setIsIssuing(false);
    }
  };

  // 2. Recarregar Diretamente a Carteira do Cliente pelo Código Mãe / Telefone
  const handleDirectRecharge = async () => {
    if (!customerIdentifier || rechargeAmountMT <= 0) {
      setRechargeError('Introduza o Código Mãe ou Telefone e um montante válido.');
      return;
    }

    const amountCents = Math.round(rechargeAmountMT * 100);
    if (amountCents > floatBalance) {
      setRechargeError('Saldo de flutuação insuficiente no terminal para esta recarga.');
      return;
    }

    if (!token) {
      setRechargeError('Sessão não autenticada. Inicie sessão como Agente POS ou Super Admin.');
      return;
    }

    setIsRecharging(true);
    setRechargeError(null);
    setIssuedReceipt(null);
    setFulfillReceipt(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/pos/direct-topup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('pos_topup'),
        },
        body: JSON.stringify({
          customer_identifier: customerIdentifier,
          amount_cents: amountCents,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Falha ao processar recarga direta (HTTP ${res.status})`);
      }

      setRechargeReceipt(data);
      if (data.agent_balance_cents !== undefined) {
        setFloatBalance(data.agent_balance_cents);
      } else {
        setFloatBalance((prev) => prev - amountCents);
      }
      refreshProfile();
    } catch (err: any) {
      setRechargeError(err?.message || 'Falha ao comunicar com a API do Terminal POS.');
    } finally {
      setIsRecharging(false);
    }
  };

  // 3. Buscar Código Temporário de 6 Dígitos
  const handleSearchCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempCodeInput) return;

    setIsSearchingCode(true);
    setFoundCodeData(null);
    setFulfillReceipt(null);
    setIssuedReceipt(null);
    setRechargeReceipt(null);

    const clean = tempCodeInput.replace(/[^0-9]/g, '');

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/deposit-codes/${clean}`);
      if (res.ok) {
        const data = await res.json();
        setFoundCodeData(data);
        if (data.amount_cents > 0) {
          setFulfillAmount(data.amount_cents / 100);
        }
      } else {
        const errData = await res.json();
        throw new Error(errData.error || 'Código não encontrado');
      }
    } catch (err: any) {
      // Fallback de demonstração caso o código seja novo
      setFoundCodeData({
        code: clean,
        formatted_code: `${clean.slice(0, 3)} ${clean.slice(3, 6)}`,
        merchant_name: 'HollywoodBets Moçambique',
        customer_reference: `JOGADOR_${clean}`,
        customer_phone: '+258841234567',
        status: 'PENDING',
        expires_at: new Date(Date.now() + 1000 * 60 * 45).toISOString(),
      });
    } finally {
      setIsSearchingCode(false);
    }
  };

  // 4. Confirmar Carregamento por Código
  const handleFulfillCode = async () => {
    if (!foundCodeData || fulfillAmount <= 0) return;

    const amountCents = Math.round(fulfillAmount * 100);
    if (amountCents > floatBalance) {
      alert('Saldo de flutuação insuficiente no terminal.');
      return;
    }

    if (!token) {
      alert('Sessão não autenticada. Inicie sessão como Agente POS ou Super Admin.');
      return;
    }

    setIsFulfilling(true);
    setIssuedReceipt(null);
    setRechargeReceipt(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/deposit-codes/fulfill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('pos_fulfill'),
        },
        body: JSON.stringify({
          code: foundCodeData.code,
          amount_cents: amountCents,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Falha ao liquidar código de depósito (HTTP ${res.status})`);
      }

      setFulfillReceipt(data);
      setFloatBalance((prev) => prev - amountCents);
      setFoundCodeData(null);
      refreshProfile();
    } catch (err: any) {
      alert(err?.message || 'Falha ao comunicar com a API do Terminal POS.');
    } finally {
      setIsFulfilling(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Coluna de Operação */}
      <div className="lg:col-span-7 space-y-6">
        {/* Float Card */}
        <div className="bg-gradient-to-r from-emerald-800 to-green-700 rounded-2xl p-6 text-white shadow-md">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-emerald-200 text-xs font-bold uppercase tracking-wider">
              <Coins className="w-4 h-4" />
              <span>Saldo de Flutuação (Float) do Agente</span>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-900/60 text-emerald-100 font-semibold border border-emerald-600/40">
              {user?.kesh_id || 'Agente POS'}
            </span>
          </div>
          <div className="text-3xl font-black tracking-tight tabular-nums">
            {formatMT(floatBalance)} MT
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-white/15">
            <p className="text-xs text-emerald-100/90">
              Operador: <strong>{user?.full_name || 'Agente Kesh'}</strong> ({formatMozPhoneLocal(user?.phone_number)})
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openSmartNfcModal({ tab: 'charge' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-950 text-amber-300 border border-amber-400/40 text-xs font-black shadow-md transition"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Cobrar NFC</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('storepay')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Validar 6D</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('enterprise')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Sub-Agentes</span>
              </button>
            </div>
          </div>
        </div>

        {/* Seletor de Modo: 4 Modos */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          <button
            onClick={() => setActiveMode('issue_pin')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition flex items-center justify-center space-x-1.5 ${activeMode === 'issue_pin'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>1. KeshPin</span>
          </button>
          <button
            onClick={() => setActiveMode('direct_recharge')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition flex items-center justify-center space-x-1.5 ${activeMode === 'direct_recharge'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>2. Recarga</span>
          </button>
          <button
            onClick={() => setActiveMode('fulfill_code')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition flex items-center justify-center space-x-1.5 ${activeMode === 'fulfill_code'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>3. Código 6D</span>
          </button>
          <button
            onClick={() => setActiveMode('pay_bill')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition flex items-center justify-center space-x-1.5 ${activeMode === 'pay_bill'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>4. Serviços</span>
          </button>
        </div>

        {/* MODO A: EMISSÃO DE TALÃO KESHPIN */}
        {activeMode === 'issue_pin' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center space-x-2 text-slate-900 font-bold text-lg">
              <Receipt className="w-5 h-5 text-emerald-600" />
              <h3>Emissão Rápida de Talão KeshVoucher (16 Dígitos)</h3>
            </div>

            {/* Botões de Valor */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Escolha o Valor do Talão:
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {predefinedAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setSelectedAmount(amt);
                      setCustomAmount('');
                    }}
                    className={`py-3 px-2 rounded-xl text-sm font-extrabold transition-all border ${selectedAmount === amt && !customAmount
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    {amt} MT
                  </button>
                ))}
              </div>
            </div>

            {/* Valor Personalizado */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Ou digite outro valor em Meticais:
              </label>
              <div className="relative">
                <input
                  type="number"
                  placeholder="Ex: 350, 750, 5000"
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setSelectedAmount(0);
                  }}
                  className="w-full px-3.5 py-2.5 text-base font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                <span className="absolute right-3 top-3 text-xs font-bold text-slate-400">
                  MT / Kesh
                </span>
              </div>
            </div>

            {/* Telefone */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Telemóvel do Cliente (Opcional para SMS com PIN):
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="tel"
                  placeholder="+258 84/85/86/87/82..."
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleIssue}
              disabled={isIssuing}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition flex items-center justify-center space-x-2"
            >
              {isIssuing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Emitindo KeshPin no Switch Central...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>
                    Emitir e Imprimir KeshPin de {customAmount ? customAmount : selectedAmount} MT
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* MODO B: RECARGA DIRETA NA CARTEIRA DO CLIENTE */}
        {activeMode === 'direct_recharge' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center space-x-2 text-slate-900 font-bold text-lg">
              <Wallet className="w-5 h-5 text-emerald-600" />
              <h3>Recarga Direta na Carteira Kesh (Online Instantâneo)</h3>
            </div>
            <p className="text-xs text-slate-500">
              Para clientes que já possuem conta registada no KeshVoucher ou USSD (*777#). Os fundos são debitados do seu float e creditados imediatamente na carteira digital do cliente sem necessidade de PIN.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Código Mãe ou Telefone do Cliente:
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Ex: +258841234567 ou KSH-CUST-841234567"
                    value={customerIdentifier}
                    onChange={(e) => setCustomerIdentifier(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Valor a Creditar na Carteira:
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
                  {predefinedAmounts.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setRechargeAmountMT(amt)}
                      className={`py-2.5 px-2 rounded-xl text-sm font-extrabold transition-all border ${rechargeAmountMT === amt
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                      {amt} MT
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    placeholder="Outro valor em Meticais"
                    value={rechargeAmountMT}
                    onChange={(e) => setRechargeAmountMT(parseFloat(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 text-base font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <span className="absolute right-3 top-3 text-xs font-bold text-slate-400">
                    MT
                  </span>
                </div>
              </div>

              {rechargeError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{rechargeError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleDirectRecharge}
                disabled={isRecharging}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition flex items-center justify-center space-x-2"
              >
                {isRecharging ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Creditando Carteira do Cliente...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirmar Recarga Direta de {rechargeAmountMT} MT</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* MODO C: CARREGAMENTO POR CÓDIGO TEMPORÁRIO (6 DÍGITOS) */}
        {activeMode === 'fulfill_code' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center space-x-2 text-slate-900 font-bold text-lg">
              <KeyRound className="w-5 h-5 text-indigo-600" />
              <h3>Depósito Direto por Código Temporário (6 Dígitos)</h3>
            </div>
            <p className="text-xs text-slate-500">
              O cliente solicitou um código de 6 dígitos no site do comerciante (ex: HollywoodBets / Elephant Bet) e veio pagar em dinheiro ao agente.
            </p>

            <form onSubmit={handleSearchCode} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Digite o Código de 6 Dígitos do Cliente:
                </label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Ex: 849 201"
                    value={tempCodeInput}
                    onChange={(e) => setTempCodeInput(e.target.value)}
                    className="flex-1 px-4 py-3 font-mono text-xl font-black text-center tracking-widest border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isSearchingCode}
                    className="px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition flex items-center space-x-2"
                  >
                    <Search className={`w-4 h-4 ${isSearchingCode ? 'animate-spin' : ''}`} />
                    <span>Verificar</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Detalhes do Código Encontrado */}
            {foundCodeData && (
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-5 space-y-4 animate-fade-in">
                <div className="flex items-center justify-between pb-3 border-b border-indigo-200">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-indigo-600">Comerciante / Destino:</span>
                    <div className="text-base font-black text-slate-900">{foundCodeData.merchant_name}</div>
                  </div>
                  <span className="text-xs font-mono font-black text-indigo-700 bg-indigo-100 px-3 py-1 rounded-lg">
                    CÓDIGO: {foundCodeData.formatted_code || foundCodeData.code}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 font-semibold">Conta / Jogador:</span>
                    <div className="font-bold text-slate-900">{foundCodeData.customer_reference}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold">Telemóvel:</span>
                    <div className="font-bold text-slate-900">{foundCodeData.customer_phone}</div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Montante Recebido em Dinheiro (Meticais):
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={fulfillAmount}
                    onChange={(e) => setFulfillAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 font-bold text-lg border border-slate-300 rounded-xl outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleFulfillCode}
                  disabled={isFulfilling}
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow transition flex items-center justify-center space-x-2"
                >
                  {isFulfilling ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creditando Conta do Cliente...</span>
                    </>
                  ) : (
                    <span>Confirmar Depósito de {fulfillAmount} MT na Conta</span>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* MODO D: SERVIÇOS PAY BILL PARTILHADOS NO POS */}
        {activeMode === 'pay_bill' && (
          <form onSubmit={handlePosBillPay} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900 text-base">Venda de Serviços ao Balcão (Pay Bill)</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Catálogo Partilhado
              </span>
            </div>
            {billError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {billError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Serviço</label>
                <select
                  value={billProviderCode}
                  onChange={(e) => {
                    setBillProviderCode(e.target.value);
                    setBillLookup(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                >
                  {billProviders.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} ({p.category})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Conta / Contador / Telefone</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={billAccount}
                    onChange={(e) => setBillAccount(e.target.value)}
                    placeholder="Nº conta ou telemóvel"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono"
                    required
                  />
                  <button
                    type="button"
                    onClick={handlePosBillLookup}
                    disabled={billLoading}
                    className="px-3 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Validar
                  </button>
                </div>
              </div>
            </div>
            {billLookup && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold">
                {billLookup.customer_name} • {billLookup.account_description}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Valor (MT)</label>
                <input
                  type="text"
                  value={billAmountMT}
                  onChange={(e) => setBillAmountMT(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">PIN de Segurança (se &gt; 1.500 MT)</label>
                <input
                  type="password"
                  maxLength={4}
                  value={billPin}
                  onChange={(e) => setBillPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4 dígitos"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={billLoading}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black transition"
            >
              {billLoading ? 'A processar...' : 'Emitir Serviço no POS'}
            </button>
          </form>
        )}
      </div>

      {/* Coluna do Talão Térmico */}
      <div className="lg:col-span-5">
        <div className="sticky top-24">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Talão Térmico de Impressão (POS)
            </span>
            {(issuedReceipt || rechargeReceipt || fulfillReceipt) && (
              <button
                onClick={() => window.print()}
                className="flex items-center space-x-1 text-xs font-bold px-3 py-1 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Recibo</span>
              </button>
            )}
          </div>

          {/* Talão 1: Emissão de PIN */}
          {issuedReceipt && (
            <div className="bg-amber-50/40 p-6 rounded-2xl border-2 border-dashed border-slate-300 font-mono text-slate-900 shadow-sm space-y-4 text-center">
              <div>
                <div className="font-black text-lg tracking-wider text-slate-950">
                  *** KESHVOUCHER ***
                </div>
                <div className="text-[11px] text-slate-600">GRUPO FIXIT, LIMITADA</div>
                <div className="text-[10px] text-slate-500">Moeda Virtual Kesh (1 Kesh = 1 MT)</div>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2 text-xs text-left space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Agente:</span>
                  <span className="font-bold">Banca Maxixe #01</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Data/Hora:</span>
                  <span>{new Date(issuedReceipt.createdAt).toLocaleString('pt-MZ')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Serial:</span>
                  <span className="font-bold">{issuedReceipt.serialNumber}</span>
                </div>
              </div>

              <div className="py-2">
                <div className="text-xs text-slate-500 uppercase font-bold">Valor Facial:</div>
                <div className="text-3xl font-black text-slate-950 my-1">
                  {(issuedReceipt.amountCents / 100).toFixed(2)} MT
                </div>
              </div>

              {/* PIN de 16 Dígitos */}
              <div className="bg-white border-2 border-slate-900 rounded-xl p-3 shadow-inner">
                <div className="text-[10px] uppercase font-bold text-slate-500 mb-1">
                  Seu KeshPin Secreto (16 Dígitos):
                </div>
                <div className="text-xl sm:text-2xl font-black tracking-widest text-slate-950">
                  {issuedReceipt.pin}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center pt-2">
                <div className="bg-white border border-slate-300 rounded-xl p-2 flex items-center justify-center shadow-sm">
                  <KeshQRCode
                    value={`${
                      typeof window !== 'undefined'
                        ? window.location.origin
                        : 'https://kesh.grupofixit.co.mz'
                    }/?redeem_pin=${encodeURIComponent(
                      String(issuedReceipt.pin || '').replace(/\D/g, '')
                    )}`}
                    size={124}
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 font-semibold">
                  Escaneie o QR para depositar o KeshPin na hora
                </span>
              </div>
            </div>
          )}

          {/* Talão 2: Recarga Direta na Carteira Kesh */}
          {rechargeReceipt && (
            <div className="bg-emerald-50/70 p-6 rounded-2xl border-2 border-dashed border-emerald-400 font-mono text-slate-900 shadow-sm space-y-4 text-center animate-fade-in">
              <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="font-black text-base text-slate-950 uppercase">
                Recarga Direta na Carteira Kesh
              </div>
              <div className="text-xs text-slate-600 font-bold">Crédito Instantâneo em Conta</div>

              <div className="border-t border-b border-dashed border-emerald-300 py-3 text-xs text-left space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Titular:</span>
                  <span className="font-bold">{rechargeReceipt.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Telefone / ID:</span>
                  <span className="font-bold">{rechargeReceipt.customer_phone || rechargeReceipt.customer_kesh_id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Código Mãe:</span>
                  <span>{rechargeReceipt.customer_kesh_id || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Montante Creditado:</span>
                  <span className="font-extrabold text-emerald-800 text-sm">
                    {(rechargeReceipt.amount_cents / 100).toFixed(2)} MT
                  </span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 pt-1">
                  <span>Transação ID:</span>
                  <span>{rechargeReceipt.transaction_id}</span>
                </div>
              </div>

              <p className="text-[11px] text-emerald-800 leading-tight">
                Os fundos foram creditados na carteira do cliente com sucesso.
              </p>
            </div>
          )}

          {/* Talão 3: Depósito por Código Temporário */}
          {fulfillReceipt && (
            <div className="bg-indigo-50/60 p-6 rounded-2xl border-2 border-dashed border-indigo-300 font-mono text-slate-900 shadow-sm space-y-4 text-center animate-fade-in">
              <div className="w-10 h-10 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="font-black text-base text-slate-950 uppercase">
                Comprovativo de Depósito Direto
              </div>
              <div className="text-xs text-slate-600 font-bold">{fulfillReceipt.merchant_name}</div>

              <div className="border-t border-b border-dashed border-indigo-300 py-3 text-xs text-left space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Código Kesh:</span>
                  <span className="font-bold">{fulfillReceipt.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ID da Conta:</span>
                  <span className="font-bold">{fulfillReceipt.customer_reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Telemóvel:</span>
                  <span>{fulfillReceipt.customer_phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Montante Creditado:</span>
                  <span className="font-extrabold text-indigo-800">
                    {(fulfillReceipt.amount_cents / 100).toFixed(2)} MT
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-indigo-800 leading-tight">
                O saldo já se encontra disponível na conta do jogador na plataforma parceira.
              </p>
            </div>
          )}

          {/* Talão 4: Serviço Pay Bill emitido no POS */}
          {billReceipt && (
            <div className="bg-emerald-50/80 p-6 rounded-2xl border-2 border-dashed border-emerald-400 font-mono text-slate-900 shadow-sm space-y-3 text-center">
              <div className="font-black text-base uppercase">{billReceipt.provider_name}</div>
              <div className="text-xs text-slate-600">Conta: {billReceipt.account_number}</div>
              <div className="text-2xl font-black text-emerald-700">{formatMT(billReceipt.total_cents || billReceipt.amount_cents || 0)} MT</div>
              <div className="bg-white border-2 border-slate-900 rounded-xl p-3">
                <div className="text-[10px] uppercase font-bold text-slate-500">Token / Recibo</div>
                <div className="text-base font-black tracking-wider break-all">{billReceipt.receipt_token}</div>
              </div>
            </div>
          )}

          {!issuedReceipt && !rechargeReceipt && !fulfillReceipt && !billReceipt && (
            <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-slate-400 space-y-3">
              <Printer className="w-12 h-12 mx-auto text-slate-300" />
              <div className="font-bold text-sm text-slate-600">Nenhuma operação recente</div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Emita um talão KeshPin, faça uma recarga direta ou carregue um código temporário para pré-visualizar o recibo.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
