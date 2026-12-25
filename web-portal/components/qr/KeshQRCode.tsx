// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface KeshQRCodeProps {
  value: string;
  size?: number;
  sizePx?: number;
  darkColor?: string;
  lightColor?: string;
  className?: string;
}

/**
 * Gerador real de QR Code ISO/IEC 18004 (Reed-Solomon ECC Nível M) em SVG vetorial nítido.
 * Compatível com qualquer câmara nativa Android/iOS, leitores POS óticos e o scanner Kesh.
 */
export const KeshQRCode: React.FC<KeshQRCodeProps> = ({
  value,
  size,
  sizePx,
  darkColor = '#064e3b',
  lightColor = '#ffffff',
  className = '',
}) => {
  const resolvedSize = size ?? sizePx ?? 184;
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = (value || '').trim();
    if (!payload) {
      setSvgMarkup('');
      return;
    }

    QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: resolvedSize,
      color: {
        dark: darkColor,
        light: lightColor,
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });

    return () => {
      active = false;
    };
  }, [value, resolvedSize, darkColor, lightColor]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: resolvedSize, height: resolvedSize }}
        className={`bg-white rounded-2xl border border-emerald-100 flex items-center justify-center text-[11px] text-slate-400 font-semibold ${className}`}
      >
        A gerar QR...
      </div>
    );
  }

  return (
    <div
      style={{ width: resolvedSize, height: resolvedSize }}
      className={`bg-white rounded-2xl p-1.5 border border-emerald-100 shadow-inner overflow-hidden inline-flex items-center justify-center [&>svg]:w-full [&>svg]:h-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
      aria-label="Código QR KeshVoucher"
    />
  );
};
