// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { API_BASE_URL, formatMT, generateIdempotencyKey } from '../../../lib/api';
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Wallet,
  ArrowLeft,
  RefreshCw,
  Lock,
  LogIn,
} from 'lucide-react';

interface PaymentLinkData {
  id: string;
  slug: string;
  merchant_wallet_id: string;
  title: string;
  description: string;
  amount_cents: number;
  status: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  expires_at: string;
  paid_at?: string;
}

export default function PaymentLinkCheckoutPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? params.slug : '';

  const [linkData, setLinkData] = useState<PaymentLinkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auth state from localStorage (works seamlessly with main portal)
  const [token, setToken] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Payment state
  const [paying, setPaying] = useState(false);
  const [paidNewBalance, setPaidNewBalance] = useState<number | null>(null);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('kesh_access_token');
      const savedUser = localStorage.getItem('kesh_user_profile');
      if (savedToken) setToken(savedToken);
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        setUserName(parsed.full_name || parsed.username || null);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadLink = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/payment-links/${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Link de pagamento não encontrado ou expirado.');
      }
      setLinkData(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar link de pagamento.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadLink();
  }, [loadLink]);

  const handleQuickLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Credenciais inválidas.');

      localStorage.setItem('kesh_access_token', data.access_token);
      if (data.refresh_token) localStorage.setItem('kesh_refresh_token', data.refresh_token);
      if (data.user) {
        localStorage.setItem('kesh_user_profile', JSON.stringify(data.user));
        setUserName(data.user.full_name || data.user.username || null);
      }
      setToken(data.access_token);
      setPassword('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao iniciar sessão.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handlePayLink = async () => {
    if (!token || !slug) return;
    setPaying(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/payment-links/${encodeURIComponent(slug)}/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('paylink'),
        },
      });
      const data = await res.json();
      if (res.status === 401) {
        localStorage.removeItem('kesh_access_token');
        setToken(null);
        throw new Error('Sessão expirada. Inicie sessão novamente para pagar.');
      }
      if (!res.ok) throw new Error(data.error || 'Não foi possível concluir o pagamento.');

      if (data.payment_link || data.link) setLinkData(data.payment_link || data.link);
      else if (linkData) setLinkData({ ...linkData, status: 'PAID' });

      if (typeof data.new_balance_cents === 'number') {
        setPaidNewBalance(data.new_balance_cents);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao pagar link.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8f7] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Top */}
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-emerald-700 transition"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Voltar ao Portal</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-white font-black text-xs flex items-center justify-center">
              K
            </div>
            <span className="font-extrabold text-sm text-slate-900">KeshVoucher</span>
          </div>
        </div>

        {/* Main Checkout Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xl shadow-slate-900/5 overflow-hidden">
          {/* Header Banner */}
          <div className="kesh-card-gradient px-6 py-5 text-white relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-amber-400/15 blur-2xl pointer-events-none" />
            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 text-amber-300 border border-white/15">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Checkout Seguro
              </span>
              <span className="font-mono text-[11px] text-emerald-100/80">{slug}</span>
            </div>

            {linkData && (
              <div className="relative z-10 mt-4">
                <span className="text-[11px] text-emerald-100/80 font-medium block">Total a pagar</span>
                <div className="text-4xl font-black tracking-tight tabular-nums mt-0.5">
                  {formatMT(linkData.amount_cents)}{' '}
                  <span className="text-xl text-amber-300 font-extrabold">MT</span>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 space-y-5">
            {loading && (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400 space-y-2">
                <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" aria-hidden="true" />
                <span className="text-xs font-semibold">A carregar detalhes do pagamento...</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!loading && linkData && (
              <>
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h1 className="text-lg font-black text-slate-900 leading-snug">
                      {linkData.title}
                    </h1>
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                        linkData.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : linkData.status === 'PAID'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {linkData.status === 'ACTIVE'
                        ? 'ATIVO'
                        : linkData.status === 'PAID'
                        ? 'PAGO'
                        : linkData.status}
                    </span>
                  </div>

                  {linkData.description && (
                    <p className="text-xs text-slate-600 leading-relaxed">{linkData.description}</p>
                  )}

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Expira em: {new Date(linkData.expires_at).toLocaleString('pt-MZ')}
                    </span>
                  </div>
                </div>

                {/* PAID Confirmation */}
                {linkData.status === 'PAID' ? (
                  <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-center space-y-2 animate-kesh-pop">
                    <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" aria-hidden="true" />
                    <h2 className="text-base font-black text-emerald-950">Pagamento Concluído!</h2>
                    <p className="text-xs text-emerald-800">
                      Este link de pagamento de <strong>{formatMT(linkData.amount_cents)} MT</strong> já foi liquidado com sucesso.
                    </p>
                    {paidNewBalance !== null && (
                      <p className="text-xs font-bold text-emerald-900 pt-1">
                        Seu novo saldo: {formatMT(paidNewBalance)} MT
                      </p>
                    )}
                    <Link
                      href="/"
                      className="inline-flex items-center justify-center mt-3 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                    >
                      Abrir Minha Carteira
                    </Link>
                  </div>
                ) : linkData.status !== 'ACTIVE' ? (
                  <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-center text-xs font-semibold text-slate-600">
                    Este link já não está disponível para pagamento ({linkData.status}).
                  </div>
                ) : !token ? (
                  /* Quick Inline Login for Another Browser / User */
                  <form onSubmit={handleQuickLogin} className="space-y-3 pt-2 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <LogIn className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                      Inicie sessão na sua conta Kesh para pagar
                    </p>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Telefone, username, email ou ID Mãe"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Palavra-passe"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <button
                      type="submit"
                      disabled={loggingIn}
                      className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-black transition"
                    >
                      {loggingIn ? 'A entrar...' : 'Entrar & Continuar para Pagamento'}
                    </button>
                  </form>
                ) : (
                  /* Ready to Pay */
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                      <span className="flex items-center gap-2 text-slate-600 font-medium">
                        <Wallet className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                        <span>Conta: <strong className="text-slate-900">{userName || 'Sessão ativa'}</strong></span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.removeItem('kesh_access_token');
                          setToken(null);
                        }}
                        className="text-[11px] font-bold text-slate-400 hover:text-rose-600 transition"
                      >
                        Trocar
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handlePayLink}
                      disabled={paying}
                      className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-black shadow-lg shadow-emerald-600/25 transition active:scale-[0.99]"
                    >
                      {paying
                        ? 'A processar pagamento...'
                        : `Pagar ${formatMT(linkData.amount_cents)} MT Agora`}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold text-slate-400 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Protegido por X-Idempotency-Key & ledger de partidas dobradas</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
