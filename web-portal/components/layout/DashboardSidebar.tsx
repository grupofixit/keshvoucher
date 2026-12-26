// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useState } from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
import { canAccessTab, getRoleMeta, normalizeRole } from '../../lib/roles';
import { openSmartNfcModal } from '../nfc/useSmartNfcSession';
import {
  ShieldCheck,
  Code2,
  Printer,
  Scissors,
  Zap,
  Sparkles,
  Smartphone,
  User,
  LogOut,
  X,
  ArrowDownCircle,
  Send,
  CreditCard,
  Briefcase,
  Gift,
  History,
  BookOpen,
  Home,
  Ticket,
  Users,
  Lock,
  Receipt,
  Contact,
  UserCheck,
  Wifi,
  ChevronDown,
} from 'lucide-react';

interface DashboardSidebarProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  user: UserProfile | null;
  onLogout: () => void;
}

interface SidebarNavItem {
  id: TabType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeTone?: 'default' | 'admin';
  roles: string[];
}

const EXTRA_TOOLS_TABS: TabType[] = ['vas', 'arcade', 'ussd'];

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  isOpen,
  setIsOpen,
  activeTab,
  setActiveTab,
  user,
  onLogout,
}) => {
  const currentRole = normalizeRole(user?.role);
  const roleMeta = getRoleMeta(currentRole);
  const [moreExpanded, setMoreExpanded] = useState<boolean>(() =>
    EXTRA_TOOLS_TABS.includes(activeTab)
  );

  useEffect(() => {
    if (EXTRA_TOOLS_TABS.includes(activeTab)) {
      setMoreExpanded(true);
    }
  }, [activeTab]);

  const menuSections: { title: string; items: SidebarNavItem[] }[] = [
    {
      title: 'CARTEIRA & PAGAMENTOS',
      items: [
        {
          id: 'home',
          label: 'Início',
          icon: Home,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'storepay',
          label: 'Enviar & Receber',
          icon: Send,
          badge: 'QR & Loja',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'cashin',
          label: 'Depositar & KeshPin',
          icon: ArrowDownCircle,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'card',
          label: 'Cartão Virtual',
          icon: CreditCard,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'paybill',
          label: 'Pagar Serviços',
          icon: Receipt,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'history',
          label: 'Extrato',
          icon: History,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
      ],
    },
    {
      title: 'VOUCHERS & COMUNIDADE',
      items: [
        {
          id: 'pocket',
          label: 'Meus Vouchers',
          icon: Ticket,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'pillars',
          label: 'Presentes, Links & Saque',
          icon: Gift,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'split',
          label: 'Dividir & Juntar PINs',
          icon: Scissors,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'groups',
          label: 'Carteiras de Grupo',
          icon: Users,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'escrow',
          label: 'Compra Protegida',
          icon: Lock,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'contacts',
          label: 'Contactos',
          icon: Contact,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
      ],
    },
    {
      title: 'ÁREA COMERCIAL & ADMIN',
      items: [
        {
          id: 'backoffice',
          label: 'Admin Dashboard',
          icon: ShieldCheck,
          badge: currentRole === 'AUDITOR' ? 'Leitura' : 'Admin',
          badgeTone: 'admin',
          roles: ['SUPER_ADMIN', 'AUDITOR'],
        },
        {
          id: 'verifications',
          label: 'Aprovar Contas',
          icon: UserCheck,
          roles: ['SUPER_ADMIN', 'AUDITOR'],
        },
        {
          id: 'developer',
          label: 'Portal do Comerciante',
          icon: Code2,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN'],
        },
        {
          id: 'agent',
          label: 'Portal do Agente',
          icon: Printer,
          roles: ['SUPER_ADMIN', 'AGENT_POS'],
        },
        {
          id: 'enterprise',
          label: 'Operações em Lote',
          icon: Briefcase,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'],
        },
      ],
    },
  ];

  const collapsibleItems: SidebarNavItem[] = (
    [
      {
        id: 'vas' as TabType,
        label: 'Pacotes & Recargas',
        icon: Zap,
        roles: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'],
      },
      {
        id: 'arcade' as TabType,
        label: 'Roda de Prémios',
        icon: Sparkles,
        roles: ['SUPER_ADMIN', 'CONSUMER'],
      },
      {
        id: 'ussd' as TabType,
        label: 'Simulador *777#',
        icon: Smartphone,
        roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
      },
    ] as SidebarNavItem[]
  ).filter((item) => item.roles.includes(currentRole));

  const accountItems: SidebarNavItem[] = [
    {
      id: 'profile',
      label: 'Configurações',
      icon: User,
      roles: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
    },
    {
      id: 'docs',
      label: 'Ajuda & Guia',
      icon: BookOpen,
      roles: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
    },
  ];

  const renderNavButton = (item: SidebarNavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          setActiveTab(item.id);
          setIsOpen(false);
        }}
        className={`w-full group flex items-center justify-between px-3 py-2.5 text-[12.5px] font-semibold rounded-xl transition-all duration-150 text-left ${
          isActive
            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
            : 'text-slate-600 hover:bg-emerald-50/70 hover:text-emerald-900'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors ${
              isActive
                ? 'text-amber-300'
                : 'text-slate-400 group-hover:text-emerald-600'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </div>

        {item.badge && (
          <span
            className={`text-[9px] px-1.5 py-0.5 rounded-md font-extrabold shrink-0 ml-2 ${
              isActive
                ? 'bg-white/20 text-emerald-50'
                : item.badgeTone === 'admin'
                ? 'bg-amber-100 text-amber-800 border border-amber-200/80'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar Container (z-50 per z-index hierarchy) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] bg-white border-r border-slate-200/80 shadow-xl shadow-slate-900/5 lg:shadow-none transform transition-transform duration-300 ease-in-out flex flex-col justify-between ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Logo Bar */}
          <div className="flex items-center justify-between h-[64px] px-4 border-b border-slate-100 bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 flex items-center justify-center font-black text-xl text-white shadow-md shadow-emerald-600/25 ring-1 ring-amber-400/20">
                K
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-[17px] tracking-tight text-slate-900">
                    KeshVoucher
                  </span>
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200/80">
                    MZ
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium leading-tight">
                  1 Kesh = <span className="text-emerald-700 font-bold">1 MT</span>
                  <span className="mx-1 text-slate-300">•</span>
                  <span className="text-[10px] font-bold text-slate-600">{roleMeta.shortLabel}</span>
                </p>
              </div>
            </div>

            {/* Mobile Close Button */}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              aria-label="Fechar Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 1-Click Smart NFC Trigger Right Below Logo */}
          <div className="px-3.5 pt-3 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                openSmartNfcModal({ tab: 'tap' });
              }}
              className="w-full min-h-[42px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-950 via-emerald-900 to-slate-900 hover:from-emerald-900 hover:to-slate-800 text-white border border-amber-400/30 shadow-md shadow-emerald-950/15 flex items-center justify-between gap-2 transition active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5 text-xs font-extrabold tracking-tight">
                <span className="w-6 h-6 rounded-lg bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                  <Wifi className="w-3.5 h-3.5" />
                </span>
                <span>Aproximar / Smart NFC</span>
              </span>
              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-200 border border-amber-300/30">
                1:1
              </span>
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="p-3.5 space-y-5 overflow-y-auto flex-1 hide-scrollbar">
            {menuSections.map((section, idx) => {
              const visibleItems = section.items.filter((item) =>
                canAccessTab(currentRole, item.id)
              );

              if (visibleItems.length === 0) return null;

              return (
                <div key={idx} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">
                    {section.title}
                  </p>
                  {visibleItems.map(renderNavButton)}
                </div>
              );
            })}

            {/* 4. Mais Ferramentas & Conta */}
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">
                MAIS FERRAMENTAS & CONTA
              </p>

              {collapsibleItems.length > 0 && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setMoreExpanded((prev) => !prev)}
                    aria-expanded={moreExpanded}
                    className={`w-full flex items-center justify-between px-3 py-2 text-[12.5px] font-semibold rounded-xl transition ${
                      EXTRA_TOOLS_TABS.includes(activeTab)
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Zap className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Mais Serviços</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        moreExpanded ? 'rotate-180 text-emerald-700' : ''
                      }`}
                    />
                  </button>

                  {moreExpanded && (
                    <div className="pl-2.5 ml-2 border-l border-slate-200/80 space-y-1 pt-0.5">
                      {collapsibleItems.map(renderNavButton)}
                    </div>
                  )}
                </div>
              )}

              {accountItems.map(renderNavButton)}
            </div>
          </nav>
        </div>

        {/* Sidebar Footer: User Profile & Logout */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/80 shrink-0">
          {user && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-slate-200/70 p-2.5 shadow-sm">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm">
                  {(user.username || 'KV').slice(0, 2).toUpperCase()}
                </div>
                <div className="overflow-hidden">
                  <p className="text-xs font-bold text-slate-900 truncate leading-tight">
                    {user.full_name || user.username}
                  </p>
                  <span className="text-[10px] text-emerald-700 font-bold block truncate">
                    {user.role === 'SUPER_ADMIN'
                      ? 'Administrador'
                      : user.role === 'MERCHANT_ADMIN'
                      ? 'Conta Comercial'
                      : user.role === 'AGENT_POS'
                      ? 'Agente POS'
                      : 'Conta Pessoal'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                title="Terminar Sessão"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
