import React, { useState } from 'react';
import {
  CompanyRankingItem,
  ExpenseCategoryItem,
  TimeSeriesPoint,
} from '../types/mova';
import { formatBRL, formatBRLCompact, formatPercent } from '../utils/money';
import { formatDurationMinutes } from '../utils/time';

interface ChartEmptyStateProps {
  message?: string;
}

export const ChartEmptyState: React.FC<ChartEmptyStateProps> = ({
  message = 'Ainda não há dados suficientes no período selecionado para exibir este gráfico.',
}) => (
  <div className="py-10 px-4 text-center bg-[#F3F6FA] rounded-xl border border-[#E6ECF4]">
    <p className="text-sm font-medium text-[#718096] max-w-sm mx-auto">{message}</p>
  </div>
);

interface FinancialLineChartProps {
  points: TimeSeriesPoint[];
  showExpenses?: boolean;
  height?: number;
}

export const FinancialLineChart: React.FC<FinancialLineChartProps> = ({
  points,
  showExpenses = true,
  height = 240,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const hasAnyMovement = points.some(
    (p) => p.grossCents !== 0 || p.expensesCents !== 0 || p.netCents !== 0
  );
  if (points.length === 0 || !hasAnyMovement) {
    return <ChartEmptyState />;
  }

  const defaultActiveIndex = (() => {
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      if (p.recordCount > 0 || p.grossCents !== 0 || p.expensesCents !== 0 || p.netCents !== 0) {
        return i;
      }
    }
    return points.length - 1;
  })();

  const activeIndex =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : defaultActiveIndex;
  const activePoint = points[activeIndex];

  const width = 640;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = points.flatMap((p) =>
    showExpenses ? [p.grossCents, p.expensesCents, p.netCents, 0] : [p.grossCents, p.netCents, 0]
  );
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = Math.max(100, rawMax - rawMin);
  const minVal = rawMin < 0 ? rawMin - Math.round(span * 0.08) : 0;
  const maxVal = rawMax + Math.round(span * 0.1);
  const range = Math.max(100, maxVal - minVal);

  const getX = (idx: number) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const getY = (val: number) =>
    padTop + plotH - ((val - minVal) / range) * plotH;

  const buildPath = (accessor: (p: TimeSeriesPoint) => number) =>
    points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(accessor(p)).toFixed(1)}`)
      .join(' ');

  const yTicks = [minVal, Math.round(minVal + range / 2), maxVal];
  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="space-y-3">
      {/* Selected Point Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] text-xs">
        <span className="font-bold text-[#172B45] tabular-nums">
          {activePoint.label}
        </span>
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B2D5B]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0B2D5B]" aria-hidden="true" />
            Recebido: {formatBRL(activePoint.grossCents)}
          </span>
          {showExpenses && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#DC5555]">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DC5555]" aria-hidden="true" />
              Despesas: {formatBRL(activePoint.expensesCents)}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              activePoint.netCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-sm ${
                activePoint.netCents >= 0 ? 'bg-[#20B56B]' : 'bg-[#DC5555]'
              }`}
              aria-hidden="true"
            />
            Saldo líquido: {formatBRL(activePoint.netCents)}
          </span>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Gráfico de evolução financeira"
        >
          {/* Minimal Horizontal Reference Lines */}
          {yTicks.map((val, idx) => {
            const y = getY(val);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E6ECF4"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#718096"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {formatBRLCompact(val)}
                </text>
              </g>
            );
          })}

          {/* Zero baseline if negative exists */}
          {minVal < 0 && (
            <line
              x1={padLeft}
              y1={getY(0)}
              x2={width - padRight}
              y2={getY(0)}
              stroke="#718096"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.5"
            />
          )}

          {/* Active vertical guide */}
          <line
            x1={getX(activeIndex)}
            y1={padTop}
            x2={getX(activeIndex)}
            y2={height - padBottom}
            stroke="#0B2D5B"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.35"
          />

          {/* Series Paths */}
          {points.length > 1 && (
            <>
              <path
                d={buildPath((p) => p.grossCents)}
                fill="none"
                stroke="#0B2D5B"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {showExpenses && (
                <path
                  d={buildPath((p) => p.expensesCents)}
                  fill="none"
                  stroke="#DC5555"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="5 3"
                />
              )}
              <path
                d={buildPath((p) => p.netCents)}
                fill="none"
                stroke="#20B56B"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Interactive Data Points */}
          {points.map((p, idx) => {
            const cx = getX(idx);
            const isSelected = idx === activeIndex;
            const showLabel = idx % labelStep === 0 || idx === points.length - 1;
            return (
              <g
                key={p.key}
                onClick={() => setSelectedIndex(idx)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className="cursor-pointer"
              >
                {/* Invisible wider hit column */}
                <rect
                  x={cx - Math.max(10, plotW / Math.max(points.length * 2, 2))}
                  y={padTop}
                  width={Math.max(20, plotW / Math.max(points.length, 1))}
                  height={plotH}
                  fill="transparent"
                />
                <circle
                  cx={cx}
                  cy={getY(p.grossCents)}
                  r={isSelected ? 5 : 3.2}
                  fill="#0B2D5B"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                {showExpenses && (
                  <circle
                    cx={cx}
                    cy={getY(p.expensesCents)}
                    r={isSelected ? 4.5 : 2.8}
                    fill="#DC5555"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={cx}
                  cy={getY(p.netCents)}
                  r={isSelected ? 5 : 3.2}
                  fill={p.netCents >= 0 ? '#20B56B' : '#DC5555'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fill={isSelected ? '#0B2D5B' : '#718096'}
                    fontWeight={isSelected ? '700' : '500'}
                    fontSize="10"
                    className="tabular-nums"
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#718096]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#0B2D5B] inline-block" aria-hidden="true" />
          Recebimentos
        </span>
        {showExpenses && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#DC5555] inline-block" aria-hidden="true" />
            Despesas
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#20B56B] inline-block" aria-hidden="true" />
          Saldo líquido
        </span>
      </div>
    </div>
  );
};

interface ComparisonBarChartProps {
  points: TimeSeriesPoint[];
  mode?: 'gross_vs_net' | 'gross_vs_expenses';
  height?: number;
}

export const ComparisonBarChart: React.FC<ComparisonBarChartProps> = ({
  points,
  mode = 'gross_vs_net',
  height = 230,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const hasData = points.some((p) => p.grossCents > 0 || p.expensesCents > 0 || p.netCents !== 0);
  if (points.length === 0 || !hasData) {
    return <ChartEmptyState />;
  }

  const defaultActiveIndex = (() => {
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      if (p.recordCount > 0 || p.grossCents !== 0 || p.expensesCents !== 0 || p.netCents !== 0) {
        return i;
      }
    }
    return points.length - 1;
  })();

  const activeIndex =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : defaultActiveIndex;
  const active = points[activeIndex];

  const width = 640;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const vals = points.flatMap((p) =>
    mode === 'gross_vs_net' ? [p.grossCents, Math.max(0, p.netCents), 0] : [p.grossCents, p.expensesCents, 0]
  );
  const maxVal = Math.max(100, ...vals);
  const groupW = plotW / points.length;
  const barW = Math.min(18, Math.max(5, groupW * 0.32));
  const labelStep = Math.max(1, Math.ceil(points.length / 8));

  const getY = (v: number) => padTop + plotH - (Math.max(0, v) / maxVal) * plotH;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] text-xs">
        <span className="font-bold text-[#172B45] tabular-nums">{active.label}</span>
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span className="font-semibold text-[#0B2D5B]">
            Recebido: {formatBRL(active.grossCents)}
          </span>
          {mode === 'gross_vs_net' ? (
            <span className={`font-semibold ${active.netCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'}`}>
              Saldo líquido: {formatBRL(active.netCents)}
            </span>
          ) : (
            <span className="font-semibold text-[#DC5555]">
              Despesas: {formatBRL(active.expensesCents)}
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Gráfico de barras comparativo"
      >
        {[0, Math.round(maxVal / 2), maxVal].map((tick, idx) => {
          const y = getY(tick);
          return (
            <g key={idx}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E6ECF4" strokeWidth="1" />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fill="#718096" fontSize="10" className="tabular-nums">
                {formatBRLCompact(tick)}
              </text>
            </g>
          );
        })}

        {points.map((p, idx) => {
          const cx = padLeft + idx * groupW + groupW / 2;
          const val1 = p.grossCents;
          const val2 = mode === 'gross_vs_net' ? Math.max(0, p.netCents) : p.expensesCents;
          const y1 = getY(val1);
          const y2 = getY(val2);
          const h1 = padTop + plotH - y1;
          const h2 = padTop + plotH - y2;
          const isSelected = idx === activeIndex;
          const showLabel = idx % labelStep === 0 || idx === points.length - 1;

          return (
            <g
              key={p.key}
              onClick={() => setSelectedIndex(idx)}
              onMouseEnter={() => setSelectedIndex(idx)}
              className="cursor-pointer"
            >
              <rect
                x={cx - groupW / 2}
                y={padTop}
                width={groupW}
                height={plotH}
                fill={isSelected ? 'rgba(11,45,91,0.04)' : 'transparent'}
              />
              <rect
                x={cx - barW - 1.5}
                y={y1}
                width={barW}
                height={Math.max(1, h1)}
                rx="3"
                fill="#0B2D5B"
                opacity={isSelected ? 1 : 0.85}
              />
              <rect
                x={cx + 1.5}
                y={y2}
                width={barW}
                height={Math.max(1, h2)}
                rx="3"
                fill={
                  mode === 'gross_vs_net'
                    ? p.netCents >= 0
                      ? '#20B56B'
                      : '#DC5555'
                    : '#DC5555'
                }
                opacity={isSelected ? 1 : 0.85}
              />
              {showLabel && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  fill={isSelected ? '#0B2D5B' : '#718096'}
                  fontWeight={isSelected ? '700' : '500'}
                  fontSize="10"
                  className="tabular-nums"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-4 text-xs text-[#718096]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#0B2D5B] inline-block" aria-hidden="true" />
          Recebimentos
        </span>
        {mode === 'gross_vs_net' ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#20B56B] inline-block" aria-hidden="true" />
            Saldo líquido
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#DC5555] inline-block" aria-hidden="true" />
            Despesas
          </span>
        )}
      </div>
    </div>
  );
};

interface ExpensesDonutChartProps {
  categories: ExpenseCategoryItem[];
  totalExpensesCents: number;
}

const CATEGORY_COLORS: Record<ExpenseCategoryItem['key'], string> = {
  transport: '#0B2D5B',
  food: '#DC5555',
  other: '#718096',
};

export const ExpensesDonutChart: React.FC<ExpensesDonutChartProps> = ({
  categories,
  totalExpensesCents,
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (categories.length === 0 || totalExpensesCents <= 0) {
    return (
      <ChartEmptyState message="Nenhuma despesa registrada neste período. Quando houver despesas, a distribuição por categoria aparecerá aqui." />
    );
  }

  const radius = 64;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;
  let offsetAccum = 0;

  const segments = categories.map((cat) => {
    const length = (cat.percentage / 100) * circumference;
    const segment = {
      ...cat,
      strokeDasharray: `${length} ${circumference}`,
      strokeDashoffset: -offsetAccum,
      color: CATEGORY_COLORS[cat.key],
    };
    offsetAccum += length;
    return segment;
  });

  const active =
    segments.find((s) => s.key === selectedKey) ?? segments[0];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label="Despesas por categoria">
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="#E6ECF4"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => (
            <circle
              key={seg.key}
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={active.key === seg.key ? strokeWidth + 3 : strokeWidth}
              strokeDasharray={seg.strokeDasharray}
              strokeDashoffset={seg.strokeDashoffset}
              className="cursor-pointer transition-all"
              onClick={() => setSelectedKey(seg.key)}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
            Total
          </span>
          <span className="text-sm font-bold text-[#172B45] tabular-nums mt-0.5">
            {formatBRL(totalExpensesCents)}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const isSelected = active.key === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              onClick={() => setSelectedKey(seg.key)}
              className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#F3F6FA] border-[#0B2D5B]/30'
                  : 'bg-white border-[#E6ECF4] hover:bg-[#F3F6FA]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#172B45] truncate">
                  {seg.label}
                </span>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-sm font-bold text-[#172B45]">
                  {formatBRL(seg.amountCents)}
                </div>
                <div className="text-xs font-medium text-[#718096]">
                  {formatPercent(seg.percentage)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface ProductivityChartProps {
  points: TimeSeriesPoint[];
}

export const ProductivityChart: React.FC<ProductivityChartProps> = ({ points }) => {
  const validPoints = points.filter(
    (p) => p.effectiveMinutes !== null && p.effectiveMinutes > 0 && p.netPerHourCents !== null
  );

  if (validPoints.length === 0) {
    return (
      <ChartEmptyState message="Nenhum registro com horário válido neste período. Informe início e término nos registros para acompanhar a produtividade por hora." />
    );
  }

  return (
    <div className="space-y-2.5">
      {validPoints.map((pt) => {
        const netHour = pt.netPerHourCents ?? 0;
        const grossHour = pt.grossPerHourCents ?? 0;
        const maxHour = Math.max(
          1,
          ...validPoints.map((v) => Math.max(v.grossPerHourCents ?? 0, Math.abs(v.netPerHourCents ?? 0)))
        );
        const grossPct = Math.min(100, Math.round((grossHour / maxHour) * 100));
        const netPct = Math.min(100, Math.round((Math.max(0, netHour) / maxHour) * 100));

        return (
          <div key={pt.key} className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
              <span className="font-bold text-[#172B45] tabular-nums">
                {pt.label} · {formatDurationMinutes(pt.effectiveMinutes)}
              </span>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-medium text-[#0B2D5B]">
                  Bruto/h: {formatBRL(grossHour)}
                </span>
                <span className={`font-bold ${netHour >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'}`}>
                  Líquido/h: {formatBRL(netHour)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 w-full bg-[#E6ECF4] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0B2D5B] rounded-full"
                  style={{ width: `${grossPct}%` }}
                />
              </div>
              <div className="h-2 w-full bg-[#E6ECF4] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${netHour >= 0 ? 'bg-[#20B56B]' : 'bg-[#DC5555]'}`}
                  style={{ width: `${netPct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface CompanyPerformanceChartProps {
  rankings: CompanyRankingItem[];
}

export const CompanyPerformanceChart: React.FC<CompanyPerformanceChartProps> = ({ rankings }) => {
  const activeWithRecords = rankings.filter((r) => r.stats.recordCount > 0);
  if (activeWithRecords.length === 0) {
    return (
      <ChartEmptyState message="Registre trabalhos vinculados às empresas para comparar o desempenho líquido." />
    );
  }

  const maxGross = Math.max(
    1,
    ...activeWithRecords.map((r) => Math.max(r.stats.grossTotalCents, Math.abs(r.stats.netBalanceCents)))
  );

  return (
    <div className="space-y-3">
      {activeWithRecords.map((item, idx) => {
        const grossPct = Math.min(100, Math.round((item.stats.grossTotalCents / maxGross) * 100));
        const netPct = Math.min(
          100,
          Math.round((Math.max(0, item.stats.netBalanceCents) / maxGross) * 100)
        );
        return (
          <div
            key={item.companyId}
            className="p-3.5 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-[#0B2D5B] tabular-nums">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span className="text-sm font-bold text-[#172B45] truncate">
                  {item.companyName}
                </span>
                {idx === 0 && item.stats.netBalanceCents > 0 && (
                  <span className="text-xs font-semibold text-[#20B56B]">
                    Melhor saldo líquido
                  </span>
                )}
              </div>
              <div className="text-right tabular-nums text-xs">
                <span className="text-[#718096] mr-3">
                  Recebido: <strong className="text-[#0B2D5B]">{formatBRL(item.stats.grossTotalCents)}</strong>
                </span>
                <span className="text-[#718096]">
                  Líquido:{' '}
                  <strong className={item.stats.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'}>
                    {formatBRL(item.stats.netBalanceCents)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2 bg-[#E6ECF4] rounded-full overflow-hidden">
                <div className="h-full bg-[#0B2D5B] rounded-full" style={{ width: `${grossPct}%` }} />
              </div>
              <div className="h-2 bg-[#E6ECF4] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${item.stats.netBalanceCents >= 0 ? 'bg-[#20B56B]' : 'bg-[#DC5555]'}`}
                  style={{ width: `${netPct}%` }}
                />
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#718096] tabular-nums">
              <span>Despesas: {formatBRL(item.stats.expensesTotalCents)}</span>
              <span>Horas: {formatDurationMinutes(item.stats.totalEffectiveMinutes)}</span>
              <span>
                Líquido/h:{' '}
                {item.stats.avgNetPerHourCents !== null
                  ? formatBRL(item.stats.avgNetPerHourCents)
                  : 'Não disponível'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
