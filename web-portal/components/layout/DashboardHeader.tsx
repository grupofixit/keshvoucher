// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
import { UserDropdown } from './UserDropdown';
import { NotificationBell } from '../NotificationBell';
import {
  Menu,
  Shield,
  Coins,
  Wallet,
  Sparkles,
} from 'lucide-react';

interface DashboardHeaderProps {
  onMenuClick: () => void;
  activeTab: TabType;
  user: UserProfile | null;
  balanceCents: number;
  onLogout: () => void;
  onSwitchTab: (tab: TabType) => void;
  onOpenSecurity: () => void;
}

const tabTitles: Record<TabType, { title: string; subtitle: string }> = {
  backoffice: {
    title: 'Backoffice FixIT & Custódia Central',
    subtitle: 'Gestão de liquidação, escrow, taxas e conciliação contábil',
  },
  developer: {
    title: 'Portal Developer & Integrações SDK',
    subtitle: 'Chaves de API, webhooks e documentação para comerciantes',
  },
  enterprise: {
    title: 'Operações Pro & Automação Enterprise',
    subtitle: 'DLQ Webhooks, Batch Minting AES-256-GCM, Float Sub-Agentes e Vouchers Locked',
  },
  agent: {
    title: 'Terminal POS de Vendas e Recargas',
    subtitle: 'Emissão de talões térmicos e recarga direta de carteiras',
  },
  cashin: {
    title: 'Depósito na Conta (Cash-In / Top-Up)',
    subtitle: 'Carregue a sua carteira via M-Pesa, e-Mola, mKesh, SIMOrede ou KeshPin',
  },
  storepay: {
    title: 'KeshPay • Pagar & Receber',
    subtitle: 'Numpad Cash App, Código de Loja/Vendedor, Radar e Token 6D',
  },
  card: {
    title: 'Cartão Virtual KeshVoucher',
    subtitle: 'Código de barras, aproximação e aprovação instantânea estilo Capitec',
  },
  history: {
    title: 'Histórico & Rastreio Auditável',
    subtitle: 'Extrato completo com contraparte, canal, localização e SHA-256 tx_fingerprint',
  },
  split: {
    title: 'Split & Troco Digital Independente',
    subtitle: 'Fracionamento de KeshPins com envio de novo PIN por SMS',
  },
  vas: {
    title: 'Serviços de Valor Acrescentado (VAS)',
    subtitle: 'Recargas móveis M-Pesa, e-Mola, mKesh e eletricidade Credelec',
  },
  arcade: {
    title: 'Kesh Arcade & Gamificação',
    subtitle: 'Gire a Roda da Sorte de 6 slots com 5% de chance de prémios Kesh',
  },
  pillars: {
    title: 'Hub 8 Pilares KeshVoucher',
    subtitle: 'Verificar PIN, Gift Voucher, Cash-Out (IVA 16%), Payment Links e Maker-Checker',
  },
  ussd: {
    title: 'Simulador USSD Nacional (*777#)',
    subtitle: 'Terminal virtual de autoatendimento bancário e registo KYC',
  },
  profile: {
    title: 'Minha Carteira & Perfil do Utilizador',
    subtitle: 'Dados cadastrais, segurança da conta, PIN USSD e alternador de personas',
  },
  docs: {
    title: 'Como Usar o KeshVoucher',
    subtitle: 'Guia visual, segurança, códigos rápidos e ajuda passo a passo',
  },
};

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  onMenuClick,
  activeTab,
  user,
  balanceCents,
  onLogout,
  onSwitchTab,
  onOpenSecurity,
}) => {
  const currentTabInfo = tabTitles[activeTab] || {
    title: 'Painel KeshVoucher',
    subtitle: 'Ecossistema Financeiro Digital de Moçambique',
  };

  const balanceMT = (balanceCents / 100).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 h-[72px] sticky top-0 z-40">
      <div className="flex items-center justify-between h-full px-4 sm:px-8 gap-3">
        {/* Left: Mobile Menu Toggle + Breadcrumb Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition shrink-0"
            title="Abrir Menu Lateral"
            aria-label="Abrir Menu Lateral"
          >
            <Menu className="w-5 h-5" />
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

        {/* Right: Balance Pill, Security Modal Toggle, User Dropdown */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Emerald Live Balance Pill */}
          <div className="hidden md:flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-emerald-50/90 border border-emerald-200/80 shadow-sm">
            <div className="w-6 h-6 rounded-lg bg-emerald-600/10 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5 text-emerald-700" />
            </div>
            <div className="text-right">
              <span className="text-[9px] text-emerald-700/80 uppercase font-extrabold tracking-wider block leading-none">
                Saldo Live
              </span>
              <span className="text-xs font-black text-slate-900 tabular-nums">
                {balanceMT} <span className="text-emerald-700">MT</span>
              </span>
            </div>
          </div>

          {/* Notification Bell */}
          <NotificationBell />

          {/* Compact Security Button */}
          <button
            onClick={onOpenSecurity}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition font-bold text-xs shadow-sm"
            title="Abrir Centro de Segurança & Auditoria FinTech"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Segurança</span>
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

