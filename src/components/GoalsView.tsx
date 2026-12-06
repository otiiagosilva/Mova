import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Plus, Target, Trash2 } from 'lucide-react';
import { FinancialGoal, GoalType, WorkRecord } from '../types/mova';
import { computeGoalProgress } from '../utils/calculations';
import { applyBRLMask, centsToInputText, formatBRL, formatPercent } from '../utils/money';
import { formatMonthYearBR, getBrazilCurrentMonthISO } from '../utils/time';

interface GoalsViewProps {
  goals: FinancialGoal[];
  records: WorkRecord[];
  onSaveGoal: (
    payload: Omit<FinancialGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<void>;
  onDeleteGoal: (goalId: string) => Promise<void>;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  records,
  onSaveGoal,
  onDeleteGoal,
}) => {
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [goalType, setGoalType] = useState<GoalType>('net_monthly');
  const [period, setPeriod] = useState(getBrazilCurrentMonthISO());
  const [targetText, setTargetText] = useState('0,00');
  const [targetCents, setTargetCents] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const progressList = useMemo(() => {
    const sorted = [...goals].sort((a, b) => b.period.localeCompare(a.period));
    return sorted.map((g) => computeGoalProgress(g, records));
  }, [goals, records]);

  const startEdit = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setGoalType(goal.type);
    setPeriod(goal.period);
    setTargetCents(goal.targetAmountCents);
    setTargetText(centsToInputText(goal.targetAmountCents));
    setError(null);
  };

  const resetForm = () => {
    setEditingGoal(null);
    setGoalType('net_monthly');
    setPeriod(getBrazilCurrentMonthISO());
    setTargetCents(0);
    setTargetText('0,00');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(period)) {
      setError('Selecione um mês válido.');
      return;
    }
    if (targetCents <= 0) {
      setError('Informe um valor de meta maior que R$ 0,00.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSaveGoal(
        {
          type: goalType,
          period,
          targetAmountCents: targetCents,
        },
        editingGoal?.id
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
          Metas Financeiras
        </h1>
        <p className="text-xs sm:text-sm text-[#718096]">
          Defina metas mensais personalizadas de recebimento ou saldo líquido
        </p>
      </header>

      {/* Goal Creation / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          {editingGoal ? 'EDITAR META' : 'CADASTRAR NOVA META'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="goal-type" className="block text-sm font-semibold text-[#172B45] mb-1.5">
              Tipo de meta
            </label>
            <select
              id="goal-type"
              value={goalType}
              onChange={(e) => setGoalType(e.target.value as GoalType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            >
              <option value="net_monthly">Meta mensal de saldo líquido</option>
              <option value="gross_monthly">Meta mensal de recebimentos</option>
            </select>
          </div>

          <div>
            <label htmlFor="goal-period" className="block text-sm font-semibold text-[#172B45] mb-1.5">
              Mês da meta
            </label>
            <input
              id="goal-period"
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            />
          </div>

          <div>
            <label htmlFor="goal-target" className="block text-sm font-semibold text-[#172B45] mb-1.5">
              Valor da meta
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#0B2D5B]">
                R$
              </span>
              <input
                id="goal-target"
                type="text"
                inputMode="numeric"
                value={targetText}
                onChange={(e) => {
                  const masked = applyBRLMask(e.target.value);
                  setTargetText(masked.text);
                  setTargetCents(masked.cents);
                }}
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-bold text-[#172B45] tabular-nums"
              />
            </div>
          </div>
        </div>

        {error && <p className="text-xs font-medium text-[#DC5555]">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Salvando...' : editingGoal ? 'Atualizar meta' : 'Salvar meta'}</span>
          </button>

          {editingGoal && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F3F6FA] text-[#172B45] text-sm font-semibold cursor-pointer"
            >
              Cancelar edição
            </button>
          )}
        </div>
      </form>

      {/* Goals Progress List */}
      {progressList.length === 0 ? (
        <div className="bg-white border border-[#E6ECF4] rounded-2xl p-8 text-center">
          <Target className="w-8 h-8 text-[#718096] mx-auto" />
          <p className="mt-3 text-sm font-medium text-[#718096] max-w-md mx-auto">
            Nenhuma meta cadastrada. Crie metas mensais acima quando quiser acompanhar objetivos específicos de recebimento ou saldo líquido.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {progressList.map(({ goal, currentAmountCents, percentage, remainingCents, achieved }) => {
            const barWidth = Math.min(100, Math.max(0, percentage));
            return (
              <article
                key={goal.id}
                className="bg-white border border-[#E6ECF4] rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#718096]">
                      {goal.type === 'gross_monthly'
                        ? 'META DE RECEBIMENTOS'
                        : 'META DE SALDO LÍQUIDO'}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-[#172B45]">
                      {formatMonthYearBR(goal.period)}
                    </h3>
                  </div>

                  {achieved && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#20B56B]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Meta atingida</span>
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between text-sm tabular-nums">
                    <span className="font-bold text-[#172B45]">
                      {formatBRL(currentAmountCents)}{' '}
                      <span className="font-normal text-[#718096]">
                        de {formatBRL(goal.targetAmountCents)}
                      </span>
                    </span>
                    <span className="font-bold text-[#20B56B]">
                      {formatPercent(percentage)}
                    </span>
                  </div>

                  <div className="h-3 w-full bg-[#E6ECF4] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#20B56B] rounded-full transition-all"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  <p className="text-xs text-[#718096] tabular-nums">
                    {achieved
                      ? `Objetivo superado em ${formatBRL(currentAmountCents - goal.targetAmountCents)}.`
                      : `Falta ${formatBRL(remainingCents)} para alcançar a meta.`}
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E6ECF4]">
                  <button
                    type="button"
                    onClick={() => startEdit(goal)}
                    aria-label={`Editar meta de ${formatMonthYearBR(goal.period)}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0B2D5B] bg-[#F3F6FA] hover:bg-[#E6ECF4] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    aria-label={`Excluir meta de ${formatMonthYearBR(goal.period)}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#DC5555] bg-[#DC5555]/10 hover:bg-[#DC5555]/20 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
