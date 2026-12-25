// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useState } from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
import { DashboardSidebar } from './DashboardSidebar';
import { DashboardHeader } from './DashboardHeader';
import { MobileBottomNav } from './MobileBottomNav';
import { CommandPalette } from './CommandPalette';
import { GlobalCardApprovalModal } from '../GlobalCardApprovalModal';
import { GlobalNfcChargeModal } from '../GlobalNfcChargeModal';
import { SmartNfcModal } from '../nfc/SmartNfcModal';
import { AccountReviewBanner } from '../AccountReviewBanner';

export interface DashboardLayoutProps {
  children: React.ReactNode;
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  user: UserProfile | null;
  balanceCents: number;
  onLogout: () => void;
  onOpenSecurity: () => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  activeTab,
  setActiveTab,
  user,
  balanceCents,
  onLogout,
  onOpenSecurity,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  // Global Ctrl+K / Cmd+K quick-jump shortcut
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <div className="min-h-screen bg-[#f6f8f7] flex flex-col font-sans">
      {/* WCAG Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-emerald-700 focus:text-white focus:text-xs focus:font-bold focus:shadow-xl"
      >
        Ir para o conteúdo principal
      </a>

      {/* Sidebar Navigation (Drawer on mobile, fixed rail on desktop) */}
      <DashboardSidebar
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={onLogout}
      />

      {/* Main Content Area with offset for desktop sidebar (260px per Layout v2) */}
      <div className="flex-1 flex flex-col lg:ml-[260px] min-h-screen transition-all duration-300">
        <DashboardHeader
          onMenuClick={() => setIsSidebarOpen(true)}
          onOpenSearch={() => setIsPaletteOpen(true)}
          activeTab={activeTab}
          user={user}
          balanceCents={balanceCents}
          onLogout={onLogout}
          onSwitchTab={setActiveTab}
          onOpenSecurity={onOpenSecurity}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-28 lg:pb-10 max-w-6xl w-full mx-auto focus:outline-none"
        >
          <AccountReviewBanner />
          {children}
        </main>

        {/* Minimalist FinTech Footer (compact on mobile above bottom nav) */}
        <footer className="hidden lg:block bg-white/80 border-t border-slate-200/70 py-4 text-center text-[11px] text-slate-500">
          <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[10px] font-semibold text-amber-800">
              O KeshPin equivale a dinheiro vivo. Nunca partilhe o código com terceiros.
            </span>
            <p className="text-slate-400">
              © {new Date().getFullYear()}{' '}
              <strong className="text-slate-600">Grupo FixIT, Limitada</strong> •{' '}
              <a
                href="mailto:dev@grupofixit.co.mz"
                className="text-emerald-700 hover:underline font-semibold"
              >
                dev@grupofixit.co.mz
              </a>{' '}
              • 1 Kesh = 1 MT
            </p>
          </div>
        </footer>
      </div>

      {/* Native Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenMenu={() => setIsSidebarOpen(true)}
      />

      {/* Global Quick-Jump Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        userRole={user?.role || 'CONSUMER'}
        onSelectTab={setActiveTab}
      />

      {/* Global Virtual Card Payment Approval Popup (with 4-digit PIN) */}
      <GlobalCardApprovalModal />

      {/* Global NFC POS Charge Popup (estabelecimento + agente + C2C, confirmação com PIN) */}
      <GlobalNfcChargeModal />

      {/* Unified Shared Smart NFC Interface (1:1 Anti-Collision Tap, Cobrar & Receber) */}
      <SmartNfcModal />
    </div>
  );
};
