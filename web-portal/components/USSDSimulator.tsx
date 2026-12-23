// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { API_BASE_URL } from '../lib/api';
import {
  Smartphone,
  PhoneCall,
  PhoneOff,
  Delete,
  Signal,
  BatteryMedium,
  Wifi,
  UserCheck,
  Shield,
  Key,
  RotateCcw,
} from 'lucide-react';

interface KeypadKey {
  main: string;
  sub: string;
}

export const USSDSimulator: React.FC = () => {
  const [phoneNumber, setPhoneNumber] = useState('+258841234567');
  const [network, setNetwork] = useState('Vodacom Mz');
  const [screenText, setScreenText] = useState(
    'Marque *777# e pressione a tecla VERDE para aceder ao menu USSD do KeshVoucher.'
  );
  const [dialInput, setDialInput] = useState('*777#');
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionSteps, setSessionSteps] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Registo local simulado para demonstração offline
  const [registeredAccounts, setRegisteredAccounts] = useState<Record<string, { fullName: string; keshId: string; pin: string; balanceMT: number }>>({
    '+258841234567': {
      fullName: 'Carlos Matsinhe',
      keshId: 'KSH-CUST-881920',
      pin: '1234',
      balanceMT: 450.0,
    },
  });

  // Manipulador de Teclado
  const handleKeyClick = (key: string) => {
    setDialInput((prev) => prev + key);
  };

  const handleBackspace = () => {
    setDialInput((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setDialInput('');
  };

  // Enviar USSD para a API Go
  const handleSend = async () => {
    if (!dialInput && !isSessionActive) return;

    setIsLoading(true);

    let nextStepString = '';
    if (!isSessionActive) {
      if (dialInput !== '*777#') {
        setScreenText('Código de serviço desconhecido. Por favor marque *777#');
        setIsLoading(false);
        return;
      }
      setIsSessionActive(true);
      setSessionSteps([]);
      nextStepString = '';
    } else {
      // Tratar 0. Voltar localmente se digitado
      if (dialInput === '0' && sessionSteps.length > 0) {
        const popped = sessionSteps.slice(0, -1);
        setSessionSteps(popped);
        nextStepString = popped.join('*');
      } else {
        const newSteps = [...sessionSteps, dialInput];
        setSessionSteps(newSteps);
        nextStepString = newSteps.join('*');
      }
    }

    setDialInput('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/ussd/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: `sess_ussd_${Date.now()}`,
          phoneNumber: phoneNumber,
          networkCode: network,
          serviceCode: '*777#',
          text: nextStepString,
        }),
      });

      if (res.ok) {
        const textResp = await res.text();
        handleServerUSSDResponse(textResp);
      } else {
        throw new Error('Fallback para máquina de estados local');
      }
    } catch {
      simulateLocalUSSD(nextStepString);
    } finally {
      setIsLoading(false);
    }
  };

  const handleServerUSSDResponse = (resp: string) => {
    if (resp.startsWith('CON ')) {
      setScreenText(resp.substring(4));
    } else if (resp.startsWith('END ')) {
      setScreenText(resp.substring(4));
      setIsSessionActive(false);
      setSessionSteps([]);
    } else {
      setScreenText(resp);
    }
  };

  const simulateLocalUSSD = (stepString: string) => {
    const isReg = !!registeredAccounts[phoneNumber];

    // ---------------------------------------------------------
    // 1. FLUXO KYC DE REGISTO OBRIGATÓRIO PARA NOVOS NÚMEROS
    // ---------------------------------------------------------
    if (!isReg) {
      if (!stepString) {
        setScreenText(
          'Bem-vindo ao KeshVoucher (*777#)\n' +
          'Apenas utilizadores com conta podem aceder ao servico.\n' +
          '1. Iniciar Registo KYC\n' +
          '2. Sair'
        );
        return;
      }

      const parts = stepString.split('*');
      if (parts[0] === '2') {
        setScreenText('Operacao cancelada. Registe-se a qualquer momento marcando *777#.');
        setIsSessionActive(false);
        return;
      }

      if (parts[0] !== '1') {
        setScreenText('Opcao invalida. Marque *777# para tentar novamente.');
        setIsSessionActive(false);
        return;
      }

      if (parts.length === 1) {
        setScreenText('[Passo 1/5] Digite o seu Nome Completo (Ex: Alberto Mondlane):');
      } else if (parts.length === 2) {
        setScreenText('[Passo 2/5] Digite o DIA de nascimento (Ex: 11):');
      } else if (parts.length === 3) {
        setScreenText('[Passo 3/5] Digite o MES de nascimento (Ex: 08):');
      } else if (parts.length === 4) {
        setScreenText('[Passo 4/5] Digite o ANO de nascimento (Ex: 1995):');
      } else if (parts.length === 5) {
        setScreenText('[Passo 5/5] Digite o seu Numero de BI (Ex: 110100482910A):');
      } else if (parts.length === 6) {
        setScreenText('[Seguranca] Crie o seu PIN secreto de 4 digitos:');
      } else if (parts.length === 7) {
        const pin = parts[6];
        if (pin.length !== 4) {
          setScreenText('O PIN deve ter 4 digitos. Operacao cancelada.');
          setIsSessionActive(false);
          return;
        }

        const newKeshId = `KSH-CUST-${Math.floor(100000 + Math.random() * 900000)}`;
        setRegisteredAccounts((prev) => ({
          ...prev,
          [phoneNumber]: {
            fullName: parts[1],
            keshId: newKeshId,
            pin: pin,
            balanceMT: 0,
          },
        }));

        setScreenText(
          `Conta Kesh criada com sucesso!\n` +
          `Titular: ${parts[1]}\n` +
          `Codigo Mae: ${newKeshId}\n` +
          `Telefone: ${phoneNumber}\n` +
          `PIN: ****\n` +
          `Marque *777# para entrar com o seu PIN.`
        );
        setIsSessionActive(false);
      }
      return;
    }

    // ---------------------------------------------------------
    // 2. FLUXO AUTENTICADO COM PIN DE 4 DÍGITOS
    // ---------------------------------------------------------
    const user = registeredAccounts[phoneNumber];

    if (!stepString) {
      setScreenText(
        `Bem-vindo ao KeshVoucher!\n` +
        `Ola, ${user.fullName.split(' ')[0]}\n` +
        `Digite o seu PIN de 4 digitos para entrar:`
      );
      return;
    }

    const parts = stepString.split('*');

    // Primeiro input é sempre o PIN de login
    const enteredPin = parts[0];
    if (enteredPin !== user.pin) {
      setScreenText('PIN incorreto! Por seguranca a sessao foi terminada.');
      setIsSessionActive(false);
      return;
    }

    // Login com sucesso: exibe menu principal
    if (parts.length === 1) {
      setScreenText(
        `Conta Kesh (${user.keshId})\n` +
        `Saldo: ${user.balanceMT.toFixed(2)} MT\n` +
        `1. Comprar Kesh\n` +
        `2. Enviar Kesh (TxovaKesh)\n` +
        `3. Recarregar Carteira Movel\n` +
        `4. Credelec EDM\n` +
        `5. Dividir Kesh (Split/Troco)\n` +
        `6. Minha Karteira\n` +
        `7. Sair`
      );
      return;
    }

    const menuOption = parts[1];

    switch (menuOption) {
      case '1': // Comprar Kesh
        if (parts.length === 2) {
          setScreenText('Digite o valor em Meticais (Ex: 50, 100, 500, 1000):\n0. Voltar');
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts.length === 3) {
          setScreenText(`Confirmar compra de ${parts[2]} MT via ${network} para o número ${phoneNumber}?\n1. Confirmar\n0. Voltar`);
        } else if (parts[3] === '0') {
          setSessionSteps([parts[0], '1']);
          simulateLocalUSSD(`${parts[0]}*1`);
        } else if (parts.length === 4 && parts[3] === '1') {
          const randPin = `${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
          setScreenText(`KeshPin emitido com sucesso!\nPIN: ${randPin}\nValor: ${parts[2]} MT\nRecebera SMS de confirmacao.`);
          setIsSessionActive(false);
        }
        break;

      case '2': // TxovaKesh
        if (parts.length === 2) {
          setScreenText('Digite o numero do destinatario (Ex: 84xxxxxxx ou Codigo Mae):\n0. Voltar');
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts.length === 3) {
          setScreenText('Digite o valor a enviar em Meticais:\n0. Voltar');
        } else if (parts[3] === '0') {
          setSessionSteps([parts[0], '2']);
          simulateLocalUSSD(`${parts[0]}*2`);
        } else if (parts.length === 4) {
          setScreenText(`Enviar ${parts[3]} MT para ${parts[2]}?\n1. Confirmar TxovaKesh\n0. Voltar`);
        } else if (parts[4] === '0') {
          setSessionSteps([parts[0], '2', parts[2]]);
          simulateLocalUSSD(`${parts[0]}*2*${parts[2]}`);
        } else if (parts.length === 5 && parts[4] === '1') {
          setScreenText(`TxovaKesh enviado com sucesso!\nO destinatario ${parts[2]} recebeu os fundos na sua carteira Kesh.`);
          setIsSessionActive(false);
        }
        break;

      case '3': // Recarga Carteira Móvel com Taxa
        if (parts.length === 2) {
          setScreenText('Escolha a Carteira de Destino:\n1. M-Pesa (Taxa 3%)\n2. e-Mola (Taxa 2.5%)\n3. mKesh (Taxa 2%)\n0. Voltar');
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts.length === 3) {
          setScreenText('Digite o KeshPin de 16 digitos a depositar:\n0. Voltar');
        } else if (parts[3] === '0') {
          setSessionSteps([parts[0], '3']);
          simulateLocalUSSD(`${parts[0]}*3`);
        } else if (parts.length === 4) {
          setScreenText(`Sucesso! O KeshPin foi liquidado e o saldo creditado com sucesso na sua carteira móvel (${phoneNumber}) com a respetiva taxa descontada.`);
          setIsSessionActive(false);
        }
        break;

      case '4': // Credelec
        if (parts.length === 2) {
          setScreenText('Digite o numero do contador Credelec (11 digitos):\n0. Voltar');
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts.length === 3) {
          setScreenText('Digite o KeshPin de 16 digitos para pagar a energia:\n0. Voltar');
        } else if (parts[3] === '0') {
          setSessionSteps([parts[0], '4']);
          simulateLocalUSSD(`${parts[0]}*4`);
        } else if (parts.length === 4) {
          setScreenText(`Compra Credelec efetuada!\nContador: ${parts[2]}\nToken: 5491-0923-8812-7719-0021\nTaxa de lixo (35 MT) deduzida.`);
          setIsSessionActive(false);
        }
        break;

      case '5': // Split / Troco Independente
        if (parts.length === 2) {
          setScreenText('Digite o KeshPin original de 16 digitos:\n0. Voltar');
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts.length === 3) {
          setScreenText('Digite o valor a gastar em Meticais:\n0. Voltar');
        } else if (parts[3] === '0') {
          setSessionSteps([parts[0], '5']);
          simulateLocalUSSD(`${parts[0]}*5`);
        } else if (parts.length === 4) {
          const newChangePin = `${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
          setScreenText(`Divisao efetuada com sucesso!\nUsaste ${parts[3]} MT.\nNovo KeshPin de Troco: ${newChangePin}\nEnviado por SMS para a sua Conta Kesh (${phoneNumber}).`);
          setIsSessionActive(false);
        }
        break;

      case '6': // Minha Karteira
        if (parts.length === 2) {
          setScreenText(
            `Minha Karteira:\n` +
            `1. Verificar KeshPin\n` +
            `2. Meu Saldo\n` +
            `3. Recarregar Carteira com KeshPin\n` +
            `0. Voltar`
          );
        } else if (parts[2] === '0') {
          setSessionSteps([parts[0]]);
          simulateLocalUSSD(parts[0]);
        } else if (parts[2] === '1') {
          // Verificar KeshPin
          if (parts.length === 3) {
            setScreenText('Digite o KeshPin de 16 digitos a consultar:\n0. Voltar');
          } else if (parts[3] === '0') {
            setSessionSteps([parts[0], '6']);
            simulateLocalUSSD(`${parts[0]}*6`);
          } else if (parts.length === 4) {
            setScreenText(
              `KeshPin Ativo!\n` +
              `Saldo Inicial: 100.00 MT\n` +
              `Saldo Atual: 50.00 MT (50 MT por que foi usado 50 no split)\n` +
              `Valido em toda a rede nacional.`
            );
            setIsSessionActive(false);
          }
        } else if (parts[2] === '2') {
          // Meu Saldo
          setScreenText(`O saldo disponivel na sua Conta Kesh e de: ${user.balanceMT.toFixed(2)} MT.\nCodigo Mae: ${user.keshId}`);
          setIsSessionActive(false);
        } else if (parts[2] === '3') {
          // Recarregar Carteira com KeshPin
          if (parts.length === 3) {
            setScreenText('Digite o KeshPin de 16 digitos a depositar na sua conta:\n0. Voltar');
          } else if (parts[3] === '0') {
            setSessionSteps([parts[0], '6']);
            simulateLocalUSSD(`${parts[0]}*6`);
          } else if (parts.length === 4) {
            setScreenText(`Deposito efetuado com sucesso!\nO voucher foi resgatado e creditado na sua carteira Kesh.\nNovo saldo: ${(user.balanceMT + 100).toFixed(2)} MT.`);
            setIsSessionActive(false);
          }
        }
        break;

      case '7':
        setScreenText('Obrigado por utilizar a rede KeshVoucher Moçambique.');
        setIsSessionActive(false);
        break;

      default:
        setScreenText('Opcao invalida. Marque *777# novamente.');
        setIsSessionActive(false);
    }
  };

  const handleEndCall = () => {
    setIsSessionActive(false);
    setSessionSteps([]);
    setScreenText('Sessão USSD terminada.');
    setDialInput('*777#');
  };

  // Teclado com Letras Tradicionais Telefónicas
  const keypadData: KeypadKey[][] = [
    [
      { main: '1', sub: '.,' },
      { main: '2', sub: 'abc' },
      { main: '3', sub: 'def' },
    ],
    [
      { main: '4', sub: 'ghi' },
      { main: '5', sub: 'jkl' },
      { main: '6', sub: 'mno' },
    ],
    [
      { main: '7', sub: 'pqrs' },
      { main: '8', sub: 'tuv' },
      { main: '9', sub: 'wxyz' },
    ],
    [
      { main: '*', sub: '+' },
      { main: '0', sub: '␣' },
      { main: '#', sub: '⇧' },
    ],
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Chassis do Telemóvel (Simulador Físico) */}
      <div className="lg:col-span-6 flex justify-center">
        <div className="w-[330px] bg-slate-900 border-4 border-slate-700 rounded-[44px] p-5 shadow-2xl relative select-none">
          {/* Alto-falante Superior */}
          <div className="w-16 h-1.5 bg-slate-700 rounded-full mx-auto mb-4"></div>

          {/* Ecrã LCD Retro Verde/Cinza */}
          <div className="bg-[#8fa778] border-2 border-slate-700 rounded-xl p-3 text-slate-950 font-mono shadow-inner min-h-[220px] flex flex-col justify-between">
            {/* Barra de Status */}
            <div className="flex justify-between items-center text-[10px] border-b border-slate-900/20 pb-1 mb-2 font-bold">
              <div className="flex items-center space-x-1">
                <Signal className="w-3 h-3" />
                <span>{network}</span>
              </div>
              <div className="flex items-center space-x-1">
                <Wifi className="w-3 h-3" />
                <BatteryMedium className="w-3 h-3" />
              </div>
            </div>

            {/* Conteúdo do Menu USSD */}
            <div className="flex-1 text-xs whitespace-pre-line leading-relaxed font-semibold overflow-y-auto max-h-[155px] scrollbar-none">
              {isLoading ? 'Aguarde rede...' : screenText}
            </div>

            {/* Linha de Entrada Digitada */}
            <div className="mt-2 pt-1 border-t border-slate-900/30 flex justify-between items-center text-xs font-bold">
              <span>{isSessionActive ? 'Entrada:' : 'Marcar:'}</span>
              <span className="font-mono text-sm tracking-widest">{dialInput || '_'}</span>
            </div>
          </div>

          {/* Teclas de Ação (Chamar / Desligar / Apagar) */}
          <div className="grid grid-cols-3 gap-2 my-4">
            <button
              onClick={handleSend}
              disabled={isLoading}
              className="py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl font-bold text-xs flex items-center justify-center shadow-md transition"
              title="Discar / Enviar"
            >
              <PhoneCall className="w-4 h-4" />
            </button>

            <button
              onClick={handleBackspace}
              className="py-3 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 rounded-xl font-bold text-xs flex items-center justify-center border border-slate-700 transition"
              title="Apagar"
            >
              <Delete className="w-4 h-4" />
            </button>

            <button
              onClick={handleEndCall}
              className="py-3 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-xl font-bold text-xs flex items-center justify-center shadow-md transition"
              title="Terminar Sessão"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>

          {/* Teclado Numérico com Letras */}
          <div className="grid grid-cols-3 gap-2">
            {keypadData.map((row, rIdx) =>
              row.map((item, cIdx) => (
                <button
                  key={`${rIdx}-${cIdx}`}
                  onClick={() => handleKeyClick(item.main)}
                  className="py-2.5 px-1 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-100 font-bold rounded-xl border border-slate-700/80 shadow-sm transition flex flex-col items-center justify-center leading-tight"
                >
                  <span className="text-base font-extrabold">{item.main}</span>
                  <span className="text-[9px] uppercase font-mono tracking-wider text-slate-400">
                    {item.sub}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Microfone Inferior */}
          <div className="w-2 h-2 bg-slate-700 rounded-full mx-auto mt-4"></div>
        </div>
      </div>

      {/* Painel Lateral: Configurações & Guia de Teste USSD */}
      <div className="lg:col-span-6 space-y-4">
        {/* Painel do Número do Telemóvel */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-600" />
                Configurar Telemóvel Simulado
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Alterne o número para testar o registo KYC obrigatório ou o login de utilizador existente.
              </p>
            </div>
            {registeredAccounts[phoneNumber] ? (
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded-lg flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" /> Registado
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-[10px] font-black rounded-lg flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" /> Novo (Requer KYC)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Número de Telefone MSISDN:
              </label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-bold border border-slate-300 rounded-xl"
                placeholder="+25884xxxxxxx"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Operadora Móvel:
              </label>
              <select
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-bold border border-slate-300 rounded-xl bg-white"
              >
                <option value="Vodacom Mz">Vodacom Moçambique (84 / 85)</option>
                <option value="Movitel Mz">Movitel (86 / 87)</option>
                <option value="TMcel Mz">TMcel Moçambique (82 / 83)</option>
              </select>
            </div>
          </div>

          {/* Atalhos Rápidos para Teste */}
          <div className="pt-2 flex flex-wrap gap-2 text-xs">
            <button
              onClick={() => {
                setPhoneNumber('+258841234567');
                setScreenText('Número alterado para Carlos Matsinhe (Registado). PIN: 1234. Marque *777#');
                setIsSessionActive(false);
              }}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition"
            >
              Testar Carlos Matsinhe (+258841234567, PIN: 1234)
            </button>
            <button
              onClick={() => {
                const randNum = `+25884${Math.floor(1000000 + Math.random() * 9000000)}`;
                setPhoneNumber(randNum);
                setScreenText(`Número alterado para ${randNum} (Novo). Marque *777# para iniciar o KYC.`);
                setIsSessionActive(false);
              }}
              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold rounded-lg transition"
            >
              + Gerar Novo Número Desconhecido (Testar Registo KYC)
            </button>
          </div>
        </div>

        {/* Instruções do Fluxo de Registo & Segurança */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
          <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <Key className="w-4 h-4 text-emerald-600" />
            Navegação USSD Aprimorada (*777#)
          </h4>
          <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4 leading-relaxed">
            <li>
              <strong>Opção 0 (Voltar):</strong> Em qualquer sub-menu, prima <code>0</code> para regressar ao nível anterior sem desligar a chamada.
            </li>
            <li>
              <strong>6. Minha Karteira:</strong> Permite consultar o saldo real da conta Kesh, verificar o estado e saldo remanescente de qualquer KeshPin, ou recarregar a carteira com um voucher.
            </li>
            <li>
              <strong>Teclado Completo:</strong> Números acompanhados pelas respetivas letras (ex: 2 abc, 3 def) conforme os telemóveis reais moçambicanos.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
