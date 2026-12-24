// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KeshVoucher — Moeda Virtual & Rede de Vouchers para Moçambique',
  description: 'Plataforma oficial KeshVoucher do Grupo FixIT, Limitada. Vouchers pré-pagos, split de troco e moeda virtual Kesh.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt">
      <body className="antialiased text-slate-900 bg-[#f6f8f7] min-h-screen">
        {children}
      </body>
    </html>
  );
}

