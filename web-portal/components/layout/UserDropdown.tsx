// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useRef, useEffect } from 'react';
import { UserProfile } from '../AuthContext';
import { formatMozPhoneLocal, formatUserHandle } from '../../lib/api';
import { TabType } from '../Header';
import {
  User,
  Shield,
  LogOut,
  ChevronDown,
  Sparkles,
} from 'lucide-react';

interface UserDropdownProps {
  user: UserProfile | null;
  onLogout: () => void;
  onSwitchTab: (tab: TabType) => void;
  onOpenSecurity: () => void;
}

export const UserDropdown: React.FC<UserDropdownProps> = ({
  user,
  onLogout,
  onSwitchTab,
  onOpenSecurity,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const initials = user.full_name
    ? user.full_name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : (user.username || 'KV').slice(0, 2).toUpperCase();

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-slate-900 text-amber-300 border-slate-800';
      case 'MERCHANT_ADMIN':
        return 'bg-teal-50 text-teal-800 border-teal-200';
      case 'AGENT_POS':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      default:
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2.5 p-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 transition-all shadow-sm"
      >
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-xs flex items-center justify-center shadow-inner ring-1 ring-amber-400/20">
          {initials}
        </div>
        <div className="text-left hidden md:block">
          <p className="text-xs font-bold text-slate-900 leading-tight">
            {user.full_name || user.username}
          </p>
          <p className="text-[10px] text-slate-500 font-medium font-mono">
            {formatUserHandle(user.username, user.kesh_id, user.phone_number)}
          </p>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
      </button>

      {/* Dropdown Menu */}
      <div
        className={`absolute right-0 mt-2 w-64 bg-white border border-slate-200/90 rounded-2xl shadow-xl shadow-slate-900/10 z-50 transform transition-all duration-200 origin-top-right overflow-hidden ${
          isOpen ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none'
        }`}
      >
        {/* User Card Header */}
        <div className="p-4 bg-slate-50/90 border-b border-slate-100 flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-600 to-slate-900 text-white font-bold text-sm flex items-center justify-center shadow ring-1 ring-amber-400/25">
            {initials}
          </div>
          <div className="overflow-hidden">
            <h4 className="text-xs font-bold text-slate-900 truncate">
              {user.full_name || user.username}
            </h4>
            <p className="text-[11px] text-slate-500 truncate mb-1">
              {user.email || formatMozPhoneLocal(user.phone_number)}
            </p>
            <span
              className={`inline-block text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${getRoleBadgeColor(
                user.role
              )}`}
            >
              {user.role}
            </span>
          </div>
        </div>

        {/* Links */}
        <div className="p-2 space-y-1">
          <button
            onClick={() => {
              onSwitchTab('profile');
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 rounded-xl transition text-left"
          >
            <User className="w-4 h-4 text-emerald-600" />
            <span>Minha Carteira & Perfil</span>
          </button>

          <button
            onClick={() => {
              onOpenSecurity();
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-teal-800 hover:bg-teal-50 rounded-xl transition text-left"
          >
            <Shield className="w-4 h-4 text-teal-600" />
            <span>Auditoria & Segurança</span>
          </button>
        </div>

        {/* Footer Logout */}
        <div className="p-2 border-t border-slate-100 bg-slate-50/50">
          <button
            onClick={() => {
              setIsOpen(false);
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition text-left"
          >
            <LogOut className="w-4 h-4 text-rose-500" />
            <span>Terminar Sessão</span>
          </button>
        </div>
      </div>
    </div>
  );
};

