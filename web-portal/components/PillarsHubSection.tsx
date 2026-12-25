// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { API_BASE_URL, formatMT, generateIdempotencyKey } from '../lib/api';
import { KeshQRCode } from './qr/KeshQRCode';
import {
  SearchCheck,
  Gift,
  Banknote,
  Link2,
  Scale,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Copy,
  RefreshCw,
  Share2,
  AlertTriangle,
  Sparkles,
  Clock,
  Lock,
  Smartphone,
  PlusCircle,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  ExternalLink,
  Instagram,
  Facebook,
} from 'lucide-react';

type PillarTab = 'check' | 'gift' | 'cashout' | 'links' | 'admin';

interface CheckStatusResult {
  valid?: boolean;
  status?: string;
  serial_number?: string;
  masked_pin?: string;
  amount_cents?: number;
  initial_amount_cents?: number;
  remaining_amount_cents?: number;
  currency?: string;
  expires_at?: string;
  locked_merchant_wallet_id?: string;
  allowed_category?: string;
  message?: string;
}

interface GiftVoucherResult {
  id?: string;
  serial_number?: string;
  pin?: string;
  masked_pin?: string;
  amount_cents?: number;
  recipient_name?: string;
  recipient_phone?: string;
  message?: string;
  expires_at?: string;
  redeem_url?: string;
  whatsapp_url?: string;
  whatsapp_share_url?: string;
  share_text?: string;
  status?: string;
  voucher?: {
    id?: string;
    serial_number?: string;
    pin?: string;
    masked_pin?: string;
    amount_cents?: number;
    expires_at?: string;
  };
}

interface CashOutResult {
  id?: string;
  transaction_id?: string;
  reference?: string;
  provider?: string;
  phone_number?: string;
  status?: string;
  gross_amount_cents?: number;
  amount_cents?: number;
  fee_cents?: number;
  fee_amount_cents?: number;
  iva_cents?: number;
  vat_cents?: number;
  iva_amount_cents?: number;
  net_amount_cents?: number;
  new_balance_cents?: number;
  created_at?: string;
}

interface PaymentLinkItem {
  id?: string;
  code?: string;
  slug?: string;
  token?: string;
  url?: string;
  share_url?: string;
  title?: string;
  description?: string;
  amount_cents?: number;
  status?: string;
  reference?: string;
  expires_at?: string;
  created_at?: string;
}

interface BreakageResult {
  recognized_count?: number;
  vouchers_count?: number;
  count?: number;
  total_amount_cents?: number;
  recognized_amount_cents?: number;
  batch_id?: string;
  reference?: string;
  status?: string;
  message?: string;
}

interface ApprovalItem {
  id: string;
  action_type?: string;
  action?: string;
  target_ref?: string;
  target_id?: string;
  amount_cents?: number;
  reason?: string;
  justification?: string;
  status?: string;
  requested_by?: string;
  maker_id?: string;
  maker_name?: string;
  checker_id?: string;
  checker_note?: string;
  created_at?: string;
  decided_at?: string;
}

function formatPinInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join('-') : '';
}

