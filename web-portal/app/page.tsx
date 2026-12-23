// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '../components/AuthContext';
import { AuthLoginScreen } from '../components/AuthLoginScreen';
import { TabType } from '../components/Header';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { UserCard } from '../components/layout/UserCard';
import { SecurityAuditModal } from '../components/SecurityAuditModal';
import { BackofficeFixIT } from '../components/BackofficeFixIT';
import { DeveloperPortal } from '../components/DeveloperPortal';
import { EnterpriseOpsSection } from '../components/EnterpriseOpsSection';
import { AgentPOSTerminal } from '../components/AgentPOSTerminal';
import { WalletCashInSection } from '../components/WalletCashInSection';
import { StorePaymentSection } from '../components/StorePaymentSection';
import { VirtualCardSection } from '../components/VirtualCardSection';
import { DetailedHistorySection } from '../components/DetailedHistorySection';
import { IndependentSplitSection } from '../components/IndependentSplitSection';
import { VASServices } from '../components/VASServices';
import { KeshArcade } from '../components/KeshArcade';
import { PillarsHubSection } from '../components/PillarsHubSection';
import { USSDSimulator } from '../components/USSDSimulator';
import { UserProfileSection } from '../components/UserProfileSection';
import { RefreshCw } from 'lucide-react';

function PortalContent() {
  const { user, balanceCents, loading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('backoffice');
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  // Garantir que a aba inicial seja compatível com a role do utilizador
  useEffect(() => {
    if (!user) return;
    const role = user.role || 'CONSUMER';
    if (role === 'AGENT_POS' && activeTab === 'backoffice') {
      setActiveTab('agent');
    } else if (role === 'MERCHANT_ADMIN' && activeTab === 'backoffice') {
      setActiveTab('developer');
    } else if (role === 'CONSUMER' && (activeTab === 'backoffice' || activeTab === 'developer' || activeTab === 'agent')) {
      setActiveTab('split');
    }
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center space-y-3 text-slate-400">
        <RefreshCw className="w-8 h-8 animate-spin text-purple-500" />
        <span className="text-xs font-semibold tracking-wide">
          A validar credenciais FinTech KeshVoucher...
        </span>
      </div>
    );
  }

  // Se não estiver autenticado, exibe a tela de login FinTech
  if (!user) {
    return <AuthLoginScreen />;
  }

  return (
    <DashboardLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      user={user}
      balanceCents={balanceCents}
      onLogout={logout}
      onOpenSecurity={() => setIsSecurityModalOpen(true)}
    >
      {/* Top Welcome UserCard Banner */}
      <UserCard
        user={user}
        balanceCents={balanceCents}
        onNavigate={(tab) => setActiveTab(tab)}
      />

      {/* Dynamic Content Views */}
      <div className="space-y-6">
        {activeTab === 'backoffice' && <BackofficeFixIT />}
        {activeTab === 'developer' && <DeveloperPortal />}
        {activeTab === 'enterprise' && <EnterpriseOpsSection />}
        {activeTab === 'agent' && <AgentPOSTerminal />}
        {activeTab === 'cashin' && <WalletCashInSection />}
        {activeTab === 'storepay' && <StorePaymentSection />}
        {activeTab === 'card' && <VirtualCardSection />}
        {activeTab === 'history' && <DetailedHistorySection />}
        {activeTab === 'split' && <IndependentSplitSection />}
        {activeTab === 'vas' && <VASServices />}
        {activeTab === 'arcade' && <KeshArcade />}
        {activeTab === 'pillars' && <PillarsHubSection />}
        {activeTab === 'ussd' && <USSDSimulator />}
        {activeTab === 'profile' && <UserProfileSection />}
      </div>

      {/* Security & Audit Modal */}
      <SecurityAuditModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </DashboardLayout>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <PortalContent />
    </AuthProvider>
  );
}
