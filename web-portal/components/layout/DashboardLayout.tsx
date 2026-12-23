// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
import { DashboardSidebar } from './DashboardSidebar';
import { DashboardHeader } from './DashboardHeader';

interface DashboardLayoutProps {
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

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col font-sans">
      {/* Sidebar Navigation */}
      <DashboardSidebar
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={onLogout}
      />

      {/* Main Content Area with offset for desktop sidebar */}
      <div className="flex-1 flex flex-col lg:ml-[272px] min-h-screen transition-all duration-300">
        <DashboardHeader
          onMenuClick={() => setIsSidebarOpen(true)}
          activeTab={activeTab}
          user={user}
          balanceCents={balanceCents}
          onLogout={onLogout}
          onSwitchTab={setActiveTab}
          onOpenSecurity={onOpenSecurity}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Modern FinTech Footer with Anti-Phishing Notice */}
        <footer className="bg-white border-t border-slate-200/80 py-5 text-center text-xs text-slate-500">
          <div className="max-w-7xl mx-auto px-4 space-y-1.5">
            <p className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
              <span>O KeshPin equivale a dinheiro vivo. Nunca partilhe o código por telefone ou com terceiros.</span>
            </p>
            <p className="font-semibold text-slate-700 pt-1">
              © {new Date().getFullYear()} Grupo FixIT, Limitada. Todos os direitos reservados.
            </p>
            <p className="text-slate-400">
              Software Licenciado exclusivamente para Grupo FixIT, Limitada • Contacto Oficial:{' '}
              <a
                href="mailto:dev@grupofixit.co.mz"
                className="text-emerald-700 hover:underline font-semibold"
              >
                dev@grupofixit.co.mz
              </a>{' '}
              • Moeda Virtual Kesh (1 Kesh = 1 MT)
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
};

