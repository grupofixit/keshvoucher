// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import {
  Sparkles,
  Trophy,
  RotateCw,
  HelpCircle,
  CheckCircle2,
  AlertCircle,
  Gift,
  Coins,
  PartyPopper,
  Settings,
  Flame,
  Clock,
  Frown,
} from 'lucide-react';

interface PrizeSlot {
  index: number;
  label: string;
  type: string;
  prize_cents: number;
  icon: string;
  color: string;
}

interface UserSpinStatus {
  user_phone: string;
  daily_spins_remaining: number;
  last_daily_spin_at?: string;
  burn_spins_accumulated: number;
  cents_burned_counter: number;
  total_spins_available: number;
  next_free_spin_in_cents: number;
}

export const KeshArcade: React.FC = () => {
  const { token, user, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'spin' | 'prizes_admin' | 'quiz'>('spin');

  // Spin & Win State
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinDeg, setSpinDeg] = useState(0);
  const [spinResult, setSpinResult] = useState<any>(null);
  const [userPhone, setUserPhone] = useState('+258841234567');
  const [spinError, setSpinError] = useState<string | null>(null);

  // Status dos Giros do Usuário
  const [spinStatus, setSpinStatus] = useState<UserSpinStatus>({
    user_phone: '+258841234567',
    daily_spins_remaining: 1,
    burn_spins_accumulated: 2,
    cents_burned_counter: 26500, // 265 MT queimados
    total_spins_available: 3,
    next_free_spin_in_cents: 3500, // Faltam 35 MT
  });

  // 6 Lugares da Roda da Sorte
  const [slots, setSlots] = useState<PrizeSlot[]>([
    { index: 0, label: 'Não ganhou nada', type: 'NONE', prize_cents: 0, icon: 'Frown', color: '#475569' },
    { index: 1, label: 'Gire novamente', type: 'EXTRA_SPIN', prize_cents: 0, icon: 'RotateCw', color: '#0284c7' },
    { index: 2, label: '2 Kesh', type: 'KESH', prize_cents: 200, icon: 'Coins', color: '#16a34a' },
    { index: 3, label: 'Não ganhou nada', type: 'NONE', prize_cents: 0, icon: 'Frown', color: '#64748b' },
    { index: 4, label: '5 Kesh', type: 'KESH', prize_cents: 500, icon: 'Gift', color: '#ea580c' },
    { index: 5, label: '10 Kesh', type: 'KESH', prize_cents: 1000, icon: 'Trophy', color: '#eab308' },
  ]);

  const [savingPrizes, setSavingPrizes] = useState(false);
  const [savePrizesMsg, setSavePrizesMsg] = useState<string | null>(null);

  // Quiz State
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [quizAnswered, setQuizAnswered] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  useEffect(() => {
    fetchSpinStatus();
    fetchPrizesConfig();
    fetchQuizQuestions();
  }, [userPhone]);

  const fetchSpinStatus = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/arcade/status?phone=${encodeURIComponent(userPhone)}`);
      if (res.ok) {
        const data = await res.json();
        setSpinStatus(data);
      }
    } catch {
      // Mantém fallback
    }
  };

  const fetchPrizesConfig = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/arcade/prizes`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length === 6) {
          setSlots(data);
        }
      }
    } catch {
      // Mantém os 6 padrões
    }
  };

  const handleSavePrizes = async () => {
    setSavingPrizes(true);
    setSavePrizesMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/arcade/prizes`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(slots),
      });
      if (res.ok) {
        setSavePrizesMsg('Configuração dos 6 prémios do dia salva com sucesso!');
        setTimeout(() => setSavePrizesMsg(null), 4000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setSavePrizesMsg(errData.error || 'Erro ao guardar configuração.');
      }
    } catch {
      setSavePrizesMsg('Erro ao guardar configuração.');
    } finally {
      setSavingPrizes(false);
    }
  };

  const fetchQuizQuestions = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/arcade/quiz`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data);
      }
    } catch {
      setQuestions([
        {
          id: 'q1',
          question: 'Qual é o rio mais extenso que desagua no Oceano Índico em Moçambique?',
          options: ['Rio Limpopo', 'Rio Zambeze', 'Rio Rovuma', 'Rio Save'],
          correct_index: 1,
          explanation: 'O Rio Zambeze é o mais longo e abriga a Hidroelétrica de Cahora Bassa.',
          reward_cents: 100,
        },
        {
          id: 'q2',
          question: "O que significa a expressão 'Txova' na cultura popular moçambicana?",
          options: ['Correr muito rápido', 'Empurrar / Avançar', 'Comer bastante', 'Dormir cedo'],
          correct_index: 1,
          explanation: "'Txova' significa empurrar ou dar impulso, origem de TxovaKesh!",
          reward_cents: 100,
        },
      ]);
    }
  };

  const handleSpin = async () => {
    if (isSpinning) return;
    setSpinError(null);
    setSpinResult(null);

    if (spinStatus.total_spins_available <= 0) {
      setSpinError('Não possui giros disponíveis hoje. Realize recargas ou troco de KeshPins para ganhar +1 giro a cada 100 MT queimados!');
      return;
    }

    if (!token) {
      setSpinError('Sessão não autenticada. Inicie sessão para girar a roda.');
      return;
    }

    setIsSpinning(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/arcade/spin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_phone: user?.phone_number || userPhone }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro ao processar giro');
      }

      const data = await res.json();

      // Cada quadrante tem 60 graus (360 / 6 = 60).
      // Slot 0: 0°-60° (centro 30°), Slot 1: 60°-120° (centro 90°), Slot 2: 120°-180° (centro 150°),
      // Slot 3: 180°-240° (centro 210°), Slot 4: 240°-300° (centro 270°), Slot 5: 300°-360° (centro 330°)
      const slotIndex = data.slot_index ?? 0;
      const targetCenterAngle = slotIndex * 60 + 30;
      // Ponteiro está no topo (0° / 360°), rotação no sentido horário:
      const targetDeg = 360 - targetCenterAngle;
      const totalRounds = 5 * 360; // 5 voltas completas
      const newDeg = spinDeg + totalRounds + (targetDeg - (spinDeg % 360));
      setSpinDeg(newDeg);

      setTimeout(() => {
        setSpinResult(data);
        setIsSpinning(false);
        fetchSpinStatus();
        void refreshProfile();
      }, 3500);
    } catch (err: any) {
      setIsSpinning(false);
      setSpinError(err.message || 'Falha ao aceder ao servidor de jogos.');
    }
  };

  const handleSelectOption = (idx: number) => {
    if (quizAnswered) return;
    setSelectedOpt(idx);
    setQuizAnswered(true);

    const q = questions[currentQIndex];
    if (q && idx === q.correct_index) {
      setQuizScore((prev) => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOpt(null);
    setQuizAnswered(false);
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex((prev) => prev + 1);
    } else {
      setCurrentQIndex(0);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Gamification */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 border border-amber-900/60 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-amber-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Kesh Arcade & Fidelização Moçambique</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              Roda da Sorte (Spin & Win) & Quiz Cultural
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              1 giro gratuito por dia + 1 giro a cada 100 MT queimados em vouchers. Chance calibrada de vitória em exatamente 5%!
            </p>
          </div>

          <div className="flex space-x-2 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700">
            <button
              onClick={() => setActiveTab('spin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'spin' ? 'bg-amber-500 text-slate-950 shadow font-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Roda da Sorte
            </button>
            <button
              onClick={() => setActiveTab('prizes_admin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                activeTab === 'prizes_admin' ? 'bg-amber-500 text-slate-950 shadow font-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Prémios do Dia</span>
            </button>
            <button
              onClick={() => setActiveTab('quiz')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'quiz' ? 'bg-amber-500 text-slate-950 shadow font-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Quiz Moçambique
            </button>
          </div>
        </div>
      </div>

      {/* ABA 1: RODA DA SORTE (SPIN & WIN) */}
      {activeTab === 'spin' && (
        <div className="space-y-6">
          {/* Dashboard de Giros do Utilizador */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Número de Telemóvel:
              </label>
              <input
                type="text"
                value={userPhone}
                onChange={(e) => setUserPhone(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl"
                placeholder="+258841234567"
              />
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">Giro Diário Grátis</span>
                <div className="text-base font-black text-slate-900">
                  {spinStatus.daily_spins_remaining > 0 ? (
                    <span className="text-emerald-600 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> 1 Disponível
                    </span>
                  ) : (
                    <span className="text-slate-400 text-xs">Utilizado hoje</span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">Giros por Queima (100 MT)</span>
                <div className="text-base font-black text-amber-600 flex items-center gap-1">
                  <Flame className="w-4 h-4" /> +{spinStatus.burn_spins_accumulated} Acumulados
                </div>
              </div>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-amber-800 uppercase">Total de Giros Prontos</span>
                <div className="text-2xl font-black text-amber-900">
                  {spinStatus.total_spins_available}
                </div>
              </div>
              <div className="text-[10px] font-bold text-amber-700 bg-amber-200/60 px-2 py-1 rounded-md">
                Faltam {(spinStatus.next_free_spin_in_cents / 100).toFixed(0)} MT p/ +1
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Roleta CSS Visual */}
            <div className="md:col-span-6 flex flex-col items-center justify-center p-6 bg-white rounded-2xl border border-slate-200 shadow-sm relative">
              {/* Ponteiro da Roleta */}
              <div className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[28px] border-t-amber-500 z-20 mb-[-12px] drop-shadow-md"></div>

              {/* Roleta Conic com os 6 Quadrantes Exatos (60 graus cada) */}
              <div
                className="w-64 h-64 sm:w-80 sm:h-80 rounded-full border-8 border-slate-900 shadow-2xl relative overflow-hidden flex items-center justify-center transition-all duration-[3500ms] ease-out"
                style={{
                  transform: `rotate(${spinDeg}deg)`,
                  background: `conic-gradient(
                    #475569 0deg 60deg,
                    #0284c7 60deg 120deg,
                    #16a34a 120deg 180deg,
                    #64748b 180deg 240deg,
                    #ea580c 240deg 300deg,
                    #eab308 300deg 360deg
                  )`,
                }}
              >
                {/* Rótulos dos 6 Lugares da Roda */}
                <div className="absolute inset-0 text-white font-black text-[11px] pointer-events-none">
                  <span className="absolute top-4 left-1/2 -translate-x-1/2 rotate-0">Não Ganhou</span>
                  <span className="absolute top-1/4 right-3 rotate-60">Gire Novamente</span>
                  <span className="absolute bottom-1/4 right-4 rotate-120">2 Kesh</span>
                  <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rotate-180">Não Ganhou</span>
                  <span className="absolute bottom-1/4 left-4 -rotate-120">5 Kesh</span>
                  <span className="absolute top-1/4 left-3 -rotate-60">10 Kesh</span>
                </div>

                {/* Centro da Roleta */}
                <div className="w-20 h-20 rounded-full bg-slate-900 border-4 border-amber-400 flex flex-col items-center justify-center font-black text-white text-xs z-10 shadow-inner">
                  <span className="text-[10px] text-amber-400">KESH</span>
                  <span className="text-[9px] text-slate-300">5% WIN</span>
                </div>
              </div>

              {spinError && (
                <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{spinError}</span>
                </div>
              )}

              <button
                onClick={handleSpin}
                disabled={isSpinning || spinStatus.total_spins_available <= 0}
                className="mt-6 py-3.5 px-8 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-black text-sm rounded-xl shadow-lg transition flex items-center space-x-2"
              >
                <RotateCw className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
                <span>{isSpinning ? 'Girando a Roleta...' : 'GIRAR RODA DA SORTE'}</span>
              </button>
            </div>

            {/* Resultado & Regras */}
            <div className="md:col-span-6 space-y-4">
              {/* Card de Resultado */}
              {spinResult && (
                <div
                  className={`p-6 rounded-2xl border shadow-lg animate-fade-in ${
                    spinResult.won
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : spinResult.prize_type === 'EXTRA_SPIN'
                      ? 'bg-blue-50 border-blue-300 text-blue-950'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center space-x-3 mb-3">
                    {spinResult.won ? (
                      <PartyPopper className="w-7 h-7 text-emerald-600" />
                    ) : spinResult.prize_type === 'EXTRA_SPIN' ? (
                      <RotateCw className="w-7 h-7 text-blue-600" />
                    ) : (
                      <Frown className="w-7 h-7 text-slate-500" />
                    )}
                    <div>
                      <h4 className="font-black text-lg">
                        {spinResult.prize_label}
                      </h4>
                      <p className="text-xs">{spinResult.message}</p>
                    </div>
                  </div>

                  {spinResult.voucher_pin && (
                    <div className="mt-4 p-4 bg-white rounded-xl border border-emerald-200 shadow-sm space-y-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        KeshVoucher Promocional Emitido:
                      </span>
                      <div className="text-lg font-mono font-black text-emerald-700 tracking-wider">
                        {spinResult.voucher_pin}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Série: <strong>{spinResult.voucher_serial}</strong> | Valor: <strong>{(spinResult.prize_cents / 100).toFixed(2)} MT</strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Informações Matemáticas e Regras */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Mecânica Oficial dos 6 Quadrantes da Roda
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  A Roda da Sorte possui 6 posições fixas com probabilidades matemáticas estritas:
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-700">2x Não Ganhou:</span> 80% chance
                  </div>
                  <div className="p-2.5 bg-blue-50 rounded-lg border border-blue-200">
                    <span className="font-bold text-blue-800">1x Gire Novamente:</span> 15% chance
                  </div>
                  <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 col-span-2">
                    <span className="font-black text-emerald-800">3x Prémios em Kesh (2, 5 ou 10 Kesh):</span> Exatamente 5.0% de probabilidade combinada!
                  </div>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-600" />
                    Regra da Queima:
                  </div>
                  <p>
                    A cada <strong>100.00 MT</strong> utilizados em recargas móveis, pacotes ou trocos de vouchers, o cliente ganha automaticamente <strong>+1 Giro Gratuito</strong>!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: CONFIGURAÇÃO DE PRÉMIOS DO DIA (ADMIN) */}
      {activeTab === 'prizes_admin' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center space-x-2 text-amber-600">
                <Settings className="w-5 h-5" />
                <h3 className="font-bold text-base text-slate-900">Configuração dos 6 Lugares de Prémios do Dia</h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Configure os brindes e posições dos 6 quadrantes da Roda da Sorte.
              </p>
            </div>
            {savePrizesMsg && (
              <div className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200 flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{savePrizesMsg}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {slots.map((s, idx) => (
              <div key={idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black px-2 py-0.5 rounded text-white" style={{ backgroundColor: s.color }}>
                    Lugar #{idx + 1}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Tipo: {s.type}
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Rótulo Exibido:</label>
                  <input
                    type="text"
                    value={s.label}
                    onChange={(e) => {
                      const newSlots = [...slots];
                      newSlots[idx].label = e.target.value;
                      setSlots(newSlots);
                    }}
                    className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Valor em Kesh (Centavos):</label>
                  <input
                    type="number"
                    value={s.prize_cents}
                    onChange={(e) => {
                      const newSlots = [...slots];
                      newSlots[idx].prize_cents = parseInt(e.target.value) || 0;
                      setSlots(newSlots);
                    }}
                    className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Equivalente: {(s.prize_cents / 100).toFixed(2)} MZN
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              onClick={handleSavePrizes}
              disabled={savingPrizes}
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl shadow-sm transition flex items-center space-x-2"
            >
              {savingPrizes ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Salvar Configuração dos Prémios do Dia</span>
            </button>
          </div>
        </div>
      )}

      {/* ABA 3: QUIZ MOÇAMBIQUE */}
      {activeTab === 'quiz' && (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
                Pergunta {currentQIndex + 1} de {questions.length}
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-1">
                {questions[currentQIndex]?.question}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Pontuação</span>
              <div className="text-xl font-black text-emerald-600">{quizScore} pts</div>
            </div>
          </div>

          {/* Opções */}
          <div className="space-y-3">
            {questions[currentQIndex]?.options.map((opt: string, idx: number) => {
              const isSelected = selectedOpt === idx;
              const isCorrect = idx === questions[currentQIndex].correct_index;

              let btnClass = 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800';
              if (quizAnswered) {
                if (isCorrect) {
                  btnClass = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold';
                } else if (isSelected) {
                  btnClass = 'bg-rose-50 border-rose-400 text-rose-950';
                }
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleSelectOption(idx)}
                  disabled={quizAnswered}
                  className={`w-full p-4 rounded-xl border text-left text-sm transition flex items-center justify-between ${btnClass}`}
                >
                  <span>{opt}</span>
                  {quizAnswered && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                </button>
              );
            })}
          </div>

          {quizAnswered && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 animate-fade-in">
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>Explicação Cultural:</strong> {questions[currentQIndex]?.explanation}
              </p>
              <div className="flex justify-end">
                <button
                  onClick={handleNextQuestion}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition"
                >
                  Próxima Pergunta &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
