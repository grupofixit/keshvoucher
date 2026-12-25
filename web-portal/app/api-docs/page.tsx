// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import '@scalar/api-reference-react/style.css';
import { ArrowLeft, Download, ShieldCheck } from 'lucide-react';

const ApiReferenceReact = dynamic(
  () => import('@scalar/api-reference-react').then((mod) => mod.ApiReferenceReact),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[70vh] flex items-center justify-center text-sm font-semibold text-slate-500">
        A carregar documentação interativa Scalar (KeshVoucher OpenAPI 3.1)...
      </div>
    ),
  }
);

export default function ApiDocsPage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="sticky top-0 z-50 bg-slate-950 text-white border-b border-emerald-500/20 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao Portal</span>
          </Link>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-extrabold tracking-tight">
              KeshVoucher API Reference
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              OpenAPI 3.1 • Scalar
            </span>
          </div>
        </div>

        <a
          href="/openapi.yaml"
          download="keshvoucher-openapi.yaml"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Baixar openapi.yaml</span>
        </a>
      </header>

      <main className="flex-1">
        <ApiReferenceReact
          configuration={{
            url: '/openapi.yaml',
            theme: 'kepler',
            layout: 'modern',
            darkMode: false,
            defaultHttpClient: {
              targetKey: 'shell',
              clientKey: 'curl',
            },
          }}
        />
      </main>
    </div>
  );
}
