// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Sparkles,
  Scissors,
  QrCode,
  CreditCard,
  History,
  ShieldCheck,
  Store,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Hash,
  Smartphone,
  ArrowRightLeft,
  Lock,
  Radio,
} from 'lucide-react';

export type DocSectionId =
  | 'inicio'
  | 'vouchers'
  | 'pagar'
  | 'cartao'
  | 'historico'
  | 'seguranca'
  | 'agentes';

interface DocsSectionProps {
  initialSection?: string;
}

interface DocNavItem {
  id: DocSectionId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DOC_SECTIONS: DocNavItem[] = [
  {
    id: 'inicio',
    label: 'Primeiros Passos',
    shortLabel: 'Início',
    subtitle: 'O que é o Kesh (1 Kesh = 1 MT)',
    icon: Sparkles,
  },
  {
    id: 'vouchers',
    label: 'Vouchers & KeshPin',
    shortLabel: 'Vouchers',
    subtitle: 'Split/Troco e Combinar (Merge)',
    icon: Scissors,
  },
  {
    id: 'pagar',
    label: 'Pagar & Receber',
    shortLabel: 'Pagar',
    subtitle: 'Numpad, Código 6D, QR & Radar',
    icon: QrCode,
  },
  {
    id: 'cartao',
    label: 'Cartão Virtual Kesh',
    shortLabel: 'Cartão',
    subtitle: 'KVC-8D, NFC Tap & Aprovação',
    icon: CreditCard,
  },
  {
    id: 'historico',
    label: 'Notificações & Rastreio',
    shortLabel: 'Rastreio',
    subtitle: 'SHA-256 & Handshake 2 fases',
    icon: History,
  },
  {
    id: 'seguranca',
    label: 'Segurança & PIN',
    shortLabel: 'Segurança',
    subtitle: 'Sessão 5 min & Anti-Phishing',
    icon: ShieldCheck,
  },
  {
    id: 'agentes',
    label: 'Agentes, Lojas & KYC',
    shortLabel: 'Agentes',
    subtitle: 'Contas Pro/Business & Níveis',
    icon: Store,
  },
];

const CODE_REFERENCE_ROWS = [
  {
    name: 'ID Mãe',
    format: '6 dígitos',
    example: '482910',
    usage: 'Identificação curta da conta principal KeshVoucher.',
  },
  {
    name: 'Token Loja',
    format: '6 dígitos',
    example: '739204',
    usage: 'Código rápido de balcão para pagar ou receber em loja.',
  },
  {
    name: 'Cartão KVC',
    format: '8 dígitos',
    example: 'KVC-12345678',
    usage: 'Referência pública do Cartão Virtual Kesh.',
  },
  {
    name: 'Cartão / KeshPin',
    format: '16 dígitos',
    example: '4829-1034-5678-9012',
    usage: 'Voucher de valor com dígito verificador Luhn (protegido por HMAC-SHA256).',
  },
  {
    name: 'Telefone',
    format: '9 dígitos',
    example: '841234567',
    usage: 'Número móvel Moçambique (Vodacom, Movitel, Tmcel).',
  },
];

const VALID_IDS = new Set<string>(DOC_SECTIONS.map((s) => s.id));

export const DocsSection: React.FC<DocsSectionProps> = ({ initialSection }) => {
  const resolveSection = (val?: string): DocSectionId =>
    val && VALID_IDS.has(val) ? (val as DocSectionId) : 'inicio';

  const [activeId, setActiveId] = useState<DocSectionId>(() => resolveSection(initialSection));

  useEffect(() => {
    if (initialSection && VALID_IDS.has(initialSection)) {
      setActiveId(initialSection as DocSectionId);
    }
  }, [initialSection]);

  const activeIndex = DOC_SECTIONS.findIndex((s) => s.id === activeId);
  const currentMeta = DOC_SECTIONS[activeIndex] || DOC_SECTIONS[0];
  const prevSection = activeIndex > 0 ? DOC_SECTIONS[activeIndex - 1] : null;
  const nextSection =
    activeIndex < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[activeIndex + 1] : null;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 text-white p-6 sm:p-8 shadow-lg shadow-emerald-950/15 border border-emerald-800/60">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Central de Ajuda KeshVoucher</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Como usar o KeshVoucher
            </h2>
            <p className="text-sm text-emerald-100/85 leading-relaxed">
              Guia rápido e visual para pagar, dividir vouchers, usar o Cartão Virtual e proteger a sua conta em Moçambique — sempre com paridade{' '}
              <span className="font-extrabold text-amber-300">1 Kesh = 1 MT</span>.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-3 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black text-lg shadow-sm">
              K
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-200">
                Paridade Fixa
              </p>
              <p className="text-sm font-black text-white">1 Kesh = 1,00 MT</p>
            </div>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-emerald-500/15 blur-2xl" />
        <div className="pointer-events-none absolute -left-8 -bottom-16 w-48 h-48 rounded-full bg-amber-400/10 blur-2xl" />
      </div>

      {/* Main Layout: Sidebar Nav + Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Navigation Pills (Horizontal scroll on mobile, sticky sidebar on desktop) */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[88px]">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm">
            <p className="hidden lg:block px-3 pt-1 pb-2 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
              Tópicos do Guia (7)
            </p>
            <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0 hide-scrollbar">
              {DOC_SECTIONS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all whitespace-nowrap lg:whitespace-normal shrink-0 lg:w-full ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                        : 'text-slate-600 hover:bg-emerald-50/70 hover:text-emerald-900'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white/15 text-amber-300'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight truncate">
                        <span className="lg:hidden">{item.shortLabel}</span>
                        <span className="hidden lg:inline">{item.label}</span>
                      </p>
                      <p
                        className={`hidden lg:block text-[10px] truncate mt-0.5 ${
                          isActive ? 'text-emerald-100' : 'text-slate-400'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Active Section Card */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            {/* Section Header */}
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/25 shrink-0">
                <currentMeta.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700">
                  Secção {activeIndex + 1} de {DOC_SECTIONS.length}
                </p>
                <h3 className="text-lg font-black text-slate-900 leading-tight">
                  {currentMeta.label}
                </h3>
              </div>
            </div>

            {/* Section Body */}
            <div className="p-6 space-y-5">
              {activeId === 'inicio' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    O <strong className="text-slate-900">KeshVoucher</strong> é uma moeda digital e rede de vouchers em Moçambique onde{' '}
                    <strong className="text-emerald-700">1 Kesh = 1 MT</strong>. Todos os saldos são processados com precisão exata em centavos (inteiros), sem arredondamentos inesperados.
                  </p>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4 space-y-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                        Complementar
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">
                        Funciona com M-Pesa, e-Mola & mKesh
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Não substitui a sua carteira móvel — permite carregar via Top-Up, pagar em loja e fracionar trocos em segundos.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">
                        Offline & USSD
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">
                        *777# e Talão POS
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Compre um KeshPin em papel num agente e resgate pela web, app ou pelo simulador USSD <strong>*777#</strong>.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                        Instantâneo
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">
                        Partidas Dobradas
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Cada movimento regista débito e crédito auditável no livro-razão (Ledger) sem perdas nem duplicações.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-emerald-950 leading-relaxed">
                      <strong>Dica rápida:</strong> Clique no ícone circular <strong>(i)</strong> no topo de qualquer ecrã para ver um resumo instantâneo e abrir diretamente o capítulo correspondente aqui no guia.
                    </p>
                  </div>
                </>
              )}

              {activeId === 'vouchers' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Um <strong className="text-slate-900">KeshPin</strong> é um código numérico de{' '}
                    <strong className="text-emerald-700">16 dígitos</strong> (formato{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-mono">
                      XXXX-XXXX-XXXX-XXXX
                    </code>
                    ) com dígito verificador <strong>Luhn</strong> para validar erros de digitação instantaneamente.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-sm">
                        <Scissors className="w-4 h-4" />
                        <span>Split & Troco Digital</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Tem um voucher de <strong>500 MT</strong> e quer pagar apenas <strong>150 MT</strong>? Use o <strong>Split</strong>: paga o valor exato e recebe um novo KeshPin de troco de <strong>350 MT</strong> na hora.
                      </p>
                      <ul className="space-y-1 text-[11px] text-slate-700">
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>O PIN original é anulado dentro da mesma transação SQL.</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Pode enviar o troco diretamente por SMS ao destinatário.</span>
                        </li>
                      </ul>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-amber-700 font-extrabold text-sm">
                        <ArrowRightLeft className="w-4 h-4" />
                        <span>Combinar (Merge)</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Junte vários vouchers pequenos (ex.: <strong>50 MT + 100 MT + 150 MT</strong>) num único saldo na sua carteira ou num só KeshPin de <strong>300 MT</strong> para facilitar compras maiores.
                      </p>
                      <ul className="space-y-1 text-[11px] text-slate-700">
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          <span>Zero perda de centavos na junção.</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          <span>Número de série público (ex.: KSH-2026-...) para suporte.</span>
                        </li>
                      </ul>
                    </div>
                  </div>
                </>
              )}

              {activeId === 'pagar' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    A área <strong className="text-slate-900">Pagar na Loja QR (KeshPay)</strong> oferece 4 formas rápidas e intuitivas de pagar ou receber em <strong className="text-emerald-700">MT</strong>:
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold text-emerald-800 mb-1">
                        1. Cash App Numpad
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Teclado numérico amplo em ecrã limpo para digitar o montante em <strong>MT</strong> sem distrações e confirmar em um toque.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold text-emerald-800 mb-1">
                        2. Código 6D (Token Loja)
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Introduza o <strong>Token Loja de 6 dígitos</strong> ditado pelo caixa ou mostrado no terminal POS para liquidar a compra.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold text-emerald-800 mb-1">
                        3. Meu QR
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Mostre o seu código QR pessoal ou de comerciante para que outra pessoa leia e transfira diretamente para a sua carteira.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold text-emerald-800 mb-1 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-amber-600" />
                        <span>4. Aproximação (Radar)</span>
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Detete vendedores ou utilizadores KeshVoucher próximos para agilizar pagamentos presenciais sem ditar números longos.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {activeId === 'cartao' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    O <strong className="text-slate-900">Cartão Virtual Kesh</strong> identifica-se pelo prefixo{' '}
                    <code className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-bold">
                      KVC-
                    </code>{' '}
                    seguido de <strong>8 dígitos</strong> (ex.: <code className="font-mono text-xs">KVC-12345678</code>) e permite pagamentos rápidos em loja física ou online.
                  </p>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                        Modo Horizontal
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Rode ou expanda o cartão para ecrã inteiro em formato horizontal, ideal para leitura do código de barras no scanner da loja.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                        NFC Tap
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Aproxime o dispositivo num terminal compatível para iniciar a cobrança protegida pelo seu PIN e limites diários.
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-emerald-900 uppercase tracking-wide">
                        Aprovação estilo Capitec
                      </h4>
                      <p className="text-xs text-emerald-900/80 leading-relaxed">
                        Receba um pedido instantâneo no ecrã com o nome da loja e valor em <strong>MT</strong>. Só é debitado depois de tocar em <strong>Aprovar</strong>.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {activeId === 'historico' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Todas as operações ficam guardadas num extrato imutável com contraparte, canal, data/hora e prova criptográfica auditável.
                  </p>
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex items-start gap-3">
                      <Hash className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">
                          tx_fingerprint (SHA-256)
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                          Cada transação gera uma impressão digital única <strong>SHA-256</strong> que permite confirmar com qualquer loja ou suporte que o comprovativo não foi alterado.
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex items-start gap-3">
                      <ArrowRightLeft className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">
                          Handshake em 2 Fases
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                          Primeiro a operação cria uma intenção protegida (<strong>Fase 1: Reserva / Pedido</strong>); depois, mediante validação de idempotência e confirmação do utilizador, liquida e notifica ambas as partes (<strong>Fase 2: Commit & Notificação</strong>).
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeId === 'seguranca' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    A segurança da sua carteira KeshVoucher combina controlos no servidor e proteções automáticas no seu dispositivo.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-slate-900 font-extrabold text-xs">
                        <Lock className="w-4 h-4 text-emerald-600" />
                        <span>PIN Transacional & Criptografia</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Operações sensíveis exigem o seu <strong>PIN transacional</strong>. Nenhum KeshPin é guardado em texto limpo — usamos <strong>HMAC-SHA256</strong> com chave secreta no servidor.
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                        <Smartphone className="w-4 h-4 text-amber-600" />
                        <span>Sessão Automática (5 min)</span>
                      </div>
                      <p className="text-xs text-amber-950/80 leading-relaxed">
                        Por proteção, se ficar <strong>5 minutos sem atividade</strong>, a sessão é encerrada automaticamente para impedir acessos indevidos caso deixe o ecrã aberto.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-rose-900 leading-relaxed">
                      <strong>Anti-Phishing:</strong> A equipa do Grupo FixIT / KeshVoucher <strong>nunca</strong> pede o seu PIN de 4–6 dígitos nem o seu KeshPin completo de 16 dígitos por SMS, chamada ou WhatsApp. Em caso de dúvida, bloqueie pelo <strong>serial_number</strong> público (Hot-Cancel).
                    </div>
                  </div>
                </>
              )}

              {activeId === 'agentes' && (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    O ecossistema KeshVoucher suporta consumidores, agentes de rua, lojas comerciais e integrações API empresariais com níveis claros de permissão e KYC.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-emerald-800 uppercase">
                        Agentes & Terminal POS
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Emitem talões térmicos com KeshPin, fazem recarga direta em carteiras e gerem o <strong>Float</strong> de sub-agentes com total transparência de comissões.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-emerald-800 uppercase">
                        Lojas & Contas Pro/Business
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Recebem por <strong>Token Loja 6D</strong> ou QR, automatizam lotes (Batch Minting), consultam Webhooks/DLQ e integram o SDK oficial no seu sistema.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                    <h4 className="text-xs font-extrabold text-emerald-900 mb-1">
                      Verificação KYC (Conheça o Seu Cliente)
                    </h4>
                    <p className="text-xs text-emerald-900/80 leading-relaxed">
                      Atualize os seus dados no separador <strong>Perfil & Segurança</strong> ou via <strong>*777#</strong> para desbloquear limites superiores em <strong>MT</strong>, levantamentos e funcionalidades empresariais.
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Footer Prev/Next Navigation */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
              {prevSection ? (
                <button
                  type="button"
                  onClick={() => setActiveId(prevSection.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 bg-white transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{prevSection.shortLabel}</span>
                </button>
              ) : (
                <div />
              )}

              {nextSection ? (
                <button
                  type="button"
                  onClick={() => setActiveId(nextSection.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-600/20 transition"
                >
                  <span>Próximo: {nextSection.shortLabel}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveId('inicio')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 transition"
                >
                  <span>Voltar ao Início</span>
                </button>
              )}
            </div>
          </div>

          {/* Reference Table: Códigos KeshVoucher sem confusão */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-black text-slate-900">
                  Códigos KeshVoucher sem confusão
                </h3>
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200/80">
                Referência Rápida
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 bg-white">
                    <th className="px-6 py-3">Código</th>
                    <th className="px-4 py-3">Tamanho</th>
                    <th className="px-4 py-3">Exemplo</th>
                    <th className="px-6 py-3">Para que serve</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {CODE_REFERENCE_ROWS.map((row) => (
                    <tr key={row.name} className="hover:bg-emerald-50/40 transition-colors">
                      <td className="px-6 py-3 font-extrabold text-slate-900 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-bold text-[11px]">
                          {row.format}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                        {row.example}
                      </td>
                      <td className="px-6 py-3 text-slate-600">{row.usage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
