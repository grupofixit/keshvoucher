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
import { DocsSection } from '../components/DocsSection';
import { HomeDashboardSection } from '../components/HomeDashboardSection';
import { MyPocketSection } from '../components/MyPocketSection';
import { ContactsSection } from '../components/ContactsSection';
import { PayBillDemoSection } from '../components/PayBillDemoSection';
import { GroupsSection } from '../components/GroupsSection';
import { EscrowP2PSection } from '../components/EscrowP2PSection';
import { AccountReviewPanel } from '../components/AccountReviewPanel';
import { openSmartNfcModal } from '../components/nfc/useSmartNfcSession';
import { InfoTip } from '../components/InfoTip';
import { RefreshCw } from 'lucide-react';

const TAB_HELP_MAP: Record<Exclude<TabType, 'docs'>, { sectionId: string; title: string; description: string }> = {
  home: {
    sectionId: 'inicio',
    title: 'Início & Envio Rápido',
    description: 'Veja o seu saldo, os 6 últimos destinatários pessoais, KeshPins ativos e últimas transações.',
  },
  pocket: {
    sectionId: 'vouchers',
    title: 'My Pocket (Meus Vouchers)',
    description: 'Acompanhe os seus KeshPins, Tickets e Cupões ativos, usados ou prestes a expirar.',
  },
  contacts: {
    sectionId: 'pagar',
    title: 'Contactos & Favoritos',
    description: 'Guarde contactos por @user, telefone (9 dígitos) ou ID Mãe (6 dígitos) para enviar em 1 toque.',
  },
  paybill: {
    sectionId: 'inicio',
    title: 'Pagamentos (Pay Bill • Modo Demo)',
    description: 'Pague os seus serviços pessoais (Credelec EDM, FIPAG, DStv/GOtv/Zap e recargas) usando o catálogo unificado.',
  },
  groups: {
    sectionId: 'pagar',
    title: 'Carteiras de Grupo (N-02)',
    description: 'Crie grupos para Família, Amigos ou Trabalho com saldo partilhado e regras de levantamento.',
  },
  escrow: {
    sectionId: 'seguranca',
    title: 'Garantia (Compra & Venda Segura)',
    description: 'Retenha fundos em garantia até confirmar a entrega do produto ou serviço.',
  },
  backoffice: {
    sectionId: 'agentes',
    title: 'Backoffice FixIT & Custódia',
    description: 'Acompanhe o saldo em escrow, taxas e a conciliação contabilística em tempo real (1 Kesh = 1 MT).',
  },
  developer: {
    sectionId: 'agentes',
    title: 'Portal Developer & API',
    description: 'Gira chaves de API, webhooks e a integração do SDK oficial KeshVoucher na sua loja ou sistema.',
  },
  enterprise: {
    sectionId: 'agentes',
    title: 'Operações Pro & Batch',
    description: 'Emita vouchers em lote, monitorize filas DLQ e controle o Float dos seus sub-agentes.',
  },
  agent: {
    sectionId: 'agentes',
    title: 'Terminal POS do Agente',
    description: 'Emita talões com KeshPin de 16 dígitos e faça recargas rápidas usando códigos de 6 dígitos.',
  },
  cashin: {
    sectionId: 'inicio',
    title: 'Depósito na Carteira (Cash-In)',
    description: 'Carregue a sua conta em MT via M-Pesa, e-Mola, mKesh, SIMOrede ou resgatando um KeshPin.',
  },
  storepay: {
    sectionId: 'pagar',
    title: 'Pagar & Receber (KeshPay)',
    description: 'Use o Cash App Numpad, o Token Loja de 6 dígitos, o seu QR ou a Aproximação (Radar).',
  },
  card: {
    sectionId: 'cartao',
    title: 'Cartão Virtual Kesh (KVC)',
    description: 'Mostre o código de barras em modo horizontal, use NFC Tap ou aprove pedidos estilo Capitec.',
  },
  history: {
    sectionId: 'historico',
    title: 'Histórico & Rastreio SHA-256',
    description: 'Cada operação inclui impressão digital tx_fingerprint (SHA-256) e handshake em 2 fases.',
  },
  split: {
    sectionId: 'vouchers',
    title: 'KeshPin, Split & Merge',
    description: 'Divida vouchers grandes para obter troco imediato ou combine vários num só saldo em MT.',
  },
  vas: {
    sectionId: 'inicio',
    title: 'Recargas & Serviços (VAS)',
    description: 'Compre saldo móvel e eletricidade Credelec usando diretamente os seus Kesh (1 Kesh = 1 MT).',
  },
  arcade: {
    sectionId: 'inicio',
    title: 'Kesh Arcade & Prémios',
    description: 'Participe na gamificação com saldo Kesh de forma transparente e auditável no extrato.',
  },
  pillars: {
    sectionId: 'vouchers',
    title: 'Hub 8 Pilares KeshVoucher',
    description: 'Verifique PINs, envie Gift Vouchers, crie Payment Links e solicite Cash-Out auditável.',
  },
  ussd: {
    sectionId: 'inicio',
    title: 'Simulador USSD (*777#)',
    description: 'Teste o fluxo completo de autoatendimento offline para registo KYC, saldo e resgate de PIN.',
  },
  profile: {
    sectionId: 'seguranca',
    title: 'Perfil, KYC & Segurança',
    description: 'Proteja a sua conta com PIN transacional e lembre-se: a sessão encerra após 5 min de inatividade.',
  },
  verifications: {
    sectionId: 'agentes',
    title: 'Verificar Contas',
    description: 'Confirme ou recuse os pedidos de registo de clientes, agentes e comerciantes.',
  },
};

