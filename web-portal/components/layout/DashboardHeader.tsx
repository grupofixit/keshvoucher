// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import { UserProfile, useAuth } from '../AuthContext';
import { TabType } from '../Header';
import { UserDropdown } from './UserDropdown';
import { NotificationBell } from '../NotificationBell';
import { formatMT } from '../../lib/api';
import {
  Menu,
  Shield,
  Wallet,
  Search,
} from 'lucide-react';

export interface DashboardHeaderProps {
  onMenuClick: () => void;
  onOpenSearch?: () => void;
  activeTab: TabType;
  user: UserProfile | null;
  balanceCents: number;
  onLogout: () => void;
  onSwitchTab: (tab: TabType) => void;
  onOpenSecurity: () => void;
}

const tabTitles: Record<TabType, { title: string; subtitle: string }> = {
  home: {
    title: 'Início',
    subtitle: 'Resumo, Quick Send e KeshPins ativos',
  },
  pocket: {
    title: 'My Pocket',
    subtitle: 'Vouchers ativos, usados e expirados',
  },
  contacts: {
    title: 'Contactos',
    subtitle: 'Favoritos e envio rápido',
  },
  paybill: {
    title: 'Pagamentos (Pay Bill)',
    subtitle: 'Credelec, FIPAG, TV e Recargas (Demo)',
  },
  groups: {
    title: 'Carteiras de Grupo',
    subtitle: 'Família, amigos e trabalho',
  },
  escrow: {
    title: 'Garantia',
    subtitle: 'Compra e venda protegida',
  },
  backoffice: {
    title: 'Backoffice',
    subtitle: 'Custódia, taxas e conciliação',
  },
  developer: {
    title: 'Portal Dev',
    subtitle: 'Chaves de API e webhooks',
  },
  enterprise: {
    title: 'Operações Pro',
    subtitle: 'Batch, DLQ e sub-agentes',
  },
  agent: {
    title: 'Terminal POS',
    subtitle: 'Emissão e recarga rápida',
  },
  cashin: {
    title: 'Depositar',
    subtitle: 'Cash-In & extrato',
  },
  storepay: {
    title: 'KeshPay',
    subtitle: 'Pagar & receber em segundos',
  },
  card: {
    title: 'Cartão Virtual',
    subtitle: 'Código de barras & NFC Tap',
  },
  history: {
    title: 'Extrato',
    subtitle: 'Rastreio completo SHA-256',
  },
  split: {
    title: 'Split & Troco',
    subtitle: 'Dividir ou combinar KeshPins',
  },
  vas: {
    title: 'Recargas & VAS',
    subtitle: 'Saldo móvel e Credelec',
  },
  arcade: {
    title: 'Kesh Arcade',
    subtitle: 'Prémios e diversão',
  },
  pillars: {
    title: 'Hub Serviços',
    subtitle: 'Verificar PIN, Gift e Cash-Out',
  },
  ussd: {
    title: 'USSD *777#',
    subtitle: 'Acesso offline',
  },
  profile: {
    title: 'Perfil',
    subtitle: 'KYC, PIN e preferências',
  },
  verifications: {
    title: 'Verificar Contas',
    subtitle: 'Aprovar registos de clientes, agentes e comerciantes',
  },
  docs: {
    title: 'Como Usar',
    subtitle: 'Guia rápido KeshVoucher',
  },
};

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  onMenuClick,
  onOpenSearch,
  activeTab,
  user,
  balanceCents,
  onLogout,
  onSwitchTab,
  onOpenSecurity,
}) => {
  const { hideBalance, balanceStatus } = useAuth();
  const currentTabInfo = tabTitles[activeTab] || {
    title: 'KeshVoucher',
    subtitle: '1 Kesh = 1 MT',
  };

  const balanceDisplay = hideBalance
    ? '••••••'
    : balanceStatus === 'loading'
    ? '...'
    : balanceStatus === 'error'
    ? '—'
    : formatMT(balanceCents);

  return (
    <header className="bg-white/90 backdrop-blur-xl border-b border-slate-200/75 h-[64px] sticky top-0 z-40">
      <div className="flex items-center justify-between h-full px-3.5 sm:px-6 lg:px-8 gap-2.5">
        {/* Left: Mobile Logo/Menu + Compact Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition shrink-0 min-h-[48px] min-w-[48px] flex items-center justify-center"
            title="Abrir Menu"
            aria-label="Abrir Menu Lateral"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
              {currentTabInfo.title}
            </h1>
            <p className="text-[11px] text-slate-500 font-medium hidden sm:block truncate">
              {currentTabInfo.subtitle}
            </p>
          </div>
        </div>

        {/* Center: Desktop Quick-Jump Command Search Pill */}
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden xl:flex items-center gap-2.5 w-72 px-3.5 py-2 rounded-xl bg-slate-100/80 hover:bg-slate-100 border border-slate-200/70 text-slate-500 text-xs font-medium transition"
            aria-label="Pesquisar ação rápida (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="flex-1 text-left truncate">Ação rápida...</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-400">
              Ctrl K
            </kbd>
          </button>
        )}

        {/* Right: Quick Search (md), Balance Pill, Bell, Security, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="xl:hidden p-2 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Pesquisa rápida"
              title="Pesquisa rápida (Ctrl+K)"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {/* Compact Live Balance Pill (visible from sm+) */}
          <button
            type="button"
            onClick={() => onSwitchTab('cashin')}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/90 hover:bg-emerald-100/80 border border-emerald-200/80 transition"
            title="Ir para Carteira / Depositar"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span className="text-xs font-black text-slate-900 tabular-nums whitespace-nowrap">
              {balanceDisplay} <span className="text-emerald-700">MT</span>
            </span>
          </button>

          {/* Notification Bell */}
          <NotificationBell />

          {/* Compact Security Button */}
          <button
            type="button"
            onClick={onOpenSecurity}
            className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition font-bold text-xs shadow-sm"
            title="Segurança & Auditoria"
            aria-label="Abrir Segurança e Auditoria"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span className="hidden lg:inline">Segurança</span>
          </button>

          {/* User Profile Dropdown */}
          <UserDropdown
            user={user}
            onLogout={onLogout}
            onSwitchTab={onSwitchTab}
            onOpenSecurity={onOpenSecurity}
          />
        </div>
      </div>
    </header>
  );
};
