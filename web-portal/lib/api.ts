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

export function formatMT(cents: number): string {
  return (cents / 100).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
