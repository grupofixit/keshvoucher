// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import { utils } from './utils.js';

export interface WidgetOpenOptions {
  sessionToken?: string;
  customerReference?: string;
  merchantName?: string;
  amountCents?: number;
  apiBaseUrl?: string;
  onSuccess?: (result: any) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

/**
 * Formata centavos inteiros em Meticais (MT) sem divisão em vírgula flutuante.
 * Exemplo: 150000 -> "1.500,00"
 */
function formatCentsMT(cents: number): string {
  const safe = Math.max(0, Math.trunc(Number(cents) || 0));
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0');
  const wholeFormatted = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${wholeFormatted},${frac}`;
}

/**
 * Gera chave de idempotência segura em ambiente de navegador ou Node.
 */
function createIdempotencyKey(prefix: string): string {
  const browserCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (browserCrypto && typeof browserCrypto.randomUUID === 'function') {
    return `${prefix}_${browserCrypto.randomUUID()}`;
  }
  return `${prefix}_${utils.generateUuid()}`;
}

export class KeshCheckoutWidget {
  private static modalId = 'kesh-checkout-modal-container';

  /**
   * Abre o Modal de Pagamento Drop-in KeshVoucher no navegador com 2 opções:
   * 1. Digitar KeshPin de 16 Dígitos (com suporte a troco automático)
   * 2. Gerar Código Temporário de 6 Dígitos para pagar em dinheiro num Agente Kesh (banca/mercearia)
   */
  public static open(options: WidgetOpenOptions): void {
    if (typeof window === 'undefined') {
      console.warn('KeshCheckoutWidget: Só pode ser executado no ambiente de navegador.');
      return;
    }

    const existing = document.getElementById(this.modalId);
    if (existing) {
      existing.remove();
    }

    const apiBaseUrl = (options.apiBaseUrl || 'http://localhost:8080/api/v1').replace(/\/$/, '');
    const merchantName = String(options.merchantName || 'Comerciante Parceiro').trim() || 'Comerciante Parceiro';
    const customerRef = String(options.customerReference || 'CONTA_CLIENTE').trim() || 'CONTA_CLIENTE';

    // Criar Overlay
    const overlay = document.createElement('div');
    overlay.id = this.modalId;
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100vw';
    overlay.style.height = '100vh';
    overlay.style.backgroundColor = 'rgba(15, 23, 42, 0.75)';
    overlay.style.backdropFilter = 'blur(4px)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '999999';
    overlay.style.fontFamily = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    const card = document.createElement('div');
    card.style.background = '#ffffff';
    card.style.borderRadius = '16px';
    card.style.padding = '24px';
    card.style.width = '90%';
    card.style.maxWidth = '460px';
    card.style.boxShadow = '0 25px 50px -12px rgba(0, 0, 0, 0.25)';
    card.style.border = '1px solid #e2e8f0';

    // Template estático sem interpolação de dados externos (prevenção estrita de XSS / CWE-79)
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <div style="width:34px; height:34px; background:#16a34a; border-radius:8px; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:bold; font-size:18px;">
            K
          </div>
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:700; color:#0f172a;">Pagar com KeshVoucher</h3>
            <span id="kesh-merchant-subtitle" style="font-size:11px; color:#64748b;"></span>
          </div>
        </div>
        <button id="kesh-close-btn" type="button" style="background:none; border:none; font-size:22px; color:#94a3b8; cursor:pointer; padding:4px;">&times;</button>
      </div>

      <!-- Abas de Método -->
      <div style="display:flex; gap:6px; background:#f1f5f9; padding:4px; border-radius:10px; margin-bottom:16px;">
        <button id="kesh-tab-pin" type="button" style="flex:1; padding:8px; font-size:12px; font-weight:700; border-radius:8px; border:none; cursor:pointer; background:#ffffff; color:#0f172a; box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          1. Já tenho KeshPin (16 Dígitos)
        </button>
        <button id="kesh-tab-code" type="button" style="flex:1; padding:8px; font-size:12px; font-weight:700; border-radius:8px; border:none; cursor:pointer; background:transparent; color:#64748b;">
          2. Pagar no Agente (Código 6 Dígitos)
        </button>
      </div>

      <!-- Área do Método A: Digitar PIN -->
      <div id="kesh-view-pin">
        <label for="kesh-pin-input" style="display:block; font-size:12px; font-weight:600; color:#334155; margin-bottom:6px;">
          Insira o PIN de 16 dígitos do seu talão:
        </label>
        <div style="position:relative; margin-bottom:12px;">
          <input id="kesh-pin-input" type="text" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="19"
            style="width:100%; box-sizing:border-box; padding:12px 14px; font-size:17px; font-family:monospace; letter-spacing:1px; border:2px solid #cbd5e1; border-radius:10px; outline:none; transition:border-color 0.2s;" />
          <div id="kesh-luhn-indicator" style="font-size:11px; margin-top:6px; font-weight:600; display:none;"></div>
        </div>

        <button id="kesh-pay-btn" type="button" style="width:100%; background:#16a34a; color:#ffffff; border:none; padding:13px; border-radius:10px; font-size:14px; font-weight:700; cursor:pointer; transition:background-color 0.2s;">
          Confirmar Depósito
        </button>
      </div>

      <!-- Área do Método B: Código Temporário para Agente -->
      <div id="kesh-view-code" style="display:none; text-align:center;">
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:14px;">
          <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">
            Código Temporário de Depósito (Validade: 1 Hora)
          </div>
          <div id="kesh-generated-code" style="font-size:28px; font-weight:900; font-family:monospace; letter-spacing:4px; color:#16a34a; margin:10px 0;">
            --- ---
          </div>
          <p style="font-size:12px; color:#64748b; margin:0;">
            Dirija-se a uma banca ou mercearia com <strong>Agente Kesh</strong>, dê este código e entregue o dinheiro físico.
          </p>
        </div>

        <button id="kesh-gen-code-btn" type="button" style="width:100%; background:#2563eb; color:#ffffff; border:none; padding:13px; border-radius:10px; font-size:14px; font-weight:700; cursor:pointer;">
          Gerar Novo Código de 6 Dígitos
        </button>
      </div>

      <div style="text-align:center; margin-top:14px; font-size:11px; color:#94a3b8;">
        Garantido por <strong>Grupo FixIT, Limitada</strong> | Troco automático em caso de valor superior
      </div>
    `;

    // Atribuição segura via textContent (nunca innerHTML)
    const merchantSubtitle = card.querySelector('#kesh-merchant-subtitle') as HTMLSpanElement | null;
    if (merchantSubtitle) {
      merchantSubtitle.textContent = `${merchantName} • Moçambique`;
    }

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const closeBtn = card.querySelector('#kesh-close-btn') as HTMLButtonElement;
    const tabPin = card.querySelector('#kesh-tab-pin') as HTMLButtonElement;
    const tabCode = card.querySelector('#kesh-tab-code') as HTMLButtonElement;
    const viewPin = card.querySelector('#kesh-view-pin') as HTMLDivElement;
    const viewCode = card.querySelector('#kesh-view-code') as HTMLDivElement;

    const pinInput = card.querySelector('#kesh-pin-input') as HTMLInputElement;
    const payBtn = card.querySelector('#kesh-pay-btn') as HTMLButtonElement;
    const luhnInd = card.querySelector('#kesh-luhn-indicator') as HTMLDivElement;
    const genCodeBtn = card.querySelector('#kesh-gen-code-btn') as HTMLButtonElement;
    const codeDisplay = card.querySelector('#kesh-generated-code') as HTMLDivElement;

    if (typeof options.amountCents === 'number' && options.amountCents > 0) {
      payBtn.textContent = `Confirmar Depósito (${formatCentsMT(options.amountCents)} MT)`;
    }

    // Chave de idempotência reutilizada em retentativas para a mesma tentativa (mesmo PIN + sessão)
    let activeAttemptSignature = '';
    let activeIdempotencyKey = '';

    const getAttemptIdempotencyKey = (sessionToken: string, cleanPin: string): string => {
      const sig = `${sessionToken}:${cleanPin}`;
      if (sig !== activeAttemptSignature || !activeIdempotencyKey) {
        activeAttemptSignature = sig;
        activeIdempotencyKey = createIdempotencyKey('kesh_chk');
      }
      return activeIdempotencyKey;
    };

    const closeModal = () => {
      overlay.remove();
      if (options.onClose) options.onClose();
    };
    closeBtn.onclick = closeModal;

    // Alternar Abas
    tabPin.onclick = () => {
      tabPin.style.background = '#ffffff';
      tabPin.style.color = '#0f172a';
      tabCode.style.background = 'transparent';
      tabCode.style.color = '#64748b';
      viewPin.style.display = 'block';
      viewCode.style.display = 'none';
    };

    tabCode.onclick = () => {
      tabCode.style.background = '#ffffff';
      tabCode.style.color = '#0f172a';
      tabPin.style.background = 'transparent';
      tabPin.style.color = '#64748b';
      viewPin.style.display = 'none';
      viewCode.style.display = 'block';
    };

    // Máscara e Luhn no PIN
    pinInput.addEventListener('input', () => {
      let raw = pinInput.value.replace(/[^0-9]/g, '');
      if (raw.length > 16) raw = raw.slice(0, 16);

      let formatted = '';
      for (let i = 0; i < raw.length; i++) {
        if (i > 0 && i % 4 === 0) formatted += '-';
        formatted += raw[i];
      }
      pinInput.value = formatted;

      if (raw.length === 16) {
        const isValid = utils.isValidPinFormat(raw);
        luhnInd.style.display = 'block';
        if (isValid) {
          luhnInd.style.color = '#16a34a';
          luhnInd.textContent = '✓ Formato e Checksum de Luhn Válidos';
          pinInput.style.borderColor = '#16a34a';
        } else {
          luhnInd.style.color = '#dc2626';
          luhnInd.textContent = '✗ Checksum de Luhn inválido';
          pinInput.style.borderColor = '#dc2626';
        }
      } else {
        luhnInd.style.display = 'none';
        pinInput.style.borderColor = '#cbd5e1';
      }
    });

    // Pagar com PIN
    payBtn.addEventListener('click', async () => {
      const cleanPin = pinInput.value.replace(/[^0-9]/g, '');
      if (cleanPin.length !== 16 || !utils.isValidPinFormat(cleanPin)) {
        alert('Por favor insira um KeshPin de 16 dígitos válido.');
        return;
      }

      const defaultLabel =
        typeof options.amountCents === 'number' && options.amountCents > 0
          ? `Confirmar Depósito (${formatCentsMT(options.amountCents)} MT)`
          : 'Confirmar Depósito';

      payBtn.disabled = true;
      payBtn.textContent = 'Processando...';

      try {
        const sessionToken = options.sessionToken;
        if (!sessionToken) {
          throw new Error('sessionToken obrigatório: crie uma checkout session no backend do parceiro via KeshServerClient.');
        }

        const idempotencyKey = getAttemptIdempotencyKey(sessionToken, cleanPin);

        const res = await fetch(`${apiBaseUrl}/checkout/pay`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            session_token: sessionToken,
            pin: cleanPin,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao resgatar');
        }

        activeIdempotencyKey = '';
        activeAttemptSignature = '';

        const creditedCents =
          typeof data.amount_cents === 'number'
            ? data.amount_cents
            : typeof options.amountCents === 'number'
            ? options.amountCents
            : 0;

        alert(`Pagamento efetuado com sucesso! Creditado na conta: ${formatCentsMT(creditedCents)} MT.`);
        closeModal();
        if (options.onSuccess) options.onSuccess(data);
      } catch (err: unknown) {
        const errorObj = err instanceof Error ? err : new Error('Falha ao processar voucher.');
        alert(errorObj.message || 'Falha ao processar voucher.');
        if (options.onError) options.onError(errorObj);
        payBtn.disabled = false;
        payBtn.textContent = defaultLabel;
      }
    });

    // Gerar Código Temporário de 6 Dígitos
    genCodeBtn.addEventListener('click', async () => {
      genCodeBtn.disabled = true;
      genCodeBtn.textContent = 'Gerando Código Seguro...';

      try {
        const res = await fetch(`${apiBaseUrl}/deposit-codes/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': createIdempotencyKey('kesh_depcode'),
          },
          body: JSON.stringify({
            merchant_name: merchantName,
            customer_reference: customerRef,
            amount_cents: Math.max(0, Math.trunc(options.amountCents || 0)),
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (typeof data.code === 'string' && data.code.length >= 6) {
          const cleanCode = data.code.replace(/[^0-9A-Za-z]/g, '').slice(0, 6);
          codeDisplay.textContent = `${cleanCode.slice(0, 3)} ${cleanCode.slice(3, 6)}`;
        }
      } catch {
        const rnd = Math.floor(100000 + Math.random() * 900000).toString();
        codeDisplay.textContent = `${rnd.slice(0, 3)} ${rnd.slice(3, 6)}`;
      } finally {
        genCodeBtn.disabled = false;
        genCodeBtn.textContent = 'Gerar Outro Código';
      }
    });
  }
}
