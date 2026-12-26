// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import { UserProfile, useAuth } from '../AuthContext';
import { TabType } from '../Header';
import { UserDropdown } from './UserDropdown';
import { NotificationBell } from '../NotificationBell';
import { openSmartNfcModal } from '../nfc/useSmartNfcSession';
import { formatMT } from '../../lib/api';
import {
  Menu,
  Shield,
  Wallet,
  Search,
  Wifi,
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
    subtitle: 'Resumo da carteira, envio rápido e vouchers ativos',
  },
  pocket: {
    title: 'Meus Vouchers',
    subtitle: 'KeshPins ativos, utilizados e histórico',
  },
  contacts: {
    title: 'Contactos',
    subtitle: 'Favoritos e destinatários frequentes',
  },
  paybill: {
    title: 'Pagar Serviços',
    subtitle: 'Credelec EDM, FIPAG, TV e recargas móveis',
  },
  groups: {
    title: 'Carteiras de Grupo',
    subtitle: 'Xitique, família, amigos e trabalho',
  },
  escrow: {
    title: 'Compra Protegida',
    subtitle: 'Pagamento em garantia até confirmação de entrega',
  },
  backoffice: {
    title: 'Admin Dashboard',
    subtitle: 'Custódia, utilizadores, taxas, governança e liquidação',
  },
  developer: {
    title: 'Portal do Comerciante',
    subtitle: 'Resumo da loja, chaves de API, SDK e webhooks',
  },
  enterprise: {
    title: 'Operações em Lote',
    subtitle: 'Emissão corporativa e gestão de sub-agentes',
  },
  agent: {
    title: 'Portal do Agente',
    subtitle: 'Terminal POS, talões, recargas, float e sub-agentes',
  },
  cashin: {
    title: 'Depositar & KeshPin',
    subtitle: 'Mobile Money, depósito e emissão de KeshPins',
  },
  storepay: {
    title: 'Enviar & Receber',
    subtitle: 'Transferências instantâneas, QR e pagamento em loja',
  },
  card: {
    title: 'Cartão Virtual',
    subtitle: 'Código de barras presencial e aproximação 1:1',
  },
  history: {
    title: 'Extrato',
    subtitle: 'Movimentos completos e comprovativos verificáveis',
  },
  split: {
    title: 'Dividir & Juntar PINs',
    subtitle: 'Fracionar para troco ou consolidar múltiplos KeshPins',
  },
  vas: {
    title: 'Pacotes & Recargas',
    subtitle: 'Saldo móvel e eletricidade Credelec',
  },
  arcade: {
    title: 'Roda de Prémios',
    subtitle: 'Giros promocionais com prémios em Kesh',
  },
  pillars: {
    title: 'Presentes, Links & Saque',
    subtitle: 'Verificar PIN, Vouchers Presente, links e levantamento',
  },
  ussd: {
    title: 'Simulador *777#',
    subtitle: 'Menu interativo USSD sem internet',
  },
  profile: {
    title: 'Configurações',
    subtitle: 'Perfil, PINs de segurança, limites, NFC e privacidade',
  },
  verifications: {
    title: 'Aprovar Contas',
    subtitle: 'Validação de registos de clientes, agentes e lojas',
  },
  docs: {
    title: 'Ajuda & Guia',
    subtitle: 'Como tirar o máximo partido do KeshVoucher',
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
      <div className="flex items-center justify-between h-full px-3.5 sm:px-6 lg:px-8 gap-2">
        {/* Left: Mobile Menu + Clean Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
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
            <span className="flex-1 text-left truncate">Pesquisar funcionalidade...</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-400">
              Ctrl K
            </kbd>
          </button>
        )}

        {/* Right: Quick Search, Smart NFC Trigger, Balance Pill, Bell, Security, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

          {/* 1-Tap Smart NFC Quick Trigger (Desktop & Mobile) */}
          <button
            type="button"
            onClick={() => openSmartNfcModal({ tab: 'tap' })}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-xl bg-emerald-950 hover:bg-emerald-900 text-amber-300 border border-emerald-700/60 shadow-sm transition active:scale-95"
            title="Aproximar / Smart NFC 1:1"
            aria-label="Abrir Smart NFC"
          >
            <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-extrabold tracking-tight text-white">NFC</span>
          </button>

          {/* Compact Live Balance Pill (visible from sm+) */}
          <button
            type="button"
            onClick={() => onSwitchTab('cashin')}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 min-h-[38px] rounded-xl bg-emerald-50/90 hover:bg-emerald-100/80 border border-emerald-200/80 transition"
            title="Ir para Depositar & KeshPin"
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
            title="Segurança & Sessões"
            aria-label="Abrir Segurança e Sessões"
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
