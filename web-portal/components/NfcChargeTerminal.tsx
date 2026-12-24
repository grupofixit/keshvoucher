// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, Clock, Wifi, XCircle, AlertCircle } from 'lucide-react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT } from '../lib/api';

interface ChargeSession {
  id: string;
  session_code: string;
  display_name: string;
  amount_cents: number;
  purpose?: string;
  status: string;
  expires_at?: string;
  sender_name?: string;
  received_amount_cents?: number;
  fingerprint?: string;
}

/** Converte "150", "150,50" ou "150.5" em centavos sem usar ponto flutuante. */
function parseCents(input: string): number {
  const clean = input.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return 0;
  const [whole, frac = ''] = clean.split('.');
  return parseInt(whole, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
}

/**
 * Terminal de cobrança POS por aproximação para agentes/lojas/merchants.
 * Define o valor, abre a tela de ondas e aguarda o cliente (com NFC ativo) confirmar com o PIN.
 */
export const NfcChargeTerminal: React.FC = () => {
  const { token, refreshProfile } = useAuth();
  const [amountStr, setAmountStr] = useState('');
  const [purpose, setPurpose] = useState('');
  const [session, setSession] = useState<ChargeSession | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseCents(amountStr);

  const startCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    if (amountCents <= 0) {
      setError('Indique o valor a cobrar (superior a 0 MT).');
      return;
    }
    setStarting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/charge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          amount_cents: amountCents,
          purpose: purpose.trim() || 'Pagamento por aproximação Kesh',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível iniciar a cobrança.');
      setSession(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar a cobrança.');
    } finally {
      setStarting(false);
    }
  };

  const cancelCharge = async () => {
    const sid = session?.id;
    setSession(null);
    if (sid && token) {
      await fetch(`${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sid)}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  // Polling do estado da cobrança enquanto aguarda o cliente
  useEffect(() => {
    if (!session?.id || !token) return;
    if (!['WAITING', 'PROCESSING'].includes(session.status)) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(session.id)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) return;
        const data: ChargeSession = await res.json();
        setSession((prev) => (prev ? { ...prev, ...data } : data));
        if (data.status === 'COMPLETED') void refreshProfile();
      } catch {
        // ignorar falhas pontuais de rede
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [session?.id, session?.status, token, refreshProfile]);

  const status = session?.status;

  return (
    <>
      <form
        onSubmit={startCharge}
        className="bg-white rounded-3xl p-5 shadow-sm border border-emerald-200/70 space-y-3 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Wifi className="w-4 h-4" />
          </span>
          <div>
            <h4 className="text-sm font-black text-slate-900">Cobrar por aproximação</h4>
            <p className="text-[11px] text-slate-500">
              O cliente aproxima, vê o seu estabelecimento e confirma com o PIN.
            </p>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-800">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor (MT)</label>
            <input
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="Ex: 250"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Motivo</label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Ex: Compra na loja"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={starting || amountCents <= 0}
          className="w-full min-h-[44px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Wifi className="w-4 h-4" />
          {starting ? 'A iniciar...' : `Cobrar ${amountCents > 0 ? formatMT(amountCents) : ''} MT`}
        </button>
      </form>

      {session && (
        <div className="fixed inset-0 z-[130] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-2xl space-y-5 text-center">
            {status === 'COMPLETED' ? (
              <div className="space-y-3 animate-kesh-pop">
                <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                <h3 className="text-xl font-black text-emerald-300">Pagamento recebido!</h3>
                <p className="text-3xl font-black tabular-nums">
                  +{formatMT(session.received_amount_cents || session.amount_cents)}{' '}
                  <span className="text-base text-emerald-300">MT</span>
                </p>
                {session.sender_name && (
                  <p className="text-sm text-emerald-100">
                    De: <strong>{session.sender_name}</strong>
                  </p>
                )}
                {session.fingerprint && (
                  <p className="font-mono text-[11px] bg-black/40 text-emerald-200 px-3 py-1.5 rounded-xl break-all">
                    {session.fingerprint}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSession(null);
                    setAmountStr('');
                    setPurpose('');
                  }}
                  className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                >
                  Nova cobrança
                </button>
              </div>
            ) : status === 'WAITING' || status === 'PROCESSING' ? (
              <div className="space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                  <Wifi className="w-3.5 h-3.5 animate-pulse" />
                  {status === 'PROCESSING' ? 'A processar pagamento' : 'À espera do cliente'}
                </div>
                <p className="text-4xl font-black tabular-nums">
                  {formatMT(session.amount_cents)}{' '}
                  <span className="text-lg text-emerald-400">MT</span>
                </p>
                <p className="text-xs text-slate-300">
                  {status === 'PROCESSING'
                    ? 'O cliente confirmou com o PIN. A concluir...'
                    : 'Peça ao cliente para aproximar e ativar o NFC (Receber ou Cartão Virtual).'}
                </p>

                <div className="relative flex items-center justify-center h-40">
                  <span className="absolute w-28 h-28 rounded-full border-2 border-emerald-400/70 animate-kesh-radar" />
                  <span className="absolute w-28 h-28 rounded-full border-2 border-emerald-400/50 animate-kesh-radar-delay-1" />
                  <span className="absolute w-28 h-28 rounded-full border-2 border-amber-300/40 animate-kesh-radar-delay-2" />
                  <div className="relative z-10 w-20 h-20 rounded-full bg-emerald-500 text-slate-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-500/40">
                    <Wifi className="w-8 h-8" />
                    <span className="text-[9px] font-black uppercase">{session.session_code}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" />
                  Cobrança válida por 3 minutos
                </p>

                {status === 'WAITING' && (
                  <button
                    type="button"
                    onClick={cancelCharge}
                    className="w-full py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black flex items-center justify-center gap-2 transition"
                  >
                    <XCircle className="w-4 h-4" />
                    Cancelar cobrança
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <XCircle className="w-14 h-14 text-rose-400 mx-auto" />
                <h3 className="text-lg font-black">
                  {status === 'EXPIRED' ? 'Cobrança expirada' : 'Cobrança cancelada'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSession(null)}
                  className="w-full py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
                >
                  Fechar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
