// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

const rawApiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080').trim();
export const API_BASE_URL = rawApiUrl.replace(/\/api\/v1\/?$/i, '').replace(/\/+$/, '');

export function generateIdempotencyKey(prefix = 'kesh'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Converte um valor monetário em MT (string ou número) para centavos inteiros positivos
 * sem multiplicação em vírgula flutuante (Layout.md §12.1).
 * Retorna null caso o formato seja inválido ou <= 0.
 */
export function toCents(input: string | number): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/\s/g, '').replace(',', '.');
  const m = s.match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/**
 * Formata centavos inteiros para exibição em Meticais (ex.: 150000 -> "1.500,00")
 * utilizando aritmética inteira pura sem erros de precisão float.
 */
export function formatMT(cents: number): string {
  const safe = Math.trunc(Number(cents) || 0);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const wholeFormatted = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${wholeFormatted},${frac}`;
}

/**
 * Strips KSH-CUST-, KSH-AGENT-, KSH-MERCH-, KSH-ADM- prefixes and returns
 * only the numeric digits of the Kesh ID. Never falls back to phone number.
 */
export function formatKeshIdDigits(keshId?: string | null): string {
  if (!keshId) return '—';
  const stripped = keshId.trim().replace(/^KSH-(?:CUST|AGENT|MERCH|ADM)-/i, '');
  const digits = stripped.replace(/\D/g, '');
  return digits || '—';
}

/**
 * Strips the +258 / 258 Mozambique country prefix so numbers display cleanly
 * as 9 local digits (e.g. "+258841112233" -> "841112233").
 */
export function formatMozPhoneLocal(phone?: string | null): string {
  if (!phone) return '—';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('258') && digits.length === 12) {
    return digits.slice(3);
  }
  return digits || phone.trim();
}

/**
 * Formats the user's public @handle:
 * - Uses custom username if present and not a raw phone number
 * - Otherwise falls back to the 6-digit ID Mãe (never "@user" or "@+258...")
 */
export function formatUserHandle(
  username?: string | null,
  keshId?: string | null,
  phone?: string | null
): string {
  const cleanUser = (username || '').trim().replace(/^@/, '');
  const looksLikePhone = /^\+?258\d{9}$/.test(cleanUser) || /^8\d{8}$/.test(cleanUser);
  if (cleanUser && !looksLikePhone && cleanUser.toLowerCase() !== 'user') {
    return `@${cleanUser}`;
  }
  const idDigits = formatKeshIdDigits(keshId);
  if (idDigits !== '—') {
    return `@${idDigits}`;
  }
  const localPhone = formatMozPhoneLocal(phone);
  return localPhone !== '—' ? `@${localPhone}` : '@kesh';
}

/**
 * Keeps the first word complete and masks interior characters of every
 * remaining word with '*', preserving only the first and last letter.
 * Example: "Abdu Assane Adamo Domingos" -> "Abdu A****e A***o D******s"
 */
export function maskFullName(fullName: string): string {
  const words = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words
    .map((word, idx) => {
      if (idx === 0 || word.length <= 2) return word;
      return `${word[0]}${'*'.repeat(word.length - 2)}${word[word.length - 1]}`;
    })
    .join(' ');
}
