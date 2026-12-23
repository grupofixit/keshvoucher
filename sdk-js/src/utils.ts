// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import * as crypto from 'crypto';

export const utils = {
  /**
   * Limpa formatação e valida o PIN de 16 dígitos com o Algoritmo de Luhn
   */
  isValidPinFormat(pin: string): boolean {
    if (!pin) return false;
    const clean = pin.replace(/[^0-9]/g, '');
    if (clean.length !== 16) return false;

    let sum = 0;
    let alternate = false;
    for (let i = clean.length - 1; i >= 0; i--) {
      let n = parseInt(clean[i], 10);
      if (alternate) {
        n *= 2;
        if (n > 9) {
          n = (n % 10) + 1;
        }
      }
      sum += n;
      alternate = !alternate;
    }
    return sum % 10 === 0;
  },

  /**
   * Formata 16 dígitos no padrão XXXX-XXXX-XXXX-XXXX
   */
  formatPin(pin: string): string {
    const clean = pin.replace(/[^0-9]/g, '');
    if (clean.length !== 16) return pin;
    return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
  },

  /**
   * Mascara PIN no padrão ****-****-****-XXXX
   */
  maskPin(pin: string): string {
    const clean = pin.replace(/[^0-9]/g, '');
    if (clean.length < 4) return '****';
    return `****-****-****-${clean.slice(-4)}`;
  },

  /**
   * Calcula assinatura HMAC-SHA256
   */
  computeHmacSha256(data: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(data, 'utf8').digest('hex');
  },

  /**
   * Gera UUID v4 para Idempotência
   */
  generateUuid(): string {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  },
};