function validateLuhn(digitsOnly: string): boolean {
  if (digitsOnly.length !== 16 || !/^\d{16}$/.test(digitsOnly)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i--) {
    let d = parseInt(digitsOnly[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function parseMTToCents(raw: string): number {
  const normalized = raw.replace(/\s/g, '').replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100);
}

const CASHOUT_PROVIDERS = [
  { id: 'MPESA', label: 'M-Pesa', operator: 'Vodacom MZ', feeBps: 200, color: 'from-rose-600 to-red-700', ring: 'border-rose-500 bg-rose-50' },
  { id: 'EMOLA', label: 'e-Mola', operator: 'Movitel MZ', feeBps: 200, color: 'from-orange-500 to-amber-600', ring: 'border-amber-500 bg-amber-50' },
  { id: 'MKESH', label: 'mKesh', operator: 'Tmcel MZ', feeBps: 150, color: 'from-emerald-600 to-teal-700', ring: 'border-emerald-500 bg-emerald-50' },
] as const;

const APPROVAL_ACTION_TYPES = [
  { value: 'FEE_CHANGE', label: 'Alteração de Taxas' },
  { value: 'LARGE_CASHOUT', label: 'Cash-Out de Alto Valor' },
  { value: 'BREAKAGE_RECOGNIZE', label: 'Apuramento de Breakage' },
  { value: 'HOT_CANCEL_OVERRIDE', label: 'Exceção de Hot-Cancel' },
  { value: 'MANUAL_ADJUSTMENT', label: 'Ajuste Contabilístico Manual' },
];

export const PillarsHubSection: React.FC = () => {
  const { token, user, balanceCents, refreshProfile } = useAuth();
  const role = user?.role || 'CONSUMER';

  const canUseLinks = role === 'MERCHANT_ADMIN' || role === 'AGENT_POS' || role === 'SUPER_ADMIN';
  const isAdmin = role === 'SUPER_ADMIN';

  const [activeTab, setActiveTab] = useState<PillarTab>('check');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 1: Check Status
  const [checkPin, setCheckPin] = useState('');
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkResult, setCheckResult] = useState<CheckStatusResult | null>(null);

  // Tab 2: Gift Voucher
  const [giftAmountMT, setGiftAmountMT] = useState('500');
  const [giftRecipientName, setGiftRecipientName] = useState('');
  const [giftRecipientPhone, setGiftRecipientPhone] = useState('+258');
  const [giftMessage, setGiftMessage] = useState('Parabéns! Use este KeshVoucher onde preferir.');
  const [giftExpiresDays, setGiftExpiresDays] = useState('180');
  const [giftLoading, setGiftLoading] = useState(false);
  const [giftResult, setGiftResult] = useState<GiftVoucherResult | null>(null);

  // Tab 3: Cash-Out
  const [cashoutProvider, setCashoutProvider] = useState<'MPESA' | 'EMOLA' | 'MKESH'>('MPESA');
  const [cashoutPhone, setCashoutPhone] = useState(user?.phone_number || '+258');
  const [cashoutAmountMT, setCashoutAmountMT] = useState('500');
  const [cashoutLoading, setCashoutLoading] = useState(false);
  const [cashoutResult, setCashoutResult] = useState<CashOutResult | null>(null);

  // Tab 4: Payment Links
  const [linkTitle, setLinkTitle] = useState('');
  const [linkDescription, setLinkDescription] = useState('');
  const [linkAmountMT, setLinkAmountMT] = useState('250');
  const [linkReference, setLinkReference] = useState('');
  const [linkExpiresHours, setLinkExpiresHours] = useState('72');
  const [linkLoading, setLinkLoading] = useState(false);
  const [createdLinks, setCreatedLinks] = useState<PaymentLinkItem[]>([]);
  const [latestLink, setLatestLink] = useState<PaymentLinkItem | null>(null);

  // Tab 5: Admin Breakage & Maker-Checker
  const [breakageLoading, setBreakageLoading] = useState(false);
  const [breakageResult, setBreakageResult] = useState<BreakageResult | null>(null);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [approvalsLoading, setApprovalsLoading] = useState(false);
  const [newActionType, setNewActionType] = useState('FEE_CHANGE');
  const [newTargetRef, setNewTargetRef] = useState('');
  const [newApprovalAmountMT, setNewApprovalAmountMT] = useState('');
  const [newReason, setNewReason] = useState('');
  const [createApprovalLoading, setCreateApprovalLoading] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'links' && !canUseLinks) setActiveTab('check');
    if (activeTab === 'admin' && !isAdmin) setActiveTab('check');
  }, [activeTab, canUseLinks, isAdmin]);

  const copyText = async (value: string, key: string, message = 'Copiado para a área de transferência.') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setFeedback({ type: 'success', message });
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setFeedback({ type: 'error', message: 'Não foi possível copiar automaticamente.' });
    }
  };

  const authHeaders = useCallback(
    (includeIdempotency = false, prefix = 'pillars'): Record<string, string> => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (includeIdempotency) headers['X-Idempotency-Key'] = generateIdempotencyKey(prefix);
      return headers;
    },
    [token]
  );

  // --- Load Maker-Checker approvals (Admin) ---
  const loadApprovals = useCallback(async () => {
    if (!isAdmin || !token) return;
    setApprovalsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/approvals`, {
        headers: authHeaders(false),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao carregar pedidos Maker-Checker.');
      }
      const list = Array.isArray(data) ? data : data.approvals || data.items || data.data || [];
      setApprovals(list);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao consultar aprovações.' });
    } finally {
      setApprovalsLoading(false);
    }
  }, [isAdmin, token, authHeaders]);

  useEffect(() => {
    if (activeTab === 'admin' && isAdmin) {
      loadApprovals();
    }
  }, [activeTab, isAdmin, loadApprovals]);

  // --- Handler 1: Check Status ---
  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCheckResult(null);

    const digits = checkPin.replace(/\D/g, '');
    if (digits.length !== 16) {
      setFeedback({ type: 'error', message: 'Introduza um KeshPin completo de 16 dígitos.' });
      return;
    }
    if (!validateLuhn(digits)) {
      setFeedback({ type: 'error', message: 'Dígito verificador Luhn inválido. Verifique os 16 dígitos do PIN.' });
      return;
    }

    setCheckLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/check-status`, {
        method: 'POST',
        headers: authHeaders(false),
        body: JSON.stringify({ pin: digits }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Não foi possível verificar este KeshPin.');
      }
      setCheckResult(data);
      setFeedback({ type: 'success', message: 'Estado verificado com sucesso sem consumir o voucher.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erro ao verificar estado do KeshPin.' });
    } finally {
      setCheckLoading(false);
    }
  };

  // --- Handler 2: Gift Voucher ---
  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setGiftResult(null);

    const amountCents = parseMTToCents(giftAmountMT);
    if (amountCents < 1000) {
      setFeedback({ type: 'error', message: 'O valor mínimo do Gift Voucher é 10,00 MT.' });
      return;
    }

    setGiftLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/gift`, {
        method: 'POST',
        headers: authHeaders(true, 'gift'),
        body: JSON.stringify({
          amount_cents: amountCents,
          recipient_name: giftRecipientName.trim() || 'Destinatário Kesh',
          recipient_phone: giftRecipientPhone.trim(),
          message: giftMessage.trim(),
          expires_in_days: Math.max(1, parseInt(giftExpiresDays, 10) || 180),
          base_origin: origin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao emitir Gift Voucher.');
      }
      const nested = data.voucher || {};
      const resolvedPin: string | undefined = data.pin || nested.pin;
      const resolvedSerial: string | undefined = data.serial_number || nested.serial_number;
      const resolvedMasked: string | undefined = data.masked_pin || nested.masked_pin;
      const cleanPinDigits = resolvedPin ? String(resolvedPin).replace(/\D/g, '') : '';
      const resolvedRedeemUrl: string | undefined =
        data.redeem_url ||
        (cleanPinDigits && origin
          ? `${origin}/?redeem_pin=${encodeURIComponent(cleanPinDigits)}`
          : undefined);

      const normalized: GiftVoucherResult = {
        ...data,
        id: data.id || nested.id,
        pin: resolvedPin,
        masked_pin: resolvedMasked,
        serial_number: resolvedSerial,
        expires_at: data.expires_at || nested.expires_at,
        amount_cents: data.amount_cents ?? nested.amount_cents ?? amountCents,
        recipient_name: data.recipient_name ?? (giftRecipientName.trim() || 'Destinatário Kesh'),
        recipient_phone: data.recipient_phone ?? giftRecipientPhone.trim(),
        message: data.message ?? giftMessage.trim(),
        redeem_url: resolvedRedeemUrl,
        whatsapp_url: data.whatsapp_url || data.whatsapp_share_url,
      };
      setGiftResult(normalized);
      setFeedback({ type: 'success', message: 'Gift Voucher emitido com sucesso!' });
      await refreshProfile();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao emitir Gift Voucher.' });
    } finally {
      setGiftLoading(false);
    }
  };

  // --- Handler 3: Cash-Out ---
  const selectedProviderMeta = CASHOUT_PROVIDERS.find((p) => p.id === cashoutProvider) || CASHOUT_PROVIDERS[0];
  const cashoutGrossCents = parseMTToCents(cashoutAmountMT);
  // Strict integer cents arithmetic (half-up rounding)
  const estFeeCents = cashoutGrossCents > 0 ? Math.floor((cashoutGrossCents * selectedProviderMeta.feeBps + 5000) / 10000) : 0;
  // IVA 16% included in the fee: fee * 16 / 116
  const estIvaIncludedCents = estFeeCents > 0 ? Math.floor((estFeeCents * 16 + 58) / 116) : 0;
  const estNetCents = Math.max(0, cashoutGrossCents - estFeeCents);

  const handleCashOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCashoutResult(null);

    if (cashoutGrossCents < 2000) {
      setFeedback({ type: 'error', message: 'O valor mínimo de levantamento (Cash-Out) é 20,00 MT.' });
      return;
    }
    if (!cashoutPhone.trim() || cashoutPhone.replace(/\D/g, '').length < 9) {
      setFeedback({ type: 'error', message: 'Introduza um número de telemóvel moçambicano válido.' });
      return;
    }

    setCashoutLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/wallet/cashout`, {
        method: 'POST',
        headers: authHeaders(true, 'cashout'),
        body: JSON.stringify({
          provider: cashoutProvider,
          phone_number: cashoutPhone.trim(),
          amount_cents: cashoutGrossCents,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao processar levantamento.');
      }
      setCashoutResult(data);
      setFeedback({ type: 'success', message: `Cash-Out via ${selectedProviderMeta.label} processado com sucesso!` });
      await refreshProfile();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao executar Cash-Out.' });
    } finally {
      setCashoutLoading(false);
    }
  };

  // --- Handler 4: Payment Links ---
  const handleCreatePaymentLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const amountCents = parseMTToCents(linkAmountMT);
    if (amountCents < 100) {
      setFeedback({ type: 'error', message: 'O valor do Payment Link deve ser pelo menos 1,00 MT.' });
      return;
    }
    if (!linkTitle.trim()) {
      setFeedback({ type: 'error', message: 'Defina um título para o link de pagamento.' });
      return;
    }

    setLinkLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/payment-links`, {
        method: 'POST',
        headers: authHeaders(true, 'plink'),
        body: JSON.stringify({
          title: linkTitle.trim(),
          description: linkDescription.trim() || linkTitle.trim(),
          amount_cents: amountCents,
          reference: linkReference.trim() || undefined,
          expires_hours: Math.max(1, parseInt(linkExpiresHours, 10) || 72),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao criar Payment Link.');
      }
      const code = data.code || data.slug || data.token || data.id || `KPL-${Date.now().toString(36).toUpperCase()}`;
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://keshvoucher.co.mz';
      const resolvedUrl = data.share_url || data.url || `${origin}/pay/${code}`;
      const item: PaymentLinkItem = {
        ...data,
        code,
        url: resolvedUrl,
        title: data.title ?? linkTitle.trim(),
        description: data.description ?? linkDescription.trim(),
        amount_cents: data.amount_cents ?? amountCents,
        status: data.status ?? 'ACTIVE',
      };
      setLatestLink(item);
      setCreatedLinks((prev) => [item, ...prev.slice(0, 7)]);
      setFeedback({ type: 'success', message: 'Payment Link criado e pronto para partilhar!' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao gerar Payment Link.' });
    } finally {
      setLinkLoading(false);
    }
  };

  // --- Handler 5: Admin Breakage & Maker-Checker ---
  const handleRecognizeBreakage = async () => {
    setFeedback(null);
    setBreakageLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/breakage/recognize`, {
        method: 'POST',
        headers: authHeaders(true, 'breakage'),
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao apurar Breakage.');
      }
      setBreakageResult(data);
      setFeedback({ type: 'success', message: 'Apuramento de Breakage concluído com sucesso.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao apurar Breakage.' });
    } finally {
      setBreakageLoading(false);
    }
  };

  const handleCreateApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!newReason.trim()) {
      setFeedback({ type: 'error', message: 'Descreva o motivo/justificativa do pedido 4-olhos.' });
      return;
    }

    setCreateApprovalLoading(true);
    try {
      const payload: Record<string, any> = {
        action_type: newActionType,
        reason: newReason.trim(),
      };
      if (newTargetRef.trim()) payload.target_ref = newTargetRef.trim();
      const amountCents = parseMTToCents(newApprovalAmountMT);
      if (amountCents > 0) payload.amount_cents = amountCents;

      const res = await fetch(`${API_BASE_URL}/api/v1/admin/approvals`, {
        method: 'POST',
        headers: authHeaders(true, 'mkchk'),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Erro ao submeter pedido Maker-Checker.');
      }
      setNewReason('');
      setNewTargetRef('');
      setNewApprovalAmountMT('');
      setFeedback({ type: 'success', message: 'Pedido Maker-Checker submetido. Aguarda segundo aprovador.' });
      await loadApprovals();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Falha ao criar pedido de aprovação.' });
    } finally {
      setCreateApprovalLoading(false);
    }
  };

  const handleDecideApproval = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    setFeedback(null);
    setDecidingId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/approvals/${id}/decide`, {
        method: 'POST',
        headers: authHeaders(true, 'decide'),
        body: JSON.stringify({
          decision,
          note: decision === 'APPROVE' ? 'Aprovado via Hub 8 Pilares (4-olhos).' : 'Rejeitado via Hub 8 Pilares.',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Não foi possível registar a decisão.');
      }
      setFeedback({
        type: 'success',
        message: decision === 'APPROVE' ? 'Pedido aprovado com sucesso.' : 'Pedido rejeitado com sucesso.',
      });
      await loadApprovals();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erro ao decidir pedido Maker-Checker.' });
    } finally {
      setDecidingId(null);
    }
  };

  const tabs: Array<{ id: PillarTab; label: string; badge: string; icon: React.ComponentType<any>; visible: boolean }> = [
    { id: 'check', label: 'Verificar KeshPin', badge: 'Público', icon: SearchCheck, visible: true },
    { id: 'gift', label: 'Gift Voucher', badge: 'WhatsApp', icon: Gift, visible: true },
    { id: 'cashout', label: 'Levantar (Cash-Out)', badge: 'IVA 16%', icon: Banknote, visible: true },
    { id: 'links', label: 'Payment Links', badge: 'Social', icon: Link2, visible: canUseLinks },
    { id: 'admin', label: 'Breakage & Maker-Checker', badge: '4-Olhos', icon: Scale, visible: isAdmin },
  ];

  const checkDigits = checkPin.replace(/\D/g, '');
  const isCheckLuhnValid = checkDigits.length === 16 ? validateLuhn(checkDigits) : null;

  const giftWhatsAppUrl = (() => {
    if (!giftResult) return '';
    let waPhone = (giftResult.recipient_phone || '').replace(/\D/g, '');
    if (waPhone.length === 9 && /^8[2-7]/.test(waPhone)) {
      waPhone = `258${waPhone}`;
    }
    const formattedPin = giftResult.pin ? formatPinInput(giftResult.pin) : '';
    const redeemLink =
      giftResult.redeem_url ||
      (giftResult.pin && typeof window !== 'undefined'
        ? `${window.location.origin}/?redeem_pin=${encodeURIComponent(
            giftResult.pin.replace(/\D/g, '')
          )}`
        : '');
    const text =
      giftResult.share_text ||
      [
        `Olá ${giftResult.recipient_name || ''}! Recebeste um Presente KeshVoucher de ${formatMT(
          giftResult.amount_cents || 0
        )} MT.`,
        giftResult.message ? `\nMensagem: "${giftResult.message}"` : '',
        formattedPin ? `\nKeshPin (16 dígitos): ${formattedPin}` : '',
        giftResult.serial_number ? `Série: ${giftResult.serial_number}` : '',
        redeemLink
          ? `\nResgatar agora na tua carteira Kesh:\n${redeemLink}`
          : '\nResgata no KeshVoucher (*777# ou Portal Web).',
      ]
        .filter(Boolean)
        .join('\n');
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
  })();

  const getStatusBadgeStyle = (status?: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'ACTIVE' || s === 'APPROVED' || s === 'COMPLETED' || s === 'SUCCESS' || s === 'PAID') {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (s === 'PENDING' || s === 'PARTIALLY_USED' || s === 'PROCESSING') {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    if (s === 'REDEEMED' || s === 'USED') {
      return 'bg-slate-200 text-slate-700 border-slate-300';
    }
    return 'bg-rose-100 text-rose-800 border-rose-200';
  };

  return (
    <section className="space-y-6">
      {/* Hero Banner — Official KeshVoucher Emerald / Forest / Amber Gold / Slate-950 */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#064e3b] to-[#059669] p-6 sm:p-8 text-white shadow-xl border border-emerald-500/20">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-emerald-400/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-amber-400/30 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Presentes, Links &amp; Levantamentos</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Vouchers Presente, Links de Cobrança &amp; Saque
            </h2>
            <p className="text-sm text-emerald-100/90 max-w-2xl">
              Verificação pública de KeshPin sem consumo, emissão de Gift Vouchers para WhatsApp, levantamentos
              M-Pesa/e-Mola/mKesh com IVA 16% detalhado, Payment Links sociais e controlo Maker-Checker 4-olhos.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-slate-950/45 border border-white/10 rounded-2xl px-4 py-3 backdrop-blur-sm self-start lg:self-auto">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-200/80 block">
                Saldo Disponível
              </span>
              <span className="text-lg font-black tabular-nums text-white">
                {formatMT(balanceCents)} <span className="text-amber-300 text-sm">MT</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm">
        {tabs
          .filter((t) => t.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-amber-300' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded-md font-extrabold ${
                    isActive ? 'bg-white/15 text-emerald-50' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
      </div>

      {/* Inline Feedback Alert */}
      {feedback && (
        <div
          className={`flex items-center gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Fechar aviso"
          >
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: VERIFICAR KESHPIN */}
      {activeTab === 'check' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCheckStatus}
            className="lg:col-span-3 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <SearchCheck className="w-5 h-5 text-emerald-600" />
                  Verificador Público de KeshPin
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Consulte a validade, saldo restante e expiração de um voucher de 16 dígitos <strong>sem o consumir</strong>.
                </p>
              </div>
              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                Consulta Segura
              </span>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                KeshPin (16 dígitos)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={checkPin}
                onChange={(e) => setCheckPin(formatPinInput(e.target.value))}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                className="w-full px-4 py-3.5 rounded-2xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none font-mono text-lg sm:text-xl tracking-widest text-slate-900 bg-slate-50/70"
              />
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">{checkDigits.length}/16 dígitos</span>
                {isCheckLuhnValid === true && (
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Dígito Luhn válido
                  </span>
                )}
                {isCheckLuhnValid === false && (
                  <span className="text-rose-600 font-bold flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> Dígito Luhn inválido
                  </span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={checkLoading || checkDigits.length !== 16}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-extrabold text-sm shadow-md shadow-emerald-600/20 transition"
            >
              {checkLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>A consultar ledger...</span>
                </>
              ) : (
                <>
                  <SearchCheck className="w-4 h-4" />
                  <span>Verificar Estado sem Consumir</span>
                </>
              )}
            </button>
          </form>

          <div className="lg:col-span-2 bg-slate-950 rounded-3xl p-6 text-white border border-emerald-500/20 shadow-lg flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                Resultado da Consulta
              </span>
              <Lock className="w-4 h-4 text-emerald-400" />
            </div>

            {checkResult ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Estado</span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${getStatusBadgeStyle(checkResult.status)}`}>
                    {checkResult.status || (checkResult.valid ? 'ACTIVE' : 'INVALID')}
                  </span>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-[#064e3b] to-slate-900 border border-emerald-500/30 p-4 space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">
                    Saldo Restante
                  </span>
                  <div className="text-2xl font-black text-white tabular-nums">
                    {formatMT(checkResult.remaining_amount_cents ?? checkResult.amount_cents ?? 0)}{' '}
                    <span className="text-amber-300 text-base">MT</span>
                  </div>
                  {typeof checkResult.initial_amount_cents === 'number' && (
                    <p className="text-[11px] text-emerald-200/80">
                      Valor inicial: {formatMT(checkResult.initial_amount_cents)} MT
                    </p>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Série</span>
                    <span className="font-mono font-bold text-slate-100">{checkResult.serial_number || '—'}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">PIN Mascarado</span>
                    <span className="font-mono font-bold text-slate-100">{checkResult.masked_pin || '—'}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Validade</span>
                    <span className="font-semibold text-slate-100">
                      {checkResult.expires_at ? new Date(checkResult.expires_at).toLocaleDateString('pt-MZ') : '—'}
                    </span>
                  </div>
                  {checkResult.allowed_category && (
                    <div className="flex justify-between py-1.5 border-b border-white/10">
                      <span className="text-slate-400">Categoria</span>
                      <span className="font-bold text-amber-300">{checkResult.allowed_category}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2 text-slate-400">
                <SearchCheck className="w-10 h-10 mx-auto text-emerald-500/40" />
                <p className="text-xs">
                  Introduza um KeshPin à esquerda para validar a autenticidade e saldo em tempo real.
                </p>
              </div>
            )}

            <p className="text-[10px] text-slate-400 border-t border-white/10 pt-3">
              Nota de segurança: O PIN nunca é guardado em texto limpo — verificação efetuada via HMAC-SHA256.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: GIFT VOUCHER */}
      {activeTab === 'gift' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreateGift}
            className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4"
          >
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-500" />
                Emitir Cartão Presente (Gift Voucher)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Crie um voucher digital personalizado e envie instantaneamente via WhatsApp.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Valor do Presente (MT)</label>
              <input
                type="number"
                min="10"
                step="1"
                value={giftAmountMT}
                onChange={(e) => setGiftAmountMT(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none font-black text-slate-900"
              />
              <div className="flex flex-wrap gap-1.5">
                {['250', '500', '1000', '2500', '5000'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setGiftAmountMT(val)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                      giftAmountMT === val
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    {Number(val).toLocaleString('pt-MZ')} MT
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Nome do Destinatário</label>
                <input
                  type="text"
                  value={giftRecipientName}
                  onChange={(e) => setGiftRecipientName(e.target.value)}
                  placeholder="Ex.: Ana Machel"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">WhatsApp / Telemóvel</label>
                <input
                  type="tel"
                  value={giftRecipientPhone}
                  onChange={(e) => setGiftRecipientPhone(e.target.value)}
                  placeholder="+258841234567"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Mensagem Personalizada</label>
              <textarea
                rows={3}
                maxLength={240}
                value={giftMessage}
                onChange={(e) => setGiftMessage(e.target.value)}
                placeholder="Escreva uma dedicatória..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Validade (dias)</label>
              <select
                value={giftExpiresDays}
                onChange={(e) => setGiftExpiresDays(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 bg-white"
              >
                <option value="90">90 dias (3 meses)</option>
                <option value="180">180 dias (6 meses)</option>
                <option value="365">365 dias (12 meses)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={giftLoading}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-[#064e3b] to-[#059669] hover:opacity-95 disabled:opacity-60 text-white font-extrabold text-sm shadow-md transition"
            >
              {giftLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4 text-amber-300" />}
              <span>{giftLoading ? 'A emitir Gift Voucher...' : 'Emitir Gift Voucher'}</span>
            </button>
          </form>

          {/* Gift Card Visual Preview & WhatsApp CTA */}
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#064e3b] via-emerald-700 to-slate-950 p-6 sm:p-7 text-white shadow-xl border border-amber-400/30 min-h-[260px] flex flex-col justify-between">
              <div className="pointer-events-none absolute -right-10 -bottom-10 w-44 h-44 rounded-full bg-amber-400/20 blur-2xl" />
              <div className="relative flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                      KeshVoucher Gift
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100/80 mt-0.5">
                    Para: <strong className="text-white">{giftResult?.recipient_name || giftRecipientName || 'Destinatário Especial'}</strong>
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center">
                  <Gift className="w-5 h-5 text-amber-300" />
                </div>
              </div>

              <div className="relative my-5 space-y-2">
                <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums">
                  {formatMT(giftResult?.amount_cents ?? parseMTToCents(giftAmountMT))}{' '}
                  <span className="text-amber-300 text-xl">MT</span>
                </p>
                <p className="text-sm italic text-emerald-50/90 leading-relaxed">
                  &ldquo;{giftResult?.message || giftMessage || 'Um presente em Kesh para ti!'}&rdquo;
                </p>
              </div>

              <div className="relative flex items-center justify-between pt-4 border-t border-white/15 text-[11px]">
                <div>
                  <span className="text-emerald-200/70 block">Série</span>
                  <span className="font-mono font-bold">{giftResult?.serial_number || 'KSH-GIFT-PREVIEW'}</span>
                </div>
                <div className="text-right">
                  <span className="text-emerald-200/70 block">KeshPin</span>
                  <span className="font-mono font-bold text-amber-300">
                    {giftResult?.pin ? formatPinInput(giftResult.pin) : giftResult?.masked_pin || '****-****-****-****'}
                  </span>
                </div>
              </div>
            </div>

            {giftResult && (
              <div className="space-y-3">
                {giftResult.redeem_url && (
                  <div className="rounded-2xl bg-white border border-emerald-200/90 p-4 flex flex-col sm:flex-row items-center gap-4 shadow-sm">
                    <KeshQRCode value={giftResult.redeem_url} size={116} />
                    <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                        Link &amp; QR de Resgate Direto
                      </span>
                      <p className="text-xs text-slate-600">
                        O destinatário pode escanear o QR ou abrir o link enviado no WhatsApp para pré-preencher o KeshPin automaticamente.
                      </p>
                      <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                        <input
                          readOnly
                          value={giftResult.redeem_url}
                          className="flex-1 bg-transparent text-[11px] font-mono text-slate-700 outline-none truncate"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              giftResult.redeem_url!,
                              'gift-link',
                              'Link de resgate do Gift Voucher copiado!'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0"
                        >
                          {copiedKey === 'gift-link' ? 'Copiado!' : 'Copiar Link'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <a
                    href={giftWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[180px] flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Enviar PIN + Link via WhatsApp</span>
                  </a>
                  {giftResult.pin && (
                    <button
                      type="button"
                      onClick={() => copyText(giftResult.pin!, 'gift-pin', 'PIN do Gift Voucher copiado.')}
                      className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition"
                    >
                      <Copy className="w-4 h-4 text-amber-400" />
                      <span>{copiedKey === 'gift-pin' ? 'PIN Copiado!' : 'Copiar PIN'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CASH-OUT */}
      {activeTab === 'cashout' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCashOut}
            className="lg:col-span-3 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-5"
          >
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Banknote className="w-5 h-5 text-emerald-600" />
                Levantar Saldo (Cash-Out)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Transfira saldo da sua carteira Kesh para M-Pesa, e-Mola ou mKesh com transparência total de taxas e IVA 16%.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {CASHOUT_PROVIDERS.map((p) => {
                const selected = cashoutProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCashoutProvider(p.id)}
                    className={`rounded-2xl p-3 border-2 text-left transition ${
                      selected ? p.ring : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${p.color} text-white font-black text-xs flex items-center justify-center mb-2`}>
                      {p.label.slice(0, 1)}
                    </div>
                    <div className="text-xs font-extrabold text-slate-900">{p.label}</div>
                    <div className="text-[10px] text-slate-500">{p.operator}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                  Número de Telemóvel ({selectedProviderMeta.label})
                </label>
                <input
                  type="tel"
                  value={cashoutPhone}
                  onChange={(e) => setCashoutPhone(e.target.value)}
                  placeholder="+258841234567"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Valor a Levantar (MT)</label>
                <input
                  type="number"
                  min="20"
                  step="1"
                  value={cashoutAmountMT}
                  onChange={(e) => setCashoutAmountMT(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm font-black text-slate-900 tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['500', '1000', '2000', '5000', '10000'].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCashoutAmountMT(val)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                    cashoutAmountMT === val
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                  }`}
                >
                  {Number(val).toLocaleString('pt-MZ')} MT
                </button>
              ))}
            </div>

            {/* Taxa & IVA 16% Preview */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Montante Bruto</span>
                <span className="font-bold text-slate-900 tabular-nums">{formatMT(cashoutGrossCents)} MT</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxa Estimada ({selectedProviderMeta.label} • {(selectedProviderMeta.feeBps / 100).toFixed(2)}%)</span>
                <span className="font-bold text-rose-700 tabular-nums">- {formatMT(estFeeCents)} MT</span>
              </div>
              <div className="flex justify-between text-slate-500 pl-3 border-l-2 border-amber-400">
                <span>↳ IVA 16% incluído na taxa</span>
                <span className="font-semibold tabular-nums">{formatMT(estIvaIncludedCents)} MT</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                <span className="font-extrabold text-slate-900">Líquido Estimado a Receber</span>
                <span className="font-black text-emerald-700 tabular-nums">{formatMT(estNetCents)} MT</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={cashoutLoading || cashoutGrossCents < 2000}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-extrabold text-sm shadow-md shadow-emerald-600/20 transition"
            >
              {cashoutLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Banknote className="w-4 h-4" />}
              <span>{cashoutLoading ? 'A processar levantamento...' : `Confirmar Cash-Out via ${selectedProviderMeta.label}`}</span>
            </button>
          </form>

          {/* Receipt Card */}
          <div className="lg:col-span-2 bg-slate-950 rounded-3xl p-6 text-white border border-emerald-500/20 shadow-lg flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                Comprovativo de Cash-Out
              </span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>

            {cashoutResult ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-gradient-to-br from-[#064e3b] to-slate-900 border border-emerald-500/30 p-4">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">
                    Valor Líquido Enviado
                  </span>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {formatMT(
                      cashoutResult.net_amount_cents ??
                        Math.max(
                          0,
                          (cashoutResult.gross_amount_cents ?? cashoutResult.amount_cents ?? cashoutGrossCents) -
                            (cashoutResult.fee_cents ?? cashoutResult.fee_amount_cents ?? 0)
                        )
                    )}{' '}
                    <span className="text-amber-300 text-base">MT</span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Operadora</span>
                    <span className="font-bold">{cashoutResult.provider || cashoutProvider}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Telemóvel</span>
                    <span className="font-mono font-bold">{cashoutResult.phone_number || cashoutPhone}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Taxa Aplicada</span>
                    <span className="font-bold text-rose-300 tabular-nums">
                      {formatMT(cashoutResult.fee_cents ?? cashoutResult.fee_amount_cents ?? estFeeCents)} MT
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">IVA 16% Incluído</span>
                    <span className="font-bold text-amber-300 tabular-nums">
                      {formatMT(
                        cashoutResult.iva_cents ?? cashoutResult.vat_cents ?? cashoutResult.iva_amount_cents ?? estIvaIncludedCents
                      )}{' '}
                      MT
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span className="text-slate-400">Referência</span>
                    <span className="font-mono font-bold text-emerald-300 truncate max-w-[160px]">
                      {cashoutResult.reference || cashoutResult.transaction_id || cashoutResult.id || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Estado</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeStyle(cashoutResult.status || 'COMPLETED')}`}>
                      {cashoutResult.status || 'COMPLETED'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2 text-slate-400">
                <Banknote className="w-10 h-10 mx-auto text-emerald-500/40" />
                <p className="text-xs">
                  O recibo oficial com taxa exata, IVA 16% incluído e referência da operadora aparecerá aqui após a confirmação.
                </p>
              </div>
            )}

            <p className="text-[10px] text-slate-400 border-t border-white/10 pt-3">
              Operação idempotente protegida por `X-Idempotency-Key` e valores processados em centavos (`int64`).
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENT LINKS (MERCHANT / AGENT / ADMIN) */}
      {activeTab === 'links' && canUseLinks && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreatePaymentLink}
            className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4"
          >
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Link2 className="w-5 h-5 text-emerald-600" />
                Gerar Payment Link Partilhável
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Cobre clientes rapidamente no WhatsApp, Instagram ou Facebook sem precisar de website.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Título do Produto / Serviço</label>
              <input
                type="text"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Ex.: Pedido #402 — Ténis Desportivos"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Valor (MT)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={linkAmountMT}
                  onChange={(e) => setLinkAmountMT(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm font-black text-slate-900 tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Expira em (horas)</label>
                <select
                  value={linkExpiresHours}
                  onChange={(e) => setLinkExpiresHours(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 bg-white"
                >
                  <option value="24">24 horas</option>
                  <option value="72">72 horas (3 dias)</option>
                  <option value="168">7 dias</option>
                  <option value="720">30 dias</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Descrição / Notas (opcional)</label>
              <textarea
                rows={2}
                value={linkDescription}
                onChange={(e) => setLinkDescription(e.target.value)}
                placeholder="Ex.: Entrega grátis em Maputo Cidade"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Referência Externa (opcional)</label>
              <input
                type="text"
                value={linkReference}
                onChange={(e) => setLinkReference(e.target.value)}
                placeholder="Ex.: FAT-2026-0091"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm font-mono text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={linkLoading}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-extrabold text-sm shadow-md transition"
            >
              {linkLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              <span>{linkLoading ? 'A gerar link...' : 'Criar Payment Link'}</span>
            </button>
          </form>

          {/* Shareable Link Preview */}
          <div className="space-y-4">
            <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                  <Share2 className="w-4 h-4" /> Preview Partilhável
                </span>
                {latestLink && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeStyle(latestLink.status)}`}>
                    {latestLink.status || 'ACTIVE'}
                  </span>
                )}
              </div>

              {latestLink ? (
                <>
                  <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-[#064e3b] to-[#059669] p-5 text-white space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                      KeshVoucher Checkout
                    </span>
                    <h4 className="text-lg font-black">{latestLink.title}</h4>
                    {latestLink.description && (
                      <p className="text-xs text-emerald-100/85">{latestLink.description}</p>
                    )}
                    <div className="pt-2 text-2xl font-black tabular-nums">
                      {formatMT(latestLink.amount_cents || 0)} <span className="text-amber-300 text-base">MT</span>
                    </div>
                  </div>

                  {latestLink.url && (
                    <div className="flex justify-center py-1">
                      <KeshQRCode value={latestLink.url} size={144} />
                    </div>
                  )}

                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <input
                      readOnly
                      value={latestLink.url || ''}
                      className="flex-1 bg-transparent text-xs font-mono text-slate-700 outline-none truncate"
                    />
                    <button
                      type="button"
                      onClick={() => copyText(latestLink.url || '', 'latest-link', 'Link de pagamento copiado!')}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      <span>{copiedKey === 'latest-link' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Pague "${latestLink.title}" (${formatMT(latestLink.amount_cents || 0)} MT) com KeshVoucher:\n${latestLink.url}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `${latestLink.title} — ${formatMT(latestLink.amount_cents || 0)} MT\nPague já com KeshVoucher: ${latestLink.url}`,
                          'ig-link',
                          'Legenda copiada para colar no Instagram Stories / Bio!'
                        )
                      }
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:opacity-95 text-white text-xs font-bold transition"
                    >
                      <Instagram className="w-3.5 h-3.5" />
                      <span>Instagram</span>
                    </button>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(latestLink.url || '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                    >
                      <Facebook className="w-3.5 h-3.5" />
                      <span>Facebook</span>
                    </a>
                  </div>
                </>
              ) : (
                <div className="py-10 text-center space-y-2 text-slate-400">
                  <Link2 className="w-10 h-10 mx-auto text-emerald-500/40" />
                  <p className="text-xs">
                    Crie um link à esquerda para visualizar o cartão e partilhar no WhatsApp, Instagram ou Facebook.
                  </p>
                </div>
              )}
            </div>

            {createdLinks.length > 0 && (
              <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Links Criados nesta Sessão
                </h4>
                <div className="divide-y divide-slate-100">
                  {createdLinks.map((lnk, idx) => (
                    <div key={`${lnk.code || idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{lnk.title}</p>
                        <p className="font-mono text-[10px] text-slate-500 truncate">{lnk.url}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-emerald-700 tabular-nums">
                          {formatMT(lnk.amount_cents || 0)} MT
                        </span>
                        <button
                          type="button"
                          onClick={() => setLatestLink(lnk)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800"
                          title="Abrir preview"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: BREAKAGE & MAKER-CHECKER (ADMIN ONLY) */}
      {activeTab === 'admin' && isAdmin && (
        <div className="space-y-6">
          {/* Breakage Recognition Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Scale className="w-5 h-5 text-amber-500" />
                Apuramento de Breakage (Vouchers Expirados)
              </h3>
              <p className="text-xs text-slate-500 max-w-2xl">
                Reconhece receitas contabilísticas de vouchers expirados segundo as regras de custódia e transfere os registos
                para o livro-razão auditável.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRecognizeBreakage}
              disabled={breakageLoading}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:opacity-95 disabled:opacity-60 text-slate-950 font-black text-sm shadow-md shrink-0 transition"
            >
              {breakageLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scale className="w-4 h-4" />}
              <span>{breakageLoading ? 'A apurar...' : 'Apurar Breakage'}</span>
            </button>
          </div>

          {breakageResult && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-950 text-white rounded-2xl p-4 border border-emerald-500/20">
                <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">Vouchers Apurados</span>
                <p className="text-2xl font-black mt-1 tabular-nums">
                  {breakageResult.recognized_count ?? breakageResult.vouchers_count ?? breakageResult.count ?? 0}
                </p>
              </div>
              <div className="bg-slate-950 text-white rounded-2xl p-4 border border-amber-400/30">
                <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">Montante Reconhecido</span>
                <p className="text-2xl font-black mt-1 tabular-nums">
                  {formatMT(breakageResult.total_amount_cents ?? breakageResult.recognized_amount_cents ?? 0)}{' '}
                  <span className="text-amber-300 text-sm">MT</span>
                </p>
              </div>
              <div className="bg-slate-950 text-white rounded-2xl p-4 border border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Referência / Lote</span>
                <p className="text-sm font-mono font-bold mt-2 truncate text-emerald-200">
                  {breakageResult.batch_id || breakageResult.reference || breakageResult.status || 'CONCLUÍDO'}
                </p>
              </div>
            </div>
          )}

          {/* Maker-Checker 4-Olhos */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <form
              onSubmit={handleCreateApproval}
              className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4"
            >
              <div>
                <h4 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-emerald-600" />
                  Novo Pedido 4-Olhos (Maker)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ações críticas exigem aprovação de um segundo administrador (Checker).
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Tipo de Ação</label>
                <select
                  value={newActionType}
                  onChange={(e) => setNewActionType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 bg-white"
                >
                  {APPROVAL_ACTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Referência / Alvo</label>
                  <input
                    type="text"
                    value={newTargetRef}
                    onChange={(e) => setNewTargetRef(e.target.value)}
                    placeholder="Ex.: MPESA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-xs font-mono text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Montante (MT)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newApprovalAmountMT}
                    onChange={(e) => setNewApprovalAmountMT(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-xs font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Motivo / Justificativa</label>
                <textarea
                  rows={3}
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  placeholder="Explique a necessidade operacional desta alteração..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm text-slate-900 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={createApprovalLoading}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-extrabold text-xs transition"
              >
                {createApprovalLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
                <span>{createApprovalLoading ? 'A submeter...' : 'Submeter para Aprovação'}</span>
              </button>
            </form>

            <div className="lg:col-span-3 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">Fila de Aprovações Maker-Checker</h4>
                  <p className="text-xs text-slate-500">Revisão e decisão 4-olhos com auditoria completa.</p>
                </div>
                <button
                  type="button"
                  onClick={loadApprovals}
                  disabled={approvalsLoading}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition"
                  title="Atualizar lista"
                >
                  <RefreshCw className={`w-4 h-4 ${approvalsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {approvals.length === 0 ? (
                <div className="py-10 text-center space-y-2 text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  <Clock className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs">
                    {approvalsLoading ? 'A carregar pedidos...' : 'Sem pedidos Maker-Checker registados.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {approvals.map((item) => {
                    const isPending = (item.status || 'PENDING').toUpperCase() === 'PENDING';
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/60"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900">
                              {item.action_type || item.action || 'AÇÃO'}
                            </span>
                            {typeof item.amount_cents === 'number' && item.amount_cents > 0 && (
                              <span className="text-xs font-black text-emerald-700 tabular-nums">
                                {formatMT(item.amount_cents)} MT
                              </span>
                            )}
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeStyle(item.status)}`}>
                            {item.status || 'PENDING'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700">{item.reason || item.justification || '—'}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span>
                            Maker: <strong className="text-slate-700">{item.maker_name || item.requested_by || item.maker_id || '—'}</strong>
                            {(item.target_ref || item.target_id) && ` • Alvo: ${item.target_ref || item.target_id}`}
                          </span>
                          <span>{item.created_at ? new Date(item.created_at).toLocaleString('pt-MZ') : ''}</span>
                        </div>

                        {isPending && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              disabled={decidingId === item.id}
                              onClick={() => handleDecideApproval(item.id, 'APPROVE')}
                              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span>Aprovar</span>
                            </button>
                            <button
                              type="button"
                              disabled={decidingId === item.id}
                              onClick={() => handleDecideApproval(item.id, 'REJECT')}
                              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              <span>Rejeitar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
