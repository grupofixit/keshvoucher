// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get('x-kesh-signature');
    const event = req.headers.get('x-kesh-event');
    const deliveryId = req.headers.get('x-kesh-delivery-id');
    const timestamp = req.headers.get('x-kesh-timestamp');

    const body = await req.json();

    console.log('[WEBHOOK_RECEIVER] Evento recebido com sucesso!');
    console.log('  Event:', event);
    console.log('  Delivery ID:', deliveryId);
    console.log('  Timestamp:', timestamp);
    console.log('  Signature:', signature);
    console.log('  Payload:', JSON.stringify(body, null, 2));

    return NextResponse.json({
      received: true,
      event,
      deliveryId,
      acknowledged_at: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

