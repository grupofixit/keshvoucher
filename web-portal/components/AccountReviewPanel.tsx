// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  UserCheck,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ShieldCheck,
  Store,
  User,
  Briefcase,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';

interface RegistrationReview {
  user_id: string;
  full_name: string;
  username: string;
  email: string;
  phone_number: string;
  role: string;
  kesh_id: string;
  bi_number: string;
  birth_date: string;
  kyc_complete: boolean;
  account_status: string;
  review_status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  review_note: string;
  verification_badge: string;
  created_at: string;
  review_requested_at?: string;
  reviewed_at?: string;
}

interface ReviewList {
  items: RegistrationReview[];
  counts: Record<string, number>;
}

type StatusFilter = 'PENDING' | 'APPROVED' | 'REJECTED';

const ROLE_LABELS: Record<string, string> = {
  CONSUMER: 'Cliente',
  AGENT_POS: 'Agente',
  MERCHANT_ADMIN: 'Comerciante',
};

const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'PENDING', label: 'Pendentes' },
  { id: 'APPROVED', label: 'Aprovados' },
  { id: 'REJECTED', label: 'Recusados' },
];

function roleIcon(role: string) {
  if (role === 'AGENT_POS') return <Briefcase className="w-4 h-4" />;
  if (role === 'MERCHANT_ADMIN') return <Store className="w-4 h-4" />;
  return <User className="w-4 h-4" />;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Painel do administrador para verificar e confirmar (ou recusar) os pedidos de registo
 * de contas de clientes, agentes e comerciantes.
 */
export const AccountReviewPanel: React.FC = () => {
  const { token, user } = useAuth();
  const canDecide = user?.role === 'SUPER_ADMIN';

  const [status, setStatus] = useState<StatusFilter>('PENDING');
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<ReviewList>({ items: [], counts: {} });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ status, limit: '100' });
      if (roleFilter) params.set('role', roleFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/registrations?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Não foi possível carregar os pedidos de registo.');
      setData({ items: body.items || [], counts: body.counts || {} });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  }, [token, status, roleFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (item: RegistrationReview, decision: 'APPROVED' | 'REJECTED', note = '') => {
    if (!token) return;
    setDecidingId(item.user_id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/admin/registrations/${encodeURIComponent(item.user_id)}/decide`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ decision, note }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Não foi possível registar a decisão.');
      setSuccess(
        decision === 'APPROVED'
          ? `Conta de ${item.full_name} aprovada.`
          : `Registo de ${item.full_name} recusado.`
      );
      setRejectingId(null);
      setRejectNote('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao registar a decisão.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">Verificar Contas</h2>
              <p className="text-xs text-slate-500">
                Confirme ou recuse os pedidos de registo de clientes, agentes e comerciantes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>

        <div className="flex rounded-2xl bg-slate-100 p-1 text-xs font-bold">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatus(tab.id)}
              className={`flex-1 py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 ${
                status === tab.id ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              {tab.label}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab.id === 'PENDING' && (data.counts.PENDING || 0) > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {data.counts[tab.id] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar por nome, telefone, email ou @user"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">Todos os perfis</option>
            <option value="CONSUMER">Clientes</option>
            <option value="AGENT_POS">Agentes</option>
            <option value="MERCHANT_ADMIN">Comerciantes</option>
          </select>
        </div>

        {!canDecide && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Vista só de leitura: apenas o perfil SUPER_ADMIN pode aprovar ou recusar registos.</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}
      </div>

      {data.items.length === 0 && !loading ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
          Nenhum pedido {STATUS_TABS.find((t) => t.id === status)?.label.toLowerCase()} encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.items.map((item) => (
            <div
              key={item.user_id}
              className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900 truncate">{item.full_name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {item.username ? `@${item.username} • ` : ''}
                    {item.phone_number}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-black">
                  {roleIcon(item.role)}
                  {ROLE_LABELS[item.role] || item.role}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                <div>
                  <dt className="text-slate-400 font-semibold">Email</dt>
                  <dd className="text-slate-700 font-semibold truncate">{item.email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-semibold">ID Kesh</dt>
                  <dd className="text-slate-700 font-mono font-semibold">{item.kesh_id || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-semibold">BI</dt>
                  <dd className="text-slate-700 font-semibold">{item.bi_number || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-semibold">Data de nascimento</dt>
                  <dd className="text-slate-700 font-semibold">{item.birth_date || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-semibold">Pedido em</dt>
                  <dd className="text-slate-700 font-semibold flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDate(item.review_requested_at || item.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 font-semibold">KYC</dt>
                  <dd
                    className={`font-black ${item.kyc_complete ? 'text-emerald-700' : 'text-amber-700'}`}
                  >
                    {item.kyc_complete ? 'Completo' : 'Incompleto'}
                  </dd>
                </div>
              </dl>

              {item.review_status !== 'PENDING' && (
                <div
                  className={`p-2.5 rounded-xl text-[11px] font-semibold ${
                    item.review_status === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {item.review_status === 'APPROVED' ? 'Aprovado' : 'Recusado'} em {formatDate(item.reviewed_at)}
                  {item.review_note ? ` — ${item.review_note}` : ''}
                </div>
              )}

              {canDecide && rejectingId === item.user_id ? (
                <div className="space-y-2">
                  <textarea
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="Motivo da recusa (obrigatório)"
                    rows={2}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(null);
                        setRejectNote('');
                      }}
                      className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      disabled={decidingId === item.user_id || !rejectNote.trim()}
                      onClick={() => void decide(item, 'REJECTED', rejectNote.trim())}
                      className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition disabled:opacity-50"
                    >
                      Confirmar recusa
                    </button>
                  </div>
                </div>
              ) : (
                canDecide && (
                  <div className="grid grid-cols-2 gap-2">
                    {item.review_status !== 'REJECTED' && (
                      <button
                        type="button"
                        disabled={decidingId === item.user_id}
                        onClick={() => {
                          setRejectingId(item.user_id);
                          setRejectNote('');
                        }}
                        className="py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        Recusar
                      </button>
                    )}
                    {item.review_status !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={decidingId === item.user_id}
                        onClick={() => void decide(item, 'APPROVED')}
                        className={`py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                          item.review_status === 'REJECTED' ? 'col-span-2' : ''
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {decidingId === item.user_id
                          ? 'A processar...'
                          : item.review_status === 'REJECTED'
                          ? 'Reverter e aprovar'
                          : 'Aprovar'}
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
