// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import { API_BASE_URL, formatMT, maskFullName } from '../lib/api';
import { KeshQRCode } from './qr/KeshQRCode';
import { useSmartNfcSession, openSmartNfcModal } from './nfc/useSmartNfcSession';
import {
  CreditCard,
  Wifi,
  Snowflake,
  Copy,
  Check,
  Store,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ShieldCheck,
  ScanLine,
  RefreshCw,
  BadgeCheck,
  Crown,
  Sparkles,
  Building2,
  X,
  Radio,
  Zap,
  Palette,
} from 'lucide-react';

type CardPatternId = 'waves' | 'guilloche' | 'mesh' | 'minimal';

const ALL_CARD_PATTERNS: { id: CardPatternId; label: string }[] = [
  { id: 'waves', label: 'Ondas' },
  { id: 'guilloche', label: 'Guilloché' },
  { id: 'mesh', label: 'Malha' },
  { id: 'minimal', label: 'Minimalista' },
];

const BASIC_CARD_PATTERNS: { id: CardPatternId; label: string }[] = [
  { id: 'waves', label: 'Ondas' },
  { id: 'minimal', label: 'Minimalista' },
];

function isHigherTierAccount(role?: string, accountType?: string): boolean {
  const r = (role || '').toUpperCase();
  const t = (accountType || '').toUpperCase();
  const higherTiers = new Set([
    'PRO',
    'BUSINESS',
    'VERIFIED_BUSINESS',
    'ENTERPRISE',
    'AGENT_POS',
    'AGENT',
    'MERCHANT_ADMIN',
    'SUPER_ADMIN',
  ]);
  return higherTiers.has(r) || higherTiers.has(t);
}

interface AccountStatusData {
  user_id: string;
  account_type: string;
  verification_badge: string;
  bi_number: string;
  role: string;
  verified_at?: string;
}

interface CardTheme {
  name: string;
  label: string;
  gradient: string;
  border: string;
  accentText: string;
  patternStroke: string;
  glow: string;
  balanceText: string;
  chipFill: string;
  icon: 'emerald' | 'pro' | 'gold' | 'navy' | 'crown';
}

function resolveCardTheme(role?: string, accountType?: string): CardTheme {
  const r = (role || '').toUpperCase();
  const t = (accountType || '').toUpperCase();

  // SUPER_ADMIN always gets Master Crown
  if (r === 'SUPER_ADMIN') {
    return {
      name: 'Kesh Master Crown',
      label: 'MASTER FIXIT • ADMIN',
      gradient: 'bg-gradient-to-br from-neutral-950 via-stone-900 to-amber-950',
      border: 'border-2 border-amber-400/70',
      accentText: 'text-amber-300',
      patternStroke: '#fbbf24',
      glow: 'bg-amber-400/20',
      balanceText: 'text-amber-300',
      chipFill: 'url(#kesh-chip-gold)',
      icon: 'crown',
    };
  }
  if (r === 'AGENT_POS' || r === 'AGENT' || t === 'AGENT') {
    return {
      name: 'Kesh Agente Gold',
      label: 'REDE AGENTE POS',
      gradient: 'bg-gradient-to-br from-amber-600 via-amber-700 to-slate-900',
      border: 'border border-amber-300/45',
      accentText: 'text-amber-100',
      patternStroke: '#fde68a',
      glow: 'bg-amber-300/25',
      balanceText: 'text-amber-100',
      chipFill: 'url(#kesh-chip-gold)',
      icon: 'gold',
    };
  }
  if (
    r === 'MERCHANT_ADMIN' ||
    t === 'BUSINESS' ||
    t === 'VERIFIED_BUSINESS' ||
    t === 'ENTERPRISE'
  ) {
    return {
      name: 'Kesh Business Navy',
      label: 'CONTA EMPRESARIAL',
      gradient: 'bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950',
      border: 'border border-sky-300/35 ring-1 ring-white/15',
      accentText: 'text-sky-200',
      patternStroke: '#93c5fd',
      glow: 'bg-sky-300/15',
      balanceText: 'text-sky-200',
      chipFill: 'url(#kesh-chip-silver)',
      icon: 'navy',
    };
  }
  if (t === 'PRO' || r === 'PRO') {
    return {
      name: 'Kesh Pro Obsidian',
      label: 'CONTA PRO',
      gradient: 'bg-gradient-to-br from-zinc-900 via-neutral-900 to-emerald-950',
      border: 'border border-emerald-400/60 ring-2 ring-emerald-400/30',
      accentText: 'text-emerald-300',
      patternStroke: '#34d399',
      glow: 'bg-emerald-400/20',
      balanceText: 'text-emerald-300',
      chipFill: 'url(#kesh-chip-silver)',
      icon: 'pro',
    };
  }
  return {
    name: 'Kesh Emerald',
    label: 'CONTA PESSOAL',
    gradient: 'bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-950',
    border: 'border border-emerald-300/35',
    accentText: 'text-emerald-100',
    patternStroke: '#6ee7b7',
    glow: 'bg-emerald-300/20',
    balanceText: 'text-amber-300',
    chipFill: 'url(#kesh-chip-gold)',
    icon: 'emerald',
  };
}