function PortalContent() {
  const { user, balanceCents, loading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('backoffice');
  const [docsSection, setDocsSection] = useState<string>('inicio');
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  const openDocsAt = (sectionId?: string) => {
    setDocsSection(sectionId || 'inicio');
    setActiveTab('docs');
  };

  // Capturar deep-links de QR Code e WhatsApp (?redeem_pin=, ?pay_qr=, ?tap=) mesmo antes do login
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const redeemPin = params.get('redeem_pin') || params.get('pin');
      const payQr = params.get('pay_qr');
      const tapCode = params.get('tap');
      let touched = false;

      if (redeemPin && redeemPin.trim()) {
        sessionStorage.setItem('kesh_prefill_redeem_pin', redeemPin.trim());
        sessionStorage.setItem('kesh_pending_deeplink_tab', 'cashin');
        touched = true;
      }
      if (payQr && payQr.trim()) {
        sessionStorage.setItem('kesh_prefill_recipient', payQr.trim());
        sessionStorage.setItem('kesh_pending_deeplink_tab', 'storepay');
        touched = true;
      }
      if (tapCode && tapCode.trim()) {
        sessionStorage.setItem('kesh_pending_tap_code', tapCode.trim());
        touched = true;
      }

      if (touched) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore URL parse issues
    }
  }, []);

  // Garantir que a aba inicial seja Início (Home) para consumidores, ou processar deep-link pendente após autenticação
  useEffect(() => {
    if (!user) return;
    try {
      const pendingTab = sessionStorage.getItem('kesh_pending_deeplink_tab') as TabType | null;
      if (pendingTab) {
        sessionStorage.removeItem('kesh_pending_deeplink_tab');
        setActiveTab(pendingTab);
        return;
      }
      const pendingTap = sessionStorage.getItem('kesh_pending_tap_code');
      if (pendingTap) {
        sessionStorage.removeItem('kesh_pending_tap_code');
        setTimeout(() => {
          openSmartNfcModal({ tab: 'tap', prefillTapCode: pendingTap });
        }, 120);
      }
    } catch {
      // ignore storage errors
    }

    const role = user.role || 'CONSUMER';
    if (role === 'AGENT_POS' && activeTab === 'backoffice') {
      setActiveTab('agent');
    } else if (role === 'MERCHANT_ADMIN' && activeTab === 'backoffice') {
      setActiveTab('developer');
    } else if (role === 'CONSUMER' && (activeTab === 'backoffice' || activeTab === 'developer' || activeTab === 'agent')) {
      setActiveTab('home');
    }
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center space-y-3 text-slate-300">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-500" aria-hidden="true" />
        <span className="text-xs font-semibold tracking-wide">
          A preparar a sua carteira KeshVoucher...
        </span>
      </div>
    );
  }

  // Se não estiver autenticado, exibe a tela de login FinTech
  if (!user) {
    return <AuthLoginScreen />;
  }

  // Mostrar cartão resumo hero apenas nos hubs principais (evita scroll desnecessário em sub-telas)
  const showHeroCard = ['backoffice', 'developer', 'agent', 'cashin', 'storepay'].includes(activeTab);

  return (
    <DashboardLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      user={user}
      balanceCents={balanceCents}
      onLogout={logout}
      onOpenSecurity={() => setIsSecurityModalOpen(true)}
    >
      {/* Top Welcome UserCard Banner (apenas nos hubs principais) */}
      {showHeroCard && (
        <UserCard
          user={user}
          balanceCents={balanceCents}
          onNavigate={(tab) => setActiveTab(tab)}
        />
      )}

      {/* Contextual Help InfoTip Bar */}
      {activeTab !== 'docs' && (
        <div className={`flex items-center justify-end ${showHeroCard ? 'mt-1' : ''} mb-3`}>
          <InfoTip
            label="Ajuda"
            title={TAB_HELP_MAP[activeTab].title}
            description={TAB_HELP_MAP[activeTab].description}
            sectionId={TAB_HELP_MAP[activeTab].sectionId}
            onOpenDocs={openDocsAt}
            align="right"
          />
        </div>
      )}

      {/* Dynamic Content Views */}
      <div className="space-y-6">
        {activeTab === 'home' && (
          <HomeDashboardSection
            onNavigate={(tab, presetRecipient) => {
              if (presetRecipient && typeof window !== 'undefined') {
                sessionStorage.setItem('kesh_prefill_recipient', presetRecipient);
              }
              setActiveTab(tab as TabType);
            }}
          />
        )}
        {activeTab === 'pocket' && (
          <MyPocketSection onNavigate={(tab) => setActiveTab(tab as TabType)} />
        )}
        {activeTab === 'contacts' && (
          <ContactsSection
            onQuickSend={(ident) => {
              if (typeof window !== 'undefined') {
                sessionStorage.setItem('kesh_prefill_recipient', ident);
              }
              setActiveTab('storepay');
            }}
          />
        )}
        {activeTab === 'paybill' && <PayBillDemoSection />}
        {activeTab === 'groups' && <GroupsSection />}
        {activeTab === 'escrow' && <EscrowP2PSection />}
        {activeTab === 'backoffice' && <BackofficeFixIT />}
          {activeTab === 'verifications' && <AccountReviewPanel />}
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
        {activeTab === 'docs' && <DocsSection initialSection={docsSection} />}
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
