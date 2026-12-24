// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { API_BASE_URL, formatMT, maskFullName } from '../../../lib/api';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Fingerprint,
  Printer,
  Share2,
  Download,
  FileText,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface TransactionDetail {
  id: string;
  tx_type?: string;
  direction?: 'CREDIT' | 'DEBIT' | 'IN' | 'OUT' | string;
  amount_cents: number;
  fee_cents?: number;
  counterparty?: string;
  counterparty_name?: string;
  counterparty_role?: string;
  purpose?: string;
  channel?: string;
  location_hint?: string;
  fingerprint?: string;
  tx_fingerprint?: string;
  created_at: string;
  // Fallback fields when opened from a non-ledger notification
  notification_title?: string;
  notification_message?: string;
  notification_category?: string;
}

function getReadableCategory(raw?: string): string {
  const cat = (raw || '').toUpperCase();
  if (cat === 'CARD_APPROVAL' || cat === 'CARD_PAYMENT_APPROVED') return 'Pagamento a Cartão';
  if (cat.includes('CARD')) return 'Cartão Virtual';
  if (cat.includes('PROXIMITY') || cat.includes('NFC')) return 'NFC / Aproximação';
  if (cat.includes('HANDSHAKE')) return 'Transferência';
  if (cat.includes('CREDIT') || cat.includes('DEPOSIT') || cat.includes('TOPUP')) return 'Entrada';
  if (cat.includes('DEBIT') || cat.includes('CASHOUT')) return 'Saída';
  if (cat.includes('KYC') || cat.includes('VERIF')) return 'Segurança & KYC';
  return 'Transação Kesh';
}

