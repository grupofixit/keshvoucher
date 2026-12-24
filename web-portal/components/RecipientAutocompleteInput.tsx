// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { API_BASE_URL } from '../lib/api';
import { Star, Clock, Globe, UserCheck } from 'lucide-react';

export interface RecipientSuggestion {
  identifier: string;
  handle: string;
  display_name: string;
  kesh_id_digits: string;
  role: string;
  source: 'CONTACT' | 'RECENT' | 'PUBLIC' | string;
  is_favorite: boolean;
}

export interface RecipientAutocompleteInputProps {
  value: string;
  onChange: (val: string) => void;
  onSelectSuggestion?: (item: RecipientSuggestion) => void;
  token: string | null;
  placeholder?: string;
  className?: string;
  required?: boolean;
}

export const RecipientAutocompleteInput: React.FC<RecipientAutocompleteInputProps> = ({
  value,
  onChange,
  onSelectSuggestion,
  token,
  placeholder = '@user, telefone (9 dígitos) ou ID Mãe (6 dígitos)',
  className = '',
  required = false,
}) => {
  const [suggestions, setSuggestions] = useState<RecipientSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!token || !open) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/contacts/suggest?q=${encodeURIComponent(value.trim())}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          const data = await res.json();
          setSuggestions(Array.isArray(data) ? data : []);
        }
      } catch {
        // Silencioso
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [value, token, open]);

  return (
    <div ref={wrapRef} className="relative">
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        className={
          className ||
          'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:border-emerald-500'
        }
      />

      {open && (suggestions.length > 0 || loading) && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-100">
          {loading && suggestions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-[11px] text-slate-400">A procurar contactos...</div>
          ) : (
            suggestions.map((s) => (
              <button
                key={`${s.source}-${s.identifier}`}
                type="button"
                onClick={() => {
                  onChange(s.handle || s.identifier);
                  onSelectSuggestion?.(s);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50/70 transition flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                    {s.is_favorite && <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />}
                    <span>{s.display_name}</span>
                  </p>
                  <p className="text-[11px] font-mono text-emerald-700 truncate">
                    {s.handle}
                    {s.kesh_id_digits && s.kesh_id_digits !== '—' ? ` • ID ${s.kesh_id_digits}` : ''}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-600 shrink-0">
                  {s.source === 'CONTACT' ? (
                    <>
                      <UserCheck className="w-3 h-3 text-emerald-600" /> Contacto
                    </>
                  ) : s.source === 'RECENT' ? (
                    <>
                      <Clock className="w-3 h-3 text-sky-600" /> Recente
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3 text-indigo-600" /> Público
                    </>
                  )}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
