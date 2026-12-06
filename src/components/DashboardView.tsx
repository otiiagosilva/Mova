import React, { useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Plus,
  Settings,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Company,
  DateRange,
  PeriodPreset,
  UserProfile,
  WorkRecord,
} from '../types/mova';
import {
  computeAggregateStats,
  computeDailySeries,
  computeRecordMetrics,
  filterRecords,
  sortRecordsNewestFirst,
} from '../utils/calculations';
import { formatBRL } from '../utils/money';
import {
  formatDateBR,
  formatDurationMinutes,
  getBrazilTodayISO,
  getDateRangeForPreset,
  getGreetingPT,
  getPreviousDateRangeForPreset,
} from '../utils/time';
import { FinancialLineChart } from './Charts';
import { MovaLogo } from './MovaLogo';
import { PeriodFilterBar } from './PeriodFilterBar';

interface DashboardViewProps {
  profile: UserProfile;
  records: WorkRecord[];
  companies: Company[];
  periodPreset: PeriodPreset;
  onPeriodPresetChange: (p: PeriodPreset) => void;
  customRange: DateRange;
  onCustomRangeChange: (r: DateRange) => void;
  onOpenNewRecord: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onSelectRecordForEdit: (record: WorkRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  records,
  companies,
  periodPreset,
  onPeriodPresetChange,
  customRange,
  onCustomRangeChange,
  onOpenNewRecord,
  onOpenHistory,
  onOpenSettings,
  onSelectRecordForEdit,
}) => {
  const todayISO = getBrazilTodayISO();
  const greeting = getGreetingPT();
  const firstName = profile.name.split(' ')[0] || 'Usuário';

  const resolvedRange = useMemo(
    () => getDateRangeForPreset(periodPreset, customRange, todayISO),
    [periodPreset, customRange, todayISO]
  );

  const periodRecords = useMemo(
    () => filterRecords(records, { range: resolvedRange }),
    [records, resolvedRange]
  );

  const stats = useMemo(
    () => computeAggregateStats(periodRecords),
    [periodRecords]
  );

  const prevRange = useMemo(
    () => getPreviousDateRangeForPreset(periodPreset, resolvedRange),
    [periodPreset, resolvedRange]
  );

  const prevStats = useMemo(() => {
    if (!prevRange) return null;
    const prevRecs = filterRecords(records, { range: prevRange });
    if (prevRecs.length === 0) return null;
    return computeAggregateStats(prevRecs);
  }, [records, prevRange]);

  const netDeltaCents =
    prevStats !== null ? stats.netBalanceCents - prevStats.netBalanceCents : null;

  const chartPoints = useMemo(
    () => computeDailySeries(periodRecords, resolvedRange),
    [periodRecords, resolvedRange]
  );

  const recentRecords = useMemo(
    () => sortRecordsNewestFirst(periodRecords).slice(0, 5),
    [periodRecords]
  );

  const companiesMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c.name])),
    [companies]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="md:hidden mb-2">
            <MovaLogo variant="dark" size="sm" />
          </div>
          <p className="text-sm font-medium text-[#718096]">
            {greeting}, <span className="text-[#172B45] font-semibold">{firstName}</span>
            <span className="mx-2 text-[#E6ECF4]">·</span>
            <span className="tabular-nums">{formatDateBR(todayISO)}</span>
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172B45] mt-0.5">
            Painel Financeiro
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewRecord}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo registro</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Abrir configurações"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E6ECF4] hover:bg-[#F3F6FA] text-[#172B45] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Initial Empty State when user has zero records overall */}
      {records.length === 0 ? (
        <section
          aria-label="Estado inicial"
          className="bg-white border border-[#E6ECF4] rounded-2xl p-8 sm:p-12 text-center"
        >
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0B2D5B]/8 flex items-center justify-center">
            <MovaLogo variant="dark" showWordmark={false} size="md" />
          </div>
          <h2 className="mt-5 text-xl font-bold text-[#172B45]">
            Seu painel está pronto para começar
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[#718096] max-w-md mx-auto leading-relaxed">
            Você ainda não possui trabalhos registrados. Cadastre seu primeiro recebimento e acompanhe seu saldo líquido, despesas e produtividade real.
          </p>
          <button
            type="button"
            onClick={onOpenNewRecord}
            className="mt-7 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white text-sm font-bold tracking-wide transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>REGISTRAR PRIMEIRO TRABALHO</span>
          </button>
        </section>
      ) : (
        <>
          {/* Period Filter */}
          <PeriodFilterBar
            preset={periodPreset}
            onPresetChange={onPeriodPresetChange}
            customRange={customRange}
            onCustomRangeChange={onCustomRangeChange}
            resolvedRange={resolvedRange}
          />

          {/* Primary Hero Card: SALDO LÍQUIDO */}
          <section
            aria-label="Saldo líquido do período"
            className="bg-[#0B2D5B] text-white rounded-2xl p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E6ECF4]/80">
                  SALDO LÍQUIDO
                </h2>
                <p
                  data-testid="dashboard-net-balance"
                  className={`mt-2 text-3xl sm:text-4xl font-bold tabular-nums tracking-tight ${
                    stats.netBalanceCents >= 0 ? 'text-white' : 'text-[#FCA5A5]'
                  }`}
                >
                  {formatBRL(stats.netBalanceCents)}
                </p>
                <p className="mt-2 text-xs sm:text-sm text-[#E6ECF4]/80">
                  Resultado após descontar passagem, alimentação e outras despesas ({stats.recordCount}{' '}
                  {stats.recordCount === 1 ? 'registro' : 'registros'}).
                </p>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                    stats.netBalanceCents >= 0
                      ? 'bg-[#20B56B]/20 text-[#6EE7B7]'
                      : 'bg-[#DC5555]/25 text-[#FCA5A5]'
                  }`}
                >
                  {stats.netBalanceCents >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                  <span>
                    {stats.netBalanceCents >= 0 ? 'Resultado positivo' : 'Resultado negativo'}
                  </span>
                </span>

                {netDeltaCents !== null && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#E6ECF4]/85 tabular-nums">
                    {netDeltaCents >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#20B56B]" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5 text-[#DC5555]" />
                    )}
                    <span>
                      {netDeltaCents >= 0 ? '+' : ''}
                      {formatBRL(netDeltaCents)} vs. período anterior
                    </span>
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Tier 2 Hierarchy: Total Recebido & Total de Despesas */}
          <section
            aria-label="Resumo financeiro principal"
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                TOTAL RECEBIDO
              </h3>
              <p
                data-testid="dashboard-gross-total"
                className="mt-2 text-2xl font-bold text-[#0B2D5B] tabular-nums"
              >
                {formatBRL(stats.grossTotalCents)}
              </p>
              <p className="mt-1 text-xs text-[#718096]">
                Soma dos valores brutos registrados no período
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                TOTAL DE DESPESAS
              </h3>
              <p
                data-testid="dashboard-expenses-total"
                className="mt-2 text-2xl font-bold text-[#DC5555] tabular-nums"
              >
                {formatBRL(stats.expensesTotalCents)}
              </p>
              <p className="mt-1 text-xs text-[#718096]">
                Passagem, alimentação e outras despesas
              </p>
            </div>
          </section>

          {/* Tier 3: Expense Breakdown + Productivity Indicators */}
          <section
            aria-label="Indicadores detalhados"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                PASSAGEM / TRANSPORTE
              </h3>
              <p className="mt-1.5 text-lg font-bold text-[#172B45] tabular-nums">
                {formatBRL(stats.transportTotalCents)}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                ALIMENTAÇÃO
              </h3>
              <p className="mt-1.5 text-lg font-bold text-[#172B45] tabular-nums">
                {formatBRL(stats.foodTotalCents)}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                OUTRAS DESPESAS
              </h3>
              <p className="mt-1.5 text-lg font-bold text-[#172B45] tabular-nums">
                {formatBRL(stats.otherExpensesTotalCents)}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                DIAS TRABALHADOS
              </h3>
              <p
                data-testid="dashboard-days-worked"
                className="mt-1.5 text-lg font-bold text-[#172B45] tabular-nums"
              >
                {stats.uniqueDaysWorked}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                HORAS TRABALHADAS
              </h3>
              <p
                data-testid="dashboard-hours-worked"
                className="mt-1.5 text-lg font-bold text-[#172B45] tabular-nums"
              >
                {formatDurationMinutes(stats.totalEffectiveMinutes)}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA POR DIA
              </h3>
              <p className="mt-1.5 text-lg font-bold text-[#20B56B] tabular-nums">
                {stats.uniqueDaysWorked > 0 ? formatBRL(stats.avgNetPerDayCents) : 'Não disponível'}
              </p>
            </div>

            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4 col-span-2 sm:col-span-1 lg:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA POR HORA
              </h3>
              <p
                data-testid="dashboard-net-per-hour"
                className="mt-1.5 text-lg font-bold text-[#20B56B] tabular-nums"
              >
                {stats.avgNetPerHourCents !== null
                  ? formatBRL(stats.avgNetPerHourCents)
                  : 'Não disponível'}
              </p>
            </div>
          </section>

          {/* Financial Evolution Summary Chart */}
          <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                  EVOLUÇÃO FINANCEIRA
                </h2>
                <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                  Recebimentos e saldo líquido no período
                </p>
              </div>
            </div>
            <FinancialLineChart points={chartPoints} showExpenses={false} height={220} />
          </section>

          {/* Recent Records */}
          <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                  ÚLTIMOS REGISTROS
                </h2>
                <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                  Movimentações mais recentes do período
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0B2D5B] hover:underline whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] px-2"
              >
                <span>Ver histórico</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {recentRecords.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#718096] bg-[#F3F6FA] rounded-xl border border-[#E6ECF4]">
                Nenhum registro encontrado no período selecionado.
              </div>
            ) : (
              <div className="divide-y divide-[#E6ECF4]">
                {recentRecords.map((rec) => {
                  const m = computeRecordMetrics(rec);
                  const companyLabel = companiesMap.get(rec.companyId) ?? rec.companyName;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSelectRecordForEdit(rec)}
                      className="w-full py-3.5 px-2 -mx-2 rounded-xl hover:bg-[#F3F6FA] flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172B45] truncate">
                          {companyLabel}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#718096] tabular-nums">
                          <span>{formatDateBR(rec.date)}</span>
                          {rec.startTime && rec.endTime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                {rec.startTime}–{rec.endTime} ({formatDurationMinutes(m.effectiveMinutes)})
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <p
                          className={`text-sm font-bold ${
                            m.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                          }`}
                        >
                          {formatBRL(m.netBalanceCents)}
                        </p>
                        <p className="text-[11px] text-[#718096] mt-0.5">
                          Bruto {formatBRL(rec.grossAmountCents)} · Desp. {formatBRL(m.totalExpensesCents)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
