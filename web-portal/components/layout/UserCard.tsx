// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { UserProfile, useAuth } from '../AuthContext';
import { TabType } from '../Header';
import { openSmartNfcModal } from '../nfc/useSmartNfcSession';
import { formatKeshIdDigits, formatMT } from '../../lib/api';
import {
  Copy,
  Check,
  Wifi,
  ArrowDownCircle,
  Send,
  CreditCard,
  Eye,
  EyeOff,
} from 'lucide-react';

export interface UserCardProps {
  user: UserProfile;
  balanceCents: number;
  onNavigate: (tab: TabType) => void;
}

export const UserCard: React.FC<UserCardProps> = ({
  user,
  balanceCents,
  onNavigate,
}) => {
  const { hideBalance, toggleHideBalance } = useAuth();
  const [copied, setCopied] = useState(false);

  const keshIdDigits = formatKeshIdDigits(user.kesh_id);

  const handleCopy = async () => {
    if (keshIdDigits && keshIdDigits !== '—') {
      await navigator.clipboard.writeText(keshIdDigits);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const firstName = (user.full_name || user.username || 'Utilizador').split(' ')[0];
  const balanceMT = formatMT(balanceCents);

  return (
    <section
      aria-label="Resumo da carteira KeshVoucher"
      className="user-card kesh-card-gradient rounded-3xl p-5 sm:p-7 mb-5 text-white shadow-xl shadow-slate-950/15 ring-1 ring-amber-400/20 relative overflow-hidden"
    >
      {/* Subtle Ambient Glow */}
      <div className="absolute -right-14 -top-14 w-56 h-56 rounded-full bg-amber-400/15 pointer-events-none blur-3xl" />
      <div className="absolute left-1/4 -bottom-24 w-72 h-72 rounded-full bg-emerald-400/10 pointer-events-none blur-3xl" />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        {/* Left: Calm Balance Hero */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-emerald-100/80 text-xs font-medium">
              Olá, <strong className="text-white font-bold">{firstName}</strong>
            </span>
            {keshIdDigits !== '—' && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/30 hover:bg-slate-950/45 border border-white/10 text-[10px] font-mono font-bold text-emerald-100 transition"
                title="Copiar ID Mãe"
                aria-label={`Copiar ID Mãe ${keshIdDigits}`}
              >
                <span>ID {keshIdDigits}</span>
                {copied ? (
                  <Check className="w-3 h-3 text-amber-300" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3 text-emerald-200/80" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 mt-2">
            <div>
              <span className="text-[10px] text-emerald-100/70 uppercase font-bold tracking-widest block">
                Saldo disponível
              </span>
              <div className="text-3xl sm:text-4xl font-black text-white tabular-nums tracking-tight leading-tight">
                {hideBalance ? (
                  <span aria-label="Saldo oculto">••••••</span>
                ) : (
                  <>
                    {balanceMT}{' '}
                    <span className="text-base sm:text-lg font-extrabold text-amber-300">MT</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleHideBalance}
              aria-label={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
              title={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
              className="mt-3 p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-emerald-100 hover:text-white transition min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              {hideBalance ? (
                <Eye className="w-4 h-4" aria-hidden="true" />
              ) : (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Right: 4 Crisp 1-Click Actions (44px+ WCAG Touch Targets) */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => onNavigate('storepay')}
            className="flex flex-col items-center justify-center min-h-[72px] px-2 sm:px-4 py-2.5 rounded-2xl bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-300/30 transition active:scale-95"
          >
            <Send className="w-5 h-5 text-amber-300 mb-1" aria-hidden="true" />
            <span className="text-[11px] font-bold text-white whitespace-nowrap">Enviar</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('cashin')}
            className="flex flex-col items-center justify-center min-h-[72px] px-2 sm:px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 transition active:scale-95"
          >
            <ArrowDownCircle className="w-5 h-5 text-emerald-200 mb-1" aria-hidden="true" />
            <span className="text-[11px] font-bold text-white whitespace-nowrap">Depositar</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('card')}
            className="flex flex-col items-center justify-center min-h-[72px] px-2 sm:px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 transition active:scale-95"
          >
            <CreditCard className="w-5 h-5 text-white mb-1" aria-hidden="true" />
            <span className="text-[11px] font-bold text-white whitespace-nowrap">Cartão</span>
          </button>

          <button
            type="button"
            onClick={() => openSmartNfcModal({ tab: 'tap' })}
            className="flex flex-col items-center justify-center min-h-[72px] px-2 sm:px-4 py-2.5 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/30 transition active:scale-95"
          >
            <Wifi className="w-5 h-5 text-amber-300 mb-1" aria-hidden="true" />
            <span className="text-[11px] font-bold text-white whitespace-nowrap">Smart NFC</span>
          </button>
        </div>
      </div>
    </section>
  );
};
