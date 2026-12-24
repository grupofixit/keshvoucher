// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TabType } from '../Header';
import {
  Search,
  ArrowDownCircle,
  QrCode,
  CreditCard,
  History,
  Scissors,
  Zap,
  Sparkles,
  Compass,
  Smartphone,
  Printer,
  Code2,
  Briefcase,
  ShieldCheck,
  User,
  BookOpen,
  CornerDownLeft,
  X,
} from 'lucide-react';

export interface CommandPaletteProps {
  /** Whether the quick-jump dialog is visible. */
  isOpen: boolean;
  /** Callback to close the palette. */
  onClose: () => void;
  /** Current user's role for filtering available actions. */
  userRole: string;
  /** Callback when a command is chosen. */
  onSelectTab: (tab: TabType) => void;
}

interface CommandItem {
  id: TabType;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
}

const ALL_COMMANDS: CommandItem[] = [
  { id: 'home', label: 'Início (Home Dashboard)', hint: 'Saldo, Quick Send, Vouchers e Extrato', keywords: 'inicio home dashboard resumo quick send', icon: Compass, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'pocket', label: 'My Pocket (Meus KeshPins)', hint: 'Ativos, Usados, Expirados e Tickets', keywords: 'pocket meus vouchers keshpin tickets cupoes', icon: Scissors, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'contacts', label: 'Contactos & Favoritos', hint: 'Livro de contactos e envio rápido', keywords: 'contactos favoritos amigos pessoas quick send', icon: User, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'groups', label: 'Carteiras de Grupo', hint: 'Família, Amigos e Trabalho partilhado', keywords: 'grupos familia amigos trabalho carteira partilhada', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'escrow', label: 'Garantia (Compra Segura)', hint: 'Retenção até entrega confirmada', keywords: 'garantia escrow p2p compra venda disputa', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'paybill', label: 'Pagamentos / Pay Bill (Demo)', hint: 'Credelec EDM, FIPAG, DStv, Recargas', keywords: 'paybill pagamentos servicos credelec fipag agua dstv gotv zap', icon: Zap, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'storepay', label: 'Transferir / Pagar (QR 120s & NFC)', hint: 'Numpad, QR Dinâmico, Código, NFC', keywords: 'pagar transferir receber qr aproximar nfc loja codigo', icon: QrCode, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'cashin', label: 'Depositar na Carteira (Cash-In)', hint: 'M-Pesa, e-Mola, mKesh, KeshPin', keywords: 'depositar topup cashin mpesa emola mkesh', icon: ArrowDownCircle, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'card', label: 'Cartão Virtual Kesh (KVC)', hint: 'Código de barras, NFC, Horizontal', keywords: 'cartao card kvc barcode nfc congelar', icon: CreditCard, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'split', label: 'Split / Troco & Merge', hint: 'Fracionar ou juntar KeshPins', keywords: 'split troco merge dividir juntar keshpin voucher', icon: Scissors, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'history', label: 'Histórico & Rastreio SHA-256', hint: 'Recibos e fingerprint auditável', keywords: 'historico extrato recibo fingerprint rastreio', icon: History, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'vas', label: 'Recargas & Credelec (VAS)', hint: 'Vodacom, Movitel, TMcel, EDM', keywords: 'vas credelec recarga dados saldo energia edm', icon: Zap, roles: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'pillars', label: 'Hub 8 Pilares', hint: 'Verificar PIN, Gift, Cash-Out, Links', keywords: 'gift verificar cashout levantar payment link breakage', icon: Compass, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'arcade', label: 'Kesh Arcade', hint: 'Roda da sorte & prémios', keywords: 'arcade jogo roda premio spin', icon: Sparkles, roles: ['SUPER_ADMIN', 'CONSUMER'] },
  { id: 'ussd', label: 'Simulador USSD (*777#)', hint: 'Modo offline & registo rápido', keywords: 'ussd 777 offline telefone', icon: Smartphone, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'agent', label: 'Terminal POS do Agente', hint: 'Emitir talão & recarga direta', keywords: 'pos agente talao emitir', icon: Printer, roles: ['SUPER_ADMIN', 'AGENT_POS'] },
  { id: 'developer', label: 'Portal Developer & API', hint: 'Chaves SDK & Webhooks', keywords: 'dev developer api sdk webhook', icon: Code2, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN'] },
  { id: 'enterprise', label: 'Operações Pro', hint: 'Batch, DLQ & Sub-agentes', keywords: 'batch dlq subagente pro enterprise', icon: Briefcase, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'] },
  { id: 'backoffice', label: 'Backoffice FixIT', hint: 'Custódia Escrow & reconciliação', keywords: 'backoffice admin escrow reconciliacao', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
  { id: 'verifications', label: 'Verificar Contas', hint: 'Aprovar registos de clientes, agentes e comerciantes', keywords: 'verificar contas registo aprovar kyc admin agente comerciante cliente', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
  { id: 'profile', label: 'Perfil, KYC & PIN Transacional', hint: 'Upgrade de conta e NFC Tap', keywords: 'perfil kyc seguranca pin upgrade senha', icon: User, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'docs', label: 'Como Usar o KeshVoucher', hint: 'Guia rápido e códigos', keywords: 'ajuda guia docs como usar suporte', icon: BookOpen, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  userRole,
  onSelectTab,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const allowed = ALL_COMMANDS.filter((c) => c.roles.includes(userRole));
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q) ||
        c.keywords.includes(q)
    );
  }, [query, userRole]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        onSelectTab(filtered[selectedIndex].id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, selectedIndex, onClose, onSelectTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-slate-950/55 backdrop-blur-sm animate-kesh-pop"
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa rápida de ações KeshVoucher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
          <Search className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para ação... (ex: pagar, depositar, cartão, credelec)"
            className="flex-1 text-sm font-medium text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pesquisa"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Nenhuma ação encontrada para “{query}”.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectTab(item.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition ${
                    isSelected
                      ? 'bg-emerald-50 text-emerald-950'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold truncate">{item.label}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.hint}</p>
                    </div>
                  </div>
                  {isSelected && (
                    <CornerDownLeft className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer hint */}
        <div className="hidden sm:flex items-center justify-between px-4 py-2 bg-slate-50 border-t border-slate-100 text-[10px] font-semibold text-slate-400">
          <span>↑↓ navegar • Enter abrir • Esc fechar</span>
          <span className="text-emerald-700 font-bold">KeshVoucher Quick Jump</span>
        </div>
      </div>
    </div>
  );
};
