// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import {
  API_BASE_URL,
  formatKeshIdDigits,
  formatMozPhoneLocal,
  formatUserHandle,
  maskFullName,
} from '../lib/api';
import {
  Users,
  UserPlus,
  Star,
  Trash2,
  Send,
  Search,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export interface ContactsSectionProps {
  onQuickSend?: (identifier: string) => void;
}

interface ContactItem {
  id: string;
  contact_user_id?: string;
  nickname?: string;
  alias?: string;
  full_name?: string;
  name?: string;
  username?: string;
  kesh_id?: string;
  phone_number?: string;
  phone?: string;
  identifier?: string;
  is_favorite: boolean;
  created_at?: string;
}

function resolveContactIdentifier(c: ContactItem): string {
  const cleanIdent = (c.identifier || '').trim();
  if (cleanIdent && !cleanIdent.toUpperCase().startsWith('KSH-')) {
    return cleanIdent;
  }
  const cleanUser = (c.username || '').trim().replace(/^@/, '');
  if (cleanUser && !/^\+?258\d{9}$/.test(cleanUser) && !/^8\d{8}$/.test(cleanUser)) {
    return `@${cleanUser}`;
  }
  const idDigits = formatKeshIdDigits(c.kesh_id);
  if (idDigits !== '—') return idDigits;
  const localPhone = formatMozPhoneLocal(c.phone_number || c.phone);
  if (localPhone !== '—') return localPhone;
  return cleanIdent || '';
}

export const ContactsSection: React.FC<ContactsSectionProps> = ({ onQuickSend }) => {
  const { token } = useAuth();

  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);

  // Add contact form
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [nicknameInput, setNicknameInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadContacts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/contacts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar os contactos.');
      }
      const list: ContactItem[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.contacts)
        ? data.contacts
        : [];
      setContacts(list);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar contactos.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cleanIdent = identifierInput.trim();
    if (!cleanIdent) {
      setErrorMsg('Informe o @username, telefone de 9 dígitos ou ID Mãe de 6 dígitos.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/contacts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          identifier: cleanIdent,
          contact_identifier: cleanIdent,
          nickname: nicknameInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível adicionar o contacto.');
      }
      setIdentifierInput('');
      setNicknameInput('');
      setSuccessMsg('Contacto guardado com sucesso.');
      await loadContacts();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao guardar contacto.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleFavorite = async (contact: ContactItem) => {
    if (!token) return;
    setBusyId(contact.id);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/contacts/${encodeURIComponent(contact.id)}/favorite`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ is_favorite: !contact.is_favorite }),
        }
      );
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.error || 'Falha ao atualizar favorito.');
      }
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, is_favorite: !c.is_favorite } : c))
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar favorito.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteContact = async (contact: ContactItem) => {
    if (!token) return;
    setBusyId(contact.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/contacts/${encodeURIComponent(contact.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.error || 'Falha ao remover contacto.');
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      setSuccessMsg('Contacto removido.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover contacto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendToContact = (contact: ContactItem) => {
    const ident = resolveContactIdentifier(contact);
    if (!ident) return;
    try {
      sessionStorage.setItem('kesh_prefill_recipient', ident);
    } catch {
      // ignore storage errors
    }
    onQuickSend?.(ident);
  };

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (onlyFavorites && !c.is_favorite) return false;
      if (!q) return true;
      const nick = (c.nickname || c.alias || '').toLowerCase();
      const name = (c.full_name || c.name || '').toLowerCase();
      const handle = formatUserHandle(c.username, c.kesh_id, c.phone_number || c.phone).toLowerCase();
      const idDigits = formatKeshIdDigits(c.kesh_id).toLowerCase();
      const phone = formatMozPhoneLocal(c.phone_number || c.phone).toLowerCase();
      return (
        nick.includes(q) ||
        name.includes(q) ||
        handle.includes(q) ||
        idDigits.includes(q) ||
        phone.includes(q)
      );
    });
  }, [contacts, search, onlyFavorites]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Contactos & Favoritos</h2>
            <p className="text-xs text-emerald-100/85">
              Envie Kesh em 1 toque por @username, telemóvel de 9 dígitos ou ID Mãe.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadContacts()}
          disabled={loading}
          className="self-start sm:self-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Add Contact Form */}
        <form onSubmit={handleAddContact} className="kesh-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Novo Contacto</h3>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              @username, Telefone ou ID Mãe
            </label>
            <input
              type="text"
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder="Ex: @carlos, 841234567 ou 881920"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Apelido (opcional)
            </label>
            <input
              type="text"
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="Ex: Mãe, Carlos, Mercearia..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
          >
            {submitting ? 'A guardar...' : 'Guardar Contacto'}
          </button>
        </form>

        {/* Contacts List */}
        <div className="lg:col-span-2 kesh-surface p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Search & Favorites Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar nome, @user, telefone ou ID..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setOnlyFavorites(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  !onlyFavorites ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                Todos ({contacts.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyFavorites(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 transition ${
                  onlyFavorites ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                <span>Favoritos</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 py-10 px-4 text-center space-y-1.5">
              <p className="text-xs font-extrabold text-slate-700">
                {onlyFavorites
                  ? 'Ainda não marcou contactos como favoritos.'
                  : 'Nenhum contacto encontrado.'}
              </p>
              <p className="text-[11px] text-slate-500">
                Adicione familiares e amigos à esquerda para enviar Kesh sem digitar números.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredContacts.map((c) => {
                const nickname = (c.nickname || c.alias || '').trim();
                const rawName = (c.full_name || c.name || '').trim();
                const maskedName = rawName ? maskFullName(rawName) : '';
                const handle = formatUserHandle(c.username, c.kesh_id, c.phone_number || c.phone);
                const idDigits = formatKeshIdDigits(c.kesh_id);
                const phoneLocal = formatMozPhoneLocal(c.phone_number || c.phone);
                const title = nickname || maskedName || handle;
                const initials = title.replace(/^@/, '').slice(0, 2).toUpperCase() || 'KV';
                const isBusy = busyId === c.id;

                return (
                  <div
                    key={c.id}
                    className="py-3 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-black text-xs flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                            {title}
                          </p>
                          {nickname && maskedName && (
                            <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                              ({maskedName})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums flex-wrap">
                          <span className="text-emerald-700 font-semibold">{handle}</span>
                          {idDigits !== '—' && <span>• ID {idDigits}</span>}
                          {phoneLocal !== '—' && <span>• {phoneLocal}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleFavorite(c)}
                        aria-label={c.is_favorite ? 'Remover favorito' : 'Marcar favorito'}
                        title={c.is_favorite ? 'Remover favorito' : 'Marcar favorito'}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 flex items-center justify-center transition"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            c.is_favorite
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-slate-400'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendToContact(c)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Enviar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteContact(c)}
                        aria-label="Apagar contacto"
                        title="Apagar contacto"
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-600 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
