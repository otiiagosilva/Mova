import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react';
import {
  Company,
  DateRange,
  PeriodPreset,
  ReportSubTab,
  WorkRecord,
} from '../types/mova';
import {
  computeAggregateStats,
  computeCompanyRankings,
  computeDailySeries,
  computeExpenseBreakdown,
  computeMonthlySeries,
  computeWeeklySeries,
  filterRecords,
} from '../utils/calculations';
import { formatBRL } from '../utils/money';
import {
  addDaysISO,
  formatDateBR,
  formatDurationMinutes,
  formatMonthYearBR,
  getBrazilCurrentMonthISO,
  getBrazilTodayISO,
  getDateRangeForPreset,
  getMonthBounds,
  getWeekBoundsMondayToSunday,
  isMonthIncomplete,
  shiftMonthISO,
} from '../utils/time';
import {
  ChartEmptyState,
  CompanyPerformanceChart,
  ComparisonBarChart,
  ExpensesDonutChart,
  FinancialLineChart,
  ProductivityChart,
} from './Charts';
import { PeriodFilterBar } from './PeriodFilterBar';

interface ReportsViewProps {
  records: WorkRecord[];
  companies: Company[];
  activeSubTab: ReportSubTab;
  onSubTabChange: (tab: ReportSubTab) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  records,
  companies,
  activeSubTab,
  onSubTabChange,
}) => {
  const todayISO = getBrazilTodayISO();

  // --- Weekly state (Mon-Sun) ---
  const [weekRefISO, setWeekRefISO] = useState(todayISO);
  const weekRange = useMemo(() => getWeekBoundsMondayToSunday(weekRefISO), [weekRefISO]);
  const prevWeekRange = useMemo(
    () => ({
      startDate: addDaysISO(weekRange.startDate, -7),
      endDate: addDaysISO(weekRange.endDate, -7),
    }),
    [weekRange]
  );

  const weekRecords = useMemo(
    () => filterRecords(records, { range: weekRange }),
    [records, weekRange]
  );
  const prevWeekRecords = useMemo(
    () => filterRecords(records, { range: prevWeekRange }),
    [records, prevWeekRange]
  );
  const weekStats = useMemo(() => computeAggregateStats(weekRecords), [weekRecords]);
  const prevWeekStats = useMemo(
    () => (prevWeekRecords.length > 0 ? computeAggregateStats(prevWeekRecords) : null),
    [prevWeekRecords]
  );
  const weekDailyPoints = useMemo(
    () => computeDailySeries(weekRecords, weekRange),
    [weekRecords, weekRange]
  );
  const bestWeekDay = useMemo(() => {
    const withData = weekDailyPoints.filter((d) => d.recordCount > 0);
    if (withData.length === 0) return null;
    return withData.reduce((best, curr) => (curr.netCents > best.netCents ? curr : best), withData[0]);
  }, [weekDailyPoints]);

  // --- Monthly state ---
  const [selectedMonth, setSelectedMonth] = useState(getBrazilCurrentMonthISO());
  const monthBounds = useMemo(() => getMonthBounds(selectedMonth), [selectedMonth]);
  const prevMonthISO = useMemo(() => shiftMonthISO(selectedMonth, -1), [selectedMonth]);
  const monthRecords = useMemo(
    () => filterRecords(records, { month: selectedMonth }),
    [records, selectedMonth]
  );
  const prevMonthRecords = useMemo(
    () => filterRecords(records, { month: prevMonthISO }),
    [records, prevMonthISO]
  );
  const monthStats = useMemo(() => computeAggregateStats(monthRecords), [monthRecords]);
  const prevMonthStats = useMemo(
    () => (prevMonthRecords.length > 0 ? computeAggregateStats(prevMonthRecords) : null),
    [prevMonthRecords]
  );
  const monthDailySeries = useMemo(
    () => computeDailySeries(monthRecords, monthBounds),
    [monthRecords, monthBounds]
  );
  const monthWeeklySeries = useMemo(
    () => computeWeeklySeries(monthRecords),
    [monthRecords]
  );
  const monthExpenses = useMemo(
    () => computeExpenseBreakdown(monthRecords),
    [monthRecords]
  );
  const monthCompanies = useMemo(
    () => computeCompanyRankings(monthRecords, companies),
    [monthRecords, companies]
  );
  const monthIncomplete = isMonthIncomplete(selectedMonth, todayISO);

  // --- Analytics state ---
  const [analyticsPreset, setAnalyticsPreset] = useState<PeriodPreset>('this_month');
  const [analyticsCustomRange, setAnalyticsCustomRange] = useState<DateRange>({
    startDate: todayISO.slice(0, 8) + '01',
    endDate: todayISO,
  });
  const [analyticsCompanyId, setAnalyticsCompanyId] = useState('all');
  const [lineGranularity, setLineGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const analyticsRange = useMemo(
    () => getDateRangeForPreset(analyticsPreset, analyticsCustomRange, todayISO),
    [analyticsPreset, analyticsCustomRange, todayISO]
  );

  const analyticsRecords = useMemo(
    () =>
      filterRecords(records, {
        range: analyticsRange,
        companyId: analyticsCompanyId,
      }),
    [records, analyticsRange, analyticsCompanyId]
  );

  const analyticsStats = useMemo(
    () => computeAggregateStats(analyticsRecords),
    [analyticsRecords]
  );

  const analyticsLinePoints = useMemo(() => {
    if (lineGranularity === 'weekly') return computeWeeklySeries(analyticsRecords);
    if (lineGranularity === 'monthly') return computeMonthlySeries(analyticsRecords);
    return computeDailySeries(analyticsRecords, analyticsRange);
  }, [analyticsRecords, analyticsRange, lineGranularity]);

  const analyticsDailyBars = useMemo(
    () => computeDailySeries(analyticsRecords, analyticsRange),
    [analyticsRecords, analyticsRange]
  );
  const analyticsActiveDays = useMemo(
    () => analyticsDailyBars.filter((d) => d.recordCount > 0),
    [analyticsDailyBars]
  );
  const bestAnalyticsDay = useMemo(() => {
    if (analyticsActiveDays.length === 0) return null;
    return analyticsActiveDays.reduce((a, b) => (b.netCents > a.netCents ? b : a), analyticsActiveDays[0]);
  }, [analyticsActiveDays]);
  const lowestAnalyticsDay = useMemo(() => {
    if (analyticsActiveDays.length < 2) return null;
    return analyticsActiveDays.reduce((a, b) => (b.netCents < a.netCents ? b : a), analyticsActiveDays[0]);
  }, [analyticsActiveDays]);

  const analyticsExpenses = useMemo(
    () => computeExpenseBreakdown(analyticsRecords),
    [analyticsRecords]
  );
  const analyticsCompanyRankings = useMemo(
    () => computeCompanyRankings(analyticsRecords, companies),
    [analyticsRecords, companies]
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
            Relatórios e Análises
          </h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Desempenho semanal, fechamento mensal e gráficos detalhados
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Seções de relatórios"
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E6ECF4] rounded-xl"
        >
          {(
            [
              { id: 'weekly', label: 'Semanal' },
              { id: 'monthly', label: 'Mensal' },
              { id: 'analytics', label: 'Análises' },
            ] as const
          ).map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSubTabChange(tab.id)}
                className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B2D5B] text-white'
                    : 'text-[#718096] hover:text-[#172B45] hover:bg-[#F3F6FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* ==================== WEEKLY REPORT ==================== */}
      {activeSubTab === 'weekly' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl p-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setWeekRefISO((d) => addDaysISO(d, -7))}
              aria-label="Semana anterior"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF4] text-[#172B45] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="text-center">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#718096]">
                SEMANA (SEGUNDA A DOMINGO)
              </span>
              <p className="text-sm sm:text-base font-bold text-[#172B45] tabular-nums mt-0.5">
                {formatDateBR(weekRange.startDate)} — {formatDateBR(weekRange.endDate)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setWeekRefISO((d) => addDaysISO(d, 7))}
              aria-label="Próxima semana"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF4] text-[#172B45] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Weekly KPI Grid (all 10 required metrics) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 tabular-nums">
            <div className="bg-[#0B2D5B] text-white rounded-xl p-4 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E6ECF4]/80">
                SALDO LÍQUIDO
              </span>
              <p className="mt-1.5 text-xl font-bold">{formatBRL(weekStats.netBalanceCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                TOTAL RECEBIDO
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#0B2D5B]">{formatBRL(weekStats.grossTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                TOTAL DE DESPESAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#DC5555]">{formatBRL(weekStats.expensesTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                PASSAGEM
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(weekStats.transportTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                ALIMENTAÇÃO
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(weekStats.foodTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                OUTRAS DESPESAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(weekStats.otherExpensesTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                DIAS TRABALHADOS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{weekStats.uniqueDaysWorked}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                HORAS EFETIVAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">
                {formatDurationMinutes(weekStats.totalEffectiveMinutes)}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA / DIA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#20B56B]">
                {weekStats.uniqueDaysWorked > 0
                  ? formatBRL(weekStats.avgNetPerDayCents)
                  : 'Não disponível'}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA / HORA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#20B56B]">
                {weekStats.avgNetPerHourCents !== null
                  ? formatBRL(weekStats.avgNetPerHourCents)
                  : 'Não disponível'}
              </p>
            </div>
          </div>

          {/* Weekly Highlights & Comparison */}
          {(bestWeekDay || prevWeekStats) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {bestWeekDay && (
                <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5">
                  <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#718096]">
                    MELHOR RESULTADO DA SEMANA
                  </span>
                  <p className="mt-2 text-lg font-bold text-[#20B56B] tabular-nums">
                    {formatDateBR(bestWeekDay.key)} · {formatBRL(bestWeekDay.netCents)}
                  </p>
                  <p className="mt-1 text-xs text-[#718096] tabular-nums">
                    Recebido: {formatBRL(bestWeekDay.grossCents)} ({bestWeekDay.recordCount}{' '}
                    {bestWeekDay.recordCount === 1 ? 'registro' : 'registros'})
                  </p>
                </div>
              )}

              {prevWeekStats && (
                <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5">
                  <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#718096]">
                    COMPARAÇÃO COM A SEMANA ANTERIOR
                  </span>
                  {(() => {
                    const diff = weekStats.netBalanceCents - prevWeekStats.netBalanceCents;
                    return (
                      <>
                        <p
                          className={`mt-2 text-lg font-bold tabular-nums inline-flex items-center gap-1.5 ${
                            diff >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                          }`}
                        >
                          {diff >= 0 ? (
                            <ArrowUpRight className="w-5 h-5" />
                          ) : (
                            <ArrowDownRight className="w-5 h-5" />
                          )}
                          <span>
                            {diff >= 0 ? '+' : ''}
                            {formatBRL(diff)} de saldo líquido
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#718096] tabular-nums">
                          Semana anterior: {formatBRL(prevWeekStats.netBalanceCents)} líquidos
                        </p>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Daily Performance Bar Chart */}
          <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-1">
              DESEMPENHO DIÁRIO DA SEMANA
            </h2>
            <p className="text-sm font-semibold text-[#172B45] mb-4">
              Comparação entre recebimentos e saldo líquido (segunda a domingo)
            </p>
            <ComparisonBarChart points={weekDailyPoints} mode="gross_vs_net" />
          </section>
        </div>
      )}

      {/* ==================== MONTHLY REPORT ==================== */}
      {activeSubTab === 'monthly' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#718096]">
                MÊS DE REFERÊNCIA
              </span>
              <p className="text-base sm:text-lg font-bold text-[#172B45] mt-0.5">
                {formatMonthYearBR(selectedMonth)}
              </p>
            </div>

            <input
              type="month"
              aria-label="Selecionar mês do relatório"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-semibold text-[#172B45]"
            />
          </div>

          {monthIncomplete && (
            <div className="p-4 rounded-xl bg-[#0B2D5B]/6 border border-[#0B2D5B]/20 flex items-start gap-3 text-sm text-[#172B45]">
              <Info className="w-5 h-5 text-[#0B2D5B] shrink-0 mt-0.5" />
              <span>
                <strong>Período em andamento:</strong> {formatMonthYearBR(selectedMonth)} ainda não foi encerrado. As comparações com meses anteriores refletem apenas o acumulado até a data atual.
              </span>
            </div>
          )}

          {/* 12 Monthly Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
            <div className="bg-[#0B2D5B] text-white rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E6ECF4]/80">
                SALDO LÍQUIDO
              </span>
              <p className="mt-1.5 text-xl font-bold">{formatBRL(monthStats.netBalanceCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                TOTAL RECEBIDO
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#0B2D5B]">{formatBRL(monthStats.grossTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                TOTAL DE DESPESAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#DC5555]">{formatBRL(monthStats.expensesTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                PASSAGEM
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(monthStats.transportTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                ALIMENTAÇÃO
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(monthStats.foodTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                OUTRAS DESPESAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{formatBRL(monthStats.otherExpensesTotalCents)}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                DIAS TRABALHADOS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">{monthStats.uniqueDaysWorked}</p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                HORAS TRABALHADAS
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#172B45]">
                {formatDurationMinutes(monthStats.totalEffectiveMinutes)}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA RECEBIDA / DIA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#0B2D5B]">
                {monthStats.uniqueDaysWorked > 0
                  ? formatBRL(monthStats.avgGrossPerDayCents)
                  : 'Não disponível'}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA / DIA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#20B56B]">
                {monthStats.uniqueDaysWorked > 0
                  ? formatBRL(monthStats.avgNetPerDayCents)
                  : 'Não disponível'}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA RECEBIDA / HORA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#0B2D5B]">
                {monthStats.avgGrossPerHourCents !== null
                  ? formatBRL(monthStats.avgGrossPerHourCents)
                  : 'Não disponível'}
              </p>
            </div>
            <div className="bg-white border border-[#E6ECF4] rounded-xl p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#718096]">
                MÉDIA LÍQUIDA / HORA
              </span>
              <p className="mt-1.5 text-lg font-bold text-[#20B56B]">
                {monthStats.avgNetPerHourCents !== null
                  ? formatBRL(monthStats.avgNetPerHourCents)
                  : 'Não disponível'}
              </p>
            </div>
          </div>

          {prevMonthStats && (
            <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#718096]">
                  COMPARAÇÃO COM {formatMonthYearBR(prevMonthISO).toUpperCase()}
                </span>
                {(() => {
                  const diff = monthStats.netBalanceCents - prevMonthStats.netBalanceCents;
                  return (
                    <p
                      className={`mt-1.5 text-lg font-bold tabular-nums ${
                        diff >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                      }`}
                    >
                      {diff >= 0 ? '+' : ''}
                      {formatBRL(diff)} de diferença no saldo líquido
                    </p>
                  );
                })()}
              </div>
              <div className="text-right text-xs text-[#718096] tabular-nums">
                <div>Mês anterior recebido: {formatBRL(prevMonthStats.grossTotalCents)}</div>
                <div>Mês anterior líquido: {formatBRL(prevMonthStats.netBalanceCents)}</div>
              </div>
            </div>
          )}

          {/* 6 Monthly Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                RECEBIMENTOS VERSUS DESPESAS
              </h2>
              <ComparisonBarChart points={monthDailySeries} mode="gross_vs_expenses" />
            </section>

            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                EVOLUÇÃO DO SALDO LÍQUIDO
              </h2>
              <FinancialLineChart points={monthDailySeries} showExpenses />
            </section>

            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                DESPESAS POR CATEGORIA
              </h2>
              <ExpensesDonutChart
                categories={monthExpenses}
                totalExpensesCents={monthStats.expensesTotalCents}
              />
            </section>

            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                EVOLUÇÃO SEMANAL NO MÊS
              </h2>
              <ComparisonBarChart points={monthWeeklySeries} mode="gross_vs_net" />
            </section>

            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                DESEMPENHO POR EMPRESA
              </h2>
              <CompanyPerformanceChart rankings={monthCompanies} />
            </section>

            <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096] mb-3">
                PRODUTIVIDADE POR HORA
              </h2>
              <ProductivityChart points={monthDailySeries} />
            </section>
          </div>
        </div>
      )}

      {/* ==================== ANALYTICS SECTION ==================== */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl p-4 sm:p-5 space-y-4">
            <PeriodFilterBar
              preset={analyticsPreset}
              onPresetChange={setAnalyticsPreset}
              customRange={analyticsCustomRange}
              onCustomRangeChange={setAnalyticsCustomRange}
              resolvedRange={analyticsRange}
            />

            <div className="pt-2 border-t border-[#E6ECF4] flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="analytics-company-filter" className="text-xs font-semibold uppercase tracking-wider text-[#718096]">
                Filtrar por empresa
              </label>
              <select
                id="analytics-company-filter"
                value={analyticsCompanyId}
                onChange={(e) => setAnalyticsCompanyId(e.target.value)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-medium text-[#172B45]"
              >
                <option value="all">Todas as empresas</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {analyticsRecords.length === 0 ? (
            <ChartEmptyState message="Nenhum registro encontrado para os filtros de análise selecionados." />
          ) : (
            <div className="space-y-6">
              {/* Gráfico 1: Evolução Financeira */}
              <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                      GRÁFICO 1 — EVOLUÇÃO FINANCEIRA
                    </h2>
                    <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                      Recebimentos, despesas e saldo líquido
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-[#F3F6FA] border border-[#E6ECF4] rounded-xl">
                    {(
                      [
                        { id: 'daily', label: 'Diário' },
                        { id: 'weekly', label: 'Semanal' },
                        { id: 'monthly', label: 'Mensal' },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setLineGranularity(g.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          lineGranularity === g.id
                            ? 'bg-[#0B2D5B] text-white'
                            : 'text-[#718096] hover:text-[#172B45]'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <FinancialLineChart points={analyticsLinePoints} showExpenses />
              </section>

              {/* Gráfico 2 & Gráfico 3 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                      GRÁFICO 2 — DESPESAS POR CATEGORIA
                    </h2>
                    <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                      Distribuição entre passagem, alimentação e outras despesas
                    </p>
                  </div>
                  <ExpensesDonutChart
                    categories={analyticsExpenses}
                    totalExpensesCents={analyticsStats.expensesTotalCents}
                  />
                </section>

                <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                      GRÁFICO 3 — DESEMPENHO POR DIA
                    </h2>
                    <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                      Comparação de recebimentos e saldo líquido por data
                    </p>
                  </div>

                  <ComparisonBarChart points={analyticsDailyBars} mode="gross_vs_net" />

                  {(bestAnalyticsDay || lowestAnalyticsDay) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs tabular-nums">
                      {bestAnalyticsDay && (
                        <div className="p-3 rounded-xl bg-[#20B56B]/8 border border-[#20B56B]/25">
                          <span className="text-[#718096] block">Melhor dia</span>
                          <strong className="text-[#20B56B]">
                            {formatDateBR(bestAnalyticsDay.key)} · {formatBRL(bestAnalyticsDay.netCents)}
                          </strong>
                        </div>
                      )}
                      {lowestAnalyticsDay && (
                        <div className="p-3 rounded-xl bg-[#DC5555]/8 border border-[#DC5555]/25">
                          <span className="text-[#718096] block">Menor resultado</span>
                          <strong className="text-[#DC5555]">
                            {formatDateBR(lowestAnalyticsDay.key)} · {formatBRL(lowestAnalyticsDay.netCents)}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* Gráfico 4 & Gráfico 5 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                      GRÁFICO 4 — PRODUTIVIDADE POR HORA
                    </h2>
                    <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                      Considera exclusivamente registros com horários válidos
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
                    <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]">
                      <span className="text-[#718096] block">Horas efetivas</span>
                      <strong className="text-sm text-[#172B45]">
                        {formatDurationMinutes(analyticsStats.totalEffectiveMinutes)}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]">
                      <span className="text-[#718096] block">Bruto / hora</span>
                      <strong className="text-sm text-[#0B2D5B]">
                        {analyticsStats.avgGrossPerHourCents !== null
                          ? formatBRL(analyticsStats.avgGrossPerHourCents)
                          : 'Não disponível'}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]">
                      <span className="text-[#718096] block">Líquido / hora</span>
                      <strong className="text-sm text-[#20B56B]">
                        {analyticsStats.avgNetPerHourCents !== null
                          ? formatBRL(analyticsStats.avgNetPerHourCents)
                          : 'Não disponível'}
                      </strong>
                    </div>
                  </div>

                  <ProductivityChart points={analyticsDailyBars} />
                </section>

                <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
                      GRÁFICO 5 — DESEMPENHO POR EMPRESA
                    </h2>
                    <p className="text-sm font-semibold text-[#172B45] mt-0.5">
                      Comparativo ordenado pelo maior resultado líquido
                    </p>
                  </div>
                  <CompanyPerformanceChart rankings={analyticsCompanyRankings} />
                </section>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
