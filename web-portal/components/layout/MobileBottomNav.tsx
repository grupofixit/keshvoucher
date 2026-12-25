// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import { TabType } from '../Header';
import {
  Home,
  ArrowDownCircle,
  Send,
  CreditCard,
  LayoutGrid,
} from 'lucide-react';

export interface MobileBottomNavProps {
  /** Currently active portal tab. */
  activeTab: TabType;
  /** Callback to navigate to a selected tab. */
  onSelectTab: (tab: TabType) => void;
  /** Callback to open the full navigation drawer for extra tools. */
  onOpenMenu: () => void;
}

const PRIMARY_BOTTOM_TABS: TabType[] = ['home', 'cashin', 'storepay', 'card'];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenMenu,
}) => {
  const isOtherSectionActive = !PRIMARY_BOTTOM_TABS.includes(activeTab);

  const navBtnBase =
    'flex flex-col items-center justify-center min-h-[48px] min-w-[52px] gap-0.5 rounded-2xl px-1.5 py-1 text-[10px] font-bold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';

  return (
    <nav
      aria-label="Navegação principal mobile"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/80 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] safe-bottom"
    >
      <div className="grid grid-cols-5 items-end max-w-md mx-auto px-2 pt-1.5 pb-1.5">
        {/* 1. Início */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`${navBtnBase} ${
            activeTab === 'home'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Home
            className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.5]' : ''}`}
            aria-hidden="true"
          />
          <span>Início</span>
        </button>

        {/* 2. Depositar */}
        <button
          type="button"
          onClick={() => onSelectTab('cashin')}
          aria-current={activeTab === 'cashin' ? 'page' : undefined}
          className={`${navBtnBase} ${
            activeTab === 'cashin'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ArrowDownCircle
            className={`w-5 h-5 ${activeTab === 'cashin' ? 'stroke-[2.5]' : ''}`}
            aria-hidden="true"
          />
          <span>Depositar</span>
        </button>

        {/* 3. Center Raised FAB: Enviar */}
        <div className="flex flex-col items-center justify-end -mt-6">
          <button
            type="button"
            onClick={() => onSelectTab('storepay')}
            aria-label="Enviar e Receber"
            aria-current={activeTab === 'storepay' ? 'page' : undefined}
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/50 ${
              activeTab === 'storepay'
                ? 'bg-emerald-700 text-amber-300 shadow-emerald-700/35 ring-2 ring-amber-300/60'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30 ring-4 ring-white'
            }`}
          >
            <Send className="w-5 h-5 stroke-[2.3]" aria-hidden="true" />
          </button>
          <span
            className={`text-[10px] font-extrabold mt-1 ${
              activeTab === 'storepay' ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            Enviar
          </span>
        </div>

        {/* 4. Cartão */}
        <button
          type="button"
          onClick={() => onSelectTab('card')}
          aria-current={activeTab === 'card' ? 'page' : undefined}
          className={`${navBtnBase} ${
            activeTab === 'card'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <CreditCard
            className={`w-5 h-5 ${activeTab === 'card' ? 'stroke-[2.5]' : ''}`}
            aria-hidden="true"
          />
          <span>Cartão</span>
        </button>

        {/* 5. Menu Drawer */}
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Abrir menu completo"
          className={`${navBtnBase} ${
            isOtherSectionActive
              ? 'text-emerald-700 bg-emerald-50/70'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <LayoutGrid
            className={`w-5 h-5 ${isOtherSectionActive ? 'stroke-[2.5]' : ''}`}
            aria-hidden="true"
          />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
};