function getVerificationBadgeInfo(badge?: string): { label: string; style: string } | null {
  switch ((badge || '').toUpperCase()) {
    case 'IDENTITY_VERIFIED':
      return {
        label: 'Identidade Verificada',
        style: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
      };
    case 'PRO_VERIFIED':
      return {
        label: 'Conta Pro',
        style: 'bg-emerald-400/25 text-emerald-200 border-emerald-300/60',
      };
    case 'BUSINESS_VERIFIED':
      return {
        label: 'Negócio Verificado',
        style: 'bg-sky-400/25 text-sky-100 border-sky-300/50',
      };
    default:
      return null;
  }
}

interface VirtualCardData {
  id: string;
  card_number: string;
  formatted_number: string;
  barcode_value: string;
  cardholder_name: string;
  nfc_tag: string;
  status: 'ACTIVE' | 'FROZEN' | 'BLOCKED';
}

interface CardApprovalReq {
  id: string;
  merchant_name: string;
  amount_cents: number;
  purpose: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'EXPIRED';
  expires_at: string;
  created_at: string;
}

interface NearbyNFCCard {
  card_id: string;
  barcode_value: string;
  masked_name: string;
  account_type: string;
  role: string;
  verification_badge: string;
  nfc_tag: string;
}

interface TxPinSettings {
  has_tx_pin: boolean;
  has_send_pin: boolean;
  has_card_pin: boolean;
  has_ussd_pin: boolean;
  nfc_tap_enabled: boolean;
  require_pin_on_tap: boolean;
}

// Inline SVG Guilloché / Wave / Mesh / Minimal overlay tailored per theme and selected pattern
const CardGeometricPattern: React.FC<{
  theme: CardTheme;
  frozen: boolean;
  pattern: CardPatternId;
  idPrefix?: string;
}> = ({ theme, frozen, pattern, idPrefix = 'card' }) => {
  const stroke = frozen ? '#94a3b8' : theme.patternStroke;
  const sheenId = `kesh-sheen-${idPrefix}`;
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 420 260"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={sheenId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="35%" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="kesh-chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
        <linearGradient id="kesh-chip-silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>

      {/* Subtle glossy diagonal sheen */}
      <rect width="420" height="260" fill={`url(#${sheenId})`} />

      {pattern === 'waves' && (
        <g fill="none" stroke={stroke} strokeOpacity={frozen ? 0.08 : 0.2} strokeWidth="1.2">
          <path d="M-20,185 C75,115 175,240 285,160 C350,115 402,142 440,110" />
          <path d="M-20,205 C80,135 180,255 290,178 C355,135 405,160 440,130" />
          <path d="M-20,225 C85,155 185,270 295,196 C360,155 408,178 440,152" />
          <path d="M-20,245 C90,175 190,285 300,214 C365,175 412,196 440,174" />
        </g>
      )}

      {pattern === 'guilloche' && (
        <>
          <g fill="none" stroke={stroke} strokeOpacity={frozen ? 0.08 : 0.17} strokeWidth="0.95">
            <circle cx="370" cy="40" r="55" />
            <circle cx="370" cy="40" r="78" />
            <circle cx="370" cy="40" r="101" />
            <circle cx="370" cy="40" r="124" />
            <circle cx="370" cy="40" r="147" />
            <circle cx="370" cy="40" r="170" />
          </g>
          <g fill="none" stroke={stroke} strokeOpacity={frozen ? 0.06 : 0.12} strokeWidth="0.85">
            <circle cx="40" cy="235" r="75" />
            <circle cx="40" cy="235" r="100" />
            <circle cx="40" cy="235" r="125" />
            <circle cx="40" cy="235" r="150" />
          </g>
        </>
      )}

      {pattern === 'mesh' && (
        <g fill="none" stroke={stroke} strokeOpacity={frozen ? 0.06 : 0.14} strokeWidth="0.8">
          <path d="M0,40 L420,40 M0,80 L420,80 M0,120 L420,120 M0,160 L420,160 M0,200 L420,200 M0,240 L420,240" />
          <path d="M40,0 L40,260 M80,0 L80,260 M120,0 L120,260 M160,0 L160,260 M200,0 L200,260 M240,0 L240,260 M280,0 L280,260 M320,0 L320,260 M360,0 L360,260 M400,0 L400,260" />
          <path d="M220,260 L340,140 L460,260 M260,260 L360,160 L460,260 M180,260 L320,120 L460,260" />
          <path d="M-40,120 L80,0 L200,120 M-40,160 L120,0 L280,160" />
        </g>
      )}

      {pattern === 'minimal' && (
        <g fill="none" stroke={stroke} strokeOpacity={frozen ? 0.05 : 0.1} strokeWidth="0.9">
          <line x1="0" y1="220" x2="420" y2="90" />
          <circle cx="385" cy="48" r="64" />
        </g>
      )}
    </svg>
  );
};

