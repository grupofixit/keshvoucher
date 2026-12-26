// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatKeshIdDigits, formatMT, formatMozPhoneLocal, formatUserHandle, toCents } from '../lib/api';
import { apiFetch } from '../lib/http';
import {
  User,
  Shield,
  Key,
  Smartphone,
  Wallet,
  Lock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Edit3,
  Calendar,
  CreditCard,
  Phone,
  Mail,
  ShieldCheck,
  Building,
  Store,
  Check,
  Eye,
  EyeOff,
  Clock,
  LogOut,
  Laptop,
  Radio,
  Send,
  Copy,
  Fingerprint,
  BadgeCheck,
  ArrowUpRight,
} from 'lucide-react';

interface AccountStatusData {
  user_id: string;
  account_type: string;
  verification_badge: string;
  bi_number: string;
  role: string;
  verified_at?: string;
}

function getVerificationBadgeInfo(badge?: string): { label: string; style: string } {
  switch ((badge || '').toUpperCase()) {
    case 'IDENTITY_VERIFIED':
      return {
        label: 'Identidade Verificada',
        style: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    case 'PRO_VERIFIED':
      return {
        label: 'Conta Pro',
        style: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60',
      };
    case 'BUSINESS_VERIFIED':
      return {
        label: 'Negócio Verificado',
        style: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
      };
    default:
      return {
        label: 'Não Verificada',
        style: 'bg-slate-800 text-slate-300 border-slate-600/70',
      };
  }
}

interface TxPinSettings {
  has_tx_pin: boolean;
  has_send_pin: boolean;
  has_card_pin: boolean;
  has_ussd_pin: boolean;
  nfc_tap_enabled: boolean;
  require_pin_on_tap: boolean;
  require_pin_normal?: boolean;
  require_pin_card?: boolean;
  require_pin_nfc?: boolean;
  limit_normal_cents?: number;
  limit_card_cents?: number;
  limit_nfc_cents?: number;
}

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function centsToInputMT(cents?: number | null, fallbackCents = 150000): string {
  const val = typeof cents === 'number' && cents > 0 ? Math.trunc(cents) : fallbackCents;
  const whole = Math.floor(val / 100);
  const frac = val % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, '0')}`;
}

interface FullProfileData {
  id: string;
  username: string;
  username_customized?: boolean;
  kesh_id: string;
  full_name: string;
  email: string;
  phone_number: string;
  role: string;
  status: string;
  mfa_enabled: boolean;
  bi_number: string;
  birth_date: string;
  has_ussd_pin: boolean;
  wallet_id: string;
  wallet_balance_cents: number;
  wallet_owner_type: string;
  failed_login_attempts: number;
  locked_until?: string;
  last_login_at?: string;
  last_login_ip?: string;
  created_at: string;
}

export const UserProfileSection: React.FC = () => {
  const { user, token, refreshToken, switchPersona, refreshProfile } = useAuth();
  const [profile, setProfile] = useState<FullProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'profile' | 'security' | 'preferences' | 'wallet' | 'personas'>('profile');

  // Feedback States
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Formulário de Edição de Perfil
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBI, setEditBI] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Formulário de Troca de Senha
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Formulário de PIN USSD
  const [ussdPin, setUssdPin] = useState('');
  const [confirmUssdPin, setConfirmUssdPin] = useState('');
  const [isSavingPin, setIsSavingPin] = useState(false);

  // Copiar ID Mãe
  const [copiedId, setCopiedId] = useState(false);

  // Escolha única de @username personalizado (1x)
  const [customUsernameInput, setCustomUsernameInput] = useState('');
  const [isSavingUsername, setIsSavingUsername] = useState(false);

  // Verificação de Perfil KYC
  const [kycBiInput, setKycBiInput] = useState('');
  const [kycBirthInput, setKycBirthInput] = useState('');
  const [isVerifyingKyc, setIsVerifyingKyc] = useState(false);

  // Visibilidade Pública da Conta (Anti-Enumeração)
  const [publicDiscoverable, setPublicDiscoverable] = useState(true);
  const [isSavingVisibility, setIsSavingVisibility] = useState(false);

  // Cartões Virtuais (consulta e requisição pós-KYC)
  const [virtualCard, setVirtualCard] = useState<any | null>(null);
  const [cardKycComplete, setCardKycComplete] = useState(true);
  const [cardMissingKyc, setCardMissingKyc] = useState<string[]>([]);
  const [isRequestingCard, setIsRequestingCard] = useState(false);

  // PINs Transacionais & Preferências NFC Tap + Limites por Operação
  const [txSettings, setTxSettings] = useState<TxPinSettings | null>(null);
  const [activePinType, setActivePinType] = useState<'TX' | 'SEND' | 'CARD'>('TX');
  const [txPinInput, setTxPinInput] = useState('');
  const [txPinConfirm, setTxPinConfirm] = useState('');
  const [isSavingTxPin, setIsSavingTxPin] = useState(false);
  const [isSavingNfc, setIsSavingNfc] = useState(false);
  const [requirePinNormal, setRequirePinNormal] = useState<boolean>(true);
  const [requirePinCard, setRequirePinCard] = useState<boolean>(true);
  const [requirePinNfc, setRequirePinNfc] = useState<boolean>(false);
  const [limitNormalMT, setLimitNormalMT] = useState<string>('50000');
  const [limitCardMT, setLimitCardMT] = useState<string>('25000');
  const [limitNfcMT, setLimitNfcMT] = useState<string>('1500');
  const [isSavingLimits, setIsSavingLimits] = useState<boolean>(false);

  const syncTxPinFormFromSettings = (data: TxPinSettings) => {
    setTxSettings(data);
    setRequirePinNormal(data.require_pin_normal ?? true);
    setRequirePinCard(data.require_pin_card ?? true);
    setRequirePinNfc(data.require_pin_nfc ?? data.require_pin_on_tap ?? false);
    setLimitNormalMT(centsToInputMT(data.limit_normal_cents, 5000000));
    setLimitCardMT(centsToInputMT(data.limit_card_cents, 2500000));
    setLimitNfcMT(centsToInputMT(data.limit_nfc_cents, 150000));
  };

  // Tipo de Conta & Verificação KYC (Upgrade)
  const [accountStatus, setAccountStatus] = useState<AccountStatusData | null>(null);
  const [upgradeTarget, setUpgradeTarget] = useState<'PRO' | 'BUSINESS' | 'VERIFIED_BUSINESS'>('PRO');
  const [upgradeBiOrNuit, setUpgradeBiOrNuit] = useState('');
  const [isRequestingUpgrade, setIsRequestingUpgrade] = useState(false);

  // Sessões
  const [sessions, setSessions] = useState<any[]>([]);

  // Carregar Perfil Completo
  const fetchProfile = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/profile`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data: FullProfileData = await res.json();
        setProfile(data);
        setEditFullName(data.full_name || '');
        setEditEmail(data.email || '');
        setEditPhone(formatMozPhoneLocal(data.phone_number) === '—' ? '' : formatMozPhoneLocal(data.phone_number));
        setEditBI(data.bi_number || '');
        setEditBirthDate(data.birth_date || '');
      } else {
        throw new Error('Falha ao carregar perfil do backend');
      }
    } catch {
      // Fallback com dados do utilizador logado no contexto
      if (user) {
        setProfile({
          id: user.id,
          username: user.username || 'dev',
          kesh_id: user.kesh_id || 'KSH-ADM-000001',
          full_name: user.full_name || 'Utilizador Kesh',
          email: user.email || 'dev@grupofixit.co.mz',
          phone_number: formatMozPhoneLocal(user.phone_number) !== '—' ? formatMozPhoneLocal(user.phone_number) : '840000000',
          role: user.role || 'SUPER_ADMIN',
          status: user.status || 'ACTIVE',
          mfa_enabled: user.mfa_enabled || false,
          bi_number: '110100482910A',
          birth_date: '1990-01-01',
          has_ussd_pin: true,
          wallet_id: user.wallet_id || '00000000-0000-0000-0000-000000000000',
          wallet_balance_cents: 5000000000,
          wallet_owner_type: 'SYSTEM_ESCROW',
          failed_login_attempts: 0,
          created_at: new Date().toISOString(),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSessions = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch {
      // Silencioso em fallback
    }
  };

  const fetchTxPinSettings = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<TxPinSettings>('/api/v1/security/tx-pin', { token });
      if (res.ok && res.data) {
        syncTxPinFormFromSettings(res.data);
      }
    } catch {
      // Silencioso em fallback
    }
  };

  const fetchAccountStatus = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: AccountStatusData = await res.json();
        setAccountStatus(data);
        if (data.bi_number) setUpgradeBiOrNuit(data.bi_number);
      }
    } catch {
      // Silencioso em fallback
    }
  };

  const fetchVirtualCard = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object' && 'has_card' in data) {
          setVirtualCard(data.has_card ? data.card : null);
          setCardKycComplete(Boolean(data.kyc_complete));
          setCardMissingKyc(Array.isArray(data.missing_kyc_fields) ? data.missing_kyc_fields : []);
        } else {
          setVirtualCard(data);
        }
      }
    } catch {
      // Silencioso
    }
  };

  const handleVerifyKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    setIsVerifyingKyc(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/verify-kyc`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bi_number: kycBiInput.trim(),
          birth_date: kycBirthInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao verificar KYC.');
      }
      setAccountStatus(data);
      setSuccessMsg('Perfil KYC verificado com sucesso! Já pode requisitar o seu Cartão Virtual.');
      await Promise.all([fetchProfile(), fetchVirtualCard(), refreshProfile()]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao verificar KYC.');
    } finally {
      setIsVerifyingKyc(false);
    }
  };

  const handleRequestVirtualCard = async () => {
    if (!token || isRequestingCard) return;
    setSuccessMsg('');
    setErrorMsg('');
    setIsRequestingCard(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/card/request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível emitir o cartão virtual.');
      }
      setVirtualCard(data);
      setSuccessMsg('Cartão Virtual emitido e ativado com sucesso!');
      await refreshProfile();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao pedir cartão virtual.');
    } finally {
      setIsRequestingCard(false);
    }
  };

  const fetchVisibility = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/visibility`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPublicDiscoverable(Boolean(data.public_discoverable));
      }
    } catch {
      // Silencioso
    }
  };

  const handleToggleVisibility = async () => {
    if (!token || isSavingVisibility) return;
    const next = !publicDiscoverable;
    setIsSavingVisibility(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/visibility`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ public_discoverable: next }),
      });
      if (res.ok) {
        setPublicDiscoverable(next);
        showNotification(
          next
            ? 'Visibilidade pública ativada (apenas correspondência exata de @user / ID Mãe).'
            : 'Visibilidade pública desativada. Apenas os seus contactos e quem já recebeu de si podem vê-lo.'
        );
      }
    } finally {
      setIsSavingVisibility(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchSessions();
    fetchTxPinSettings();
    fetchAccountStatus();
    fetchVirtualCard();
    fetchVisibility();
  }, [token]);

  const showNotification = (msg: string, isErr = false) => {
    if (isErr) {
      setErrorMsg(msg);
      setSuccessMsg('');
    } else {
      setSuccessMsg(msg);
      setErrorMsg('');
    }
    setTimeout(() => {
      setSuccessMsg('');
      setErrorMsg('');
    }, 4000);
  };

  // Salvar Alteração de Perfil
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          full_name: editFullName,
          email: editEmail,
          phone_number: editPhone,
          bi_number: editBI,
          birth_date: editBirthDate,
        }),
      });
      if (res.ok) {
        showNotification('Perfil atualizado com sucesso no KeshVoucher!');
        setIsEditingProfile(false);
        fetchProfile();
      } else {
        const err = await res.json();
        showNotification(err.error || 'Erro ao atualizar perfil', true);
      }
    } catch (err: any) {
      showNotification(err.message || 'Erro de conexão com o servidor', true);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Alterar Senha
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showNotification('A confirmação de senha não coincide com a nova senha', true);
      return;
    }
    if (newPassword.length < 8) {
      showNotification('A nova senha deve ter no mínimo 8 caracteres', true);
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });
      if (res.ok) {
        showNotification('Senha alterada com sucesso!');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        const err = await res.json();
        showNotification(err.error || 'Erro ao alterar senha', true);
      }
    } catch (err: any) {
      showNotification(err.message || 'Erro de conexão', true);
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Definir PIN USSD
  const handleSetUSSDPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ussdPin !== confirmUssdPin) {
      showNotification('Os PINs digitados não coincidem', true);
      return;
    }
    if (ussdPin.length !== 4) {
      showNotification('O PIN USSD deve conter exatamente 4 dígitos', true);
      return;
    }

    setIsSavingPin(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/set-ussd-pin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin: ussdPin }),
      });
      if (res.ok) {
        showNotification('PIN de 4 dígitos do USSD (*777#) configurado com sucesso!');
        setUssdPin('');
        setConfirmUssdPin('');
        fetchProfile();
      } else {
        const err = await res.json();
        showNotification(err.error || 'Erro ao salvar PIN USSD', true);
      }
    } catch (err: any) {
      showNotification(err.message || 'Erro de conexão', true);
    } finally {
      setIsSavingPin(false);
    }
  };

  // Guardar PIN Transacional (TX / SEND / CARD)
  const handleSaveTxPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (txPinInput.length !== 4) {
      showNotification('O PIN deve conter exatamente 4 dígitos numéricos.', true);
      return;
    }
    if (txPinInput !== txPinConfirm) {
      showNotification('Os PINs introduzidos não coincidem.', true);
      return;
    }
    setIsSavingTxPin(true);
    try {
      const res = await apiFetch<TxPinSettings>('/api/v1/security/tx-pin', {
        method: 'POST',
        token,
        body: JSON.stringify({
          pin_type: activePinType,
          pin: txPinInput,
        }),
      });
      if (!res.ok) {
        throw new Error(res.error || 'Erro ao guardar PIN transacional.');
      }
      if (res.data) {
        syncTxPinFormFromSettings(res.data);
      }
      setTxPinInput('');
      setTxPinConfirm('');
      const label =
        activePinType === 'TX'
          ? 'PIN Geral'
          : activePinType === 'SEND'
          ? 'PIN de Envios'
          : 'PIN de Cartão';
      showNotification(`${label} atualizado com segurança!`);
    } catch (err: unknown) {
      showNotification(
        err instanceof Error ? err.message : 'Erro ao guardar PIN transacional.',
        true
      );
    } finally {
      setIsSavingTxPin(false);
    }
  };

  // Alternar preferências NFC Tap
  const handleToggleNfcPref = async (field: 'nfc_tap_enabled' | 'require_pin_on_tap') => {
    if (!token) return;
    const current = txSettings?.[field] ?? false;
    const nextValue = !current;
    setIsSavingNfc(true);
    try {
      const bodyPayload: Record<string, boolean> = { [field]: nextValue };
      if (field === 'require_pin_on_tap') {
        bodyPayload.require_pin_nfc = nextValue;
      }
      const res = await apiFetch<TxPinSettings>('/api/v1/security/tx-pin', {
        method: 'POST',
        token,
        body: JSON.stringify(bodyPayload),
      });
      if (!res.ok) {
        throw new Error(res.error || 'Erro ao atualizar preferência NFC.');
      }
      if (res.data) {
        syncTxPinFormFromSettings(res.data);
      }
      showNotification(
        field === 'nfc_tap_enabled'
          ? `Tap / NFC ${nextValue ? 'ativado' : 'desativado'} com sucesso!`
          : `Confirmação de PIN no Tap ${nextValue ? 'ativada' : 'desativada'}!`
      );
    } catch (err: unknown) {
      showNotification(
        err instanceof Error ? err.message : 'Falha ao atualizar preferência NFC.',
        true
      );
    } finally {
      setIsSavingNfc(false);
    }
  };

  // Guardar Regras de Exigência de PIN & Limites por Operação (MT -> Centavos via toCents)
  const persistPinRulesAndLimits = async (
    overrides?: Partial<{
      require_pin_normal: boolean;
      require_pin_card: boolean;
      require_pin_nfc: boolean;
    }>,
    toastLabel?: string
  ) => {
    if (!token) return;

    const normalCents = toCents(limitNormalMT);
    const cardCents = toCents(limitCardMT);
    const nfcCents = toCents(limitNfcMT);

    if (!normalCents || !cardCents || !nfcCents) {
      showNotification(
        'Introduza valores válidos em MT (maiores que zero) para todos os limites.',
        true
      );
      return;
    }

    const nextNormal = overrides?.require_pin_normal ?? requirePinNormal;
    const nextCard = overrides?.require_pin_card ?? requirePinCard;
    const nextNfc = overrides?.require_pin_nfc ?? requirePinNfc;

    setRequirePinNormal(nextNormal);
    setRequirePinCard(nextCard);
    setRequirePinNfc(nextNfc);
    setIsSavingLimits(true);

    const payload = {
      nfc_tap_enabled: txSettings?.nfc_tap_enabled ?? false,
      require_pin_on_tap: nextNfc,
      require_pin_normal: nextNormal,
      require_pin_card: nextCard,
      require_pin_nfc: nextNfc,
      limit_normal_cents: normalCents,
      limit_card_cents: cardCents,
      limit_nfc_cents: nfcCents,
    };

    try {
      let res = await apiFetch<TxPinSettings>('/api/v1/security/tx-pin/limits', {
        method: 'PUT',
        token,
        body: JSON.stringify(payload),
      });

      if (!res.ok && (res.status === 404 || res.status === 405)) {
        res = await apiFetch<TxPinSettings>('/api/v1/security/tx-pin', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        throw new Error(res.error || 'Erro ao guardar limites e regras de PIN.');
      }

      const merged: TxPinSettings = {
        has_tx_pin: txSettings?.has_tx_pin ?? false,
        has_send_pin: txSettings?.has_send_pin ?? false,
        has_card_pin: txSettings?.has_card_pin ?? false,
        has_ussd_pin: txSettings?.has_ussd_pin ?? false,
        ...txSettings,
        ...payload,
        ...(res.data && typeof res.data === 'object' ? res.data : {}),
      };
      syncTxPinFormFromSettings(merged);
      showNotification(toastLabel || 'Limites e regras de PIN de segurança guardados com sucesso!');
    } catch (err: unknown) {
      showNotification(
        err instanceof Error ? err.message : 'Falha ao guardar limites de segurança.',
        true
      );
      await fetchTxPinSettings();
    } finally {
      setIsSavingLimits(false);
    }
  };

  const handleSavePinLimitsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistPinRulesAndLimits();
  };

  const handleCopyKeshId = async () => {
    const digits = formatKeshIdDigits(profile?.kesh_id);
    if (!digits || digits === '—') return;
    await navigator.clipboard.writeText(digits);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleSetCustomUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    const cleaned = customUsernameInput.trim().replace(/^@/, '').toLowerCase();
    if (cleaned.length < 3) {
      setErrorMsg('O @username deve ter pelo menos 3 caracteres.');
      return;
    }
    setIsSavingUsername(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/username`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao definir @username.');
      }
      setCustomUsernameInput('');
      setSuccessMsg(data.message || `@${cleaned} definido com sucesso!`);
      await Promise.all([fetchProfile(), refreshProfile()]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao definir @username.');
    } finally {
      setIsSavingUsername(false);
    }
  };

  // Alternar MFA
  const handleToggleMFA = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/toggle-mfa`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        showNotification(`2FA / MFA ${data.mfa_enabled ? 'ativado' : 'desativado'} com sucesso!`);
        fetchProfile();
      }
    } catch {
      showNotification('Falha ao alternar MFA', true);
    }
  };

  // Troca rápida de Persona para Ambiente Dev
  const handleSwitchPersona = async (personaRole: string) => {
    setIsLoading(true);
    try {
      await switchPersona(personaRole);
      showNotification(`Persona alternada com sucesso para: ${personaRole}`);
      fetchProfile();
    } catch (err: any) {
      showNotification(err.message || 'Erro ao alternar persona', true);
    } finally {
      setIsLoading(false);
    }
  };

  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return { label: 'Super Administrador FixIT', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40', icon: ShieldCheck };
      case 'MERCHANT_ADMIN':
        return { label: 'Comerciante / Casa de Apostas', color: 'bg-purple-500/20 text-purple-400 border-purple-500/40', icon: Building };
      case 'AGENT_POS':
        return { label: 'Agente POS Autorizado', color: 'bg-amber-500/20 text-amber-400 border-amber-500/40', icon: Store };
      case 'CONSUMER':
      default:
        return { label: 'Consumidor Kesh Individual', color: 'bg-blue-500/20 text-blue-400 border-blue-500/40', icon: User };
    }
  };

  // Submeter pedido de upgrade / verificação KYC
  const handleRequestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setIsRequestingUpgrade(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/account/upgrade-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_account_type: upgradeTarget,
          bi_or_nuit: upgradeBiOrNuit.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao submeter pedido de upgrade.');
      }
      setAccountStatus(data);
      showNotification(
        `Pedido de upgrade para ${upgradeTarget.replace('_', ' ')} submetido com sucesso!`
      );
    } catch (err: unknown) {
      showNotification(
        err instanceof Error ? err.message : 'Erro ao submeter pedido de upgrade.',
        true
      );
    } finally {
      setIsRequestingUpgrade(false);
    }
  };

  const roleInfo = getRoleBadge(profile?.role);
  const RoleIcon = roleInfo.icon;
  const verificationInfo = getVerificationBadgeInfo(accountStatus?.verification_badge);

  return (
    <div className="space-y-6">
      {/* Notificações de Sucesso / Erro */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 flex items-center gap-3 animate-fade-in shadow-lg">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="font-semibold text-sm">{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-950/80 border border-rose-600/50 text-rose-300 flex items-center gap-3 animate-fade-in shadow-lg">
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
          <span className="font-semibold text-sm">{errorMsg}</span>
        </div>
      )}

      {/* Cartão de Identidade FinTech Principal (Hero Modernizado) */}
      <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/80 border border-slate-700/70 rounded-3xl p-5 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl -mr-24 -mt-24 pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-72 h-72 bg-amber-400/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative z-10">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-300 flex items-center justify-center font-black text-xl sm:text-2xl text-slate-950 shadow-lg shadow-emerald-950/60 ring-4 ring-emerald-400/20 shrink-0">
              {profile?.full_name ? profile.full_name.slice(0, 2).toUpperCase() : 'FX'}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight truncate">
                  {profile?.full_name || 'Carregando...'}
                </h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${roleInfo.color}`}>
                  <RoleIcon className="w-3.5 h-3.5" />
                  {roleInfo.label}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  KYC Conforme
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300 font-mono">
                <button
                  type="button"
                  onClick={handleCopyKeshId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 transition"
                  title="Copiar ID Mãe"
                >
                  <span className="text-slate-400 font-sans font-semibold">ID Mãe:</span>
                  <strong className="text-emerald-300 tracking-wider tabular-nums">
                    {formatKeshIdDigits(profile?.kesh_id)}
                  </strong>
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </button>
                <span className="text-slate-400">
                  <strong className="text-slate-200">
                    {formatUserHandle(profile?.username, profile?.kesh_id, profile?.phone_number)}
                  </strong>
                </span>
                <span className="text-slate-400">
                  {formatMozPhoneLocal(profile?.phone_number)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchProfile}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition"
              title="Atualizar Perfil"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
            <button
              onClick={() => setIsEditingProfile(!isEditingProfile)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950/30 transition"
            >
              <Edit3 className="w-4 h-4" />
              {isEditingProfile ? 'Cancelar' : 'Editar'}
            </button>
          </div>
        </div>

        {/* Sub-Navegação do Perfil */}
        <div className="flex border-b border-slate-800 mt-8 gap-2 overflow-x-auto text-xs font-bold">
          <button
            onClick={() => setActiveSubTab('profile')}
            className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap ${activeSubTab === 'profile'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            <User className="w-4 h-4" />
            Dados & KYC
          </button>
          <button
            onClick={() => setActiveSubTab('security')}
            className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap ${activeSubTab === 'security'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            <Shield className="w-4 h-4" />
            Segurança & PINs
          </button>
          <button
            onClick={() => setActiveSubTab('preferences')}
            className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap ${activeSubTab === 'preferences'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            <Radio className="w-4 h-4" />
            Limites, NFC & Privacidade
          </button>
          <button
            onClick={() => setActiveSubTab('wallet')}
            className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap ${activeSubTab === 'wallet'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            <CreditCard className="w-4 h-4" />
            Carteira & Upgrade
          </button>
          {!IS_PRODUCTION && (
            <button
              onClick={() => setActiveSubTab('personas')}
              className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap ${activeSubTab === 'personas'
                  ? 'border-amber-400 text-amber-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
            >
              <RefreshCw className="w-4 h-4 text-amber-400" />
              Dev Persona Switcher (Local)
            </button>
          )}
        </div>
      </div>

      {/* SUB-ABA 1: DADOS CADASTRAIS & KYC */}
      {activeSubTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-400" />
              {isEditingProfile ? 'Editar Informações do Titular' : 'Informações do Titular & KYC'}
            </h2>

            {isEditingProfile ? (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-300">Nome Completo</label>
                    {profile?.role !== 'SUPER_ADMIN' && (
                      <span className="text-[10px] text-amber-400 font-mono flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Fixo KYC (Apenas Super Admin)
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    disabled={profile?.role !== 'SUPER_ADMIN'}
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm ${profile?.role !== 'SUPER_ADMIN'
                        ? 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
                        : 'bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-emerald-500'
                      }`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Email Institucional/Pessoal</label>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Número de Telemóvel (9 dígitos)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      required
                      placeholder="841234567"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-300">Número de BI / Documento</label>
                      {profile?.role !== 'SUPER_ADMIN' && (
                        <span className="text-[10px] text-amber-400 font-mono flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Fixo KYC
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      disabled={profile?.role !== 'SUPER_ADMIN'}
                      value={editBI}
                      onChange={(e) => setEditBI(e.target.value)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-sm uppercase ${profile?.role !== 'SUPER_ADMIN'
                          ? 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-emerald-500'
                        }`}
                      placeholder="Ex: 110100482910A"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Data de Nascimento (DD/MM/AAAA)</label>
                    <input
                      type="text"
                      value={editBirthDate}
                      onChange={(e) => setEditBirthDate(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                      placeholder="Ex: 11/08/1995"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-bold transition flex items-center gap-2"
                  >
                    {isSavingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Guardar Alterações
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">Nome Completo:</span>
                  <strong className="text-sm text-white font-semibold">{profile?.full_name || '—'}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">ID Mãe Kesh (Dígitos):</span>
                  <strong className="text-sm font-mono text-emerald-400 tracking-wider tabular-nums">
                    {formatKeshIdDigits(profile?.kesh_id)}
                  </strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">Email:</span>
                  <strong className="text-sm text-slate-200">{profile?.email || 'Sem email cadastrado'}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">Telemóvel (9 dígitos):</span>
                  <strong className="text-sm text-slate-200 font-mono">{formatMozPhoneLocal(profile?.phone_number)}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-slate-400 font-medium">Identificador Público (@handle):</span>
                    <strong className="text-sm font-mono text-emerald-400">
                      {formatUserHandle(profile?.username, profile?.kesh_id, profile?.phone_number)}
                    </strong>
                  </div>
                  <p className="text-[11px] text-slate-400 mb-2">
                    Pode ser encontrado por{' '}
                    <span className="font-mono text-slate-300">@{formatMozPhoneLocal(profile?.phone_number)}</span>,{' '}
                    <span className="font-mono text-slate-300">@{formatKeshIdDigits(profile?.kesh_id)}</span>{' '}
                    ou pelo seu @username personalizado.
                  </p>
                  {profile?.username_customized ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                      <CheckCircle2 className="w-3.5 h-3.5" /> @username personalizado (escolha única concluída)
                    </span>
                  ) : (
                    <form onSubmit={handleSetCustomUsername} className="flex flex-col sm:flex-row gap-2 mt-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">@</span>
                        <input
                          type="text"
                          value={customUsernameInput}
                          onChange={(e) => setCustomUsernameInput(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                          maxLength={24}
                          placeholder="meuuser (só pode escolher 1x)"
                          className="w-full pl-7 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isSavingUsername || customUsernameInput.trim().length < 3}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition whitespace-nowrap"
                      >
                        {isSavingUsername ? 'A guardar...' : 'Definir @user'}
                      </button>
                    </form>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">Documento de Identificação (BI):</span>
                  <strong className="text-sm font-mono text-slate-200">{profile?.bi_number || 'Não informado'}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
                  <span className="text-slate-400 font-medium block mb-1">Data de Nascimento:</span>
                  <strong className="text-sm text-slate-200">{profile?.birth_date || 'Não informada'}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Cartão de Conformidade e Supervisão */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Conformidade Regulatória
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed mb-4">
                A sua conta opera sob as normas do <strong>Banco de Moçambique</strong> e da <strong>Lei nº 20/2020 de Prevenção e Combate ao Branqueamento de Capitais</strong>.
              </p>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70">
                  <span className="text-slate-300">Verificação KYC:</span>
                  <span
                    className={`font-bold ${
                      accountStatus?.verification_badge && accountStatus.verification_badge !== 'NONE'
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {accountStatus?.verification_badge && accountStatus.verification_badge !== 'NONE'
                      ? 'Verificado ✓'
                      : 'Pendente'}
                  </span>
                </div>
                {(!accountStatus?.verification_badge || accountStatus.verification_badge === 'NONE') && (
                  <form onSubmit={handleVerifyKyc} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                    <p className="text-[11px] font-bold text-amber-300">
                      Complete o KYC para desbloquear o Cartão Virtual:
                    </p>
                    <input
                      type="text"
                      value={kycBiInput}
                      onChange={(e) => setKycBiInput(e.target.value)}
                      placeholder="Nº de BI / Passaporte"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={kycBirthInput}
                      onChange={(e) => setKycBirthInput(e.target.value)}
                      placeholder="Data de Nascimento (DD/MM/AAAA)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isVerifyingKyc}
                      className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                    >
                      {isVerifyingKyc ? 'A verificar...' : 'Verificar KYC'}
                    </button>
                  </form>
                )}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70">
                  <span className="text-slate-300">Limite Diário de Vouchers:</span>
                  <span className="font-bold text-white font-mono">100.000,00 MT</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70">
                  <span className="text-slate-300">Status da Conta:</span>
                  <span className="px-2 py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-300 text-[10px]">
                    {profile?.status || 'ACTIVE'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-800 mt-6 text-[11px] text-slate-500 flex items-center gap-2">
              <Building className="w-3.5 h-3.5 text-slate-400" />
              <span>Custódia Licenciada Grupo FixIT, Limitada</span>
            </div>
          </div>

          {/* Tipo de Conta & Verificação KYC (Upgrade) */}
          <div className="lg:col-span-3 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/35 border border-emerald-500/30 rounded-2xl p-6 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      Tipo de Conta & Verificação KYC (Upgrade)
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${verificationInfo.style}`}
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      {verificationInfo.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Plano atual:{' '}
                    <strong className="text-slate-200">
                      {accountStatus?.account_type || 'PERSONAL'}
                    </strong>
                    {accountStatus?.verified_at
                      ? ` • Verificado em ${new Date(accountStatus.verified_at).toLocaleDateString('pt-MZ')}`
                      : ' • Desbloqueie mais padrões de cartão, limites superiores e selo oficial.'}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleRequestUpgrade}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
              >
                <select
                  value={upgradeTarget}
                  onChange={(e) =>
                    setUpgradeTarget(e.target.value as 'PRO' | 'BUSINESS' | 'VERIFIED_BUSINESS')
                  }
                  className="px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                  aria-label="Tipo de conta desejado"
                >
                  <option value="PRO">Conta Pro</option>
                  <option value="BUSINESS">Negócio (Business)</option>
                  <option value="VERIFIED_BUSINESS">Negócio Verificado</option>
                </select>

                <input
                  type="text"
                  value={upgradeBiOrNuit}
                  onChange={(e) => setUpgradeBiOrNuit(e.target.value)}
                  placeholder="BI ou NUIT (opcional)"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-mono text-white placeholder:text-slate-500 w-full sm:w-44 focus:outline-none focus:border-emerald-500"
                />

                <button
                  type="submit"
                  disabled={isRequestingUpgrade}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap shadow-lg shadow-emerald-950/30"
                >
                  {isRequestingUpgrade ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  {isRequestingUpgrade ? 'A enviar...' : 'Pedir Upgrade'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 2: CARTEIRA KESH & SALDO */}
      {activeSubTab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                  <Wallet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Meus Cartões Virtuais</h3>
                  <p className="text-xs text-slate-500">Gestão e emissão de Cartão Virtual Kesh (requer KYC completo)</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                {virtualCard ? virtualCard.status : 'SEM CARTÃO'}
              </span>
            </div>

            {virtualCard ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-300 font-bold">Kesh Card Virtual</span>
                    <span className="font-mono text-slate-300">{virtualCard.barcode_value}</span>
                  </div>
                  <p className="text-xl sm:text-2xl font-mono font-black text-white tracking-widest">
                    {virtualCard.formatted_number || virtualCard.card_number}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>{virtualCard.cardholder_name}</span>
                    <span className="text-emerald-400 font-bold">
                      Saldo: {formatMT(profile?.wallet_balance_cents || 0)} MT
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Ainda não possui um Cartão Virtual ativo. Complete os seus dados de KYC (BI e Data de Nascimento) para pedir o seu cartão virtual.
                </p>
                {!cardKycComplete && cardMissingKyc.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                    <strong>KYC pendente:</strong> {cardMissingKyc.join(', ')}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleRequestVirtualCard}
                  disabled={isRequestingCard || !cardKycComplete}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold transition"
                >
                  {isRequestingCard ? 'A emitir...' : 'Pedir Cartão'}
                </button>
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              Regras do Cartão Virtual
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              O Cartão Virtual Kesh permite pagar e transferir por aproximação NFC ou código de barras em lojas, agentes e entre utilizadores (C2C, C2B, B2C, B2B) com aprovação por PIN de 4 dígitos.
            </p>

            <div className="space-y-3 pt-2">
              <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-300 font-semibold">Estado do KYC:</span>
                  <span className={`font-bold ${cardKycComplete ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {cardKycComplete ? 'Completo' : 'Pendente'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Apenas contas com KYC completo podem requisitar cartão virtual.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-300 font-semibold">Canal USSD (*777#):</span>
                  <span className="text-emerald-400 font-bold">{profile?.has_ussd_pin ? 'Ativo' : 'Requer PIN'}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Consulte saldo e compre vouchers diretamente do telemóvel.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 3: SEGURANÇA, SENHA & PINs */}
      {activeSubTab === 'security' && (
        <div className="space-y-6">
          {/* Painel Visual: Configurar PINs Transacionais */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-emerald-500/30 rounded-3xl p-5 sm:p-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <Fingerprint className="w-5 h-5 text-emerald-400" />
                  PINs Transacionais (4 Dígitos)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure PINs independentes de 4 dígitos para transações gerais, envios e cartão virtual. Para ajustar limites, NFC e privacidade, abra a aba <strong className="text-emerald-300">Limites, NFC &amp; Privacidade</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <span className={`px-2 py-0.5 rounded-full border ${txSettings?.has_tx_pin ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                  Geral: {txSettings?.has_tx_pin ? 'Ativo' : 'Padrão'}
                </span>
                <span className={`px-2 py-0.5 rounded-full border ${txSettings?.has_send_pin ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                  Envios: {txSettings?.has_send_pin ? 'Ativo' : 'Padrão'}
                </span>
                <span className={`px-2 py-0.5 rounded-full border ${txSettings?.has_card_pin ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                  Cartão: {txSettings?.has_card_pin ? 'Ativo' : 'Padrão'}
                </span>
              </div>
            </div>

            <div className="max-w-xl">
              {/* Configurar PINs por Tipo */}
              <form onSubmit={handleSaveTxPin} className="space-y-4 bg-slate-800/50 border border-slate-700/70 rounded-2xl p-4">
                <div className="grid grid-cols-3 gap-1.5 bg-slate-900/80 p-1 rounded-xl">
                  {(
                    [
                      { id: 'TX', label: 'PIN Geral', icon: Shield },
                      { id: 'SEND', label: 'PIN Envios', icon: Send },
                      { id: 'CARD', label: 'PIN Cartão', icon: CreditCard },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = activePinType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActivePinType(item.id);
                          setTxPinInput('');
                          setTxPinConfirm('');
                        }}
                        className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                          active
                            ? 'bg-emerald-500 text-slate-950 shadow-sm'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Novo PIN (4 dígitos)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={txPinInput}
                      onChange={(e) => setTxPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full text-center tracking-[0.35em] font-mono text-lg bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Confirmar PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={txPinConfirm}
                      onChange={(e) => setTxPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full text-center tracking-[0.35em] font-mono text-lg bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingTxPin || txPinInput.length !== 4}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-black text-xs transition flex items-center justify-center gap-2"
                >
                  {isSavingTxPin ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                  Guardar{' '}
                  {activePinType === 'TX'
                    ? 'PIN Geral'
                    : activePinType === 'SEND'
                    ? 'PIN de Envios'
                    : 'PIN de Cartão'}
                </button>
              </form>
            </div>
          </div>

          {/* Fecho da secção de PINs da aba Segurança */}
        </div>
      )}

      {/* SUB-ABA 4: LIMITES, NFC & PRIVACIDADE (CONFIGURAÇÕES OPERACIONAIS) */}
      {activeSubTab === 'preferences' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-emerald-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
            <div>
              <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-400" />
                Preferências de Privacidade, NFC &amp; Limites por Canal
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Controle a visibilidade da sua conta, pagamento por aproximação (NFC), regras de PIN até 1.500 MT e limites operacionais.
              </p>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Ativar Tap / NFC</p>
                      <p className="text-[11px] text-slate-400">
                        Torna o seu cartão visível (nome mascarado) para pagamentos por aproximação.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(txSettings?.nfc_tap_enabled)}
                    disabled={isSavingNfc}
                    onClick={() => handleToggleNfcPref('nfc_tap_enabled')}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                      txSettings?.nfc_tap_enabled ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${
                        txSettings?.nfc_tap_enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle de Visibilidade Pública (Privacidade Anti-Enumeração) */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Visibilidade Pública da Conta</p>
                      <p className="text-[11px] text-slate-400">
                        Permite ser encontrado por correspondência exata do @user ou ID Mãe (nunca expõe lista nem dados pessoais).
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={publicDiscoverable}
                    disabled={isSavingVisibility}
                    onClick={() => void handleToggleVisibility()}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                      publicDiscoverable ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${
                        publicDiscoverable ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 1: require_pin_normal */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Exigir PIN — Transações Normais</p>
                      <p className="text-[11px] text-slate-400">
                        Transferências, Cash-Out e Pagamentos até 1.500,00 MT.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requirePinNormal}
                    disabled={isSavingLimits}
                    onClick={() =>
                      void persistPinRulesAndLimits(
                        { require_pin_normal: !requirePinNormal },
                        `PIN em transações normais ${!requirePinNormal ? 'ativado' : 'dispensado até 1.500,00 MT'}!`
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                      requirePinNormal ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${
                        requirePinNormal ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 2: require_pin_card */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Exigir PIN — Cartão Virtual</p>
                      <p className="text-[11px] text-slate-400">
                        Cobranças e pagamentos com Cartão Virtual Kesh.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requirePinCard}
                    disabled={isSavingLimits}
                    onClick={() =>
                      void persistPinRulesAndLimits(
                        { require_pin_card: !requirePinCard },
                        `PIN no Cartão Virtual ${!requirePinCard ? 'ativado' : 'dispensado até 1.500,00 MT'}!`
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                      requirePinCard ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${
                        requirePinCard ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 3: require_pin_nfc */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Exigir PIN — Aproximação NFC até 1.500,00 MT</p>
                      <p className="text-[11px] text-slate-400">
                        Solicita PIN de 4 dígitos mesmo em pagamentos Tap de baixo valor.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requirePinNfc}
                    disabled={isSavingLimits}
                    onClick={() =>
                      void persistPinRulesAndLimits(
                        { require_pin_nfc: !requirePinNfc },
                        `PIN na aproximação NFC ${!requirePinNfc ? 'ativado' : 'dispensado até 1.500,00 MT'}!`
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                      requirePinNfc ? 'bg-amber-400' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${
                        requirePinNfc ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Painel de Limites Personalizados por Transação (MT -> Centavos via toCents) */}
            <form
              onSubmit={handleSavePinLimitsForm}
              className="mt-5 pt-5 border-t border-slate-800/90 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Limites Personalizados por Transação
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Defina o valor máximo permitido por operação em cada canal da sua conta.
                  </p>
                </div>

                {/* Selo Obrigatório de Segurança Acima de 1.500,00 MT */}
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/35 text-amber-200 text-[11px] font-bold">
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Por segurança, qualquer operação acima de 1.500,00 MT exige sempre PIN de segurança.</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/70 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Limite Transações Normais
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={limitNormalMT}
                      onChange={(e) => setLimitNormalMT(e.target.value)}
                      placeholder="50000"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3 pr-11 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-emerald-400">
                      MT
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {toCents(limitNormalMT)
                      ? `Ativo: ${formatMT(toCents(limitNormalMT)!)} MT`
                      : 'Valor inválido'}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/70 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Limite Cartão Virtual
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={limitCardMT}
                      onChange={(e) => setLimitCardMT(e.target.value)}
                      placeholder="25000"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3 pr-11 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-emerald-400">
                      MT
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {toCents(limitCardMT)
                      ? `Ativo: ${formatMT(toCents(limitCardMT)!)} MT`
                      : 'Valor inválido'}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/70 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Limite NFC / Aproximação
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={limitNfcMT}
                      onChange={(e) => setLimitNfcMT(e.target.value)}
                      placeholder="1500"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3 pr-11 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-emerald-400">
                      MT
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {toCents(limitNfcMT)
                      ? `Ativo: ${formatMT(toCents(limitNfcMT)!)} MT`
                      : 'Valor inválido'}
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    isSavingLimits ||
                    !toCents(limitNormalMT) ||
                    !toCents(limitCardMT) ||
                    !toCents(limitNfcMT)
                  }
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-950/30"
                >
                  {isSavingLimits ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {isSavingLimits ? 'A guardar limites...' : 'Guardar Limites & Regras de PIN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Continuação da aba Segurança: PIN USSD, Alterar Senha & 2FA */}
      {activeSubTab === 'security' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card PIN USSD (*777#) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-400" />
                PIN de Segurança USSD (*777#)
              </h3>
              <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${profile?.has_ussd_pin
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                }`}>
                {profile?.has_ussd_pin ? 'PIN Ativo' : 'Pendente de Configuração'}
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              O PIN USSD protege a sua carteira e é solicitado sempre que discar <strong>*777#</strong> no seu telemóvel para efetuar compras, saques ou recargas.
            </p>

            <form onSubmit={handleSetUSSDPin} className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Novo PIN (4 dígitos)</label>
                  <input
                    type="password"
                    maxLength={4}
                    required
                    value={ussdPin}
                    onChange={(e) => setUssdPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ex: 1234"
                    className="w-full text-center tracking-widest font-mono text-lg bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Confirmar PIN</label>
                  <input
                    type="password"
                    maxLength={4}
                    required
                    value={confirmUssdPin}
                    onChange={(e) => setConfirmUssdPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ex: 1234"
                    className="w-full text-center tracking-widest font-mono text-lg bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSavingPin || ussdPin.length !== 4}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-2"
              >
                {isSavingPin ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                Guardar Novo PIN USSD
              </button>
            </form>
          </div>

          {/* Card Alterar Senha Web */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-emerald-400" />
              Alterar Senha do Portal Web
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Mantenha a sua senha forte com pelo menos 8 caracteres incluindo letras maiúsculas, números e símbolos.
            </p>

            <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Senha Atual</label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Nova Senha</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Confirmar Nova Senha</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSavingPassword || !newPassword}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition flex items-center justify-center gap-2 border border-slate-700"
              >
                {isSavingPassword ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                Atualizar Senha
              </button>
            </form>
          </div>

          {/* Card MFA / 2FA */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Autenticação de Dois Fatores (2FA / MFA)
              </h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                Exige código temporário para aprovação de saques de alto valor e trocas de credenciais.
              </p>
            </div>
            <button
              onClick={handleToggleMFA}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${profile?.mfa_enabled
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
            >
              {profile?.mfa_enabled ? 'Desativar 2FA' : 'Ativar 2FA'}
            </button>
          </div>

          {/* Card Tentativas e Proteção contra Força Bruta */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-400" />
                Proteção Contra Força Bruta
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Bloqueio temporário automático após 5 tentativas incorretas consecutivas de login.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-400 block">Falhas Recentes:</span>
              <strong className="text-base text-emerald-400 font-mono">
                {profile?.failed_login_attempts || 0} / 5
              </strong>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 4: DEV PERSONA SWITCHER */}
      {!IS_PRODUCTION && activeSubTab === 'personas' && (
        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <RefreshCw className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Alternador de Perfis de Demonstração (Dev Sandbox)</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Como estamos a trabalhar em ambiente local de desenvolvimento, este painel permite alternar instantaneamente a identidade autenticada entre as quatro entidades do ecossistema para testar os fluxos de ponta a ponta sem precisar de sair e reintroduzir senhas:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Persona 1: Super Admin */}
            <div className={`p-5 rounded-2xl border transition relative flex flex-col justify-between ${profile?.role === 'SUPER_ADMIN'
                ? 'bg-emerald-950/30 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-slate-800/60 border-slate-700/80 hover:border-slate-600'
              }`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  {profile?.role === 'SUPER_ADMIN' && (
                    <span className="text-[10px] uppercase font-black bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-full">
                      Ativo
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-sm text-white">Super Admin (dev)</h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Grupo FixIT Custódia Central. Acesso irrestrito a taxas, escrow, auditoria e backoffice.
                </p>
                <div className="text-[10px] text-slate-500 font-mono mt-3">
                  ID: dev@grupofixit.co.mz
                </div>
              </div>
              <button
                onClick={() => handleSwitchPersona('SUPER_ADMIN')}
                disabled={profile?.role === 'SUPER_ADMIN'}
                className="mt-4 w-full py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-slate-950 transition"
              >
                {profile?.role === 'SUPER_ADMIN' ? 'Perfil em Uso' : 'Entrar como Admin'}
              </button>
            </div>

            {/* Persona 2: Merchant Elephant Bet */}
            <div className={`p-5 rounded-2xl border transition relative flex flex-col justify-between ${profile?.role === 'MERCHANT_ADMIN'
                ? 'bg-purple-950/30 border-purple-500 ring-2 ring-purple-500/30'
                : 'bg-slate-800/60 border-slate-700/80 hover:border-slate-600'
              }`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-400">
                    <Building className="w-5 h-5" />
                  </div>
                  {profile?.role === 'MERCHANT_ADMIN' && (
                    <span className="text-[10px] uppercase font-black bg-purple-500 text-white px-2 py-0.5 rounded-full">
                      Ativo
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-sm text-white">Elephant Bet (Casa Apostas)</h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Parceiro de integração API/SDK. Emite prémios (Payouts) e aceita depósitos via KeshPin.
                </p>
                <div className="text-[10px] text-slate-500 font-mono mt-3">
                  ID: dev@elephantbet.co.mz
                </div>
              </div>
              <button
                onClick={() => handleSwitchPersona('MERCHANT_ADMIN')}
                disabled={profile?.role === 'MERCHANT_ADMIN'}
                className="mt-4 w-full py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition"
              >
                {profile?.role === 'MERCHANT_ADMIN' ? 'Perfil em Uso' : 'Entrar como Comerciante'}
              </button>
            </div>

            {/* Persona 3: Agente POS Maxixe */}
            <div className={`p-5 rounded-2xl border transition relative flex flex-col justify-between ${profile?.role === 'AGENT_POS'
                ? 'bg-amber-950/30 border-amber-500 ring-2 ring-amber-500/30'
                : 'bg-slate-800/60 border-slate-700/80 hover:border-slate-600'
              }`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
                    <Store className="w-5 h-5" />
                  </div>
                  {profile?.role === 'AGENT_POS' && (
                    <span className="text-[10px] uppercase font-black bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full">
                      Ativo
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-sm text-white">Agente POS (Maxixe Central)</h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Banca física que vende vouchers ao balcão, queima códigos de depósito e imprime recibos.
                </p>
                <div className="text-[10px] text-slate-500 font-mono mt-3">
                  ID: 849988776
                </div>
              </div>
              <button
                onClick={() => handleSwitchPersona('AGENT_POS')}
                disabled={profile?.role === 'AGENT_POS'}
                className="mt-4 w-full py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 transition"
              >
                {profile?.role === 'AGENT_POS' ? 'Perfil em Uso' : 'Entrar como Agente'}
              </button>
            </div>

            {/* Persona 4: Consumidor Carlos Matsinhe */}
            <div className={`p-5 rounded-2xl border transition relative flex flex-col justify-between ${profile?.role === 'CONSUMER'
                ? 'bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/30'
                : 'bg-slate-800/60 border-slate-700/80 hover:border-slate-600'
              }`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400">
                    <User className="w-5 h-5" />
                  </div>
                  {profile?.role === 'CONSUMER' && (
                    <span className="text-[10px] uppercase font-black bg-blue-500 text-white px-2 py-0.5 rounded-full">
                      Ativo
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-sm text-white">Carlos Matsinhe (Consumidor)</h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  Utilizador final com USSD PIN 1234, carteira de 450 MT e suporte a troco em KeshPin.
                </p>
                <div className="text-[10px] text-slate-500 font-mono mt-3">
                  ID: 841234567 | PIN: 1234
                </div>
              </div>
              <button
                onClick={() => handleSwitchPersona('CONSUMER')}
                disabled={profile?.role === 'CONSUMER'}
                className="mt-4 w-full py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white transition"
              >
                {profile?.role === 'CONSUMER' ? 'Perfil em Uso' : 'Entrar como Consumidor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

