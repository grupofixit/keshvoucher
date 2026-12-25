// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { Camera, ImagePlus, X, AlertCircle, QrCode } from 'lucide-react';

export type ParsedKeshQrIntent =
  | { kind: 'PAY_RECIPIENT'; code: string; raw: string }
  | { kind: 'STORE_TOKEN_6D'; tokenCode: string; amountCents?: number; raw: string }
  | { kind: 'NFC_TAP'; tapCode: string; raw: string }
  | { kind: 'REDEEM_PIN'; pin: string; raw: string }
  | { kind: 'PAYMENT_LINK'; slug: string; url: string; raw: string };

/**
 * Interpreta qualquer QR Code do ecossistema KeshVoucher (URLs deep-link, KQR dinâmico 120s,
 * Token 6D de loja, Tap NFC 4D/KTP, KeshPin de oferta/talão ou @handle / ID Mãe).
 */
export function parseKeshQrPayload(rawInput: string): ParsedKeshQrIntent | null {
  const raw = (rawInput || '').trim();
  if (!raw) return null;

  // 1. URLs HTTP/HTTPS do portal KeshVoucher
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const payQr = u.searchParams.get('pay_qr');
      if (payQr) {
        return { kind: 'PAY_RECIPIENT', code: payQr.trim(), raw };
      }
      const tap = u.searchParams.get('tap');
      if (tap) {
        return { kind: 'NFC_TAP', tapCode: tap.trim(), raw };
      }
      const redeemPin = u.searchParams.get('redeem_pin') || u.searchParams.get('pin');
      if (redeemPin) {
        return { kind: 'REDEEM_PIN', pin: redeemPin.trim(), raw };
      }
      const consumeTok = u.searchParams.get('consume_token');
      if (consumeTok) {
        const amt = Number(u.searchParams.get('amount_cents') || 0);
        return {
          kind: 'STORE_TOKEN_6D',
          tokenCode: consumeTok.trim(),
          amountCents: amt > 0 ? amt : undefined,
          raw,
        };
      }
      const payMatch = u.pathname.match(/\/pay\/([^/?#]+)/i);
      if (payMatch?.[1]) {
        return { kind: 'PAYMENT_LINK', slug: payMatch[1], url: raw, raw };
      }
    } catch {
      // continuar para parsers de texto
    }
  }

  // 2. Tap NFC (kesh://tap/KTP-... ou KTP-...)
  if (/^kesh:\/\/tap\//i.test(raw)) {
    return { kind: 'NFC_TAP', tapCode: raw.replace(/^kesh:\/\/tap\//i, '').trim(), raw };
  }
  if (/^KTP-[A-Z0-9]+$/i.test(raw)) {
    return { kind: 'NFC_TAP', tapCode: raw.toUpperCase(), raw };
  }

  // 3. Token 6D de loja: KESH:123456:15000
  const storeMatch = raw.match(/^KESH:(\d{6})(?::(\d+))?$/i);
  if (storeMatch) {
    const cents = storeMatch[2] ? parseInt(storeMatch[2], 10) : undefined;
    return { kind: 'STORE_TOKEN_6D', tokenCode: storeMatch[1], amountCents: cents, raw };
  }

  // 4. QR Dinâmico 120s ou Código de Vendedor
  if (/^KESH_DYN:/i.test(raw) || /^KQR-/i.test(raw)) {
    return { kind: 'PAY_RECIPIENT', code: raw.replace(/^KESH_DYN:/i, '').trim(), raw };
  }
  if (/^KESH_SELLER:/i.test(raw)) {
    return { kind: 'PAY_RECIPIENT', code: raw.replace(/^KESH_SELLER:/i, '').trim(), raw };
  }

  // 5. KeshPin de 16 dígitos
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.length === 16 && /^[\d-\s]{16,22}$/.test(raw)) {
    return { kind: 'REDEEM_PIN', pin: digitsOnly, raw };
  }

  // 6. Código Tap 4D puro
  if (/^\d{4}$/.test(raw)) {
    return { kind: 'NFC_TAP', tapCode: raw, raw };
  }

  // 7. Fallback: @username, ID Mãe 6 dígitos ou KSH-...
  return { kind: 'PAY_RECIPIENT', code: raw, raw };
}

export interface KeshQRScannerModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onDetected: (intent: ParsedKeshQrIntent) => void;
}

export const KeshQRScannerModal: React.FC<KeshQRScannerModalProps> = ({
  isOpen,
  title = 'Ler Código QR Kesh',
  subtitle = 'Aponte a câmara para o QR Code ou carregue uma imagem/captura de ecrã.',
  onClose,
  onDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledRef = useRef(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanningCamera, setScanningCamera] = useState(false);

  const handleRawDecoded = useCallback(
    (text: string) => {
      if (handledRef.current) return;
      const parsed = parseKeshQrPayload(text);
      if (!parsed) return;
      handledRef.current = true;
      try {
        navigator.vibrate?.(80);
      } catch {
        // ignore
      }
      onDetected(parsed);
    },
    [onDetected]
  );

  useEffect(() => {
    if (!isOpen) {
      handledRef.current = false;
      setCameraError(null);
      setScanningCamera(false);
      return;
    }

    handledRef.current = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Câmara indisponível neste navegador/ligação. Use o botão "Ler Imagem / Captura" abaixo.'
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 720 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setScanningCamera(true);

        const NativeDetector = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
        const detector = NativeDetector ? new NativeDetector({ formats: ['qr_code'] }) : null;

        const tick = async () => {
          if (stopped || handledRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && v.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && c) {
            if (detector) {
              try {
                const codes = await detector.detect(v);
                if (codes?.length > 0 && codes[0].rawValue) {
                  handleRawDecoded(codes[0].rawValue);
                  return;
                }
              } catch {
                // fallback para jsQR abaixo
              }
            }
            const w = v.videoWidth;
            const h = v.videoHeight;
            if (w > 0 && h > 0) {
              c.width = w;
              c.height = h;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
                if (qr?.data) {
                  handleRawDecoded(qr.data);
                  return;
                }
              }
            }
          }
          rafId = window.requestAnimationFrame(() => {
            void tick();
          });
        };

        rafId = window.requestAnimationFrame(() => {
          void tick();
        });
      } catch {
        setCameraError(
          'Não foi possível aceder à câmara (verifique a permissão ou HTTPS). Pode ler uma imagem do QR abaixo.'
        );
      }
    };

    void startCamera();

    return () => {
      stopped = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isOpen, handleRawDecoded]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = canvasRef.current || document.createElement('canvas');
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.floor(img.width * scale));
        const h = Math.max(1, Math.floor(img.height * scale));
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (qr?.data) {
          handleRawDecoded(qr.data);
        } else {
          setCameraError('Nenhum Código QR válido foi encontrado nessa imagem.');
        }
      };
      img.onerror = () => setCameraError('Não foi possível abrir a imagem selecionada.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-slate-900 text-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 border border-emerald-500/30 shadow-2xl space-y-4 max-h-[94vh] overflow-y-auto safe-bottom animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-black">{title}</h3>
              <p className="text-[11px] text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 transition"
            aria-label="Fechar leitor QR"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square border border-white/10 flex items-center justify-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {scanningCamera && (
            <div className="pointer-events-none absolute inset-8 border-2 border-emerald-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
          )}
          {!scanningCamera && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
              <Camera className="w-8 h-8 text-emerald-400 animate-pulse" />
              <span>A iniciar câmara...</span>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cameraError}</span>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] py-3 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 transition"
          >
            <ImagePlus className="w-4 h-4 shrink-0" />
            <span>Ler Imagem</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] py-3 px-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};
