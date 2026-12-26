// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TabType } from '../Header';
import { openSmartNfcModal } from '../nfc/useSmartNfcSession';
import { canAccessTab, normalizeRole } from '../../lib/roles';
import {
  Search,
  Home,
  ArrowDownCircle,
  Send,
  CreditCard,
  History,
  Scissors,
  Zap,
  Sparkles,
  Gift,
  Smartphone,
  Printer,
  Code2,
  Briefcase,
  ShieldCheck,
  User,
  BookOpen,
  CornerDownLeft,
  X,
  Wifi,
  Ticket,
  Users,
  Lock,
  Receipt,
  Contact,
  UserCheck,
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
  id: string;
  tab?: TabType;
  action?: 'nfc_tap' | 'nfc_charge';
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
}

const ALL_COMMANDS: CommandItem[] = [
  { id: 'action_nfc_tap', action: 'nfc_tap', label: 'Aproximar / Smart NFC (Pagar ou Receber)', hint: 'Abrir pagamento por aproximação 1:1 instantâneo', keywords: 'nfc tap aproximar contactless codigo 4d', icon: Wifi, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'action_nfc_charge', action: 'nfc_charge', label: 'Cobrar por Smart NFC', hint: 'Gerar cobrança 1:1 por aproximação ou código 4D', keywords: 'cobrar nfc tap aproximacao pos cliente', icon: Wifi, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'home', tab: 'home', label: 'Início', hint: 'Saldo, envio rápido, vouchers ativos e últimas transações', keywords: 'inicio home resumo carteira', icon: Home, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'storepay', tab: 'storepay', label: 'Enviar & Receber', hint: 'Transferências @user, QR dinâmico 120s e Token 6D de loja', keywords: 'enviar pagar transferir receber qr loja codigo', icon: Send, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'cashin', tab: 'cashin', label: 'Depositar & KeshPin', hint: 'M-Pesa, e-Mola, mKesh, SIMOrede, resgatar ou gerar KeshPin', keywords: 'depositar topup cashin mpesa emola mkesh keshpin gerar juntar', icon: ArrowDownCircle, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'card', tab: 'card', label: 'Cartão Virtual', hint: 'Código de barras presencial, modo horizontal e aprovação por PIN', keywords: 'cartao virtual barcode congelar', icon: CreditCard, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'paybill', tab: 'paybill', label: 'Pagar Serviços', hint: 'Credelec EDM, Água FIPAG, DStv, GOtv, Zap e recargas', keywords: 'pagar servicos contas credelec fipag agua dstv gotv zap recarga', icon: Receipt, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'history', tab: 'history', label: 'Extrato', hint: 'Movimentos completos e comprovativos verificáveis', keywords: 'extrato historico recibo comprovativo', icon: History, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'pocket', tab: 'pocket', label: 'Meus Vouchers', hint: 'KeshPins ativos, utilizados, bilhetes e cupões', keywords: 'vouchers meus keshpin bilhetes cupoes', icon: Ticket, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'pillars', tab: 'pillars', label: 'Presentes, Links & Saque', hint: 'Verificar PIN, Vouchers Presente WhatsApp, Links e levantamento', keywords: 'presentes gift verificar saque levantar links cobranca', icon: Gift, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'split', tab: 'split', label: 'Dividir & Juntar PINs', hint: 'Fracionar voucher para troco ou consolidar vários KeshPins', keywords: 'dividir juntar troco split merge keshpin voucher', icon: Scissors, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'groups', tab: 'groups', label: 'Carteiras de Grupo', hint: 'Xitique, família, amigos e trabalho com saldo partilhado', keywords: 'grupos xitique familia amigos trabalho carteira partilhada', icon: Users, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'escrow', tab: 'escrow', label: 'Compra Protegida', hint: 'Pagamento retido em garantia até confirmação de entrega', keywords: 'compra protegida garantia encomenda segura', icon: Lock, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'contacts', tab: 'contacts', label: 'Contactos', hint: 'Livro de contactos favoritos para envio em 1 toque', keywords: 'contactos favoritos amigos pessoas', icon: Contact, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'vas', tab: 'vas', label: 'Pacotes & Recargas', hint: 'Vodacom, Movitel, TMcel e pacotes diretos', keywords: 'pacotes recargas dados saldo vodacom movitel tmcel', icon: Zap, roles: ['SUPER_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'arcade', tab: 'arcade', label: 'Roda de Prémios', hint: 'Giros promocionais com prémios em Kesh', keywords: 'roda premios giros sorte', icon: Sparkles, roles: ['SUPER_ADMIN', 'CONSUMER'] },
  { id: 'ussd', tab: 'ussd', label: 'Simulador *777#', hint: 'Menu interativo USSD para telemóveis sem internet', keywords: 'ussd 777 offline telefone', icon: Smartphone, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'agent', tab: 'agent', label: 'Portal do Agente (POS)', hint: 'Emitir talão KeshPin, recargas, float e atendimento presencial', keywords: 'pos agente talao emitir terminal portal', icon: Printer, roles: ['SUPER_ADMIN', 'AGENT_POS'] },
  { id: 'enterprise', tab: 'enterprise', label: 'Operações em Lote', hint: 'Emissão corporativa em massa e gestão de sub-agentes', keywords: 'lote corporativo subagente empresas', icon: Briefcase, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS'] },
  { id: 'developer', tab: 'developer', label: 'Portal do Comerciante & API', hint: 'Resumo da loja, chaves de API, SDK oficial e webhooks', keywords: 'api integracoes sdk webhook chaves comerciante loja', icon: Code2, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN'] },
  { id: 'backoffice', tab: 'backoffice', label: 'Admin Dashboard', hint: 'Custódia, utilizadores & roles, taxas, governança e liquidação', keywords: 'backoffice admin dashboard custodia taxas reconciliacao roles utilizadores', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'AUDITOR'] },
  { id: 'verifications', tab: 'verifications', label: 'Aprovar Contas', hint: 'Confirmar ou recusar registos de clientes, agentes e lojas', keywords: 'aprovar verificar contas registo admin agente comerciante', icon: UserCheck, roles: ['SUPER_ADMIN', 'AUDITOR'] },
  { id: 'profile', tab: 'profile', label: 'Configurações', hint: 'Perfil, PIN de segurança, limites, NFC e privacidade', keywords: 'configuracoes perfil seguranca pin limites senha privacidade', icon: User, roles: ['SUPER_ADMIN', 'AUDITOR', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
  { id: 'docs', tab: 'docs', label: 'Ajuda & Guia', hint: 'Guia prático de utilização do KeshVoucher', keywords: 'ajuda guia como usar suporte', icon: BookOpen, roles: ['SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'CONSUMER'] },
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
    const role = normalizeRole(userRole);
    const allowed = ALL_COMMANDS.filter((c) =>
      c.tab ? canAccessTab(role, c.tab) : c.roles.includes(role)
    );
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q) ||
        c.keywords.includes(q)
    );
  }, [query, userRole]);

  const executeItem = (item: CommandItem) => {
    onClose();
    if (item.action === 'nfc_tap') {
      openSmartNfcModal({ tab: 'tap' });
      return;
    }
    if (item.action === 'nfc_charge') {
      openSmartNfcModal({ tab: 'charge' });
      return;
    }
    if (item.tab) {
      onSelectTab(item.tab);
    }
  };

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
        executeItem(filtered[selectedIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, filtered, selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-14 sm:pt-24 px-3.5 sm:px-4 bg-slate-950/55 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa rápida KeshVoucher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-slide-up"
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
            placeholder="Pesquisar funcionalidade... (ex: nfc, enviar, depositar, credelec)"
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
              Nenhuma funcionalidade encontrada para “{query}”.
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
                  onClick={() => executeItem(item)}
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
                          : item.action
                          ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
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
          <span className="text-emerald-700 font-bold">Acesso Rápido KeshVoucher</span>
        </div>
      </div>
    </div>
  );
};
