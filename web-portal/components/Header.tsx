// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { SecurityAuditModal } from './SecurityAuditModal';
import {
  ShieldCheck,
  Code2,
  Printer,
  Scissors,
  Zap,
  Sparkles,
  Smartphone,
  Coins,
  LogOut,
  User,
  Shield,
  Briefcase,
  Compass,
  History,
  BookOpen,
} from 'lucide-react';

export type TabType =
  | 'home'
  | 'pocket'
  | 'contacts'
  | 'paybill'
  | 'groups'
  | 'escrow'
  | 'backoffice'
  | 'verifications'
  | 'developer'
  | 'enterprise'
  | 'agent'
  | 'cashin'
  | 'storepay'
  | 'card'
  | 'history'
  | 'split'
  | 'vas'
  | 'arcade'
  | 'pillars'
  | 'ussd'
  | 'profile'
  | 'docs';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
  const { user, logout } = useAuth();
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  const allTabs = [
    { id: 'home', label: 'Início', icon: Compass, badge: 'Carteira', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'storepay', label: 'Enviar & Receber', icon: Zap, badge: 'QR & Loja', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'cashin', label: 'Depositar & KeshPin', icon: Coins, badge: 'Mobile Money', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'backoffice', label: 'Backoffice & Custódia', icon: ShieldCheck, badge: 'Custódia & Taxas', roles: ['SUPER_ADMIN'] },
    { id: 'developer', label: 'API & Integrações', icon: Code2, badge: 'SDK & Webhooks', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN'] },
    { id: 'enterprise', label: 'Operações em Lote', icon: Briefcase, badge: 'Empresas', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'] },
    { id: 'agent', label: 'Terminal POS', icon: Printer, badge: 'Agente', roles: ['SUPER_ADMIN', 'AGENT_POS'] },
    { id: 'split', label: 'Dividir & Juntar PINs', icon: Scissors, badge: 'KeshPin', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'history', label: 'Extrato', icon: History, badge: 'Comprovativos', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'vas', label: 'Pacotes & Recargas', icon: Zap, badge: 'Vodacom, EDM', roles: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'arcade', label: 'Roda de Prémios', icon: Sparkles, badge: 'Prémios', roles: ['SUPER_ADMIN', 'CONSUMER'] },
    { id: 'pillars', label: 'Presentes, Links & Saque', icon: Compass, badge: 'Vouchers', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'ussd', label: 'Simulador *777#', icon: Smartphone, badge: 'USSD', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'profile', label: 'Perfil & Segurança', icon: User, badge: 'Conta & PIN', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
    { id: 'docs', label: 'Ajuda & Guia', icon: BookOpen, badge: 'Guia', roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  ];

  const currentRole = user?.role || 'CONSUMER';
  const visibleTabs = allTabs.filter((t) => t.roles.includes(currentRole));

  // Ajustar aba ativa se o perfil do usuário não tiver permissão para ela
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id as TabType);
    }
  }, [currentRole, visibleTabs, activeTab, setActiveTab]);

  return (
    <>
      <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-green-400 flex items-center justify-center font-black text-xl text-slate-950 shadow-inner">
                K
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-emerald-400 via-teal-200 to-white bg-clip-text text-transparent">
                    KeshVoucher
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Moçambique
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-medium">
                  Moeda Virtual <span className="text-emerald-400">1 Kesh = 1 MT</span> • Licenciado para Grupo FixIT, Lda
                </p>
              </div>
            </div>

            {/* Perfil do Utilizador Autenticado & Ferramentas de Segurança */}
            <div className="flex items-center space-x-3 text-xs">
              {user && (
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setIsSecurityModalOpen(true)}
                    className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 text-slate-200 transition"
                    title="Abrir Centro de Segurança & Auditoria"
                  >
                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black text-[11px]">
                      {user.username ? user.username.slice(0, 2).toUpperCase() : 'FX'}
                    </div>
                    <div className="text-left hidden sm:block">
                      <div className="font-bold text-[11px] leading-tight flex items-center gap-1">
                        <span>{user.username || user.full_name}</span>
                        <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-emerald-500/20 text-emerald-400">
                          {user.role}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">{user.kesh_id || user.phone_number}</div>
                    </div>
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  </button>

                  <button
                    onClick={() => logout()}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 border border-slate-700 transition"
                    title="Terminar Sessão"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="hidden lg:flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>int64 Centavos</span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs baseadas no Role */}
          <nav className="flex space-x-1 overflow-x-auto pb-2 scrollbar-none pt-1">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabType)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${isActive
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                    }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded ${isActive
                        ? 'bg-emerald-700 text-emerald-100'
                        : 'bg-slate-800 text-slate-400'
                      }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Modal de Segurança FinTech */}
      <SecurityAuditModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </>
  );
};
