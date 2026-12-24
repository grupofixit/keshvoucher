// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

'use client';

import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import {
  ShieldCheck,
  Lock,
  User,
  Key,
  Smartphone,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Eye,
  EyeOff,
  Building2,
  BadgeCheck,
  PhoneCall,
  UserCheck,
  Store,
  StoreIcon,
  Crown,
} from 'lucide-react';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const AuthLoginScreen: React.FC = () => {
  const { login, register, switchPersona, activateUSSDAccount } = useAuth();
  const [tab, setTab] = useState<'login' | 'register' | 'ussd'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [personaLoading, setPersonaLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Campos de Login (vazios em produção)
  const [identifier, setIdentifier] = useState(IS_PRODUCTION ? '' : 'dev');
  const [password, setPassword] = useState(IS_PRODUCTION ? '' : 'C@ded1234');

  // Campos de Ativação USSD (9 dígitos locais, sem +258; vazios em produção)
  const [ussdIdentifier, setUssdIdentifier] = useState(IS_PRODUCTION ? '' : '841234567');
  const [ussdPin, setUssdPin] = useState(IS_PRODUCTION ? '' : '1234');
  const [ussdNewPassword, setUssdNewPassword] = useState(IS_PRODUCTION ? '' : 'Kesh@2026');

  // Campos de Registo KYC
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regBI, setRegBI] = useState('');
  const [regBirth, setRegBirth] = useState('');
  const [regRole, setRegRole] = useState('CONSUMER');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      await login(identifier, password);
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleUssdActivationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await activateUSSDAccount(ussdIdentifier, ussdPin, ussdNewPassword);
      setSuccessMsg('Conta USSD ativada com sucesso! Sessão iniciada no portal web.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao ativar conta USSD.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      await register({
        full_name: regFullName,
        username: regUsername,
        email: regEmail,
        phone_number: regPhone,
        password: regPassword,
        bi_number: regBI,
        birth_date: regBirth,
        role: regRole,
      });
      setSuccessMsg('Conta criada com sucesso!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao registar.');
    } finally {
      setLoading(false);
    }
  };

  const handlePersonaSelect = async (role: string) => {
    if (IS_PRODUCTION) return;
    setPersonaLoading(role);
    setErrorMsg(null);
    try {
      await switchPersona(role);
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao selecionar persona.');
    } finally {
      setPersonaLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Luzes de fundo FinTech */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10 space-y-6">
        {/* Topo: Marca e Identidade */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-green-400 font-black text-2xl text-slate-950 shadow-lg shadow-emerald-500/20 mb-1">
            K
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            KeshVoucher <span className="text-emerald-400">Portal</span>
          </h1>
          <p className="text-xs text-slate-400">
            Acesso Protegido • Moeda Virtual Kesh (1 Kesh = 1 MT) • Grupo FixIT
          </p>
        </div>

        {/* SELETOR RÁPIDO DE PERSONAS (OCULTO EM PRODUÇÃO) */}
        {!IS_PRODUCTION && (
          <div className="p-3.5 bg-slate-950/80 border border-emerald-500/30 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse" /> Seletor Rápido de Persona (1-Click Login):
              </span>
              <span className="text-[10px] text-slate-500 font-mono">Dev Env</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handlePersonaSelect('SUPER_ADMIN')}
                disabled={personaLoading !== null}
                className="p-2.5 bg-slate-900 hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/60 rounded-xl text-left transition flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[9px] px-1 bg-amber-500/20 text-amber-300 font-mono rounded">Admin</span>
                </div>
                <div className="text-[11px] font-bold text-white group-hover:text-emerald-300 truncate">dev (FixIT)</div>
                <div className="text-[10px] text-slate-500">Super Admin</div>
              </button>

              <button
                type="button"
                onClick={() => handlePersonaSelect('MERCHANT_ADMIN')}
                disabled={personaLoading !== null}
                className="p-2.5 bg-slate-900 hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/60 rounded-xl text-left transition flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Store className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="text-[9px] px-1 bg-indigo-500/20 text-indigo-300 font-mono rounded">Merchant</span>
                </div>
                <div className="text-[11px] font-bold text-white group-hover:text-emerald-300 truncate">Elephant Bet</div>
                <div className="text-[10px] text-slate-500">Apostas/API</div>
              </button>

              <button
                type="button"
                onClick={() => handlePersonaSelect('AGENT_POS')}
                disabled={personaLoading !== null}
                className="p-2.5 bg-slate-900 hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/60 rounded-xl text-left transition flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <StoreIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[9px] px-1 bg-emerald-500/20 text-emerald-300 font-mono rounded">Agente</span>
                </div>
                <div className="text-[11px] font-bold text-white group-hover:text-emerald-300 truncate">Banca Maxixe</div>
                <div className="text-[10px] text-slate-500">Terminal POS</div>
              </button>

              <button
                type="button"
                onClick={() => handlePersonaSelect('CONSUMER')}
                disabled={personaLoading !== null}
                className="p-2.5 bg-slate-900 hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/60 rounded-xl text-left transition flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[9px] px-1 bg-sky-500/20 text-sky-300 font-mono rounded">Cliente</span>
                </div>
                <div className="text-[11px] font-bold text-white group-hover:text-emerald-300 truncate">C. Matsinhe</div>
                <div className="text-[10px] text-slate-500">Consumidor</div>
              </button>
            </div>
          </div>
        )}

        {/* Abas de Navegação */}
        <div className="grid grid-cols-3 p-1 bg-slate-800/80 rounded-xl border border-slate-700/80 text-xs font-bold">
          <button
            type="button"
            onClick={() => { setTab('login'); setErrorMsg(null); }}
            className={`py-2 rounded-lg transition ${tab === 'login' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            Iniciar Sessão
          </button>
          <button
            type="button"
            onClick={() => { setTab('ussd'); setErrorMsg(null); }}
            className={`py-2 rounded-lg transition ${tab === 'ussd' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            Ativar USSD Web
          </button>
          <button
            type="button"
            onClick={() => { setTab('register'); setErrorMsg(null); }}
            className={`py-2 rounded-lg transition ${tab === 'register' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            Criar Conta KYC
          </button>
        </div>

        {/* Mensagens de Alerta */}
        {errorMsg && (
          <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs flex items-start space-x-2.5 animate-fade-in">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
            <div className="leading-relaxed font-medium">{errorMsg}</div>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-start space-x-2.5 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-400" />
            <div className="leading-relaxed font-medium">{successMsg}</div>
          </div>
        )}

        {/* FORMULÁRIO 1: LOGIN TRADICIONAL */}
        {tab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Utilizador / Email / Telefone / ID Mãe:
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ex: 841234567, email ou ID Mãe"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Palavra-passe:
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Autenticando na Rede Kesh...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>ENTRAR NO PORTAL KESHVOUCHER</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* FORMULÁRIO 2: ATIVAR CONTA USSD (*777#) NO PORTAL WEB */}
        {tab === 'ussd' && (
          <form onSubmit={handleUssdActivationSubmit} className="space-y-4">
            <div className="p-3 bg-emerald-950/40 border border-emerald-500/20 rounded-xl text-xs text-emerald-300">
              <span className="font-bold flex items-center gap-1.5 mb-1">
                <PhoneCall className="w-3.5 h-3.5" /> Já tens conta criada no USSD *777#?
              </span>
              Introduz o teu número de telefone ou ID Mãe e o teu PIN USSD de 4 dígitos para definir uma palavra-passe e aceder ao portal web.
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Telefone ou ID Mãe USSD:
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ussdIdentifier}
                  onChange={(e) => setUssdIdentifier(e.target.value)}
                  placeholder="Ex: 841234567 ou ID Mãe"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  PIN USSD (4 dígitos):
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    maxLength={4}
                    value={ussdPin}
                    onChange={(e) => setUssdPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs font-medium tracking-widest text-center focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Nova Palavra-passe Web:
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={ussdNewPassword}
                    onChange={(e) => setUssdNewPassword(e.target.value)}
                    placeholder="Mín. 8 caracteres"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Validando PIN USSD e Ativando...</span>
                </>
              ) : (
                <>
                  <BadgeCheck className="w-4 h-4" />
                  <span>ATIVAR CONTA E ENTRAR NO PORTAL</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* FORMULÁRIO 3: REGISTO COMPLETO KYC */}
        {tab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Nome Completo:
              </label>
              <input
                type="text"
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder="Ex: Alberto Mondlane"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Nome de Utilizador:
                </label>
                <input
                  type="text"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="Ex: alberto"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none lowercase"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Telefone (9 dígitos):
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="841234567"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs font-mono outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Email (Opcional):
                </label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="alberto@email.mz"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Perfil de Acesso:
                </label>
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none"
                >
                  <option value="CONSUMER">Consumidor Kesh</option>
                  <option value="MERCHANT_ADMIN">Comerciante / Apostas</option>
                  <option value="AGENT_POS">Agente POS (Banca)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Número de BI / NUIT:
                </label>
                <input
                  type="text"
                  value={regBI}
                  onChange={(e) => setRegBI(e.target.value)}
                  placeholder="110100482910A"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none uppercase"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Data de Nascimento:
                </label>
                <input
                  type="text"
                  value={regBirth}
                  onChange={(e) => setRegBirth(e.target.value)}
                  placeholder="11/10/1995"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Palavra-passe (Mínimo 8 caracteres):
              </label>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs outline-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-lg transition flex items-center justify-center space-x-2 mt-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Criando Conta e Carteira...</span>
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4" />
                  <span>CRIAR CONTA & EMITIR ID KESH</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* Rodapé de Segurança FinTech */}
        <div className="pt-3 border-t border-slate-800/80 text-[10px] text-slate-400 space-y-1 text-center">
          <div className="flex items-center justify-center space-x-3 text-emerald-400 font-semibold">
            <span>• Anti-Brute Force</span>
            <span>• HMAC-SHA256</span>
            <span>• 1 Kesh = 1 MT</span>
          </div>
          <p>
            Em conformidade com a regulamentação do Banco de Moçambique.
          </p>
        </div>
      </div>
    </div>
  );
};
