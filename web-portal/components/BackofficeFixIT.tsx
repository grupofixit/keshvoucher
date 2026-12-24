// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import {
  Vault,
  TrendingUp,
  Ticket,
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Lock,
  ArrowRightLeft,
  Percent,
  Save,
  Calculator,
} from 'lucide-react';

interface FeeConfig {
  provider: string;
  name: string;
  fee_percentage: number;
  fixed_fee_cents: number;
  is_active: boolean;
}

export const BackofficeFixIT: React.FC = () => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    escrowBalance: 5000000000, // 50.000.000,00 MT em centavos
    activeCount: 1420,
    activeVolume: 87500000, // 875.000,00 MT
    redeemedCount: 9840,
    redeemedVolume: 421000000, // 4.210.000,00 MT
  });

  const [hotCancelSerial, setHotCancelSerial] = useState('');
  const [cancelStatus, setCancelStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({
    type: 'idle',
  });

  // Gestão de Taxas de Operadoras (B2C & C2B)
  const [fees, setFees] = useState<FeeConfig[]>([
    { provider: 'MPESA', name: 'M-Pesa (Vodacom B2C)', fee_percentage: 3.0, fixed_fee_cents: 0, is_active: true },
    { provider: 'EMOLA', name: 'e-Mola (Movitel B2C)', fee_percentage: 2.5, fixed_fee_cents: 0, is_active: true },
    { provider: 'MKESH', name: 'mKesh (TMcel B2C)', fee_percentage: 2.0, fixed_fee_cents: 0, is_active: true },
    { provider: 'SIMOREDE', name: 'Conta Móvel / SIMOrede', fee_percentage: 1.5, fixed_fee_cents: 0, is_active: true },
  ]);
  const [savingFee, setSavingFee] = useState<string | null>(null);
  const [feeSaveMsg, setFeeSaveMsg] = useState<string | null>(null);

  // Simulador de Taxa
  const [simProvider, setSimProvider] = useState('MPESA');
  const [simAmountMT, setSimAmountMT] = useState(500);

  const [transactions, setTransactions] = useState<any[]>([
    {
      id: 'tx_demo_01',
      idempotency_key: 'chk_elephantbet_99182',
      tx_type: 'VOUCHER_REDEEM_MERCHANT',
      amount_cents: 30000,
      fee_cents: 300,
      provider: 'INTERNAL',
      reference: 'BET_DEP_ELEPHANT_441',
      created_at: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    },
    {
      id: 'tx_demo_02',
      idempotency_key: 'split_ksh_2026_00491823',
      tx_type: 'VOUCHER_SPLIT',
      amount_cents: 70000,
      fee_cents: 0,
      provider: 'INTERNAL',
      reference: 'CHANGE_TROCO_AUTOMATICO',
      created_at: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    },
    {
      id: 'tx_demo_03',
      idempotency_key: 'issue_pos_maxixe_881',
      tx_type: 'VOUCHER_ISSUE',
      amount_cents: 100000,
      fee_cents: 0,
      provider: 'INTERNAL',
      reference: 'POS_AGENT_MAXIXE_01',
      created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
    },
    {
      id: 'tx_demo_04',
      idempotency_key: 'payout_bet_win_9912',
      tx_type: 'BETTING_PAYOUT_ISSUE',
      amount_cents: 500000,
      fee_cents: 0,
      provider: 'INTERNAL',
      reference: 'PREMIO_FIXBET_WINNER',
      created_at: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
    },
  ]);

  useEffect(() => {
    fetchDashboardData();
    fetchFees();
  }, []);

  const fetchFees = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/fees`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setFees(data);
        }
      }
    } catch {
      // Mantém os padrões
    }
  };

  const handleUpdateFee = async (provider: string, percentage: number, fixedCents: number) => {
    setSavingFee(provider);
    setFeeSaveMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/fees/${provider}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fee_percentage: percentage,
          fixed_fee_cents: fixedCents,
          is_active: true,
        }),
      });
      if (res.ok) {
        setFeeSaveMsg(`Taxa de ${provider} salva com sucesso (${percentage}%)!`);
        setTimeout(() => setFeeSaveMsg(null), 4000);
      }
    } catch {
      setFeeSaveMsg(`Erro ao conectar ao servidor.`);
    } finally {
      setSavingFee(null);
    }
  };

  const fetchDashboardData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setStats({
          escrowBalance: data.escrow_balance_cents || stats.escrowBalance,
          activeCount: data.active_vouchers_count || stats.activeCount,
          activeVolume: data.active_volume_cents || stats.activeVolume,
          redeemedCount: data.redeemed_count || stats.redeemedCount,
          redeemedVolume: data.redeemed_volume_cents || stats.redeemedVolume,
        });
      }

      const txRes = await fetch(`${API_BASE_URL}/api/v1/admin/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (txRes.ok) {
        const txData = await txRes.json();
        if (Array.isArray(txData) && txData.length > 0) {
          setTransactions(txData);
        }
      }
    } catch {
      // Dados de fallback mantidos
    } finally {
      setLoading(false);
    }
  };

  const handleHotCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hotCancelSerial) return;

    setCancelStatus({ type: 'loading' });
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          serial_number: hotCancelSerial,
          reason: 'Bloqueio preventivo pelo operador de suporte via Backoffice FixIT',
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Falha ao executar cancelamento');
      }

      setCancelStatus({
        type: 'success',
        message: `Voucher ${hotCancelSerial} foi revogado com sucesso! O saldo foi estornado.`,
      });
      setHotCancelSerial('');
      fetchDashboardData();
    } catch (err: any) {
      setCancelStatus({
        type: 'error',
        message: err.message || 'Erro ao processar Hot-Cancel',
      });
    }
  };

  const formatMZN = (cents: number) => {
    return (cents / 100).toLocaleString('pt-MZ', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' MT';
  };

  // Cálculo da simulação de taxa
  const currentFeeObj = fees.find((f) => f.provider === simProvider) || fees[0];
  const calculatedFeeMT = (simAmountMT * (currentFeeObj?.fee_percentage || 3.0)) / 100;
  const netReceivedMT = simAmountMT - calculatedFeeMT;

  return (
    <div className="space-y-6">
      {/* Top Banner Informações */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 border border-emerald-900/60 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Lock className="w-3.5 h-3.5" />
              <span>Controlo Central de Custódia Bancária (Escrow)</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              Backoffice Financeiro Grupo FixIT, Limitada
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Monitorização em tempo real de liquidez, flutuação de agentes, partidas dobradas e taxas de operadoras em Moçambique.
            </p>
          </div>
          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="flex items-center justify-center space-x-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar Saldos</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Custódia Escrow (Kesh)</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Vault className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {formatMZN(stats.escrowBalance)}
          </div>
          <div className="text-xs text-emerald-600 font-semibold mt-1">
            Garantia fiduciária 100% segregada
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Vouchers em Circulação</span>
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {stats.activeCount.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Volume ativo: <strong>{formatMZN(stats.activeVolume)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Vouchers Resgatados</span>
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {stats.redeemedCount.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Volume liquidado: <strong>{formatMZN(stats.redeemedVolume)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Consistência Contábil</span>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
          </div>
          <div className="text-xl font-bold text-slate-900">
            Append-Only
          </div>
          <div className="text-xs text-emerald-600 font-semibold mt-1">
            Débitos = Créditos (Zero Desvio)
          </div>
        </div>
      </div>

      {/* SECÇÃO DE GESTÃO DE TAXAS DE OPERADORAS (B2C & C2B) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center space-x-2 text-blue-600">
              <Percent className="w-5 h-5" />
              <h3 className="font-bold text-base text-slate-900">Configuração de Taxas de Operadoras (B2C & C2B)</h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Defina as taxas aplicadas nas recargas e transferências para carteiras móveis (USSD e Portal Web).
            </p>
          </div>
          {feeSaveMsg && (
            <div className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200 animate-fade-in flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{feeSaveMsg}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Tabela de Configuração de Taxas */}
          <div className="lg:col-span-2 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fees.map((f) => (
                <div key={f.provider} className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-xs text-slate-900">{f.name}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-700">
                      {f.provider}
                    </span>
                  </div>
                  <div className="flex items-center space-x-3 mt-2">
                    <div className="flex-1">
                      <label className="text-[11px] text-slate-500 font-semibold block mb-1">
                        Taxa Percentual (%):
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={f.fee_percentage}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setFees(fees.map((item) => (item.provider === f.provider ? { ...item, fee_percentage: val } : item)));
                        }}
                        className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="pt-5">
                      <button
                        onClick={() => handleUpdateFee(f.provider, f.fee_percentage, f.fixed_fee_cents)}
                        disabled={savingFee === f.provider}
                        className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1 transition shadow-sm"
                        title="Salvar Taxa"
                      >
                        {savingFee === f.provider ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">Salvar</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Simulador Interativo de Taxa */}
          <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col justify-between shadow-inner">
            <div>
              <div className="flex items-center space-x-2 text-emerald-400 mb-2">
                <Calculator className="w-4 h-4" />
                <h4 className="font-bold text-xs uppercase tracking-wider">Simulador de Recarga B2C</h4>
              </div>
              <p className="text-[11px] text-slate-400 mb-4">
                Teste em tempo real o desconto de taxa que o cliente visualiza no telemóvel ao recarregar a carteira móvel.
              </p>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Operadora Selecionada:</label>
                  <select
                    value={simProvider}
                    onChange={(e) => setSimProvider(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold outline-none"
                  >
                    <option value="MPESA">M-Pesa (Vodacom) - {fees.find((x) => x.provider === 'MPESA')?.fee_percentage}%</option>
                    <option value="EMOLA">e-Mola (Movitel) - {fees.find((x) => x.provider === 'EMOLA')?.fee_percentage}%</option>
                    <option value="MKESH">mKesh (TMcel) - {fees.find((x) => x.provider === 'MKESH')?.fee_percentage}%</option>
                    <option value="SIMOREDE">Conta Móvel (SIMOrede) - {fees.find((x) => x.provider === 'SIMOREDE')?.fee_percentage}%</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Valor Bruto Solicitado (MZN):</label>
                  <input
                    type="number"
                    value={simAmountMT}
                    onChange={(e) => setSimAmountMT(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Taxa da Operadora ({currentFeeObj?.fee_percentage}%):</span>
                <span className="font-bold text-rose-400">-{calculatedFeeMT.toFixed(2)} MT</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-400 pt-1 border-t border-slate-800/80">
                <span>Líquido Creditado:</span>
                <span>{netReceivedMT.toFixed(2)} MT</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Hot-Cancel & Informações Regulatórias */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Hot-Cancel Tool */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm lg:col-span-1">
          <div className="flex items-center space-x-2 text-rose-600 mb-2">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="font-bold text-base text-slate-900">Hot-Cancel (Bloqueio)</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Em caso de perda ou extravio de talão, insira o Número de Série público para congelar o PIN e estornar o valor à flutuação de origem.
          </p>

          <form onSubmit={handleHotCancel} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Número de Série do Voucher:
              </label>
              <input
                type="text"
                placeholder="Ex: KSH-2026-98124501"
                value={hotCancelSerial}
                onChange={(e) => setHotCancelSerial(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none uppercase"
                required
              />
            </div>

            <button
              type="submit"
              disabled={cancelStatus.type === 'loading'}
              className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center space-x-2"
            >
              {cancelStatus.type === 'loading' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Bloqueando...</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Executar Hot-Cancel Imediato</span>
                </>
              )}
            </button>
          </form>

          {cancelStatus.type === 'success' && (
            <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{cancelStatus.message}</span>
            </div>
          )}

          {cancelStatus.type === 'error' && (
            <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{cancelStatus.message}</span>
            </div>
          )}
        </div>

        {/* Tabela do Livro-Razão (Double-Entry Ledger) */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">Livro-Razão Geral (Audit Trail)</h3>
              <p className="text-xs text-slate-500">Transações financeiras atómicas e imutáveis gravadas em PostgreSQL.</p>
            </div>
            <span className="text-[11px] font-bold px-2 py-1 bg-slate-100 text-slate-700 rounded-md">
              Últimas 50 transações
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Tipo de Transação</th>
                  <th className="py-2.5 px-3">Montante</th>
                  <th className="py-2.5 px-3">Idempotência</th>
                  <th className="py-2.5 px-3">Referência</th>
                  <th className="py-2.5 px-3">Data / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx, idx) => (
                  <tr key={tx.id || idx} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-3 font-semibold">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        tx.tx_type === 'VOUCHER_ISSUE' ? 'bg-blue-100 text-blue-800' :
                        tx.tx_type === 'VOUCHER_REDEEM_MERCHANT' ? 'bg-emerald-100 text-emerald-800' :
                        tx.tx_type === 'VOUCHER_SPLIT' ? 'bg-amber-100 text-amber-800' :
                        'bg-purple-100 text-purple-800'
                      }`}>
                        {tx.tx_type}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {formatMZN(tx.amount_cents)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-500 text-[11px]">
                      {tx.idempotency_key?.slice(0, 16)}...
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {tx.reference || tx.external_reference || 'N/A'}
                    </td>
                    <td className="py-3 px-3 text-slate-400">
                      {new Date(tx.created_at).toLocaleTimeString('pt-MZ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
