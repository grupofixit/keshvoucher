// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import * as crypto from 'crypto';
import {
  KeshClientOptions,
  RedeemOptions,
  RedeemResult,
  IssueOptions,
  IssueResult,
  PayoutOptions,
  CheckoutSessionOptions,
  CheckoutSessionResult,
  VoucherPublicInfo,
  WebhookEvent,
} from './types.js';
import { utils } from './utils.js';

export class KeshServerClient {
  public readonly publicKey: string;
  private readonly secretKey: string;
  private readonly webhookSecret?: string;
  public readonly baseUrl: string;
  public readonly timeoutMs: number;
  public readonly utils = utils;

  constructor(options: KeshClientOptions) {
    if (!options.publicKey) {
      throw new Error('KeshServerClient: publicKey é obrigatória.');
    }
    if (!options.secretKey) {
      throw new Error('KeshServerClient: secretKey é obrigatória.');
    }

    this.publicKey = options.publicKey;
    this.secretKey = options.secretKey;
    this.webhookSecret = options.webhookSecret;
    this.timeoutMs = options.timeoutMs || 15000;

    if (options.baseUrl) {
      this.baseUrl = options.baseUrl.replace(/\/$/, '');
    } else {
      this.baseUrl =
        options.environment === 'PRODUCTION'
          ? 'https://api.keshvoucher.co.mz/api/v1'
          : 'http://localhost:8080/api/v1';
    }
  }

