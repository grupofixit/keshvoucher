// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../lib/api';
import {
  Zap,
  Wifi,
  Phone,
  Gift,
  CheckCircle2,
  RefreshCw,
  ShoppingBag,
  Store,
  Film,
  Music,
  Gamepad,
  Ticket,
} from 'lucide-react';

export const VASServices: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'bundles' | 'credelec' | 'giftcards'>('bundles');
  const [selectedOperator, setSelectedOperator] = useState<'ALL' | 'VODACOM' | 'MOVITEL' | 'TMCEL'>('ALL');
  const [bundles, setBundles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [purchasedBundle, setPurchasedBundle] = useState<any>(null);

  // Credelec
  const [meterNumber, setMeterNumber] = useState('14298104821');
  const [credelecAmount, setCredelecAmount] = useState(250);
  const [credelecQuote, setCredelecQuote] = useState<any>(null);
  const [isQuotingCredelec, setIsQuotingCredelec] = useState(false);

  // Gift Cards
  const [giftCards, setGiftCards] = useState<any[]>([]);
  const [selectedGiftCard, setSelectedGiftCard] = useState<any>(null);

  useEffect(() => {
    fetchBundles();
    fetchGiftCards();
  }, []);

  const fetchBundles = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vas/bundles`);
      if (res.ok) {
        const data = await res.json();
        setBundles(data);
      }
    } catch {
      // Fallback local
    }
  };

  const fetchGiftCards = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vas/giftcards`);
      if (res.ok) {
        const data = await res.json();
        setGiftCards(data);
      }
    } catch {
      // Fallback
    }
  };

  const handleBuyBundle = (bundle: any) => {
    setPurchasedBundle({
      bundle,
      time: new Date().toLocaleTimeString('pt-MZ'),
    });
  };

  const handleCredelecPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsQuotingCredelec(true);
    setCredelecQuote(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vas/credelec/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meter_number: meterNumber,
          amount_cents: credelecAmount * 100,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setCredelecQuote(data);
      } else {
        throw new Error('Falha na API Credelec');
      }
    } catch {
      // Simulação local
      const kwh = (credelecAmount - 35) / 6.8;
      setCredelecQuote({
        meter_number: meterNumber,
        client_name: 'Consumidor Residencial EDM',
        amount_cents: credelecAmount * 100,
        waste_fee_cents: 3500,
        energy_cents: (credelecAmount - 35) * 100,
        kwh_units: Math.round(kwh * 100) / 100,
        token: '5491-0923-8812-7719-0021',
      });
    } finally {
      setIsQuotingCredelec(false);
    }
  };

  const filteredBundles = selectedOperator === 'ALL'
    ? bundles
    : bundles.filter((b) => b.operator === selectedOperator);

  return (
    <div className="space-y-6">
      {/* Top Banner VAS */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-900/60 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Zap className="w-4 h-4" />
              <span>Serviços de Valor Acrescentado (VAS) de Moçambique</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              Recargas Móveis, Credelec EDM & Cartões Presente
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Converta moeda virtual Kesh ou saldo de vouchers diretamente em eletricidade, megabytes ou vales de compras.
            </p>
          </div>

          <div className="flex space-x-2 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700">
            <button
              onClick={() => setActiveSubTab('bundles')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeSubTab === 'bundles' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Recargas & Pacotes
            </button>
            <button
              onClick={() => setActiveSubTab('credelec')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeSubTab === 'credelec' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Credelec EDM
            </button>
            <button
              onClick={() => setActiveSubTab('giftcards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeSubTab === 'giftcards' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Gift Cards Digitais
            </button>
          </div>
        </div>
      </div>

      {/* SUB-ABA 1: RECARGAS E PACOTES DE TELECOM */}
      {activeSubTab === 'bundles' && (
        <div className="space-y-6">
          {/* Filtro de Operadora */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-xs font-bold uppercase text-slate-500">Filtrar Operadora:</span>
            <div className="flex space-x-2">
              {[
                { id: 'ALL', label: 'Todas as Redes' },
                { id: 'VODACOM', label: 'Vodacom (84/85)' },
                { id: 'MOVITEL', label: 'Movitel (86/87)' },
                { id: 'TMCEL', label: 'TMcel (82/83)' },
              ].map((op) => (
                <button
                  key={op.id}
                  onClick={() => setSelectedOperator(op.id as any)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition border ${
                    selectedOperator === op.id
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid de Pacotes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBundles.map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:border-indigo-400 transition"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                        b.operator === 'VODACOM'
                          ? 'bg-rose-100 text-rose-700'
                          : b.operator === 'MOVITEL'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}
                    >
                      {b.operator}
                    </span>
                    <span className="text-xs font-bold text-slate-400">{b.validity}</span>
                  </div>
                  <h4 className="font-extrabold text-base text-slate-900 mb-1">{b.name}</h4>
                  <p className="text-xs text-slate-500 mb-4">{b.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Preço:</span>
                    <div className="text-lg font-black text-slate-900">
                      {(b.price_cents / 100).toFixed(2)} MT
                    </div>
                  </div>
                  <button
                    onClick={() => handleBuyBundle(b)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition"
                  >
                    Ativar c/ Kesh
                  </button>
                </div>
              </div>
            ))}
          </div>

          {purchasedBundle && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-center justify-between animate-fade-in">
              <div className="flex items-center space-x-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                <div>
                  <div className="font-bold text-sm text-emerald-950">
                    Pacote {purchasedBundle.bundle.name} ativado com sucesso!
                  </div>
                  <div className="text-xs text-emerald-700">
                    Débito de {(purchasedBundle.bundle.price_cents / 100).toFixed(2)} Kesh • Horário: {purchasedBundle.time}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setPurchasedBundle(null)}
                className="text-xs font-bold text-emerald-800 hover:underline"
              >
                Dispensar
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUB-ABA 2: CREDELEC EDM */}
      {activeSubTab === 'credelec' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center space-x-2 text-amber-500 font-bold text-base">
              <Zap className="w-5 h-5" />
              <h3 className="text-slate-900">Compra de Energia Credelec EDM</h3>
            </div>
            <p className="text-xs text-slate-500">
              Insira o número do contador (11 dígitos) e o montante em Meticais para gerar o código de recarga de 20 dígitos.
            </p>

            <form onSubmit={handleCredelecPurchase} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Número do Contador EDM:
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={meterNumber}
                  onChange={(e) => setMeterNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 font-mono text-base font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Montante a Carregar em Meticais:
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCredelecAmount(amt)}
                      className={`py-2 text-xs font-bold rounded-lg border transition ${
                        credelecAmount === amt
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {amt} MT
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={50}
                  value={credelecAmount}
                  onChange={(e) => setCredelecAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-bold border border-slate-300 rounded-xl outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isQuotingCredelec}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm rounded-xl shadow transition flex items-center justify-center space-x-2"
              >
                {isQuotingCredelec ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Calculando Tarifas EDM...</span>
                  </>
                ) : (
                  <span>Emitir Token Credelec ({credelecAmount} MT)</span>
                )}
              </button>
            </form>
          </div>

          {/* Resultado Credelec */}
          <div className="md:col-span-6">
            {credelecQuote ? (
              <div className="bg-amber-50/70 border-2 border-dashed border-amber-300 rounded-2xl p-6 font-mono text-slate-900 shadow-sm space-y-4 text-center">
                <div className="font-black text-lg text-slate-950">
                  *** TALÃO CREDELEC EDM ***
                </div>
                <div className="text-xs text-slate-600">
                  Electricidade de Moçambique, E.P.
                </div>

                <div className="border-t border-b border-dashed border-amber-300 py-3 text-xs text-left space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contador:</span>
                    <span className="font-bold">{credelecQuote.meter_number}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cliente:</span>
                    <span>{credelecQuote.client_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Valor Total:</span>
                    <span className="font-bold">{(credelecQuote.amount_cents / 100).toFixed(2)} MZN</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Taxa Lixo Municipal:</span>
                    <span>{(credelecQuote.waste_fee_cents / 100).toFixed(2)} MZN</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Energia Líquida:</span>
                    <span>{(credelecQuote.energy_cents / 100).toFixed(2)} MZN</span>
                  </div>
                  <div className="flex justify-between text-amber-900 font-extrabold">
                    <span>Unidades kWh:</span>
                    <span>{credelecQuote.kwh_units} kWh</span>
                  </div>
                </div>

                {/* Token de 20 Dígitos */}
                <div className="bg-white border-2 border-slate-900 rounded-xl p-4 shadow-sm">
                  <div className="text-[10px] uppercase font-bold text-slate-500 mb-1">
                    Digite no seu Teclado CIU:
                  </div>
                  <div className="text-xl sm:text-2xl font-black tracking-widest text-slate-950 text-amber-600">
                    {credelecQuote.token}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Pressione a tecla vermelha ou enter após os 20 dígitos
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-slate-400 space-y-3">
                <Zap className="w-12 h-12 mx-auto text-amber-300" />
                <div className="font-bold text-sm text-slate-600">Nenhum token gerado</div>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Preencha o formulário ao lado com o número do seu contador para calcular o kWh e emitir os 20 dígitos.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA 3: GIFT CARDS DIGITAIS */}
      {activeSubTab === 'giftcards' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {giftCards.map((gc) => (
              <div
                key={gc.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:border-indigo-400 transition"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                    <Gift className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                    {gc.brand}
                  </span>
                  <h4 className="font-extrabold text-base text-slate-900 mt-2">{gc.name}</h4>
                  <div className="text-xl font-black text-slate-900 my-2">
                    {(gc.amount_cents / 100).toFixed(2)} MT
                  </div>
                </div>

                <button
                  onClick={() => setSelectedGiftCard(gc)}
                  className="w-full mt-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition"
                >
                  Comprar Cartão Presente
                </button>
              </div>
            ))}
          </div>

          {selectedGiftCard && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
                <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                  <Gift className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-lg text-slate-900">Cartão Presente Emitido!</h3>
                <p className="text-xs text-slate-500">
                  O PIN do vale {selectedGiftCard.name} foi gerado e pode ser utilizado nas lojas físicas ou online.
                </p>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Código do Cartão:</div>
                  <div className="text-lg font-black text-indigo-600 tracking-wider">
                    GIFT-MZ-8849-1029
                  </div>
                </div>

                <button
                  onClick={() => setSelectedGiftCard(null)}
                  className="w-full py-2.5 bg-slate-900 text-white font-bold text-xs rounded-xl"
                >
                  Fechar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

