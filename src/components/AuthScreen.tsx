import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { MovaLogo } from './MovaLogo';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onContinueLocal: () => void;
  firebaseAvailable: boolean;
  authError: string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onGoogleSignIn,
  onContinueLocal,
  firebaseAvailable,
  authError,
}) => {
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await onGoogleSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex flex-col lg:flex-row">
      {/* Brand Panel */}
      <div className="bg-[#0B2D5B] text-white lg:w-[46%] p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <MovaLogo variant="light" size="lg" />
          <p className="mt-2 text-sm text-[#E6ECF4]/80 font-medium">
            Cada ganho conta.
          </p>
        </div>

        <div className="my-10 lg:my-0 max-w-md">
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight text-white [text-wrap:balance]">
            Controle claro dos seus recebimentos, despesas e horas trabalhadas.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#E6ECF4]/80 leading-relaxed">
            Organize trabalhos por empresa, acompanhe seu saldo líquido real em centavos,
            analise produtividade por hora e mantenha seus dados protegidos.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-[#E6ECF4]/90">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#20B56B] shrink-0 mt-0.5" />
              <span>Cálculo automático de saldo líquido, despesas por categoria e médias reais.</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#20B56B] shrink-0 mt-0.5" />
              <span>Relatórios semanais, mensais, ranking de empresas e metas financeiras.</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#20B56B] shrink-0 mt-0.5" />
              <span>Integração com contas bancárias, exportação CSV e backup completo.</span>
            </li>
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#E6ECF4]/70">
          <ShieldCheck className="w-4 h-4 text-[#20B56B]" />
          <span>Dados isolados por usuário autenticado e salvos com segurança.</span>
        </div>
      </div>

      {/* Sign-In Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-[#E6ECF4] rounded-2xl p-6 sm:p-8">
          <h2 className="text-xl font-bold text-[#172B45]">
            Acessar sua conta MOVA
          </h2>
          <p className="mt-2 text-sm text-[#718096]">
            Entre com sua conta Google para sincronizar registros, empresas e metas na nuvem com Firebase.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-xl bg-[#DC5555]/10 border border-[#DC5555]/25 text-sm text-[#DC5555]"
            >
              {authError}
            </div>
          )}

          <div className="mt-6 space-y-3">
            {firebaseAvailable ? (
              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#FFFFFF"
                    d="M21.35 11.1h-9.17v2.98h5.24c-.23 1.44-1.69 4.22-5.24 4.22-3.15 0-5.73-2.61-5.73-5.8s2.58-5.8 5.73-5.8c1.8 0 3 .76 3.69 1.42l2.51-2.42C16.77 4.2 14.68 3.3 12.18 3.3 7.1 3.3 3 7.4 3 12.5s4.1 9.2 9.18 9.2c5.3 0 8.82-3.72 8.82-8.97 0-.6-.06-1.06-.15-1.63z"
                  />
                </svg>
                <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] text-sm text-[#718096]">
                A configuração do Firebase não foi detectada neste ambiente. Conecte o projeto Firebase para habilitar a sincronização na nuvem.
              </div>
            )}

            <div className="relative py-3 flex items-center">
              <div className="flex-grow border-t border-[#E6ECF4]" />
              <span className="px-3 text-xs font-medium text-[#718096] uppercase tracking-wider">
                ou
              </span>
              <div className="flex-grow border-t border-[#E6ECF4]" />
            </div>

            <button
              type="button"
              onClick={onContinueLocal}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-[#F3F6FA] text-[#172B45] border border-[#E6ECF4] font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <span>Usar armazenamento local</span>
              <ArrowRight className="w-4 h-4 text-[#718096] shrink-0" />
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-[#E6ECF4] flex items-start gap-2.5 text-xs text-[#718096] leading-relaxed">
            <Lock className="w-4 h-4 text-[#0B2D5B] shrink-0 mt-0.5" />
            <span>
              No modo local, seus lançamentos ficam armazenados apenas neste navegador e não são enviados para a nuvem até que você faça login com Google.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
