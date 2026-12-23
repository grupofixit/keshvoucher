// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { API_BASE_URL } from '../lib/api';
import {
  Scissors,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Ticket,
  Flame,
  ArrowRight,
  Info,
  Lock,
  Receipt,
  Wallet,
} from 'lucide-react';

export const IndependentSplitSection: React.FC = () => {
  const [pin, setPin] = useState('');
  const [phone, setPhone] = useState('+258841234567');
  const [spendAmountMT, setSpendAmountMT] = useState(50);
  const [serviceName, setServiceName] = useState('Recarga M-Pesa 50 MT');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  const handleFormatPin = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16);
    const parts = raw.match(/.{1,4}/g);
    setPin(parts ? parts.join('-') : raw);
  };

  const handleSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setResult(null);

    const cleanPin = pin.replace(/\D/g, '');
    if (cleanPin.length !== 16) {
      setErrorMsg('O KeshPin deve conter exatamente 16 dígitos.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/split-independent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: cleanPin,
          spend_amount_cents: Math.round(spendAmountMT * 100),
          customer_phone: phone,
          service_name: serviceName,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao processar split');
      }

      setResult(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao comunicar com o servidor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Informações */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-900/60 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Scissors className="w-4 h-4" />
              <span>Divisão Inteligente de Saldo & Troco Instantâneo</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              Split Independente de KeshPin
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Use apenas o que precisa do seu KeshPin. O saldo remanescente é emitido imediatamente em um novo PIN e enviado por SMS para a sua Conta Kesh.
            </p>
          </div>
          <div className="bg-indigo-950/80 border border-indigo-700/50 rounded-xl p-3 flex items-center space-x-2 text-xs">
            <Lock className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-slate-300">Exclusivo para titulares de <strong>Conta Kesh</strong></span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulário de Divisão */}
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
              <Scissors className="w-5 h-5 text-indigo-600" />
              Gastar Saldo Parcial de um KeshPin
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Exemplo: Tenho um voucher de 100 MT e pretendo gastar 50 MT. O voucher original é queimado e um novo KeshPin com o troco de 50 MT é emitido.
            </p>
          </div>

          <form onSubmit={handleSplit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                KeshPin Original (16 Dígitos):
              </label>
              <input
                type="text"
                value={pin}
                onChange={(e) => handleFormatPin(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                className="w-full px-4 py-3 font-mono text-base font-black tracking-wider text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-center bg-slate-50"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Valor a Utilizar (MT):
                </label>
                <input
                  type="number"
                  min="1"
                  value={spendAmountMT}
                  onChange={(e) => setSpendAmountMT(parseFloat(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Destino do Valor Utilizado:
                </label>
                <select
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-bold border border-slate-300 rounded-xl outline-none bg-white"
                >
                  <option value="Recarga M-Pesa 50 MT">Recarga M-Pesa (Vodacom)</option>
                  <option value="Recarga e-Mola 50 MT">Recarga e-Mola (Movitel)</option>
                  <option value="Pacote de Dados 1.5GB">Pacote de Internet</option>
                  <option value="Electricidade Credelec EDM">Electricidade Credelec</option>
                  <option value="Pagamento Comerciante Kesh">Pagamento a Comerciante</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Número da sua Conta Kesh (Para receber o Novo KeshPin):
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+258841234567"
                className="w-full px-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl outline-none"
                required
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                * O titular da conta deve coincidir com o número registado no sistema Kesh.
              </span>
            </div>

            {errorMsg && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs flex items-start space-x-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Aviso do Sistema:</div>
                  <p className="leading-relaxed">{errorMsg}</p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Validando Conta & Dividindo Saldo...</span>
                </>
              ) : (
                <>
                  <Scissors className="w-4 h-4" />
                  <span>PROCESSAR DIVISÃO & EMITIR NOVO PIN DE TROCO</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Resultado do Split & Informações */}
        <div className="lg:col-span-6 space-y-4">
          {result ? (
            <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-6 shadow-lg space-y-4 animate-fade-in">
              <div className="flex items-center space-x-3 text-emerald-900 border-b border-emerald-200 pb-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 flex-shrink-0" />
                <div>
                  <h4 className="text-lg font-black">Divisão Efetuada com Sucesso!</h4>
                  <p className="text-xs text-emerald-700">
                    O KeshPin anterior foi liquidado e o novo PIN de troco foi gerado.
                  </p>
                </div>
              </div>

              {/* Comparativo de Saldo Antes e Depois */}
              <div className="p-3.5 bg-white rounded-xl border border-emerald-200 shadow-sm space-y-2">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-indigo-600" /> Resumo Financeiro da Operação:
                </div>
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Saldo Anterior</span>
                    <strong className="text-xs sm:text-sm text-slate-800">
                      {((result.previous_balance_cents || result.initial_amount_cents || 0) / 100).toFixed(2)} MT
                    </strong>
                  </div>
                  <div className="p-2 bg-rose-50 rounded-lg border border-rose-200">
                    <span className="text-[10px] text-rose-600 block">Valor Usado</span>
                    <strong className="text-xs sm:text-sm text-rose-700">
                      -{((result.spend_amount_cents || 0) / 100).toFixed(2)} MT
                    </strong>
                  </div>
                  <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200">
                    <span className="text-[10px] text-emerald-600 block">Novo Saldo (Troco)</span>
                    <strong className="text-xs sm:text-sm text-emerald-700">
                      {((result.change_amount_cents || 0) / 100).toFixed(2)} MT
                    </strong>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600 text-center font-medium bg-slate-50 p-2 rounded-lg">
                  Usaste <strong>{((result.spend_amount_cents || 0) / 100).toFixed(2)} MT</strong> e o teu novo KeshPin é de <strong>{((result.change_amount_cents || 0) / 100).toFixed(2)} MT</strong>.
                </div>
              </div>

              {/* Novo KeshPin de Troco */}
              <div className="p-4 bg-white rounded-xl border border-emerald-200 shadow-sm text-center space-y-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Novo KeshPin de Troco (Envio SMS Ativado):
                </span>
                <div className="text-xl sm:text-2xl font-mono font-black text-indigo-700 tracking-widest bg-indigo-50 py-2.5 rounded-lg border border-indigo-200">
                  {result.change_voucher_pin}
                </div>
                <div className="flex justify-between text-xs text-slate-600 pt-1">
                  <span>Série: <strong>{result.change_serial}</strong></span>
                  <span>Saldo Restante: <strong className="text-emerald-600 font-bold">{((result.change_amount_cents || 0) / 100).toFixed(2)} MT</strong></span>
                </div>
              </div>

              {/* Detalhes do Cliente */}
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
                <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                  <span className="text-slate-400 block text-[10px]">Titular da Conta Kesh:</span>
                  <span className="font-bold">{result.customer_name}</span> ({result.customer_kesh_id})
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                  <span className="text-slate-400 block text-[10px]">Serviço Pago:</span>
                  <span className="font-bold text-indigo-700">{result.service_name}</span>
                </div>
              </div>

              {result.free_spins_earned > 0 && (
                <div className="p-3 bg-amber-100 border border-amber-300 rounded-xl text-amber-950 text-xs flex items-center space-x-2">
                  <Flame className="w-5 h-5 text-amber-600 flex-shrink-0" />
                  <span>
                    Parabéns! Pela queima deste valor, ganhou <strong>+{result.free_spins_earned} Giro Gratuito</strong> na Roda da Sorte!
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Info className="w-5 h-5 text-indigo-600" />
                Por que a Conta Kesh é Obrigatória?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Para prevenir fraudes, evitar extravios e proteger os clientes em situações onde estejam a utilizar o telemóvel de terceiros, a função de divisão independente é restrita a utilizadores cadastrados na rede Kesh.
              </p>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start space-x-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 block">Envio Seguro de Troco por SMS:</span>
                    O novo KeshPin gerado é despachado via SMS exclusivamente para o número associado à Conta Kesh do titular.
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start space-x-3">
                  <Smartphone className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 block">Abertura Rápida via USSD:</span>
                    Ainda não tem conta? Marque <strong>*777#</strong> no seu telemóvel (Vodacom, Movitel ou TMcel) para criar a sua conta gratuita em menos de 1 minuto.
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start space-x-3">
                  <Flame className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900 block">Recompensas Kesh Arcade:</span>
                    Cada 100 MT queimados na divisão acumula giros extras na Roda da Sorte.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
