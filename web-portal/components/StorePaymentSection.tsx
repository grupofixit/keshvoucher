// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { PinConfirmModal } from './PinConfirmModal';
import { RecipientAutocompleteInput } from './RecipientAutocompleteInput';
import { NfcChargeTerminal } from './NfcChargeTerminal';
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

type PendingPinIntent =
  | {
      kind: 'CODE';
      sellerCode: string;
      recipientLabel: string;
      amountCents: number;
      purpose: string;
      idempKey: string;
    }
  | {
      kind: 'RADAR';
      receiver: ProximityReceiver;
      sessionId: string;
      amountCents: number;
      purpose: string;
      idempKey: string;
    }
  | {
      kind: 'SEND_OFFER';
      amountCents: number;
      purpose: string;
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

// Matriz SVG leve e nítida (zero dependências externas)
const MinimalQRCode: React.FC<{ payload: string; sizePx?: number }> = ({
  payload,
  sizePx = 176,
}) => {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inCorner = (rr: number, cc: number) => r >= rr && r < rr + 7 && c >= cc && c < cc + 7;
    return inCorner(0, 0) || inCorner(0, size - 7) || inCorner(size - 7, 0);
  };

  const finderFilled = (r: number, c: number) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    return lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
  };

  const cells: JSX.Element[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const dark = isFinder(r, c)
        ? finderFilled(r, c)
        : (((hash ^ (r * 31 + c * 17) ^ ((r * c) << 3)) >>> ((r + c) % 16)) & 1) === 1;
      if (dark) {
        cells.push(<rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#064e3b" />);
      }
    }
  }

  return (
    <svg
      viewBox={`-1 -1 ${size + 2} ${size + 2}`}
      style={{ width: sizePx, height: sizePx }}
      className="bg-white rounded-2xl p-2 border border-emerald-100 shadow-inner"
    >
      {cells}
    </svg>
  );
};