function formatCounterpartyDisplay(name?: string, role?: string): string {
  const cleanName = (name || '').trim();
  if (!cleanName) return 'Conta Kesh';
  const normRole = (role || '').toUpperCase();
  const isEstablishment =
    normRole === 'MERCHANT' ||
    normRole === 'MERCHANT_ADMIN' ||
    normRole === 'AGENT' ||
    normRole === 'AGENT_POS' ||
    normRole === 'SYSTEM_ESCROW' ||
    normRole === 'SYSTEM_REVENUE' ||
    normRole === 'PROMO_ISSUER' ||
    normRole === 'SUPER_ADMIN' ||
    normRole === 'BUSINESS' ||
    normRole === 'VERIFIED_BUSINESS' ||
    normRole === 'ENTERPRISE';

  if (isEstablishment) {
    return cleanName;
  }
  return maskFullName(cleanName);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 4 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

export default function TransactionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  const [tx, setTx] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    if (!rawId) return;

    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        // 1. Check sessionStorage cache first (instant render when coming from notification click)
        let cached: TransactionDetail | null = null;
        try {
          const stored = sessionStorage.getItem(`kesh_tx_view_${rawId}`);
          if (stored) {
            cached = JSON.parse(stored);
            setTx(cached);
          }
        } catch {
          // ignore storage error
        }

        const token = typeof window !== 'undefined' ? localStorage.getItem('kesh_access_token') : null;
        if (!token) {
          if (!cached) setError('Inicie sessão para ver os detalhes desta transação.');
          setLoading(false);
          return;
        }

        // If this is a pure notification view (no ledger tx id), stop here
        if (rawId.startsWith('notif-')) {
          if (!cached) setError('Notificação não encontrada.');
          setLoading(false);
          return;
        }

        // 2. Fetch fresh detailed transactions list to locate this exact ID
        const res = await fetch(`${API_BASE_URL}/api/v1/wallet/transactions/detailed?limit=50`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const list: any[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.transactions)
            ? data.transactions
            : [];
          const found = list.find((item) => item.id === rawId);
          if (found) {
            setTx((prev) => ({
              ...prev,
              ...found,
            }));
          } else if (!cached) {
            setError('Transação não encontrada no seu histórico.');
          }
        }
      } catch {
        setError('Erro ao carregar os detalhes da transação.');
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, [rawId]);

  const txRef = tx?.fingerprint || tx?.tx_fingerprint || tx?.id || '';

  const handleCopyFingerprint = async () => {
    if (!txRef) return;
    await navigator.clipboard.writeText(txRef);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  };

  const dir = (tx?.direction || '').toUpperCase();
  const isIncoming = dir === 'CREDIT' || dir === 'IN';
  const rawCounterparty = tx?.counterparty || tx?.counterparty_name || '';
  const isPrivateSender =
    (tx?.counterparty_role || '').toUpperCase() === 'PRIVATE' ||
    rawCounterparty === 'Pagamento Privado';
  const counterpartyDisplay = isPrivateSender
    ? 'Pagamento Privado (Emissor Oculto)'
    : formatCounterpartyDisplay(rawCounterparty, tx?.counterparty_role);

  const senderLabel = isIncoming ? counterpartyDisplay : 'Eu';
  const receiverLabel = isIncoming ? 'Eu' : counterpartyDisplay;

  const handleDownloadReceiptPng = () => {
    if (!tx || typeof document === 'undefined') return;
    setDownloadingPng(true);

    try {
      const scale = 2;
      const width = 560;

      const rows: { label: string; value: string; mono?: boolean; highlight?: boolean }[] = [];
      if (tx.amount_cents > 0) {
        rows.push({ label: 'Emissor', value: senderLabel });
        rows.push({ label: 'Recetor', value: receiverLabel });
      } else {
        rows.push({ label: 'Emissor', value: 'KeshVoucher' });
        rows.push({ label: 'Recetor', value: 'Eu' });
      }
      rows.push({
        label: 'Motivo',
        value: tx.purpose || tx.notification_title || 'Transação Kesh',
      });
      if (typeof tx.fee_cents === 'number' && tx.fee_cents > 0) {
        rows.push({ label: 'Taxa', value: `${formatMT(tx.fee_cents)} MT`, mono: true });
      }
      rows.push({ label: 'Canal', value: tx.channel || 'KeshVoucher' });
      rows.push({
        label: 'Data/Hora',
        value: new Date(tx.created_at).toLocaleString('pt-MZ'),
        mono: true,
      });
      rows.push({
        label: 'Referência',
        value: txRef || tx.id,
        mono: true,
        highlight: true,
      });

      const cardMargin = 28;
      const cardX = cardMargin;
      const cardY = 28;
      const cardW = width - cardMargin * 2;
      const headerHeight = 190;
      const rowHeight = 46;
      const detailsPaddingY = 18;
      const footerHeight = 52;
      const cardH = headerHeight + detailsPaddingY * 2 + rows.length * rowHeight + footerHeight;
      const height = cardY + cardH + 28;

      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);

      // Outer background
      ctx.fillStyle = '#f1f5f3';
      ctx.fillRect(0, 0, width, height);

      // Subtle card shadow
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      // Clip inside card for clean rounded header/footer
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.clip();

      // Top emerald accent bar
      const topGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
      topGrad.addColorStop(0, '#059669');
      topGrad.addColorStop(1, '#10b981');
      ctx.fillStyle = topGrad;
      ctx.fillRect(cardX, cardY, cardW, 6);

      // Brand Header ("K" badge + KeshVoucher Comprovativo)
      const centerX = width / 2;
      const badgeSize = 38;
      const brandY = cardY + 24;
      drawRoundedRect(ctx, centerX - 92, brandY, badgeSize, badgeSize, 11);
      ctx.fillStyle = '#059669';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('K', centerX - 92 + badgeSize / 2, brandY + badgeSize / 2 + 1);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 17px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText('KeshVoucher', centerX - 44, brandY + 13);

      ctx.fillStyle = '#64748b';
      ctx.font = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText('Comprovativo Oficial', centerX - 44, brandY + 29);

      // Category Pill
      const catText = getReadableCategory(tx.tx_type || tx.notification_category).toUpperCase();
      ctx.font = '700 10px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      const catWidth = ctx.measureText(catText).width + 26;
      const pillY = cardY + 76;
      drawRoundedRect(ctx, centerX - catWidth / 2, pillY, catWidth, 24, 12);
      ctx.fillStyle = '#ecfdf5';
      ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#047857';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(catText, centerX, pillY + 12.5);

      // Amount (+ / - Valor MT)
      const amountY = cardY + 142;
      if (tx.amount_cents > 0) {
        const amountStr = `${isIncoming ? '+' : '-'} ${formatMT(tx.amount_cents)} MT`;
        ctx.fillStyle = isIncoming ? '#047857' : '#0f172a';
        ctx.font = '900 34px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(amountStr, centerX, amountY);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 18px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          truncateTextToWidth(ctx, tx.notification_title || 'Comprovativo KeshVoucher', cardW - 56),
          centerX,
          amountY
        );
      }

      // Header divider
      const dividerY = cardY + headerHeight;
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cardX + 24, dividerY);
      ctx.lineTo(cardX + cardW - 24, dividerY);
      ctx.stroke();

      // Structured Rows
      const rowLeftX = cardX + 28;
      const rowRightX = cardX + cardW - 28;
      const maxValWidth = cardW - 185;

      rows.forEach((row, idx) => {
        const rowTop = dividerY + detailsPaddingY + idx * rowHeight;
        const midY = rowTop + rowHeight / 2;

        if (idx > 0) {
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rowLeftX, rowTop);
          ctx.lineTo(rowRightX, rowTop);
          ctx.stroke();
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#64748b';
        ctx.font = '500 13px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(row.label, rowLeftX, midY);

        ctx.textAlign = 'right';
        ctx.fillStyle = row.highlight ? '#047857' : '#0f172a';
        ctx.font = row.mono
          ? '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
          : '700 13px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
        const fitted = truncateTextToWidth(ctx, row.value, maxValWidth);
        ctx.fillText(fitted, rowRightX, midY);
      });

      // Footer bar
      const footerY = cardY + cardH - footerHeight;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cardX, footerY, cardW, footerHeight);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(
        'Grupo FixIT, Limitada • 1 Kesh = 1 MT',
        centerX,
        footerY + footerHeight / 2
      );

      ctx.restore();

      // Card border stroke
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();

      const safeFileId = (tx.id || rawId || 'comprovativo').replace(/[^a-zA-Z0-9_-]/g, '');
      const fileName = `recibo-kesh-${safeFileId}.png`;

      const triggerDownload = (href: string, revokeAfter: boolean) => {
        const link = document.createElement('a');
        link.href = href;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        if (revokeAfter) {
          window.setTimeout(() => URL.revokeObjectURL(href), 2000);
        }
      };

      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            triggerDownload(url, true);
          } else {
            triggerDownload(canvas.toDataURL('image/png'), false);
          }
          setDownloadingPng(false);
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'), false);
        setDownloadingPng(false);
      }
    } catch {
      setDownloadingPng(false);
    }
  };

  const whatsappText = tx
    ? encodeURIComponent(
        `Recibo KeshVoucher\nValor: ${isIncoming ? '+' : '-'} ${formatMT(tx.amount_cents || 0)} MT\nEmissor: ${senderLabel}\nRecetor: ${receiverLabel}\nMotivo: ${
          tx.purpose || tx.notification_title || 'Transação Kesh'
        }\nRef: ${txRef}`
      )
    : '';

  return (
    <div className="min-h-screen bg-[#f6f8f7] py-6 px-4 sm:py-10 sm:px-6 font-sans">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir
            </button>
            {tx && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadReceiptPng}
                  disabled={downloadingPng}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadingPng ? 'A gerar...' : 'Baixar PNG'}
                </button>
                <a
                  href={`https://wa.me/?text=${whatsappText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition"
                >
                  <Share2 className="w-3.5 h-3.5" /> Partilhar
                </a>
              </>
            )}
          </div>
        </div>

        {/* Main Receipt Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-900/5 overflow-hidden">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-500">A carregar resumo da transação...</p>
            </div>
          ) : error && !tx ? (
            <div className="py-14 px-6 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900">{error}</p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Ir ao Início
              </Link>
            </div>
          ) : tx ? (
            <>
              {/* Clean Receipt Header */}
              <div className="px-6 pt-7 pb-6 border-b border-slate-100 text-center space-y-3">
                <div
                  className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                    isIncoming
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/80'
                      : 'bg-slate-900 text-white'
                  }`}
                >
                  {isIncoming ? (
                    <ArrowDownLeft className="w-6 h-6" />
                  ) : (
                    <ArrowUpRight className="w-6 h-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70">
                    <CheckCircle2 className="w-3 h-3" />
                    {getReadableCategory(tx.tx_type || tx.notification_category)}
                  </span>

                  {tx.amount_cents > 0 ? (
                    <p
                      className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums pt-1 ${
                        isIncoming ? 'text-emerald-700' : 'text-slate-950'
                      }`}
                    >
                      {isIncoming ? '+' : '-'} {formatMT(tx.amount_cents)}{' '}
                      <span className="text-base font-bold text-emerald-700">MT</span>
                    </p>
                  ) : (
                    <h1 className="text-lg font-extrabold text-slate-900 pt-1">
                      {tx.notification_title || 'Notificação KeshVoucher'}
                    </h1>
                  )}
                </div>

                {tx.notification_message && (
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    {tx.notification_message}
                  </p>
                )}
              </div>

              {/* Structured Details Table */}
              <div className="px-6 py-5 divide-y divide-slate-100 text-xs sm:text-sm">
                {tx.amount_cents > 0 && (
                  <>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Emissor</span>
                      <span className="font-bold text-slate-900 text-right">{senderLabel}</span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Recetor</span>
                      <span className="font-bold text-slate-900 text-right">{receiverLabel}</span>
                    </div>
                  </>
                )}

                {(tx.purpose || tx.notification_title) && (
                  <div className="py-3 flex items-start justify-between gap-4">
                    <span className="text-slate-500 font-medium flex items-center gap-1.5 shrink-0">
                      <FileText className="w-3.5 h-3.5 text-slate-400" /> Motivo
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {tx.purpose || tx.notification_title}
                    </span>
                  </div>
                )}

                {typeof tx.fee_cents === 'number' && tx.fee_cents > 0 && (
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium">Taxa</span>
                    <span className="font-bold text-slate-700 tabular-nums">
                      {formatMT(tx.fee_cents)} MT
                    </span>
                  </div>
                )}

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium">Canal</span>
                  <span className="font-bold text-slate-800">{tx.channel || 'KeshVoucher'}</span>
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> Data / Hora
                  </span>
                  <span className="font-mono text-xs text-slate-700">
                    {new Date(tx.created_at).toLocaleString('pt-MZ')}
                  </span>
                </div>

                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-slate-400" /> Referência
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFingerprint}
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 hover:text-emerald-800 font-bold"
                  >
                    <span className="truncate max-w-[180px]">{txRef}</span>
                    {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-3.5 bg-slate-900 text-slate-300 text-[11px] flex items-center justify-between">
                <span>Grupo FixIT, Limitada • KeshVoucher</span>
                <span className="font-mono text-emerald-400">1 Kesh = 1 MT</span>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
