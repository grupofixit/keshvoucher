// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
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
  QrCode,
  CreditCard,
  Briefcase,
  Compass,
  History,
  BookOpen,
  Home,
  Ticket,
  Users,
  Lock,
  Receipt,
  Contact,
  UserCheck,
} from 'lucide-react';

interface DashboardSidebarProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  user: UserProfile | null;
  onLogout: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  isOpen,
  setIsOpen,
  activeTab,
  setActiveTab,
  user,
  onLogout,
}) => {
  const currentRole = user?.role || 'CONSUMER';

  const menuSections = [
    {
      title: 'INÍCIO & CARTEIRA',
      items: [
        {
          id: 'home' as TabType,
          label: 'Início',
          icon: Home,
          badge: 'Home',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'cashin' as TabType,
          label: 'Depositar / KeshPin',
          icon: ArrowDownCircle,
          badge: 'KeshPin',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'pocket' as TabType,
          label: 'My Pocket',
          icon: Ticket,
          badge: 'Vouchers',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'storepay' as TabType,
          label: 'Transferir / NFC',
          icon: QrCode,
          badge: 'QR 120s',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'card' as TabType,
          label: 'Cartão Virtual',
          icon: CreditCard,
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'contacts' as TabType,
          label: 'Contactos',
          icon: Contact,
          badge: 'Favoritos',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'history' as TabType,
          label: 'Histórico',
          icon: History,
          badge: 'SHA-256',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
      ],
    },
    {
      title: 'SOCIAL, ESCROW & SERVIÇOS',
      items: [
        {
          id: 'groups' as TabType,
          label: 'Carteiras de Grupo',
          icon: Users,
          badge: 'N-02',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'escrow' as TabType,
          label: 'Garantia',
          icon: Lock,
          badge: 'Protegido',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'paybill' as TabType,
          label: 'Pagamentos (Pay Bill)',
          icon: Receipt,
          badge: 'Demo',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'split' as TabType,
          label: 'Split & Troco',
          icon: Scissors,
          badge: 'KeshPin',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'vas' as TabType,
          label: 'Pacotes & VAS',
          icon: Zap,
          badge: 'VAS',
          roles: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'arcade' as TabType,
          label: 'Kesh Arcade',
          icon: Sparkles,
          badge: 'Prémios',
          roles: ['SUPER_ADMIN', 'CONSUMER'],
        },
        {
          id: 'pillars' as TabType,
          label: 'Hub 8 Pilares',
          icon: Compass,
          badge: 'Links/Out',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'ussd' as TabType,
          label: 'Simulador *777#',
          icon: Smartphone,
          badge: 'USSD',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
      ],
    },
    {
      title: 'OPERAÇÕES & REDE',
      items: [
        {
          id: 'agent' as TabType,
          label: 'Terminal POS',
          icon: Printer,
          badge: 'Agente',
          roles: ['SUPER_ADMIN', 'AGENT_POS'],
        },
        {
          id: 'developer' as TabType,
          label: 'Portal Dev',
          icon: Code2,
          badge: 'API',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN'],
        },
        {
          id: 'enterprise' as TabType,
          label: 'Operações Pro',
          icon: Briefcase,
          badge: 'Batch',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'],
        },
        {
          id: 'backoffice' as TabType,
          label: 'Backoffice FixIT',
          icon: ShieldCheck,
          badge: 'Escrow',
          roles: ['SUPER_ADMIN'],
        },
        {
          id: 'verifications' as TabType,
          label: 'Verificar Contas',
          icon: UserCheck,
          badge: 'KYC',
          roles: ['SUPER_ADMIN'],
        },
      ],
    },
    {
      title: 'CONTA',
      items: [
        {
          id: 'profile' as TabType,
          label: 'Perfil & Segurança',
          icon: User,
          badge: 'KYC',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
        {
          id: 'docs' as TabType,
          label: 'Como Usar / Guia',
          icon: BookOpen,
          badge: 'Ajuda',
          roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
        },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar Container (260px per Layout v2 §2.2) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] bg-white border-r border-slate-200/80 shadow-xl shadow-slate-900/5 lg:shadow-none transform transition-transform duration-300 ease-in-out flex flex-col justify-between ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Logo Bar (64px per Layout v2 §2.2) */}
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
                </p>
              </div>
            </div>

            {/* Mobile Close Button */}
            <button
              onClick={() => setIsOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              aria-label="Fechar Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="p-3.5 space-y-5 overflow-y-auto flex-1 hide-scrollbar">
            {menuSections.map((section, idx) => {
              const visibleItems = section.items.filter((item) =>
                item.roles.includes(currentRole)
              );

              if (visibleItems.length === 0) return null;

              return (
                <div key={idx} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">
                    {section.title}
                  </p>
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;

                    return (
                      <button
                        key={item.id}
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
                            className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold shrink-0 ml-2 ${
                              isActive
                                ? 'bg-white/15 text-emerald-50'
                                : 'bg-slate-100 text-slate-500 group-hover:bg-emerald-100/70 group-hover:text-emerald-800'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: User Quick Switch & Logout */}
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
                    {user.role}
                  </span>
                </div>
              </div>

              <button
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