export const StorePaymentSection: React.FC = () => {
  const { user, token, balanceCents, refreshProfile } = useAuth();
  const canSell =
    user?.role === 'MERCHANT_ADMIN' ||
    user?.role === 'AGENT_POS' ||
    user?.role === 'SUPER_ADMIN';

  const [mode, setMode] = useState<'pay' | 'myqr' | 'receive' | 'topup'>('pay');
  const [payMethod, setPayMethod] = useState<'code' | 'token' | 'radar'>('code');

  // --- Cash App Numpad Shared Amount ---
  const [payAmountStr, setPayAmountStr] = useState('150');
  const [payPurpose, setPayPurpose] = useState('Compra rápida / Serviço');

  // --- Method A: Código da Loja / Agente / Vendedor Informal ---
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

  // --- Method C: Aproximação (Keshare Radar / Web NFC - ENVIAR) ---
  const [radarActive, setRadarActive] = useState(false);
  const [nfcSupported, setNfcSupported] = useState(false);
  const [nearbyReceivers, setNearbyReceivers] = useState<ProximityReceiver[]>([]);
  const [radarLoading, setRadarLoading] = useState(false);
  const [sendingToSessionId, setSendingToSessionId] = useState<string | null>(null);
  const [proximityReceipt, setProximityReceipt] = useState<{
    recipient_name: string;
    recipient_role?: string;
    amount_cents: number;
    purpose?: string;
    fingerprint?: string;
    new_sender_balance_cents?: number;
  } | null>(null);

  // --- My QR Dinâmico 120s + Aproximação (RECEBER) ---
  const [myQrCopied, setMyQrCopied] = useState(false);
  const [dynamicQrPayload, setDynamicQrPayload] = useState<string>('');
  const [dynamicQrSecondsLeft, setDynamicQrSecondsLeft] = useState<number>(120);
  const [dynamicQrLoading, setDynamicQrLoading] = useState<boolean>(false);

  const [receiveAmountStr, setReceiveAmountStr] = useState('');
  const [receivePurpose, setReceivePurpose] = useState('');
  const [receiveRadarActive, setReceiveRadarActive] = useState(false);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [receiveLoading, setReceiveLoading] = useState(false);
  const [receiveSession, setReceiveSession] = useState<ReceiveSession | null>(null);
  const [incomingSendOffers, setIncomingSendOffers] = useState<ProximityReceiver[]>([]);
  const [acceptingSendId, setAcceptingSendId] = useState<string | null>(null);

  // --- Send NFC Animated Scan Screen ---
  const [sendScanSession, setSendScanSession] = useState<ReceiveSession | null>(null);
  const [startingSendScan, setStartingSendScan] = useState(false);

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

  // Read sessionStorage prefill from Quick Send (Home / Contacts) or NFC shortcut on mount
  useEffect(() => {
    setNfcSupported(typeof window !== 'undefined' && 'NDEFReader' in window);
    try {
      const prefillRecipient = sessionStorage.getItem('kesh_prefill_recipient');
      if (prefillRecipient && prefillRecipient.trim()) {
        setMode('pay');
        setPayMethod('code');
        setSellerCode(prefillRecipient.trim());
        setSellerInfo(null);
        sessionStorage.removeItem('kesh_prefill_recipient');
      }
      const prefillMethod = sessionStorage.getItem('kesh_prefill_pay_method');
      if (prefillMethod === 'radar') {
        setMode('pay');
        setPayMethod('radar');
        setRadarActive(true);
        sessionStorage.removeItem('kesh_prefill_pay_method');
      } else if (prefillMethod === 'receive_nfc') {
        setMode('myqr');
        setReceiveModalOpen(true);
        sessionStorage.removeItem('kesh_prefill_pay_method');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Restaurar sessão NFC RECEIVE ativa se existir no backend
  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE_URL}/api/v1/proximity/receive/active`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (data?.session && data.session.status === 'WAITING') {
          setReceiveSession(data.session);
          setReceiveRadarActive(true);
        }
      })
      .catch(() => {});
  }, [token]);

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

  // Polling ao vivo para recetores próximos (Pagar -> Aproximar, pausado quando document.hidden)
  const loadNearbyReceivers = useCallback(async () => {
    if (!token) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      setRadarLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/receivers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list: ProximityReceiver[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.receivers)
          ? data.receivers
          : Array.isArray(data?.sessions)
          ? data.sessions
          : [];
        setNearbyReceivers(list);
      }
    } catch {
      // Ignore transient network hiccup
    } finally {
      setRadarLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const isRadarLive = radarActive && payMethod === 'radar' && mode === 'pay' && Boolean(token);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kesh:nfc-radar-active', { detail: isRadarLive }));
    }
    if (!isRadarLive) return;
    void loadNearbyReceivers();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadNearbyReceivers();
    }, 2500);
    return () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('kesh:nfc-radar-active', { detail: false }));
      }
      clearInterval(timer);
    };
  }, [radarActive, payMethod, mode, token, loadNearbyReceivers]);

  // Polling ao vivo da sessão de receção por aproximação (Meu QR -> Receber, pausado quando document.hidden)
  useEffect(() => {
    const sid = receiveSession?.id || receiveSession?.session_id;
    if (!receiveRadarActive || !sid || receiveSession?.status === 'COMPLETED' || !token) return;
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sid)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (res.ok) {
          const updated: ReceiveSession = await res.json();
          setReceiveSession(updated);
          if (updated.status === 'COMPLETED') {
            refreshProfile();
          } else if (updated.status === 'EXPIRED' || updated.status === 'CANCELLED') {
            setReceiveRadarActive(false);
          }
        }
      } catch {
        // Ignore transient network hiccup
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [receiveRadarActive, receiveSession, token, refreshProfile]);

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
    const clean = sellerCode.trim();
    if (!clean) return;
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
      if (!res.ok) throw new Error(data.error || 'Loja/vendedor não encontrado.');
      setSellerInfo(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao procurar código.');
    } finally {
      setLookupLoading(false);
    }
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

  const executeSendProximity = async (
    receiver: ProximityReceiver,
    sid: string,
    amountCents: number,
    purpose: string,
    idempKey: string,
    pinValue?: string
  ) => {
    setSendingToSessionId(sid);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': idempKey,
        },
        body: JSON.stringify({
          receiver_session_id: sid,
          amount_cents: amountCents,
          purpose,
          pin: pinValue || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar por aproximação.');

      setPendingPinIntent(null);
      setProximityReceipt({
        recipient_name: data.recipient_name || data.receiver_name || receiver.display_name,
        recipient_role: data.recipient_role || receiver.role,
        amount_cents: data.amount_cents ?? amountCents,
        purpose: data.purpose || purpose,
        fingerprint: data.fingerprint || data.tx_fingerprint || '',
        new_sender_balance_cents: data.new_sender_balance_cents ?? data.sender_balance_cents,
      });
      void loadNearbyReceivers();
      refreshProfile();
    } catch (err: unknown) {
      setPendingPinIntent(null);
      setErrorMsg(err instanceof Error ? err.message : 'Falha no envio por aproximação.');
    } finally {
      setSendingToSessionId(null);
    }
  };

  const handleSendProximity = async (receiver: ProximityReceiver) => {
    const sid = receiver.session_id || receiver.id;
    if (!sid) return;
    setErrorMsg(null);
    setProximityReceipt(null);
    const numpadAmountCents = parseMTToCents(payAmountStr);
    const suggested =
      receiver.expected_amount_cents ??
      receiver.suggested_amount_cents ??
      receiver.amount_cents ??
      0;
    const amountCents = numpadAmountCents > 0 ? numpadAmountCents : suggested;
    if (!amountCents || amountCents <= 0) {
      setErrorMsg('Escolha um valor superior a 0 MT no teclado antes de enviar.');
      return;
    }

    const purpose = payPurpose || receiver.purpose || 'Pagamento por Aproximação';
    const idempKey = generateIdempotencyKey('proxsend');
    const requireNfcPin =
      typeof pinPolicy?.require_pin_nfc === 'boolean'
        ? pinPolicy.require_pin_nfc
        : Boolean(pinPolicy?.require_pin_on_tap);

    if (amountCents > 150000 || requireNfcPin) {
      setPendingPinIntent({
        kind: 'RADAR',
        receiver,
        sessionId: sid,
        amountCents,
        purpose,
        idempKey,
      });
      return;
    }

    await executeSendProximity(receiver, sid, amountCents, purpose, idempKey);
  };

  const executeStartSendScan = async (amountCents: number, purpose: string, pinValue?: string) => {
    if (!token) return;
    setErrorMsg(null);
    setProximityReceipt(null);
    setStartingSendScan(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/send-offer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount_cents: amountCents,
          purpose: purpose.trim() || 'Pagamento por aproximação Kesh',
          pin: pinValue || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível iniciar o envio por NFC.');
      setPendingPinIntent(null);
      setSendScanSession(data);
      setRadarActive(true);
    } catch (err: unknown) {
      setPendingPinIntent(null);
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao iniciar envio NFC.');
    } finally {
      setStartingSendScan(false);
    }
  };

  const handleStartSendScan = () => {
    setErrorMsg(null);
    const amountCents = parseMTToCents(payAmountStr);
    if (!amountCents || amountCents <= 0) {
      setErrorMsg('Digite um valor superior a 0 MT antes de enviar por NFC.');
      return;
    }
    if (amountCents > balanceCents) {
      setErrorMsg('Saldo disponível insuficiente na carteira.');
      return;
    }
    const purpose = payPurpose.trim() || 'Pagamento por aproximação Kesh';
    const needsPin = amountCents > 150000 || Boolean(pinPolicy?.require_pin_nfc);
    if (needsPin) {
      setPendingPinIntent({ kind: 'SEND_OFFER', amountCents, purpose });
      return;
    }
    void executeStartSendScan(amountCents, purpose);
  };

  const handleCancelSendScan = async () => {
    const sid = sendScanSession?.id;
    setSendScanSession(null);
    if (sid && token) {
      await fetch(`${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sid)}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const handleAcceptSendOffer = async (offer: ProximityReceiver) => {
    const sid = offer.id || offer.session_id || '';
    if (!sid || !token) return;
    setAcceptingSendId(sid);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/accept-send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Idempotency-Key': generateIdempotencyKey('pxacc'),
        },
        body: JSON.stringify({ send_session_id: sid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível aceitar o pagamento NFC.');
      setIncomingSendOffers((prev) => prev.filter((o) => (o.id || o.session_id) !== sid));
      setReceiveSession({
        id: sid,
        status: 'COMPLETED',
        received_amount_cents: data.amount_cents ?? offer.amount_cents ?? 0,
        sender_name: data.sender_name || offer.display_name,
        fingerprint: data.fingerprint || '',
      });
      setReceiveModalOpen(true);
      refreshProfile();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao receber pagamento NFC.');
    } finally {
      setAcceptingSendId(null);
    }
  };

  // Auto-iniciar escuta NFC e polling de ofertas SEND quando abre Receber (QR / NFC)
  useEffect(() => {
    if (mode !== 'myqr' || !token) return;
    let active = true;
    const ensureListening = async () => {
      if (!receiveRadarActive && !receiveSession) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/v1/proximity/receive`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ amount_cents: 0, purpose: 'Recebimento por Aproximação' }),
          });
          if (res.ok && active) {
            const data = await res.json();
            setReceiveSession(data.session || data);
            setReceiveRadarActive(true);
          }
        } catch {
          // ignore
        }
      }
    };
    const fetchSenders = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/proximity/senders`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          const data = await res.json();
          setIncomingSendOffers(Array.isArray(data) ? data : data.senders || []);
        }
      } catch {
        // ignore
      }
    };
    void ensureListening();
    void fetchSenders();
    const timer = setInterval(fetchSenders, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [mode, token]);

  // Polling da tela de scan animado de envio (sendScanSession)
  useEffect(() => {
    if (!sendScanSession?.id || sendScanSession.status !== 'WAITING' || !token) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sendScanSession.id!)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'COMPLETED') {
            setSendScanSession(data);
            refreshProfile();
          }
        }
      } catch {
        // ignore
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [sendScanSession?.id, sendScanSession?.status, token, refreshProfile]);

  const handleToggleReceiveRadar = async () => {
    setErrorMsg(null);
    if (receiveRadarActive && receiveSession?.status !== 'COMPLETED') {
      const sid = receiveSession?.id;
      setReceiveRadarActive(false);
      setReceiveModalOpen(false);
      setReceiveSession(null);
      if (sid && token) {
        await fetch(`${API_BASE_URL}/api/v1/proximity/sessions/${encodeURIComponent(sid)}/cancel`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
      return;
    }
    setReceiveLoading(true);
    setReceiveSession(null);
    try {
      const expectedCents = receiveAmountStr.trim() ? parseMTToCents(receiveAmountStr) : 0;
      const res = await fetch(`${API_BASE_URL}/api/v1/proximity/receive`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          expected_amount_cents: expectedCents,
          amount_cents: expectedCents,
          purpose: receivePurpose.trim() || 'Recebimento por Aproximação',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível ativar o radar de receção.');
      const session: ReceiveSession = data.session || data;
      setReceiveSession({
        ...session,
        status: session.status || 'WAITING',
      });
      setReceiveRadarActive(true);
      setReceiveModalOpen(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao ativar Aproximação (Receber).');
      setReceiveRadarActive(false);
    } finally {
      setReceiveLoading(false);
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
  const myQrPayload = dynamicQrPayload || `KESH_SELLER:${sellerDisplayCode}`;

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
      {/* Top Banner — Philosophy Reminder */}
      <div className="kesh-card-gradient rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center border border-white/20">
            <Sparkles className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">KeshPay • Rápido como Cash App</h2>
            <p className="text-xs text-emerald-100/90">
              Facilita a circulação de moeda em bancas, lojas e entre pessoas — complemento ao M-Pesa, e-Mola e mKesh.
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right bg-black/20 rounded-2xl px-4 py-2.5 border border-white/10">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 block">
            Saldo Disponível
          </span>
          <span className="text-2xl font-black text-white tabular-nums">
            {formatMT(balanceCents)} <span className="text-amber-300 text-sm">MT</span>
          </span>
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
            <span>Receber (QR / NFC)</span>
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

          {/* ==================== MODE 1: PAGAR (CASH APP STYLE) ==================== */}
          {mode === 'pay' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Left: Cash App Numpad */}
              <div className="bg-slate-50/70 rounded-3xl p-5 border border-slate-200/70 space-y-4">
                <div className="text-center py-3">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Montante a Enviar
                  </span>
                  <div className="text-5xl font-black text-slate-900 tracking-tight tabular-nums mt-1">
                    {Number(payAmountStr || '0').toLocaleString('pt-MZ')}
                    <span className="text-2xl text-emerald-600 ml-2">MT</span>
                  </div>
                </div>

                {/* Quick Amount Chips */}
                <div className="flex flex-wrap justify-center gap-2">
                  {[50, 100, 200, 500, 1000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => addQuickAmount(v)}
                      className="px-3 py-1 rounded-full bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-200 text-xs font-bold tabular-nums transition active:scale-95"
                    >
                      +{v}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPayAmountStr('0')}
                    className="px-3 py-1 rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-700 text-xs font-bold transition"
                  >
                    Limpar
                  </button>
                </div>

                {/* Clean Numpad */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => appendDigit(d)}
                      className="kesh-numpad-btn tabular-nums"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => appendDigit('00')}
                    className="kesh-numpad-btn text-sm tabular-nums"
                  >
                    00
                  </button>
                  <button
                    type="button"
                    onClick={() => appendDigit('0')}
                    className="kesh-numpad-btn tabular-nums"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={backspaceDigit}
                    className="kesh-numpad-btn flex items-center justify-center"
                  >
                    <Delete className="w-5 h-5 text-slate-600" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Finalidade (aparece no histórico)
                  </label>
                  <input
                    type="text"
                    value={payPurpose}
                    onChange={(e) => setPayPurpose(e.target.value)}
                    placeholder="Ex: Pão e leite, chapa, serviço..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {payMethod === 'radar' && (
                  <button
                    type="button"
                    onClick={handleStartSendScan}
                    disabled={startingSendScan || parseMTToCents(payAmountStr) <= 0}
                    className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
                  >
                    <Wifi className="w-4 h-4" />
                    <span>
                      {startingSendScan
                        ? 'A iniciar envio...'
                        : `Enviar ${payAmountStr || '0'} MT por NFC`}
                    </span>
                  </button>
                )}
              </div>

              {/* Right: Choose HOW to pay */}
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1.5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('code');
                      setErrorMsg(null);
                      setRadarActive(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold transition ${
                      payMethod === 'code'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Código / @user
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('token');
                      setErrorMsg(null);
                      setRadarActive(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold transition ${
                      payMethod === 'token'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    QR / Token 6D
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethod('radar');
                      setRadarActive(true);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                      payMethod === 'radar'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Wifi className="w-3.5 h-3.5" /> NFC / Aproximar
                  </button>
                </div>

                {/* Method A: Pay by Store/Agent/Informal Seller Code */}
                {payMethod === 'code' && (
                  <form onSubmit={handlePayBySellerCode} className="space-y-4">
                    {codeReceipt && (
                      <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 animate-kesh-pop space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-black text-emerald-900 flex items-center gap-2 tabular-nums">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            Pago na hora! {formatMT(codeReceipt.amount_cents)} MT
                          </p>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wide shadow-sm">
                            <ShieldCheck className="w-3 h-3" />
                            Handshake Verificado ✓
                          </span>
                        </div>
                        <p className="text-xs text-emerald-800">
                          Enviado para <strong>{codeReceipt.recipient_name}</strong> (
                          {roleLabel(codeReceipt.recipient_role)})
                        </p>
                        <p className="text-[11px] text-emerald-700 tabular-nums">
                          Finalidade: {codeReceipt.purpose} • Saldo restante:{' '}
                          <strong>{formatMT(codeReceipt.new_sender_balance_cents)} MT</strong>
                        </p>
                        {codeReceipt.fingerprint && (
                          <div className="pt-1">
                            <span className="inline-block font-mono text-[10px] bg-white/80 text-emerald-900 border border-emerald-200 px-2.5 py-1 rounded-lg break-all">
                              Fingerprint: {codeReceipt.fingerprint}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        ID Mãe (6 dígitos), @username ou Telefone (9 dígitos)
                      </label>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <RecipientAutocompleteInput
                            value={sellerCode}
                            onChange={(val) => {
                              setSellerCode(val);
                              setSellerInfo(null);
                            }}
                            token={token}
                            placeholder="Ex: @carlos, 881920 ou 841234567"
                            className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            required
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleLookupSeller}
                          disabled={lookupLoading}
                          className="px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 transition"
                          title="Verificar destinatário"
                        >
                          <Search className="w-4 h-4" />
                        </button>
                      </div>

                      <label className="mt-2.5 flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isPrivateTransfer}
                          onChange={(e) => setIsPrivateTransfer(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-slate-900">Pagamento Privado (Modo Oculto)</span>
                          <p className="text-[11px] text-slate-500">
                            O recetor vê o valor e a referência, mas os seus dados ficam ocultos na interface.
                          </p>
                        </div>
                      </label>
                    </div>

                    {sellerInfo && (
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center gap-3 animate-kesh-pop">
                        <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center">
                          {sellerInfo.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 flex items-center gap-1 truncate">
                            {sellerInfo.name}
                            <BadgeCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          </p>
                          <p className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                            {roleLabel(sellerInfo.role)} •{' '}
                            {formatKeshIdDigits(sellerInfo.kesh_id) !== '—'
                              ? `ID ${formatKeshIdDigits(sellerInfo.kesh_id)}`
                              : sellerInfo.phone_mask}
                          </p>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-black tabular-nums shadow-lg shadow-emerald-600/25 disabled:opacity-50 transition"
                    >
                      {submitting
                        ? 'A processar...'
                        : `Pagar ${Number(payAmountStr || '0').toLocaleString('pt-MZ')} MT`}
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
                        <MinimalQRCode payload={activeToken.qr_payload} />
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

                {/* Method C: Aproximação / Keshare Radar (Enviar) */}
                {payMethod === 'radar' && (
                  <div className="bg-slate-950 rounded-3xl p-6 text-center text-white space-y-5 relative overflow-hidden">
                    {proximityReceipt && (
                      <div className="p-4 rounded-2xl bg-emerald-500/15 border-2 border-emerald-400 text-left animate-kesh-pop space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-black text-emerald-300 flex items-center gap-1.5 tabular-nums">
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                            Enviado! {formatMT(proximityReceipt.amount_cents)} MT
                          </p>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase">
                            <ShieldCheck className="w-3 h-3" />
                            Handshake Verificado ✓
                          </span>
                        </div>
                        <p className="text-xs text-emerald-100">
                          Pago a <strong>{proximityReceipt.recipient_name}</strong>
                          {proximityReceipt.recipient_role
                            ? ` (${roleLabel(proximityReceipt.recipient_role)})`
                            : ''}
                        </p>
                        {typeof proximityReceipt.new_sender_balance_cents === 'number' && (
                          <p className="text-[11px] text-emerald-200/90 tabular-nums">
                            Novo saldo:{' '}
                            <strong>{formatMT(proximityReceipt.new_sender_balance_cents)} MT</strong>
                          </p>
                        )}
                        {proximityReceipt.fingerprint && (
                          <p className="font-mono text-[10px] bg-black/30 text-emerald-200 px-2.5 py-1 rounded-lg break-all">
                            Fingerprint: {proximityReceipt.fingerprint}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="relative flex items-center justify-center h-36">
                      {radarActive && (
                        <>
                          <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/70 animate-kesh-radar" />
                          <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/50 animate-kesh-radar-delay-1" />
                          <span className="absolute w-24 h-24 rounded-full border-2 border-amber-300/40 animate-kesh-radar-delay-2" />
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRadarActive((v) => !v);
                          if (radarActive) setNearbyReceivers([]);
                        }}
                        className={`relative z-10 w-24 h-24 rounded-full flex flex-col items-center justify-center shadow-2xl transition-all active:scale-95 ${
                          radarActive
                            ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/40'
                            : 'bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/40'
                        }`}
                      >
                        <Wifi className="w-8 h-8 mb-0.5" />
                        <span className="text-[10px] font-black uppercase">
                          {radarActive ? 'Ativo' : 'Ativar'}
                        </span>
                      </button>
                    </div>
                    <div>
                      <p className="text-sm font-extrabold">
                        {radarActive
                          ? 'Radar ativo — Recetores próximos'
                          : 'Keshare por Aproximação (Enviar)'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {nfcSupported
                          ? 'NFC disponível neste dispositivo. Escolha um recetor abaixo ou aproxime.'
                          : 'Peça ao vendedor para ativar "Receber por NFC" em Receber (QR / NFC).'}
                      </p>
                    </div>

                    {radarActive && (
                      <div className="text-left space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-bold px-1">
                          <span>Recetores Ativos ({nearbyReceivers.length})</span>
                          <span className="flex items-center gap-1">
                            <RefreshCw
                              className={`w-3 h-3 ${
                                radarLoading ? 'animate-spin text-emerald-400' : ''
                              }`}
                            />
                            3s
                          </span>
                        </div>
                        {nearbyReceivers.length === 0 ? (
                          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center text-xs text-slate-400">
                            A aguardar alguém próximo ativar o radar de receção...
                          </div>
                        ) : (
                          nearbyReceivers.map((r, idx) => {
                            const sid = r.session_id || r.id || `recv-${idx}`;
                            const suggested =
                              r.expected_amount_cents ??
                              r.suggested_amount_cents ??
                              r.amount_cents ??
                              0;
                            const isSending = sendingToSessionId === sid;
                            return (
                              <div
                                key={sid}
                                className="p-3.5 rounded-2xl bg-white/10 border border-emerald-400/25 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-extrabold text-white truncate">
                                    {r.display_name}
                                  </p>
                                  <p className="text-[11px] text-emerald-300 font-semibold truncate tabular-nums">
                                    {roleLabel(r.role)}
                                    {suggested > 0 ? ` • Sugerido: ${formatMT(suggested)} MT` : ''}
                                  </p>
                                  {r.purpose && (
                                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                      {r.purpose}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={isSending}
                                  onClick={() => handleSendProximity(r)}
                                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shrink-0 disabled:opacity-50 transition"
                                >
                                  {isSending ? 'A enviar...' : 'Enviar'}
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setPayMethod('code');
                        setRadarActive(false);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
                    >
                      Usar Código / @user
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tela Animada de Scan de Envio NFC */}
          {sendScanSession && (
            <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-2xl space-y-5 text-center">
                {sendScanSession.status === 'COMPLETED' ? (
                  <div className="space-y-3 animate-kesh-pop">
                    <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                    <h3 className="text-xl font-black text-emerald-300">
                      Envio NFC Concluído!
                    </h3>
                    <p className="text-3xl font-black text-white tabular-nums">
                      -{formatMT(sendScanSession.amount_cents || 0)}{' '}
                      <span className="text-base text-emerald-300">MT</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setSendScanSession(null)}
                      className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                    >
                      Concluir
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                      <Wifi className="w-3.5 h-3.5 animate-pulse" /> A Enviar por NFC
                    </div>
                    <p className="text-3xl font-black text-white tabular-nums">
                      {formatMT(sendScanSession.amount_cents || 0)}{' '}
                      <span className="text-base text-emerald-400">MT</span>
                    </p>
                    <p className="text-xs text-slate-300">
                      A procurar dispositivo para receber... O recetor também pode aceitar em <strong>Receber (QR / NFC)</strong>.
                    </p>

                    <div className="relative flex items-center justify-center h-36">
                      <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/70 animate-kesh-radar" />
                      <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/50 animate-kesh-radar-delay-1" />
                      <span className="absolute w-24 h-24 rounded-full border-2 border-amber-300/40 animate-kesh-radar-delay-2" />
                      <div className="relative z-10 w-20 h-20 rounded-full bg-emerald-500 text-slate-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-500/40">
                        <Send className="w-7 h-7" />
                        <span className="text-[9px] font-black uppercase mt-0.5">Scan</span>
                      </div>
                    </div>

                    {nearbyReceivers.length > 0 && (
                      <div className="space-y-2 text-left">
                        <p className="text-[10px] font-bold uppercase text-emerald-300">
                          Recetor detetado — toque para concluir:
                        </p>
                        {nearbyReceivers.map((r) => {
                          const rsid = r.id || r.session_id || '';
                          return (
                            <button
                              key={rsid}
                              type="button"
                              onClick={() => {
                                setSendScanSession(null);
                                void handleSendProximity(r);
                              }}
                              className="w-full p-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 flex items-center justify-between transition"
                            >
                              <span className="text-xs font-bold text-white">{r.display_name}</span>
                              <span className="px-3 py-1 rounded-xl bg-emerald-500 text-slate-950 text-[11px] font-black">
                                Enviar Agora
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCancelSendScan}
                      className="w-full py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black flex items-center justify-center gap-2 transition"
                    >
                      <XCircle className="w-4 h-4" />
                      Cancelar Envio
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tela Dedicada de Espera / Confirmação NFC (Receção) */}
          {(receiveModalOpen || receiveSession?.status === 'COMPLETED') && (
            <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-2xl space-y-5 text-center">
                {receiveSession?.status === 'COMPLETED' ? (
                  <div className="space-y-3 animate-kesh-pop">
                    <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
                    <h3 className="text-xl font-black text-emerald-300">
                      Pagamento NFC Recebido!
                    </h3>
                    <p className="text-3xl font-black text-white tabular-nums">
                      +
                      {formatMT(
                        receiveSession.received_amount_cents ??
                          receiveSession.amount_cents ??
                          receiveSession.expected_amount_cents ??
                          0
                      )}{' '}
                      <span className="text-base text-emerald-300">MT</span>
                    </p>
                    {receiveSession.sender_name && (
                      <p className="text-sm text-emerald-100">
                        De: <strong>{receiveSession.sender_name}</strong>
                      </p>
                    )}
                    {(receiveSession.fingerprint || receiveSession.tx_fingerprint) && (
                      <p className="font-mono text-[11px] bg-black/40 text-emerald-200 px-3 py-1.5 rounded-xl break-all">
                        {receiveSession.fingerprint || receiveSession.tx_fingerprint}
                      </p>
                    )}
                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReceiveSession(null);
                          setReceiveRadarActive(false);
                        }}
                        className="flex-1 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
                      >
                        Fechar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReceiveSession(null);
                          void handleToggleReceiveRadar();
                        }}
                        className="flex-1 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                      >
                        Nova Receção
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                      <Wifi className="w-3.5 h-3.5 animate-pulse" /> Aguardar Pagamento NFC
                    </div>
                    <h3 className="text-lg font-black">
                      O seu dispositivo está visível no radar
                    </h3>
                    {receiveSession?.session_code && (
                      <p className="font-mono text-2xl font-black tracking-widest text-emerald-400">
                        {receiveSession.session_code}
                      </p>
                    )}
                    {(receiveSession?.amount_cents || receiveSession?.expected_amount_cents) ? (
                      <p className="text-sm font-bold text-slate-200 tabular-nums">
                        Valor esperado:{' '}
                        {formatMT(
                          receiveSession.amount_cents || receiveSession.expected_amount_cents || 0
                        )}{' '}
                        MT
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">
                        O emissor pode definir o valor ao selecionar a sua conta em Enviar → NFC.
                      </p>
                    )}

                    <div className="relative flex items-center justify-center h-36">
                      <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/70 animate-kesh-radar" />
                      <span className="absolute w-24 h-24 rounded-full border-2 border-emerald-400/50 animate-kesh-radar-delay-1" />
                      <span className="absolute w-24 h-24 rounded-full border-2 border-amber-300/40 animate-kesh-radar-delay-2" />
                      <div className="relative z-10 w-20 h-20 rounded-full bg-emerald-500 text-slate-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-500/40">
                        <Wifi className="w-8 h-8" />
                        <span className="text-[10px] font-black uppercase">Visível</span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      Sessão ativa por 3 minutos • Atualização automática
                    </p>

                    <button
                      type="button"
                      onClick={handleToggleReceiveRadar}
                      className="w-full py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 text-xs font-black flex items-center justify-center gap-2 transition"
                    >
                      <XCircle className="w-4 h-4" />
                      Cancelar e Voltar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== MODE 2: RECEBER (QR DINÂMICO 120s + RADAR NFC BIDIRECIONAL) ==================== */}
          {mode === 'myqr' && (
            <div className="max-w-md mx-auto text-center space-y-5 animate-kesh-pop">
              {(user?.role === 'AGENT_POS' ||
                user?.role === 'MERCHANT_ADMIN' ||
                user?.role === 'SUPER_ADMIN') && <NfcChargeTerminal />}
              <div className="kesh-voucher-ticket rounded-3xl p-7 shadow-lg space-y-4">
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
                      <span>Renovar QR</span>
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-black text-slate-900">
                    {user?.full_name || user?.username}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    QR Dinâmico renovado a cada 2 minutos para receber Kesh na hora
                  </p>
                </div>

                <div className="flex justify-center animate-kesh-float">
                  <MinimalQRCode payload={myQrPayload} sizePx={200} />
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 flex items-center justify-between">
                  <div className="text-left">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Seu ID Mãe para Receber
                    </span>
                    <span className="text-lg font-mono font-black text-emerald-700 tabular-nums">
                      {sellerDisplayCode}
                    </span>
                  </div>
                  <button
                    onClick={() => copyText(sellerDisplayCode, 'myqr')}
                    className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition"
                    title="Copiar código"
                  >
                    {myQrCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <a
                  href={whatsappReceiveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md transition"
                >
                  <Share2 className="w-4 h-4" />
                  Partilhar Meu Código no WhatsApp
                </a>
              </div>

              {/* Aproximação (Receber) — Radar Bidirecional (100% preservado e proeminente) */}
              <div className="bg-slate-950 text-white rounded-3xl p-6 shadow-xl border border-emerald-500/25 space-y-4">
                <div className="text-center space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                    <Wifi className="w-3 h-3" /> Radar de Receção
                  </span>
                  <h4 className="text-base font-black">Receber por NFC</h4>
                  <p className="text-[11px] text-slate-400">
                    C2C, C2B, B2C e B2B: clientes, agentes e lojas podem transferir ou depositar em &ldquo;Enviar → NFC / Aproximar&rdquo;.
                  </p>
                </div>

                {receiveSession?.status === 'COMPLETED' ? (
                  <div className="p-5 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 text-center space-y-2 animate-kesh-pop">
                    <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                    <p className="text-base font-black text-emerald-300">
                      Recebeste Pagamento por Aproximação!
                    </p>
                    <p className="text-2xl font-black text-white tabular-nums">
                      +
                      {formatMT(
                        receiveSession.received_amount_cents ??
                          receiveSession.amount_cents ??
                          receiveSession.expected_amount_cents ??
                          0
                      )}{' '}
                      <span className="text-sm text-emerald-300">MT</span>
                    </p>
                    {receiveSession.sender_name && (
                      <p className="text-xs text-emerald-100">
                        De: <strong>{receiveSession.sender_name}</strong>
                      </p>
                    )}
                    {(receiveSession.fingerprint || receiveSession.tx_fingerprint) && (
                      <p className="font-mono text-[10px] bg-black/30 text-emerald-200 px-2.5 py-1 rounded-lg break-all">
                        Fingerprint: {receiveSession.fingerprint || receiveSession.tx_fingerprint}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReceiveSession(null);
                        setReceiveRadarActive(false);
                      }}
                      className="mt-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                    >
                      Ativar Nova Receção
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Valor Esperado (MT, opcional)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={receiveAmountStr}
                          onChange={(e) => setReceiveAmountStr(e.target.value)}
                          placeholder="Ex: 150"
                          disabled={receiveRadarActive}
                          className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white tabular-nums placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Motivo (opcional)
                        </label>
                        <input
                          type="text"
                          value={receivePurpose}
                          onChange={(e) => setReceivePurpose(e.target.value)}
                          placeholder="Ex: Banca / Serviço"
                          disabled={receiveRadarActive}
                          className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                        />
                      </div>
                    </div>

                    {receiveRadarActive && (
                      <div className="relative flex items-center justify-center h-28">
                        <span className="absolute w-20 h-20 rounded-full border-2 border-emerald-400/70 animate-kesh-radar" />
                        <span className="absolute w-20 h-20 rounded-full border-2 border-emerald-400/50 animate-kesh-radar-delay-1" />
                        <span className="absolute w-20 h-20 rounded-full border-2 border-amber-300/40 animate-kesh-radar-delay-2" />
                        <div className="relative z-10 w-16 h-16 rounded-full bg-emerald-500 text-slate-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-500/40">
                          <Wifi className="w-6 h-6" />
                          <span className="text-[9px] font-black uppercase">Visível</span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setReceiveModalOpen(true)}
                      className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-300 text-xs font-bold transition"
                    >
                      Abrir Tela de Espera NFC
                    </button>

                    {incomingSendOffers.length > 0 && (
                      <div className="space-y-2 text-left">
                        <p className="text-[11px] font-black uppercase text-emerald-300">
                          Pagamentos a chegar agora:
                        </p>
                        {incomingSendOffers.map((offer) => {
                          const oid = offer.id || offer.session_id || '';
                          return (
                            <div
                              key={oid}
                              className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">
                                  {offer.display_name}
                                </p>
                                <p className="text-[11px] text-emerald-200 font-black tabular-nums">
                                  +{formatMT(offer.amount_cents || 0)} MT
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={acceptingSendId === oid}
                                onClick={() => void handleAcceptSendOffer(offer)}
                                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shrink-0 transition disabled:opacity-50"
                              >
                                {acceptingSendId === oid ? 'A receber...' : 'Receber'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleToggleReceiveRadar}
                      disabled={receiveLoading}
                      className={`w-full py-3.5 rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50 ${
                        receiveRadarActive
                          ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25'
                      }`}
                    >
                      <Wifi className="w-4 h-4" />
                      {receiveLoading
                        ? 'A ligar radar...'
                        : receiveRadarActive
                        ? 'Visível para Receber (Toque para parar)'
                        : 'Receber por NFC'}
                    </button>
                  </>
                )}
              </div>

              <p className="text-[11px] text-slate-400">
                Ideal para vendedores informais, bancas, chapas, mercados e recebimentos pessoais sem taxas de levantamento.
              </p>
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

              <form onSubmit={handleConsumeToken} className="flex flex-col sm:flex-row gap-3 max-w-lg">
                <input
                  type="text"
                  value={consumeInput}
                  onChange={(e) => setConsumeInput(e.target.value)}
                  placeholder="Digite o token de 6 dígitos (ex: 492817)"
                  className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 font-mono text-base tracking-widest tabular-nums"
                  required
                />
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

      {/* 4-Digit Security PIN Confirmation Modal for Code Transfer & NFC Proximity Send */}
      <PinConfirmModal
        isOpen={pendingPinIntent !== null}
        title={
          pendingPinIntent?.kind === 'CODE'
            ? 'Autorizar Transferência Kesh'
            : 'Autorizar Envio por NFC'
        }
        recipient={
          pendingPinIntent?.kind === 'RADAR'
            ? pendingPinIntent.receiver.display_name
            : pendingPinIntent?.kind === 'SEND_OFFER'
            ? 'Envio por Aproximação (NFC)'
            : pendingPinIntent?.recipientLabel || ''
        }
        amountCents={pendingPinIntent?.amountCents || 0}
        purpose={pendingPinIntent?.purpose || ''}
        pinType="SEND"
        token={token}
        onConfirmed={(verifiedPin) => {
          if (!pendingPinIntent) return;
          if (pendingPinIntent.kind === 'CODE') {
            return executePayBySellerCode(
              pendingPinIntent.sellerCode,
              pendingPinIntent.amountCents,
              pendingPinIntent.purpose,
              pendingPinIntent.idempKey,
              verifiedPin
            );
          }
          if (pendingPinIntent.kind === 'SEND_OFFER') {
            return executeStartSendScan(
              pendingPinIntent.amountCents,
              pendingPinIntent.purpose,
              verifiedPin
            );
          }
          return executeSendProximity(
            pendingPinIntent.receiver,
            pendingPinIntent.sessionId,
            pendingPinIntent.amountCents,
            pendingPinIntent.purpose,
            pendingPinIntent.idempKey,
            verifiedPin
          );
        }}
        onClose={() => setPendingPinIntent(null)}
      />
    </div>
  );
};