// Realistic EMV metallic chip SVG
const EmvChipSVG: React.FC<{ isSilver?: boolean }> = ({ isSilver }) => (
  <svg viewBox="0 0 48 36" className="w-10 h-7 sm:w-11 sm:h-8 drop-shadow-sm" aria-hidden="true">
    <rect
      x="1"
      y="1"
      width="46"
      height="34"
      rx="6"
      fill={isSilver ? 'url(#kesh-chip-silver)' : 'url(#kesh-chip-gold)'}
      stroke="rgba(15,23,42,0.35)"
      strokeWidth="1"
    />
    <g stroke="rgba(15,23,42,0.4)" strokeWidth="1" fill="none">
      <line x1="16" y1="1" x2="16" y2="35" />
      <line x1="32" y1="1" x2="32" y2="35" />
      <line x1="1" y1="12" x2="16" y2="12" />
      <line x1="1" y1="24" x2="16" y2="24" />
      <line x1="32" y1="12" x2="47" y2="12" />
      <line x1="32" y1="24" x2="47" y2="24" />
      <rect x="19" y="10" width="10" height="16" rx="2.5" />
    </g>
  </svg>
);

// Código de barras SVG nítido determinístico (zero dependências externas)
const MinimalBarcodeSVG: React.FC<{ value: string; digitsOnly?: string; large?: boolean }> = ({
  value,
  digitsOnly,
  large = false,
}) => {
  const bars: JSX.Element[] = [];
  let x = 8;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const pattern = [
      (code % 3) + 1,
      ((code >> 2) % 2) + 1,
      ((code >> 3) % 3) + 1,
      ((code >> 5) % 2) + 1,
    ];
    pattern.forEach((w, idx) => {
      if (idx % 2 === 0) {
        bars.push(
          <rect key={`${i}-${idx}`} x={x} y={6} width={w * 1.4} height={large ? 56 : 48} fill="#0f172a" />
        );
      }
      x += w * 1.4 + 1.5;
    });
  }
  const cleanDigits = digitsOnly ?? value.replace(/\D/g, '');
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200 inline-block shadow-inner ${
        large ? 'px-5 py-4 w-full max-w-md' : 'px-4 py-3'
      }`}
    >
      <svg
        viewBox={`0 0 ${Math.max(x + 8, 160)} ${large ? 68 : 60}`}
        className={large ? 'w-full h-16 sm:h-20 mx-auto' : 'w-60 h-14 mx-auto'}
      >
        {bars}
      </svg>
      <p className="text-center font-mono text-xs sm:text-sm font-black tracking-[0.22em] text-slate-900 mt-1.5">
        {value}
      </p>
      {cleanDigits && (
        <p className="text-center font-mono text-[10px] font-bold tracking-[0.25em] text-slate-500 mt-0.5">
          {cleanDigits}
        </p>
      )}
    </div>
  );
};

export const VirtualCardSection: React.FC = () => {
  const { user, token, balanceCents, refreshProfile } = useAuth();
  const isMerchantOrAgent =
    user?.role === 'AGENT_POS' || user?.role === 'MERCHANT_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [tab, setTab] = useState<'mycard' | 'charge'>('mycard');
  const [card, setCard] = useState<VirtualCardData | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<CardApprovalReq[]>([]);
  const [merchantRequests, setMerchantRequests] = useState<CardApprovalReq[]>([]);
  const [nearbyCards, setNearbyCards] = useState<NearbyNFCCard[]>([]);
  const [kycComplete, setKycComplete] = useState(true);
  const [missingKycFields, setMissingKycFields] = useState<string[]>([]);
  const [requestingCard, setRequestingCard] = useState(false);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [pinSettings, setPinSettings] = useState<TxPinSettings | null>(null);

  const [copiedNum, setCopiedNum] = useState(false);
  const [togglingFreeze, setTogglingFreeze] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fullscreen Landscape Horizontal Modal state + Auto 1:1 Ephemeral NFC Tap session
  const [isLandscapeOpen, setIsLandscapeOpen] = useState(false);
  const {
    session: cardNfcSession,
    loading: activatingCardNfc,
    startTapReady,
    stopSession,
  } = useSmartNfcSession(() => {
    void refreshProfile();
  });

  const openCardActiveView = useCallback(async () => {
    setIsLandscapeOpen(true);
    if (!token || !card || card.status !== 'ACTIVE') return;
    await startTapReady(false);
  }, [token, card, startTapReady]);

  const closeCardActiveView = useCallback(() => {
    stopSession();
    setIsLandscapeOpen(false);
  }, [stopSession]);

  // Se o utilizador aceitar uma cobrança NFC no GlobalNfcChargeModal enquanto o cartão horizontal está aberto, fechar sessão limpa
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNfcPaid = () => {
      stopSession();
      void refreshProfile();
    };
    window.addEventListener('kesh:nfc-payment-completed', onNfcPaid);
    return () => window.removeEventListener('kesh:nfc-payment-completed', onNfcPaid);
  }, [stopSession, refreshProfile]);

  // Horizontal card tooltip banner (first 5 views only)
  const [showHorizTip, setShowHorizTip] = useState(false);

  // Selected card SVG pattern persisted in localStorage
  const [cardPattern, setCardPattern] = useState<CardPatternId>('waves');

  // Capitec-style PIN confirmation modal state
  const [approvalToConfirm, setApprovalToConfirm] = useState<CardApprovalReq | null>(null);

  // Account status state (used for card theme/badge/pattern tier)
  const [accountStatus, setAccountStatus] = useState<AccountStatusData | null>(null);

  // Merchant charge form — supports KVC- (8 digits) or full 16-digit card number
  const [chargeMode, setChargeMode] = useState<'kvc' | 'card16'>('kvc');
  const [kvcDigits, setKvcDigits] = useState('');
  const [card16Digits, setCard16Digits] = useState('');
  const [chargeMT, setChargeMT] = useState('150');
  const [chargePurpose, setChargePurpose] = useState('Pagamento presencial em loja');
  const [sendingReq, setSendingReq] = useState(false);

  const loadAccountStatus = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: AccountStatusData = await res.json();
        setAccountStatus(data);
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadPinSettings = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/security/tx-pin`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setPinSettings(await res.json());
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadCard = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object' && 'has_card' in data) {
          setCard(data.has_card ? data.card : null);
          setKycComplete(Boolean(data.kyc_complete));
          setMissingKycFields(Array.isArray(data.missing_kyc_fields) ? data.missing_kyc_fields : []);
        } else {
          setCard(data);
        }
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const handleRequestCard = async () => {
    if (!token || requestingCard) return;
    setRequestingCard(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível pedir o cartão virtual.');
      }
      setCard(data);
      setFeedback({ type: 'success', text: 'Cartão Virtual ativado com sucesso!' });
      await refreshProfile();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao pedir cartão virtual.',
      });
    } finally {
      setRequestingCard(false);
    }
  };

  const loadPendingApprovals = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPendingApprovals(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadMerchantRequests = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/requests/merchant`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMerchantRequests(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    }
  }, [token]);

  const loadNearbyCards = useCallback(async () => {
    if (!token) return;
    setLoadingNearby(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/nearby-nfc`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setNearbyCards(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    } finally {
      setLoadingNearby(false);
    }
  }, [token]);

  useEffect(() => {
    loadCard();
    loadPendingApprovals();
    loadAccountStatus();
    loadPinSettings();
    loadMerchantRequests();
  }, [
    loadCard,
    loadPendingApprovals,
    loadAccountStatus,
    loadPinSettings,
    loadMerchantRequests,
  ]);

  // Show horizontal card tip only for the first 5 views, persisted in localStorage
  useEffect(() => {
    try {
      const tipKey = 'kesh_card_horiz_tip_count';
      const raw = localStorage.getItem(tipKey);
      const count = raw ? parseInt(raw, 10) : 0;
      const safeCount = Number.isFinite(count) && count >= 0 ? count : 0;
      if (safeCount < 5) {
        setShowHorizTip(true);
        localStorage.setItem(tipKey, String(safeCount + 1));
      } else {
        setShowHorizTip(false);
      }
    } catch {
      setShowHorizTip(false);
    }
  }, []);

  // Restore saved card pattern preference from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('kesh_card_pattern') as CardPatternId | null;
      if (saved && ['waves', 'guilloche', 'mesh', 'minimal'].includes(saved)) {
        setCardPattern(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectPattern = (nextPattern: CardPatternId) => {
    setCardPattern(nextPattern);
    try {
      localStorage.setItem('kesh_card_pattern', nextPattern);
    } catch {
      // Ignore storage errors
    }
  };

  // Close landscape modal on Escape AND dispose NFC session immediately (< 50ms)
  useEffect(() => {
    if (!isLandscapeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCardActiveView();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLandscapeOpen, closeCardActiveView]);

  // Polling estilo Capitec a cada 3s para aprovações pendentes & estado na loja
  useEffect(() => {
    const timer = setInterval(() => {
      loadPendingApprovals();
      if (tab === 'charge') loadMerchantRequests();
    }, 3000);
    return () => clearInterval(timer);
  }, [loadPendingApprovals, loadMerchantRequests, tab]);

  const handleToggleFreeze = async () => {
    setTogglingFreeze(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/toggle-freeze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao alterar estado do cartão.');
      setCard(data);
      setFeedback({
        type: 'success',
        text:
          data.status === 'FROZEN'
            ? 'Cartão congelado com sucesso.'
            : 'Cartão reativado com sucesso!',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar cartão.',
      });
    } finally {
      setTogglingFreeze(false);
    }
  };

  const handleDecide = async (
    reqId: string,
    decision: 'APPROVED' | 'DECLINED',
    pin?: string
  ) => {
    setDecidingId(reqId);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/approvals/${reqId}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          decision,
          ...(pin ? { pin } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao processar aprovação.');

      setFeedback({
        type: 'success',
        text:
          decision === 'APPROVED'
            ? `Pagamento aprovado! Novo saldo: ${formatMT(data.new_balance_cents)} MT.`
            : 'Pedido recusado com segurança.',
      });
      setApprovalToConfirm(null);
      await Promise.all([loadPendingApprovals(), refreshProfile()]);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha na decisão.',
      });
    } finally {
      setDecidingId(null);
    }
  };

  const handleSendChargeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountCents = Math.round(Number(chargeMT) * 100);
    if (!amountCents || amountCents <= 0) {
      setFeedback({ type: 'error', text: 'Introduza um valor válido em MT.' });
      return;
    }

    const cleanIdentifier =
      chargeMode === 'kvc'
        ? `KVC-${kvcDigits.replace(/\D/g, '')}`
        : card16Digits.replace(/\D/g, '');

    if (chargeMode === 'kvc' && kvcDigits.replace(/\D/g, '').length !== 8) {
      setFeedback({ type: 'error', text: 'Introduza exatamente os 8 dígitos após KVC-.' });
      return;
    }
    if (chargeMode === 'card16' && card16Digits.replace(/\D/g, '').length !== 16) {
      setFeedback({ type: 'error', text: 'Introduza os 16 dígitos do cartão.' });
      return;
    }

    setSendingReq(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/request-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          card_identifier: cleanIdentifier,
          amount_cents: amountCents,
          purpose: chargePurpose,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar pedido.');

      setFeedback({
        type: 'success',
        text: `Pedido enviado para aprovação do cliente (${formatMT(data.amount_cents)} MT). Aguardando confirmação estilo Capitec...`,
      });
      setKvcDigits('');
      setCard16Digits('');
      await loadMerchantRequests();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar pedido.',
      });
    } finally {
      setSendingReq(false);
    }
  };

  const handleQuickChargeNearby = (nearby: NearbyNFCCard) => {
    const digits = (nearby.barcode_value || '').replace(/^KVC-/i, '').replace(/\D/g, '');
    setChargeMode('kvc');
    setKvcDigits(digits.slice(0, 8));
    setChargePurpose(`Tap NFC • ${nearby.masked_name || 'Cliente Kesh'}`);
    setFeedback({
      type: 'success',
      text: `Cartão ${nearby.barcode_value} (${nearby.masked_name}) selecionado. Defina o valor em MT e envie o pedido.`,
    });
  };

  const copyCardNumber = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!card) return;
    await navigator.clipboard.writeText(card.card_number);
    setCopiedNum(true);
    setTimeout(() => setCopiedNum(false), 1800);
  };

  const activeTheme = resolveCardTheme(accountStatus?.role || user?.role, accountStatus?.account_type);
  const activeBadge = getVerificationBadgeInfo(accountStatus?.verification_badge);
  const availablePatterns = isHigherTierAccount(
    accountStatus?.role || user?.role,
    accountStatus?.account_type
  )
    ? ALL_CARD_PATTERNS
    : BASIC_CARD_PATTERNS;
  const effectivePattern: CardPatternId = availablePatterns.some((p) => p.id === cardPattern)
    ? cardPattern
    : 'waves';

  return (
    <div className="space-y-6">
      {/* Urgent Capitec-style In-App Approval Banner */}
      {pendingApprovals.map((req) => (
        <div
          key={req.id}
          className="bg-slate-950 text-white rounded-3xl p-5 sm:p-6 border-2 border-amber-400 shadow-2xl animate-kesh-pop"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                <ShieldCheck className="w-3.5 h-3.5" />
                Pedido de Aprovação (Estilo Capitec)
              </span>
              <h3 className="text-lg font-black mt-1">
                {req.merchant_name} solicitou{' '}
                <span className="text-emerald-400">{formatMT(req.amount_cents)} MT</span>
              </h3>
              <p className="text-xs text-slate-300">Finalidade: {req.purpose}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => handleDecide(req.id, 'DECLINED')}
                disabled={decidingId === req.id}
                className="px-4 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <XCircle className="w-4 h-4" /> Recusar
              </button>
              <button
                onClick={() => setApprovalToConfirm(req)}
                disabled={decidingId === req.id}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-lg transition"
              >
                <CheckCircle2 className="w-4 h-4" /> Aprovar
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Main Card Container */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="flex border-b border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => {
              setTab('mycard');
              setFeedback(null);
            }}
            className={`flex-1 py-3.5 px-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
              tab === 'mycard'
                ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <CreditCard className="w-4 h-4" /> Meu Cartão
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('charge');
              setFeedback(null);
            }}
            className={`flex-1 py-3.5 px-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
              tab === 'charge'
                ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ScanLine className="w-4 h-4" /> Cobrar Cartão
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {feedback && (
            <div
              className={`mb-5 p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: SEM CARTÃO AINDA (REQUISITAR APÓS KYC) */}
          {tab === 'mycard' && !card && (
            <div className="max-w-md mx-auto py-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200/80">
                <CreditCard className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-slate-900">
                  Ainda não tem Cartão Virtual
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  O Cartão Virtual Kesh é emitido mediante pedido após completar o seu KYC (BI e Data de Nascimento).
                </p>
              </div>
              {!kycComplete && missingKycFields.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs text-left">
                  <p className="font-bold mb-1">Complete o KYC no seu Perfil:</p>
                  <p className="text-[11px]">{missingKycFields.join(', ')}</p>
                </div>
              )}
              <button
                type="button"
                onClick={handleRequestCard}
                disabled={requestingCard || !kycComplete}
                className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold transition shadow-sm"
              >
                {requestingCard ? 'A emitir...' : 'Pedir Cartão'}
              </button>
            </div>
          )}

          {/* TAB 1: MEU CARTÃO VIRTUAL */}
          {tab === 'mycard' && card && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-center">
                <div className="space-y-3">
                  {/* Friendly tooltip shown only for first 5 views */}
                  {showHorizTip && (
                    <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200/90 text-emerald-900 text-xs font-semibold shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                      <span>Toque no cartão para abrir em modo horizontal</span>
                    </div>
                  )}

                  {/* PayPal/Stripe-Grade Interactive Metallic Card (click → Ativa NFC + Modo Horizontal) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => void openCardActiveView()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void openCardActiveView();
                      }
                    }}
                    title="Toque no cartão para ativar para pagamentos/recebimentos"
                    className={`group relative rounded-3xl p-5 sm:p-7 text-white shadow-2xl overflow-hidden cursor-pointer transition-all duration-300 hover:scale-[1.015] hover:shadow-emerald-950/30 aspect-[1.586/1] flex flex-col justify-between ${
                      card.status === 'FROZEN'
                        ? 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 border border-slate-500/40 opacity-90'
                        : `${activeTheme.gradient} ${activeTheme.border}`
                    }`}
                  >
                    <CardGeometricPattern
                      theme={activeTheme}
                      frozen={card.status === 'FROZEN'}
                      pattern={effectivePattern}
                      idPrefix="normal"
                    />

                    <div
                      className={`absolute -right-10 -top-10 w-44 h-44 rounded-full blur-2xl pointer-events-none ${activeTheme.glow}`}
                    />

                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-2 relative z-10">
                      <div>
                        <span
                          className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-1 ${activeTheme.accentText}`}
                        >
                          {activeTheme.icon === 'crown' && <Crown className="w-3.5 h-3.5" />}
                          {activeTheme.icon === 'pro' && <Sparkles className="w-3.5 h-3.5" />}
                          {activeTheme.icon === 'navy' && <Building2 className="w-3.5 h-3.5" />}
                          {activeTheme.label}
                        </span>
                        <span className="text-base sm:text-lg font-black tracking-tight block mt-0.5">
                          {activeTheme.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Wifi className={`w-5 h-5 rotate-90 ${activeTheme.accentText}`} />
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full backdrop-blur-sm ${
                            card.status === 'ACTIVE'
                              ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                              : 'bg-sky-400/20 text-sky-100 border border-sky-300/30'
                          }`}
                        >
                          {card.status === 'ACTIVE' ? 'ATIVO' : 'CONGELADO'}
                        </span>
                      </div>
                    </div>

                    {/* Chip + Verification Badge */}
                    <div className="flex items-center justify-between gap-2 relative z-10 my-2">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <EmvChipSVG isSilver={activeTheme.icon === 'navy' || activeTheme.icon === 'pro'} />
                        {activeBadge ? (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full border backdrop-blur-sm ${activeBadge.style}`}
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                            {activeBadge.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border bg-white/10 text-white/85 border-white/20">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Conta Não Verificada
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Number */}
                    <div className="flex items-center justify-between gap-2 relative z-10">
                      <p className="font-mono text-lg sm:text-2xl font-bold tracking-[0.14em] tabular-nums drop-shadow-sm">
                        {card.formatted_number}
                      </p>
                      <button
                        type="button"
                        onClick={copyCardNumber}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/25 transition shrink-0"
                        title="Copiar número do cartão"
                      >
                        {copiedNum ? (
                          <Check className="w-4 h-4 text-emerald-300" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {/* Holder & Balance */}
                    <div className="flex items-end justify-between relative z-10 pt-2">
                      <div className="min-w-0 pr-2">
                        <span className="text-[10px] uppercase text-white/70 block">Titular</span>
                        <span className="text-xs sm:text-sm font-bold truncate block">
                          {card.cardholder_name}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] uppercase text-white/70 block">
                          Saldo Disponível
                        </span>
                        <span className={`text-lg sm:text-xl font-black tabular-nums ${activeTheme.balanceText}`}>
                          {formatMT(balanceCents)} MT
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Pattern Theme Picker */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-emerald-600" />
                      Padrão do Cartão
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {availablePatterns.map((p) => {
                        const selected = effectivePattern === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSelectPattern(p.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Barcode + NFC Status + Freeze Controls */}
                <div className="text-center space-y-4">
                  <p className="text-xs text-slate-600 font-medium leading-relaxed">
                    Toque no cartão para abrir em{' '}
                    <strong>ecrã inteiro horizontal</strong> ou apresente este{' '}
                    <strong>código de barras</strong> ao agente/loja. Receberá um pedido
                    instantâneo para <strong>aprovar com PIN</strong> (estilo Capitec).
                  </p>

                  <MinimalBarcodeSVG value={card.barcode_value} />

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border ${
                        pinSettings?.nfc_tap_enabled
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" />
                      {pinSettings?.nfc_tap_enabled ? 'NFC Tap Ativo' : 'NFC Tap Desativado'}
                    </span>

                    <button
                      type="button"
                      onClick={() => openSmartNfcModal({ tab: 'tap' })}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      <span>Smart NFC</span>
                    </button>

                    <button
                      onClick={handleToggleFreeze}
                      disabled={togglingFreeze}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                        card.status === 'ACTIVE'
                          ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                      }`}
                    >
                      <Snowflake className="w-3.5 h-3.5" />
                      {card.status === 'ACTIVE' ? 'Congelar' : 'Ativar'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COBRAR / TRANSFERIR POR CARTÃO / NFC (TODOS OS PERFIS) */}
          {tab === 'charge' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleSendChargeRequest} className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      Introduza os <strong>8 dígitos</strong> após <code>KVC-</code> ou os{' '}
                      <strong>16 dígitos</strong> do cartão, ou cobre por aproximação 1:1 no{' '}
                      <strong>Smart NFC</strong>.
                    </span>
                    <button
                      type="button"
                      onClick={() => openSmartNfcModal({ tab: 'charge' })}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black shrink-0 flex items-center gap-1 transition"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      <span>Cobrar NFC</span>
                    </button>
                  </div>

                  {/* Mode Switcher */}
                  <div className="flex rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setChargeMode('kvc')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        chargeMode === 'kvc'
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      Código KVC- (8 dígitos)
                    </button>
                    <button
                      type="button"
                      onClick={() => setChargeMode('card16')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        chargeMode === 'card16'
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      Cartão (16 dígitos)
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {chargeMode === 'kvc'
                        ? 'Código de Barras (8 dígitos)'
                        : 'Número Completo do Cartão (16 dígitos)'}
                    </label>
                    {chargeMode === 'kvc' ? (
                      <div className="flex items-stretch rounded-2xl border border-slate-300 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500">
                        <span className="px-4 py-3 bg-slate-900 text-emerald-300 font-mono text-sm font-black flex items-center select-none">
                          KVC-
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={8}
                          value={kvcDigits}
                          onChange={(e) =>
                            setKvcDigits(e.target.value.replace(/\D/g, '').slice(0, 8))
                          }
                          placeholder="12345678"
                          className="flex-1 px-4 py-3 font-mono text-sm font-bold tracking-[0.18em] text-slate-900 focus:outline-none"
                          required
                        />
                      </div>
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={19}
                        value={card16Digits}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                          const formatted = raw.replace(/(.{4})/g, '$1 ').trim();
                          setCard16Digits(formatted);
                        }}
                        placeholder="5077 1234 5678 9012"
                        className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-mono text-sm font-bold tracking-[0.12em] focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        required
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Valor (MT)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={chargeMT}
                        onChange={(e) => setChargeMT(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Finalidade
                      </label>
                      <input
                        type="text"
                        value={chargePurpose}
                        onChange={(e) => setChargePurpose(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={sendingReq}
                    className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black shadow-lg disabled:opacity-50 transition"
                  >
                    {sendingReq ? 'A enviar...' : 'Enviar pedido'}
                  </button>
                </form>

                {/* Pedidos Enviados (Tempo Real) */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-extrabold uppercase text-slate-500 flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5" /> Pedidos Enviados (Tempo Real)
                    </h3>
                    <button
                      onClick={loadMerchantRequests}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                      title="Atualizar pedidos"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {merchantRequests.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">
                      Nenhum pedido enviado ainda.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {merchantRequests.map((r) => (
                        <div
                          key={r.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{r.purpose}</p>
                            <p className="text-[10px] text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {formatMT(r.amount_cents)} MT
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                              r.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'DECLINED' || r.status === 'EXPIRED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.status === 'APPROVED'
                              ? '✓ APROVADO'
                              : r.status === 'PENDING'
                              ? 'Aguardando...'
                              : r.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Landscape Horizontal Card Modal */}
      {isLandscapeOpen && card && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/92 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Cartão Virtual em Ecrã Inteiro Horizontal"
          onClick={closeCardActiveView}
        >
          <button
            type="button"
            onClick={closeCardActiveView}
            className="fixed top-4 right-4 z-[100] w-12 h-12 rounded-full bg-white hover:bg-emerald-300 text-slate-950 border-2 border-slate-900/20 shadow-2xl flex items-center justify-center transition active:scale-95"
            aria-label="Fechar ecrã inteiro"
            title="Fechar (Esc)"
          >
            <X className="w-6 h-6 stroke-[2.5]" />
          </button>

          <div
            className="w-full max-w-4xl flex flex-col lg:flex-row items-center justify-center gap-6 py-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Large Wide Horizontal Card */}
            <div
              className={`relative w-full max-w-xl rounded-3xl p-6 sm:p-9 text-white shadow-2xl overflow-hidden aspect-[1.586/1] flex flex-col justify-between ${
                card.status === 'FROZEN'
                  ? 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 border border-slate-500/40'
                  : `${activeTheme.gradient} ${activeTheme.border}`
              }`}
            >
              <CardGeometricPattern
                theme={activeTheme}
                frozen={card.status === 'FROZEN'}
                pattern={effectivePattern}
                idPrefix="landscape"
              />

              <div className="flex items-start justify-between gap-3 relative z-10">
                <div>
                  <span
                    className={`text-[11px] font-black uppercase tracking-widest flex items-center gap-1.5 ${activeTheme.accentText}`}
                  >
                    {activeTheme.icon === 'crown' && <Crown className="w-4 h-4" />}
                    {activeTheme.icon === 'pro' && <Sparkles className="w-4 h-4" />}
                    {activeTheme.icon === 'navy' && <Building2 className="w-4 h-4" />}
                    {activeTheme.label}
                  </span>
                  <span className="text-xl sm:text-2xl font-black tracking-tight block mt-0.5">
                    {activeTheme.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Wifi className={`w-6 h-6 rotate-90 ${activeTheme.accentText}`} />
                  <span
                    className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                      pinSettings?.nfc_tap_enabled
                        ? 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40'
                        : 'bg-white/10 text-white/75 border-white/20'
                    }`}
                  >
                    {pinSettings?.nfc_tap_enabled ? 'NFC ATIVO' : 'NFC OFF'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 relative z-10">
                <EmvChipSVG isSilver={activeTheme.icon === 'navy' || activeTheme.icon === 'pro'} />
                {activeBadge ? (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-black px-3 py-1 rounded-full border ${activeBadge.style}`}
                  >
                    <BadgeCheck className="w-4 h-4" />
                    {activeBadge.label}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border bg-white/10 text-white/85 border-white/20">
                    <ShieldCheck className="w-4 h-4" />
                    Conta Não Verificada
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 relative z-10">
                <p className="font-mono text-xl sm:text-3xl font-bold tracking-[0.16em] tabular-nums">
                  {card.formatted_number}
                </p>
                <button
                  type="button"
                  onClick={copyCardNumber}
                  className="p-2.5 rounded-xl bg-white/10 hover:bg-white/25 transition shrink-0"
                  title="Copiar número do cartão"
                >
                  {copiedNum ? <Check className="w-5 h-5 text-emerald-300" /> : <Copy className="w-5 h-5" />}
                </button>
              </div>

              <div className="flex items-end justify-between relative z-10">
                <div>
                  <span className="text-[10px] uppercase text-white/70 block">Titular</span>
                  <span className="text-sm sm:text-base font-bold">{card.cardholder_name}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-white/70 block">Saldo Disponível</span>
                  <span className={`text-xl sm:text-2xl font-black tabular-nums ${activeTheme.balanceText}`}>
                    {formatMT(balanceCents)} MT
                  </span>
                </div>
              </div>
            </div>

            {/* Scannable Barcode + Live 1:1 Ephemeral NFC Tap Panel */}
            <div className="w-full max-w-sm bg-white/95 rounded-3xl p-5 text-center shadow-2xl space-y-3">
              <div className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                <ScanLine className="w-4 h-4 text-emerald-600" />
                Apresentar no Caixa / POS / Amigo
              </div>
              <MinimalBarcodeSVG
                value={card.barcode_value}
                digitsOnly={card.barcode_value.replace(/\D/g, '')}
                large
              />

              {/* Live 1:1 Anti-Collision 4D Tap Code + QR Tap */}
              {card.status === 'ACTIVE' && (
                <div className="rounded-2xl bg-slate-950 text-white p-3.5 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                    <span className="text-emerald-400 flex items-center gap-1">
                      <Wifi className="w-3.5 h-3.5 animate-pulse" />
                      Tap 1:1 Anti-Colisão
                    </span>
                    <span className="text-amber-300">Descarte Instantâneo</span>
                  </div>

                  {activatingCardNfc ? (
                    <p className="text-xs text-slate-300 py-2">A ativar código Tap efémero...</p>
                  ) : cardNfcSession?.status === 'COMPLETED' ? (
                    <div className="py-1 text-emerald-300 text-xs font-black">
                      Recebido +{formatMT(cardNfcSession.received_amount_cents || 0)} MT!
                    </div>
                  ) : cardNfcSession?.tap_code ? (
                    <div className="flex items-center justify-between gap-3 bg-white/5 rounded-xl p-2.5">
                      <div className="text-left">
                        <span className="text-[9px] uppercase text-slate-400 font-bold block">
                          Seu Código Tap 4D
                        </span>
                        <span className="font-mono text-2xl font-black tracking-[0.22em] text-amber-300 tabular-nums">
                          {cardNfcSession.tap_code}
                        </span>
                        <span className="text-[10px] text-slate-300 block mt-0.5 leading-tight">
                          Informe os 4 dígitos a quem cobra para receber o popup de PIN na hora.
                        </span>
                      </div>
                      <div className="shrink-0">
                        <KeshQRCode
                          value={`${
                            typeof window !== 'undefined'
                              ? window.location.origin
                              : 'https://kesh.grupofixit.co.mz'
                          }/?tap=${encodeURIComponent(
                            cardNfcSession.ephemeral_token || cardNfcSession.tap_code
                          )}`}
                          size={76}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-300">
                      Toque em &ldquo;Renovar Tap&rdquo; para gerar um código 4D efémero.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void openCardActiveView()}
                  disabled={card.status !== 'ACTIVE' || activatingCardNfc}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition disabled:opacity-50"
                >
                  Renovar Tap 4D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeCardActiveView();
                    openSmartNfcModal({ tab: 'tap' });
                  }}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-black transition"
                >
                  Digitar Código 4D
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Capitec-style PIN Confirmation Modal */}
      <PinConfirmModal
        isOpen={Boolean(approvalToConfirm)}
        title="Confirmar Pagamento"
        recipient={approvalToConfirm?.merchant_name || ''}
        amountCents={approvalToConfirm?.amount_cents || 0}
        purpose={approvalToConfirm?.purpose || ''}
        pinType="CARD"
        token={token}
        onClose={() => setApprovalToConfirm(null)}
        onConfirmed={async (pin) => {
          if (!approvalToConfirm) return;
          await handleDecide(approvalToConfirm.id, 'APPROVED', pin);
        }}
      />
    </div>
  );
};
