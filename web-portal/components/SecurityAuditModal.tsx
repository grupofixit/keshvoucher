// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';
import {
  ShieldAlert,
  Smartphone,
  Globe,
  Clock,
  Trash2,
  RefreshCw,
  X,
  History,
  Lock,
  CheckCircle2,
} from 'lucide-react';

interface SecurityAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SecurityAuditModal: React.FC<SecurityAuditModalProps> = ({ isOpen, onClose }) => {
  const { user, token } = useAuth();
  const [tab, setTab] = useState<'sessions' | 'audit'>('sessions');
  const [sessions, setSessions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && token) {
      loadData();
    }
  }, [isOpen, tab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'sessions') {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setSessions(data || []);
        }
      } else {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/audit-logs`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setAuditLogs(data || []);
        }
      }
    } catch {
      // offline fallback
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeSession = async (sessId: string) => {
    setRevokingId(sessId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions/${sessId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSessions(sessions.filter((s) => s.id !== sessId));
      }
    } catch {
      // erro
    } finally {
      setRevokingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Centro de Segurança e Sessões"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-5 max-h-[92vh] flex flex-col safe-bottom animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Topo do Modal */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">
                Centro de Segurança FinTech & Auditoria
              </h3>
              <p className="text-xs text-slate-400">
                Utilizador: <strong>{user?.username || user?.full_name}</strong> ({user?.role}) • ID: {user?.kesh_id}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex space-x-2 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700 w-fit text-xs font-bold">
          <button
            onClick={() => setTab('sessions')}
            className={`px-4 py-2 rounded-lg transition flex items-center space-x-2 ${
              tab === 'sessions' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>Sessões Ativas & Dispositivos</span>
          </button>
          <button
            onClick={() => setTab('audit')}
            className={`px-4 py-2 rounded-lg transition flex items-center space-x-2 ${
              tab === 'audit' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Log de Auditoria Imutável</span>
          </button>
        </div>

        {/* Conteúdo com Scroll */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2 text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
              <span>A carregar registos de segurança...</span>
            </div>
          ) : tab === 'sessions' ? (
            <div className="space-y-3">
              {sessions.length === 0 ? (
                <div className="py-8 text-center text-slate-500">Nenhuma sessão encontrada.</div>
              ) : (
                sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className={`p-4 rounded-2xl border transition flex items-center justify-between ${
                      sess.is_current
                        ? 'bg-emerald-950/30 border-emerald-500/40'
                        : 'bg-slate-800/50 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-white text-sm">
                          {sess.device_fingerprint || 'Navegador Web'}
                        </span>
                        {sess.is_current && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            Sessão Atual
                          </span>
                        )}
                        {sess.revoked_at && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-400 border border-rose-500/30">
                            Revogada
                          </span>
                        )}
                      </div>
                      <div className="text-slate-400 text-[11px] flex flex-wrap gap-3">
                        <span>IP: <strong>{sess.ip_address}</strong></span>
                        <span>Início: {new Date(sess.created_at).toLocaleString('pt-MZ')}</span>
                        <span>Expira: {new Date(sess.expires_at).toLocaleDateString('pt-MZ')}</span>
                      </div>
                    </div>

                    {!sess.is_current && !sess.revoked_at && (
                      <button
                        onClick={() => handleRevokeSession(sess.id)}
                        disabled={revokingId === sess.id}
                        className="py-1.5 px-3 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-xl text-xs font-bold border border-rose-500/30 transition flex items-center space-x-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Encerrar</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/80 text-slate-400 border-b border-slate-700 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Evento</th>
                      <th className="py-2.5 px-3">Identificador</th>
                      <th className="py-2.5 px-3">IP Origem</th>
                      <th className="py-2.5 px-3">Data / Hora</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-black ${
                              log.event_type === 'LOGIN_SUCCESS'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : log.event_type === 'ACCOUNT_LOCKED'
                                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 font-black'
                                : log.event_type === 'LOGIN_FAILED'
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                            }`}
                          >
                            {log.event_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">
                          {log.identifier}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {log.ip_address}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {new Date(log.created_at).toLocaleString('pt-MZ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span>Padrão FinTech Grupo FixIT • Token Rotativo 15m</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

