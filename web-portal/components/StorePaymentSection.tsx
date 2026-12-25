// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import { RecipientAutocompleteInput } from './RecipientAutocompleteInput';
import { KeshQRCode } from './qr/KeshQRCode';
import { KeshQRScannerModal, ParsedKeshQrIntent } from './qr/KeshQRScannerModal';
import { openSmartNfcModal } from './nfc/useSmartNfcSession';
import {
  API_BASE_URL,
  formatMT,
  formatKeshIdDigits,
  formatMozPhoneLocal,
  generateIdempotencyKey,
} from '../lib/api';
import {
  QrCode,
  Store,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Ticket,
  Wallet,
  Copy,
  Check,
  Users,
  Wifi,
  Delete,
  Search,
  Share2,
  BadgeCheck,
  Sparkles,
  ShieldCheck,
  XCircle,
  Camera,
  Eye,
  EyeOff,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react';

interface PaymentToken {
  id: string;
  token_code: string;
  formatted_code: string;
  qr_payload: string;
  merchant_name?: string;
  amount_cents: number;
  net_credited_cents: number;
  purpose: string;
  source_type: string;
  status: 'PENDING' | 'CONSUMED' | 'EXPIRED' | 'CANCELLED';
  consumed_at?: string;
  expires_at: string;
}

interface ChangeVoucher {
  serial_number: string;
  pin?: string;
  amount_cents: number;
}

interface SellerLookup {
  wallet_id: string;
  name: string;
  role: string;
  owner_type: string;
  kesh_id: string;
  phone_mask: string;
  is_verified: boolean;
}

interface ProximityReceiver {
  id?: string;
  session_id?: string;
  display_name: string;
  role: string;
  purpose?: string;
  expected_amount_cents?: number;
  suggested_amount_cents?: number;
  amount_cents?: number;
  expires_at?: string;
}

interface ReceiveSession {
  id?: string;
  session_id?: string;
  session_code?: string;
  status: 'WAITING' | 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED' | string;
  expected_amount_cents?: number;
  received_amount_cents?: number;
  amount_cents?: number;
  purpose?: string;
  sender_name?: string;
  fingerprint?: string;
  tx_fingerprint?: string;
  completed_at?: string;
  expires_at?: string;
}

interface TxPinPolicy {
  has_tx_pin?: boolean;
  has_send_pin?: boolean;
  nfc_tap_enabled?: boolean;
  require_pin_on_tap?: boolean;
  require_pin_normal?: boolean;
  require_pin_nfc?: boolean;
}

type PendingPinIntent = {
  kind: 'CODE';
  sellerCode: string;
  recipientLabel: string;
  amountCents: number;
  purpose: string;
  idempKey: string;
};

function parseMTToCents(raw: string): number {
  const s = (raw || '').trim();
  const m = s
    .replace(/\s/g, '')
    .replace(',', '.')
    .match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : 0;
}

function formatCountdownMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const secs = String(clamped % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export const StorePaymentSection: React.FC = () => {
  const router = useRouter();
  const { user, token, balanceCents, hideBalance, toggleHideBalance, refreshProfile } = useAuth();
  const canSell =
    user?.role === 'MERCHANT_ADMIN' ||
    user?.role === 'AGENT_POS' ||
    user?.role === 'SUPER_ADMIN';

  const [mode, setMode] = useState<'pay' | 'myqr' | 'receive' | 'topup'>('pay');
  const [payMethod, setPayMethod] = useState<'code' | 'token' | 'nfc'>('code');
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  // --- Cash App Numpad Shared Amount ---
  const [payAmountStr, setPayAmountStr] = useState('150');
  const [payPurpose, setPayPurpose] = useState('Compra rápida / Serviço');

  // --- Method A: Código da Loja / Agente / Vendedor Informal / QR Dinâmico ---
  const [sellerCode, setSellerCode] = useState('');
  const [isPrivateTransfer, setIsPrivateTransfer] = useState(false);
  const [sellerInfo, setSellerInfo] = useState<SellerLookup | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [codeReceipt, setCodeReceipt] = useState<{
    recipient_name: string;
    recipient_role: string;
    amount_cents: number;
    purpose: string;
    new_sender_balance_cents: number;
    fingerprint?: string;
    handshake_verified?: boolean;
  } | null>(null);

  // --- Method B: Token 6D / KeshPin ---
  const [sourceType, setSourceType] = useState<'WALLET' | 'VOUCHER'>('WALLET');
  const [voucherPin, setVoucherPin] = useState('');
  const [activeToken, setActiveToken] = useState<PaymentToken | null>(null);
  const [changeVoucher, setChangeVoucher] = useState<ChangeVoucher | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [cancellingToken, setCancellingToken] = useState(false);
  const [cancelTokenNotice, setCancelTokenNotice] = useState<string | null>(null);

  // --- My QR Dinâmico 120s (PURO QR, SEM SESSÕES NFC FANTASMA EM BACKGROUND) ---
  const [myQrCopied, setMyQrCopied] = useState(false);
  const [dynamicQrPayload, setDynamicQrPayload] = useState<string>('');
  const [dynamicQrSecondsLeft, setDynamicQrSecondsLeft] = useState<number>(120);
  const [dynamicQrLoading, setDynamicQrLoading] = useState<boolean>(false);

  // --- Receive Token 6D (Comerciante) ---
  const [consumeInput, setConsumeInput] = useState('');
  const [consumedBanner, setConsumedBanner] = useState<{
    amountCents: number;
    purpose: string;
    merchantBalanceCents: number;
    code: string;
  } | null>(null);
  const [recentTokens, setRecentTokens] = useState<PaymentToken[]>([]);

  // --- Merchant / Agent Direct Top-up ---
  const [recipIdent, setRecipIdent] = useState('');
  const [topupAmountMT, setTopupAmountMT] = useState('250');
  const [topupPurpose, setTopupPurpose] = useState('Recarga de saldo Kesh');
  const [topupReceipt, setTopupReceipt] = useState<{
    recipient_name: string;
    recipient_role: string;
    recipient_phone: string;
    amount_cents: number;
    purpose: string;
    new_sender_balance_cents: number;
  } | null>(null);

  // --- Security PIN Policy & Modal ---
  const [pinPolicy, setPinPolicy] = useState<TxPinPolicy | null>(null);
  const [pendingPinIntent, setPendingPinIntent] = useState<PendingPinIntent | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lookupSellerByString = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim();
      if (!clean || !token) return;
      setLookupLoading(true);
      setErrorMsg(null);
      setSellerInfo(null);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/store-pay/lookup/${encodeURIComponent(clean)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Destinatário ou QR não encontrado.');
        setSellerInfo(data);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao validar código/QR.');
      } finally {
        setLookupLoading(false);
      }
    },
    [token]
  );

  // Read sessionStorage prefill from Quick Send (Home / Contacts / ?pay_qr=) or NFC shortcut on mount
  useEffect(() => {
    try {
      const prefillRecipient = sessionStorage.getItem('kesh_prefill_recipient');
      if (prefillRecipient && prefillRecipient.trim()) {
        const code = prefillRecipient.trim();
        sessionStorage.removeItem('kesh_prefill_recipient');
        setMode('pay');
        setPayMethod('code');
        setSellerCode(code);
        setSellerInfo(null);
        void lookupSellerByString(code);
      }
      const prefillMethod = sessionStorage.getItem('kesh_prefill_pay_method');
      if (prefillMethod === 'radar') {
        sessionStorage.removeItem('kesh_prefill_pay_method');
        openSmartNfcModal({ tab: 'tap' });
      } else if (prefillMethod === 'receive_nfc') {
        sessionStorage.removeItem('kesh_prefill_pay_method');
        openSmartNfcModal({ tab: 'receive' });
      }
    } catch {
      // ignore storage errors
    }
  }, [lookupSellerByString]);

  // Load user's tx-pin policy
  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE_URL}/api/v1/security/tx-pin`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (res.ok) {
          setPinPolicy(await res.json());
        }
      })
      .catch(() => {});
  }, [token]);

  // Dynamic QR 120s fetcher
  const refreshDynamicQr = useCallback(async () => {
    if (!token) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    setDynamicQrLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/users/me/payment-qr`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const payload =
          data.qr_payload || data.payload || data.token || data.qr_token || '';
        if (payload) {
          setDynamicQrPayload(String(payload));
        }
        let ttl = Number(data.ttl_seconds ?? data.expires_in ?? 120) || 120;
        if (data.expires_at) {
          const diffSec = Math.round((new Date(data.expires_at).getTime() - Date.now()) / 1000);
          if (diffSec > 0 && diffSec <= 600) ttl = diffSec;
        }
        setDynamicQrSecondsLeft(ttl);
      } else {
        setDynamicQrSecondsLeft(120);
      }
    } catch {
      setDynamicQrSecondsLeft(120);
    } finally {
      setDynamicQrLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (mode !== 'myqr' || !token) return;
    void refreshDynamicQr();
  }, [mode, token, refreshDynamicQr]);

  // 1-second live MM:SS countdown & auto-refresh every 120s when in 'myqr'
  useEffect(() => {
    if (mode !== 'myqr' || !token) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setDynamicQrSecondsLeft((prev) => {
        if (prev <= 1) {
          void refreshDynamicQr();
          return 120;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [mode, token, refreshDynamicQr]);

  // Polling ao vivo para token 6D (pausado em background)
  useEffect(() => {
    if (!activeToken || activeToken.status !== 'PENDING' || !token) return;
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/store-pay/${activeToken.token_code}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const updated: PaymentToken = await res.json();
          setActiveToken(updated);
          if (updated.status === 'CONSUMED') refreshProfile();
        }
      } catch {
        // Ignore transient network hiccup
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeToken, token, refreshProfile]);

  const loadRecent = useCallback(async () => {
    if (!canSell || !token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/store-pay/recent`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRecentTokens(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    }
  }, [canSell, token]);

  useEffect(() => {
    if (mode === 'receive') void loadRecent();
  }, [mode, loadRecent]);

  // Numpad helpers (Cash App style)
  const appendDigit = (d: string) => {
    setPayAmountStr((prev) => {
      if (prev === '0') return d;
      if (prev.length >= 6) return prev;
      return prev + d;
    });
  };
  const backspaceDigit = () => {
    setPayAmountStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };
  const addQuickAmount = (delta: number) => {
    setPayAmountStr((prev) => String(Math.min((Number(prev) || 0) + delta, 500000)));
  };

  const handleLookupSeller = async () => {
    await lookupSellerByString(sellerCode);
  };

  const executePayBySellerCode = async (
    targetCode: string,
    amountCents: number,
    purpose: string,
    idempKey: string,
    pinValue?: string
  ) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/handshake/transfer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempKey,
        },
        body: JSON.stringify({
          receiver_identifier: targetCode,
          recipient_identifier: targetCode,
          seller_code: targetCode,
          amount_cents: amountCents,
          purpose,
          channel: 'WEB',
          pin: pinValue || undefined,
          is_private: isPrivateTransfer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao efetuar pagamento.');

      setPendingPinIntent(null);
      setCodeReceipt({
        recipient_name:
          data.recipient_name || data.receiver_name || sellerInfo?.name || 'Destinatário Kesh',
        recipient_role:
          data.recipient_role || data.receiver_role || sellerInfo?.role || 'CONSUMER',
        amount_cents: data.amount_cents ?? amountCents,
        purpose: data.purpose || purpose,
        new_sender_balance_cents:
          data.new_sender_balance_cents ?? data.sender_balance_cents ?? balanceCents,
        fingerprint: data.fingerprint || data.tx_fingerprint || '',
        handshake_verified: true,
      });
      setSellerInfo(null);
      setSellerCode('');
      refreshProfile();
    } catch (err: unknown) {
      setPendingPinIntent(null);
      setErrorMsg(err instanceof Error ? err.message : 'Falha no pagamento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayBySellerCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCodeReceipt(null);
    const amountCents = parseMTToCents(payAmountStr);
    if (!amountCents || amountCents <= 0) {
      setErrorMsg('Escolha um valor superior a 0 MT.');
      return;
    }
    const cleanCode = sellerCode.trim();
    if (!cleanCode) {
      setErrorMsg('Informe o código de 6 dígitos, @user ou telefone de 9 dígitos.');
      return;
    }

    const idempKey = generateIdempotencyKey('hs');
    const needsPin = amountCents > 150000 || Boolean(pinPolicy?.require_pin_normal);
    if (needsPin) {
      setPendingPinIntent({
        kind: 'CODE',
        sellerCode: cleanCode,
        recipientLabel: sellerInfo?.name ? `${sellerInfo.name} (${cleanCode})` : cleanCode,
        amountCents,
        purpose: payPurpose,
        idempKey,
      });
      return;
    }

    await executePayBySellerCode(cleanCode, amountCents, payPurpose, idempKey);
  };

  const handleQrDetected = (intent: ParsedKeshQrIntent) => {
    setErrorMsg(null);
    if (intent.kind === 'PAY_RECIPIENT') {
      setMode('pay');
      setPayMethod('code');
      setSellerCode(intent.code);
      void lookupSellerByString(intent.code);
      return;
    }
    if (intent.kind === 'STORE_TOKEN_6D') {
      if (canSell) {
        setMode('receive');
        setConsumeInput(intent.tokenCode);
      } else {
        setErrorMsg('Este QR é um Token 6D de pagamento em loja (apenas agentes/lojas podem liquidá-lo).');
      }
      return;
    }
    if (intent.kind === 'NFC_TAP') {
      openSmartNfcModal({ tab: 'tap', prefillTapCode: intent.tapCode });
      return;
    }
    if (intent.kind === 'REDEEM_PIN') {
      if (typeof window !== 'undefined') {
        window.location.href = `/?redeem_pin=${encodeURIComponent(intent.pin)}`;
      }
      return;
    }
    if (intent.kind === 'PAYMENT_LINK') {
      router.push(`/pay/${encodeURIComponent(intent.slug)}`);
    }
  };

  const handleCancelActiveToken = async () => {
    if (!activeToken || activeToken.status !== 'PENDING') return;
    setErrorMsg(null);
    setCancelTokenNotice(null);
    setCancellingToken(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/store-pay/${encodeURIComponent(activeToken.token_code)}/cancel`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': generateIdempotencyKey('spcancel'),
          },
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível cancelar o token.');
      setActiveToken((prev) => (prev ? { ...prev, status: 'CANCELLED' } : null));
      setCancelTokenNotice(
        data.message ||
          `Token ${activeToken.formatted_code} cancelado. Saldo devolvido à sua carteira.`
      );
      refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao cancelar token.');
    } finally {
      setCancellingToken(false);
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setChangeVoucher(null);
    const amountCents = parseMTToCents(payAmountStr);
    if (!amountCents || amountCents <= 0) {
      setErrorMsg('Escolha um valor válido em MT.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/store-pay/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('spay'),
        },
        body: JSON.stringify({
          source_type: sourceType,
          pin: sourceType === 'VOUCHER' ? voucherPin.replace(/[^0-9]/g, '') : '',
          amount_cents: amountCents,
          purpose: payPurpose,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar token.');
      setActiveToken(data.token);
      setCancelTokenNotice(null);
      if (data.change_voucher) setChangeVoucher(data.change_voucher);
      setVoucherPin('');
      refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao gerar token.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsumeToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setConsumedBanner(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/store-pay/consume`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('consume'),
        },
        body: JSON.stringify({ token_code: consumeInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao consumir token.');
      setConsumedBanner({
        amountCents: data.token.net_credited_cents || data.token.amount_cents,
        purpose: data.token.purpose,
        merchantBalanceCents: data.new_merchant_balance_cents,
        code: data.token.formatted_code,
      });
      setConsumeInput('');
      await Promise.all([refreshProfile(), loadRecent()]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao validar token.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMerchantTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setTopupReceipt(null);
    const amountCents = parseMTToCents(topupAmountMT);
    if (!amountCents || amountCents <= 0) {
      setErrorMsg('Introduza um montante válido em MT.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/merchant/topup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('mtop'),
        },
        body: JSON.stringify({
          recipient_identifier: recipIdent,
          amount_cents: amountCents,
          purpose: topupPurpose,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao efetuar recarga.');
      setTopupReceipt(data);
      setRecipIdent('');
      refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na recarga.');
    } finally {
      setSubmitting(false);
    }
  };

  const keshIdClean = formatKeshIdDigits(user?.kesh_id);
  const phoneClean = formatMozPhoneLocal(user?.phone_number);
  const sellerDisplayCode =
    keshIdClean !== '—'
      ? keshIdClean
      : phoneClean !== '—'
      ? phoneClean
      : user?.username || '000000';
  const rawQrToken = dynamicQrPayload
    ? dynamicQrPayload.replace(/^KESH_DYN:/i, '').trim()
    : '';
  const myQrPayload =
    rawQrToken && typeof window !== 'undefined'
      ? `${window.location.origin}/?pay_qr=${encodeURIComponent(rawQrToken)}`
      : dynamicQrPayload || `KESH_SELLER:${sellerDisplayCode}`;

  const copyText = async (txt: string, type: 'token' | 'myqr') => {
    await navigator.clipboard.writeText(txt);
    if (type === 'token') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setMyQrCopied(true);
      setTimeout(() => setMyQrCopied(false), 1800);
    }
  };

  const whatsappReceiveLink = `https://wa.me/?text=${encodeURIComponent(
    `Pague-me de forma rápida e sem complicação usando KeshVoucher!\nID Mãe: ${sellerDisplayCode}\nNome: ${user?.full_name || user?.username || 'Vendedor Kesh'}`
  )}`;

  const roleLabel = (r: string) => {
    if (r === 'MERCHANT_ADMIN' || r === 'MERCHANT') return 'Loja Verificada';
    if (r === 'AGENT_POS' || r === 'AGENT') return 'Agente Kesh';
    if (r === 'SUPER_ADMIN') return 'Grupo FixIT';
    return 'Vendedor Informal / Pessoal';
  };

  return (
    <div className="space-y-6">
      {/* Top Banner — Clean FinTech Header */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg ring-1 ring-amber-400/20">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center border border-white/20 shrink-0">
            <Send className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Enviar, Receber &amp; Pagar em Loja
            </h2>
            <p className="text-xs text-emerald-100/90">
              Transferências instantâneas entre contas, QR dinâmico, Token 6D presencial e Smart NFC 1:1.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 bg-black/20 rounded-2xl px-4 py-2.5 border border-white/10 shrink-0">
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 block">
              Saldo Disponível
            </span>
            <span className="text-xl sm:text-2xl font-black text-white tabular-nums">
              {hideBalance ? (
                '••••••'
              ) : (
                <>
                  {formatMT(balanceCents)} <span className="text-amber-300 text-sm">MT</span>
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleHideBalance}
            aria-label={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
            title={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-emerald-100 hover:text-white transition"
          >
            {hideBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Top Mode Tabs */}
        <div className="flex overflow-x-auto border-b border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => {
              setMode('pay');
              setErrorMsg(null);
            }}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3.5 px-3 text-xs sm:text-sm font-bold transition ${
              mode === 'pay'
                ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Pagar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('myqr');
              setErrorMsg(null);
            }}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 px-3 text-xs sm:text-sm font-bold transition ${
              mode === 'myqr'
                ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Receber (QR)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openSmartNfcModal({
                tab: 'tap',
                prefillAmountMT: payAmountStr !== '0' ? payAmountStr : undefined,
                prefillPurpose: payPurpose,
              })
            }
            className="flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3.5 px-3 text-xs sm:text-sm font-bold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/60 transition"
          >
            <Wifi className="w-4 h-4 text-emerald-600" />
            <span>Smart NFC</span>
          </button>

          {canSell && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('receive');
                  setErrorMsg(null);
                }}
                className={`flex-1 min-w-[135px] flex items-center justify-center gap-2 py-3.5 px-3 text-xs sm:text-sm font-bold transition ${
                  mode === 'receive'
                    ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Store className="w-4 h-4" />
                <span>Validar Token</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('topup');
                  setErrorMsg(null);
                }}
                className={`flex-1 min-w-[135px] flex items-center justify-center gap-2 py-3.5 px-3 text-xs sm:text-sm font-bold transition ${
                  mode === 'topup'
                    ? 'bg-white text-slate-900 border-b-2 border-amber-500'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Recarregar</span>
              </button>
            </>
          )}
        </div>

        <div className="p-5 sm:p-6">
          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-2xl border bg-rose-50 border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2 animate-kesh-pop">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ==================== MODE 1: ENVIAR & PAGAR ==================== */}
          {mode === 'pay' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Left: Sleek FinTech Numpad */}
              <div className="bg-slate-50/80 rounded-3xl p-5 border border-slate-200/80 space-y-4 shadow-inner">
                <div className="rounded-2xl bg-white border border-slate-200/80 px-4 py-4 text-center shadow-sm">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 block">
                    Montante a Enviar
                  </span>
                  <div className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight tabular-nums mt-1">
                    {formatMT(parseMTToCents(payAmountStr))}
                    <span className="text-xl sm:text-2xl text-emerald-600 ml-2 font-extrabold">MT</span>
                  </div>
                </div>

                {/* Quick Amount Chips */}
                <div className="flex flex-wrap justify-center gap-1.5">
                  {[50, 100, 200, 500, 1000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => addQuickAmount(v)}
                      className="min-h-[34px] px-3 py-1 rounded-full bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-200 text-xs font-extrabold tabular-nums transition active:scale-95 shadow-sm"
                    >
                      +{v} MT
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPayAmountStr('0')}
                    className="min-h-[34px] px-3 py-1 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-xs font-bold transition"
                  >
                    Limpar
                  </button>
                </div>

                {/* Tactile Numpad */}
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => appendDigit(d)}
                      className="kesh-numpad-btn bg-white shadow-sm tabular-nums"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => appendDigit('00')}
                    className="kesh-numpad-btn bg-white shadow-sm text-sm tabular-nums"
                  >
                    00
                  </button>
                  <button
                    type="button"
                    onClick={() => appendDigit('0')}
                    className="kesh-numpad-btn bg-white shadow-sm tabular-nums"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={backspaceDigit}
                    aria-label="Apagar último dígito"
                    className="kesh-numpad-btn bg-white shadow-sm flex items-center justify-center"
                  >
                    <Delete className="w-5 h-5 text-slate-600" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Descrição / Motivo (visível no extrato)
                  </label>
                  <input
                    type="text"
                    value={payPurpose}
                    onChange={(e) => setPayPurpose(e.target.value)}
                    placeholder="Ex: Compras na mercearia, transporte, serviço..."
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Right: Choose HOW to pay */}
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('code');
                      setErrorMsg(null);
                    }}
                    className={`min-h-[40px] py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition ${
                      payMethod === 'code'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Conta / @user
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('token');
                      setErrorMsg(null);
                    }}
                    className={`min-h-[40px] py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition ${
                      payMethod === 'token'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Token 6D Loja
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('nfc');
                      setErrorMsg(null);
                    }}
                    className={`min-h-[40px] py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition ${
                      payMethod === 'nfc'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Wifi className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Smart NFC 1:1</span>
                  </button>
                </div>

                {/* Method A: Pay by Store/Agent/Informal Seller Code */}
                {payMethod === 'code' && (
                  <form onSubmit={handlePayBySellerCode} className="space-y-4">
                    {codeReceipt && (
                      <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 animate-kesh-pop space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-black text-emerald-900 flex items-center gap-2 tabular-nums">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            <span>Transferência concluída • {formatMT(codeReceipt.amount_cents)} MT</span>
                          </p>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wide shadow-sm">
                            <ShieldCheck className="w-3 h-3" />
                            Confirmado
                          </span>
                        </div>
                        <p className="text-xs text-emerald-800">
                          Destinatário: <strong>{codeReceipt.recipient_name}</strong> (
                          {roleLabel(codeReceipt.recipient_role)})
                        </p>
                        <p className="text-[11px] text-emerald-700 tabular-nums">
                          Motivo: {codeReceipt.purpose}
                          {!hideBalance && (
                            <>
                              {' '}• Saldo atual:{' '}
                              <strong>{formatMT(codeReceipt.new_sender_balance_cents)} MT</strong>
                            </>
                          )}
                        </p>
                        {codeReceipt.fingerprint && (
                          <div className="pt-1">
                            <span className="inline-block font-mono text-[10px] bg-white/80 text-emerald-900 border border-emerald-200 px-2.5 py-1 rounded-lg break-all">
                              Comprovativo: {codeReceipt.fingerprint}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-xs font-extrabold text-slate-700">
                        Destinatário (@utilizador, ID Mãe 6 dígitos ou Telemóvel)
                      </label>

                      <RecipientAutocompleteInput
                        value={sellerCode}
                        onChange={(val) => {
                          setSellerCode(val);
                          setSellerInfo(null);
                        }}
                        token={token}
                        placeholder="Ex: @carlos, 881920 ou 841234567"
                        className="w-full min-h-[48px] px-4 py-3 rounded-2xl border border-slate-300 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setQrScannerOpen(true)}
                          className="min-h-[44px] px-3 py-2 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                        >
                          <Camera className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>Ler QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLookupSeller}
                          disabled={lookupLoading || !sellerCode.trim()}
                          className="min-h-[44px] px-3 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                        >
                          <Search className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>{lookupLoading ? 'A procurar...' : 'Procurar'}</span>
                        </button>
                      </div>

                      <label className="mt-2 flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isPrivateTransfer}
                          onChange={(e) => setIsPrivateTransfer(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-slate-900">Envio Privado (Identidade Oculta)</span>
                          <p className="text-[11px] text-slate-500">
                            O destinatário recebe o valor e o comprovativo sem ver os seus dados pessoais.
                          </p>
                        </div>
                      </label>
                    </div>

                    {sellerInfo && (
                      <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex items-center gap-3.5 animate-kesh-pop">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
                          {sellerInfo.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5 truncate">
                            <span className="truncate">{sellerInfo.name}</span>
                            <BadgeCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          </p>
                          <p className="text-[11px] text-emerald-800 font-semibold tabular-nums truncate">
                            {roleLabel(sellerInfo.role)} •{' '}
                            {formatKeshIdDigits(sellerInfo.kesh_id) !== '—'
                              ? `ID Mãe ${formatKeshIdDigits(sellerInfo.kesh_id)}`
                              : sellerInfo.phone_mask}
                          </p>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-black tabular-nums shadow-lg shadow-emerald-600/25 disabled:opacity-50 transition"
                    >
                      {submitting
                        ? 'A enviar...'
                        : `Enviar ${formatMT(parseMTToCents(payAmountStr))} MT`}
                    </button>
                  </form>
                )}

                {/* Method B: Minimalist 6-Digit Token / QR (Wallet or KeshPin Split) */}
                {payMethod === 'token' && !activeToken && (
                  <form onSubmit={handleCreateToken} className="space-y-4">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSourceType('WALLET')}
                        className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          sourceType === 'WALLET'
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                            : 'border-slate-200 text-slate-500'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5" /> Carteira Kesh
                      </button>
                      <button
                        type="button"
                        onClick={() => setSourceType('VOUCHER')}
                        className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          sourceType === 'VOUCHER'
                            ? 'bg-amber-50 border-amber-400 text-amber-800'
                            : 'border-slate-200 text-slate-500'
                        }`}
                      >
                        <Ticket className="w-3.5 h-3.5" /> KeshPin (c/ Troco)
                      </button>
                    </div>

                    {sourceType === 'VOUCHER' && (
                      <input
                        type="text"
                        value={voucherPin}
                        onChange={(e) => setVoucherPin(e.target.value)}
                        placeholder="KeshPin de 16 dígitos (XXXX-XXXX-XXXX-XXXX)"
                        className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-mono text-sm tracking-wider tabular-nums"
                        required
                      />
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black shadow-lg disabled:opacity-50 transition"
                    >
                      {submitting ? 'A gerar QR/Token...' : 'Gerar QR & Token 6D'}
                    </button>
                  </form>
                )}

                {payMethod === 'token' && activeToken && (
                  <div className="bg-slate-950 text-white rounded-3xl p-6 text-center shadow-2xl space-y-4 animate-kesh-pop">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-emerald-400">
                        KeshPay • Loja
                      </span>
                      {activeToken.status === 'CONSUMED' ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                          PAGO
                        </span>
                      ) : activeToken.status === 'CANCELLED' ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-bold">
                          CANCELADO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Aguardando loja
                        </span>
                      )}
                    </div>
                    <div className="text-3xl font-black tabular-nums">
                      {formatMT(activeToken.amount_cents)}{' '}
                      <span className="text-emerald-400 text-lg">MT</span>
                    </div>
                    <p className="text-xs text-slate-300">{activeToken.purpose}</p>
                    <div className="flex justify-center">
                      {activeToken.status === 'CONSUMED' ? (
                        <div className="w-44 h-44 rounded-2xl bg-emerald-500/15 border-2 border-emerald-400 flex flex-col items-center justify-center gap-2 animate-kesh-pop">
                          <CheckCircle2 className="w-16 h-16 text-emerald-400" />
                          <span className="text-sm font-black text-emerald-300">
                            Pagamento Confirmado!
                          </span>
                        </div>
                      ) : activeToken.status === 'CANCELLED' ? (
                        <div className="w-44 h-44 rounded-2xl bg-rose-500/15 border-2 border-rose-400 flex flex-col items-center justify-center gap-2 animate-kesh-pop">
                          <XCircle className="w-14 h-14 text-rose-400" />
                          <span className="text-sm font-black text-rose-300">Token Cancelado</span>
                          <span className="text-[11px] text-rose-200 px-3">Saldo devolvido</span>
                        </div>
                      ) : (
                        <KeshQRCode
                          value={
                            activeToken.qr_payload ||
                            `KESH:${activeToken.token_code}:${activeToken.amount_cents}`
                          }
                          size={184}
                        />
                      )}
                    </div>
                    {cancelTokenNotice && (
                      <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl p-3 text-left text-[11px] text-emerald-200 font-semibold">
                        {cancelTokenNotice}
                      </div>
                    )}
                    <div className="bg-white/10 rounded-2xl px-4 py-3 flex items-center justify-between">
                      <div className="text-left">
                        <span className="text-[10px] uppercase text-slate-400 block">
                          Token 6 Dígitos
                        </span>
                        <span className="text-2xl font-mono font-black tracking-widest tabular-nums">
                          {activeToken.formatted_code}
                        </span>
                      </div>
                      <button
                        onClick={() => copyText(activeToken.token_code, 'token')}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
                      >
                        {copiedCode ? (
                          <Check className="w-4 h-4 text-emerald-300" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {changeVoucher && (
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-left text-[11px] tabular-nums">
                        <span className="font-bold text-emerald-300 block">KeshPin de Troco:</span>
                        <span className="font-mono font-bold text-white">
                          {changeVoucher.pin || changeVoucher.serial_number}
                        </span>
                        <span className="block text-slate-300">
                          Valor: {formatMT(changeVoucher.amount_cents)} MT
                        </span>
                      </div>
                    )}
                    <div className="space-y-2">
                      {activeToken.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={handleCancelActiveToken}
                          disabled={cancellingToken}
                          className="w-full py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                        >
                          <XCircle className="w-4 h-4" />
                          {cancellingToken ? 'A cancelar...' : 'Cancelar'}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setActiveToken(null);
                          setChangeVoucher(null);
                          setCancelTokenNotice(null);
                        }}
                        className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
                      >
                        Novo Pagamento
                      </button>
                    </div>
                  </div>
                )}

                {/* Method C: Interface Partilhada Smart NFC 1:1 (Sem colisão em mercados densos) */}
                {payMethod === 'nfc' && (
                  <div className="bg-slate-950 rounded-3xl p-6 text-white space-y-4 border border-emerald-500/25 shadow-xl">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                          <Wifi className="w-3 h-3" /> Smart NFC 1:1 • Anti-Colisão
                        </span>
                        <h3 className="text-base font-black">
                          Aproximação Descartável (&lt; 5s Tap)
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Funciona entre Clientes (C2C), Lojas e Agentes. Cada sessão é 1-para-1 com código 4D/QR efémero e desaparece instantaneamente ao fechar.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          openSmartNfcModal({
                            tab: 'tap',
                            prefillAmountMT: payAmountStr !== '0' ? payAmountStr : undefined,
                            prefillPurpose: payPurpose,
                          })
                        }
                        className="w-full p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-left flex items-center justify-between gap-3 shadow-lg transition"
                      >
                        <div>
                          <p className="text-sm font-black">1. Pagar Cobrança / Tap NFC</p>
                          <p className="text-[11px] text-emerald-100/90 mt-0.5">
                            Aproxime para receber popup de PIN ou digite o Código 4D do caixa/amigo.
                          </p>
                        </div>
                        <ArrowUpRight className="w-5 h-5 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openSmartNfcModal({
                            tab: 'charge',
                            prefillAmountMT: payAmountStr !== '0' ? payAmountStr : undefined,
                            prefillPurpose: payPurpose,
                          })
                        }
                        className="w-full p-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-amber-400/30 text-white text-left flex items-center justify-between gap-3 transition"
                      >
                        <div>
                          <p className="text-sm font-black text-amber-300">
                            2. Cobrar {Number(payAmountStr || '0').toLocaleString('pt-MZ')} MT por NFC
                          </p>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            Crie uma cobrança de valor fixo (C2C, Agente ou Loja) para a outra pessoa aprovar com PIN.
                          </p>
                        </div>
                        <Wifi className="w-5 h-5 text-amber-300 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openSmartNfcModal({
                            tab: 'receive',
                            prefillPurpose: payPurpose,
                          })
                        }
                        className="w-full p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-left flex items-center justify-between gap-3 transition"
                      >
                        <div>
                          <p className="text-xs font-extrabold">3. Receber Valor Aberto por NFC</p>
                          <p className="text-[11px] text-slate-400">
                            Gere um código Tap 4D descartável para quem envia escolher o valor.
                          </p>
                        </div>
                        <ArrowDownLeft className="w-4 h-4 text-emerald-400 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== MODE 2: RECEBER (QR DINÂMICO 120s PURO — SEPARADO DO NFC) ==================== */}
          {mode === 'myqr' && (
            <div className="max-w-md mx-auto text-center space-y-5 animate-kesh-pop">
              <div className="kesh-voucher-ticket rounded-3xl p-6 sm:p-7 shadow-lg space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    {roleLabel(user?.role || 'CONSUMER')}
                  </div>

                  {/* Live 120s Countdown & Manual Refresh */}
                  <div className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-mono font-extrabold tabular-nums">
                      <Clock className="w-3 h-3 text-amber-600" />
                      {formatCountdownMMSS(dynamicQrSecondsLeft)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshDynamicQr()}
                      disabled={dynamicQrLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 text-slate-700 hover:text-emerald-700 text-[11px] font-extrabold transition disabled:opacity-50"
                      title="Renovar QR Dinâmico agora"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${dynamicQrLoading ? 'animate-spin text-emerald-600' : ''}`}
                      />
                      <span>Renovar</span>
                    </button>
                  </div>
                </div>

                {/* Visual 120s Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                      dynamicQrSecondsLeft <= 20 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(3, (dynamicQrSecondsLeft / 120) * 100))}%`,
                    }}
                  />
                </div>

                <div>
                  <h3 className="text-xl font-black text-slate-900">
                    {user?.full_name || user?.username}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Apresente este Código QR dinâmico (renovado a cada 2 minutos) para receber Kesh na hora
                  </p>
                </div>

                <div className="flex justify-center py-1">
                  <KeshQRCode value={myQrPayload} size={208} />
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                  <div className="text-left min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      O Meu ID Mãe para Receber
                    </span>
                    <span className="text-lg font-mono font-black text-emerald-700 tabular-nums">
                      {sellerDisplayCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(sellerDisplayCode, 'myqr')}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0"
                    title="Copiar ID Mãe"
                  >
                    {myQrCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{myQrCopied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                <a
                  href={whatsappReceiveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Partilhar no WhatsApp</span>
                </a>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 text-white px-4 py-3.5 text-left">
                <div>
                  <p className="text-xs font-extrabold">Prefere cobrar ou receber por aproximação?</p>
                  <p className="text-[11px] text-slate-400">
                    Abra o Smart NFC 1:1 para gerar uma cobrança rápida com código de 4 dígitos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSmartNfcModal({ tab: 'charge' })}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shrink-0 flex items-center gap-1.5 transition"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Smart NFC</span>
                </button>
              </div>
            </div>
          )}

          {/* ==================== MODE 3: RECEBER TOKEN 6D (COMERCIANTE) ==================== */}
          {mode === 'receive' && canSell && (
            <div className="space-y-6">
              {consumedBanner && (
                <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-kesh-pop">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-black text-emerald-900 tabular-nums">
                        Saldo Adicionado! +{formatMT(consumedBanner.amountCents)} MT
                      </p>
                      <p className="text-xs text-emerald-700">
                        Token <span className="font-mono tabular-nums">{consumedBanner.code}</span> •
                        Finalidade: <strong>{consumedBanner.purpose}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-emerald-600 block">
                      Novo Saldo da Loja
                    </span>
                    <span className="text-xl font-black text-emerald-900 tabular-nums">
                      {formatMT(consumedBanner.merchantBalanceCents)} MT
                    </span>
                  </div>
                </div>
              )}

              <form onSubmit={handleConsumeToken} className="flex flex-col sm:flex-row gap-3 max-w-xl">
                <input
                  type="text"
                  value={consumeInput}
                  onChange={(e) => setConsumeInput(e.target.value)}
                  placeholder="Digite o token de 6 dígitos (ex: 492817)"
                  className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 font-mono text-base tracking-widest tabular-nums"
                  required
                />
                <button
                  type="button"
                  onClick={() => setQrScannerOpen(true)}
                  className="px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <QrCode className="w-4 h-4 text-amber-300" />
                  <span>Ler QR</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md disabled:opacity-50 transition"
                >
                  {submitting ? 'A validar...' : 'Receber'}
                </button>
              </form>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-extrabold uppercase text-slate-500">
                    Últimos Recebimentos em Loja
                  </h3>
                  <button
                    onClick={loadRecent}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                {recentTokens.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">Nenhum token consumido recentemente.</p>
                ) : (
                  <div className="space-y-2">
                    {recentTokens.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-800">{t.purpose}</p>
                          <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                            Token: {t.formatted_code}
                          </p>
                        </div>
                        <span className="text-xs font-black text-emerald-600 tabular-nums">
                          +{formatMT(t.net_credited_cents || t.amount_cents)} MT
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== MODE 4: REVENDEDOR RECARREGAR CONTAS ==================== */}
          {mode === 'topup' && canSell && (
            <div className="space-y-5 max-w-xl">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Como revendedor autorizado, pode transferir saldo diretamente para{' '}
                <strong>Clientes</strong>, <strong>Outros Agentes</strong> ou{' '}
                <strong>Lojas/Comerciantes</strong>.
              </div>
              {topupReceipt && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 space-y-1 animate-kesh-pop tabular-nums">
                  <p className="font-black flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Recarga concluída!
                  </p>
                  <p>
                    Destino: <strong>{topupReceipt.recipient_name}</strong> (
                    {roleLabel(topupReceipt.recipient_role)}) —{' '}
                    {formatMozPhoneLocal(topupReceipt.recipient_phone)}
                  </p>
                  <p>
                    Valor: <strong>{formatMT(topupReceipt.amount_cents)} MT</strong> • Finalidade:{' '}
                    {topupReceipt.purpose}
                  </p>
                  <p>
                    Seu novo saldo:{' '}
                    <strong>{formatMT(topupReceipt.new_sender_balance_cents)} MT</strong>
                  </p>
                </div>
              )}
              <form onSubmit={handleMerchantTopup} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ID Mãe (6 dígitos), @username ou Telefone (9 dígitos)
                  </label>
                  <input
                    type="text"
                    value={recipIdent}
                    onChange={(e) => setRecipIdent(e.target.value)}
                    placeholder="Ex: 881920, @carlos ou 841234567"
                    className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valor (MT)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={topupAmountMT}
                      onChange={(e) => setTopupAmountMT(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm font-bold tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Finalidade</label>
                    <input
                      type="text"
                      value={topupPurpose}
                      onChange={(e) => setTopupPurpose(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 text-sm"
                      required
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-md disabled:opacity-50 flex items-center gap-2 transition"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'A transferir...' : 'Efetuar Recarga Direta'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* 4-Digit Security PIN Confirmation Modal for Code / QR Transfer */}
      <PinConfirmModal
        isOpen={pendingPinIntent !== null}
        title="Autorizar Transferência Kesh"
        recipient={pendingPinIntent?.recipientLabel || ''}
        amountCents={pendingPinIntent?.amountCents || 0}
        purpose={pendingPinIntent?.purpose || ''}
        pinType="SEND"
        token={token}
        onConfirmed={(verifiedPin) => {
          if (!pendingPinIntent) return;
          return executePayBySellerCode(
            pendingPinIntent.sellerCode,
            pendingPinIntent.amountCents,
            pendingPinIntent.purpose,
            pendingPinIntent.idempKey,
            verifiedPin
          );
        }}
        onClose={() => setPendingPinIntent(null)}
      />

      {/* Leitor Real de QR Code (Câmara + Imagem/Screenshot) */}
      <KeshQRScannerModal
        isOpen={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
};
