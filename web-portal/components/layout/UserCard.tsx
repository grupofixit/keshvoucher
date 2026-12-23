// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { UserProfile } from '../AuthContext';
import { TabType } from '../Header';
import { formatKeshIdDigits, formatMT } from '../../lib/api';
import {
  Copy,
  Check,
  Wallet,
  Scissors,
  Zap,
  ArrowDownCircle,
  QrCode,
} from 'lucide-react';

interface UserCardProps {
  user: UserProfile;
  balanceCents: number;
  onNavigate: (tab: TabType) => void;
}

export const UserCard: React.FC<UserCardProps> = ({
  user,
  balanceCents,
  onNavigate,
}) => {
  const [copied, setCopied] = useState(false);

  const keshIdDigits = formatKeshIdDigits(user.kesh_id);

  const handleCopy = async () => {
    if (keshIdDigits && keshIdDigits !== '—') {
      await navigator.clipboard.writeText(keshIdDigits);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const balanceMT = formatMT(balanceCents);

  return (
    <div className="user-card kesh-card-gradient flex flex-col lg:flex-row justify-between items-start lg:items-center rounded-2xl p-6 sm:p-8 gap-6 mb-8 text-white shadow-xl shadow-slate-950/20 ring-1 ring-amber-400/25 relative overflow-hidden">
      {/* Subtle Golden & Emerald Ambient Shimmer */}
      <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-amber-400/15 pointer-events-none blur-3xl" />
      <div className="absolute left-1/3 -bottom-24 w-80 h-80 rounded-full bg-emerald-400/10 pointer-events-none blur-3xl" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent pointer-events-none" />

      {/* Left Info: Greeting, Name, Saldo Disponível & Código Mãe */}
      <div className="left z-10 flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-emerald-100/85 text-xs sm:text-sm font-medium">
            Bem-vindo ao KeshVoucher
          </span>
          <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-300/30 tracking-wide">
            {user.role}
          </span>
        </div>

        <h2 className="text-white text-2xl sm:text-3xl font-extrabold mb-4 tracking-tight truncate">
          {user.full_name || user.username}
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          {/* Saldo Disponível */}
          <div className="inline-flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/15 ring-1 ring-amber-400/15">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/25 flex items-center justify-center border border-emerald-300/25">
              <Wallet className="w-4 h-4 text-amber-300" />
            </div>
            <div className="text-left">
              <span className="text-[10px] text-emerald-100/80 uppercase font-bold tracking-wider block leading-none mb-0.5">
                Saldo Disponível
              </span>
              <span className="text-lg sm:text-xl font-black text-white tabular-nums tracking-tight leading-none">
                {balanceMT} <span className="text-xs font-extrabold text-amber-300">MT</span>
              </span>
            </div>
          </div>

          {/* Código Mãe Copy Pill (somente dígitos) */}
          <div className="inline-flex items-center gap-2.5 bg-slate-950/30 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10">
            <span className="text-[11px] text-emerald-100/70 font-semibold">ID Mãe:</span>
            <span className="text-xs font-mono font-bold text-white tracking-wider tabular-nums">
              {keshIdDigits}
            </span>
            <button
              onClick={handleCopy}
              disabled={keshIdDigits === '—'}
              className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 text-emerald-100 hover:text-white transition relative"
              title="Copiar ID Mãe"
              aria-label="Copiar ID Mãe"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied && (
                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-950 text-[10px] font-bold text-amber-300 px-2 py-0.5 rounded-md shadow-lg border border-amber-400/30 whitespace-nowrap">
                  Copiado!
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right Quick Actions: 4 Signature Tiles */}
      <div className="right z-10 w-full lg:w-auto">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Quick Action 1: Depositar */}
          <button
            onClick={() => onNavigate('cashin')}
            className="flex flex-col items-center justify-center p-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/15 hover:border-amber-300/40 transition-all duration-200 hover:-translate-y-0.5 text-center group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-400/20 group-hover:bg-emerald-400/30 flex items-center justify-center mb-1.5 transition border border-white/10">
              <ArrowDownCircle className="w-4 h-4 text-emerald-200" />
            </div>
            <span className="text-[11px] font-bold text-white leading-tight">
              Depositar
            </span>
            <span className="text-[9px] text-emerald-100/75 mt-0.5">Cash-In</span>
          </button>

          {/* Quick Action 2: Pagar QR */}
          <button
            onClick={() => onNavigate('storepay')}
            className="flex flex-col items-center justify-center p-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/15 hover:border-amber-300/40 transition-all duration-200 hover:-translate-y-0.5 text-center group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-400/20 group-hover:bg-amber-400/30 flex items-center justify-center mb-1.5 transition border border-white/10">
              <QrCode className="w-4 h-4 text-amber-300" />
            </div>
            <span className="text-[11px] font-bold text-white leading-tight">
              Pagar QR
            </span>
            <span className="text-[9px] text-emerald-100/75 mt-0.5">Loja & Token</span>
          </button>

          {/* Quick Action 3: Split / Troco */}
          <button
            onClick={() => onNavigate('split')}
            className="flex flex-col items-center justify-center p-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/15 hover:border-amber-300/40 transition-all duration-200 hover:-translate-y-0.5 text-center group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-white/15 group-hover:bg-white/25 flex items-center justify-center mb-1.5 transition border border-white/10">
              <Scissors className="w-4 h-4 text-white" />
            </div>
            <span className="text-[11px] font-bold text-white leading-tight">
              Split / Troco
            </span>
            <span className="text-[9px] text-emerald-100/75 mt-0.5">KeshPin</span>
          </button>

          {/* Quick Action 4: Recargas VAS */}
          <button
            onClick={() => onNavigate('vas')}
            className="flex flex-col items-center justify-center p-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/15 hover:border-amber-300/40 transition-all duration-200 hover:-translate-y-0.5 text-center group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-400/20 group-hover:bg-amber-400/30 flex items-center justify-center mb-1.5 transition border border-white/10">
              <Zap className="w-4 h-4 text-amber-300" />
            </div>
            <span className="text-[11px] font-bold text-white leading-tight">
              Recargas VAS
            </span>
            <span className="text-[9px] text-emerald-100/75 mt-0.5">Credelec</span>
          </button>
        </div>
      </div>
    </div>
  );
};

