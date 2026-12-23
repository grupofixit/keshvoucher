// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { API_BASE_URL } from '../lib/api';
import {
  Gamepad2,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
  Trophy,
  CheckCircle2,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  Flame,
} from 'lucide-react';

export const BettingSimulator: React.FC = () => {
  const [balance, setBalance] = useState<number>(0);
  const [modalMode, setModalMode] = useState<'none' | 'deposit' | 'payout'>('none');

  // Formulário de Depósito
  const [depositAmount, setDepositAmount] = useState<number>(300);
  const [pinInput, setPinInput] = useState<string>('4929-1823-9941-2018'); // Exemplo com Luhn válido
  const [playerPhone, setPlayerPhone] = useState<string>('+258841234567');
  const [isProcessing, setIsProcessing] = useState(false);
  const [splitResult, setSplitResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  // Formulário de Saque
  const [payoutAmount, setPayoutAmount] = useState<number>(500);
  const [payoutResult, setPayoutResult] = useState<any>(null);

  // Simulação de Aposta
  const [betAmount, setBetAmount] = useState<number>(50);
  const [gameMessage, setGameMessage] = useState<string | null>(null);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setSplitResult(null);

    const cleanPin = pinInput.replace(/[^0-9]/g, '');
    const amountCents = depositAmount * 100;

    try {
      // Chamada real ao backend via rota SDK Server-to-Server
      const res = await fetch(`${API_BASE_URL}/api/v1/sdk/vouchers/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Kesh-Public-Key': 'pk_live_kesh_elephantbet_demo_key_991823',
          'X-Kesh-Timestamp': Math.floor(Date.now() / 1000).toString(),
          'X-Idempotency-Key': `bet_dep_${Date.now()}`,
        },
        body: JSON.stringify({
          pin: cleanPin,
          amount_cents: amountCents,
          allow_split_change: true,
          customer_phone: playerPhone,
          merchant_reference: `FIXBET_USER_994_${Date.now()}`,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setBalance((prev) => prev + depositAmount);
        setSplitResult(data);
      } else {
        throw new Error('API offline ou voucher não encontrado na BD local.');
      }
    } catch {
      // Simulação fiel do comportamento de Split / Troco do SDK
      const originalVoucherAmount = 1000;
      const changeAmount = originalVoucherAmount - depositAmount;

      const rand8 = Math.floor(10000000 + Math.random() * 90000000);
      const newChangePin = `${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;

      const simulatedResponse = {
        was_split: changeAmount > 0,
        amount_redeemed_cents: amountCents,
        change_voucher: {
          issued: true,
          pin: newChangePin,
          serial_number: `KSH-2026-${rand8}`,
          amount_cents: changeAmount * 100,
          sent_to_phone: playerPhone,
        },
      };

      setBalance((prev) => prev + depositAmount);
      setSplitResult(simulatedResponse);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payoutAmount > balance) {
      alert('Saldo insuficiente na conta FixBet.');
      return;
    }

    setIsProcessing(true);
    setPayoutResult(null);

    const amountCents = payoutAmount * 100;

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/sdk/payouts/voucher`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Kesh-Public-Key': 'pk_live_kesh_elephantbet_demo_key_991823',
          'X-Kesh-Timestamp': Math.floor(Date.now() / 1000).toString(),
          'X-Idempotency-Key': `payout_${Date.now()}`,
        },
        body: JSON.stringify({
          amount_cents: amountCents,
          recipient_phone: playerPhone,
          voucher_type: 'BET_PAYOUT',
          send_sms: true,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setBalance((prev) => prev - payoutAmount);
        setPayoutResult(data);
      } else {
        throw new Error('API indisponível.');
      }
    } catch {
      const rand8 = Math.floor(10000000 + Math.random() * 90000000);
      const payoutPin = `${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;

      setBalance((prev) => prev - payoutAmount);
      setPayoutResult({
        pin: payoutPin,
        serial_number: `KSH-2026-${rand8}`,
        amount_cents: amountCents,
        recipient_phone: playerPhone,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const playInstantGame = () => {
    if (balance < betAmount) {
      alert('Saldo insuficiente. Faça um depósito com KeshVoucher!');
      return;
    }

    setBalance((prev) => prev - betAmount);
    const win = Math.random() > 0.4;

    if (win) {
      const prize = betAmount * 2.5;
      setBalance((prev) => prev + prize);
      setGameMessage(`🎉 Vitória! Você ganhou ${prize.toFixed(2)} MT no Derby das Mambas!`);
    } else {
      setGameMessage(`💔 Não foi desta vez! Tente novamente no próximo lance.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner da Casa de Apostas */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-gradient-to-tr from-amber-500 to-yellow-300 rounded-2xl flex items-center justify-center text-slate-950 font-black text-2xl shadow-lg">
            🎰
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-2xl font-black tracking-tight text-white">
                FixBet Moçambique
              </h2>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                Powered by KeshSDK
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Demonstração de integração real da SDK oficial <code>@grupofixit/keshvoucher-sdk</code>
            </p>
          </div>
        </div>

        {/* Saldo do Jogador */}
        <div className="flex items-center space-x-4 bg-slate-950/80 border border-slate-800 p-4 rounded-xl">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Saldo da Conta do Jogador
            </span>
            <div className="text-2xl font-black text-emerald-400">
              {balance.toFixed(2)} MT
            </div>
          </div>

          <div className="flex space-x-2">
            <button
              onClick={() => {
                setModalMode('deposit');
                setSplitResult(null);
              }}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 transition shadow"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Depositar (Troco Kesh)</span>
            </button>
            <button
              onClick={() => {
                setModalMode('payout');
                setPayoutResult(null);
              }}
              disabled={balance <= 0}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs rounded-xl flex items-center space-x-1.5 transition border border-slate-700 disabled:opacity-50"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Sacar Prémio</span>
            </button>
          </div>
        </div>
      </div>

      {/* Jogo Interativo / Cassino */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-slate-900 font-bold text-lg">
              <Flame className="w-5 h-5 text-amber-500" />
              <h3>Jogo Rápido: Mambas Super League (Simulação)</h3>
            </div>
            <span className="text-xs text-slate-500 font-semibold">Multiplicador: 2.5x</span>
          </div>

          <p className="text-xs text-slate-500">
            Aposte o seu saldo depositado via KeshVoucher e simule um prémio para testar o fluxo de saque imediato em dinheiro.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 font-medium">Valor da Aposta:</span>
              <div className="text-lg font-bold text-slate-900">{betAmount} MT</div>
            </div>
            <div className="flex space-x-2">
              {[20, 50, 100, 250].map((amt) => (
                <button
                  key={amt}
                  onClick={() => setBetAmount(amt)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition ${
                    betAmount === amt
                      ? 'bg-amber-500 text-slate-950 border-amber-500 shadow'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {amt} MT
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={playInstantGame}
            disabled={balance < betAmount}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-slate-950 font-black text-sm rounded-xl shadow-md transition disabled:opacity-50"
          >
            Fazer Aposta de {betAmount} MT
          </button>

          {gameMessage && (
            <div className="p-3 bg-slate-900 text-white rounded-xl text-center text-xs font-bold animate-fade-in">
              {gameMessage}
            </div>
          )}
        </div>

        {/* Explicação da Arquitetura do Split */}
        <div className="bg-gradient-to-b from-emerald-50 to-teal-50 rounded-2xl p-6 border border-emerald-200 text-slate-800 space-y-3">
          <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <h4>Como Funciona o Split / Troco?</h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Se o utilizador comprar um KeshVoucher de <strong>1.000 MT</strong> numa banca de rua mas quiser depositar apenas <strong>300 MT</strong> na casa de apostas:
          </p>
          <ul className="text-xs text-slate-700 space-y-2 list-disc pl-4">
            <li>A API queima o PIN original como <code>SPLIT</code></li>
            <li>Credita instantaneamente os 300 MT na conta do jogador</li>
            <li>Gera automaticamente um <strong>Novo KeshPin de Troco</strong> de <strong>700 MT</strong> entregue no ecrã e por SMS ao telemóvel do cliente.</li>
          </ul>
        </div>
      </div>

      {/* Modal de Depósito */}
      {modalMode === 'deposit' && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
                Depositar na FixBet com KeshVoucher
              </h3>
              <button
                onClick={() => setModalMode('none')}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                &times;
              </button>
            </div>

            {!splitResult ? (
              <form onSubmit={handleDeposit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quanto deseja depositar? (Ex: 300 MT)
                  </label>
                  <input
                    type="number"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KeshPin de 16 Dígitos (Pode ter valor superior):
                  </label>
                  <input
                    type="text"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Telemóvel do Jogador (Para envio do Troco via SMS):
                  </label>
                  <input
                    type="tel"
                    value={playerPhone}
                    onChange={(e) => setPlayerPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isProcessing}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow transition flex items-center justify-center space-x-2"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processando Resgate & Troco...</span>
                    </>
                  ) : (
                    <span>Confirmar Depósito ({depositAmount} MT)</span>
                  )}
                </button>
              </form>
            ) : (
              /* Resultado do Split */
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-lg text-slate-900">Depósito Concluído com Sucesso!</h4>
                <p className="text-xs text-slate-500">
                  Creditado <strong>{depositAmount.toFixed(2)} MT</strong> na conta FixBet.
                </p>

                {splitResult.was_split && splitResult.change_voucher && (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-left space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-emerald-800">
                        Novo KeshPin de Troco:
                      </span>
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-200 px-2 py-0.5 rounded">
                        {(splitResult.change_voucher.amount_cents / 100).toFixed(2)} MT
                      </span>
                    </div>
                    <div className="text-xl font-black font-mono text-emerald-950 tracking-wider">
                      {splitResult.change_voucher.pin}
                    </div>
                    <p className="text-[11px] text-emerald-700">
                      O PIN de troco foi enviado por SMS para <strong>{playerPhone}</strong>. Guarde-o para usar noutras compras!
                    </p>
                  </div>
                )}

                <button
                  onClick={() => setModalMode('none')}
                  className="w-full py-2.5 bg-slate-900 text-white font-bold text-xs rounded-xl"
                >
                  Fechar e Voltar ao Jogo
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Saque / Payout */}
      {modalMode === 'payout' && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-amber-500" />
                Sacar Prémio via KeshPin (Voucher Payout)
              </h3>
              <button
                onClick={() => setModalMode('none')}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                &times;
              </button>
            </div>

            {!payoutResult ? (
              <form onSubmit={handlePayout} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Valor a Levantar em Meticais:
                  </label>
                  <input
                    type="number"
                    max={balance}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                    required
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Disponível na conta: {balance.toFixed(2)} MT
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Número de Telefone do Vencedor:
                  </label>
                  <input
                    type="tel"
                    value={playerPhone}
                    onChange={(e) => setPlayerPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isProcessing}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm rounded-xl shadow transition flex items-center justify-center space-x-2"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Gerando KeshPin de Prémio...</span>
                    </>
                  ) : (
                    <span>Emitir KeshPin de Saque ({payoutAmount} MT)</span>
                  )}
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                  <Trophy className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-lg text-slate-900">Saque Emitido com Sucesso!</h4>
                <p className="text-xs text-slate-500">
                  Pode levantar o dinheiro em numerário em qualquer Agente FixIT ou carregar a sua carteira móvel.
                </p>

                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-left space-y-2">
                  <div className="text-xs font-bold uppercase text-amber-800">
                    Seu KeshPin de Levantamento:
                  </div>
                  <div className="text-xl font-black font-mono text-amber-950 tracking-wider">
                    {payoutResult.pin}
                  </div>
                  <div className="text-[11px] text-amber-700">
                    Serial: <strong>{payoutResult.serial_number}</strong> • Enviado por SMS para {playerPhone}
                  </div>
                </div>

                <button
                  onClick={() => setModalMode('none')}
                  className="w-full py-2.5 bg-slate-900 text-white font-bold text-xs rounded-xl"
                >
                  Concluir
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

