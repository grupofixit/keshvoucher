// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

export type KeshEnvironment = 'SANDBOX' | 'PRODUCTION';

export interface KeshClientOptions {
  publicKey: string;
  secretKey: string;
  webhookSecret?: string;
  environment?: KeshEnvironment;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface RedeemOptions {
  pin: string;
  amountCents: number;
  allowSplitChange?: boolean;
  customerPhone?: string;
  merchantReference?: string;
  idempotencyKey?: string;
}

export interface ChangeVoucher {
  issued: boolean;
  pin?: string;
  serialNumber: string;
  amountCents: number;
  sentToPhone?: string;
}

export interface RedeemResult {
  transactionId: string;
  merchantReference: string;
  voucherSerial: string;
  maskedPin: string;
  voucherInitialAmountCents: number;
  amountRedeemedCents: number;
  feeCents: number;
  netCreditedCents: number;
  currency: string;
  wasSplit: boolean;
  changeVoucher?: ChangeVoucher;
  redeemedAt: string;
}

export interface IssueOptions {
  amountCents: number;
  buyerPhone?: string;
  recipientPhone?: string;
  voucherType?: 'STANDARD_KESH' | 'BET_PAYOUT' | 'GIFT_CARD' | 'PROMO_REWARD';
  metadata?: Record<string, any>;
  idempotencyKey?: string;
}

export interface IssueResult {
  id: string;
  serialNumber: string;
  pin: string;
  maskedPin: string;
  amountCents: number;
  voucherType: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface PayoutOptions {
  amountCents: number;
  recipientPhone: string;
  voucherType?: string;
  sendSms?: boolean;
  idempotencyKey?: string;
}

export interface CheckoutSessionOptions {
  amountCents: number;
  customerPhone?: string;
  merchantReference?: string;
  redirectUrl?: string;
  cancelUrl?: string;
}

export interface CheckoutSessionResult {
  sessionId: string;
  sessionToken: string;
  amountCents: number;
  currency: string;
  customerPhone?: string;
  merchantReference?: string;
  redirectUrl?: string;
  cancelUrl?: string;
  status: string;
  expiresAt: string;
}

export interface VoucherPublicInfo {
  serial_number: string;
  masked_pin: string;
  voucher_type: string;
  initial_amount_cents: number;
  remaining_amount_cents: number;
  status: string;
  expires_at: string;
  created_at: string;
}

export interface WebhookEvent<T = any> {
  event_id: string;
  event_type: 'voucher.redeemed' | 'voucher.issued' | 'payout.completed' | 'deposit.fulfilled';
  created_at: string;
  data: T;
}

export interface DepositCode {
  id: string;
  code: string;
  formatted_code: string;
  merchant_name: string;
  customer_reference: string;
  customer_phone?: string;
  amount_cents: number;
  status: 'PENDING' | 'FULFILLED' | 'EXPIRED' | 'CANCELLED';
  expires_at: string;
  created_at: string;
}

export interface CreateDepositCodeOptions {
  merchantName?: string;
  customerReference: string;
  customerPhone?: string;
  amountCents?: number;
  expiresMinutes?: number;
}

