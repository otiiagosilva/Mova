import React from 'react';
import { Calendar } from 'lucide-react';
import { DateRange, PeriodPreset } from '../types/mova';
import { formatDateBR } from '../utils/time';

interface PeriodFilterBarProps {
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  customRange: DateRange;
  onCustomRangeChange: (range: DateRange) => void;
  resolvedRange: DateRange;
}

const PRESETS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'this_week', label: 'Esta semana' },
  { id: 'this_month', label: 'Este mês' },
  { id: 'last_month', label: 'Mês anterior' },
  { id: 'custom', label: 'Personalizado' },
];

export const PeriodFilterBar: React.FC<PeriodFilterBarProps> = ({
  preset,
  onPresetChange,
  customRange,
  onCustomRangeChange,
  resolvedRange,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtro de período"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-white border border-[#E6ECF4] rounded-xl w-full sm:w-auto"
        >
          {PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onPresetChange(item.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B2D5B] text-white'
                    : 'text-[#718096] hover:text-[#172B45] hover:bg-[#F3F6FA]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[#718096] tabular-nums">
          <Calendar className="w-4 h-4 text-[#0B2D5B]" aria-hidden="true" />
          <span>
            {formatDateBR(resolvedRange.startDate)} — {formatDateBR(resolvedRange.endDate)}
          </span>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-white border border-[#E6ECF4] rounded-xl">
          <div>
            <label htmlFor="custom-start-date" className="block text-xs font-semibold text-[#718096] mb-1">
              Data inicial
            </label>
            <input
              id="custom-start-date"
              type="date"
              value={customRange.startDate}
              onChange={(e) =>
                onCustomRangeChange({
                  ...customRange,
                  startDate: e.target.value,
                })
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
            />
          </div>
          <div>
            <label htmlFor="custom-end-date" className="block text-xs font-semibold text-[#718096] mb-1">
              Data final
            </label>
            <input
              id="custom-end-date"
              type="date"
              value={customRange.endDate}
              onChange={(e) =>
                onCustomRangeChange({
                  ...customRange,
                  endDate: e.target.value,
                })
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
