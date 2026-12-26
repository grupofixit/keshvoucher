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
import { canAccessTab, getDefaultTabForRole } from '../lib/roles';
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
    title: 'Meus Vouchers',
    description: 'Acompanhe os seus KeshPins, bilhetes e cupões ativos, usados ou prestes a expirar.',
  },
  contacts: {
    sectionId: 'pagar',
    title: 'Contactos & Favoritos',
    description: 'Guarde contactos por @user, telefone (9 dígitos) ou ID Mãe (6 dígitos) para enviar em 1 toque.',
  },
  paybill: {
    sectionId: 'inicio',
    title: 'Pagar Serviços',
    description: 'Pague os seus serviços pessoais (Credelec EDM, FIPAG, DStv/GOtv/Zap e recargas) com saldo Kesh.',
  },
  groups: {
    sectionId: 'pagar',
    title: 'Carteiras de Grupo',
    description: 'Crie grupos para Família, Amigos ou Trabalho com saldo partilhado e regras de levantamento.',
  },
  escrow: {
    sectionId: 'seguranca',
    title: 'Compra Protegida',
    description: 'Retenha fundos em garantia até confirmar a entrega do produto ou serviço.',
  },
  backoffice: {
    sectionId: 'agentes',
    title: 'Backoffice & Custódia',
    description: 'Acompanhe o saldo em custódia, taxas e a conciliação contabilística em tempo real (1 Kesh = 1 MT).',
  },
  developer: {
    sectionId: 'agentes',
    title: 'API & Integrações',
    description: 'Gira chaves de API, webhooks e a integração do SDK oficial KeshVoucher na sua loja ou sistema.',
  },
  enterprise: {
    sectionId: 'agentes',
    title: 'Operações em Lote',
    description: 'Emita vouchers em lote, monitorize filas de entrega e controle o saldo dos seus sub-agentes.',
  },
  agent: {
    sectionId: 'agentes',
    title: 'Terminal POS',
    description: 'Emita talões com KeshPin de 16 dígitos e faça recargas rápidas usando códigos de 6 dígitos.',
  },
  cashin: {
    sectionId: 'inicio',
    title: 'Depositar & KeshPin',
    description: 'Carregue a sua conta em MT via M-Pesa, e-Mola, mKesh, SIMOrede ou resgatando um KeshPin.',
  },
  storepay: {
    sectionId: 'pagar',
    title: 'Enviar, Receber & Pagar em Loja',
    description: 'Envie para qualquer conta, gere Token 6D de loja, mostre o seu QR ou use o Smart NFC 1:1.',
  },
  card: {
    sectionId: 'cartao',
    title: 'Cartão Virtual Kesh',
    description: 'Mostre o código de barras em modo horizontal, use o Smart NFC ou aprove pedidos no telemóvel.',
  },
  history: {
    sectionId: 'historico',
    title: 'Extrato & Comprovativos',
    description: 'Consulte todos os movimentos, recibos detalhados e referências verificáveis de cada operação.',
  },
  split: {
    sectionId: 'vouchers',
    title: 'Dividir & Juntar PINs',
    description: 'Divida vouchers grandes para obter troco imediato ou junte vários PINs num só saldo em MT.',
  },
  vas: {
    sectionId: 'inicio',
    title: 'Pacotes & Recargas',
    description: 'Compre saldo móvel e eletricidade Credelec usando diretamente os seus Kesh (1 Kesh = 1 MT).',
  },
  arcade: {
    sectionId: 'inicio',
    title: 'Roda de Prémios',
    description: 'Participe nos giros promocionais com prémios em Kesh creditados na sua carteira.',
  },
  pillars: {
    sectionId: 'vouchers',
    title: 'Presentes, Links & Saque',
    description: 'Verifique PINs, envie Vouchers Presente, crie Links de Cobrança e levante para carteira móvel.',
  },
  ussd: {
    sectionId: 'inicio',
    title: 'Simulador *777#',
    description: 'Experimente o menu USSD offline para registo, consulta de saldo e resgate de PIN.',
  },
  profile: {
    sectionId: 'seguranca',
    title: 'Perfil & Segurança',
    description: 'Proteja a sua conta com PIN transacional e gira os seus limites e dados pessoais.',
  },
  verifications: {
    sectionId: 'agentes',
    title: 'Aprovar Contas',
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

    if (!canAccessTab(user.role, activeTab)) {
      setActiveTab(getDefaultTabForRole(user.role));
    }
  }, [user, activeTab]);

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

  // Cada hub operacional tem o seu cabeçalho executivo próprio (zero banners duplicados)
  const showHeroCard = false;
  const effectiveTab: TabType = canAccessTab(user.role, activeTab)
    ? activeTab
    : getDefaultTabForRole(user.role);
  const activeHelp = TAB_HELP_MAP[effectiveTab as Exclude<TabType, 'docs'>] || TAB_HELP_MAP.home;

  return (
    <DashboardLayout
      activeTab={effectiveTab}
      setActiveTab={setActiveTab}
      user={user}
      balanceCents={balanceCents}
      onLogout={logout}
      onOpenSecurity={() => setIsSecurityModalOpen(true)}
    >
      {/* Top Welcome UserCard Banner (reservado se necessário no futuro) */}
      {showHeroCard && (
        <UserCard
          user={user}
          balanceCents={balanceCents}
          onNavigate={(tab) => setActiveTab(tab)}
        />
      )}

      {/* Contextual Help InfoTip Bar */}
      {effectiveTab !== 'docs' && (
        <div className="flex items-center justify-end mb-3">
          <InfoTip
            label="Ajuda"
            title={activeHelp.title}
            description={activeHelp.description}
            sectionId={activeHelp.sectionId}
            onOpenDocs={openDocsAt}
            align="right"
          />
        </div>
      )}

      {/* Dynamic Content Views (protegido por RBAC) */}
      <div className="space-y-6">
        {effectiveTab === 'home' && (
          <HomeDashboardSection
            onNavigate={(tab, presetRecipient) => {
              if (presetRecipient && typeof window !== 'undefined') {
                sessionStorage.setItem('kesh_prefill_recipient', presetRecipient);
              }
              setActiveTab(tab as TabType);
            }}
          />
        )}
        {effectiveTab === 'pocket' && (
          <MyPocketSection onNavigate={(tab) => setActiveTab(tab as TabType)} />
        )}
        {effectiveTab === 'contacts' && (
          <ContactsSection
            onQuickSend={(ident) => {
              if (typeof window !== 'undefined') {
                sessionStorage.setItem('kesh_prefill_recipient', ident);
              }
              setActiveTab('storepay');
            }}
          />
        )}
        {effectiveTab === 'paybill' && <PayBillDemoSection />}
        {effectiveTab === 'groups' && <GroupsSection />}
        {effectiveTab === 'escrow' && <EscrowP2PSection />}
        {effectiveTab === 'backoffice' && <BackofficeFixIT onNavigate={(tab) => setActiveTab(tab as TabType)} />}
        {effectiveTab === 'verifications' && <AccountReviewPanel />}
        {effectiveTab === 'developer' && <DeveloperPortal onNavigate={(tab) => setActiveTab(tab as TabType)} />}
        {effectiveTab === 'enterprise' && <EnterpriseOpsSection />}
        {effectiveTab === 'agent' && <AgentPOSTerminal onNavigate={(tab) => setActiveTab(tab as TabType)} />}
        {effectiveTab === 'cashin' && <WalletCashInSection />}
        {effectiveTab === 'storepay' && <StorePaymentSection />}
        {effectiveTab === 'card' && <VirtualCardSection />}
        {effectiveTab === 'history' && <DetailedHistorySection />}
        {effectiveTab === 'split' && <IndependentSplitSection />}
        {effectiveTab === 'vas' && <VASServices />}
        {effectiveTab === 'arcade' && <KeshArcade />}
        {effectiveTab === 'pillars' && <PillarsHubSection />}
        {effectiveTab === 'ussd' && <USSDSimulator />}
        {effectiveTab === 'profile' && <UserProfileSection />}
        {effectiveTab === 'docs' && <DocsSection initialSection={docsSection} />}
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