  /**
   * Executa requisição autenticada e assinada com HMAC-SHA256
   */
  private async request<T>(method: string, path: string, body?: any, idempotencyKey?: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const rawBody = body ? JSON.stringify(body) : '';
    const idempKey = idempotencyKey || utils.generateUuid();

    // Canonical String: Timestamp + "." + Method + "." + FullPathname + "." + RawBody
    // Garante correspondência exata com r.URL.Path no Core API Go (ex: /api/v1/sdk/vouchers/redeem)
    const canonicalPath = new URL(url).pathname;
    const canonical = `${timestamp}.${method}.${canonicalPath}.${rawBody}`;
    const signature = utils.computeHmacSha256(canonical, this.secretKey);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Kesh-Public-Key': this.publicKey,
      'X-Kesh-Timestamp': timestamp,
      'X-Kesh-Signature': signature,
      'X-Idempotency-Key': idempKey,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? rawBody : undefined,
        signal: controller.signal,
      });

      const responseText = await response.text();
      let responseJson: any;
      try {
        responseJson = JSON.parse(responseText);
      } catch {
        responseJson = { message: responseText };
      }

      if (!response.ok) {
        throw new Error(
          responseJson.error || responseJson.message || `Erro HTTP ${response.status} ao comunicar com KeshVoucher`
        );
      }

      return responseJson as T;
    } finally {
      clearTimeout(timer);
    }
  }

  // Módulo de Vouchers
  public vouchers = {
    /**
     * Resgata um voucher total ou parcialmente com troco (Split)
     */
    redeem: async (params: RedeemOptions): Promise<RedeemResult> => {
      if (!utils.isValidPinFormat(params.pin)) {
        throw new Error('O KeshPin introduzido é inválido (falha na validação de formato/Luhn).');
      }

      const res = await this.request<any>('POST', '/sdk/vouchers/redeem', {
        pin: params.pin,
        amount_cents: params.amountCents,
        allow_split_change: params.allowSplitChange ?? true,
        customer_phone: params.customerPhone,
        merchant_reference: params.merchantReference,
      }, params.idempotencyKey);

      return {
        transactionId: res.transaction_id,
        merchantReference: res.merchant_reference,
        voucherSerial: res.voucher_serial,
        maskedPin: res.masked_pin,
        voucherInitialAmountCents: res.voucher_initial_amount_cents,
        amountRedeemedCents: res.amount_redeemed_cents,
        feeCents: res.fee_cents,
        netCreditedCents: res.net_credited_cents,
        currency: res.currency,
        wasSplit: res.was_split,
        changeVoucher: res.change_voucher
          ? {
              issued: res.change_voucher.issued,
              pin: res.change_voucher.pin,
              serialNumber: res.change_voucher.serial_number,
              amountCents: res.change_voucher.amount_cents,
              sentToPhone: res.change_voucher.sent_to_phone,
            }
          : undefined,
        redeemedAt: res.redeemed_at,
      };
    },

    /**
     * Emite um novo KeshVoucher debitando o saldo do comerciante
     */
    issue: async (params: IssueOptions): Promise<IssueResult> => {
      const res = await this.request<any>('POST', '/sdk/vouchers/issue', {
        amount_cents: params.amountCents,
        buyer_phone: params.buyerPhone,
        recipient_phone: params.recipientPhone,
        voucher_type: params.voucherType || 'STANDARD_KESH',
        metadata: params.metadata,
      }, params.idempotencyKey);

      return {
        id: res.id,
        serialNumber: res.serial_number,
        pin: res.pin,
        maskedPin: res.masked_pin,
        amountCents: res.amount_cents,
        voucherType: res.voucher_type,
        status: res.status,
        expiresAt: res.expires_at,
        createdAt: res.created_at,
      };
    },

    /**
     * Consulta informações públicas de um voucher pelo Serial Number
     */
    verify: async (serial: string): Promise<VoucherPublicInfo> => {
      return this.request<VoucherPublicInfo>('GET', `/sdk/vouchers/${encodeURIComponent(serial)}`);
    },
  };

  // Módulo de Saques / Payouts
  public payouts = {
    /**
     * Cria um KeshVoucher para pagamento de prémio de aposta ou saque
     */
    createVoucher: async (params: PayoutOptions): Promise<IssueResult> => {
      const res = await this.request<any>('POST', '/sdk/payouts/voucher', {
        amount_cents: params.amountCents,
        recipient_phone: params.recipientPhone,
        voucher_type: params.voucherType || 'BET_PAYOUT',
        send_sms: params.sendSms ?? true,
      }, params.idempotencyKey);

      return {
        id: res.id,
        serialNumber: res.serial_number,
        pin: res.pin,
        maskedPin: res.masked_pin,
        amountCents: res.amount_cents,
        voucherType: res.voucher_type,
        status: res.status,
        expiresAt: res.expires_at,
        createdAt: res.created_at,
      };
    },
  };

  // Módulo de Códigos Temporários de Depósito (6 Dígitos - 1 Hora) para Agentes
  public depositCodes = {
    /**
     * Gera um código de 6 dígitos para o cliente depositar num agente Kesh
     */
    create: async (params: {
      merchantName?: string;
      customerReference: string;
      customerPhone?: string;
      amountCents?: number;
      expiresMinutes?: number;
    }) => {
      return this.request<any>('POST', '/deposit-codes/create', {
        merchant_name: params.merchantName,
        customer_reference: params.customerReference,
        customer_phone: params.customerPhone,
        amount_cents: params.amountCents || 0,
        expires_minutes: params.expiresMinutes || 60,
      });
    },

    /**
     * Consulta o estado e dados do código de 6 dígitos
     */
    get: async (code: string) => {
      return this.request<any>('GET', `/deposit-codes/${encodeURIComponent(code)}`);
    },
  };

  // Módulo de Checkout Drop-in
  public checkout = {
    /**
     * Cria uma sessão de checkout drop-in para o frontend
     */
    createSession: async (params: CheckoutSessionOptions): Promise<CheckoutSessionResult> => {
      const res = await this.request<any>('POST', '/sdk/checkout/sessions', {
        amount_cents: params.amountCents,
        currency: 'MZN',
        customer_phone: params.customerPhone,
        merchant_reference: params.merchantReference,
        redirect_url: params.redirectUrl,
        cancel_url: params.cancelUrl,
      });

      return {
        sessionId: res.session_id,
        sessionToken: res.session_token,
        amountCents: res.amount_cents,
        currency: res.currency,
        customerPhone: res.customer_phone,
        merchantReference: res.merchant_reference,
        redirectUrl: res.redirect_url,
        cancelUrl: res.cancel_url,
        status: res.status,
        expiresAt: res.expires_at,
      };
    },
  };

  // Módulo de Webhooks
  public webhooks = {
    /**
     * Valida a assinatura de um webhook recebido dos servidores do Grupo FixIT
     */
    constructEvent: <T = any>(rawBody: string, signatureHeader?: string): WebhookEvent<T> => {
      if (!this.webhookSecret) {
        throw new Error('KeshServerClient: webhookSecret não configurado no cliente.');
      }
      if (!signatureHeader) {
        throw new Error('Cabeçalho de assinatura do webhook ausente (X-Kesh-Signature).');
      }

      // Header formato: t=1793230000,v1=5257a869...
      const parts = signatureHeader.split(',');
      let timestamp = '';
      let receivedSignature = '';

      for (const p of parts) {
        const [k, v] = p.split('=');
        if (k === 't') timestamp = v;
        if (k === 'v1') receivedSignature = v;
      }

      if (!timestamp || !receivedSignature) {
        throw new Error('Formato inválido do cabeçalho X-Kesh-Signature.');
      }

      // Verificar tempo para evitar replay attack (300 segundos)
      const tsNum = parseInt(timestamp, 10);
      const nowSec = Math.floor(Date.now() / 1000);
      if (Number.isNaN(tsNum) || Math.abs(nowSec - tsNum) > 300) {
        throw new Error('Assinatura do webhook expirada (diferença de tempo superior a 300s).');
      }

      const expectedPayload = `${timestamp}.${rawBody}`;
      const expectedSig = utils.computeHmacSha256(expectedPayload, this.webhookSecret);

      const expectedBuf = Buffer.from(expectedSig, 'utf8');
      const receivedBuf = Buffer.from(receivedSignature, 'utf8');
      if (
        expectedBuf.byteLength !== receivedBuf.byteLength ||
        !crypto.timingSafeEqual(expectedBuf, receivedBuf)
      ) {
        throw new Error('Assinatura do webhook não confere.');
      }

      return JSON.parse(rawBody) as WebhookEvent<T>;
    },
  };
}

