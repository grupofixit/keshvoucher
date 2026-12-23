// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Info, X, ArrowRight, BookOpen } from 'lucide-react';

export interface InfoTipProps {
  title: string;
  description: string;
  tips?: string[];
  sectionId?: string;
  onOpenDocs?: (sectionId?: string) => void;
  label?: string;
  align?: 'left' | 'right';
  className?: string;
}

export const InfoTip: React.FC<InfoTipProps> = ({
  title,
  description,
  tips,
  sectionId,
  onOpenDocs,
  label,
  align = 'right',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleOpenDocs = () => {
    setOpen(false);
    onOpenDocs?.(sectionId);
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Ajuda: ${title}`}
        title={title}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
          label ? 'px-2.5 py-1 text-xs font-semibold' : 'w-7 h-7 justify-center'
        } ${
          open
            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/25'
            : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:border-emerald-300'
        }`}
      >
        <Info className="w-3.5 h-3.5 shrink-0" />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={title}
          className={`absolute top-full mt-2 z-50 w-72 sm:w-80 rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/12 p-4 text-left animate-in fade-in zoom-in-95 duration-150 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </span>
              <h4 className="text-xs font-extrabold text-slate-900 leading-snug">
                {title}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar ajuda"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-[12px] leading-relaxed text-slate-600">{description}</p>

          {tips && tips.length > 0 && (
            <ul className="mt-2.5 space-y-1.5 bg-slate-50 border border-slate-100 rounded-xl p-2.5">
              {tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="text-[11px] text-slate-700 flex items-start gap-2 leading-snug"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          )}

          {onOpenDocs && (
            <button
              type="button"
              onClick={handleOpenDocs}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm shadow-emerald-600/20"
            >
              <span>Ver guia completo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
