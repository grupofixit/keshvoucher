// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import type { TabType } from '../components/Header';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'AUDITOR'
  | 'MERCHANT_ADMIN'
  | 'AGENT_POS'
  | 'CONSUMER';

export const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'AUDITOR',
  'MERCHANT_ADMIN',
  'AGENT_POS',
  'CONSUMER',
];

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  SUPER_ADMIN: {
    label: 'Super Administrador',
    shortLabel: 'Super Admin',
    description: 'Controlo global de custódia, taxas, utilizadores, aprovações e liquidação.',
    badgeClass: 'bg-slate-900 text-amber-300 border-slate-800',
  },
  AUDITOR: {
    label: 'Auditor Financeiro',
    shortLabel: 'Auditor',
    description: 'Leitura de conciliação contabilística, transações e registos.',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  MERCHANT_ADMIN: {
    label: 'Comerciante / Loja',
    shortLabel: 'Comerciante',
    description: 'Cobranças, Tokens 6D, Payment Links, API/SDK e vouchers restritos.',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  AGENT_POS: {
    label: 'Agente Autorizado',
    shortLabel: 'Agente POS',
    description: 'Terminal POS, emissão de KeshPins, recargas diretas, float e sub-agentes.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  CONSUMER: {
    label: 'Cliente Kesh',
    shortLabel: 'Cliente',
    description: 'Carteira pessoal, transferências QR/NFC, vouchers, grupos e garantia.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export const TAB_ROLES: Record<TabType, UserRole[]> = {
  home: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  storepay: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  cashin: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  card: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  paybill: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  history: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  pocket: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  pillars: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  split: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  groups: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  escrow: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  contacts: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  vas: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'],
  arcade: ['SUPER_ADMIN', 'CONSUMER'],
  ussd: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  agent: ['SUPER_ADMIN', 'AGENT_POS'],
  developer: ['SUPER_ADMIN', 'MERCHANT_ADMIN'],
  enterprise: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'],
  backoffice: ['SUPER_ADMIN', 'AUDITOR'],
  verifications: ['SUPER_ADMIN', 'AUDITOR'],
  profile: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
  docs: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'],
};

export function normalizeRole(role?: string | null): UserRole {
  const r = (role || '').toUpperCase().trim();
  if (r === 'SUPER_ADMIN' || r === 'AUDITOR' || r === 'MERCHANT_ADMIN' || r === 'AGENT_POS') {
    return r;
  }
  return 'CONSUMER';
}

export function canAccessTab(role: string | null | undefined, tab: TabType): boolean {
  const allowed = TAB_ROLES[tab];
  if (!allowed) return false;
  return allowed.includes(normalizeRole(role));
}

export function getDefaultTabForRole(role?: string | null): TabType {
  switch (normalizeRole(role)) {
    case 'SUPER_ADMIN':
    case 'AUDITOR':
      return 'backoffice';
    case 'MERCHANT_ADMIN':
      return 'developer';
    case 'AGENT_POS':
      return 'agent';
    default:
      return 'home';
  }
}

export function getRoleMeta(role?: string | null) {
  return ROLE_META[normalizeRole(role)];
}
