// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState, useEffect } from 'react';
import { Clock, XCircle } from 'lucide-react';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../lib/api';

/**
 * Aviso no topo do portal enquanto o registo da conta aguarda aprovação do administrador
 * (ou quando foi recusado). Consulta /auth/me periodicamente para refletir a decisão sem novo login.
 */
export const AccountReviewBanner: React.FC = () => {
  const { token, user } = useAuth();
  const [reviewStatus, setReviewStatus] = useState<string>('APPROVED');
  const [reviewNote, setReviewNote] = useState<string>('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        setReviewStatus(data?.user?.review_status || 'APPROVED');
        setReviewNote(data?.user?.review_note || '');
      } catch {
        // ignorar falhas pontuais de rede
      }
    };
    void load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token]);

  if (reviewStatus === 'APPROVED') return null;

  const isProvider = user?.role === 'AGENT_POS' || user?.role === 'MERCHANT_ADMIN';

  if (reviewStatus === 'REJECTED') {
    return (
      <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
        <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          <strong>Registo recusado.</strong> {reviewNote || 'Contacte o suporte para rever o seu pedido.'}
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
      <Clock className="w-4 h-4 mt-0.5 shrink-0" />
      <p>
        <strong>Conta em análise.</strong>{' '}
        {isProvider
          ? 'As funções de agente/comerciante (incluindo cobrar por aproximação) ficam disponíveis assim que o administrador aprovar o seu registo.'
          : 'O administrador está a verificar o seu registo. Será notificado quando for aprovado.'}
      </p>
    </div>
  );
};
