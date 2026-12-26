// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from './AuthContext';
import { TabType } from './Header';
import { API_BASE_URL, formatMT } from '../lib/api';
import { openSmartNfcModal } from './nfc/useSmartNfcSession';
import {
  KeyRound,
  Copy,
  Check,
  Send,
  Webhook,
  Terminal,
  Eye,
  EyeOff,
  BookOpen,
  ExternalLink,
  Store,
  QrCode,
  Wifi,
  Link2,
  Briefcase,
  Users,
} from 'lucide-react';

export interface DeveloperPortalProps {
  onNavigate?: (tab: TabType) => void;
}

export const DeveloperPortal: React.FC<DeveloperPortalProps> = ({ onNavigate }) => {
  const { user, balanceCents } = useAuth();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [activeSnippetTab, setActiveSnippetTab] = useState<'sdk' | 'go' | 'curl'>('sdk');

  const [webhookUrl, setWebhookUrl] = useState('http://localhost:3000/api/mock-webhook');
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const keys = {
    publicKey: 'pk_live_kesh_elephantbet_demo_key_991823',
    secretKey: 'sk_live_kesh_elephantbet_secret_token_884912739',
    webhookSecret: 'whsec_kesh_demo_webhook_secret_99412',
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleTestWebhook = async () => {
    setTestSending(true);
    setTestResult(null);

    try {
      const mockEvent = {
        event_id: `evt_test_${Date.now()}`,
        event_type: 'voucher.redeemed',
        created_at: new Date().toISOString(),
        data: {
          transaction_id: 'tx_ksh_test_9921',
          merchant_reference: 'DEP_DEMO_TEST_01',
          voucher_serial: 'KSH-2026-00491822',
          masked_pin: '****-****-****-8392',
          voucher_initial_amount_cents: 100000,
          amount_redeemed_cents: 35000,
          fee_cents: 350,
          net_credited_cents: 34650,
          currency: 'MZN',
          was_split: true,
          change_voucher: {
            issued: true,
            serial_number: 'KSH-2026-00491823',
            amount_cents: 65000,
            sent_to_phone: '+258841234567',
          },
        },
      };

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Kesh-Event': 'voucher.redeemed',
          'X-Kesh-Delivery-Id': `del_${Date.now()}`,
          'X-Kesh-Timestamp': Math.floor(Date.now() / 1000).toString(),
          'X-Kesh-Signature': 't=' + Math.floor(Date.now() / 1000) + ',v1=mock_signature_for_test',
        },
        body: JSON.stringify(mockEvent),
      });

      const data = await res.json().catch(() => ({}));
      setTestResult({
        success: res.ok,
        status: res.status,
        response: data,
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        error: err.message,
      });
    } finally {
      setTestSending(false);
    }
  };

  const codeSnippets = {
    sdk: `import { KeshServerClient } from '@grupofixit/keshvoucher-sdk';

// 1. Inicializar SDK Oficial
const kesh = new KeshServerClient({
  publicKey: process.env.KESH_PUBLIC_KEY!,     // pk_live_kesh_...
  secretKey: process.env.KESH_SECRET_KEY!,     // sk_live_kesh_...
  webhookSecret: process.env.KESH_WH_SECRET!,  // whsec_kesh_...
  environment: 'PRODUCTION',                   // 'SANDBOX' | 'PRODUCTION'
});

// 2. Resgatar Voucher com Troco Automático (Split)
const resultado = await kesh.vouchers.redeem({
  pin: '4929-1823-9941-2018',
  amountCents: 35000,        // 350.00 MT
  allowSplitChange: true,    // Emite troco se o voucher for > 350 MT
  customerPhone: '+258841234567',
  merchantReference: 'BET_DEP_1001',
});

console.log('Creditado:', resultado.netCreditedCents / 100, 'MT');
if (resultado.wasSplit) {
  console.log('Novo PIN de Troco:', resultado.changeVoucher?.pin);
}`,
    go: `// Integração Direta via Go HTTP Client
package main

import (
    "bytes"
    "crypto/hmac"
    "crypto/sha256"
    "encoding/hex"
    "fmt"
    "net/http"
    "time"
)

func redeemKesh(pin string, amountCents int64) {
    ts := fmt.Sprintf("%d", time.Now().Unix())
    body := fmt.Sprintf(\`{"pin":"%s","amount_cents":%d,"allow_split_change":true}\`, pin, amountCents)
    canonical := fmt.Sprintf("%s.POST./api/v1/sdk/vouchers/redeem.%s", ts, body)

    mac := hmac.New(sha256.New, []byte("sk_live_..."))
    mac.Write([]byte(canonical))
    sig := hex.EncodeToString(mac.Sum(nil))

    req, _ := http.NewRequest("POST", "${API_BASE_URL}/api/v1/sdk/vouchers/redeem", bytes.NewBufferString(body))
    req.Header.Set("X-Kesh-Public-Key", "pk_live_...")
    req.Header.Set("X-Kesh-Timestamp", ts)
    req.Header.Set("X-Kesh-Signature", sig)
    req.Header.Set("X-Idempotency-Key", "idemp_uuid_v4")

    resp, _ := http.DefaultClient.Do(req)
    fmt.Println("Status:", resp.StatusCode)
}`,
    curl: `curl -X POST ${API_BASE_URL}/api/v1/sdk/vouchers/redeem \\
  -H "Content-Type: application/json" \\
  -H "X-Kesh-Public-Key: pk_live_kesh_elephantbet_demo_key_991823" \\
  -H "X-Kesh-Timestamp: 1793230000" \\
  -H "X-Kesh-Signature: 5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd" \\
  -H "X-Idempotency-Key: e9a2c1b4-4b5c-4a3b-8c1d-1e2f3a4b5c6d" \\
  -d '{
    "pin": "4929-1823-9941-2018",
    "amount_cents": 35000,
    "allow_split_change": true,
    "customer_phone": "+258841234567"
  }'`,
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho Executivo do Portal do Comerciante */}
      <div className="bg-gradient-to-r from-slate-950 via-teal-950 to-emerald-950 rounded-3xl p-6 text-white shadow-xl border border-teal-500/20">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-[10px] font-black uppercase tracking-wider">
              <Store className="w-3.5 h-3.5" />
              <span>Portal do Comerciante &amp; Integrações</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              {user?.full_name || 'Loja KeshVoucher'}
            </h2>
            <p className="text-xs text-teal-100/80">
              Receba pagamentos em loja (Token 6D, QR, NFC), gere Payment Links e integre a API M2M.
            </p>
          </div>
          <div className="bg-black/25 border border-white/10 rounded-2xl px-5 py-3 text-left lg:text-right shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-200 block">
              Saldo Comercial Disponível
            </span>
            <span className="text-2xl font-black tabular-nums text-white">
              {formatMT(balanceCents)} <span className="text-amber-300 text-sm">MT</span>
            </span>
          </div>
        </div>

        {/* Atalhos Comerciais 1-Clique */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-5 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => onNavigate?.('storepay')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left transition"
          >
            <QrCode className="w-4 h-4 text-emerald-300 mb-1" />
            <span className="text-xs font-extrabold block">Validar Token / QR</span>
          </button>
          <button
            type="button"
            onClick={() => openSmartNfcModal({ tab: 'charge' })}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left transition"
          >
            <Wifi className="w-4 h-4 text-amber-300 mb-1" />
            <span className="text-xs font-extrabold block">Cobrar por NFC</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('pillars')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left transition"
          >
            <Link2 className="w-4 h-4 text-teal-300 mb-1" />
            <span className="text-xs font-extrabold block">Payment Links</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('storepay')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left transition"
          >
            <Users className="w-4 h-4 text-sky-300 mb-1" />
            <span className="text-xs font-extrabold block">Recarregar Conta</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('enterprise')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left transition col-span-2 sm:col-span-1"
          >
            <Briefcase className="w-4 h-4 text-purple-300 mb-1" />
            <span className="text-xs font-extrabold block">Vouchers &amp; Lote</span>
          </button>
        </div>
      </div>

      {/* Credenciais & API Keys */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
          <div className="flex items-center space-x-2 text-emerald-600">
            <KeyRound className="w-5 h-5" />
            <h3 className="font-bold text-lg text-slate-900">Credenciais da API & Assinatura Criptográfica</h3>
          </div>
          <Link
            href="/api-docs"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold transition shadow-sm"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Documentação Interativa (Scalar)</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
        <p className="text-xs text-slate-500 mb-6">
          Utilize estas chaves no servidor da sua aplicação para autenticar operações via SDK ou chamadas HTTP diretas com HMAC-SHA256.
        </p>

        <div className="space-y-4">
          {/* Public Key */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Chave Pública (Public Key)
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="text"
                readOnly
                value={keys.publicKey}
                className="flex-1 px-3.5 py-2.5 font-mono text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />
              <button
                onClick={() => copyToClipboard(keys.publicKey, 'pk')}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition"
              >
                {copiedKey === 'pk' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'pk' ? 'Copiado!' : 'Copiar'}</span>
              </button>
            </div>
          </div>

          {/* Secret Key */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Chave Secreta (Secret Key — Guarde apenas no Servidor)
            </label>
            <div className="flex items-center space-x-2">
              <input
                type={showSecret ? 'text' : 'password'}
                readOnly
                value={keys.secretKey}
                className="flex-1 px-3.5 py-2.5 font-mono text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />
              <button
                onClick={() => setShowSecret(!showSecret)}
                className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition"
              >
                {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => copyToClipboard(keys.secretKey, 'sk')}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition"
              >
                {copiedKey === 'sk' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'sk' ? 'Copiado!' : 'Copiar'}</span>
              </button>
            </div>
          </div>

          {/* Webhook Secret */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Segredo do Webhook (Webhook Secret)
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="text"
                readOnly
                value={keys.webhookSecret}
                className="flex-1 px-3.5 py-2.5 font-mono text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />
              <button
                onClick={() => copyToClipboard(keys.webhookSecret, 'wh')}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition"
              >
                {copiedKey === 'wh' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'wh' ? 'Copiado!' : 'Copiar'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Webhooks & Simulador de Teste */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center space-x-2 text-blue-600 mb-1">
            <Webhook className="w-5 h-5" />
            <h3 className="font-bold text-base text-slate-900">Configuração de Webhooks Assíncronos</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Receba eventos de pagamentos instantâneos (ex: <code>voucher.redeemed</code>) com retentativas exponenciais de entrega.
          </p>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                URL de Notificação do Parceiro (Endpoint):
              </label>
              <input
                type="text"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <button
              onClick={handleTestWebhook}
              disabled={testSending}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center space-x-2"
            >
              <Send className={`w-3.5 h-3.5 ${testSending ? 'animate-bounce' : ''}`} />
              <span>{testSending ? 'Disparando evento...' : 'Disparar Teste de Webhook (voucher.redeemed)'}</span>
            </button>

            {testResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-mono ${
                  testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="font-bold mb-1">
                  {testResult.success ? `✓ Sucesso HTTP ${testResult.status}` : '✗ Falha no envio'}
                </div>
                <pre className="text-[11px] overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(testResult.response || testResult.error, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Snippets Interativos */}
        <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 text-white shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2 text-emerald-400">
              <Terminal className="w-5 h-5" />
              <h3 className="font-bold text-sm text-white">Exemplos de Código de Integração</h3>
            </div>

            <div className="flex space-x-1 bg-slate-800 p-1 rounded-lg">
              {(['sdk', 'go', 'curl'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveSnippetTab(tab)}
                  className={`px-2.5 py-1 text-xs font-bold rounded uppercase transition ${
                    activeSnippetTab === tab
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <pre className="flex-1 bg-slate-950 p-4 rounded-xl text-[11px] font-mono text-emerald-300 overflow-x-auto border border-slate-800 leading-relaxed">
            {codeSnippets[activeSnippetTab]}
          </pre>
        </div>
      </div>
    </div>
  );
};

